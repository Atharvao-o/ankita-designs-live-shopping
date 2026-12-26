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
from app.models.user import User
from app.models.vendor import Vendor
from app.models.vendor_exhibition_request import VendorExhibitionRequest
from app.models.vendor_invite import VendorInvite
from app.services.auth_context import auth_secret
from app.services.db_data_service import generate_stalls_for_exhibition, now_utc, status_payload, to_iso
from app.services.otp_service import normalize_phone


def vendor_phone(raw: str) -> str:
    """Stricter than a login code: without a + the number must be an Indian mobile, so a typo is caught."""
    digits = "".join(char for char in raw if char.isdigit())
    if not raw.strip().startswith("+") and len(digits) == 11 and digits.startswith("0"):
        raw = digits[1:]
    phone = normalize_phone(raw)
    indian = len(phone) == 13 and phone.startswith("+91") and phone[3] in "6789"
    if not indian and (phone.startswith("+91") or not raw.strip().startswith("+")):
        raise HTTPException(status_code=400, detail={"code": "INVALID_PHONE", "message": "Enter a valid 10-digit mobile number."})
    return phone


def invited_vendor_email(phone: str) -> str:
    """Stands in for the email of a vendor who only gave a phone number. Accounts need a unique one."""
    return f"vendor-{''.join(char for char in phone if char.isdigit())}@invite.ankita.local"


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


def _approved_vendors_by_phone(db: Session) -> dict[str, Vendor]:
    found: dict[str, Vendor] = {}
    for vendor in db.scalars(select(Vendor).where(Vendor.status == "approved").order_by(Vendor.created_at.desc())):
        try:
            found[normalize_phone(vendor.phone or "")] = vendor
        except HTTPException:
            continue
    return found


def _waiting_phones(db: Session) -> set[str]:
    phones = set()
    for phone in db.scalars(select(Vendor.phone).where(Vendor.status != "approved")):
        try:
            phones.add(normalize_phone(phone or ""))
        except HTTPException:
            continue
    return phones


def add_vendors(db: Session, exhibition_id: str, rows: list[dict], admin_id: str) -> dict:
    """Give every row an approved account, a stall and a link. Rows with a problem are returned, not guessed at."""
    # The lock stops two admins from handing out the same stall.
    exhibition = db.scalar(select(Exhibition).where(Exhibition.id == exhibition_id).with_for_update())
    if exhibition is None:
        raise HTTPException(status_code=404, detail={"code": "EXHIBITION_NOT_FOUND", "message": "Exhibition not found."})
    assert_exhibition_open(exhibition)

    now = now_utc()
    approved = _approved_vendors_by_phone(db)
    waiting = _waiting_phones(db)
    known_emails = set(db.scalars(select(User.email).where(User.email.like("vendor-%@invite.ankita.local"))))
    stalls = db.scalars(
        select(Stall).where(Stall.exhibition_id == exhibition_id).order_by(Stall.position_index.asc().nulls_last(), Stall.id.asc())
    ).all()
    taken_by = {stall.vendor_id for stall in stalls if stall.vendor_id}
    free = [stall for stall in stalls if not stall.vendor_id]
    invited = set(db.scalars(select(VendorInvite.vendor_id).where(VendorInvite.exhibition_id == exhibition_id)))
    requests = {
        item.vendor_id: item
        for item in db.scalars(select(VendorExhibitionRequest).where(VendorExhibitionRequest.exhibition_id == exhibition_id))
    }

    skipped: list[dict] = []
    accepted: list[tuple[dict, str, Vendor | None]] = []
    seen: set[str] = set()
    for index, row in enumerate(rows):
        reason = None
        phone = ""
        vendor = None
        try:
            phone = vendor_phone(row["phone"])
        except HTTPException:
            reason = "Check the phone number"
        if not row["name"]:
            reason = "Add a shop name"
        if reason is None:
            vendor = approved.get(phone)
            if phone in seen:
                reason = "This phone number is in the list twice"
            elif vendor is not None and vendor.id in taken_by:
                reason = "Already has a stall here"
            elif vendor is None and phone in waiting:
                # Phone numbers on applications are not checked, so never hand a stall to an unreviewed account.
                reason = "Has an application waiting. Review it first"
            elif vendor is None and invited_vendor_email(phone) in known_emails:
                reason = "This phone number already has an account"
        if reason:
            skipped.append({"index": index, "reason": reason})
            continue
        seen.add(phone)
        accepted.append((row, phone, vendor))

    if len(accepted) > len(free):
        next_index = max([len(stalls), *(stall.position_index + 1 for stall in stalls if stall.position_index is not None)])
        free += generate_stalls_for_exhibition(db, exhibition, len(accepted) - len(free), start=next_index)

    new_users: list[User] = []
    new_vendors: list[Vendor] = []
    placed: list[tuple[dict, Vendor]] = []
    for row, phone, vendor in accepted:
        if vendor is None:
            user = User(id=f"vendor-{uuid4()}", name=row["name"], email=invited_vendor_email(phone), phone=phone, role="vendor")
            vendor = Vendor(
                id=f"vendor-{uuid4()}", user_id=user.id, owner_name=row["name"], business_name=row["name"], display_name=row["name"],
                business_category=row["category"], product_categories=[row["category"]], phone=phone, whatsapp=phone,
                status="approved", application_revision=1, commission_rate=12, approved_at=now, approved_by_admin_id=admin_id,
            )
            new_users.append(user)
            new_vendors.append(vendor)
        placed.append((row, vendor))
    # Each group points at the one before it, so save them in order.
    db.add_all(new_users)
    db.flush()
    db.add_all(new_vendors)
    db.flush()

    for (row, vendor), stall in zip(placed, free):
        stall.vendor_id = vendor.id
        stall.name = vendor.display_name
        stall.category = row["category"]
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
        if vendor.id not in invited:
            db.add(VendorInvite(id=new_invite_id(), exhibition_id=exhibition_id, vendor_id=vendor.id, created_at=now))
    db.commit()
    return {"added": len(placed), "skipped": skipped}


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
        "phone": vendor.phone or "",
        "stallCode": stall.stall_code or stall.name,
        "products": products,
        "stage": "ready" if invite.completed_at else "started" if invite.opened_at else "sent" if invite.sent_at else "new",
        "sentAt": to_iso(invite.sent_at),
    }
