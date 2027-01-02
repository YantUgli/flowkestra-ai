"""Tests for Fase 4 (AI Agents, Rooms, Messages, Test Chat, Channels) & Fase 5 (Super Admin, Encrypted Secret Vault, Billing)."""
from unittest.mock import MagicMock, patch
import uuid

from fastapi.testclient import TestClient

from app.db.session import SessionLocal
from app.domain.secret_vault import get_decrypted_secret
from app.main import app


def _register(client: TestClient, email: str, name: str, ws_name: str):
    res = client.post(
        "/api/v1/auth/register",
        json={"name": name, "email": email, "password": "StrongPassword123!", "workspace_name": ws_name},
    )
    assert res.status_code == 201, res.text
    data = res.json()
    headers = {"Authorization": f"Bearer {data['token']}"}
    ws_id = data.get("workspace_id") or (data.get("workspace") or {}).get("id")
    if not ws_id:
        ws_list = client.get("/api/v1/workspaces", headers=headers).json()
        if ws_list:
            ws_id = ws_list[0]["id"]
        else:
            ws_res = client.post("/api/v1/workspaces", headers=headers, json={"name": ws_name, "customer_type": "b2c"})
            assert ws_res.status_code == 201, ws_res.text
            ws_id = ws_res.json()["id"]
    return headers, ws_id


def _mock_gemini_client(reply_text: str):
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.json.return_value = {
        "candidates": [{"content": {"parts": [{"text": reply_text}]}}],
        "usageMetadata": {"totalTokenCount": 42},
    }
    mock_client = MagicMock()
    mock_client.__enter__.return_value = mock_client
    mock_client.__exit__.return_value = False
    mock_client.post.return_value = mock_resp
    return mock_client


