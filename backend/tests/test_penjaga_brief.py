"""Konten dari modul bisnis ditahan kalau tidak sesuai brief yang disetujui."""
import json

import pytest
from conftest import sql
from fastapi.testclient import TestClient

from app.main import app

CLIENT = TestClient(app)
GOOD = "Serum Contoh diskon 10% jadi Rp116.100 dengan kode GLOW10, mulai 18 Januari 2027."


@pytest.fixture
def active(room):
    sql("update profil set isi = cast(:i as jsonb) where id = :p", p=room.profile, i=json.dumps({
        "batas_diskon_persen": 25, "kata_terlarang": ["termurah"],
        "produk": [{"nama": "Serum", "harga_normal": 129000}, {"nama": "Toner", "harga_normal": 75000}]}))
    sql("update brief set status = 'disetujui', diputuskan_oleh = :u, diputuskan_pada = now(), isi = cast(:i as jsonb)"
        " where id = :b", b=room.brief, u=room.users["owner"], i=json.dumps({
            "harga_normal": 129000, "diskon_persen": 10, "diskon_sales_maks_persen": 15, "kode_promo": "GLOW10",
            "tanggal_mulai": "2027-01-18", "tanggal_selesai": "2027-01-25"}))
    return room


def post(room, **body):
    return CLIENT.post(f"/api/v1/workspaces/{room.company}/social/posts", headers=room.headers["marketing"],
                       json={"title": "Promo", **body})


def test_matching_post_can_be_approved(active):
    assert post(active, caption=GOOD, status="approved").status_code == 201


@pytest.mark.parametrize("caption,rule", [
    ("Diskon 20% minggu ini", "P-02"), ("Serum cuma Rp99.000", "P-03"), ("Pakai kode GLOW20", "P-04"),
    ("Mulai 20 Februari 2027", "P-05"), ("Serum termurah", "P-06"),
])
def test_violating_post_is_held_but_can_stay_a_draft(active, caption, rule):
    draft = post(active, caption=caption, status="draft")
    assert draft.status_code == 201
    for status in ("approved", "scheduled", "published"):
        held = CLIENT.patch(f"/api/v1/social/posts/{draft.json()['id']}", headers=active.headers["marketing"],
                            json={"status": status})
        assert held.status_code == 409
        assert rule in {v["aturan"] for v in held.json()["detail"]["violations"]}
    rows = CLIENT.get(f"/api/v1/workspaces/{active.company}/social/posts", headers=active.headers["owner"]).json()
    assert [r["status"] for r in rows] == ["draft"]


def test_text_inside_slides_is_checked(active):
    assert post(active, caption=GOOD, status="approved", slides=[{"elements": [{"text": "Diskon 50%"}]}]).status_code == 409


def test_editing_an_approved_post_is_checked_again(active):
    saved = post(active, caption=GOOD, status="approved").json()
    held = CLIENT.patch(f"/api/v1/social/posts/{saved['id']}", headers=active.headers["marketing"], json={"caption": "Diskon 40%"})
    assert held.status_code == 409


def test_landing_page_ignores_css_but_checks_text(active):
    def publish(html, slug):
        page = CLIENT.post(f"/api/v1/workspaces/{active.company}/landing-pages", headers=active.headers["marketing"],
                           json={"title": "Promo", "slug": slug, "html_content": html}).json()
        return CLIENT.post(f"/api/v1/landing-pages/{page['id']}/publish", headers=active.headers["marketing"])

    good = publish(f'<div style="width:100%"><p>{GOOD}</p></div>', f"a-{active.company}")
    assert good.status_code == 200, good.text
    assert publish("<p>Diskon 70%</p>", f"b-{active.company}").status_code == 409


def message(room, content, opted_out=False, direction="outbound_human"):
    headers = room.headers["sales"]
    contact = CLIENT.post(f"/api/v1/workspaces/{room.company}/crm/contacts", headers=headers, json={"name": "Dewi"}).json()
    if opted_out:
        CLIENT.patch(f"/api/v1/crm/contacts/{contact['id']}", headers=headers, json={"opted_out": True})
    conv = CLIENT.post(f"/api/v1/workspaces/{room.company}/crm/conversations", headers=headers,
                       json={"contact_id": contact["id"]}).json()
    return CLIENT.post(f"/api/v1/crm/conversations/{conv['id']}/messages", headers=headers,
                       json={"content": content, "direction": direction})


@pytest.mark.parametrize("content,status", [
    ("Halo Kak Dewi, pesanannya dikirim tanggal 5 ya", 201), ("Toner harganya Rp75.000 Kak", 201),
    ("Khusus Kakak diskon 15%", 201), ("Khusus Kakak diskon 20%", 409), ("Serum Rp50.000 saja", 409),
])
def test_customer_messages_follow_the_sales_limit(active, content, status):
    assert message(active, content).status_code == status


def test_opted_out_contact_cannot_be_messaged(active):
    assert message(active, "Halo Kak", opted_out=True).status_code == 409
    assert message(active, "Stop ya", opted_out=True, direction="inbound").status_code == 201


def test_without_active_brief_only_company_limits_apply(room):
    assert post(room, caption="Diskon 25% akhir pekan", status="approved").status_code == 201
    assert post(room, caption="Diskon 30% akhir pekan", status="approved").status_code == 409


def test_chatbot_does_not_quote_documents_that_break_the_brief(active):
    base = f"/api/v1/workspaces/{active.company}"
    headers = active.headers["owner"]
    for title, content in [("Lama", "Ongkir promo lama: diskon 70% semua serum."), ("Baru", "Ongkir gratis untuk Jabodetabek.")]:
        made = CLIENT.post(f"{base}/knowledge/docs", headers=headers,
                           json={"title": title, "content": content, "visibility": "external"})
        assert made.status_code == 201, made.text
    bot = CLIENT.post(f"{base}/crm/chatbots", headers=headers,
                      json={"name": "Tanya", "slug": f"tanya-{active.company[:8]}", "welcome_message": "Halo"})
    assert bot.status_code == 201, bot.text
    reply = CLIENT.post(f"/api/v1/public/chatbot/{bot.json()['slug']}/message",
                        json={"session_token": "sesi-1234567890", "message": "ongkir promo serum"}).json()["reply"]
    assert "70%" not in reply and "Jabodetabek" in reply
