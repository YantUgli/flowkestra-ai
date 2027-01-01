"""End-to-end API tests for Fase 3 (CRM, Capture, Bookings, Chatbots, Tickets & Support)."""
import os
import tempfile

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from app.db.base import Base
from app.db.session import get_db
from app.main import create_app


@pytest.fixture()
def client():
    fd, db_path = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    eng = create_engine(f"sqlite:///{db_path}", connect_args={"check_same_thread": False})

    @event.listens_for(eng, "connect")
    def _fk(dbapi_conn, _rec):
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA foreign_keys=ON")
        cur.close()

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


def _register(client: TestClient):
    res = client.post(
        "/api/v1/auth/register",
        json={
            "name": "Joshua",
            "email": "josh-f3@flowkestra.test",
            "password": "Password123!",
            "workspace_name": "Kopi Nusantara F3",
        },
    )
    assert res.status_code == 201, res.text
    data = res.json()
    return data["default_workspace"]["id"], {"Authorization": f"Bearer {data['token']}"}


def test_full_fase3_crm_capture_booking_chatbot_tickets_flow(client: TestClient):
    ws_id, h = _register(client)

    # 1. Pipeline auto-bootstrap
    pipes = client.get(f"/api/v1/workspaces/{ws_id}/crm/pipelines", headers=h)
    assert pipes.status_code == 200
    pipe = pipes.json()[0]
    assert pipe["is_default"] is True
    assert len(pipe["stages"]) == 6

    # 2. Companies dedup + domain guard
    comp = client.post(
        f"/api/v1/workspaces/{ws_id}/crm/companies",
        headers=h,
        json={"name": "PT Kopi Nusantara", "domain": "kopinusantara.co.id", "website": "https://kopinusantara.co.id"},
    )
    assert comp.status_code == 201, comp.text
    comp_id = comp.json()["id"]

    dup = client.post(
        f"/api/v1/workspaces/{ws_id}/crm/companies",
        headers=h,
        json={"name": "PT. Kopi  Nusantara"},
    )
    assert dup.status_code == 400

    # 3. Contact auto-link by work email + stage suggestion approve -> won_at set
    contact = client.post(
        f"/api/v1/workspaces/{ws_id}/crm/contacts",
        headers=h,
        json={"name": "Dina", "email": "dina@kopinusantara.co.id", "deal_value": 5000000},
    )
    assert contact.status_code == 201, contact.text
    assert contact.json()["company_id"] == comp_id
    contact_id = contact.json()["id"]

    sugg = client.post(
        f"/api/v1/workspaces/{ws_id}/crm/stage-suggestions",
        headers=h,
        json={"contact_id": contact_id, "to_stage_id": "won", "reason": "DP sudah dibayar"},
    )
    assert sugg.status_code == 201
    res_sugg = client.post(f"/api/v1/crm/stage-suggestions/{sugg.json()['id']}/resolve", headers=h, json={"action": "approve"})
    assert res_sugg.status_code == 200
    assert res_sugg.json()["status"] == "approved"

    c360 = client.get(f"/api/v1/crm/contacts/{contact_id}/360", headers=h)
    assert c360.status_code == 200
    assert c360.json()["contact"]["stage_id"] == "won"
    assert c360.json()["contact"]["won_at"] is not None

    # 4. WA Rotator public round-robin cycling
    rot = client.post(
        f"/api/v1/workspaces/{ws_id}/crm/rotators",
        headers=h,
        json={
            "name": "CS Kopi",
            "slug": "cs-kopi",
            "mode": "round_robin",
            "operators": [
                {"name": "Rina", "phone": "08111111111"},
                {"name": "Budi", "phone": "08222222222"},
            ],
            "message_template": "Halo [oname], info promo dari [utm_source]",
        },
    )
    assert rot.status_code == 201, rot.text
    click1 = client.post("/api/v1/public/rotator/cs-kopi/click", json={"utm_source": "tiktok"})
    click2 = client.post("/api/v1/public/rotator/cs-kopi/click", json={"utm_source": "ig"})
    assert click1.status_code == 200 and click1.json()["operator_name"] == "Rina"
    assert click2.status_code == 200 and click2.json()["operator_name"] == "Budi"
    assert "https://wa.me/628111111111" in click1.json()["wa_url"]

    # 5. Lead Form + Quote Calculator public submit -> auto-creates CRM contact with deal_value
    form = client.post(
        f"/api/v1/workspaces/{ws_id}/crm/forms",
        headers=h,
        json={
            "name": "Promo Catering Kopi",
            "slug": "promo-kopi",
            "pipeline_id": pipe["id"],
            "stage_id": "new_lead",
            "design": {"mode": "quote_calculator", "currency": "IDR", "basePrice": 200000},
            "fields": [
                {"id": "name", "label": "Nama", "type": "text", "required": True, "mapTo": "name"},
                {"id": "phone", "label": "WhatsApp", "type": "phone", "required": True, "mapTo": "phone"},
                {"id": "cups", "label": "Jumlah Cup", "type": "number", "required": True, "pricingMode": "per_unit", "unitPrice": 15000, "unitLabel": "cup"},
            ],
            "unbundled_consent": {"enabled": True, "requireServiceConsent": True},
        },
    )
    assert form.status_code == 201, form.text
    quote_res = client.post("/api/v1/public/forms/promo-kopi/quote", json={"values": {"cups": 20}})
    assert quote_res.status_code == 200 and quote_res.json()["total"] == 500000

    bad_submit = client.post(
        "/api/v1/public/forms/promo-kopi/submit",
        json={"values": {"name": "Sari", "phone": "08199998888", "cups": 20}, "service_accepted": False},
    )
    assert bad_submit.status_code == 400

    good_submit = client.post(
        "/api/v1/public/forms/promo-kopi/submit",
        json={"values": {"name": "Sari", "phone": "08199998888", "cups": 20}, "service_accepted": True},
    )
    assert good_submit.status_code == 201, good_submit.text
    assert good_submit.json()["quote"]["total"] == 500000

    # 6. Catalog + Booking Page + Public Booking + Capacity Check
    cat = client.post(
        f"/api/v1/workspaces/{ws_id}/crm/catalog",
        headers=h,
        json={"name": "Paket Mesin Espresso", "price": 12500000, "category": "Hardware"},
    )
    assert cat.status_code == 201
    bp = client.post(
        f"/api/v1/workspaces/{ws_id}/crm/booking-pages",
        headers=h,
        json={"name": "Demo Mesin", "slug": "demo-kopi", "duration_minutes": 60, "start_time": "09:00", "end_time": "12:00"},
    )
    assert bp.status_code == 201, bp.text
    avail = client.get("/api/v1/public/booking/demo-kopi?date=2027-01-04")
    assert avail.status_code == 200
    first_slot = avail.json()["slots"][0]
    booked = client.post(
        "/api/v1/public/booking/demo-kopi/book",
        json={"customer_name": "Andi", "customer_phone": "08177776666", "start_at": first_slot["start_at"], "end_at": first_slot["end_at"]},
    )
    assert booked.status_code == 201, booked.text
    assert booked.json()["contact_id"] is not None

    # 7. Public Chatbot auto-escalates refund keyword -> TK-1001 ticket
    bot = client.post(
        f"/api/v1/workspaces/{ws_id}/crm/chatbots",
        headers=h,
        json={
            "name": "Tanya Kopi",
            "slug": "tanya-kopi",
            "welcome_message": "Halo! Ada yang bisa dibantu?",
            "starter_prompts": ["Status pesanan"],
        },
    )
    assert bot.status_code == 201, bot.text
    chat_res = client.post(
        "/api/v1/public/chatbot/tanya-kopi/message",
        json={"session_token": "sess_qa_123456", "message": "Saya mau minta refund karena barang salah kirim!"},
    )
    assert chat_res.status_code == 200, chat_res.text
    assert chat_res.json()["ticket_created"] is True
    assert chat_res.json()["ticket_number"] == "TK-1001"
    assert chat_res.json()["escalated_to_human"] is True

    # 8. Resolve ticket & verify overview stats
    tickets = client.get(f"/api/v1/workspaces/{ws_id}/crm/tickets", headers=h).json()["tickets"]
    assert len(tickets) == 1
    t_upd = client.patch(
        f"/api/v1/crm/tickets/{tickets[0]['id']}",
        headers=h,
        json={"stage": "resolved", "resolution_summary": "Refund diproses"},
    )
    assert t_upd.status_code == 200
    assert t_upd.json()["stage"] == "resolved"
    assert t_upd.json()["requires_human_review"] is False

    # 9. Support Feedback append + archive
    app_fb = client.post(
        "/api/v1/support/feedback/append",
        headers=h,
        json={"kind": "request", "title": "Export CSV", "summary": "Tambah tombol export CSV di kontak"},
    )
    assert app_fb.status_code == 200 and app_fb.json()["entry_count"] == 1
    arch = client.post("/api/v1/support/feedback/archive", headers=h, json={"title": "Ronde QA 3"})
    assert arch.status_code == 201

    ws_stats = client.get(f"/api/v1/workspaces/{ws_id}", headers=h).json()["stats"]
    assert ws_stats["contacts"] >= 3
    assert ws_stats["companies"] == 1
    assert ws_stats["tickets"] == 1
    assert ws_stats["bookings"] == 1
    assert ws_stats["lead_forms"] == 1
    assert ws_stats["rotator_links"] == 1
    assert ws_stats["chatbots"] == 1
