"""Tes endpoint live browser, ekspor PDF, pembatas per jam, dan penanganan galat layanan."""
import json
import logging
import socket

import pytest
from conftest import ModelServer, sql
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.config import pengaturan
from app.main import app

CLIENT = TestClient(app)
SECRET = "rahasia-browser-super-panjang-98765"

SNAPSHOT = {
    "url": "https://contoh.id/halaman",
    "title": "Contoh",
    "text": "Isi halaman contoh",
    "screenshot_data_url": "data:image/png;base64,AAAA",
    "viewport": {"width": 1280, "height": 800},
    "resume": "catatan-baru",
}
PDF_REPLY = {"pdf_base64": "JVBERi0="}


def _reply(paths: list[str], body: bytes, status: int = 200):
    send = ModelServer.raw(body, status)

    def handle(handler):
        paths.append(handler.path)
        send(handler)

    return handle


def _json_reply(paths: list[str], payload: dict, status: int = 200):
    return _reply(paths, json.dumps(payload).encode(), status)


def _count_browser(workspace_id: str) -> int:
    return sql(
        "select count(*) as n from percobaan_publik where aksi = 'browser' and pengunjung = :w",
        w=workspace_id,
    )[0].n


def _closed_port_url() -> str:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    return f"http://127.0.0.1:{port}"


@pytest.fixture
def tracked_room(make_room):
    created = []

    def make():
        room = make_room()
        ws = str(room.company)
        created.append(ws)
        CLIENT.get(f"/api/v1/workspaces/{ws}", headers=room.headers["owner"])
        return room

    yield make
    for ws in created:
        sql("delete from percobaan_publik where aksi = 'browser' and pengunjung = :w", w=ws)


@pytest.fixture
def browser_srv(monkeypatch, model_server):
    cfg = pengaturan()
    monkeypatch.setattr(cfg, "browser_service_url", model_server.url.rstrip("/"))
    monkeypatch.setattr(cfg, "browser_service_secret", SecretStr(SECRET))
    model_server.paths = []
    return model_server


def _ensure_room(room) -> str:
    ws = str(room.company)
    res = CLIENT.post(
        f"/api/v1/workspaces/{ws}/rooms/ensure-app",
        headers=room.headers["owner"],
        json={"areaKey": "office", "name": "Office"},
    )
    assert res.status_code == 200, res.text
    return res.json()["id"]


def test_workspace_and_room_navigate_and_act(tracked_room, browser_srv):
    room = tracked_room()
    ws = str(room.company)
    owner_id = str(room.users["owner"])
    kreatif_id = str(room.users["kreatif"])
    room_id = _ensure_room(room)

    browser_srv.replies = [
        _json_reply(browser_srv.paths, SNAPSHOT),
        _json_reply(browser_srv.paths, SNAPSHOT),
        _json_reply(browser_srv.paths, SNAPSHOT),
        _json_reply(browser_srv.paths, SNAPSHOT),
        _json_reply(browser_srv.paths, SNAPSHOT),
    ]

    nav_ws = CLIENT.post(
        f"/api/v1/workspaces/{ws}/browser/navigate",
        headers=room.headers["owner"],
        json={"item_id": "lp-1", "url": "https://contoh.id", "resume": "catatan-nav"},
    )
    assert nav_ws.status_code == 200, nav_ws.text
    assert nav_ws.json() == SNAPSHOT

    act_ws = CLIENT.post(
        f"/api/v1/workspaces/{ws}/browser/act",
        headers=room.headers["kreatif"],
        json={"action": "click", "x": 100.5, "y": 200.25},
    )
    assert act_ws.status_code == 200, act_ws.text
    assert act_ws.json() == SNAPSHOT

    nav_room = CLIENT.post(
        f"/api/v1/rooms/{room_id}/browser/navigate",
        headers=room.headers["owner"],
        json={"url": "https://contoh.id/ruang"},
    )
    assert nav_room.status_code == 200, nav_room.text
    assert nav_room.json() == SNAPSHOT

    act_room = CLIENT.post(
        f"/api/v1/rooms/{room_id}/browser/act",
        headers=room.headers["owner"],
        json={"item_id": "web-2", "action": "type", "text": "halo", "submit": True, "resume": "catatan-act"},
    )
    assert act_room.status_code == 200, act_room.text
    assert act_room.json() == SNAPSHOT

    scroll_room = CLIENT.post(
        f"/api/v1/rooms/{room_id}/browser/act",
        headers=room.headers["kreatif"],
        json={"item_id": "web-2", "action": "scroll", "delta_y": -300},
    )
    assert scroll_room.status_code == 200, scroll_room.text

    assert browser_srv.paths == [
        "/sessions/navigate",
        "/sessions/act",
        "/sessions/navigate",
        "/sessions/act",
        "/sessions/act",
    ]
    for headers, _body in browser_srv.requests:
        assert headers["Authorization"] == f"Bearer {SECRET}"

    bodies = [body for _headers, body in browser_srv.requests]
    assert bodies[0] == {
        "session_id": f"{ws}:{owner_id}:page:lp-1",
        "url": "https://contoh.id",
        "resume": "catatan-nav",
    }
    assert bodies[1] == {"session_id": f"{ws}:{kreatif_id}:page:default", "action": "click", "x": 100.5, "y": 200.25}
    assert bodies[2] == {"session_id": f"{ws}:{owner_id}:room:{room_id}:default", "url": "https://contoh.id/ruang"}
    assert bodies[3] == {
        "session_id": f"{ws}:{owner_id}:room:{room_id}:web-2",
        "action": "type",
        "text": "halo",
        "submit": True,
        "resume": "catatan-act",
    }
    assert bodies[4] == {
        "session_id": f"{ws}:{kreatif_id}:room:{room_id}:web-2",
        "action": "scroll",
        "delta_y": -300.0,
    }
    assert bodies[0]["session_id"] != bodies[1]["session_id"]
    assert bodies[3]["session_id"] != bodies[4]["session_id"]


