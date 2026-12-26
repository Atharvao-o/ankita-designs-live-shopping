import os
import unittest
from datetime import datetime, timedelta

# Set before importing the app so a local .env can never point the tests at a real database.
os.environ["DATABASE_URL"] = "postgresql://unused:unused@localhost:1/unused"
os.environ["AUTH_SECRET"] = "test-only-secret-that-is-long-enough"

from fastapi import HTTPException
from sqlalchemy import create_engine, event as db_event, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models import Exhibition, Notification, Order, Payment, Product, User, Vendor, VendorInvite
from app.routes.admin import set_vendor_status
from app.routes.notifications import _href, count_unread, list_notifications, mark_all_read
from app.services.analytics_service import analytics_service
from app.services.cart_service import cart_service
from app.services.db_data_service import generate_stalls_for_exhibition, to_iso
from app.services.invite_service import invite_token, set_up_stalls
from app.services.order_service import order_service
from app.services.subscription_service import parse_datetime

NOW = datetime.utcnow()


class OrderTests(unittest.TestCase):
    def setUp(self) -> None:
        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        # Postgres refuses rows saved in the wrong order, so make SQLite do the same.
        db_event.listen(engine, "connect", lambda connection, _: connection.execute("PRAGMA foreign_keys=ON"))
        Base.metadata.create_all(engine)
        self.db = Session(engine, autoflush=False)
        self.addCleanup(engine.dispose)
        self.addCleanup(self.db.close)
        people = [("admin", "admin"), ("buyer", "user"), ("u1", "vendor"), ("u2", "vendor")]
        self.db.add_all([User(id=key, name=key.title(), email=f"{key}@x.test", phone="", role=role) for key, role in people])
        self.db.flush()
        self.db.add_all([Vendor(id=f"v{n}", user_id=f"u{n}", business_name=f"Shop {n}", display_name=f"Shop {n}", status="approved") for n in (1, 2)])
        fair = Exhibition(id="fair", title="Fair", description="", stall_count=2, start_at=NOW, end_at=NOW + timedelta(days=2), status="live", created_by_admin_id="admin")
        self.db.add(fair)
        self.db.flush()
        stalls = generate_stalls_for_exhibition(self.db, fair, 2)
        self.db.flush()
        for n, stall in enumerate(stalls, 1):
            self.db.add(Product(id=f"p{n}", vendor_id=f"v{n}", stall_id=stall.id, title=f"Item {n}", description="", price=1000 * n, compare_at_price=1000 * n, stock=5, images=[], status="active", courier_charge=60))
        self.db.commit()

    def buy(self, *items: tuple, **options) -> list[Order]:
        return order_service.create_orders(self.db, [{"product_id": p, "quantity": q} for p, q in items], "COD", "buyer", "Home", **options)

    def unread(self, user_id: str) -> list[Notification]:
        return self.db.scalars(select(Notification).where(Notification.user_id == user_id, Notification.read_at.is_(None))).all()

    def test_each_vendor_gets_their_own_order(self) -> None:
        first, second = self.buy(("p1", 2), ("p2", 1))
        self.assertEqual([int(first.total_amount), int(second.total_amount)], [2060, 2060])
        order_service.fulfill_vendor_order(self.db, first.id, "v1", "TRACK1", "https://x.test/p.jpg")
        self.db.refresh(second)
        self.assertEqual((second.order_status, second.tracking_number), ("placed", None))
        with self.assertRaises(HTTPException):
            order_service.fulfill_vendor_order(self.db, second.id, "v1", "TRACK1", "https://x.test/p.jpg")
        self.assertEqual([item.body for item in self.unread("u1")], ["Item 1 × 2"])
        self.assertEqual([item.body for item in self.unread("u2")], ["Item 2 × 1"])
        self.assertEqual(len(self.unread("admin")), 2)

    def test_cart_total_is_what_checkout_charges(self) -> None:
        cart_service.add_item(self.db, "buyer", "p1", 2)
        items = cart_service.add_item(self.db, "buyer", "p2", 1)
        shown = sum(item["price"] * item["quantity"] + item["delivery_charge"] for item in items)
        orders = self.buy(("p1", 2), ("p2", 1), expected_total=shown)
        self.assertEqual(sum(int(order.total_amount) for order in orders), shown)

    def test_a_changed_total_places_nothing(self) -> None:
        with self.assertRaises(HTTPException) as caught:
            self.buy(("p1", 1), expected_total=999)
        self.assertEqual(caught.exception.status_code, 409)
        self.assertEqual(self.db.scalars(select(Order)).all(), [])
        self.assertEqual(self.db.get(Product, "p1").stock, 5)

    def test_marking_paid_counts_as_sales_and_can_be_undone(self) -> None:
        order = self.buy(("p1", 1))[0]
        revenue = lambda: analytics_service.get_admin_analytics(self.db)["revenue"]
        self.assertEqual(revenue(), 0)
        order_service.set_paid(self.db, order.id, True)
        self.assertEqual((revenue(), self.db.scalar(select(Payment.status))), (1060, "paid"))
        order_service.set_paid(self.db, order.id, False)
        self.assertEqual(revenue(), 0)
        order.order_status = "cancelled"
        with self.assertRaises(HTTPException):
            order_service.set_paid(self.db, order.id, True)

    def test_approval_and_setup_link_notify_the_vendor_once(self) -> None:
        self.db.get(Vendor, "v1").status = "pending"
        self.db.commit()
        set_vendor_status("v1", "approved", self.db)
        set_vendor_status("v1", "approved", self.db)
        set_up_stalls(self.db, "fair", ["v1"], "admin")
        user = self.db.get(User, "u1")
        rows = list_notifications(user, self.db)
        self.assertEqual({row["kind"] for row in rows}, {"approval", "stall"})
        invite = self.db.scalar(select(VendorInvite))
        saved = self.db.scalar(select(Notification.href).where(Notification.kind == "stall"))
        self.assertNotIn(invite_token(invite), saved)
        self.assertIn(f"/join/{invite_token(invite)}", [row["href"] for row in rows])
        self.assertEqual(_href(self.db, "/join/replaced"), "/vendor/stall")
        self.assertEqual(count_unread(user, self.db)["unread"], 2)
        mark_all_read(user, self.db)
        self.assertEqual(count_unread(user, self.db)["unread"], 0)


class TimeTests(unittest.TestCase):
    def test_ten_in_the_morning_in_india_stays_ten_in_the_morning(self) -> None:
        saved = parse_datetime("2030-01-01T10:00:00+05:30")
        self.assertEqual(saved, datetime(2030, 1, 1, 4, 30))
        self.assertEqual(parse_datetime("2030-01-01T04:30:00.000Z"), saved)
        self.assertEqual(to_iso(saved), "2030-01-01T04:30:00Z")


if __name__ == "__main__":
    unittest.main()
