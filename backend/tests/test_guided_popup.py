"""Tests for Guided Workspace Setup Interview, Blueprint Draft/Apply, Workspace Clone & AI Model Filtering."""
from unittest.mock import MagicMock, patch
import uuid

from fastapi.testclient import TestClient

from app.db.session import SessionLocal
from app.domain import ai_runtime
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
        ws_id = ws_list[0]["id"]
    return headers, ws_id


def test_list_models_filters_broken_and_prioritizes_fast():
    ai_runtime._GEMINI_MODELS_CACHE["ts"] = 0.0
    ai_runtime._GEMINI_MODELS_CACHE["models"] = []
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.json.return_value = {
        "models": [
            {"name": "models/gemini-helium", "supportedGenerationMethods": ["generateContent"]},
            {"name": "models/gemini-4-helium", "supportedGenerationMethods": ["generateContent"]},
            {"name": "models/gemini-2.5-flash", "supportedGenerationMethods": ["generateContent"]},
            {"name": "models/gemini-4-argon", "supportedGenerationMethods": ["generateContent"]},
            {"name": "models/gemini-4-neon", "supportedGenerationMethods": ["generateContent"]},
            {"name": "models/gemini-4-carbon", "supportedGenerationMethods": ["generateContent"]},
            {"name": "models/gemini-3.1-flash-lite", "supportedGenerationMethods": ["generateContent"]},
            {"name": "models/gemini-3.9-flash-ok", "supportedGenerationMethods": ["generateContent"]},
        ]
    }
    mock_client = MagicMock()
    mock_client.__enter__.return_value = mock_client
    mock_client.__exit__.return_value = False
    mock_client.get.return_value = mock_resp

    with (
        SessionLocal() as db,
        patch("app.domain.ai_runtime.get_decrypted_secret", side_effect=lambda _db, k: "fake_key" if k == "GEMINI_API_KEY" else None),
        patch("app.domain.ai_runtime.httpx.Client", return_value=mock_client),
    ):
        res = ai_runtime.list_available_models(db)

    ids = [m["id"] for m in res["models"]]
    assert ids[0] == "gemini-3.1-flash-lite"
    assert res["defaultFastModel"] == "gemini-3.1-flash-lite"
    for blocked in ("gemini-helium", "gemini-4-helium", "gemini-2.5-flash", "gemini-4-argon", "gemini-4-neon", "gemini-4-carbon"):
        assert blocked not in ids, f"{blocked} should be excluded"
    assert "gemini-3.9-flash-ok" in ids


def test_call_gemini_falls_back_on_429_and_empty_thought():
    resp_429 = MagicMock(status_code=429)
    resp_429.json.return_value = {"error": {"message": "Quota exceeded"}}

    resp_thought = MagicMock(status_code=200)
    resp_thought.json.return_value = {
        "candidates": [{"content": {"parts": [{"text": "thinking...", "thought": True}]}}]
    }

    resp_ok = MagicMock(status_code=200)
    resp_ok.json.return_value = {
        "candidates": [{"content": {"parts": [{"text": "Halo dari Gemini!"}]}}],
        "usageMetadata": {"totalTokenCount": 21},
    }

    mock_client = MagicMock()
    mock_client.__enter__.return_value = mock_client
    mock_client.__exit__.return_value = False
    mock_client.post.side_effect = [resp_429, resp_thought, resp_ok]

    with patch("app.domain.ai_runtime.httpx.Client", return_value=mock_client):
        out = ai_runtime._call_gemini("fake_key", "system", [], "hi", "gemini-helium")

    assert out["content"] == "Halo dari Gemini!"
    assert out["tokens_used"] == 21
    assert out["model_used"] == "gemini-3.5-flash-lite"