def test_access_control_viewer_and_other_room(tracked_room, browser_srv):
    room = tracked_room()
    other = tracked_room()
    ws = str(room.company)
    room_id = _ensure_room(room)
    viewer_id = str(room.users["kreatif"])

    changed = CLIENT.patch(
        f"/api/v1/workspaces/{ws}/members/{viewer_id}/role",
        headers=room.headers["owner"],
        json={"role": "viewer"},
    )
    assert changed.status_code == 200, changed.text
    viewer_hdr = room.headers["kreatif"]

    assert CLIENT.post(
        f"/api/v1/workspaces/{ws}/browser/navigate", headers=viewer_hdr, json={"url": "https://contoh.id"}
    ).status_code == 403
    assert CLIENT.post(
        f"/api/v1/workspaces/{ws}/browser/act", headers=viewer_hdr, json={"action": "reload"}
    ).status_code == 403
    assert CLIENT.post(
        f"/api/v1/rooms/{room_id}/browser/navigate", headers=viewer_hdr, json={"url": "https://contoh.id"}
    ).status_code == 403
    assert CLIENT.post(
        f"/api/v1/rooms/{room_id}/browser/act", headers=viewer_hdr, json={"action": "reload"}
    ).status_code == 403
    assert browser_srv.requests == []
    assert _count_browser(ws) == 0

    browser_srv.replies = [_json_reply(browser_srv.paths, PDF_REPLY)]
    pdf = CLIENT.post(
        f"/api/v1/workspaces/{ws}/browser/pdf", headers=viewer_hdr, json={"html": "<h1>Halo</h1>"}
    )
    assert pdf.status_code == 200, pdf.text
    assert pdf.json() == PDF_REPLY
    assert browser_srv.paths == ["/pdf"]
    assert browser_srv.requests[0][1] == {"html": "<h1>Halo</h1>"}

    other_hdr = other.headers["owner"]
    before_calls = len(browser_srv.requests)
    for path, payload in [
        (f"/api/v1/workspaces/{ws}/browser/navigate", {"url": "https://contoh.id"}),
        (f"/api/v1/workspaces/{ws}/browser/act", {"action": "reload"}),
        (f"/api/v1/rooms/{room_id}/browser/navigate", {"url": "https://contoh.id"}),
        (f"/api/v1/rooms/{room_id}/browser/act", {"action": "reload"}),
        (f"/api/v1/workspaces/{ws}/browser/pdf", {"html": "<p>x</p>"}),
    ]:
        res = CLIENT.post(path, headers=other_hdr, json=payload)
        assert res.status_code in (403, 404), (path, res.status_code, res.text)
    assert len(browser_srv.requests) == before_calls


@pytest.mark.parametrize("payload", [
    {"action": "click", "x": 10},
    {"action": "type"},
    {"action": "scroll"},
    {"action": "press"},
    {"action": "click", "x": 10, "y": 5000},
])
def test_invalid_act_returns_422_without_calling_or_counting(tracked_room, browser_srv, payload):
    room = tracked_room()
    ws = str(room.company)
    res = CLIENT.post(f"/api/v1/workspaces/{ws}/browser/act", headers=room.headers["owner"], json=payload)
    assert res.status_code == 422, res.text
    assert browser_srv.requests == []
    assert _count_browser(ws) == 0


def test_unconfigured_returns_503_without_counting(tracked_room, monkeypatch, model_server):
    room = tracked_room()
    ws = str(room.company)
    cfg = pengaturan()
    monkeypatch.setattr(cfg, "browser_service_url", "")
    monkeypatch.setattr(cfg, "browser_service_secret", SecretStr(""))

    res = CLIENT.post(
        f"/api/v1/workspaces/{ws}/browser/navigate",
        headers=room.headers["owner"],
        json={"url": "https://contoh.id"},
    )
    assert res.status_code == 503
    assert res.json()["detail"]["code"] == "BROWSER_TIDAK_TERSEDIA"
    assert model_server.requests == []
    assert _count_browser(ws) == 0


