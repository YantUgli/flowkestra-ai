import hashlib
import hmac
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

BERKAS_ENV = Path(__file__).resolve().parents[1] / ".env"


class Pengaturan(BaseSettings):
    """Dibaca dari environment variable, atau dari backend/.env saat di laptop."""

    model_config = SettingsConfigDict(env_file=BERKAS_ENV, extra="ignore")

    database_url: str
    database_url_unpooled: str
    frontend_origin: str = "http://localhost:3000"
    token_secret: SecretStr = Field(min_length=32)
    room_process_limit: int = 40
    demo_limit_per_visitor: int = 20
    demo_limit_daily: int = 300
    demo_sample_data: bool = True
    daily_process_limit: int = 500
    fireworks_api_key: SecretStr = SecretStr("")
    fireworks_model: str = "accounts/fireworks/models/deepseek-v4p1-flash-1214"
    gemini_api_key: SecretStr = SecretStr("")
    gemini_model: str = "gemini-3.5-flash-lite"
    tavily_api_key: SecretStr = SecretStr("")
    openai_api_key: SecretStr = SecretStr("")
    session_ttl_days: int = 30
    invite_ttl_days: int = 7
    admin_email: str = ""
    workspace_ai_daily_limit: int = 100
    workspace_files_limit_mb: int = 25
    browser_service_url: str = ""
    browser_service_secret: SecretStr = SecretStr("")
    workspace_browser_hourly_limit: int = 120
    browser_hourly_limit: int = 600

    @property
    def frontend_origins(self) -> list[str]:
        """Isi FRONTEND_ORIGIN yang dipisah koma. Header Origin dari browser tidak memakai garis miring di akhir."""
        origins = (item.strip().rstrip("/") for item in self.frontend_origin.split(","))
        return [origin for origin in origins if origin]


@lru_cache
def pengaturan() -> Pengaturan:
    return Pengaturan()


@dataclass(frozen=True)
class ModuleSettings:
    """Pengaturan dalam bentuk yang dipakai modul bisnis (app/api/routers dan app/domain)."""

    auth_secret: str
    session_ttl_days: int
    invite_ttl_days: int
    gemini_api_key: str
    openai_api_key: str
    admin_email: str


@lru_cache
def get_settings() -> ModuleSettings:
    cfg = pengaturan()
    # Kunci turunan, supaya sesi email dan brankas kunci tidak memakai kunci token demo secara langsung
    secret = hmac.new(cfg.token_secret.get_secret_value().encode(), b"modul-bisnis", hashlib.sha256).hexdigest()
    return ModuleSettings(
        auth_secret=secret,
        session_ttl_days=cfg.session_ttl_days,
        invite_ttl_days=cfg.invite_ttl_days,
        gemini_api_key=cfg.gemini_api_key.get_secret_value(),
        openai_api_key=cfg.openai_api_key.get_secret_value(),
        admin_email=cfg.admin_email.strip().lower(),
    )
