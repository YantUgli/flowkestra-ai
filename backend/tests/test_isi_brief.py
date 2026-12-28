"""Tes membaca dan mengubah isi brief."""
import threading
import time
import uuid

import pytest
from conftest import sql
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.db.koneksi import mesin
from app.main import app

CLIENT = TestClient(app)


def _error(response) -> tuple[int, str]:
    return response.status_code, response.json()["error"]["kode"]


def _patch(room, body, role="kreatif", brief_id=None):
    return CLIENT.patch(f"/api/v1/brief/{brief_id or room.brief}", json=body, headers=room.headers[role])


def _row(room):
    return sql("select * from brief where id = :id", id=room.brief)[0]


def _set_status(room, status):
    decided = status not in ("draf", "menunggu")
    sql("update brief set status = :s, catatan = 'Turunkan target', diputuskan_oleh = :u,"
        " diputuskan_pada = case when :d then now() end where id = :id",
        s=status, u=room.users["owner"] if decided else None, d=decided, id=room.brief)


def test_read_brief(make_room):
    """Semua peran membaca brief yang sama. Brief ruang lain dan yang tidak ada mendapat 404."""
    room, other = make_room(), make_room()
    _patch(room, {"tujuan": "Repeat order"})
    bodies = [CLIENT.get(f"/api/v1/brief/{room.brief}", headers=h).json() for h in room.headers.values()]
    assert bodies[0]["isi"]["tujuan"] == "Repeat order" and all(body == bodies[0] for body in bodies)
    assert _error(CLIENT.get(f"/api/v1/brief/{room.brief}")) == (401, "TOKEN_TIDAK_SAH")
    for brief_id in (other.brief, uuid.uuid4()):
        response = CLIENT.get(f"/api/v1/brief/{brief_id}", headers=room.headers["kreatif"])
        assert _error(response) == (404, "BRIEF_TIDAK_DITEMUKAN")


def test_patch_changes_only_sent_fields(room):
    """Isian lain tetap, null mengosongkan, hitungan ikut berubah, dan log hanya memuat perubahannya."""
    _patch(room, {"harga_normal": 129_000, "diskon_persen": 10, "kode_promo": "GLOW10", "tujuan": "Repeat order"})
    response = _patch(room, {
        "diskon_persen": 20, "kode_promo": None, "tujuan": " Repeat order ", "tanggal_mulai": "2027-01-18",
        "channel": [" WhatsApp ", "TikTok"],
    })
    assert response.status_code == 200
    content = {k: v for k, v in response.json()["isi"].items() if v is not None}
    assert content == {
        "tujuan": "Repeat order", "harga_normal": 129_000, "diskon_persen": 20, "tanggal_mulai": "2027-01-18",
        "channel": ["WhatsApp", "TikTok"],
    }
    assert response.json()["hitungan"]["harga_promo"] == 103_200
    assert _row(room).isi == response.json()["isi"]
    log = sql("select * from log_aksi where objek_id = :id order by id desc limit 1", id=room.brief)[0]
    assert (log.aksi, log.objek, log.pengguna_id) == ("ubah_brief", "brief", room.users["kreatif"])
    assert log.sebelum == {"diskon_persen": 10, "kode_promo": "GLOW10", "tanggal_mulai": None, "channel": None}
    assert log.sesudah == {"diskon_persen": 20, "kode_promo": None, "tanggal_mulai": "2027-01-18",
                           "channel": ["WhatsApp", "TikTok"]}


@pytest.mark.parametrize("body", [{}, {"tujuan": "Repeat order"}])
def test_patch_without_change(room, body):
    """Tanpa perubahan, brief tetap dibalas dan log tidak bertambah."""
    _patch(room, {"tujuan": "Repeat order"})
    response = _patch(room, body)
    assert (response.status_code, response.json()["isi"]["tujuan"]) == (200, "Repeat order")
    assert sql("select count(*) from log_aksi where objek_id = :id", id=room.brief)[0][0] == 1


@pytest.mark.parametrize("body, status", [
    ({"tujuan": "a" * 500}, 200),
    ({"tujuan": "a" * 501}, 422),
    ({"tujuan": ""}, 200),
    ({"channel": ["a" * 50] * 10}, 200),
    ({"channel": ["a"] * 11}, 422),
    ({"channel": ["a" * 51]}, 422),
    ({"channel": ["  "]}, 422),
    ({"diskon_persen": 101}, 422),
    ({"harga_normal": 0}, 422),
    ({"tanggal_mulai": "besok"}, 422),
    ({"harga_promo": 1}, 422),                          # dihitung kode, tidak boleh dikirim
    ({"tujuan": "sah", "diskon_persen": -1}, 422),      # satu isian salah membatalkan semuanya
    ({"tanggal_mulai": "2027-02-01", "tanggal_selesai": "2027-01-01"}, 200),  # aturan antar isian dicek saat diajukan
])
def test_patch_limits(room, body, status):
    before = _row(room).isi
    response = _patch(room, body)
    assert response.status_code == status
    if status == 422:
        assert _error(response) == (422, "ISI_TIDAK_SAH")
        assert _row(room).isi == before


@pytest.mark.parametrize("status, expected", [
    ("draf", 200), ("perlu_revisi", 200), ("menunggu", 409), ("disetujui", 409), ("ditolak", 409), ("digantikan", 409),
])
def test_patch_by_status(room, status, expected):
    """Hanya draf dan perlu_revisi yang bisa diubah. Status dan catatan Owner tidak ikut berubah."""
    _set_status(room, status)
    before = _row(room)
    response = _patch(room, {"tujuan": "Baru"})
    after = _row(room)
    assert response.status_code == expected
    assert {**after._mapping, "isi": None} == {**before._mapping, "isi": None}
    if expected == 409:
        assert _error(response) == (409, "STATUS_TIDAK_SESUAI")
        assert after.isi == before.isi


def test_patch_refused(make_room):
    room, other = make_room(), make_room()
    body = {"tujuan": "Baru"}
    assert _error(CLIENT.patch(f"/api/v1/brief/{room.brief}", json=body)) == (401, "TOKEN_TIDAK_SAH")
    for role in ("owner", "marketing", "sales"):
        assert _error(_patch(room, body, role)) == (403, "PERAN_TIDAK_BERHAK")
    for brief_id in (other.brief, uuid.uuid4()):
        assert _error(_patch(room, body, brief_id=brief_id)) == (404, "BRIEF_TIDAK_DITEMUKAN")
    assert _row(room).isi == {} and _row(other).isi == {}


def test_patch_waits_for_submit(room):
    """Isi tidak bisa berubah setelah brief diajukan, walaupun permintaannya datang bersamaan."""
    locked = threading.Event()

    def submit():
        with mesin().begin() as conn:
            conn.execute(text("select id from campaign where id = :id for update"), {"id": room.campaign})
            locked.set()
            time.sleep(0.4)
            conn.execute(text("update brief set status = 'menunggu' where id = :id"), {"id": room.brief})

    thread = threading.Thread(target=submit)
    thread.start()
    assert locked.wait(5)
    response = _patch(room, {"tujuan": "Terlambat"})
    thread.join()
    assert _error(response) == (409, "STATUS_TIDAK_SESUAI")
