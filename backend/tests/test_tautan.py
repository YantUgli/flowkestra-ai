"""Tes integrasi endpoint tautan campaign dan pengalihan publik."""
import json
import string
import uuid
from contextlib import contextmanager
from types import SimpleNamespace

import pytest
from conftest import add_profile, sql
from fastapi.testclient import TestClient

from app.api import tautan as tautan_api
from app.main import app

CLIENT = TestClient(app, follow_redirects=False)
ALLOWED_CODE_CHARS = set(string.ascii_lowercase + string.digits)


def update_profile(room, *, no_wa="0812-3456-7890", url_halaman="https://contoh.id/promo", profile_id=None):
    target = room.profile if profile_id is None else profile_id
    payload = {"no_wa": no_wa, "url_halaman": url_halaman}
    sql("update profil set isi = isi || cast(:i as jsonb) where id = :id", i=json.dumps(payload), id=target)


def approve_brief(room):
    sql(
        "update brief set status = 'disetujui', diputuskan_oleh = :u, diputuskan_pada = now() where id = :id",
        u=room.users["owner"],
        id=room.brief,
    )


@pytest.fixture
def active(room):
    """Ruang demo dengan brief disetujui serta nomor WhatsApp dan halaman promo valid."""
    update_profile(room)
    approve_brief(room)
    return room


def create_link(room, body=None, role="marketing", headers=None, campaign_id=None):
    target = room.campaign if campaign_id is None else campaign_id
    hdrs = room.headers[role] if headers is None else headers
    payload = {"kanal": "Instagram", "tujuan": "whatsapp"} if body is None else body
    return CLIENT.post(f"/api/v1/campaign/{target}/tautan", json=payload, headers=hdrs)


def list_links(room, role="marketing", headers=None, campaign_id=None):
    target = room.campaign if campaign_id is None else campaign_id
    hdrs = room.headers[role] if headers is None else headers
    return CLIENT.get(f"/api/v1/campaign/{target}/tautan", headers=hdrs)


def error_code(response):
    return response.json()["error"]["kode"]


def link_count(campaign_id):
    return sql("select count(*) as total from tautan where campaign_id = :c", c=campaign_id)[0].total


def visit_count(link_id):
    return sql("select count(*) as total from kunjungan where tautan_id = :t", t=link_id)[0].total


def action_logs(object_id):
    return sql(
        "select aksi, objek, sesudah from log_aksi where objek_id = :id order by id",
        id=object_id,
    )


def test_create_link_and_record_action_log(active):
    response = create_link(active, {"kanal": "  Instagram  ", "tujuan": "whatsapp"})
    assert response.status_code == 201
    data = response.json()
    assert set(data.keys()) == {"id", "kode", "kanal", "tujuan", "url", "kunjungan"}
    assert len(data["kode"]) == 8
    assert set(data["kode"]).issubset(ALLOWED_CODE_CHARS)
    assert data["kanal"] == "Instagram"
    assert data["tujuan"] == "whatsapp"
    assert data["url"] == "https://wa.me/6281234567890"
    assert data["kunjungan"] == 0

    logs = action_logs(uuid.UUID(data["id"]))
    assert len(logs) == 1
    assert logs[0].aksi == "buat_tautan"
    assert logs[0].objek == "tautan"
    assert logs[0].sesudah == {
        "kanal": "Instagram",
        "tujuan": "whatsapp",
        "kode": data["kode"],
    }


def test_multiple_links_for_same_channel_are_allowed(active):
    first = create_link(active, {"kanal": "Instagram", "tujuan": "whatsapp"})
    second = create_link(active, {"kanal": "Instagram", "tujuan": "halaman"})
    assert first.status_code == 201
    assert second.status_code == 201
    assert first.json()["kode"] != second.json()["kode"]
    assert first.json()["id"] != second.json()["id"]
    assert link_count(active.campaign) == 2


