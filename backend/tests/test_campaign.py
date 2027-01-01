"""Tes membuat campaign, serta membaca chat dan temuan."""
import uuid
from datetime import datetime

import pytest
from conftest import add_profile, sql
from fastapi.testclient import TestClient

from app.main import app

CLIENT = TestClient(app)
URL = "/api/v1/campaign"
BRIEF_FIELDS = [
    "nama_campaign", "tujuan", "audiens", "produk", "harga_normal", "diskon_persen", "diskon_sales_maks_persen",
    "kode_promo", "channel", "anggaran_rupiah", "tanggal_mulai", "tanggal_selesai", "target_reach",
    "target_klik_wa", "target_order",
]


def _error(response) -> tuple[int, str]:
    return response.status_code, response.json()["error"]["kode"]


# ─── POST /campaign ───────────────────────────────────────────────────────────

@pytest.mark.parametrize("body, stored, in_brief", [
    ({}, "Campaign baru", None),
    ({"nama": None}, "Campaign baru", None),
    ({"nama": "   "}, "Campaign baru", None),
    ({"nama": "  Serum Januari "}, "Serum Januari", "Serum Januari"),
    ({"nama": "a" * 100}, "a" * 100, "a" * 100),
])
def test_create_campaign(room, body, stored, in_brief):
    """Campaign dan brief versi 1 terbentuk. Tanpa nama, isian nama di brief tetap kosong."""
    response = CLIENT.post(URL, json=body, headers=room.headers["kreatif"])
    assert response.status_code == 201
    data = response.json()
    brief = data["brief_dikerjakan"]
    campaign_id = data["id"]
    assert datetime.fromisoformat(data.pop("dibuat_pada"))
    assert data == {
        "id": campaign_id, "nama": stored, "brief_aktif": None, "brief_dikerjakan": brief,
        "brief_terakhir": {"id": brief["id"], "versi": 1, "status": "draf"},
    }
    assert brief == {
        "id": brief["id"], "campaign_id": campaign_id, "versi": 1, "status": "draf",
        "isi": {field: None for field in BRIEF_FIELDS} | {"nama_campaign": in_brief},
        "hitungan": {
            "harga_promo": None, "batas_diskon_persen": 25, "bisa_diajukan": False,
            "bagian_kosong": [f for f in BRIEF_FIELDS if f != "nama_campaign" or in_brief is None],
        },
        "catatan": None, "diputuskan_oleh": None, "diputuskan_pada": None,
    }
    assert sql("select dibuat_oleh from campaign where id = :id", id=campaign_id)[0][0] == room.users["kreatif"]
    logs = sql("select aksi, objek, pengguna_id, sebelum, sesudah from log_aksi where objek_id = :id", id=campaign_id)
    assert [tuple(log) for log in logs] == [
        ("buat_campaign", "campaign", room.users["kreatif"], None, {"nama": stored})]


@pytest.mark.parametrize("confirmed_newest, limit", [(True, 15), (False, 25)])
def test_uses_newest_confirmed_profile(room, confirmed_newest, limit):
    """Profil terbaru dipakai hanya kalau sudah dikonfirmasi Owner."""
    add_profile(room, 2, 15, confirmed_newest)
    data = CLIENT.post(URL, json={}, headers=room.headers["kreatif"]).json()
    assert data["brief_dikerjakan"]["hitungan"]["batas_diskon_persen"] == limit


@pytest.mark.parametrize("has_draft", [False, True])
def test_without_confirmed_profile(room, has_draft):
    """Tanpa profil terkonfirmasi, campaign ditolak dan tidak ada yang tersimpan."""
    sql("delete from profil where perusahaan_id = :c", c=room.company)
    if has_draft:
        add_profile(room, 1, 25, confirmed=False)
    before = sql("select count(*) from campaign where perusahaan_id = :c", c=room.company)
    response = CLIENT.post(URL, json={}, headers=room.headers["kreatif"])
    assert _error(response) == (409, "PROFIL_BELUM_DIKONFIRMASI")
    assert sql("select count(*) from campaign where perusahaan_id = :c", c=room.company) == before


