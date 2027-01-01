from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = "sqlite:///./flowkestra_v2.db"
    auth_secret: str = "dev-flowkestra-v2-secret-change-in-production"
    cors_origins: str = "http://localhost:3020,http://localhost:3000,https://flowkestra-web.vercel.app"
    storage_dir: str = "./storage"
    pgvector_enabled: bool = False
    site_url: str = "http://localhost:3020"
    session_ttl_days: int = 30
    invite_ttl_days: int = 7
    gemini_api_key: str = ""
    openai_api_key: str = ""

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