def test_destination_uses_profile_from_approved_brief(active):
    newer_profile = add_profile(active, 2, 30)
    update_profile(
        active,
        no_wa="0899-0000-1111",
        url_halaman="https://versi-baru.id/promo",
        profile_id=newer_profile,
    )
    wa = create_link(active, {"kanal": "WA", "tujuan": "whatsapp"})
    page = create_link(active, {"kanal": "Web", "tujuan": "halaman"})
    assert wa.status_code == 201
    assert wa.json()["url"] == "https://wa.me/6281234567890"
    assert page.status_code == 201
    assert page.json()["url"] == "https://contoh.id/promo"


def test_create_requires_approved_brief(room):
    update_profile(room)
    response = create_link(room)
    assert response.status_code == 409
    assert error_code(response) == "BRIEF_BELUM_DISETUJUI"
    assert response.json()["error"]["pesan"] == "Brief perlu disetujui Owner sebelum tautan dibuat."
    assert link_count(room.campaign) == 0
    assert sql("select count(*) as total from log_aksi where perusahaan_id = :c", c=room.company)[0].total == 0


@pytest.mark.parametrize(
    "raw_phone,expected_url",
    [
        ("0812-3456-7890", "https://wa.me/6281234567890"),
        ("+62 812 3456 7890", "https://wa.me/6281234567890"),
        ("(0812) 3456.7890", "https://wa.me/6281234567890"),
    ],
)
def test_valid_whatsapp_formats(active, raw_phone, expected_url):
    update_profile(active, no_wa=raw_phone)
    response = create_link(active, {"kanal": "Instagram", "tujuan": "whatsapp"})
    assert response.status_code == 201
    assert response.json()["url"] == expected_url


@pytest.mark.parametrize("raw_phone", [None, "", "abc", "0812345", "08123456789012345", "+62812٣٤٥٦٧٨٩٠"])
def test_invalid_whatsapp_numbers_are_refused(active, raw_phone):
    update_profile(active, no_wa=raw_phone)
    response = create_link(active, {"kanal": "Instagram", "tujuan": "whatsapp"})
    assert response.status_code == 409
    assert error_code(response) == "TUJUAN_BELUM_DIISI"
    assert response.json()["error"]["pesan"] == "Nomor WhatsApp di profil belum diisi atau tidak sah."
    assert response.json()["error"]["rincian"] == ["no_wa"]
    assert link_count(active.campaign) == 0


def test_valid_page_url_is_trimmed(active):
    update_profile(active, url_halaman="  https://contoh.id/promo?ref=ig  ")
    response = create_link(active, {"kanal": "Story", "tujuan": "halaman"})
    assert response.status_code == 201
    assert response.json()["url"] == "https://contoh.id/promo?ref=ig"


@pytest.mark.parametrize(
    "raw_url",
    [
        None,
        "",
        "http://contoh.id/promo",
        "HTTPS://contoh.id/promo",
        "https://contoh.id/promo baru",
        "https://contoh.id/\tpromo",
        "https://contoh.id/\x07promo",
        "https://",
        "https://[tidak-sah",
    ],
)
def test_invalid_page_urls_are_refused(active, raw_url):
    update_profile(active, url_halaman=raw_url)
    response = create_link(active, {"kanal": "Story", "tujuan": "halaman"})
    assert response.status_code == 409
    assert error_code(response) == "TUJUAN_BELUM_DIISI"
    assert response.json()["error"]["pesan"] == "Alamat halaman di profil belum diisi atau tidak sah."
    assert response.json()["error"]["rincian"] == ["url_halaman"]
    assert link_count(active.campaign) == 0


def test_page_url_with_null_byte_is_refused():
    with pytest.raises(tautan_api.ApiError) as exc_info:
        tautan_api._build_page_url("https://contoh.id/\x00promo")
    assert exc_info.value.status == 409
    assert exc_info.value.code == "TUJUAN_BELUM_DIISI"
    assert exc_info.value.details == ["url_halaman"]


