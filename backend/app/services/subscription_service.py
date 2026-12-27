from __future__ import annotations

from datetime import datetime, timedelta, timezone
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models.subscription import SubscriptionPlan, VendorSubscription
from app.models.vendor import Vendor
from app.services.db_data_service import to_iso
from app.services.notification_service import notify_admins, notify_vendor


SUBSCRIPTION_STATUSES = {"pending_payment", "active", "expired", "cancelled", "rejected"}
SUBSCRIPTION_PAYMENT_STATUSES = {"unpaid", "submitted", "verified", "rejected"}


def now_utc() -> datetime:
    return datetime.utcnow()


def parse_datetime(value: str | datetime) -> datetime:
    if isinstance(value, datetime):
        return value.astimezone(timezone.utc).replace(tzinfo=None) if value.tzinfo else value
    normalized = value.strip()
    if normalized.endswith("Z"):
        normalized = normalized[:-1] + "+00:00"
    try:
        parsed = datetime.fromisoformat(normalized)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail={"code": "INVALID_DATETIME", "message": "Use ISO date/time values."}) from exc
    return parse_datetime(parsed)


def money(value: object) -> float:
    return float(value or 0)


def serialize_plan(plan: SubscriptionPlan | None) -> dict | None:
    if plan is None:
        return None
    return {
        "id": plan.id,
        "name": plan.name,
        "description": plan.description,
        "price": money(plan.price),
        "durationDays": plan.duration_days,
        "productLimit": plan.product_limit,
        "postLimit": plan.post_limit,
        "liveSlotLimit": plan.live_slot_limit,
        "exhibitionJoinLimit": plan.exhibition_join_limit,
        "adCreditLimit": plan.ad_credit_limit,
        "priorityLevel": plan.priority_level,
        "analyticsEnabled": plan.analytics_enabled,
        "isActive": plan.is_active,
        "createdAt": to_iso(plan.created_at),
        "updatedAt": to_iso(plan.updated_at),
    }


def serialize_subscription(db: Session, subscription: VendorSubscription | None) -> dict | None:
    if subscription is None:
        return None
    vendor = db.get(Vendor, subscription.vendor_id)
    return {
        "id": subscription.id,
        "vendorId": subscription.vendor_id,
        "planId": subscription.plan_id,
        "plan": serialize_plan(db.get(SubscriptionPlan, subscription.plan_id)),
        "vendorName": vendor.display_name if vendor else None,
        "status": subscription.status,
        "paymentStatus": subscription.payment_status,
        "paymentReference": subscription.payment_reference,
        "paymentProofUrl": subscription.payment_proof_url,
        "startsAt": to_iso(subscription.starts_at),
        "endsAt": to_iso(subscription.ends_at),
        "approvedByAdminId": subscription.approved_by_admin_id,
        "rejectionReason": subscription.rejection_reason,
        "createdAt": to_iso(subscription.created_at),
        "updatedAt": to_iso(subscription.updated_at),
    }


def get_active_vendor_subscription(db: Session, vendor_id: str) -> VendorSubscription | None:
    timestamp = now_utc()
    return db.scalar(
        select(VendorSubscription)
        .where(
            VendorSubscription.vendor_id == vendor_id,
            VendorSubscription.status == "active",
            VendorSubscription.payment_status == "verified",
            or_(VendorSubscription.starts_at.is_(None), VendorSubscription.starts_at <= timestamp),
            or_(VendorSubscription.ends_at.is_(None), VendorSubscription.ends_at >= timestamp),
        )
        .order_by(VendorSubscription.ends_at.desc().nulls_last(), VendorSubscription.created_at.desc())
    )


def get_current_vendor_plan(db: Session, vendor_id: str) -> SubscriptionPlan | None:
    subscription = get_active_vendor_subscription(db, vendor_id)
    return db.get(SubscriptionPlan, subscription.plan_id) if subscription else None


def list_active_plans(db: Session) -> list[SubscriptionPlan]:
    return db.scalars(select(SubscriptionPlan).where(SubscriptionPlan.is_active.is_(True)).order_by(SubscriptionPlan.priority_level.asc(), SubscriptionPlan.price.asc())).all()


def request_vendor_subscription(db: Session, vendor: Vendor, plan_id: str) -> VendorSubscription:
    plan = db.get(SubscriptionPlan, plan_id)
    if plan is None or not plan.is_active:
        raise HTTPException(status_code=404, detail={"code": "PLAN_NOT_FOUND", "message": "Subscription plan not found."})
    existing = db.scalar(
        select(VendorSubscription)
        .where(
            VendorSubscription.vendor_id == vendor.id,
            VendorSubscription.plan_id == plan_id,
            VendorSubscription.status == "pending_payment",
        )
        .order_by(VendorSubscription.created_at.desc())
    )
    if existing:
        return existing
    subscription = VendorSubscription(
        id=str(uuid4()),
        vendor_id=vendor.id,
        plan_id=plan_id,
        status="pending_payment",
        payment_status="verified" if money(plan.price) == 0 else "unpaid",
        starts_at=None,
        ends_at=None,
        rejection_reason=None,
    )
    db.add(subscription)
    notify_admins(db, "application", f"{vendor.display_name} asked for the {plan.name} plan", "/admin/subscriptions")
    db.commit()
    db.refresh(subscription)
    return subscription


