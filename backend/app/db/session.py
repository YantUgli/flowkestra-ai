"""Sesi ORM untuk modul bisnis. Databasenya sama dengan modul campaign, dan tabelnya dibuat lewat migrasi."""
from collections.abc import Generator

from sqlalchemy.orm import Session, sessionmaker

from app.db.koneksi import mesin

SessionLocal = sessionmaker(bind=mesin(), autoflush=False, autocommit=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
