import os
import unittest
from datetime import datetime, timedelta

# Set before importing the app so a local .env can never point the tests at a real database.
os.environ["DATABASE_URL"] = "postgresql://unused:unused@localhost:1/unused"
os.environ["AUTH_SECRET"] = "test-only-secret-that-is-long-enough"

from sqlalchemy import create_engine, event as db_event
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models import Exhibition, LiveSession, Product, Stall, User, Vendor
from app.models.order import Order, OrderItem
from app.models.social import VendorFollow
from app.routes.live_sessions import join_stall_live_session
from app.routes.products import get_product
from app.routes.stalls import get_exhibition_stalls
from app.services.analytics_service import analytics_service
from app.services.db_data_service import generate_stalls_for_exhibition

NOW = datetime.utcnow()


class StallQueryTests(unittest.TestCase):
    def setUp(self) -> None:
        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(engine)
        self.db = Session(engine, autoflush=False)
        self.addCleanup(engine.dispose)
        self.addCleanup(self.db.close)
        self.queries = 0
        db_event.listen(engine, "before_cursor_execute", self.count)
        self.db.add(User(id="admin", name="A", email="a@x.test", phone="", role="admin"))

    def count(self, *_args) -> None:
        self.queries += 1

    def make_event(self, key: str, size: int) -> list[str]:
        fair = Exhibition(id=key, title=key, description="", stall_count=size, start_at=NOW - timedelta(days=1), end_at=NOW + timedelta(days=2), status="live", created_by_admin_id="admin")
        self.db.add(fair)
        ids = []
        for n, stall in enumerate(generate_stalls_for_exhibition(self.db, fair, size)):
            vendor = f"{key}-v{n}"
            self.db.add(User(id=f"{vendor}-u", name=vendor, email=f"{vendor}@x.test", phone="", role="vendor"))
            self.db.add(Vendor(id=vendor, user_id=f"{vendor}-u", business_name=vendor, display_name=f"Shop {vendor}", status="approved"))
            stall.vendor_id = vendor
            self.db.add(Product(id=f"{vendor}-p", vendor_id=vendor, stall_id=stall.id, title="Item", description="", price=10, compare_at_price=10, stock=1, images=[], status="active"))
            ids.append(stall.id)
        self.db.commit()
        return ids

    def add_live(self, stall_id: str, vendor: str, key: str, started_at: datetime) -> None:
        stall = self.db.get(Stall, stall_id)
        stall.status = stall.live_status = "live"
        self.db.add(LiveSession(id=key, stall_id=stall_id, vendor_id=vendor, livekit_room_name=key, status="live", stream_mode="camera", token_mode="fallback", viewer_count=7, started_at=started_at))

    def load(self, key: str) -> tuple[list[dict], int]:
        self.db.expire_all()
        self.db.expunge_all()
        self.queries = 0
        return get_exhibition_stalls(key, self.db), self.queries

    def test_a_bigger_event_needs_no_more_queries(self) -> None:
        self.make_event("small", 2)
        self.make_event("big", 60)
        _, small = self.load("small")
        stalls, big = self.load("big")
        self.assertEqual((len(stalls), big), (60, small))
        self.assertLessEqual(big, 6)

    def test_each_stall_keeps_its_own_details(self) -> None:
        ids = self.make_event("fair", 3)
        self.db.get(Stall, ids[2]).vendor_id = None
        self.db.get(Product, "fair-v2-p").status = "inactive"
        self.db.add(VendorFollow(id="f1", user_id="admin", vendor_id="fair-v0"))
        self.add_live(ids[0], "fair-v0", "live-now", NOW)
        self.add_live(ids[1], "fair-v1", "stale", NOW - timedelta(days=5))
        self.db.commit()
        stalls, _ = self.load("fair")
        seen = {s["id"]: (s["vendorName"], s["liveStatus"], s["viewerCount"], s["productCount"], s["followerCount"]) for s in stalls}
        self.assertEqual(seen, {
            ids[0]: ("Shop fair-v0", "live", 7, 1, 1),
            ids[1]: ("Shop fair-v1", "offline", 0, 1, 0),
            ids[2]: (None, "offline", 0, 0, 0),
        })
        self.db.expire_all()
        self.assertEqual(self.db.get(LiveSession, "stale").status, "ended")

    def test_viewers_joining_together_are_counted_and_told_apart(self) -> None:
        stall_id = self.make_event("fair", 1)[0]
        self.add_live(stall_id, "fair-v0", "live-now", NOW)
        self.db.commit()
        with Session(self.db.get_bind(), autoflush=False) as other:
            # Both have read the old count before either one joins.
            self.db.get(LiveSession, "live-now").viewer_count
            other.get(LiveSession, "live-now").viewer_count
            first = join_stall_live_session(stall_id, self.db)
            second = join_stall_live_session(stall_id, other)
        self.assertNotEqual(first["livekit"]["identity"], second["livekit"]["identity"])
        self.assertEqual(second["live_session"]["viewerCount"], 9)

    def test_a_product_says_who_sells_it(self) -> None:
        self.make_event("fair", 1)
        self.assertEqual(get_product("fair-v0-p", self.db)["vendorName"], "Shop fair-v0")

    def dashboard(self) -> tuple[dict, int]:
        self.db.expunge_all()
        self.queries = 0
        return analytics_service.get_admin_dashboard(self.db), self.queries

    def test_the_admin_overview_does_not_slow_down_as_it_fills_up(self) -> None:
        def sell(key: str, vendor: str, status: str, quantity: int) -> None:
            self.db.add(Order(id=key, user_id="admin", total_amount=10 * quantity, payment_status=status, order_status="placed"))
            self.db.add(OrderItem(id=f"{key}-i", order_id=key, vendor_id=vendor, product_id=f"{vendor}-p", quantity=quantity, unit_price=10, total_price=10 * quantity))

        self.add_live(self.make_event("small", 2)[0], "small-v0", "live-now", NOW)
        sell("o1", "small-v0", "paid", 2)
        self.db.commit()
        _, small = self.dashboard()
        self.make_event("big", 60)
        for n in range(20):
            sell(f"b{n}", f"big-v{n}", "paid", 3 + n)
        sell("unpaid", "big-v1", "pending", 50)
        self.db.commit()
        data, big = self.dashboard()
        self.assertEqual(big, small)
        self.assertLessEqual(big, 12)
        totals = data["totals"]
        self.assertEqual((totals["orders"], totals["vendors"], totals["stalls"], totals["unassignedStalls"], totals["liveVisitors"]), (22, 62, 62, 0, 7))
        self.assertEqual(totals["revenue"], 10 * (2 + sum(range(3, 23))))
        self.assertEqual(data["vendorPerformance"][0], {"vendorId": "big-v19", "vendor": "Shop big-v19", "revenue": 220, "viewers": 0, "orders": 1})
        self.assertEqual({e["id"]: e["ordersCount"] for e in data["activeExhibitions"]}, {"small": 1, "big": 21})


if __name__ == "__main__":
    unittest.main()