@pytest.mark.parametrize(
    "body",
    [
        {"kanal": "Instagram", "tujuan": "whatsapp", "url": "https://jahat.example"},
        {"kanal": "   ", "tujuan": "whatsapp"},
        {"kanal": "a" * 51, "tujuan": "whatsapp"},
        {"kanal": "Insta\x00gram", "tujuan": "whatsapp"},
        {"kanal": "Instagram", "tujuan": "email"},
    ],
)
def test_invalid_request_body_is_refused(active, body):
    response = create_link(active, body)
    assert response.status_code == 422
    assert error_code(response) == "ISI_TIDAK_SAH"
    assert link_count(active.campaign) == 0


def test_code_collision_retries_with_new_code(active, monkeypatch):
    first = create_link(active, {"kanal": "Instagram", "tujuan": "whatsapp"})
    assert first.status_code == 201
    taken = first.json()["kode"]
    fresh = "zzzz9999" if taken != "zzzz9999" else "yyyy8888"
    codes = iter([taken, fresh])
    monkeypatch.setattr(tautan_api, "_generate_code", lambda: next(codes))

    second = create_link(active, {"kanal": "TikTok", "tujuan": "halaman"})
    assert second.status_code == 201
    assert second.json()["kode"] == fresh
    assert link_count(active.campaign) == 2


def test_code_collision_stops_after_five_attempts(active, monkeypatch):
    first = create_link(active, {"kanal": "Instagram", "tujuan": "whatsapp"})
    taken = first.json()["kode"]
    calls = 0

    def always_taken():
        nonlocal calls
        calls += 1
        return taken

    monkeypatch.setattr(tautan_api, "_generate_code", always_taken)

    with pytest.raises(RuntimeError):
        create_link(active, {"kanal": "TikTok", "tujuan": "halaman"})
    assert calls == 5
    assert link_count(active.campaign) == 1


def test_list_orders_by_kanal_then_kode_and_counts_visits(active):
    ig_one = create_link(active, {"kanal": "Instagram", "tujuan": "whatsapp"}).json()
    ig_two = create_link(active, {"kanal": "Instagram", "tujuan": "halaman"}).json()
    tt = create_link(active, {"kanal": "TikTok", "tujuan": "halaman"}).json()

    browser = {"user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1"}
    CLIENT.get(f"/t/{ig_one['kode']}", headers=browser)
    CLIENT.get(f"/t/{ig_one['kode']}", headers=browser)
    CLIENT.get(f"/t/{tt['kode']}", headers=browser)

    response = list_links(active, role="owner")
    assert response.status_code == 200
    items = response.json()
    expected_order = sorted([ig_one, ig_two, tt], key=lambda item: (item["kanal"], item["kode"]))
    assert [(i["kanal"], i["kode"]) for i in items] == [(e["kanal"], e["kode"]) for e in expected_order]

    counts = {item["kode"]: item["kunjungan"] for item in items}
    assert counts == {ig_one["kode"]: 2, ig_two["kode"]: 0, tt["kode"]: 1}


def test_open_link_records_visit_and_redirects(active):
    created = create_link(active, {"kanal": "Instagram", "tujuan": "whatsapp"}).json()

    missing_ua = CLIENT.get(f"/t/{created['kode']}")
    assert missing_ua.status_code == 302
    assert missing_ua.headers["location"] == "https://wa.me/6281234567890"
    assert missing_ua.headers["cache-control"] == "no-store"
    assert visit_count(created["id"]) == 1

    instagram_app = CLIENT.get(f"/t/{created['kode']}", headers={"user-agent": "Instagram 300.0 Android"})
    assert instagram_app.status_code == 302
    assert visit_count(created["id"]) == 2

    chrome = CLIENT.get(
        f"/t/{created['kode']}",
        headers={"user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0 Safari/537.36"},
    )
    assert chrome.status_code == 302
    assert visit_count(created["id"]) == 3

    safari = CLIENT.get(
        f"/t/{created['kode']}",
        headers={"user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1"},
    )
    assert safari.status_code == 302
    assert visit_count(created["id"]) == 4


