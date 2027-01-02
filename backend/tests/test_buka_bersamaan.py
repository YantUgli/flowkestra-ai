"""Tes balapan deterministik saat workspace atau halaman dibuka bersamaan untuk pertama kali."""
import threading
import time

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.api.routers import knowledge, workspaces
from app.api.routers.agents_rooms import _ensure_room, ensure_gia_agent
from app.api.routers.auth import _get_or_create_user_settings
from app.api.routers.crm_core import ensure_crm_settings
from app.api.routers.crm_tickets_support import _get_or_create_support_doc
from app.db.koneksi import mesin
from app.db.models_fase4_5 import Agent, Room
from app.db.session import SessionLocal
from app.main import app


@pytest.fixture
def ws_id(make_room) -> str:
    """Membuat workspace nyata di database untuk menguji akses lintas sesi."""
    room = make_room()
    response = TestClient(app).get("/api/v1/workspaces", headers=room.headers["owner"])
    assert response.status_code == 200, response.text
    return room.company


def _wait_until_blocked(pid: int, thread: threading.Thread, timeout: float = 5.0) -> bool:
    """Menunggu sampai koneksi backend pid tertahan pada kunci PostgreSQL (dengan batas waktu)."""
    deadline = time.monotonic() + timeout
    with mesin().connect() as observer:
        while time.monotonic() < deadline and thread.is_alive():
            wait_type = observer.execute(
                text("select wait_event_type from pg_stat_activity where pid = :pid"),
                {"pid": pid},
            ).scalar()
            observer.rollback()
            if wait_type == "Lock":
                return True
            time.sleep(0.05)
    return False


def test_ensure_gia_agent_kalah_balapan(ws_id: str) -> None:
    """Saat sesi kedua kalah balapan insert gia_<ws>, ia mengembalikan baris sesi 1 dan menjaga kerja tertunda."""
    gia_id = f"gia_{ws_id}"
    pending_room_id = f"pending_{ws_id}"
    started = threading.Event()
    pid_holder: dict[str, int] = {}
    result: dict[str, object] = {}

    def worker() -> None:
        with SessionLocal() as session2:
            pid_holder["pid"] = session2.execute(text("select pg_backend_pid()")).scalar_one()
            # Kerja tertunda milik pemanggil tidak boleh hilang ketika savepoint di-rollback.
            session2.add(Room(id=pending_room_id, workspace_id=ws_id, name="Tertunda", room_kind="project"))
            started.set()
            try:
                result["row"] = ensure_gia_agent(session2, ws_id)
                session2.commit()
            except BaseException as exc:  # noqa: BLE001
                result["error"] = exc

    session1 = SessionLocal()
    thread = threading.Thread(target=worker, daemon=True)
    committed = False
    try:
        session1.add(
            Agent(
                id=gia_id,
                workspace_id=ws_id,
                name="GIA",
                description="Baris pemenang sesi 1",
                is_gia=True,
            )
        )
        session1.flush()

        thread.start()
        assert started.wait(timeout=5.0), "Thread pekerja tidak mulai dalam 5 detik"
        assert _wait_until_blocked(pid_holder["pid"], thread, timeout=5.0), (
            "Thread pekerja tidak tertahan pada kunci insert dalam 5 detik"
        )
        assert thread.is_alive()

        session1.commit()
        committed = True
        thread.join(timeout=10.0)
        assert not thread.is_alive(), "Thread pekerja belum selesai dalam 10 detik"
    finally:
        if not committed:
            session1.rollback()
        session1.close()
        if thread.is_alive():
            thread.join(timeout=5.0)

    assert "error" not in result, f"ensure_gia_agent gagal: {result.get('error')!r}"
    row = result["row"]
    assert isinstance(row, Agent)
    assert row.id == gia_id
    assert row.description == "Baris pemenang sesi 1"

    with SessionLocal() as check:
        gia_count = check.execute(
            text("select count(*) from agents where id = :id"), {"id": gia_id}
        ).scalar_one()
        pending_count = check.execute(
            text("select count(*) from rooms where id = :id"), {"id": pending_room_id}
        ).scalar_one()
    assert gia_count == 1
    assert pending_count == 1


