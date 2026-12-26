from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.notification import Notification
from app.models.user import User
from app.models.vendor import Vendor


def _add(db: Session, user_id: str, kind: str, title: str, href: str, body: str) -> None:
    db.add(Notification(id=str(uuid4()), user_id=user_id, kind=kind, title=title[:255], href=href, body=body))


# Neither function commits: the notification is saved together with the change it is about.
def notify_vendor(db: Session, vendor_id: str, kind: str, title: str, href: str, body: str = "") -> None:
    vendor = db.get(Vendor, vendor_id)
    if vendor is not None:
        _add(db, vendor.user_id, kind, title, href, body)


def notify_admins(db: Session, kind: str, title: str, href: str, body: str = "") -> None:
    for user_id in db.scalars(select(User.id).where(User.role == "admin")).all():
        _add(db, user_id, kind, title, href, body)
