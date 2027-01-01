"""End-to-end API integration tests for Fase 2 (all 24 new tables & public routes)."""
import os
import tempfile

from fastapi.testclient import TestClient
import pytest

from app.db.base import Base
from app.db.session import SessionLocal, engine, init_db
from app.main import create_app


@pytest.fixture(scope="module")
def client():
    tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
    tmp.close()
    os.environ["DATABASE_URL"] = f"sqlite:///{tmp.name}"
    from app.config import get_settings
    get_settings.cache_clear()
    from app.db import models, models_fase2  # noqa: F401
    from sqlalchemy import create_engine, event
    from sqlalchemy.orm import sessionmaker

    test_eng = create_engine(f"sqlite:///{tmp.name}", connect_args={"check_same_thread": False})

    @event.listens_for(test_eng, "connect")
    def _fk(dbapi_conn, _rec):  # type: ignore[no-untyped-def]
        dbapi_conn.execute("PRAGMA foreign_keys=ON")

    Base.metadata.create_all(bind=test_eng)
    TestSession = sessionmaker(bind=test_eng, autoflush=False, autocommit=False, expire_on_commit=False)

    from app.db.session import get_db

    app = create_app()

    def _override_db():
        db = TestSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override_db
    with TestClient(app) as c:
        yield c
    test_eng.dispose()
    if os.path.exists(tmp.name):
        os.unlink(tmp.name)


def test_total_table_count_is_68(client):
    assert len(Base.metadata.tables) == 68


