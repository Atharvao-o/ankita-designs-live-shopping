from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.notification import Notification
from app.models.user import User
from app.models.vendor_invite import VendorInvite
from app.services.auth_context import current_user_from_request
from app.services.db_data_service import now_utc, to_iso
from app.services.invite_service import invite_token

router = APIRouter(prefix="/notifications", tags=["notifications"])


def _user(request: Request, db: Session = Depends(get_db)) -> User:
    user = current_user_from_request(request, db)
    if user is None:
        raise HTTPException(status_code=401, detail={"code": "UNAUTHORIZED", "message": "Login required."})
    return user


def _href(db: Session, href: str) -> str:
    """Setup links are saved without their signature, and stop existing when the admin makes a new one."""
    if not href.startswith("/join/"):
        return href
    invite = db.get(VendorInvite, href.removeprefix("/join/"))
    return f"/join/{invite_token(invite)}" if invite else "/vendor/stall"


@router.get("")
def list_notifications(user: User = Depends(_user), db: Session = Depends(get_db)) -> list[dict]:
    rows = db.scalars(select(Notification).where(Notification.user_id == user.id).order_by(Notification.created_at.desc()).limit(50)).all()
    return [
        {
            "id": row.id,
            "kind": row.kind,
            "title": row.title,
            "body": row.body,
            "href": _href(db, row.href),
            "createdAt": to_iso(row.created_at),
            "isNew": row.read_at is None,
        }
        for row in rows
    ]


@router.get("/unread")
def count_unread(user: User = Depends(_user), db: Session = Depends(get_db)) -> dict:
    return {"unread": db.scalar(select(func.count(Notification.id)).where(Notification.user_id == user.id, Notification.read_at.is_(None))) or 0}


@router.post("/read")
def mark_all_read(user: User = Depends(_user), db: Session = Depends(get_db)) -> dict:
    db.execute(update(Notification).where(Notification.user_id == user.id, Notification.read_at.is_(None)).values(read_at=now_utc()))
    db.commit()
    return {"unread": 0}
