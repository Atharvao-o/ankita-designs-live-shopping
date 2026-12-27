from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.exhibition import Exhibition
from app.models.live_session import LiveSession
from app.models.order import Order, OrderItem
from app.models.product import Product
from app.models.stall import Stall
from app.models.vendor import Vendor
from app.models.vendor_exhibition_request import VendorExhibitionRequest
from app.services.db_data_service import (
    end_stale_live_session,
    is_live_session_current,
    serialize_live_session,
    serialize_product,
    serialize_stall,
    serialize_vendor,
    serialize_exhibitions,
    serialize_orders,
    serialize_vendor_request,
    serialize_vendor_requests,
    to_iso,
)


class AnalyticsService:
    def get_vendor_dashboard(self, db: Session, vendor_id: str) -> dict:
        vendor = db.get(Vendor, vendor_id)
        if vendor is None:
            raise ValueError("Vendor not found")
        latest_live_session = db.scalar(
            select(LiveSession)
            .where(LiveSession.vendor_id == vendor_id)
            .order_by(LiveSession.started_at.desc().nulls_last(), LiveSession.id.desc())
        )
        current_live_session = db.scalar(
            select(LiveSession)
            .where(LiveSession.vendor_id == vendor_id, LiveSession.status == "live")
            .order_by(LiveSession.started_at.desc().nulls_last(), LiveSession.id.desc())
        )
        stall = db.scalar(select(Stall).where(Stall.vendor_id == vendor_id))
        if current_live_session is not None and not is_live_session_current(current_live_session):
            end_stale_live_session(db, current_live_session, stall)
            db.commit()
            current_live_session = None
        latest_request = db.scalar(
            select(VendorExhibitionRequest)
            .where(VendorExhibitionRequest.vendor_id == vendor_id)
            .order_by(VendorExhibitionRequest.requested_at.desc().nulls_last(), VendorExhibitionRequest.id.desc())
        )
        session_for_pin = current_live_session
        pinned_product = db.get(Product, session_for_pin.pinned_product_id) if session_for_pin and session_for_pin.pinned_product_id else None
        vendor_order_ids = select(OrderItem.order_id).where(OrderItem.vendor_id == vendor_id)
        vendor_orders = db.scalars(
            select(Order)
            .where(Order.id.in_(vendor_order_ids))
            .order_by(Order.created_at.desc())
        ).all()
        orders = serialize_orders(db, vendor_orders)
        products_sold = db.scalar(select(func.coalesce(func.sum(OrderItem.quantity), 0)).where(OrderItem.vendor_id == vendor_id)) or 0
        product_count = db.scalar(select(func.count(Product.id)).where(Product.vendor_id == vendor_id)) or 0
        order_count = db.scalar(select(func.count(func.distinct(OrderItem.order_id))).where(OrderItem.vendor_id == vendor_id)) or 0
        paid_revenue = db.scalar(
            select(func.coalesce(func.sum(OrderItem.total_price), 0))
            .join(Order, Order.id == OrderItem.order_id)
            .where(OrderItem.vendor_id == vendor_id, Order.payment_status == "paid")
        ) or 0
        active_products = [
            serialize_product(product)
            for product in db.scalars(
                select(Product)
                .where(Product.vendor_id == vendor_id, Product.status == "active")
                .order_by(Product.id.asc())
                .limit(8)
            ).all()
        ]
        serialized_current_live_session = serialize_live_session(db, current_live_session) if current_live_session else None
        serialized_latest_live_session = serialize_live_session(db, latest_live_session) if latest_live_session else {
            "id": "",
            "stallId": stall.id if stall else "",
            "stall_id": stall.id if stall else "",
            "vendorId": vendor_id,
            "vendor_id": vendor_id,
            "livekitRoomName": "",
            "livekit_room_name": "",
            "status": "ended",
            "stream_mode": "camera",
            "camera_enabled": False,
            "rtmp_url": None,
            "stream_key": None,
            "token_mode": "real",
            "pinnedProductId": None,
            "pinned_product_id": None,
            "pinned_product": None,
            "viewerCount": 0,
            "viewer_count": 0,
            "likesCount": 0,
            "likes_count": 0,
            "followCount": 0,
            "follow_count": 0,
            "started_at": None,
            "ended_at": None,
        }
        return {
            "vendor": serialize_vendor(vendor),
            "assignedStall": serialize_stall(db, stall) if stall else None,
            "participation": serialize_vendor_request(db, latest_request) if latest_request else None,
            "currentLiveSession": serialized_current_live_session,
            "liveSession": serialized_latest_live_session,
            "pinnedProduct": serialize_product(pinned_product) if pinned_product else None,
            "orders": orders,
            "recentOrders": orders[:5],
            "products": [product for product in active_products if product is not None],
            "productsSold": int(products_sold),
            "activeViewers": current_live_session.viewer_count if current_live_session else 0,
            "stats": {
                "productCount": int(product_count),
                "orderCount": int(order_count),
                "revenue": int(paid_revenue),
                "visitors": current_live_session.viewer_count if current_live_session else 0,
                "productsSold": int(products_sold),
            },
        }

    def get_admin_analytics(self, db: Session) -> dict:
        recent_orders = db.scalars(select(Order).order_by(Order.created_at.desc()).limit(5)).all()
        return {**self._admin_figures(db), "recentOrders": serialize_orders(db, recent_orders)}

    def _admin_figures(self, db: Session) -> dict:
        # One round trip for all the headline figures.
        total_revenue, orders, active_sessions, total_visitors, active_stalls, top_stall, top_product = db.execute(
            select(
                select(func.coalesce(func.sum(Order.total_amount), 0)).where(Order.payment_status == "paid").scalar_subquery(),
                select(func.count(Order.id)).scalar_subquery(),
                select(func.count(LiveSession.id)).where(LiveSession.status == "live").scalar_subquery(),
                select(func.coalesce(func.sum(LiveSession.viewer_count), 0)).where(LiveSession.status == "live").scalar_subquery(),
                select(func.count(Stall.id)).where(Stall.status.in_(["active", "assigned", "live"])).scalar_subquery(),
                select(Stall.name)
                .where(Stall.id == select(LiveSession.stall_id).order_by(LiveSession.viewer_count.desc()).limit(1).scalar_subquery())
                .scalar_subquery(),
                select(Product.title)
                .where(
                    Product.id
                    == select(OrderItem.product_id)
                    .group_by(OrderItem.product_id)
                    .order_by(func.sum(OrderItem.quantity).desc())
                    .limit(1)
                    .scalar_subquery()
                )
                .scalar_subquery(),
            )
        ).one()
        paid = (
            select(
                OrderItem.vendor_id,
                func.sum(OrderItem.total_price).label("revenue"),
                func.count(func.distinct(OrderItem.order_id)).label("orders"),
            )
            .join(Order, Order.id == OrderItem.order_id)
            .where(Order.payment_status == "paid")
            .group_by(OrderItem.vendor_id)
            .subquery()
        )
        viewers = (
            select(LiveSession.vendor_id, func.sum(LiveSession.viewer_count).label("viewers")).group_by(LiveSession.vendor_id).subquery()
        )
        vendor_performance = [
            {"vendorId": vendor_id, "vendor": name, "revenue": int(revenue or 0), "viewers": int(watched or 0), "orders": int(sold or 0)}
            for vendor_id, name, revenue, watched, sold in db.execute(
                select(Vendor.id, Vendor.display_name, paid.c.revenue, viewers.c.viewers, paid.c.orders)
                .outerjoin(paid, paid.c.vendor_id == Vendor.id)
                .outerjoin(viewers, viewers.c.vendor_id == Vendor.id)
                .order_by(Vendor.created_at.desc())
            )
            if revenue or watched
        ]
        vendor_performance.sort(key=lambda item: (item["revenue"], item["viewers"]), reverse=True)
        conversion_rate = f"{((orders / total_visitors) * 100):.1f}%" if total_visitors else "0%"
        return {
            "totalVisitors": int(total_visitors),
            "activeStalls": int(active_stalls),
            "liveSessions": int(active_sessions),
            "orders": int(orders),
            "revenue": int(total_revenue),
            "conversionRate": conversion_rate,
            "topStall": top_stall,
            "topProduct": top_product,
            "vendorPerformance": vendor_performance[:5],
        }

    def get_admin_dashboard(self, db: Session) -> dict:
        operational_exhibition_statuses = ["live", "scheduled", "paused"]
        def count(column, *where):
            return select(func.count(column)).where(*where).scalar_subquery()

        # One round trip for all the counts.
        (
            total_exhibitions, active_exhibitions, upcoming_exhibitions,
            total_vendors, pending_vendors, approved_vendors,
            total_stalls, assigned_stalls,
        ) = db.execute(
            select(
                count(Exhibition.id),
                count(Exhibition.id, Exhibition.status.in_(operational_exhibition_statuses)),
                count(Exhibition.id, Exhibition.status == "scheduled"),
                count(Vendor.id),
                count(Vendor.id, Vendor.status == "pending"),
                count(Vendor.id, Vendor.status == "approved"),
                count(Stall.id),
                count(Stall.id, Stall.vendor_id.is_not(None)),
            )
        ).one()

        exhibition_records = db.scalars(
            select(Exhibition)
            .where(Exhibition.status.in_(operational_exhibition_statuses))
            .order_by(Exhibition.start_at.asc(), Exhibition.created_at.desc())
            .limit(6)
        ).all()
        order_counts = dict(
            db.execute(
                select(Stall.exhibition_id, func.count(func.distinct(OrderItem.order_id)))
                .join(Product, Product.stall_id == Stall.id)
                .join(OrderItem, OrderItem.product_id == Product.id)
                .where(Stall.exhibition_id.in_([exhibition.id for exhibition in exhibition_records]))
                .group_by(Stall.exhibition_id)
            ).all()
        )
        active_exhibition_payload = [
            {**item, "ordersCount": int(order_counts.get(item["id"], 0))} for item in serialize_exhibitions(db, exhibition_records)
        ]

        vendor_requests = serialize_vendor_requests(db, db.scalars(
            select(VendorExhibitionRequest)
            .order_by(VendorExhibitionRequest.requested_at.desc().nulls_last(), VendorExhibitionRequest.id.desc())
            .limit(6)
        ).all())

        recent_activities = []
        for request, vendor_name, exhibition_title in db.execute(
            select(VendorExhibitionRequest, Vendor.display_name, Exhibition.title)
            .outerjoin(Vendor, Vendor.id == VendorExhibitionRequest.vendor_id)
            .outerjoin(Exhibition, Exhibition.id == VendorExhibitionRequest.exhibition_id)
            .where(VendorExhibitionRequest.status == "pending")
            .order_by(VendorExhibitionRequest.requested_at.desc().nulls_last())
            .limit(3)
        ).all():
            recent_activities.append({
                "id": f"request-{request.id}",
                "type": "vendor_request",
                "title": "Vendor participation request",
                "description": f"{vendor_name or 'Vendor'} requested {exhibition_title or 'an exhibition'}",
                "status": request.status,
                "createdAt": to_iso(request.requested_at),
                "href": "/admin/vendors",
            })
        for order in db.scalars(select(Order).order_by(Order.created_at.desc()).limit(3)).all():
            recent_activities.append({
                "id": f"order-{order.id}",
                "type": "order",
                "title": "Order received",
                "description": f"Order {order.id} is {order.order_status}",
                "status": order.payment_status,
                "createdAt": to_iso(order.created_at),
                "href": "/admin/orders",
            })
        for session, vendor_name in db.execute(
            select(LiveSession, Vendor.display_name)
            .outerjoin(Vendor, Vendor.id == LiveSession.vendor_id)
            .where(LiveSession.status == "live")
            .order_by(LiveSession.started_at.desc().nulls_last())
            .limit(2)
        ).all():
            recent_activities.append({
                "id": f"live-{session.id}",
                "type": "live_session",
                "title": "Live session active",
                "description": f"{vendor_name or 'Vendor'} is live",
                "status": session.status,
                "createdAt": to_iso(session.started_at),
                "href": "/admin/exhibitions",
            })
        recent_activities.sort(key=lambda item: item.get("createdAt") or "", reverse=True)

        analytics = self._admin_figures(db)
        conversion = round(analytics["orders"] / analytics["totalVisitors"] * 100, 1) if analytics["totalVisitors"] else 0
        return {
            "totals": {
                "exhibitions": int(total_exhibitions),
                "activeExhibitions": int(active_exhibitions),
                "upcomingExhibitions": int(upcoming_exhibitions),
                "vendors": int(total_vendors),
                "pendingVendors": int(pending_vendors),
                "approvedVendors": int(approved_vendors),
                "stalls": int(total_stalls),
                "assignedStalls": int(assigned_stalls),
                "unassignedStalls": int(total_stalls - assigned_stalls),
                "orders": analytics["orders"],
                "revenue": analytics["revenue"],
                "liveSessions": analytics["liveSessions"],
                "liveVisitors": analytics["totalVisitors"],
                "conversion": conversion,
            },
            "activeExhibitions": active_exhibition_payload,
            "vendorRequests": vendor_requests,
            "recentActivities": recent_activities[:8],
            "vendorPerformance": analytics["vendorPerformance"],
        }


analytics_service = AnalyticsService()