def test_fase4_5_admin_vault_and_live_ai():
    suffix = uuid.uuid4().hex[:8]
    with TestClient(app) as client:
        # 1. Public auth config
        pub = client.get("/api/v1/saas/public-auth-config")
        assert pub.status_code == 200

        # 2. Register first user & second user
        h1, ws1 = _register(client, f"admin_{suffix}@example.com", "Admin One", "Admin WS")
        h2, _ws2 = _register(client, f"user_{suffix}@example.com", "Regular Two", "User WS")

        acc = client.get("/api/v1/saas/admin/access", headers=h1)
        assert acc.status_code == 200
        assert acc.json()["signedIn"] is True

        if acc.json()["canClaimInitialAdmin"]:
            claim = client.post("/api/v1/saas/admin/claim", headers=h1)
            assert claim.status_code == 200
        elif not acc.json()["isAdmin"]:
            from app.db.models_fase4_5 import SaasAdminUser
            from app.db.models import User
            from sqlalchemy import select
            with SessionLocal() as db:
                u = db.scalar(select(User).where(User.email == f"admin_{suffix}@example.com"))
                db.add(SaasAdminUser(id=f"adm_{suffix}", user_id=u.id, email=u.email, role="super_admin"))
                db.commit()

        acc_after = client.get("/api/v1/saas/admin/access", headers=h1)
        assert acc_after.json()["isAdmin"] is True

        # Non-admin rejected
        assert client.get("/api/v1/saas/admin/settings", headers=h2).status_code == 403
        assert client.post("/api/v1/saas/admin/claim", headers=h2).status_code == 403

        # 3. Encrypted Secret Vault round-trip
        put_sec = client.put("/api/v1/saas/admin/secrets/GEMINI_API_KEY", headers=h1, json={"value": "AIzaSyFakeTestKey9876"})
        assert put_sec.status_code == 200
        assert put_sec.json()["maskedHint"] == "••••9876"

        sec_list = client.get("/api/v1/saas/admin/secrets", headers=h1)
        assert sec_list.status_code == 200
        gem_entry = next(x for x in sec_list.json() if x["key"] == "GEMINI_API_KEY")
        assert gem_entry["configured"] is True
        assert gem_entry["source"] == "vault"
        assert gem_entry["maskedHint"] == "••••9876"
        assert "AIzaSyFakeTestKey9876" not in sec_list.text

        with SessionLocal() as db:
            assert get_decrypted_secret(db, "GEMINI_API_KEY") == "AIzaSyFakeTestKey9876"

        # 4. Settings, catalog, businesses, dashboard, audit logs, builder gaps
        assert client.patch("/api/v1/saas/admin/settings", headers=h1, json={"brandName": "Flowkestra Pro"}).status_code == 200
        assert client.get("/api/v1/saas/public-auth-config").json()["brandName"] == "Flowkestra Pro"
        assert client.get("/api/v1/saas/admin/catalog", headers=h1).status_code == 200
        assert client.get("/api/v1/saas/admin/dashboard", headers=h1).status_code == 200
        assert client.get("/api/v1/saas/admin/businesses", headers=h1).status_code == 200
        assert client.get("/api/v1/saas/admin/audit-logs", headers=h1).json()["total"] >= 2

        gap_id = client.post(
            "/api/v1/saas/admin/builder-gaps",
            headers=h1,
            json={"title": "Test Gap", "module": "general", "severity": "high"},
        ).json()
        assert client.get("/api/v1/saas/admin/builder-gaps/open-count", headers=h1).json()["openCount"] >= 1
        assert client.patch(f"/api/v1/saas/admin/builder-gaps/{gap_id}", headers=h1, json={"status": "verified"}).status_code == 200
        assert client.delete(f"/api/v1/saas/admin/builder-gaps/{gap_id}", headers=h1).status_code == 200

        # 5. Agents, Rooms, Threads & Live AI Room Message
        agents = client.get(f"/api/v1/workspaces/{ws1}/agents", headers=h1).json()
        assert any(a["isGia"] for a in agents)

        custom = client.post(
            f"/api/v1/workspaces/{ws1}/agents",
            headers=h1,
            json={"name": "Rina Sales", "role": "Sales Closer", "color": "blue"},
        )
        assert custom.status_code == 201
        custom_id = custom.json()["_id"]

        room = client.post(f"/api/v1/workspaces/{ws1}/rooms/ensure-app", headers=h1, json={"areaKey": "office"}).json()
        thread = client.post(f"/api/v1/rooms/{room['_id']}/threads/ensure-area", headers=h1, json={"title": "Main", "areaKey": "office"}).json()

        with patch("app.domain.ai_runtime.httpx.Client", return_value=_mock_gemini_client("Halo Josh! Saya GIA siap bantu campaign kamu.")):
            send = client.post(
                f"/api/v1/rooms/{room['_id']}/messages",
                headers=h1,
                json={"content": "Halo GIA, bantu ide promo", "threadId": thread["_id"], "model": "gemini-3.5-flash-lite"},
            )
        assert send.status_code == 201, send.text
        body = send.json()
        assert body["agent_message"]["senderType"] == "agent"
        assert "Halo Josh!" in body["agent_message"]["content"]
        assert body["agent_message"]["modelUsed"] == "gemini-3.5-flash-lite"
        assert body["agent_message"]["tokensUsed"] == 42

        models_res = client.get("/api/v1/ai/models", headers=h1)
        assert models_res.status_code == 200
        assert any(m["id"] == "gemini-3.5-flash-lite" for m in models_res.json()["models"])

        # 6. Test Chat with real AI reply + ISO lastMessageAt
        with patch("app.domain.ai_runtime.httpx.Client", return_value=_mock_gemini_client("Siap! Ini draft follow-up WA untuk prospek kamu.")):
            tchat = client.post(
                f"/api/v1/agents/{custom_id}/test-chat",
                headers=h1,
                json={"content": "Buatin follow-up WA"},
            )
        assert tchat.status_code == 201, tchat.text
        assert "Siap!" in tchat.json()["assistant_message"]["content"]
        sessions = client.get(f"/api/v1/agents/{custom_id}/test-sessions", headers=h1).json()
        assert len(sessions) == 1
        assert sessions[0]["messageCount"] == 2
        assert "T" in sessions[0]["lastMessageAt"]

        # 7. Channels CRUD
        ch = client.post(
            f"/api/v1/workspaces/{ws1}/channels",
            headers=h1,
            json={"label": "Main Sales WA", "phoneNumber": "+6281234567890"},
        )
        assert ch.status_code == 201
        ch_id = ch.json()["_id"]
        assert len(client.get(f"/api/v1/workspaces/{ws1}/channels", headers=h1).json()["channels"]) == 1
        assert client.delete(f"/api/v1/channels/{ch_id}", headers=h1).status_code == 200

        # Cleanup secret
        assert client.delete("/api/v1/saas/admin/secrets/GEMINI_API_KEY", headers=h1).status_code == 200
