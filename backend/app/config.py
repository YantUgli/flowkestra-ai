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
    daily_process_limit: int = 500
    fireworks_api_key: SecretStr = SecretStr("")
    fireworks_model: str = "accounts/fireworks/models/deepseek-v4p1-flash-1214"
    gemini_api_key: SecretStr = SecretStr("")
    gemini_model: str = "gemini-3.5-flash-lite"
    tavily_api_key: SecretStr = SecretStr("")

    @property
    def frontend_origins(self) -> list[str]:
        """Isi FRONTEND_ORIGIN yang dipisah koma. Header Origin dari browser tidak memakai garis miring di akhir."""
        origins = (item.strip().rstrip("/") for item in self.frontend_origin.split(","))
        return [origin for origin in origins if origin]


@lru_cache
def pengaturan() -> Pengaturan:
    return Pengaturan()
