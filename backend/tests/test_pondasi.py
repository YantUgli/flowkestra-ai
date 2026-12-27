from fastapi.testclient import TestClient
from sqlalchemy import text

from app.db.koneksi import mesin
from app.main import app


def test_sehat():
    balasan = TestClient(app).get("/api/v1/sehat")
    assert balasan.status_code == 200
    assert balasan.json() == {"status": "ok", "database": "ok"}


def test_18_tabel_terbentuk():
    with mesin().connect() as koneksi:
        jumlah = koneksi.scalar(
            text(
                "select count(*) from information_schema.tables "
                "where table_schema = 'public' and table_type = 'BASE TABLE' "
                "and table_name <> 'alembic_version'"
            )
        )
    assert jumlah == 18
