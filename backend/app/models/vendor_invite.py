from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class VendorInvite(Base):
    """A vendor added from the admin's list. Their link signs them in until they choose a password."""

    __tablename__ = "vendor_invites"
    __table_args__ = (UniqueConstraint("exhibition_id", "vendor_id", name="uq_vendor_invites_exhibition_vendor"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    exhibition_id: Mapped[str] = mapped_column(ForeignKey("exhibitions.id"), nullable=False)
    vendor_id: Mapped[str] = mapped_column(ForeignKey("vendors.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    opened_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
