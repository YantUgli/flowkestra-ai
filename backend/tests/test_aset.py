"""Tes integrasi endpoint aset: daftar, ubah, setujui, dan tandai dipakai."""
import json
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest
from conftest import sql
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.db.koneksi import mesin
from app.main import app

CLIENT = TestClient(app)

BRIEF = {
    "nama_campaign": "Serum Januari", "tujuan": "Pelanggan lama membeli lagi", "audiens": "Perempuan 20-30 tahun",
    "produk": "Serum Contoh 30 ml", "harga_normal": 129_000, "diskon_persen": 10, "diskon_sales_maks_persen": 15,
    "kode_promo": "GLOW10", "channel": ["Instagram"], "anggaran_rupiah": 5_000_000,
    "tanggal_mulai": "2027-01-18", "tanggal_selesai": "2027-01-25",
    "target_reach": 20_000, "target_klik_wa": 300, "target_order": 60,
}
GOOD = "Diskon 10% khusus minggu ini! Pakai kode GLOW10"
BAD = "Diskon 20% khusus minggu ini! Pakai kode GLOW10"
HELD = [{"aturan": "P-01", "pesan": "contoh"}]


@pytest.fixture
def active(room):
    """Ruang demo dengan brief yang sudah disetujui dan satu pelanggan yang boleh dihubungi."""
    activate(room)
    return room


def activate(room):
    sql("update profil set isi = isi || cast(:i as jsonb) where id = :id",
        i=json.dumps({"kata_terlarang": ["memutihkan"]}), id=room.profile)
    sql("update brief set isi = cast(:i as jsonb), status = 'disetujui', diputuskan_oleh = :u, diputuskan_pada = now()"
        " where id = :id", i=json.dumps(BRIEF), u=room.users["owner"], id=room.brief)
    room.customer = sql(
        "insert into pelanggan (perusahaan_id, nama, no_hp, boleh_dihubungi) values (:c, 'Dewi', '6281234567890', true)"
        " returning id", c=room.company)[0].id


def add_asset(room, kind="caption", content=GOOD, discount=10, status="lolos"):
    return sql(
        "insert into aset (brief_id, jenis, pelanggan_id, isi, diskon_persen, status, pelanggaran, disetujui_oleh,"
        " disetujui_pada) values (:b, :j, :p, :i, :d, :s, cast(:v as jsonb), :u, case when :ok then now() end)"
        " returning id",
        b=room.brief, j=kind, p=room.customer if kind == "pesan" else None, i=content, d=discount, s=status,
        v=json.dumps(HELD if status == "ditahan" else []), ok=status in ("disetujui", "dipakai"),
        u=room.users["marketing" if kind == "caption" else "sales"] if status in ("disetujui", "dipakai") else None,
    )[0].id


def patch(room, asset, body, role="marketing"):
    return CLIENT.patch(f"/api/v1/aset/{asset}", json=body, headers=room.headers[role])


def post(room, asset, action, role="marketing"):
    return CLIENT.post(f"/api/v1/aset/{asset}/{action}", headers=room.headers[role])


def stored(asset):
    return sql("select * from aset where id = :id", id=asset)[0]


def actions(asset):
    return [r.aksi for r in sql("select aksi from log_aksi where objek_id = :id order by id", id=asset)]


def code(response):
    return response.json()["error"]["kode"]


def test_wrong_discount_is_held_then_approved_after_fix(active):
    """Syarat selesai 4.3: caption berdiskon 20% ditahan, lalu lolos setelah diperbaiki."""
    asset = add_asset(active)
    held = patch(active, asset, {"isi": BAD, "diskon_persen": 20})
    assert held.status_code == 200
    assert held.json() == {
        "id": str(asset), "jenis": "caption", "brief_id": str(active.brief), "brief_versi": 1, "pelanggan": None,
        "isi": BAD, "diskon_persen": 20, "status": "ditahan",
        "pelanggaran": [{"aturan": "P-01", "pesan": "Diskon 20% tidak sama dengan diskon campaign 10%"}],
    }
    refused = post(active, asset, "setujui")
    assert refused.status_code == 409
    assert refused.json()["error"]["kode"] == "ASET_DITAHAN"
    assert refused.json()["error"]["rincian"] == ["Diskon 20% tidak sama dengan diskon campaign 10%"]

    fixed = patch(active, asset, {"isi": GOOD, "diskon_persen": 10})
    assert (fixed.json()["status"], fixed.json()["pelanggaran"]) == ("lolos", [])
    assert post(active, asset, "setujui").json()["status"] == "disetujui"
    assert stored(asset).disetujui_oleh == active.users["marketing"]
    assert stored(asset).disetujui_pada is not None
    assert post(active, asset, "tandai-dipakai").json()["status"] == "dipakai"
    assert actions(asset) == ["ubah_aset", "ubah_aset", "setujui_aset", "tandai_aset_dipakai"]