def test_full_fase2_marketing_creative_documents_discovery_flow(client):
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "name": "Dina Owner",
            "email": "dina.fase2@example.com",
            "password": "Password123!",
            "workspace_name": "Kopi Nusantara",
        },
    )
    assert reg.status_code == 201, reg.text
    token = reg.json()["token"]
    ws_id = reg.json()["default_workspace"]["id"]
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Foundation card + sync playbook
    f_res = client.put(
        f"/api/v1/workspaces/{ws_id}/foundations",
        headers=headers,
        json={
            "stage_id": "gw_positioning",
            "card_key": "gw_value_proposition",
            "content": "Kopi sangrai harian untuk kedai lokal.",
            "status": "draft",
        },
    )
    assert f_res.status_code == 200
    sync_res = client.post(
        f"/api/v1/workspaces/{ws_id}/foundations/gw_positioning/sync-playbook",
        headers=headers,
    )
    assert sync_res.status_code == 200
    assert sync_res.json()["synced_cards"] == 1

    # 2. Brief creation auto-prefills from Foundation
    b_res = client.post(
        f"/api/v1/workspaces/{ws_id}/briefs",
        headers=headers,
        json={"brief_type": "landing_page", "title": "Brief Promo Kopi"},
    )
    assert b_res.status_code == 201
    assert "gw_value_proposition" in b_res.json()["context_sources"]

    # 3. Campaign with ig_wa_bridge funnel blueprint
    c_res = client.post(
        f"/api/v1/workspaces/{ws_id}/campaigns",
        headers=headers,
        json={"name": "Promo Q1", "funnel_blueprint": "ig_wa_bridge", "template_slug": "lead_gen_sprint"},
    )
    assert c_res.status_code == 201
    assert len(c_res.json()["funnel_steps"]) == 4
    assert len(c_res.json()["proposed_deliverables"]) == 5

    # 4. Advisor scan
    rec_res = client.post(f"/api/v1/workspaces/{ws_id}/recommendations/scan", headers=headers)
    assert rec_res.status_code == 200
    assert len(rec_res.json()) >= 1

    # 5. Landing Page create (XSS stripped) -> publish -> public view increments views_count
    lp_res = client.post(
        f"/api/v1/workspaces/{ws_id}/landing-pages",
        headers=headers,
        json={
            "title": "Promo Q1",
            "html_content": "<h2>Kopi Q1</h2><script>alert(1)</script><a href='javascript:evil()'>Beli</a>",
            "css_content": "h2 { color: #2563eb; } @import url('https://evil.com/x.css');",
        },
    )
    assert lp_res.status_code == 201
    lp = lp_res.json()
    assert lp["slug"] == "kopi-nusantara-promo-q1"
    assert "<script" not in lp["html_content"].lower()
    assert "@import" not in lp["css_content"].lower()

    assert client.get(f"/api/v1/public/landing/{lp['slug']}").status_code == 404
    pub_res = client.post(f"/api/v1/landing-pages/{lp['id']}/publish", headers=headers)
    assert pub_res.status_code == 200
    view1 = client.get(f"/api/v1/public/landing/{lp['slug']}")
    assert view1.status_code == 200
    assert view1.json()["views_count"] == 1

    # 6. Social Post -> Review Share Link -> Public Approve
    sp_res = client.post(
        f"/api/v1/workspaces/{ws_id}/social/posts",
        headers=headers,
        json={"title": "Reels Promo Q1", "platform": "instagram", "status": "needs_review", "caption": "Coba kopi baru!"},
    )
    assert sp_res.status_code == 201
    post_id = sp_res.json()["id"]

    rl_res = client.post(
        f"/api/v1/workspaces/{ws_id}/social/review-links",
        headers=headers,
        json={"title": "Review Januari", "include_ideas": False, "expiry_days": 7},
    )
    assert rl_res.status_code == 201
    raw_token = rl_res.json()["token"]

    pub_cal = client.get(f"/api/v1/public/calendar-review/{raw_token}")
    assert pub_cal.status_code == 200
    assert pub_cal.json()["counts"]["waiting"] == 1

    approve_res = client.post(
        f"/api/v1/public/calendar-review/{raw_token}/posts/{post_id}/review",
        json={"reviewer_name": "Klien Sari", "decision": "approve", "note": "Mantap!"},
    )
    assert approve_res.status_code == 200
    assert approve_res.json()["status"] == "approved"

    # 7. Brand Kit + Document (exact math) + Approval Queue
    bk_res = client.put(
        f"/api/v1/workspaces/{ws_id}/brand-kit",
        headers=headers,
        json={"company_name": "Kopi Nusantara", "accent_color": "#2563eb"},
    )
    assert bk_res.status_code == 200

    doc_res = client.post(
        f"/api/v1/workspaces/{ws_id}/documents",
        headers=headers,
        json={
            "kind": "quotation",
            "customer_name": "Budi",
            "title": "Supply Biji Kopi",
            "items": [{"name": "Arabika 1kg", "qty": 2, "unit_price": 500000}],
            "discount": 100000,
            "tax_rate": 11,
        },
    )
    assert doc_res.status_code == 201
    doc = doc_res.json()
    assert doc["total"] == 999000

    app_res = client.post(f"/api/v1/documents/{doc['id']}/submit-approval", headers=headers)
    assert app_res.status_code == 201
    app_id = app_res.json()["id"]

    dec_res = client.post(
        f"/api/v1/approvals/{app_id}/decide",
        headers=headers,
        json={"decision": "approve"},
    )
    assert dec_res.status_code == 200
    assert dec_res.json()["status"] == "approved"

    # 8. Discovery Session -> message -> synthesize -> save to Vault
    ds_res = client.post(
        f"/api/v1/workspaces/{ws_id}/discovery-sessions",
        headers=headers,
        json={"mode": "company", "subject_name": "Kopi Nusantara"},
    )
    assert ds_res.status_code == 201
    ds_id = ds_res.json()["id"]
    client.post(f"/api/v1/discovery-sessions/{ds_id}/messages", headers=headers, json={"content": "Fokus UMKM kedai kopi"})
    syn_res = client.post(f"/api/v1/discovery-sessions/{ds_id}/synthesize", headers=headers)
    assert syn_res.status_code == 200
    assert syn_res.json()["status"] == "ready"
    save_res = client.post(f"/api/v1/discovery-sessions/{ds_id}/save-to-vault", headers=headers)
    assert save_res.status_code == 200
    assert save_res.json()["session"]["status"] == "saved"

    # 9. Workspace stats reflect Fase 2 counts
    ws_get = client.get(f"/api/v1/workspaces/{ws_id}", headers=headers)
    assert ws_get.status_code == 200
    stats = ws_get.json()["stats"]
    assert stats["campaigns"] == 1
    assert stats["briefs"] == 1
    assert stats["social_posts"] == 1
    assert stats["landing_pages"] == 1
    assert stats["business_documents"] == 1
    assert stats["pending_approvals"] == 0
    assert stats["knowledge_docs"] == 1
