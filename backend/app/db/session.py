"""Sesi ORM untuk modul bisnis. Databasenya sama dengan modul campaign, dan tabelnya dibuat lewat migrasi."""
from collections.abc import Generator
from typing import Any, TypeVar

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, sessionmaker

from app.db.base import Base
from app.db.koneksi import mesin

Row = TypeVar("Row", bound=Base)

SessionLocal = sessionmaker(bind=mesin(), autoflush=False, autocommit=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_or_create(db: Session, model: type[Row], key: str, value: str, **defaults: Any) -> Row:
    """Mengambil satu-satunya baris milik `value`, atau membuatnya. Kolom `key` harus unik."""
    owned = select(model).where(getattr(model, key) == value)
    row = db.scalar(owned)
    if row is None:
        db.flush()
        # Dua permintaan pertama bisa datang bersamaan. Yang kalah cepat memakai baris yang sudah ada.
        db.execute(insert(model).values({key: value, **defaults}).on_conflict_do_nothing(index_elements=[key]))
        row = db.scalars(owned).one()
    return row