def test_list_shows_only_own_kind_newest_first(active):
    first = add_asset(active)
    second = add_asset(active, status="kedaluwarsa")
    message = add_asset(active, "pesan")
    url = f"/api/v1/campaign/{active.campaign}/aset"
    captions = CLIENT.get(url, headers=active.headers["marketing"]).json()
    assert [a["id"] for a in captions] == [str(second), str(first)]
    messages = CLIENT.get(url, headers=active.headers["sales"]).json()
    assert [a["id"] for a in messages] == [str(message)]
    assert messages[0]["pelanggan"] == {"id": str(active.customer), "nama": "Dewi"}


@pytest.mark.parametrize("role", ["owner", "kreatif"])
def test_other_roles_are_refused(active, role):
    asset = add_asset(active)
    responses = [
        CLIENT.get(f"/api/v1/campaign/{active.campaign}/aset", headers=active.headers[role]),
        patch(active, asset, {"isi": BAD}, role),
        post(active, asset, "setujui", role),
        post(active, asset, "tandai-dipakai", role),
    ]
    assert [(r.status_code, code(r)) for r in responses] == [(403, "PERAN_TIDAK_BERHAK")] * 4
    assert (stored(asset).status, stored(asset).isi) == ("lolos", GOOD)


@pytest.mark.parametrize("kind,role", [("caption", "sales"), ("pesan", "marketing")])
def test_role_cannot_touch_other_kind(active, kind, role):
    asset = add_asset(active, kind)
    responses = [
        patch(active, asset, {"isi": BAD}, role),
        post(active, asset, "setujui", role),
        post(active, asset, "tandai-dipakai", role),
    ]
    assert [(r.status_code, code(r)) for r in responses] == [(403, "PERAN_TIDAK_BERHAK")] * 3
    assert (stored(asset).status, stored(asset).isi) == ("lolos", GOOD)


def test_token_is_required(active):
    asset = add_asset(active)
    assert CLIENT.get(f"/api/v1/campaign/{active.campaign}/aset").status_code == 401
    assert CLIENT.patch(f"/api/v1/aset/{asset}", json={"isi": BAD}).status_code == 401
    assert CLIENT.post(f"/api/v1/aset/{asset}/setujui").status_code == 401
    assert CLIENT.post(f"/api/v1/aset/{asset}/tandai-dipakai").status_code == 401


def test_other_company_looks_like_missing(active, make_room):
    other = make_room()
    activate(other)
    foreign = add_asset(other)
    for asset in (foreign, uuid.uuid4()):
        for response in (
            patch(active, asset, {"isi": BAD}),
            post(active, asset, "setujui"),
            post(active, asset, "tandai-dipakai"),
        ):
            assert (response.status_code, code(response)) == (404, "ASET_TIDAK_DITEMUKAN")
    listed = CLIENT.get(f"/api/v1/campaign/{other.campaign}/aset", headers=active.headers["marketing"])
    assert (listed.status_code, code(listed)) == (404, "CAMPAIGN_TIDAK_DITEMUKAN")
    assert (stored(foreign).status, stored(foreign).isi) == ("lolos", GOOD)


def test_change_cancels_approval(active):
    asset = add_asset(active, status="disetujui")
    assert patch(active, asset, {"isi": "Kulit cerah alami. " + GOOD}).json()["status"] == "lolos"
    assert (stored(asset).disetujui_oleh, stored(asset).disetujui_pada) == (None, None)
    assert post(active, asset, "tandai-dipakai").status_code == 409


@pytest.mark.parametrize("body", [{}, {"isi": None, "diskon_persen": None}, {"isi": f"  {GOOD} ", "diskon_persen": 10}])
def test_same_content_keeps_approval(active, body):
    asset = add_asset(active, status="disetujui")
    assert patch(active, asset, body).json()["status"] == "disetujui"
    assert stored(asset).disetujui_oleh == active.users["marketing"]
    assert actions(asset) == []


def test_only_sent_field_changes(active):
    asset = add_asset(active)
    result = patch(active, asset, {"diskon_persen": 20}).json()
    assert (result["isi"], result["diskon_persen"], result["status"]) == (GOOD, 20, "ditahan")
    assert [v["aturan"] for v in result["pelanggaran"]] == ["P-01", "P-02"]


def test_forbidden_word_comes_from_brief_profile(active):
    asset = add_asset(active)
    result = patch(active, asset, {"isi": "Serum yang memutihkan. " + GOOD}).json()
    assert [v["aturan"] for v in result["pelanggaran"]] == ["P-06"]


