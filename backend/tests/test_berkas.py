"""Berkas workspace: izin unggah, siapa yang boleh membuka, dan batas ukurannya."""
import time
import uuid

import pytest
from conftest import sql
from fastapi.testclient import TestClient

from app.api.routers import files
from app.main import app

CLIENT = TestClient(app, raise_server_exceptions=False)
PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 32


@pytest.fixture
def room(make_room):
    return make_room()


def ticket(room, role="marketing"):
    return CLIENT.post(f"/api/v1/workspaces/{room.company}/files/ticket", headers=room.headers[role])


def upload(room, content=PNG, kind="image/png"):
    return CLIENT.post(f"/api/v1/files/upload/{ticket(room).json()['ticket']}", content=content,
                       headers={"Content-Type": kind})


def test_image_is_stored_and_opens_without_an_account(room):
    saved = upload(room)
    assert saved.status_code == 201, saved.text
    opened = CLIENT.get(f"/api/v1/files/{saved.json()['storageId']}")
    assert (opened.status_code, opened.content, opened.headers["content-type"]) == (200, PNG, "image/png")
    assert "sandbox" in opened.headers["content-security-policy"]


def test_document_opens_for_members_only(room, make_room):
    file_id = upload(room, b"%PDF-1.4 isi", "application/pdf").json()["storageId"]
    assert CLIENT.get(f"/api/v1/files/{file_id}").status_code == 401
    other = make_room()
    CLIENT.get(f"/api/v1/workspaces/{other.company}", headers=other.headers["owner"])
    assert CLIENT.get(f"/api/v1/files/{file_id}", headers=other.headers["owner"]).status_code in {403, 404}
    assert CLIENT.get(f"/api/v1/files/{file_id}", headers=room.headers["owner"]).status_code == 200


def test_other_rooms_cannot_get_a_ticket_or_delete(room, make_room):
    file_id, other = upload(room).json()["storageId"], make_room()
    CLIENT.get(f"/api/v1/workspaces/{other.company}", headers=other.headers["owner"])
    asked = CLIENT.post(f"/api/v1/workspaces/{room.company}/files/ticket", headers=other.headers["owner"])
    assert asked.status_code in {403, 404}
    assert CLIENT.delete(f"/api/v1/files/{file_id}", headers=other.headers["owner"]).status_code in {403, 404}
    assert CLIENT.get(f"/api/v1/files/{file_id}").status_code == 200


def test_changed_or_expired_ticket_is_refused(room, monkeypatch):
    good = ticket(room).json()["ticket"]
    moved = good.replace(str(room.company), str(uuid.uuid4()))
    for bad in (moved, good[:-1] + ("0" if good[-1] != "0" else "1"), "asal"):
        assert CLIENT.post(f"/api/v1/files/upload/{bad}", content=PNG,
                           headers={"Content-Type": "image/png"}).status_code == 403
    later = time.time() + files.TICKET_SECONDS + 5
    monkeypatch.setattr(files.time, "time", lambda: later)
    assert CLIENT.post(f"/api/v1/files/upload/{good}", content=PNG,
                       headers={"Content-Type": "image/png"}).status_code == 403


@pytest.mark.parametrize("content,kind,status", [
    (b"<script>alert(1)</script>", "image/png", 415), (b"<html></html>", "text/html", 415), (b"", "image/png", 422),
    (PNG + b"0" * files.MAX_BYTES, "image/png", 413),
])
def test_unsuitable_file_is_refused(room, content, kind, status):
    assert upload(room, content, kind).status_code == status


def test_full_workspace_is_refused(room):
    first = upload(room).json()["storageId"]
    sql("update workspace_files set size_bytes = 25 * 1024 * 1024 where id = :i", i=first)
    assert upload(room).status_code == 413
