from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Request
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models.user import User

TOKEN_LIFETIME = timedelta(days=7)


def auth_secret() -> str:
    secret = get_settings().auth_secret.strip()
    if len(secret) < 32:
        raise RuntimeError(
            "AUTH_SECRET must be set to a random value of at least 32 characters. "
            'Generate one with: python -c "import secrets; print(secrets.token_urlsafe(48))"'
        )
    return secret


def make_token(user: User) -> str:
    # The role is left out on purpose: it is always read from the database.
    expires_at = datetime.now(timezone.utc) + TOKEN_LIFETIME
    return jwt.encode({"sub": user.id, "exp": expires_at}, auth_secret(), algorithm="HS256")


def user_id_from_request(request: Request) -> str | None:
    authorization = request.headers.get("authorization", "")
    if not authorization.lower().startswith("bearer "):
        return None
    token = authorization.split(" ", 1)[1].strip()
    try:
        return jwt.decode(token, auth_secret(), algorithms=["HS256"], options={"require": ["exp", "sub"]})["sub"]
    except jwt.InvalidTokenError:
        return None


def current_user_from_request(request: Request, db: Session) -> User | None:
    user_id = user_id_from_request(request)
    if not user_id:
        return None
    return db.get(User, user_id)