def test_message_may_use_sales_limit(active):
    asset = add_asset(active, "pesan")
    content = "Halo Dewi, ada diskon 15% dengan kode GLOW10"
    assert patch(active, asset, {"isi": content, "diskon_persen": 15}, "sales").json()["status"] == "lolos"
    over = patch(active, asset, {"isi": content.replace("15", "16"), "diskon_persen": 16}, "sales").json()
    assert [v["aturan"] for v in over["pelanggaran"]] == ["P-01"]


def test_withdrawn_permission_holds_message_at_approval(active):
    """Izin dicabut setelah pesan lolos: persetujuan ditolak dan status ditahan tetap tersimpan."""
    asset = add_asset(active, "pesan")
    sql("update pelanggan set boleh_dihubungi = false where id = :id", id=active.customer)
    refused = post(active, asset, "setujui", "sales")
    assert (refused.status_code, code(refused)) == (409, "ASET_DITAHAN")
    assert stored(asset).status == "ditahan"
    assert [v["aturan"] for v in stored(asset).pelanggaran] == ["P-07"]
    assert actions(asset) == ["tahan_aset"]

    # Setelah izin diberikan lagi, isi yang sama cukup diperiksa ulang
    sql("update pelanggan set boleh_dihubungi = true where id = :id", id=active.customer)
    assert patch(active, asset, {}, "sales").json()["status"] == "lolos"


@pytest.mark.parametrize("status,action", [
    ("disetujui", "setujui"), ("dipakai", "setujui"), ("kedaluwarsa", "setujui"),
    ("lolos", "tandai-dipakai"), ("ditahan", "tandai-dipakai"), ("dipakai", "tandai-dipakai"),
    ("kedaluwarsa", "tandai-dipakai"),
])
def test_action_refused_in_wrong_status(active, status, action):
    asset = add_asset(active, status=status)
    response = post(active, asset, action)
    assert (response.status_code, code(response)) == (409, "STATUS_TIDAK_SESUAI")
    assert stored(asset).status == status
    assert actions(asset) == []


@pytest.mark.parametrize("status", ["dipakai", "kedaluwarsa"])
def test_finished_asset_cannot_change(active, status):
    asset = add_asset(active, status=status)
    response = patch(active, asset, {"isi": "Halo"})
    assert (response.status_code, code(response)) == (409, "STATUS_TIDAK_SESUAI")
    assert stored(asset).isi == GOOD


@pytest.mark.parametrize("body,field", [
    ({"isi": "   "}, "isi"), ({"isi": "a" * 2201}, "isi"), ({"isi": "a\0b"}, "isi"),
    ({"diskon_persen": -1}, "diskon_persen"), ({"diskon_persen": 101}, "diskon_persen"),
    ({"status": "disetujui"}, "status"),
])
def test_invalid_body_is_refused(active, body, field):
    asset = add_asset(active)
    response = patch(active, asset, body)
    assert (response.status_code, code(response)) == (422, "ISI_TIDAK_SAH")
    assert response.json()["error"]["rincian"] == [field]
    assert stored(asset).isi == GOOD


def test_longest_content_is_checked_quickly(active):
    asset = add_asset(active)
    started = time.monotonic()
    assert patch(active, asset, {"isi": "1" * 2200}).status_code == 200
    assert time.monotonic() - started < 2


def test_concurrent_approval_succeeds_once(active):
    asset = add_asset(active)
    barrier = threading.Barrier(4, timeout=10)

    def approve(_):
        barrier.wait()
        return post(active, asset, "setujui").status_code

    with ThreadPoolExecutor(4) as pool:
        assert sorted(pool.map(approve, range(4))) == [200, 409, 409, 409]
    assert actions(asset) == ["setujui_aset"]


def test_approval_waits_for_brief_replacement(active):
    """Brief diganti saat aset sedang disetujui: persetujuan menunggu, lalu melihat status kedaluwarsa."""
    asset = add_asset(active)
    with ThreadPoolExecutor(1) as pool:
        with mesin().begin() as conn:
            conn.execute(text("select id from campaign where id = :id for update"), {"id": active.campaign})
            pending = pool.submit(post, active, asset, "setujui")
            time.sleep(0.4)
            assert not pending.done()
            conn.execute(text("update brief set status = 'digantikan' where id = :id"), {"id": active.brief})
            conn.execute(text("update aset set status = 'kedaluwarsa' where id = :id"), {"id": asset})
        response = pending.result(timeout=10)
    assert (response.status_code, code(response)) == (409, "STATUS_TIDAK_SESUAI")
    assert stored(asset).status == "kedaluwarsa"
