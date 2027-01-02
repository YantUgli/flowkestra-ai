from fastapi.testclient import TestClient
from sqlalchemy import text

from app.db import models, models_catatan, models_fase2, models_fase3, models_fase4_5  # noqa: F401
from app.db.base import Base
from app.db.koneksi import mesin
from app.main import app


def test_sehat():
    balasan = TestClient(app).get("/api/v1/sehat")
    assert balasan.status_code == 200
    assert balasan.json() == {"status": "ok", "database": "ok"}


def test_semua_tabel_terbentuk():
    with mesin().connect() as koneksi:
        tabel = set(
            koneksi.scalars(
                text(
                    "select table_name from information_schema.tables "
                    "where table_schema = 'public' and table_type = 'BASE TABLE' "
                    "and table_name <> 'alembic_version'"
                )
            )
        )
    tabel_modul = set(Base.metadata.tables) | {"pemakaian_ai", "percobaan_publik"}
    assert len(tabel_modul) == 88
    assert tabel_modul <= tabel
    assert len(tabel - tabel_modul) == 18  # tabel campaign
