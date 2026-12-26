from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field, HttpUrl
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.exhibition import Exhibition
from app.models.product import Product
from app.models.user import User
from app.models.vendor import Vendor
from app.models.vendor_invite import VendorInvite
from app.routes.admin import require_admin
from app.routes.auth import serialize_user, serialize_vendor
from app.services.auth_context import current_user_from_request, make_token
from app.services.db_data_service import now_utc
from app.services.invite_service import assert_exhibition_open, invite_from_token, invite_stall, list_invites, new_invite_id, set_up_stalls
from app.services.password_service import hash_password
from app.services.social_service import ensure_vendor_public_profile

admin_router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_admin)])
router = APIRouter(prefix="/invites", tags=["invites"])


class SetUpStallsRequest(BaseModel):
    vendorIds: list[str] = Field(min_length=1, max_length=300)


class OpenStallRequest(BaseModel):
    shopName: str = Field(min_length=1, max_length=120)
    bannerImage: HttpUrl
    vendorLogo: HttpUrl
    password: str | None = Field(default=None, max_length=128)


def _admin_invite(db: Session, invite_id: str) -> VendorInvite:
    invite = db.get(VendorInvite, invite_id)
    if invite is None:
        raise HTTPException(status_code=404, detail={"code": "INVITE_NOT_FOUND", "message": "Invite not found. Refresh the page."})
    return invite


@admin_router.post("/exhibitions/{exhibition_id}/vendors")
def set_up_exhibition_stalls(exhibition_id: str, payload: SetUpStallsRequest, request: Request, db: Session = Depends(get_db)) -> dict:
    result = set_up_stalls(db, exhibition_id, payload.vendorIds, request.state.current_user.id)
    return {**result, "invites": list_invites(db, exhibition_id)}


@admin_router.get("/exhibitions/{exhibition_id}/invites")
def get_exhibition_invites(exhibition_id: str, db: Session = Depends(get_db)) -> list[dict]:
    return list_invites(db, exhibition_id)


@admin_router.post("/invites/{invite_id}/sent")
def mark_invite_sent(invite_id: str, db: Session = Depends(get_db)) -> dict:
    _admin_invite(db, invite_id).sent_at = now_utc()
    db.commit()
    return {"ok": True}


@admin_router.post("/invites/{invite_id}/renew")
def renew_invite(invite_id: str, db: Session = Depends(get_db)) -> dict:
    """For a lost password: the old link and password both stop working."""
    invite = _admin_invite(db, invite_id)
    vendor = db.get(Vendor, invite.vendor_id)
    db.get(User, vendor.user_id).password_hash = None
    # Links for other exhibitions sign in to the same account, so they are replaced too.
    for item in db.scalars(select(VendorInvite).where(VendorInvite.vendor_id == vendor.id)).all():
        item.id = new_invite_id()
        item.sent_at = None
    db.commit()
    return {"ok": True}


@router.get("/{token}")
def get_invite(token: str, db: Session = Depends(get_db)) -> dict:
    invite = invite_from_token(db, token)
    exhibition = db.get(Exhibition, invite.exhibition_id)
    assert_exhibition_open(exhibition)
    stall = invite_stall(db, invite)
    vendor = db.get(Vendor, invite.vendor_id)
    return {
        "vendorId": vendor.id,
        "shopName": vendor.display_name,
        "category": stall.category,
        "exhibitionTitle": exhibition.title,
        "stallId": stall.id,
        "stallCode": stall.stall_code or stall.name,
        "needsLogin": bool(db.get(User, vendor.user_id).password_hash),
        "ready": invite.completed_at is not None,
    }


@router.post("/{token}/accept")
def accept_invite(token: str, request: Request, db: Session = Depends(get_db)) -> dict:
    invite = invite_from_token(db, token)
    assert_exhibition_open(db.get(Exhibition, invite.exhibition_id))
    vendor = db.get(Vendor, invite.vendor_id)
    user = db.get(User, vendor.user_id)
    if user.role != "vendor" or vendor.status != "approved":
        raise HTTPException(status_code=403, detail={"code": "VENDOR_NOT_APPROVED", "message": "This account is not approved. Ask the organiser for help."})
    signed_in = current_user_from_request(request, db)
    # The link alone only signs in an account with no password, such as after an admin resets it.
    if user.password_hash and (signed_in is None or signed_in.id != user.id):
        raise HTTPException(status_code=409, detail={"code": "INVITE_NEEDS_LOGIN", "message": "Log in to set up this stall."})
    invite.opened_at = invite.opened_at or now_utc()
    db.commit()
    return {"token": make_token(user), "user": serialize_user(user), "vendor": serialize_vendor(vendor)}


@router.post("/{token}/open")
def open_stall(token: str, payload: OpenStallRequest, request: Request, db: Session = Depends(get_db)) -> dict:
    invite = invite_from_token(db, token)
    assert_exhibition_open(db.get(Exhibition, invite.exhibition_id))
    vendor = db.get(Vendor, invite.vendor_id)
    user = current_user_from_request(request, db)
    if user is None or user.id != vendor.user_id:
        raise HTTPException(status_code=403, detail={"code": "INVALID_VENDOR", "message": "Log in as this stall's vendor first."})
    if vendor.status != "approved":
        raise HTTPException(status_code=403, detail={"code": "VENDOR_NOT_APPROVED", "message": "This account is not approved. Ask the organiser for help."})
    stall = invite_stall(db, invite)
    shop_name = payload.shopName.strip()
    if not shop_name:
        raise HTTPException(status_code=400, detail={"code": "VALIDATION_ERROR", "message": "Add your shop name."})
    if not db.scalar(select(func.count(Product.id)).where(Product.stall_id == stall.id, Product.vendor_id == vendor.id)):
        raise HTTPException(status_code=400, detail={"code": "NO_PRODUCTS", "message": "Add at least one product first."})
    if not user.password_hash:
        if len(payload.password or "") < 8:
            raise HTTPException(status_code=400, detail={"code": "PASSWORD_TOO_SHORT", "message": "Password must be at least 8 characters."})
        user.password_hash = hash_password(payload.password)

    banner, logo = str(payload.bannerImage), str(payload.vendorLogo)
    vendor.display_name = stall.name = shop_name
    stall.banner_image, stall.vendor_logo = banner, logo
    profile = ensure_vendor_public_profile(db, vendor)
    profile.display_name = shop_name
    profile.banner_image_url = profile.banner_image_url or banner
    profile.profile_image_url = profile.profile_image_url or logo
    invite.completed_at = invite.completed_at or now_utc()
    db.commit()
    return {"ok": True, "stallId": stall.id}
