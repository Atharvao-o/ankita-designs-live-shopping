import os
import threading
import time
import unittest
from datetime import datetime, timedelta

# Set before importing the app so a local .env can never point the tests at a real database.
os.environ["DATABASE_URL"] = "postgresql://unused:unused@localhost:1/unused"
os.environ["AUTH_SECRET"] = "test-only-secret-that-is-long-enough"

import requests
import uvicorn
from sqlalchemy import create_engine, event as db_event, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.config import get_settings
from app.database import Base, get_db
from app.main import app
from app.models import Exhibition, Product, Stall, User, Vendor, VendorInvite
from app.services.auth_context import make_token
from app.services.db_data_service import generate_stalls_for_exhibition

NOW = datetime.utcnow()
OPEN = {"shopName": "Asha Silks", "bannerImage": "https://x.test/b.jpg", "vendorLogo": "https://x.test/l.jpg", "password": "long-enough"}


class VendorInviteTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        # Startup is off because it needs the real database.
        cls.server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=0, lifespan="off", log_level="error"))
        cls.thread = threading.Thread(target=cls.server.run, daemon=True)
        cls.thread.start()
        while not cls.server.started:
            time.sleep(0.01)
        cls.url = "http://127.0.0.1:%d" % cls.server.servers[0].sockets[0].getsockname()[1]

    @classmethod
    def tearDownClass(cls) -> None:
        cls.server.should_exit = True
        cls.thread.join()

    def setUp(self) -> None:
        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        # Postgres refuses rows saved in the wrong order, so make SQLite do the same.
        db_event.listen(engine, "connect", lambda connection, _: connection.execute("PRAGMA foreign_keys=ON"))
        Base.metadata.create_all(engine)
        self.db = Session(engine)
        self.addCleanup(engine.dispose)
        self.addCleanup(self.db.close)
        settings = get_settings()
        self.addCleanup(setattr, settings, "bootstrap_admin_email", settings.bootstrap_admin_email)
        settings.bootstrap_admin_email = ""
        app.dependency_overrides[get_db] = lambda: self.db
        self.addCleanup(app.dependency_overrides.clear)
        self.http = requests.Session()
        self.addCleanup(self.http.close)

        admin = User(id="admin", name="Admin", email="a@x.test", phone="", role="admin")
        event = Exhibition(id="fair", title="Fair", description="", stall_count=2, start_at=NOW, end_at=NOW + timedelta(days=2), status="live", created_by_admin_id="admin")
        self.db.add_all([admin, event])
        generate_stalls_for_exhibition(self.db, event, 2)
        self.db.commit()
        self.admin = {"Authorization": f"Bearer {make_token(admin)}"}

    def get(self, path: str, **options) -> requests.Response:
        return self.http.get(self.url + path, timeout=20, **options)

    def post(self, path: str, **options) -> requests.Response:
        return self.http.post(self.url + path, timeout=20, **options)

    def add(self, *rows: tuple) -> dict:
        body = {"vendors": [{"name": name, "phone": phone, "category": "Saree"} for name, phone in rows]}
        response = self.post("/admin/exhibitions/fair/vendors", json=body, headers=self.admin)
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def accept(self, token: str) -> dict:
        response = self.post(f"/invites/{token}/accept")
        self.assertEqual(response.status_code, 200, response.text)
        return {"Authorization": f"Bearer {response.json()['token']}"}

    def add_product(self, vendor_id: str, stall_id: str) -> None:
        self.db.add(Product(id=f"p-{vendor_id}", vendor_id=vendor_id, stall_id=stall_id, title="Saree", description="", price=100, compare_at_price=100, images=[], stock=1, status="active"))
        self.db.commit()

    def test_only_admins_can_add_vendors_or_see_links(self) -> None:
        for headers, status in (({}, 401), (self.accept(self.add(("Asha", "9800000001"))["invites"][0]["token"]), 403)):
            self.assertEqual(self.get("/admin/exhibitions/fair/invites", headers=headers).status_code, status)
            self.assertEqual(self.post("/admin/exhibitions/fair/vendors", json={"vendors": [{"name": "A", "phone": "1"}]}, headers=headers).status_code, status)

    def test_adds_good_rows_makes_more_stalls_and_returns_bad_rows(self) -> None:
        result = self.add(("Asha", "98000 00001"), ("Bad", "98000"), ("Typo", "98000000012"), ("Twice", "+91 9800000001"), ("", "9800000005"), ("Ravi", "09800000002"), ("Sunil", "9800000003"))
        self.assertEqual(result["added"], 3)
        self.assertEqual([row["index"] for row in result["skipped"]], [1, 2, 3, 4])
        self.assertEqual([row["stallCode"] for row in result["invites"]], ["A01", "A02", "A03"])
        self.assertEqual(self.db.get(Exhibition, "fair").stall_count, 3)

    def test_same_list_twice_adds_nothing(self) -> None:
        self.add(("Asha", "9800000001"))
        again = self.add(("Asha", "9800000001"))
        self.assertEqual((again["added"], again["skipped"][0]["reason"], len(again["invites"])), (0, "Already has a stall here", 1))

    def test_unreviewed_account_with_the_same_phone_never_gets_the_stall(self) -> None:
        self.db.add(User(id="u", name="X", email="x@x.test", phone="9800000009", role="vendor"))
        self.db.add(Vendor(id="v", user_id="u", business_name="X", display_name="X", phone="9800000009", status="pending"))
        self.db.commit()
        self.assertEqual(self.add(("Asha", "9800000009"))["added"], 0)
        self.assertIsNone(self.db.scalar(select(Stall).where(Stall.vendor_id == "v")))

    def test_full_setup_then_link_needs_the_password(self) -> None:
        token = self.add(("Asha", "9800000001"))["invites"][0]["token"]
        info = self.get(f"/invites/{token}").json()
        headers = self.accept(token)
        self.assertEqual(self.post(f"/invites/{token}/open", json=OPEN, headers=headers).json()["detail"]["code"], "NO_PRODUCTS")
        self.add_product(info["vendorId"], info["stallId"])
        self.assertEqual(self.post(f"/invites/{token}/open", json={**OPEN, "password": "short"}, headers=headers).status_code, 400)
        self.assertEqual(self.post(f"/invites/{token}/open", json=OPEN).status_code, 403)
        self.assertEqual(self.post(f"/invites/{token}/open", json=OPEN, headers=headers).status_code, 200)

        self.assertEqual(self.post(f"/invites/{token}/accept").status_code, 409)
        self.assertEqual(self.post("/auth/login", json={"email": "98000 00001", "password": "long-enough"}).status_code, 200)
        self.assertEqual(self.post("/auth/login", json={"email": "9800000001", "password": "wrong-one"}).status_code, 401)
        invite = self.get("/admin/exhibitions/fair/invites", headers=self.admin).json()[0]
        self.assertEqual((invite["stage"], invite["shopName"], invite["products"]), ("ready", "Asha Silks", 1))

    def test_one_vendor_cannot_open_anothers_stall(self) -> None:
        first, second = self.add(("Asha", "9800000001"), ("Ravi", "9800000002"))["invites"]
        self.add_product(first["vendorId"], self.get(f"/invites/{first['token']}").json()["stallId"])
        headers = self.accept(second["token"])
        self.assertEqual(self.post(f"/invites/{first['token']}/open", json=OPEN, headers=headers).status_code, 403)

    def test_changed_or_renewed_links_stop_working(self) -> None:
        invite = self.add(("Asha", "9800000001"))["invites"][0]
        for bad in (invite["id"], f"{invite['id']}.", invite["token"][:-1] + ("0" if invite["token"][-1] != "0" else "1"), "é.é"):
            self.assertEqual(self.get(f"/invites/{bad}").status_code, 404)
        self.assertEqual(self.post(f"/admin/invites/{invite['id']}/renew", headers=self.admin).status_code, 200)
        self.assertEqual(self.post(f"/invites/{invite['token']}/accept").status_code, 404)
        self.accept(self.get("/admin/exhibitions/fair/invites", headers=self.admin).json()[0]["token"])

    def test_link_stops_when_the_exhibition_ends(self) -> None:
        token = self.add(("Asha", "9800000001"))["invites"][0]["token"]
        self.db.get(Exhibition, "fair").end_at = NOW - timedelta(minutes=1)
        self.db.commit()
        self.assertEqual(self.post(f"/invites/{token}/accept").status_code, 410)

    def test_two_hundred_vendors_in_one_go(self) -> None:
        result = self.add(*[(f"Shop {n}", str(9800000000 + n)) for n in range(200)])
        self.assertEqual((result["added"], len(result["invites"])), (200, 200))
        self.assertEqual(len(set(self.db.scalars(select(VendorInvite.vendor_id)))), 200)


if __name__ == "__main__":
    unittest.main()
