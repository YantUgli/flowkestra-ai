"""Satu token ruang demo berlaku di modul campaign dan modul bisnis."""
import uuid
from concurrent.futures import ThreadPoolExecutor

from conftest import sql
from fastapi.testclient import TestClient

from app.main import app

CLIENT = TestClient(app)


def test_demo_token_opens_the_same_company_as_workspace(room):
    rows = CLIENT.get("/api/v1/workspaces", headers=room.headers["owner"]).json()
    assert [r["id"] for r in rows] == [room.company]
    me = CLIENT.get("/api/v1/users/me", headers=room.headers["sales"]).json()
    assert me["id"] == str(room.users["sales"])


def test_roles_map_to_workspace_roles(room):
    CLIENT.get("/api/v1/workspaces", headers=room.headers["owner"])
    roles = {r.user_id: r.role for r in sql("select user_id, role from workspace_members where workspace_id = :w", w=room.company)}
    assert roles == {str(uid): "owner" if role == "owner" else "member" for role, uid in room.users.items()}


def test_parallel_first_requests_create_one_workspace(room):
    with ThreadPoolExecutor(6) as pool:
        codes = list(pool.map(
            lambda i: CLIENT.get("/api/v1/workspaces", headers=room.headers[["owner", "sales"][i % 2]]).status_code, range(12)))
    assert codes == [200] * 12
    assert sql("select count(*) as n from workspace_members where workspace_id = :w", w=room.company)[0].n == 4


def test_deleting_the_company_removes_workspace_and_room_accounts(make_room):
    room = make_room()
    CLIENT.get("/api/v1/workspaces", headers=room.headers["owner"])
    sql("delete from perusahaan where id = :id", id=room.company)
    assert sql("select 1 from workspaces where id = :id", id=room.company) == []
    assert sql("select 1 from users where id = any(:ids)", ids=[str(u) for u in room.users.values()]) == []
    assert CLIENT.get("/api/v1/workspaces", headers=room.headers["owner"]).status_code == 401


def _register(name):
    body = {"name": name, "email": f"{uuid.uuid4().hex}@contoh.test", "password": "Rahasia123!", "workspace_name": "Toko Uji"}
    data = CLIENT.post("/api/v1/auth/register", json=body).json()
    return {"Authorization": f"Bearer {data['token']}"}, data["default_workspace"]["id"], data["user"]["id"]


def test_email_owner_can_open_a_campaign_room():
    headers, workspace, user_id = _register("Sari")
    try:
        first = CLIENT.post(f"/api/v1/workspaces/{workspace}/ruang-campaign", headers=headers)
        assert first.status_code == 200, first.text
        tokens = {a["peran"]: {"Authorization": f"Bearer {a['token']}"} for a in first.json()["akun"]}
        assert set(tokens) == {"owner", "kreatif", "marketing", "sales"}
        assert CLIENT.get("/api/v1/saya", headers=tokens["kreatif"]).json()["perusahaan"]["id"] == workspace
        assert CLIENT.get("/api/v1/users/me", headers=tokens["owner"]).json()["id"] == user_id
        assert CLIENT.post(f"/api/v1/workspaces/{workspace}/ruang-campaign", headers=headers).json() == first.json()

        other, _, _ = _register("Orang lain")
        assert CLIENT.post(f"/api/v1/workspaces/{workspace}/ruang-campaign", headers=other).status_code == 403
        assert CLIENT.post(f"/api/v1/workspaces/{workspace}/ruang-campaign", headers=tokens["sales"]).status_code == 403
    finally:
        sql("delete from perusahaan where id = :id", id=uuid.UUID(workspace))


def test_first_visitor_cannot_claim_platform_admin(room):
    headers, _, _ = _register("Pengunjung")
    for auth in (headers, room.headers["owner"]):
        assert CLIENT.get("/api/v1/saas/admin/access", headers=auth).json()["canClaimInitialAdmin"] is False
        assert CLIENT.post("/api/v1/saas/admin/claim", headers=auth).status_code == 403


def test_ai_quota_is_enforced_per_workspace(room, monkeypatch):
    from app.domain import ai_quota

    limited = ai_quota.pengaturan().model_copy(update={"workspace_ai_daily_limit": 1})
    monkeypatch.setattr(ai_quota, "pengaturan", lambda: limited)
    url = f"/api/v1/rooms/app_{room.company}/messages"
    codes = [CLIENT.post(url, headers=room.headers["owner"], json={"content": "Halo"}).status_code for _ in range(2)]
    assert codes == [201, 429]
