from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.order import OrderResponse
from app.services.auth_context import current_user_from_request
from app.services.db_data_service import serialize_order
from app.services.order_service import order_service

router = APIRouter(tags=["orders"])


@router.get("/orders/{order_id}", response_model=OrderResponse)
def get_order(order_id: str, request: Request, db: Session = Depends(get_db)) -> dict:
    user = current_user_from_request(request, db)
    if user is None:
        raise HTTPException(status_code=401, detail={"code": "UNAUTHORIZED", "message": "Login required."})
    order = order_service.get_order(db, order_id)
    if order is None or (user.role != "admin" and order.user_id != user.id):
        raise HTTPException(status_code=404, detail={"code": "ORDER_NOT_FOUND", "message": "Order not found."})
    return serialize_order(db, order)
