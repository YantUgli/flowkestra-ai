"""Encrypted server-side platform secret vault (Fernet AES-128-CBC + HMAC-SHA256)."""
import base64
import hashlib
import os

from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db.models_fase4_5 import SaasPlatformSecret

SAAS_SECRET_CATALOG = [
    {
        "key": "OPENAI_API_KEY",
        "label": "AI Gateway Key (OpenAI / Compatible)",
        "category": "AI",
        "placeholder": "sk-...",
    },
    {
        "key": "GEMINI_API_KEY",
        "label": "Google Gemini API Key",
        "category": "AI",
        "placeholder": "AIza...",
    },
    {
        "key": "PAYMENT_SECRET_KEY",
        "label": "Payment Gateway Secret Key (Stripe / Midtrans / Sandbox)",
        "category": "Payments",
        "placeholder": "sandbox_test_1234, sk_test_..., or SB-Mid-server-...",
    },
    {
        "key": "PAYMENT_WEBHOOK_SECRET",
        "label": "Payment Webhook Signing Secret",
        "category": "Payments",
        "placeholder": "whsec_...",
    },
    {
        "key": "SMTP_PASSWORD",
        "label": "SMTP Password",
        "category": "Email",
        "placeholder": "16-char Gmail App Password or SMTP password",
    },
    {
        "key": "GOOGLE_CLIENT_ID",
        "label": "Google Workspace OAuth Client ID",
        "category": "Integrations",
        "placeholder": "...apps.googleusercontent.com",
    },
    {
        "key": "GOOGLE_CLIENT_SECRET",
        "label": "Google Workspace OAuth Client Secret",
        "category": "Integrations",
        "placeholder": "GOCSPX-...",
    },
]

ALLOWED_SECRET_KEYS = {item["key"] for item in SAAS_SECRET_CATALOG}


def _fernet() -> Fernet:
    cfg = get_settings()
    digest = hashlib.sha256(cfg.auth_secret.encode("utf-8")).digest()
    key = base64.urlsafe_b64encode(digest)
    return Fernet(key)


def mask_secret(raw: str) -> str:
    trimmed = (raw or "").strip()
    if len(trimmed) <= 4:
        return "••••"
    return f"••••{trimmed[-4:]}"


def encrypt_secret(raw: str) -> str:
    return _fernet().encrypt(raw.encode("utf-8")).decode("ascii")


def decrypt_secret(encrypted: str) -> str | None:
    if not encrypted:
        return None
    try:
        return _fernet().decrypt(encrypted.encode("ascii")).decode("utf-8")
    except (InvalidToken, ValueError, TypeError):
        return None


def get_decrypted_secret(db: Session, key: str) -> str | None:
    row = db.get(SaasPlatformSecret, key)
    if row:
        val = decrypt_secret(row.encrypted_value)
        if val:
            return val.strip()
    env_val = os.environ.get(key, "").strip()
    if env_val:
        return env_val
    cfg = get_settings()
    if key == "GEMINI_API_KEY" and cfg.gemini_api_key.strip():
        return cfg.gemini_api_key.strip()
    if key == "OPENAI_API_KEY" and cfg.openai_api_key.strip():
        return cfg.openai_api_key.strip()
    return None
