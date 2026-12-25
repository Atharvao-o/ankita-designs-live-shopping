import os
import unittest

# Set before importing the app so a local .env can never point the tests at a real database.
os.environ["DATABASE_URL"] = "postgresql://unused:unused@localhost:1/unused"
os.environ["AUTH_SECRET"] = "test-only-secret-that-is-long-enough"

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import Base
from app.routes.auth import register
from app.schemas.user import RegisterRequest


class VendorSignupTests(unittest.TestCase):
    def setUp(self) -> None:
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        self.db = Session(engine)
        self.addCleanup(engine.dispose)
        self.addCleanup(self.db.close)
        settings = get_settings()
        for name in ("vendor_email_verification", "bootstrap_admin_email"):
            self.addCleanup(setattr, settings, name, getattr(settings, name))
        settings.bootstrap_admin_email = ""

    def sign_up(self, verification: bool) -> dict:
        get_settings().vendor_email_verification = verification
        return register(
            RegisterRequest(
                role="vendor", name="Asha", owner_name="Asha", email="asha@example.com", phone="9800000000",
                password="long-enough", business_name="Asha Sarees", business_category="Saree", business_description="Sarees",
            ),
            self.db,
        )

    def test_code_is_skipped_when_off_and_email_stays_unverified(self) -> None:
        vendor = self.sign_up(False)["vendor"]
        self.assertEqual((vendor["status"], vendor["emailVerified"]), ("pending", False))

    def test_code_is_required_when_on(self) -> None:
        with self.assertRaises(HTTPException) as caught:
            self.sign_up(True)
        self.assertEqual(caught.exception.detail["code"], "EMAIL_VERIFICATION_REQUIRED")


if __name__ == "__main__":
    unittest.main()