def submit_subscription_payment_proof(db: Session, vendor: Vendor, subscription_id: str, proof_url: str, reference: str | None) -> VendorSubscription:
    subscription = db.get(VendorSubscription, subscription_id)
    if subscription is None or subscription.vendor_id != vendor.id:
        raise HTTPException(status_code=404, detail={"code": "SUBSCRIPTION_NOT_FOUND", "message": "Subscription request not found."})
    if subscription.status in {"active", "cancelled", "rejected", "expired"}:
        raise HTTPException(status_code=400, detail={"code": "SUBSCRIPTION_CLOSED", "message": "This subscription request can no longer accept payment proof."})
    subscription.payment_proof_url = proof_url.strip()
    subscription.payment_reference = (reference or "").strip() or None
    subscription.payment_status = "submitted"
    subscription.updated_at = now_utc()
    db.commit()
    db.refresh(subscription)
    return subscription


def approve_vendor_subscription(db: Session, subscription_id: str, admin_id: str) -> VendorSubscription:
    subscription = db.get(VendorSubscription, subscription_id)
    if subscription is None:
        raise HTTPException(status_code=404, detail={"code": "SUBSCRIPTION_NOT_FOUND", "message": "Subscription request not found."})
    plan = db.get(SubscriptionPlan, subscription.plan_id)
    if plan is None:
        raise HTTPException(status_code=400, detail={"code": "PLAN_NOT_FOUND", "message": "Linked plan no longer exists."})
    timestamp = now_utc()
    active_subscriptions = db.scalars(
        select(VendorSubscription).where(
            VendorSubscription.vendor_id == subscription.vendor_id,
            VendorSubscription.id != subscription.id,
            VendorSubscription.status == "active",
        )
    ).all()
    for active in active_subscriptions:
        active.status = "cancelled"
        active.updated_at = timestamp
    subscription.status = "active"
    subscription.payment_status = "verified"
    subscription.starts_at = timestamp
    subscription.ends_at = timestamp + timedelta(days=plan.duration_days)
    notify_vendor(db, subscription.vendor_id, "approval", f"Your {plan.name} plan is active", "/vendor/subscription")
    subscription.approved_by_admin_id = admin_id
    subscription.rejection_reason = None
    subscription.updated_at = timestamp
    db.commit()
    db.refresh(subscription)
    return subscription


def reject_vendor_subscription(db: Session, subscription_id: str, admin_id: str, reason: str) -> VendorSubscription:
    if not reason.strip():
        raise HTTPException(status_code=400, detail={"code": "REJECTION_REASON_REQUIRED", "message": "Add a rejection reason."})
    subscription = db.get(VendorSubscription, subscription_id)
    if subscription is None:
        raise HTTPException(status_code=404, detail={"code": "SUBSCRIPTION_NOT_FOUND", "message": "Subscription request not found."})
    subscription.status = "rejected"
    subscription.payment_status = "rejected"
    subscription.approved_by_admin_id = admin_id
    subscription.rejection_reason = reason.strip()
    notify_vendor(db, subscription.vendor_id, "declined", "Your plan request wasn't approved", "/vendor/subscription", subscription.rejection_reason)
    subscription.updated_at = now_utc()
    db.commit()
    db.refresh(subscription)
    return subscription


def cancel_vendor_subscription(db: Session, subscription_id: str, admin_id: str) -> VendorSubscription:
    subscription = db.get(VendorSubscription, subscription_id)
    if subscription is None:
        raise HTTPException(status_code=404, detail={"code": "SUBSCRIPTION_NOT_FOUND", "message": "Subscription request not found."})
    subscription.status = "cancelled"
    subscription.approved_by_admin_id = admin_id
    subscription.updated_at = now_utc()
    db.commit()
    db.refresh(subscription)
    return subscription


def vendor_subscription_status(db: Session, vendor_id: str) -> dict:
    history = db.scalars(
        select(VendorSubscription).where(VendorSubscription.vendor_id == vendor_id).order_by(VendorSubscription.created_at.desc())
    ).all()
    current = get_active_vendor_subscription(db, vendor_id)
    return {
        "currentSubscription": serialize_subscription(db, current),
        "latestSubscription": serialize_subscription(db, history[0] if history else None),
        "history": [serialize_subscription(db, item) for item in history],
        "plans": [serialize_plan(plan) for plan in list_active_plans(db)],
    }
