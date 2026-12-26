import hashlib
import hmac
import secrets
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.exhibition import Exhibition
from app.models.product import Product
from app.models.stall import Stall
from app.models.vendor import Vendor
from app.models.vendor_exhibition_request import VendorExhibitionRequest
from app.models.vendor_invite import VendorInvite
from app.services.auth_context import auth_secret
from app.services.db_data_service import generate_stalls_for_exhibition, now_utc, status_payload, to_iso
from app.services.notification_service import notify_vendor
from app.services.otp_service import normalize_phone


def new_invite_id() -> str:
    return secrets.token_urlsafe(12)


def _signature(invite_id: str) -> str:
    return hmac.new(auth_secret().encode(), f"vendor-invite:{invite_id}".encode(), hashlib.sha256).hexdigest()[:32]


def invite_token(invite: VendorInvite) -> str:
    # Signed, so reading the database is not enough to rebuild a link.
    return f"{invite.id}.{_signature(invite.id)}"


def invite_from_token(db: Session, token: str) -> VendorInvite:
    invite_id, _, signature = token.partition(".")
    valid = hmac.compare_digest(signature.encode(), _signature(invite_id).encode())
    invite = db.get(VendorInvite, invite_id) if valid else None
    if invite is None:
        raise HTTPException(status_code=404, detail={"code": "INVITE_NOT_FOUND", "message": "This link doesn't work. Ask the organiser for a new one."})
    return invite


def assert_exhibition_open(exhibition: Exhibition) -> None:
    if status_payload(exhibition)["status"] in {"ended", "cancelled"}:
        raise HTTPException(status_code=410, detail={"code": "EXHIBITION_ENDED", "message": "This exhibition has ended."})


def invite_stall(db: Session, invite: VendorInvite) -> Stall:
    stall = db.scalar(select(Stall).where(Stall.exhibition_id == invite.exhibition_id, Stall.vendor_id == invite.vendor_id))
    if stall is None:
        raise HTTPException(status_code=409, detail={"code": "STALL_NOT_FOUND", "message": "This stall was given to someone else. Ask the organiser for help."})
    return stall