def test_ensure_room_kalah_balapan(ws_id: str) -> None:
    """Saat sesi kedua kalah balapan insert ruang aplikasi, ia mengembalikan baris sesi 1 dan menjaga kerja tertunda."""
    room_id = f"app_{ws_id}_office"
    pending_agent_id = f"pending_{ws_id}"
    started = threading.Event()
    pid_holder: dict[str, int] = {}
    result: dict[str, object] = {}

    def worker() -> None:
        with SessionLocal() as session2:
            pid_holder["pid"] = session2.execute(text("select pg_backend_pid()")).scalar_one()
            # Kerja tertunda milik pemanggil tidak boleh hilang ketika savepoint di-rollback.
            session2.add(Agent(id=pending_agent_id, workspace_id=ws_id, name="Agen Tertunda"))
            started.set()
            try:
                result["row"] = _ensure_room(session2, room_id, ws_id, "Workspace Co-Pilot", "app", "office")
                session2.commit()
            except BaseException as exc:  # noqa: BLE001
                result["error"] = exc

    session1 = SessionLocal()
    thread = threading.Thread(target=worker, daemon=True)
    committed = False
    try:
        session1.add(
            Room(
                id=room_id,
                workspace_id=ws_id,
                name="Ruang pemenang sesi 1",
                room_kind="app",
                area_key="office",
            )
        )
        session1.flush()

        thread.start()
        assert started.wait(timeout=5.0), "Thread pekerja tidak mulai dalam 5 detik"
        assert _wait_until_blocked(pid_holder["pid"], thread, timeout=5.0), (
            "Thread pekerja tidak tertahan pada kunci insert dalam 5 detik"
        )
        assert thread.is_alive()

        session1.commit()
        committed = True
        thread.join(timeout=10.0)
        assert not thread.is_alive(), "Thread pekerja belum selesai dalam 10 detik"
    finally:
        if not committed:
            session1.rollback()
        session1.close()
        if thread.is_alive():
            thread.join(timeout=5.0)

    assert "error" not in result, f"_ensure_room gagal: {result.get('error')!r}"
    row = result["row"]
    assert isinstance(row, Room)
    assert row.id == room_id
    assert row.name == "Ruang pemenang sesi 1"

    with SessionLocal() as check:
        room_count = check.execute(
            text("select count(*) from rooms where id = :id"), {"id": room_id}
        ).scalar_one()
        pending_count = check.execute(
            text("select count(*) from agents where id = :id"), {"id": pending_agent_id}
        ).scalar_one()
    assert room_count == 1
    assert pending_count == 1


def test_panggilan_kedua_mengembalikan_baris_yang_sama(ws_id: str) -> None:
    """Panggilan ulang biasa pada ensure_gia_agent dan _ensure_room mengembalikan baris yang sama."""
    room_id = f"app_{ws_id}_office"
    with SessionLocal() as db:
        gia1 = ensure_gia_agent(db, ws_id)
        gia2 = ensure_gia_agent(db, ws_id)
        assert gia1.id == gia2.id == f"gia_{ws_id}"
        assert gia1.created_at == gia2.created_at

        room1 = _ensure_room(db, room_id, ws_id, "Workspace Co-Pilot", "app", "office")
        room2 = _ensure_room(db, room_id, ws_id, "Workspace Co-Pilot", "app", "office")
        assert room1.id == room2.id == room_id
        assert room1.created_at == room2.created_at

        gia_count = db.execute(
            text("select count(*) from agents where id = :id"), {"id": gia1.id}
        ).scalar_one()
        room_count = db.execute(
            text("select count(*) from rooms where id = :id"), {"id": room1.id}
        ).scalar_one()
    assert gia_count == 1
    assert room_count == 1


@pytest.mark.parametrize(
    ("ambil", "table", "key"),
    [
        (_get_or_create_support_doc, "support_feedback_docs", "user_id"),
        (_get_or_create_user_settings, "user_settings", "user_id"),
        (workspaces._get_or_create_settings, "workspace_settings", "workspace_id"),
        (knowledge._get_or_create_settings, "knowledge_settings", "workspace_id"),
        (ensure_crm_settings, "crm_settings", "workspace_id"),
    ],
    ids=["support", "user", "workspace", "knowledge", "crm"],
)
def test_baris_tunggal_kalah_balapan(make_room, ambil, table: str, key: str) -> None:
    """Dua permintaan pertama yang bersamaan memakai satu baris, dan kerja tertunda yang kalah tetap tersimpan."""
    room = make_room()
    response = TestClient(app).get("/api/v1/workspaces", headers=room.headers["owner"])
    assert response.status_code == 200, response.text
    ws_id = room.company
    owner = str(room.users["owner"]) if key == "user_id" else ws_id
    pending_room_id = f"pending_{table}_{ws_id}"
    started = threading.Event()
    pid_holder: dict[str, int] = {}
    result: dict[str, object] = {}

    def worker() -> None:
        with SessionLocal() as session2:
            pid_holder["pid"] = session2.execute(text("select pg_backend_pid()")).scalar_one()
            session2.add(Room(id=pending_room_id, workspace_id=ws_id, name="Tertunda", room_kind="project"))
            started.set()
            try:
                result["id"] = ambil(session2, owner).id
                session2.commit()
            except BaseException as exc:  # noqa: BLE001
                result["error"] = exc

    thread = threading.Thread(target=worker, daemon=True)
    with SessionLocal() as session1:
        # Sebagian baris sudah dibuat bersama workspace, jadi dihapus dulu supaya keduanya menjadi yang pertama.
        session1.execute(text(f"delete from {table} where {key} = :owner"), {"owner": owner})
        session1.commit()
        winner_id = ambil(session1, owner).id

        thread.start()
        assert started.wait(timeout=5.0), "Thread pekerja tidak mulai dalam 5 detik"
        assert _wait_until_blocked(pid_holder["pid"], thread), "Thread pekerja tidak tertahan pada kunci insert"
        session1.commit()
    thread.join(timeout=10.0)
    assert not thread.is_alive(), "Thread pekerja belum selesai dalam 10 detik"

    assert "error" not in result, f"{table} gagal: {result.get('error')!r}"
    assert result["id"] == winner_id
    with SessionLocal() as check:
        rows = check.execute(text(f"select count(*) from {table} where {key} = :owner"), {"owner": owner}).scalar_one()
        pending = check.execute(text("select count(*) from rooms where id = :id"), {"id": pending_room_id}).scalar_one()
    assert rows == 1
    assert pending == 1
