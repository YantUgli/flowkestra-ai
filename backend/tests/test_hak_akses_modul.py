"""Hak akses modul bisnis: setiap endpoint menolak pengunjung tanpa token dan anggota ruang lain."""
import re
import uuid

import pytest
from conftest import module_operations, sql
from fastapi.testclient import TestClient

from app.main import app

CLIENT = TestClient(app, raise_server_exceptions=False)

# Dibuka tanpa akun: halaman publik, pendaftaran, dan tautan undangan. Ditulis manual, bukan dari router.
PUBLIC = {
    ("POST", "/api/v1/auth/register"), ("POST", "/api/v1/auth/login"), ("POST", "/api/v1/auth/logout"),
    ("GET", "/api/v1/invites/{token}/preview"),
    ("GET", "/api/v1/saas/public-auth-config"), ("GET", "/api/v1/saas/admin/access"),
    # Izinnya ada di tiket bertanda tangan dan id acak; dijaga tests/test_berkas.py
    ("POST", "/api/v1/files/upload/{ticket}"), ("GET", "/api/v1/files/{file_id}"),
}
OPERATIONS = sorted(module_operations())
PRIVATE = [op for op in OPERATIONS if op not in PUBLIC and "/public/" not in op[1]]
IN_WORKSPACE = [op for op in PRIVATE if "{workspace_id}" in op[1]]


def _url(path: str, workspace_id: str) -> str:
    path = path.replace("{workspace_id}", workspace_id)
    return re.sub(r"\{[^}]+\}", lambda _: str(uuid.uuid4()), path)


@pytest.mark.parametrize("method,path", PRIVATE, ids=[f"{m} {p}" for m, p in PRIVATE])
def test_requires_token(method, path):
    response = CLIENT.request(method, _url(path, str(uuid.uuid4())))
    assert response.status_code == 401, response.text


def test_other_rooms_cannot_reach_a_workspace(make_room):
    mine, other = make_room(), make_room()
    CLIENT.get(f"/api/v1/workspaces/{other.company}", headers=other.headers["owner"])
    tables = [r.table_name for r in sql(
        "select table_name from information_schema.columns"
        " where column_name = 'workspace_id' and table_schema = 'public'")]

    def count():
        return {t: sql(f"select count(*) as n from {t} where workspace_id = :w", w=other.company)[0].n for t in tables}

    before, leaks = count(), []
    for method, path in IN_WORKSPACE:
        response = CLIENT.request(method, _url(path, other.company), headers=mine.headers["owner"],
                                  json=None if method in ("GET", "DELETE") else {})
        if response.status_code not in (401, 403, 404, 422):
            leaks.append((method, path, response.status_code))
    assert not leaks
    assert count() == before
