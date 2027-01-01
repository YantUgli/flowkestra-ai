import os
from collections.abc import Generator

from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import NullPool

from app.config import get_settings
from app.db.base import Base


def _normalize_database_url(database_url: str) -> str:
    url = (database_url or "").strip()
    if os.environ.get("VERCEL") and url in {"sqlite:///./flowkestra_v2.db", "sqlite:///./flowkestra_v2_local.db", ""}:
        return "sqlite:////tmp/flowkestra_v2.db"
    if url.startswith("postgres://"):
        return "postgresql+psycopg://" + url[len("postgres://"):]
    if url.startswith("postgresql://") and not url.startswith("postgresql+"):
        return "postgresql+psycopg://" + url[len("postgresql://"):]
    return url or "sqlite:///./flowkestra_v2.db"


def _build_engine(database_url: str) -> Engine:
    norm_url = _normalize_database_url(database_url)
    is_sqlite = norm_url.startswith("sqlite")
    if is_sqlite:
        eng = create_engine(
            norm_url,
            connect_args={"check_same_thread": False},
            future=True,
        )
        @event.listens_for(eng, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record):  # type: ignore[no-untyped-def]
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()
        return eng
    kwargs: dict = {"pool_pre_ping": True, "future": True}
    if os.environ.get("VERCEL"):
        kwargs["poolclass"] = NullPool
    return create_engine(norm_url, **kwargs)


settings = get_settings()
engine = _build_engine(settings.database_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def init_db() -> None:
    # Ensure all models are registered before metadata creation.
    from app.db import models  # noqa: F401
    from app.db import models_fase2  # noqa: F401
    from app.db import models_fase3  # noqa: F401
    from app.db import models_fase4_5  # noqa: F401

    Base.metadata.create_all(bind=engine)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
