from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str = "postgresql://postgres:postgres@localhost:5432/ankita_expoverse"
    auth_secret: str = ""
    redis_url: str = "redis://localhost:6379"
    livekit_api_key: str = ""
    livekit_api_secret: str = ""
    livekit_url: str = ""
    frontend_url: str = "http://localhost:3000"
    allowed_origins: str = ""
    allowed_origin_regex: str = ""
    bootstrap_admin_email: str = ""
    bootstrap_admin_password: str = ""
    bootstrap_admin_name: str = "Ankita Admin"
    google_client_id: str = ""
    cloudinary_cloud_name: str = ""
    cloudinary_api_key: str = ""
    cloudinary_api_secret: str = ""
    enforce_live_slot_gating: bool = False
    live_session_stale_minutes: int = 240
    otp_expiry_seconds: int = 300
    otp_resend_cooldown_seconds: int = 45
    otp_max_attempts: int = 5
    otp_debug_response: bool = False
    otp_provider: str = "twilio"
    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    twilio_from_phone: str = ""
    fast2sms_api_key: str = ""
    fast2sms_otp_id: str = ""
    fast2sms_api_url: str = "https://www.fast2sms.com/dev/otp/send"
    fast2sms_variables_values: str = ""
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from_email: str = ""
    smtp_from_name: str = "Ankita Designs"
    smtp_use_tls: bool = True
    smtp_use_ssl: bool = False
    # Off until email delivery works. Turn on together with NEXT_PUBLIC_VENDOR_EMAIL_VERIFICATION in the frontend.
    vendor_email_verification: bool = False
    email_otp_expiry_seconds: int = 600
    email_otp_resend_cooldown_seconds: int = 60
    email_otp_max_attempts: int = 5
    email_verification_valid_seconds: int = 7200
    email_otp_debug_response: bool = False

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()