def test_create_campaign_refused(room):
    assert _error(CLIENT.post(URL, json={"nama": "a" * 101}, headers=room.headers["kreatif"])) == (422, "ISI_TIDAK_SAH")
    assert _error(CLIENT.post(URL, json={})) == (401, "TOKEN_TIDAK_SAH")
    for role in ("owner", "marketing", "sales"):
        response = CLIENT.post(URL, json={}, headers=room.headers[role])
        assert _error(response) == (403, "PERAN_TIDAK_BERHAK")
        assert response.json()["error"]["pesan"] == "Tindakan ini hanya untuk peran Kreatif."


# ─── chat dan temuan ──────────────────────────────────────────────────────────

def _add_message(room, space, author, content, second):
    sql("insert into pesan (campaign_id, ruang, pengguna_id, isi, dibuat_pada)"
        " values (:c, :r, :u, :i, timestamptz '2026-12-30 10:00:00Z' + make_interval(secs => :s))",
        c=room.campaign, r=space, u=author and room.users[author], i=content, s=second)


def test_messages_per_role(make_room):
    """Setiap peran hanya melihat chat ruangnya. Pada waktu yang sama, pesan pengguna tampil lebih dulu."""
    room, other = make_room(), make_room()
    _add_message(room, "kreatif", "kreatif", "kedua", 5)
    _add_message(room, "kreatif", None, "keempat", 9)
    _add_message(room, "kreatif", "kreatif", "ketiga", 9)
    _add_message(room, "kreatif", None, "pertama", 1)
    _add_message(room, "sales", "sales", "chat sales", 2)
    _add_message(other, "kreatif", "kreatif", "ruang lain", 3)

    def read(role):
        response = CLIENT.get(f"{URL}/{room.campaign}/pesan", headers=room.headers[role])
        assert response.status_code == 200
        return response.json()

    messages = read("kreatif")
    assert [(m["dari"], m["isi"]) for m in messages] == [
        ("ai", "pertama"), ("pengguna", "kedua"), ("pengguna", "ketiga"), ("ai", "keempat")]
    assert set(messages[0]) == {"id", "dari", "isi", "pilihan", "dibuat_pada"}
    assert [m["isi"] for m in read("sales")] == ["chat sales"]
    assert read("marketing") == []


def test_messages_closed_for_owner(room):
    response = CLIENT.get(f"{URL}/{room.campaign}/pesan", headers=room.headers["owner"])
    assert _error(response) == (403, "PERAN_TIDAK_BERHAK")
    assert response.json()["error"]["pesan"] == "Tindakan ini hanya untuk peran Kreatif, Marketing, atau Sales."


def test_findings(room):
    """Temuan tampil sesuai urutan proses, hanya untuk campaign ini, dan bisa dibaca semua peran."""
    other_campaign = sql("insert into campaign (perusahaan_id, nama, dibuat_oleh) values (:c, 'X', :u) returning id",
                         c=room.company, u=room.users["kreatif"])[0].id
    for statement, campaign, minute in [("baru", room.campaign, 2), ("lama", room.campaign, 1), ("x", other_campaign, 0)]:
        process = sql(
            "insert into proses (perusahaan_id, campaign_id, pengguna_id, jenis, status, mulai) values"
            " (:c, :k, :u, 'susun_brief', 'selesai', now() + make_interval(mins => :m)) returning id",
            c=room.company, k=campaign, u=room.users["kreatif"], m=minute)[0].id
        sql("insert into temuan (campaign_id, proses_id, pernyataan, kutipan, url)"
            " values (:c, :p, :s, 'kutipan', 'https://contoh.id')", c=campaign, p=process, s=statement)
    for headers in room.headers.values():
        findings = CLIENT.get(f"{URL}/{room.campaign}/temuan", headers=headers).json()
        assert [f.pop("pernyataan") for f in findings] == ["lama", "baru"]
        assert findings[0] == {"id": findings[0]["id"], "kutipan": "kutipan", "url": "https://contoh.id"}


@pytest.mark.parametrize("path", ["pesan", "temuan"])
def test_reading_refused(make_room, path):
    """Campaign ruang lain dan campaign yang tidak ada mendapat jawaban yang sama."""
    room, other = make_room(), make_room()
    assert _error(CLIENT.get(f"{URL}/{room.campaign}/{path}")) == (401, "TOKEN_TIDAK_SAH")
    for campaign_id in (other.campaign, uuid.uuid4()):
        response = CLIENT.get(f"{URL}/{campaign_id}/{path}", headers=room.headers["kreatif"])
        assert _error(response) == (404, "CAMPAIGN_TIDAK_DITEMUKAN")