def set_up_stalls(db: Session, exhibition_id: str, vendor_ids: list[str], admin_id: str) -> dict:
    """Give each approved vendor a stall and a setup link. Vendors who can't have one are returned with the reason."""
    # The lock stops two admins from handing out the same stall.
    exhibition = db.scalar(select(Exhibition).where(Exhibition.id == exhibition_id).with_for_update())
    if exhibition is None:
        raise HTTPException(status_code=404, detail={"code": "EXHIBITION_NOT_FOUND", "message": "Exhibition not found."})
    assert_exhibition_open(exhibition)

    now = now_utc()
    vendors = {vendor.id: vendor for vendor in db.scalars(select(Vendor).where(Vendor.id.in_(vendor_ids)))}
    stalls = db.scalars(
        select(Stall).where(Stall.exhibition_id == exhibition_id).order_by(Stall.position_index.asc().nulls_last(), Stall.id.asc())
    ).all()
    has_stall = {stall.vendor_id for stall in stalls if stall.vendor_id}
    free = [stall for stall in stalls if not stall.vendor_id]
    invites = {item.vendor_id: item for item in db.scalars(select(VendorInvite).where(VendorInvite.exhibition_id == exhibition_id))}
    requests = {
        item.vendor_id: item
        for item in db.scalars(select(VendorExhibitionRequest).where(VendorExhibitionRequest.exhibition_id == exhibition_id))
    }

    skipped: list[dict] = []
    accepted: list[Vendor] = []
    for vendor_id in dict.fromkeys(vendor_ids):
        vendor = vendors.get(vendor_id)
        if vendor is None:
            skipped.append({"vendorId": vendor_id, "reason": "This vendor no longer exists"})
        elif vendor.status != "approved":
            skipped.append({"vendorId": vendor_id, "reason": f"{vendor.display_name} is not approved yet"})
        elif vendor_id in has_stall and vendor_id in invites:
            skipped.append({"vendorId": vendor_id, "reason": f"{vendor.display_name} already has a link"})
        else:
            accepted.append(vendor)

    need_stall = [vendor for vendor in accepted if vendor.id not in has_stall]
    if len(need_stall) > len(free):
        next_index = max([len(stalls), *(stall.position_index + 1 for stall in stalls if stall.position_index is not None)])
        free += generate_stalls_for_exhibition(db, exhibition, len(need_stall) - len(free), start=next_index)

    for vendor, stall in zip(need_stall, free):
        stall.vendor_id = vendor.id
        stall.name = vendor.display_name
        stall.category = vendor.business_category or "General"
        stall.description = vendor.business_description
        # A stall someone else used before must not show their pictures.
        stall.banner_image = "/stalls/stall-placeholder.png"
        stall.vendor_logo = None
        stall.status = "assigned"
        stall.assigned_at = now
        join_request = requests.get(vendor.id)
        if join_request is None:
            join_request = VendorExhibitionRequest(id=str(uuid4()), exhibition_id=exhibition_id, vendor_id=vendor.id, requested_at=now)
            db.add(join_request)
        join_request.status = "accepted"
        join_request.reviewed_at = now
        join_request.reviewed_by_admin_id = admin_id

    for vendor in accepted:
        invite = invites.get(vendor.id)
        if invite is None:
            invite = VendorInvite(id=new_invite_id(), exhibition_id=exhibition_id, vendor_id=vendor.id, created_at=now)
            db.add(invite)
        else:
            # Removed from a stall earlier and now back: start again with a new link.
            invite.id = new_invite_id()
            invite.sent_at = invite.opened_at = invite.completed_at = None
        # Only the id is saved, so a copy of the database holds no working links.
        notify_vendor(db, vendor.id, "stall", f"Set up your stall for {exhibition.title}", f"/join/{invite.id}", "Add your photos and prices, then open your stall. It takes a few minutes.")
    db.commit()
    return {"added": len(accepted), "skipped": skipped}


def _whatsapp_number(vendor: Vendor) -> str:
    """With the country code, which WhatsApp links need. Vendors type it in many ways, or paste a link."""
    for raw in (vendor.whatsapp, vendor.phone):
        if raw and "/" not in raw:
            try:
                return normalize_phone(raw.strip().lstrip("0"))
            except HTTPException:
                continue
    return ""


def list_invites(db: Session, exhibition_id: str) -> list[dict]:
    rows = db.execute(
        select(VendorInvite, Vendor, Stall)
        .join(Vendor, Vendor.id == VendorInvite.vendor_id)
        .join(Stall, (Stall.vendor_id == VendorInvite.vendor_id) & (Stall.exhibition_id == VendorInvite.exhibition_id))
        .where(VendorInvite.exhibition_id == exhibition_id)
        .order_by(Stall.position_index.asc().nulls_last(), Stall.id.asc())
    ).all()
    counts = dict(
        db.execute(
            select(Product.stall_id, func.count(Product.id))
            .join(Stall, Stall.id == Product.stall_id)
            .where(Stall.exhibition_id == exhibition_id, Product.vendor_id == Stall.vendor_id)
            .group_by(Product.stall_id)
        ).all()
    )
    return [serialize_invite(invite, vendor, stall, counts.get(stall.id, 0)) for invite, vendor, stall in rows]


def serialize_invite(invite: VendorInvite, vendor: Vendor, stall: Stall, products: int) -> dict:
    return {
        "id": invite.id,
        "token": invite_token(invite),
        "vendorId": vendor.id,
        "shopName": vendor.display_name,
        "phone": _whatsapp_number(vendor),
        "stallCode": stall.stall_code or stall.name,
        "products": products,
        "stage": "ready" if invite.completed_at else "started" if invite.opened_at else "sent" if invite.sent_at else "new",
        "sentAt": to_iso(invite.sent_at),
    }
