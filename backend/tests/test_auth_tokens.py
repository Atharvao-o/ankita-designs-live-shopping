import os
import unittest
from datetime import datetime, timedelta, timezone

# Set before importing the app so a local .env can never point the tests at a real database.
os.environ["DATABASE_URL"] = "postgresql://unused:unused@localhost:1/unused"
os.environ["AUTH_SECRET"] = "test-only-secret-that-is-long-enough"

import jwt
from fastapi import HTTPException, Request
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import User
from app.routes.admin import require_admin
from app.services.auth_context import auth_secret, make_token

SECRET = os.environ["AUTH_SECRET"]


def request_with(token: str) -> Request:
    return Request({"type": "http", "headers": [(b"authorization", f"Bearer {token}".encode())]})


class AuthTokenTests(unittest.TestCase):
    def setUp(self) -> None:
        engine = create_engine("sqlite://")
        User.__table__.create(engine)
        self.db = Session(engine)
        self.admin = User(id="admin-1", name="A", email="a@example.com", phone="", role="admin")
        self.shopper = User(id="user-1", name="U", email="u@example.com", phone="", role="user")
        self.db.add_all([self.admin, self.shopper])
        self.db.commit()
        self.addCleanup(engine.dispose)
        self.addCleanup(self.db.close)

    def assert_status(self, token: str, status: int) -> None:
        with self.assertRaises(HTTPException) as caught:
            require_admin(request_with(token), self.db)
        self.assertEqual(caught.exception.status_code, status)

    def test_valid_token_is_accepted(self) -> None:
        self.assertEqual(require_admin(request_with(make_token(self.admin)), self.db).id, "admin-1")

    def test_old_unsigned_tokens_are_rejected(self) -> None:
        self.assert_status("mvp-token:admin:admin-1", 401)
        self.assert_status("mvp-token-admin-1", 401)

    def test_forged_and_tampered_tokens_are_rejected(self) -> None:
        claims = {"sub": "admin-1", "exp": datetime.now(timezone.utc) + timedelta(hours=1)}
        self.assert_status(jwt.encode(claims, "x" * 40, algorithm="HS256"), 401)
        self.assert_status(jwt.encode(claims, None, algorithm="none"), 401)
        shopper_header, _, shopper_signature = make_token(self.shopper).split(".")
        admin_payload = make_token(self.admin).split(".")[1]
        self.assert_status(f"{shopper_header}.{admin_payload}.{shopper_signature}", 401)

    def test_expired_and_never_expiring_tokens_are_rejected(self) -> None:
        expired = {"sub": "admin-1", "exp": datetime.now(timezone.utc) - timedelta(seconds=1)}
        self.assert_status(jwt.encode(expired, SECRET, algorithm="HS256"), 401)
        self.assert_status(jwt.encode({"sub": "admin-1"}, SECRET, algorithm="HS256"), 401)

    def test_role_comes_from_the_database(self) -> None:
        claims = {"sub": "user-1", "role": "admin", "exp": datetime.now(timezone.utc) + timedelta(hours=1)}
        self.assert_status(jwt.encode(claims, SECRET, algorithm="HS256"), 403)

    def test_missing_or_short_secret_is_refused(self) -> None:
        settings = get_settings()
        self.addCleanup(setattr, settings, "auth_secret", settings.auth_secret)
        for secret in ("", "short"):
            settings.auth_secret = secret
            with self.assertRaises(RuntimeError):
                auth_secret()


if __name__ == "__main__":
    unittest.main()
