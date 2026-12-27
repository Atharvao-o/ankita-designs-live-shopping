from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.subscription import VendorSubscription
from app.models.vendor import Vendor
from app.schemas.subscription import (
    AdminSubscriptionReview,
    VendorSubscriptionPaymentProof,
    VendorSubscriptionRequest,
)
from app.services.auth_context import current_user_from_request
from app.services.subscription_service import (
    approve_vendor_subscription,
    cancel_vendor_subscription,
    list_active_plans,
    reject_vendor_subscription,
    request_vendor_subscription,
    serialize_plan,
    serialize_subscription,
    submit_subscription_payment_proof,
    vendor_subscription_status,
)

router = APIRouter(tags=["subscriptions"])


def require_user(request: Request, db: Session):
    user = current_user_from_request(request, db)
    if user is None:
        raise HTTPException(status_code=401, detail={"code": "UNAUTHORIZED", "message": "Login required."})
    return user


def require_vendor(request: Request, db: Session) -> Vendor:
    user = require_user(request, db)
    if user.role != "vendor":
        raise HTTPException(status_code=403, detail={"code": "VENDOR_REQUIRED", "message": "Vendor account required."})
    vendor = db.scalar(select(Vendor).where(Vendor.user_id == user.id))
    if vendor is None:
        raise HTTPException(status_code=404, detail={"code": "VENDOR_NOT_FOUND", "message": "Vendor profile not found."})
    return vendor


def require_admin(request: Request, db: Session):
    user = require_user(request, db)
    if user.role != "admin":
        raise HTTPException(status_code=403, detail={"code": "ADMIN_REQUIRED", "message": "Admin account required."})
    return user


@router.get("/subscription/plans")
def get_subscription_plans(db: Session = Depends(get_db)) -> list[dict]:
    return [serialize_plan(plan) for plan in list_active_plans(db)]


@router.get("/vendor/subscription")
def get_vendor_subscription(request: Request, db: Session = Depends(get_db)) -> dict:
    vendor = require_vendor(request, db)
    return vendor_subscription_status(db, vendor.id)


@router.post("/vendor/subscription/request")
def create_vendor_subscription_request(
    payload: VendorSubscriptionRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> dict:
    vendor = require_vendor(request, db)
    return serialize_subscription(db, request_vendor_subscription(db, vendor, payload.planId))


@router.patch("/vendor/subscription/payment-proof")
def submit_vendor_subscription_proof(
    payload: VendorSubscriptionPaymentProof,
    request: Request,
    db: Session = Depends(get_db),
) -> dict:
    vendor = require_vendor(request, db)
    subscription = submit_subscription_payment_proof(
        db,
        vendor,
        payload.subscriptionId,
        payload.paymentProofUrl,
        payload.paymentReference,
    )
    return serialize_subscription(db, subscription)


@router.get("/admin/subscriptions")
def get_admin_subscriptions(
    request: Request,
    status: str | None = None,
    payment_status: str | None = None,
    vendor_id: str | None = None,
    plan_id: str | None = None,
    db: Session = Depends(get_db),
) -> list[dict]:
    require_admin(request, db)
    query = select(VendorSubscription).order_by(VendorSubscription.created_at.desc())
    if status and status != "all":
        query = query.where(VendorSubscription.status == status)
    if payment_status and payment_status != "all":
        query = query.where(VendorSubscription.payment_status == payment_status)
    if vendor_id:
        query = query.where(VendorSubscription.vendor_id == vendor_id)
    if plan_id:
        query = query.where(VendorSubscription.plan_id == plan_id)
    return [serialize_subscription(db, item) for item in db.scalars(query).all()]


@router.patch("/admin/subscriptions/{subscription_id}/approve")
def approve_admin_subscription(subscription_id: str, request: Request, db: Session = Depends(get_db)) -> dict:
    admin = require_admin(request, db)
    return serialize_subscription(db, approve_vendor_subscription(db, subscription_id, admin.id))


@router.patch("/admin/subscriptions/{subscription_id}/reject")
def reject_admin_subscription(
    subscription_id: str,
    payload: AdminSubscriptionReview,
    request: Request,
    db: Session = Depends(get_db),
) -> dict:
    admin = require_admin(request, db)
    return serialize_subscription(db, reject_vendor_subscription(db, subscription_id, admin.id, payload.rejectionReason or ""))


@router.patch("/admin/subscriptions/{subscription_id}/cancel")
def cancel_admin_subscription(subscription_id: str, request: Request, db: Session = Depends(get_db)) -> dict:
    admin = require_admin(request, db)
    return serialize_subscription(db, cancel_vendor_subscription(db, subscription_id, admin.id))
