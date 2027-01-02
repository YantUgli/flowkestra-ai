"""Isi awal ruang demo: yang dilihat pengunjung begitu masuk, dibaca lewat API yang sama dengan layarnya."""
from datetime import date, timedelta
from types import SimpleNamespace

import pytest
from conftest import sql
from fastapi.testclient import TestClient

from app.api import demo
from app.aturan.aset import check_asset
from app.aturan.brief import find_problem
from app.aturan.waktu import today_wib
from app.config import pengaturan
from app.db import demo_data
from app.main import app

CLIENT = TestClient(app)
ROLES = ["owner", "kreatif", "marketing", "sales"]


def _get(room, role: str, path: str):
    response = CLIENT.get(f"/api/v1{path}", headers=room.headers[role])
    assert response.status_code == 200, response.text
    return response.json()


@pytest.fixture
def make_filled():
    rooms = []

    def make():
        response = CLIENT.post("/api/v1/demo")
        assert response.status_code == 201
        data = response.json()
        rooms.append(data["perusahaan"]["id"])
        room = SimpleNamespace(
            company=data["perusahaan"]["id"], data=data,
            headers={a["peran"]: {"Authorization": f"Bearer {a['token']}"} for a in data["akun"]})
        campaigns = _get(room, "owner", "/campaign")
        assert len(campaigns) == 1
        room.campaign = campaigns[0]
        return room

    yield make
    for company in rooms:
        sql("delete from perusahaan where id = :id", id=company)


@pytest.fixture
def filled(make_filled):
    return make_filled()


def test_profile_is_confirmed(filled):
    profile = _get(filled, "owner", "/profil")
    assert profile["status"] == "dikonfirmasi"
    assert profile["isi"]["nama"] == filled.data["perusahaan"]["nama"]
    assert set(profile["sumber"]) == {field for field, value in profile["isi"].items() if value is not None}


def test_december_results(filled):
    """Angka evaluasi dihitung dari order, klik, dan reach yang tersimpan, bukan ditulis langsung."""
    assert filled.campaign["nama"] == "Serum Desember"
    assert filled.campaign["brief_terakhir"]["status"] == "disetujui"

    evaluation = _get(filled, "owner", f"/campaign/{filled.campaign['id']}/evaluasi")
    assert evaluation["selesai"] is True
    assert {s["ukuran"]: (s["hasil"], s["target"], s["status"]) for s in evaluation["tahap"]} == {
        "reach": (14_200, 20_000, "tidak_tercapai"),
        "klik_wa": (318, 300, "tercapai"),
        "order": (64, 60, "tercapai"),
    }
    assert evaluation["omzet"] == 64 * 116_100
    assert evaluation["penjelasan"] is None


@pytest.mark.parametrize("role", ROLES)
def test_nothing_waits_for_a_decision(filled, role):
    assert _get(filled, role, "/antrean") == []


def test_campaign_map_is_complete(filled):
    stages = _get(filled, "owner", f"/campaign/{filled.campaign['id']}/peta")
    assert [(s["tahap"], s["status"]) for s in stages] == [("TOFU", "dipakai"), ("MOFU", "dipakai"), ("BOFU", "dipakai")]
    assert all(s["tugas"] and all(t["status"] == "selesai" for t in s["tugas"]) for s in stages)
    assert sum(link["kunjungan"] for link in stages[1]["tautan"]) == 318


def test_sample_content_follows_the_rules():
    """Brief, caption, dan pesan contoh lolos pemeriksaan yang sama dengan buatan pengguna."""
    brief, profile = demo_data.BRIEF, demo_data.PROFILE
    assert find_problem(brief, profile.batas_diskon_persen) is None
    texts = [("caption", brief.diskon_persen, demo_data.CAPTION),
             *(("pesan", discount, content) for discount, content in demo_data.MESSAGES.values())]
    for kind, discount, content in texts:
        assert check_asset(kind, content, discount, brief, profile.kata_terlarang,
                           brief_is_active=True, recipient_allows_contact=True) == []


SEGMENTS = {
    "Dewi": "waktunya_beli", "Lia": "waktunya_beli", "Yudi": "waktunya_beli", "Bagas": "lama_hilang",
    "Sinta": "belum_waktunya", "Tono": "perlu_manusia", "Maya": "data_kurang",
}


# Hari ruang dibuat, lalu berapa hari kemudian ruang yang sama dibuka lagi
@pytest.mark.parametrize("created", [date(2027, 1, 2), date(2027, 1, 19), date(2027, 3, 1)])
@pytest.mark.parametrize("days_later", [0, 7, 14])
def test_customer_segments(monkeypatch, make_filled, created, days_later):
    monkeypatch.setattr(demo, "today_wib", lambda: created)
    room = make_filled()
    monkeypatch.setattr("app.api.pelanggan.today_wib", lambda: created + timedelta(days=days_later))
    customers = _get(room, "sales", "/pelanggan")
    assert {c["nama"]: c["segmen"] for c in customers} == SEGMENTS


def test_no_order_in_the_future(filled):
    assert sql("select max(tanggal) as last from pesanan where perusahaan_id = :c", c=filled.company)[0].last < today_wib()


def test_history_keeps_the_order_of_events(filled):
    log = _get(filled, "owner", f"/campaign/{filled.campaign['id']}/log")
    actions = [entry["aksi"] for entry in reversed(log)]
    assert actions[:4] == ["buat_campaign", "ajukan_brief", "setujui_brief", "susun_tugas"]
    assert actions.count("setujui_aset") == actions.count("tandai_aset_dipakai") == 3
    assert next(e for e in log if e["aksi"] == "setujui_brief")["pelaku"]["peran"] == "owner"


def test_sample_data_uses_no_ai_quota(filled):
    assert filled.data["sisa_proses_ai"] == pengaturan().room_process_limit
    assert sql("select count(*) as n from proses where perusahaan_id = :c", c=filled.company)[0].n == 0


def test_rooms_do_not_share_sample_data(make_filled):
    first, second = make_filled(), make_filled()
    assert first.campaign["id"] != second.campaign["id"]
    response = CLIENT.get(f"/api/v1/campaign/{first.campaign['id']}", headers=second.headers["owner"])
    assert response.status_code == 404


def test_new_campaign_starts_from_the_sample_profile(filled):
    response = CLIENT.post("/api/v1/campaign", json={"nama": "Serum Januari"}, headers=filled.headers["kreatif"])
    assert response.status_code == 201
    assert [c["nama"] for c in _get(filled, "owner", "/campaign")] == ["Serum Januari", "Serum Desember"]


def test_room_is_empty_when_sample_data_is_off(empty_demo):
    data = CLIENT.post("/api/v1/demo").json()
    headers = {"Authorization": f"Bearer {data['akun'][0]['token']}"}
    try:
        assert CLIENT.get("/api/v1/campaign", headers=headers).json() == []
        assert CLIENT.get("/api/v1/profil", headers=headers).status_code == 404
    finally:
        sql("delete from perusahaan where id = :id", id=data["perusahaan"]["id"])