@pytest.mark.parametrize("status, code, message", [
    (409, "SESI_SIBUK", "Sesi browser sedang dipakai."),
    (504, "WAKTU_HABIS", "Halaman terlalu lama dibuka."),
])
def test_forwarded_service_errors(tracked_room, browser_srv, status, code, message):
    room = tracked_room()
    ws = str(room.company)
    browser_srv.replies = [
        ModelServer.raw(json.dumps({"error": {"kode": code, "pesan": message}}).encode(), status)
    ]
    res = CLIENT.post(
        f"/api/v1/workspaces/{ws}/browser/navigate",
        headers=room.headers["owner"],
        json={"url": "https://contoh.id"},
    )
    assert res.status_code == status
    assert res.json()["detail"] == {"code": code, "message": message}


@pytest.mark.parametrize("reply", [
    ModelServer.raw(json.dumps({"error": {"kode": "UNAUTHORIZED", "pesan": "bad secret"}}).encode(), 401),
    ModelServer.raw(b'{"error": {"kode": "INTERNAL", "pesan": "boom"}}', 500),
    ModelServer.raw(b"{broken-json", 200),
    ModelServer.raw(json.dumps({"url": "https://contoh.id"}).encode(), 200),
    ModelServer.raw(b"[]", 200),
])
def test_unexpected_service_answers_become_503_without_logging_secret(tracked_room, browser_srv, caplog, reply):
    room = tracked_room()
    ws = str(room.company)
    browser_srv.replies = [reply]
    with caplog.at_level(logging.WARNING, logger="flowkestra"):
        res = CLIENT.post(
            f"/api/v1/workspaces/{ws}/browser/navigate",
            headers=room.headers["owner"],
            json={"url": "https://contoh.id"},
        )
    assert res.status_code == 503
    assert res.json()["detail"]["code"] == "BROWSER_TIDAK_TERSEDIA"
    assert SECRET not in caplog.text


def test_closed_port_becomes_503_without_logging_secret(tracked_room, monkeypatch, caplog):
    room = tracked_room()
    ws = str(room.company)
    cfg = pengaturan()
    monkeypatch.setattr(cfg, "browser_service_url", _closed_port_url())
    monkeypatch.setattr(cfg, "browser_service_secret", SecretStr(SECRET))
    with caplog.at_level(logging.WARNING, logger="flowkestra"):
        res = CLIENT.post(
            f"/api/v1/workspaces/{ws}/browser/navigate",
            headers=room.headers["owner"],
            json={"url": "https://contoh.id"},
        )
    assert res.status_code == 503
    assert res.json()["detail"]["code"] == "BROWSER_TIDAK_TERSEDIA"
    assert SECRET not in caplog.text


def test_workspace_and_total_hourly_limits(tracked_room, browser_srv, monkeypatch):
    first, second = tracked_room(), tracked_room()
    ws1, ws2 = str(first.company), str(second.company)
    existing = sql(
        "select count(*) as n from percobaan_publik"
        " where aksi = 'browser' and pada > now() - interval '60 minutes'"
    )[0].n
    cfg = pengaturan()
    monkeypatch.setattr(cfg, "workspace_browser_hourly_limit", 2)
    monkeypatch.setattr(cfg, "browser_hourly_limit", existing + 3)

    browser_srv.replies = [
        _json_reply(browser_srv.paths, SNAPSHOT),
        _json_reply(browser_srv.paths, SNAPSHOT),
        _json_reply(browser_srv.paths, SNAPSHOT),
    ]

    assert CLIENT.post(
        f"/api/v1/workspaces/{ws1}/browser/navigate", headers=first.headers["owner"], json={"url": "https://contoh.id"}
    ).status_code == 200
    assert CLIENT.post(
        f"/api/v1/workspaces/{ws1}/browser/navigate", headers=first.headers["owner"], json={"url": "https://contoh.id"}
    ).status_code == 200

    blocked_ws1 = CLIENT.post(
        f"/api/v1/workspaces/{ws1}/browser/navigate", headers=first.headers["owner"], json={"url": "https://contoh.id"}
    )
    assert blocked_ws1.status_code == 429
    assert blocked_ws1.json()["detail"]["code"] == "BATAS_BROWSER"
    assert len(browser_srv.requests) == 2

    assert CLIENT.post(
        f"/api/v1/workspaces/{ws2}/browser/navigate", headers=second.headers["owner"], json={"url": "https://contoh.id"}
    ).status_code == 200
    blocked_total = CLIENT.post(
        f"/api/v1/workspaces/{ws2}/browser/navigate", headers=second.headers["owner"], json={"url": "https://contoh.id"}
    )
    assert blocked_total.status_code == 429
    assert blocked_total.json()["detail"]["code"] == "BATAS_BROWSER"
    assert len(browser_srv.requests) == 3
    assert _count_browser(ws1) == 2
    assert _count_browser(ws2) == 1
