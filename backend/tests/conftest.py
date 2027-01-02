import json
import threading
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from types import SimpleNamespace

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import sessionmaker

from app.api.routers import MODULE_ROUTERS
from app.api.workspace_room import router as workspace_room_router
from app.config import pengaturan
from app.db.koneksi import mesin
from app.db.session import get_db
from app.main import app


class ModelServer:
    """Server HTTP lokal pengganti penyedia model. Setiap permintaan memakai satu balasan dari daftar."""

    def __init__(self) -> None:
        self.requests: list[tuple[dict, dict]] = []
        self.replies: list = []
        outer = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def do_POST(self):
                body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                outer.requests.append((dict(self.headers), body))
                try:
                    outer.replies.pop(0)(self)
                except (BrokenPipeError, ConnectionResetError):
                    pass  # klien sudah berhenti menunggu

        self._http = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self._http.server_port}/"
        threading.Thread(target=self._http.serve_forever, args=(0.01,), daemon=True).start()

    def close(self) -> None:
        self._http.shutdown()
        self._http.server_close()

    @staticmethod
    def raw(body: bytes, status: int = 200, length: int | None = None):
        def send(handler):
            handler.send_response(status)
            handler.send_header("Content-Length", str(len(body) if length is None else length))
            handler.end_headers()
            handler.wfile.write(body)
        return send

    @classmethod
    def answer(cls, content, finish: str = "stop", usage=(10, 5)):
        return cls.raw(json.dumps({
            "choices": [{"message": {"content": content}, "finish_reason": finish}],
            "usage": {"prompt_tokens": usage[0], "completion_tokens": usage[1]},
        }).encode())

    @classmethod
    def tool_calls(cls, *calls, usage=(10, 5), **extra):
        """Jawaban model yang meminta tool. Satu panggilan: (id, nama, argumen dict atau teks mentah)."""
        message = {"role": "assistant", "content": None, **extra, "tool_calls": [
            {"id": id, "type": "function", "function": {
                "name": name, "arguments": args if isinstance(args, str) else json.dumps(args)}}
            for id, name, args in calls
        ]}
        return cls.raw(json.dumps({
            "choices": [{"message": message, "finish_reason": "tool_calls"}],
            "usage": {"prompt_tokens": usage[0], "completion_tokens": usage[1]},
        }).encode())

    @classmethod
    def search(cls, *results, status: int = 200):
        """Balasan Tavily. Satu hasil: (judul, url, isi), atau nilai lain untuk hasil yang rusak."""
        items = [dict(zip(("title", "url", "content"), r)) if isinstance(r, tuple) else r for r in results]
        return cls.raw(json.dumps({"results": items}).encode(), status)


@pytest.fixture
def model_server():
    server = ModelServer()
    yield server
    server.close()


def module_operations() -> set[tuple[str, str]]:
    """Semua (method, path) milik modul bisnis."""
    module = FastAPI()
    for router in (*MODULE_ROUTERS, workspace_room_router):
        module.include_router(router, prefix="/api/v1")
    return {(m.upper(), p) for p, operations in module.openapi()["paths"].items() for m in operations}


def sql(query: str, **params):
    with mesin().begin() as conn:
        result = conn.execute(text(query), params)
        return result.fetchall() if result.returns_rows else None


@pytest.fixture
def empty_demo(monkeypatch):
    """Ruang demo dibuat tanpa data contoh, supaya isi setiap tes berasal dari tes itu sendiri."""
    monkeypatch.setattr(pengaturan(), "demo_sample_data", False)


@pytest.fixture
def make_room(empty_demo):
    """Pembuat ruang demo dengan profil terkonfirmasi (batas diskon 25%), satu campaign, dan brief draf kosong."""
    rooms = []

    def make():
        data = TestClient(app).post("/api/v1/demo").json()
        room = SimpleNamespace(
            company=data["perusahaan"]["id"],
            headers={a["peran"]: {"Authorization": f"Bearer {a['token']}"} for a in data["akun"]},
            users={a["peran"]: uuid.UUID(a["token"].split(".")[0]) for a in data["akun"]},
        )
        rooms.append(room)
        room.profile = add_profile(room, 1, 25)
        room.campaign = sql(
            "insert into campaign (perusahaan_id, nama, dibuat_oleh) values (:c, 'Tes', :u) returning id",
            c=room.company, u=room.users["kreatif"])[0].id
        room.brief = sql(
            "insert into brief (campaign_id, versi, profil_id) values (:c, 1, :p) returning id",
            c=room.campaign, p=room.profile)[0].id
        return room

    yield make
    for room in rooms:
        sql("delete from perusahaan where id = :id", id=room.company)


@pytest.fixture
def room(make_room):
    return make_room()


def add_profile(room, version: int, limit: int, confirmed: bool = True):
    return sql(
        "insert into profil (perusahaan_id, versi, status, isi, dikonfirmasi_oleh, dikonfirmasi_pada)"
        " values (:c, :v, :s, cast(:i as jsonb), :u, case when :ok then now() end) returning id",
        c=room.company, v=version, s="dikonfirmasi" if confirmed else "draf", ok=confirmed,
        i=json.dumps({"batas_diskon_persen": limit}), u=room.users["owner"] if confirmed else None,
    )[0].id


@pytest.fixture
def client():
    """Klien untuk modul bisnis. Semua perubahannya dibatalkan di akhir tes."""
    with mesin().connect() as conn:
        outer = conn.begin()
        make_session = sessionmaker(bind=conn, autoflush=False, expire_on_commit=False,
                                    join_transaction_mode="create_savepoint")

        def _session():
            with make_session() as db:
                yield db

        app.dependency_overrides[get_db] = _session
        try:
            yield TestClient(app)
        finally:
            app.dependency_overrides.pop(get_db)
            outer.rollback()