def test_cubot_phone_is_counted(active):
    created = create_link(active).json()
    phone = "Mozilla/5.0 (Linux; Android 13; CUBOT NOTE 21) Chrome/120.0.0.0 Mobile Safari/537.36"
    assert CLIENT.get(f"/t/{created['kode']}", headers={"user-agent": phone}).status_code == 302
    assert visit_count(created["id"]) == 1


@pytest.mark.parametrize(
    "user_agent",
    [
        "Googlebot/2.1",
        "SomeCrawler/1.0",
        "MySpider/1.0",
        "facebookexternalhit/1.1",
        "WhatsApp/2.23.20 A",
        "Yahoo! Slurp",
        "Embedly/1.0",
        "LinkPreview/1.0",
    ],
)
def test_bot_user_agents_redirect_without_counting(active, user_agent):
    created = create_link(active, {"kanal": "Instagram", "tujuan": "halaman"}).json()
    response = CLIENT.get(f"/t/{created['kode']}", headers={"user-agent": user_agent})
    assert response.status_code == 302
    assert response.headers["location"] == "https://contoh.id/promo"
    assert response.headers["cache-control"] == "no-store"
    assert visit_count(created["id"]) == 0


def test_open_link_does_not_redirect_when_insert_fails(active, monkeypatch):
    created = create_link(active, {"kanal": "Instagram", "tujuan": "whatsapp"}).json()
    real_engine = tautan_api.mesin()

    class FailingConn:
        def __init__(self, conn):
            self._conn = conn

        def execute(self, stmt, *args, **kwargs):
            if "insert into kunjungan" in str(stmt):
                raise RuntimeError("gagal menyimpan kunjungan")
            return self._conn.execute(stmt, *args, **kwargs)

    @contextmanager
    def failing_begin():
        with real_engine.begin() as conn:
            yield FailingConn(conn)

    monkeypatch.setattr(tautan_api, "mesin", lambda: SimpleNamespace(begin=failing_begin))

    safe_client = TestClient(app, follow_redirects=False, raise_server_exceptions=False)
    response = safe_client.get(f"/t/{created['kode']}")
    assert response.status_code == 500
    assert "location" not in response.headers
    assert visit_count(created["id"]) == 0


@pytest.mark.parametrize("code", ["tidakada", "abc%00def"])
def test_unknown_or_null_byte_code_returns_404(code):
    response = CLIENT.get(f"/t/{code}")
    assert response.status_code == 404
    assert error_code(response) == "TAUTAN_TIDAK_DITEMUKAN"
    assert response.json()["error"]["pesan"] == "Tautan tidak ditemukan."


def test_missing_token_returns_401(active):
    assert create_link(active, headers={}).status_code == 401
    assert list_links(active, headers={}).status_code == 401
    assert link_count(active.campaign) == 0


@pytest.mark.parametrize("role", ["owner", "kreatif", "sales"])
def test_other_roles_cannot_create_but_can_list(active, role):
    denied = create_link(active, role=role)
    assert denied.status_code == 403
    assert error_code(denied) == "PERAN_TIDAK_BERHAK"
    assert link_count(active.campaign) == 0

    allowed = list_links(active, role=role)
    assert allowed.status_code == 200
    assert allowed.json() == []


def test_company_isolation_for_create_and_list(make_room):
    first = make_room()
    second = make_room()
    update_profile(first)
    approve_brief(first)
    update_profile(second)
    approve_brief(second)

    create_link(first, {"kanal": "Instagram", "tujuan": "whatsapp"})
    assert create_link(second, campaign_id=first.campaign).status_code == 404
    assert list_links(second, campaign_id=first.campaign).status_code == 404
    assert link_count(first.campaign) == 1
    assert link_count(second.campaign) == 0
