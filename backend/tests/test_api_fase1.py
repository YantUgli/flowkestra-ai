import os
import tempfile

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.db.base import Base
from app.db.session import get_db
from app.main import create_app


@pytest.fixture()
def client():
    fd, db_path = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    url = f"sqlite:///{db_path}"
    eng = create_engine(url, connect_args={"check_same_thread": False})
    TestingSession = sessionmaker(bind=eng, autoflush=False, autocommit=False, expire_on_commit=False)
    Base.metadata.create_all(bind=eng)

    app = create_app()

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as tc:
        yield tc
    eng.dispose()
    try:
        os.remove(db_path)
    except OSError:
        pass


def _auth_header(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_health_and_table_count(client: TestClient):
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"
    # Verify all 68 SQLAlchemy tables (19 Fase 1 + 3 auth + 24 Fase 2 + 22 Fase 3) are registered.
    assert len(Base.metadata.tables) == 68


def test_full_fase1_user_workspace_rbac_and_knowledge_flow(client: TestClient):
    # 1. Register owner & default workspace
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "name": "Joshua",
            "email": "josh@flowkestra.test",
            "password": "password123",
            "workspace_name": "Flowkestra HQ",
        },
    )
    assert reg.status_code == 201
    owner_token = reg.json()["token"]
    ws_id = reg.json()["default_workspace"]["id"]
    owner_hdr = _auth_header(owner_token)

    # 2. Register second user (viewer) & invite them
    reg2 = client.post(
        "/api/v1/auth/register",
        json={"name": "Viewer User", "email": "viewer@flowkestra.test", "password": "password123"},
    )
    assert reg2.status_code == 201
    viewer_hdr = _auth_header(reg2.json()["token"])

    inv = client.post(
        f"/api/v1/workspaces/{ws_id}/invites",
        headers=owner_hdr,
        json={"role": "viewer", "email": "viewer@flowkestra.test"},
    )
    assert inv.status_code == 201
    inv_token = inv.json()["token"]

    prev = client.get(f"/api/v1/invites/{inv_token}/preview")
    assert prev.status_code == 200
    assert prev.json()["workspace_name"] == "Flowkestra HQ"

    acc = client.post(f"/api/v1/invites/{inv_token}/accept", headers=viewer_hdr)
    assert acc.status_code == 200

    # 3. RBAC: viewer cannot create rules or invite others
    bad_rule = client.post(
        f"/api/v1/workspaces/{ws_id}/rules",
        headers=viewer_hdr,
        json={"title": "Blocked", "text": "Should fail"},
    )
    assert bad_rule.status_code == 403

    # 4. Owner creates rule & active/draft SOPs
    rule_res = client.post(
        f"/api/v1/workspaces/{ws_id}/rules",
        headers=owner_hdr,
        json={"title": "Discount Cap", "text": "Never exceed 15% discount.", "enabled": True},
    )
    assert rule_res.status_code == 201

    client.post(
        f"/api/v1/workspaces/{ws_id}/sops",
        headers=owner_hdr,
        json={"title": "Shipping Refund Policy", "department": "Ops", "status": "active", "visibility": "external", "body": "Refund allowed within 7 days."},
    )
    client.post(
        f"/api/v1/workspaces/{ws_id}/sops",
        headers=owner_hdr,
        json={"title": "Secret Refund Draft", "department": "Ops", "status": "draft", "visibility": "external", "body": "Draft refund."},
    )
    sop_lookup = client.post(
        f"/api/v1/workspaces/{ws_id}/sops/lookup",
        headers=viewer_hdr,
        json={"query": "refund", "audience": "external"},
    )
    assert sop_lookup.status_code == 200
    assert len(sop_lookup.json()["results"]) == 1
    assert sop_lookup.json()["results"][0]["title"] == "Shipping Refund Policy"

    # 5. Knowledge Vault chunking & hybrid search (restricted hidden from viewer)
    pub_doc = client.post(
        f"/api/v1/workspaces/{ws_id}/knowledge/docs",
        headers=owner_hdr,
        json={"title": "Product FAQ", "content": "Serum hydrating costs Rp120.000.\n\nSuitable for daily use.", "visibility": "external", "access_scope": "org"},
    )
    assert pub_doc.status_code == 201
    assert pub_doc.json()["chunk_count"] >= 1

    client.post(
        f"/api/v1/workspaces/{ws_id}/knowledge/docs",
        headers=owner_hdr,
        json={"title": "Board Financials", "content": "Serum margin secret figure.", "visibility": "internal", "access_scope": "restricted"},
    )

    viewer_search = client.post(
        f"/api/v1/workspaces/{ws_id}/knowledge/search",
        headers=viewer_hdr,
        json={"query": "serum"},
    )
    assert viewer_search.status_code == 200
    titles = [p["title"] for p in viewer_search.json()["passages"]]
    assert "Product FAQ" in titles
    assert "Board Financials" not in titles

    # 6. Company Memory: blocks secrets, routes low confidence to proposed, supersedes conflict
    blocked = client.post(
        f"/api/v1/workspaces/{ws_id}/memories/company",
        headers=owner_hdr,
        json={"text": "API key sk-1234567890abcdefghijklmnop"},
    )
    assert blocked.status_code == 400
    assert blocked.json()["detail"]["code"] == "SENSITIVE_CONTENT_BLOCKED"

    m1 = client.post(
        f"/api/v1/workspaces/{ws_id}/memories/company",
        headers=owner_hdr,
        json={"text": "Cutoff shipping schedule is 14:00 WIB daily", "kind": "client_fact", "confidence": 0.95},
    )
    assert m1.status_code == 201
    assert m1.json()["status"] == "active"

    m2 = client.post(
        f"/api/v1/workspaces/{ws_id}/memories/company",
        headers=owner_hdr,
        json={"text": "Cutoff shipping schedule is 16:00 WIB daily", "kind": "client_fact", "confidence": 0.95},
    )
    assert m2.status_code == 201
    assert m1.json()["id"] in m2.json()["superseded_ids"]

    m_low = client.post(
        f"/api/v1/workspaces/{ws_id}/memories/company",
        headers=owner_hdr,
        json={"text": "Customers maybe prefer green packaging", "kind": "preference", "confidence": 0.6},
    )
    assert m_low.status_code == 201
    assert m_low.json()["status"] == "proposed"

    # 7. Governance: Competency check + Lineage + UU PDP Export
    chk = client.post(
        f"/api/v1/workspaces/{ws_id}/governance/checks",
        headers=owner_hdr,
        json={"question": "What is our refund policy?", "expected_keywords": ["7 days"], "should_abstain": False},
    )
    assert chk.status_code == 201
    ev = client.post(
        f"/api/v1/governance/checks/{chk.json()['id']}/evaluate",
        headers=owner_hdr,
        json={"candidate_answer": "Customers can refund within 7 days."},
    )
    assert ev.status_code == 200
    assert ev.json()["last_status"] == "pass"

    export = client.get(f"/api/v1/workspaces/{ws_id}/governance/privacy-export", headers=owner_hdr)
    assert export.status_code == 200
    assert "ROPA-01" in export.json()["ropa_csv"]
    assert "UU PDP" in export.json()["dpia_markdown"]

    lineage = client.get(f"/api/v1/workspaces/{ws_id}/governance/lineage", headers=owner_hdr)
    assert lineage.status_code == 200
    assert len(lineage.json()) >= 4

    # 8. Notifications Bell: sanitize PII/route, unread count, mark all read
    notif = client.post(
        f"/api/v1/workspaces/{ws_id}/notifications",
        headers=owner_hdr,
        json={"kind": "memory_review", "title": "Review email owner@x.com", "summary": "Call +6281234567890", "route": "https://evil.example"},
    )
    assert notif.status_code == 201
    assert "[redacted-email]" in notif.json()["title"]
    assert notif.json()["route"] == f"/w/{ws_id}"
    assert client.get(f"/api/v1/workspaces/{ws_id}/notifications/unread-count", headers=owner_hdr).json()["count"] == 1
    assert client.post(f"/api/v1/workspaces/{ws_id}/notifications/read-all", headers=owner_hdr).json()["updated"] == 1
    assert client.get(f"/api/v1/workspaces/{ws_id}/notifications/unread-count", headers=owner_hdr).json()["count"] == 0

    # 9. Workspace email change flow + module preset toggle
    preset = client.post(
        f"/api/v1/workspaces/{ws_id}/modules/preset",
        headers=owner_hdr,
        json={"preset_key": "strategy_content"},
    )
    assert preset.status_code == 200
    assert preset.json()["active_presets"]["strategy_content"] is True

    req_mail = client.post("/api/v1/users/me/email-change/request", headers=owner_hdr, json={"new_email": "josh-new@flowkestra.test"})
    assert req_mail.status_code == 200
    code = req_mail.json()["dev_code_hint"]
    conf = client.post("/api/v1/users/me/email-change/confirm", headers=owner_hdr, json={"code": code})
    assert conf.status_code == 200
    assert conf.json()["email"] == "josh-new@flowkestra.test"
