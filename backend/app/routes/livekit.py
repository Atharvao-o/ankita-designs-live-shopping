from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.stall import Stall
from app.models.vendor import Vendor
from app.schemas.live_session import LiveKitTokenRequest, LiveKitTokenResponse
from app.services.auth_context import current_user_from_request
from app.services.livekit_service import livekit_service

router = APIRouter(tags=["livekit"])


@router.post("/livekit/token", response_model=LiveKitTokenResponse)
def create_livekit_token(payload: LiveKitTokenRequest, request: Request, db: Session = Depends(get_db)) -> dict:
    user = current_user_from_request(request, db)
    if user is None:
        raise HTTPException(status_code=401, detail={"code": "UNAUTHORIZED", "message": "Login required."})
    stall = db.get(Stall, payload.stall_id)
    if stall is None:
        raise HTTPException(status_code=404, detail={"code": "STALL_NOT_FOUND", "message": "Stall not found."})
    role = user.role
    # Everyone in the room can see the identity, so it must not contain the user id.
    identity = f"{role}-{uuid4().hex}"
    if role == "vendor":
        vendor = db.scalar(select(Vendor).where(Vendor.user_id == user.id))
        if vendor is not None and vendor.status == "approved" and stall.vendor_id == vendor.id:
            identity = f"vendor_{vendor.id}"
        else:
            role = "user"  # Vendors can only watch other vendors' stalls.
    return livekit_service.create_token(
        room_name=livekit_service.build_room_name(stall.exhibition_id, stall.id),
        identity=identity,
        role=role,
        stall_id=stall.id,
    )


@router.get("/livekit/config-status")
def get_livekit_config_status() -> dict:
    return livekit_service.config_status()
