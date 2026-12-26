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
from app.services.password_service import hash_password

NOW = datetime.utcnow()
OPEN = {"shopName": "Asha Silks", "bannerImage": "https://x.test/b.jpg", "vendorLogo": "https://x.test/l.jpg", "password": "long-enough"}

PASSWORD = "long-enough"
PASSWORD_HASH = hash_password(PASSWORD)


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

    def register(self, *rows: tuple, status: str = "approved") -> list[str]:
        """Vendors as they are after signing up, with a password, and after the admin's decision."""
        ids = []
        for name, phone in rows:
            key = f"{name}-{phone}".replace(" ", "")
            self.db.add(User(id=f"u-{key}", name=name, email=f"{key}@x.test".lower(), phone=phone, role="vendor", password_hash=PASSWORD_HASH))
            self.db.flush()
            self.db.add(Vendor(id=f"v-{key}", user_id=f"u-{key}", business_name=f"{name} Pvt Ltd", display_name=name, business_category="Saree", phone=phone, status=status))
            ids.append(f"v-{key}")
        self.db.commit()
        return ids

    def set_up(self, *vendor_ids: str) -> dict:
        response = self.post("/admin/exhibitions/fair/vendors", json={"vendorIds": vendor_ids}, headers=self.admin)
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def add(self, *rows: tuple) -> dict:
        return self.set_up(*self.register(*rows))

    def login(self, login_id: str, password: str = PASSWORD) -> dict:
        response = self.post("/auth/login", json={"email": login_id, "password": password})
        self.assertEqual(response.status_code, 200, response.text)
        return {"Authorization": f"Bearer {response.json()['token']}"}

    def add_product(self, vendor_id: str, stall_id: str) -> None:
        self.db.add(Product(id=f"p-{vendor_id}", vendor_id=vendor_id, stall_id=stall_id, title="Saree", description="", price=100, compare_at_price=100, images=[], stock=1, status="active"))
        self.db.commit()

    def test_only_admins_can_set_up_stalls_or_see_links(self) -> None:
        self.register(("Asha", "9800000001"))
        for headers, status in (({}, 401), (self.login("9800000001"), 403)):
            self.assertEqual(self.get("/admin/exhibitions/fair/invites", headers=headers).status_code, status)
            self.assertEqual(self.post("/admin/exhibitions/fair/vendors", json={"vendorIds": ["x"]}, headers=headers).status_code, status)

    def test_only_approved_vendors_get_a_stall_and_link(self) -> None:
        waiting = [self.register((status, f"980000001{n}"), status=status)[0] for n, status in enumerate(("pending", "changes_requested", "rejected"))]
        good = self.register(("Asha", "9800000001"), ("Ravi", "9800000002"), ("Sunil", "9800000003"))
        result = self.set_up(*waiting, "missing", *good, good[0])
        self.assertEqual((result["added"], [row["vendorId"] for row in result["skipped"]]), (3, [*waiting, "missing"]))
        self.assertEqual([row["stallCode"] for row in result["invites"]], ["A01", "A02", "A03"])
        self.assertEqual(self.db.get(Exhibition, "fair").stall_count, 3)
        self.assertIsNone(self.db.scalar(select(Stall).where(Stall.vendor_id.in_(waiting))))

    def test_same_vendor_twice_adds_nothing(self) -> None:
        vendor_id = self.register(("Asha", "9800000001"))[0]
        self.set_up(vendor_id)
        again = self.set_up(vendor_id)
        self.assertEqual((again["added"], len(again["skipped"]), len(again["invites"])), (0, 1, 1))

    def test_vendor_who_already_has_a_stall_keeps_it(self) -> None:
        vendor_id = self.register(("Asha", "9800000001"))[0]
        stall = self.db.scalars(select(Stall).order_by(Stall.position_index.desc())).first()
        stall.vendor_id, stall.banner_image = vendor_id, "https://x.test/mine.jpg"
        self.db.commit()
        self.assertEqual([row["stallCode"] for row in self.set_up(vendor_id)["invites"]], ["A02"])
        self.assertEqual(self.db.scalars(select(Stall.banner_image).where(Stall.vendor_id == vendor_id)).all(), ["https://x.test/mine.jpg"])

    def test_vendor_removed_and_added_again_gets_a_new_link(self) -> None:
        first = self.add(("Asha", "9800000001"))["invites"][0]
        self.db.scalar(select(Stall).where(Stall.vendor_id == first["vendorId"])).vendor_id = None
        self.db.commit()
        second = self.set_up(first["vendorId"])["invites"][0]
        self.assertEqual(self.get(f"/invites/{first['token']}").status_code, 404)
        self.assertEqual((self.get(f"/invites/{second['token']}").status_code, second["stage"]), (200, "new"))

    def test_full_setup_needs_the_vendors_own_login(self) -> None:
        invite = self.add(("Asha", "98000 00001"), ("Ravi", "9800000002"))["invites"][0]
        token = invite["token"]
        self.assertEqual(invite["phone"], "+919800000001")
        info = self.get(f"/invites/{token}").json()
        self.assertTrue(info["needsLogin"])
        self.assertEqual(self.post(f"/invites/{token}/accept").status_code, 409)
        self.assertEqual(self.post(f"/invites/{token}/accept", headers=self.login("9800000002")).status_code, 409)

        headers = self.login("9800000001")
        self.assertEqual(self.post(f"/invites/{token}/accept", headers=headers).status_code, 200)
        self.assertEqual(self.get("/admin/exhibitions/fair/invites", headers=self.admin).json()[0]["stage"], "started")
        self.assertEqual(self.post(f"/invites/{token}/open", json=OPEN, headers=headers).json()["detail"]["code"], "NO_PRODUCTS")
        self.add_product(info["vendorId"], info["stallId"])
        self.assertEqual(self.post(f"/invites/{token}/open", json=OPEN).status_code, 403)
        self.assertEqual(self.post(f"/invites/{token}/open", json=OPEN, headers=headers).status_code, 200)

        invite = self.get("/admin/exhibitions/fair/invites", headers=self.admin).json()[0]
        self.assertEqual((invite["stage"], invite["shopName"], invite["products"]), ("ready", "Asha Silks", 1))
        self.assertEqual(self.db.get(Vendor, info["vendorId"]).business_name, "Asha Pvt Ltd")
        self.login("9800000001")

    def test_reset_link_asks_for_a_new_password(self) -> None:
        invite = self.add(("Asha", "9800000001"))["invites"][0]
        self.assertEqual(self.post(f"/admin/invites/{invite['id']}/renew", headers=self.admin).status_code, 200)
        token = self.get("/admin/exhibitions/fair/invites", headers=self.admin).json()[0]["token"]
        info = self.get(f"/invites/{token}").json()
        headers = self.accept(token)
        self.add_product(info["vendorId"], info["stallId"])
        self.assertEqual(self.post(f"/invites/{token}/open", json={**OPEN, "password": "short"}, headers=headers).status_code, 400)
        self.assertEqual(self.post(f"/invites/{token}/open", json={**OPEN, "password": "brand-new-one"}, headers=headers).status_code, 200)
        self.assertEqual(self.post(f"/invites/{token}/accept").status_code, 409)
        self.login("9800000001", "brand-new-one")
        self.assertEqual(self.post("/auth/login", json={"email": "9800000001", "password": PASSWORD}).status_code, 401)

    def test_login_by_phone_or_email(self) -> None:
        self.register(("Asha", "98000 00001"))
        self.db.add(User(id="shopper", name="S", email="s@x.test", phone="+919800000001", role="user", password_hash=hash_password("shopper-pass")))
        self.db.commit()
        for login_id in ("9800000001", "+91 98000-00001", "09800000001", "asha-9800000001@x.test"):
            self.login(login_id)
        response = self.post("/auth/login", json={"email": "9800000001", "password": "shopper-pass"})
        self.assertEqual(response.json()["user"]["id"], "shopper")
        self.assertEqual(self.post("/auth/login", json={"email": "9800000001", "password": "wrong-one"}).status_code, 401)

    def test_vendor_rejected_later_cannot_use_the_link(self) -> None:
        invite = self.add(("Asha", "9800000001"))["invites"][0]
        headers = self.login("9800000001")
        self.db.get(Vendor, invite["vendorId"]).status = "rejected"
        self.db.commit()
        self.assertEqual(self.post(f"/invites/{invite['token']}/accept", headers=headers).status_code, 403)

    def accept(self, token: str) -> dict:
        response = self.post(f"/invites/{token}/accept")
        self.assertEqual(response.status_code, 200, response.text)
        return {"Authorization": f"Bearer {response.json()['token']}"}

    def test_one_vendor_cannot_open_anothers_stall(self) -> None:
        first, second = self.add(("Asha", "9800000001"), ("Ravi", "9800000002"))["invites"]
        self.add_product(first["vendorId"], self.get(f"/invites/{first['token']}").json()["stallId"])
        headers = self.login("9800000002")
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
        self.assertEqual(self.post(f"/invites/{token}/accept", headers=self.login("9800000001")).status_code, 410)

    def test_two_hundred_vendors_in_one_go(self) -> None:
        result = self.add(*[(f"Shop {n}", str(9800000000 + n)) for n in range(200)])
        self.assertEqual((result["added"], len(result["invites"])), (200, 200))
        self.assertEqual(len(set(self.db.scalars(select(VendorInvite.vendor_id)))), 200)


if __name__ == "__main__":
    unittest.main()
