from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BERKAS_ENV = Path(__file__).resolve().parents[1] / ".env"


class Pengaturan(BaseSettings):
    """Dibaca dari environment variable, atau dari backend/.env saat di laptop."""

    model_config = SettingsConfigDict(env_file=BERKAS_ENV, extra="ignore")

    database_url: str
    database_url_unpooled: str
    frontend_origin: str = "http://localhost:3000"


@lru_cache
def pengaturan() -> Pengaturan:
    return Pengaturan()