def test_guided_popup_interview_blueprint_apply_and_clone():
    suffix = uuid.uuid4().hex[:8]
    with TestClient(app) as client:
        headers, ws_id = _register(client, f"guide_{suffix}@example.com", "Guide Owner", "Starter WS")

        # 1. Interview step with mocked crawl + AI JSON
        ai_interview_reply = {
            "reply": "Saya sudah membaca website Kenangan Global. Brand kopi B2C Indonesia dengan ribuan gerai! Klik Review Blueprint untuk lanjut.",
            "quickReplies": [],
            "readyForBlueprint": True,
            "profile": {
                "companyName": "Kenangan Global",
                "businessDescription": "Retail coffee chain & F&B brand from Indonesia",
                "customerType": "b2c",
                "currency": "IDR",
                "websiteUrl": "https://kenanganglobal.com/id/",
                "keyOffers": ["Kopi Kenangan Mantan", "Bundling Hemat"],
                "goals": "Increase repeat orders",
            },
        }
        with (
            patch(
                "app.api.routers.blueprints_discovery._crawl_website_url",
                return_value=("Title: Kenangan Global\nFrom Indonesia to the World. 1400+ Gerai kopi.", "kenanganglobal.com", None),
            ),
            patch("app.api.routers.blueprints_discovery.call_ai_json", return_value=ai_interview_reply),
        ):
            r = client.post(
                "/api/v1/guided-popup/interview-step",
                headers=headers,
                json={"messages": [], "latestMessage": "https://kenanganglobal.com/id/", "profile": {}},
            )
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["readyForBlueprint"] is True
        assert data["profile"]["companyName"] == "Kenangan Global"
        assert data["profile"]["currency"] == "IDR"
        assert data["crawledHost"] == "kenanganglobal.com"

        # 2. Interview step deterministic fallback when AI returns None
        with (
            patch(
                "app.api.routers.blueprints_discovery._crawl_website_url",
                return_value=("Title: Kopi Nusantara | Specialty Coffee", "kopinusantara.id", None),
            ),
            patch("app.api.routers.blueprints_discovery.call_ai_json", return_value=None),
        ):
            r_fb = client.post(
                "/api/v1/guided-popup/interview-step",
                headers=headers,
                json={"messages": [], "latestMessage": "https://kopinusantara.id", "profile": {}},
            )
        assert r_fb.status_code == 200, r_fb.text
        fb = r_fb.json()
        assert fb["profile"]["companyName"] == "Kopi Nusantara"
        assert fb["profile"]["currency"] == "IDR"
        assert fb["readyForBlueprint"] is True

        # 3. Draft setup blueprint (validating full WorkspaceBlueprint contract)
        with patch("app.api.routers.blueprints_discovery.call_ai_json", return_value=None):
            r_bp = client.post(
                "/api/v1/guided-popup/draft-blueprint",
                headers=headers,
                json={
                    "workspaceId": ws_id,
                    "profile": data["profile"],
                    "conversationTranscript": "Owner: https://kenanganglobal.com/id/",
                    "crawledWebsiteText": data["crawledWebsiteText"],
                },
            )
        assert r_bp.status_code == 200, r_bp.text
        bp_res = r_bp.json()
        bp = bp_res["blueprint"]
        assert bp["version"] == 1
        assert bp["settings"]["businessName"] == "Kenangan Global"
        assert bp["settings"]["defaultCurrency"] == "IDR"
        for req_key in ("pipeline", "catalogItems", "quoteWidget", "bookingPage", "knowledgeAndRules", "starterAgent", "tailoredDemoData", "sourcesUsed", "warnings"):
            assert req_key in bp, f"Missing blueprint key: {req_key}"
        assert bp_res.get("blueprintId")

        # 4. Apply blueprint payload into workspace
        r_apply = client.post(
            f"/api/v1/workspaces/{ws_id}/blueprints/apply-payload",
            headers=headers,
            json={
                "blueprintId": bp_res["blueprintId"],
                "blueprint": bp,
                "businessTypeLabel": bp_res["businessTypeLabel"],
                "sections": {
                    "applySettings": True,
                    "applyKnowledgeAndRules": True,
                    "applyStarterAgent": True,
                    "applyTailoredDemoData": True,
                },
            },
        )
        assert r_apply.status_code == 200, r_apply.text
        assert r_apply.json()["applied"] is True
        assert r_apply.json()["strategyReportQueued"] is False

        ws_after = client.get(f"/api/v1/workspaces/{ws_id}", headers=headers).json()
        assert ws_after["name"] == "Kenangan Global"
        assert client.get(f"/api/v1/workspaces/{ws_id}/rules", headers=headers).json()
        assert client.get(f"/api/v1/workspaces/{ws_id}/sops", headers=headers).json()
        agents = client.get(f"/api/v1/workspaces/{ws_id}/agents", headers=headers).json()
        assert any(a["name"] != "GIA" for a in agents)
        contacts = client.get(f"/api/v1/workspaces/{ws_id}/crm/contacts", headers=headers).json()
        assert len(contacts) >= 1

        # 5. Clone workspace
        r_clone = client.post(
            "/api/v1/workspaces/clone",
            headers=headers,
            json={"sourceWorkspaceId": ws_id, "newWorkspaceName": "Kenangan Global Clone"},
        )
        assert r_clone.status_code == 201, r_clone.text
        cloned = r_clone.json()
        assert cloned["name"] == "Kenangan Global Clone"
        assert cloned["id"] != ws_id
        clone_rules = client.get(f"/api/v1/workspaces/{cloned['id']}/rules", headers=headers).json()
        assert len(clone_rules) >= 1
