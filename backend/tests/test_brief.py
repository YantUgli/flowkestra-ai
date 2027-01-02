"""Tes integrasi endpoint ajukan, keputusan, dan buat versi brief."""
import json
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.db.koneksi import mesin
from app.main import app

CLIENT = TestClient(app)

_FULL_ISI = {
    "nama_campaign": "Diskon Lebaran", "tujuan": "Meningkatkan penjualan",
    "audiens": "Ibu rumah tangga", "produk": "Kain batik premium",
    "harga_normal": 150_000, "diskon_persen": 10, "diskon_sales_maks_persen": 20,
    "kode_promo": "LEBARAN10", "channel": ["whatsapp"], "anggaran_rupiah": 5_000_000,
    "tanggal_mulai": "2025-04-01", "tanggal_selesai": "2025-04-30",
    "target_reach": 1_000, "target_klik_wa": 500, "target_order": 100,
}
_PROFIL_ISI = {"batas_diskon_persen": 25}

E401 = {"error": {"kode": "TOKEN_TIDAK_SAH", "pesan": "Sesi tidak berlaku. Buat ruang demo baru.", "rincian": []}}
E404B = {"error": {"kode": "BRIEF_TIDAK_DITEMUKAN", "pesan": "Brief tidak ditemukan.", "rincian": []}}
E404C = {"error": {"kode": "CAMPAIGN_TIDAK_DITEMUKAN", "pesan": "Campaign tidak ditemukan.", "rincian": []}}


def _uid(token: str) -> str:
    """Ekstrak UUID pengguna dari token."""
    return str(uuid.UUID(token.split(".")[0]))


def _set_status(bid, status, uid=None, catatan=None):
    """Ubah status brief langsung di database."""
    with mesin().begin() as conn:
        if status in ("draf", "menunggu"):
            conn.execute(text("update brief set status=:s,catatan=null,diputuskan_oleh=null,diputuskan_pada=null where id=:id"), {"s": status, "id": bid})
        else:
            conn.execute(text("update brief set status=:s,catatan=:c,diputuskan_oleh=:u,diputuskan_pada=now() where id=:id"), {"s": status, "c": catatan, "u": uid, "id": bid})


def _set_isi(bid, isi):
    """Ganti isi brief di database."""
    with mesin().begin() as conn:
        conn.execute(text("update brief set isi=cast(:i as jsonb) where id=:id"), {"i": json.dumps(isi), "id": bid})


def _hdr(token):
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def ruang(empty_demo):
    """Ruang demo lengkap dengan profil dikonfirmasi, campaign, dan brief draf penuh."""
    r = CLIENT.post("/api/v1/demo")
    assert r.status_code == 201
    d = r.json()
    cid = d["perusahaan"]["id"]
    tokens = {a["peran"]: a["token"] for a in d["akun"]}
    uids = {p: _uid(t) for p, t in tokens.items()}
    try:
        with mesin().begin() as conn:
            pid = conn.scalar(text("insert into profil (perusahaan_id,versi,status,isi,dikonfirmasi_oleh,dikonfirmasi_pada) values (:c,1,'dikonfirmasi',cast(:i as jsonb),:u,now()) returning id"), {"c": cid, "i": json.dumps(_PROFIL_ISI), "u": uids["owner"]})
            camp = conn.scalar(text("insert into campaign (perusahaan_id,nama,dibuat_oleh) values (:c,'Kampanye Tes',:u) returning id"), {"c": cid, "u": uids["kreatif"]})
            bid = conn.scalar(text("insert into brief (campaign_id,versi,profil_id,status,isi) values (:c,1,:p,'draf',cast(:i as jsonb)) returning id"), {"c": str(camp), "p": str(pid), "i": json.dumps(_FULL_ISI)})
        yield {"cid": cid, "tokens": tokens, "uids": uids, "camp": str(camp), "bid": str(bid), "pid": str(pid)}
    finally:
        with mesin().connect() as conn:
            conn.execute(text("delete from perusahaan where id=:id"), {"id": cid})
            conn.commit()


# ─── 401 & 403 ────────────────────────────────────────────────────────────────

def test_401_all_endpoints(ruang):
    """Ketiga endpoint mengembalikan 401 tanpa token."""
    for url in [f"/api/v1/brief/{ruang['bid']}/ajukan", f"/api/v1/brief/{ruang['bid']}/keputusan", f"/api/v1/campaign/{ruang['camp']}/brief"]:
        assert CLIENT.post(url, json={}).status_code == 401
        assert CLIENT.post(url, json={}).json() == E401


@pytest.mark.parametrize("url_tpl,body,roles_salah", [
    ("/brief/{bid}/ajukan",    {},                        ["owner", "marketing", "sales"]),
    ("/brief/{bid}/keputusan", {"keputusan": "setujui"},  ["kreatif", "marketing", "sales"]),
    ("/campaign/{camp}/brief", {},                        ["owner", "marketing", "sales"]),
])
def test_403_wrong_role(ruang, url_tpl, body, roles_salah):
    """Peran yang salah → 403 dan kode PERAN_TIDAK_BERHAK; status brief tidak berubah."""
    url = "/api/v1" + url_tpl.format(**ruang)
    for role in roles_salah:
        r = CLIENT.post(url, json=body, headers=_hdr(ruang["tokens"][role]))
        assert r.status_code == 403
        assert r.json()["error"]["kode"] == "PERAN_TIDAK_BERHAK"
    with mesin().connect() as conn:
        assert conn.scalar(text("select status from brief where id=:id"), {"id": ruang["bid"]}) == "draf"


# ─── 404 ──────────────────────────────────────────────────────────────────────

def test_404_random_ids(ruang):
    """ID UUID acak → 404 dengan isi balasan sesuai kontrak."""
    rid = str(uuid.uuid4())
    hk = _hdr(ruang["tokens"]["kreatif"])
    ho = _hdr(ruang["tokens"]["owner"])
    r = CLIENT.post(f"/api/v1/brief/{rid}/ajukan", headers=hk)
    assert r.status_code == 404 and r.json() == E404B
    r = CLIENT.post(f"/api/v1/brief/{rid}/keputusan", json={"keputusan": "setujui"}, headers=ho)
    assert r.status_code == 404 and r.json() == E404B
    r = CLIENT.post(f"/api/v1/campaign/{rid}/brief", headers=hk)
    assert r.status_code == 404 and r.json() == E404C


def test_404_cross_room(ruang):
    """Brief/campaign ruang lain → 404 identik dengan ID tidak ada; data ruang lain tidak berubah."""
    r2 = CLIENT.post("/api/v1/demo"); assert r2.status_code == 201
    d2 = r2.json(); c2 = d2["perusahaan"]["id"]
    u2 = {a["peran"]: _uid(a["token"]) for a in d2["akun"]}
    try:
        with mesin().begin() as conn:
            p2 = conn.scalar(text("insert into profil (perusahaan_id,versi,status,isi,dikonfirmasi_oleh,dikonfirmasi_pada) values (:c,1,'dikonfirmasi',cast(:i as jsonb),:u,now()) returning id"), {"c": c2, "i": json.dumps(_PROFIL_ISI), "u": u2["owner"]})
            cam2 = conn.scalar(text("insert into campaign (perusahaan_id,nama,dibuat_oleh) values (:c,'R2',:u) returning id"), {"c": c2, "u": u2["kreatif"]})
            bid2 = conn.scalar(text("insert into brief (campaign_id,versi,profil_id,status,isi) values (:c,1,:p,'draf',cast(:i as jsonb)) returning id"), {"c": str(cam2), "p": str(p2), "i": json.dumps(_FULL_ISI)})
        hk = _hdr(ruang["tokens"]["kreatif"]); ho = _hdr(ruang["tokens"]["owner"])
        assert CLIENT.post(f"/api/v1/brief/{bid2}/ajukan", headers=hk).json() == E404B
        assert CLIENT.post(f"/api/v1/brief/{bid2}/keputusan", json={"keputusan":"setujui"}, headers=ho).json() == E404B
        assert CLIENT.post(f"/api/v1/campaign/{cam2}/brief", headers=hk).json() == E404C
        with mesin().connect() as conn:
            assert conn.scalar(text("select status from brief where id=:id"), {"id": str(bid2)}) == "draf"
    finally:
        with mesin().connect() as conn:
            conn.execute(text("delete from perusahaan where id=:id"), {"id": c2}); conn.commit()


# ─── 422 format bersama ───────────────────────────────────────────────────────

@pytest.mark.parametrize("url_tpl,body,role", [
    ("/brief/bukan-uuid/ajukan",    {},                       "kreatif"),
    ("/brief/bukan-uuid/keputusan", {"keputusan": "setujui"}, "owner"),
    ("/campaign/bukan-uuid/brief",  {},                       "kreatif"),
    ("/brief/{bid}/keputusan",      {"keputusan": "batalkan"},"owner"),
])
def test_422_format_bersama(ruang, url_tpl, body, role):
    """UUID rusak dan keputusan tidak dikenal → 422 ISI_TIDAK_SAH; nilai masukan tidak dipantulkan."""
    url = "/api/v1" + url_tpl.format(**ruang)
    r = CLIENT.post(url, json=body, headers=_hdr(ruang["tokens"][role]))
    assert r.status_code == 422
    assert r.json()["error"]["kode"] == "ISI_TIDAK_SAH"
    assert "bukan-uuid" not in r.text and "batalkan" not in r.text


# ─── ajukan ───────────────────────────────────────────────────────────────────

@pytest.mark.parametrize("dari_status,old_catatan", [
    ("draf", None),
    ("perlu_revisi", "Perlu perbaikan"),
])
def test_ajukan_ok(ruang, dari_status, old_catatan):
    """Ajukan berhasil dari draf/perlu_revisi; keputusan lama dikosongkan."""
    bid = ruang["bid"]
    if dari_status == "perlu_revisi":
        _set_status(bid, "perlu_revisi", uid=ruang["uids"]["owner"], catatan=old_catatan)
    r = CLIENT.post(f"/api/v1/brief/{bid}/ajukan", headers=_hdr(ruang["tokens"]["kreatif"]))
    assert r.status_code == 200
    data = r.json()
    assert data["status"] == "menunggu"
    assert data["catatan"] is None and data["diputuskan_oleh"] is None and data["diputuskan_pada"] is None
    with mesin().connect() as conn:
        row = conn.execute(text("select status,catatan,diputuskan_oleh,diputuskan_pada from brief where id=:id"), {"id": bid}).fetchone()
        assert row.status == "menunggu" and row.catatan is None and row.diputuskan_oleh is None


def test_ajukan_422_belum_lengkap(ruang):
    """Isi tidak lengkap → 422 BRIEF_BELUM_LENGKAP dengan isi persis."""
    _set_isi(ruang["bid"], {**_FULL_ISI, "nama_campaign": None})
    r = CLIENT.post(f"/api/v1/brief/{ruang['bid']}/ajukan", headers=_hdr(ruang["tokens"]["kreatif"]))
    assert r.status_code == 422
    assert r.json() == {"error": {
        "kode": "BRIEF_BELUM_LENGKAP",
        "pesan": "Lengkapi nama campaign sebelum meminta persetujuan",
        "rincian": ["nama_campaign"],
    }}


@pytest.mark.parametrize("diskon,diskon_sales", [
    pytest.param(25, 20, id="di-atas-diskon-sales"),
    pytest.param(10, 26, id="di-atas-batas-perusahaan"),
])
def test_ajukan_422_diskon_melebihi(ruang, diskon, diskon_sales):
    """Diskon melebihi batas → 422 BRIEF_TIDAK_SAH."""
    _set_isi(ruang["bid"], {**_FULL_ISI, "diskon_persen": diskon, "diskon_sales_maks_persen": diskon_sales})
    r = CLIENT.post(f"/api/v1/brief/{ruang['bid']}/ajukan", headers=_hdr(ruang["tokens"]["kreatif"]))
    assert r.status_code == 422
    assert r.json()["error"]["kode"] == "BRIEF_TIDAK_SAH"


@pytest.mark.parametrize("status_awal", ["menunggu", "disetujui"])
def test_ajukan_409(ruang, status_awal):
    """409 jika status bukan draf/perlu_revisi."""
    _set_status(ruang["bid"], status_awal, uid=ruang["uids"]["owner"])
    r = CLIENT.post(f"/api/v1/brief/{ruang['bid']}/ajukan", headers=_hdr(ruang["tokens"]["kreatif"]))
    assert r.status_code == 409
    assert r.json()["error"]["kode"] == "STATUS_TIDAK_SESUAI"


# ─── keputusan ────────────────────────────────────────────────────────────────

@pytest.mark.parametrize("keputusan,exp_status,catatan", [
    ("setujui", "disetujui",   None),
    ("revisi",  "perlu_revisi","Perlu perbaikan desain"),
    ("tolak",   "ditolak",     "Produk tidak sesuai musim"),
])
def test_keputusan_ok(ruang, keputusan, exp_status, catatan):
    """Setujui/revisi/tolak mengubah status brief dan mencatat keputusan."""
    _set_status(ruang["bid"], "menunggu")
    body = {"keputusan": keputusan, **({"catatan": catatan} if catatan else {})}
    r = CLIENT.post(f"/api/v1/brief/{ruang['bid']}/keputusan", json=body, headers=_hdr(ruang["tokens"]["owner"]))
    assert r.status_code == 200
    data = r.json()
    assert data["status"] == exp_status
    assert data["diputuskan_oleh"] == ruang["uids"]["owner"]
    assert data["diputuskan_pada"] is not None
    with mesin().connect() as conn:
        row = conn.execute(text("select status,catatan,diputuskan_oleh from brief where id=:id"), {"id": ruang["bid"]}).fetchone()
        assert row.status == exp_status and str(row.diputuskan_oleh) == ruang["uids"]["owner"]
        assert data["catatan"] == row.catatan == catatan


@pytest.mark.parametrize("catatan", [None, "   "])
def test_keputusan_catatan_wajib(ruang, catatan):
    """Revisi/tolak tanpa catatan → 422 CATATAN_WAJIB."""
    for kep in ("revisi", "tolak"):
        _set_status(ruang["bid"], "menunggu")
        body = {"keputusan": kep, "catatan": catatan}
        r = CLIENT.post(f"/api/v1/brief/{ruang['bid']}/keputusan", json=body, headers=_hdr(ruang["tokens"]["owner"]))
        assert r.status_code == 422
        assert r.json()["error"]["kode"] == "CATATAN_WAJIB"


@pytest.mark.parametrize("panjang,exp_code", [(1000, 200), (1001, 422)])
def test_keputusan_batas_catatan(ruang, panjang, exp_code):
    """Catatan maksimal 1000 karakter, dan yang lebih panjang ditolak, bukan dipotong."""
    _set_status(ruang["bid"], "menunggu")
    body = {"keputusan": "revisi", "catatan": "a" * panjang}
    r = CLIENT.post(f"/api/v1/brief/{ruang['bid']}/keputusan", json=body, headers=_hdr(ruang["tokens"]["owner"]))
    assert r.status_code == exp_code


@pytest.mark.parametrize("keputusan", ["setujui", "revisi"])
def test_keputusan_409_bukan_menunggu(ruang, keputusan):
    """409 jika brief tidak menunggu, dan status diperiksa sebelum catatan."""
    r = CLIENT.post(f"/api/v1/brief/{ruang['bid']}/keputusan", json={"keputusan": keputusan}, headers=_hdr(ruang["tokens"]["owner"]))
    assert r.status_code == 409
    assert r.json()["error"]["kode"] == "STATUS_TIDAK_SESUAI"


# ─── setujui versi 2 → gantikan v1 & aset ────────────────────────────────────

def test_setujui_replaces_v1_and_assets(ruang):
    """Menyetujui v2 mengubah v1 jadi digantikan; aset lolos/ditahan/disetujui jadi kedaluwarsa, dipakai tetap."""
    bid1 = ruang["bid"]
    _set_status(bid1, "disetujui", uid=ruang["uids"]["owner"])
    with mesin().begin() as conn:
        for s, p in [("lolos", "[]"), ("ditahan", '["p"]')]:
            conn.execute(text("insert into aset (brief_id,jenis,isi,diskon_persen,status,pelanggaran) values (:b,'caption','t',5,:s,cast(:p as jsonb))"), {"b": bid1, "s": s, "p": p})
        for s in ("disetujui", "dipakai"):
            conn.execute(text("insert into aset (brief_id,jenis,isi,diskon_persen,status,pelanggaran,disetujui_oleh,disetujui_pada) values (:b,'caption','t',5,:s,cast('[]' as jsonb),:u,now())"), {"b": bid1, "s": s, "u": ruang["uids"]["owner"]})
        bid2 = conn.scalar(text("insert into brief (campaign_id,versi,profil_id,status,isi) values (:c,2,:p,'menunggu',cast(:i as jsonb)) returning id"), {"c": ruang["camp"], "p": ruang["pid"], "i": json.dumps(_FULL_ISI)})
    r = CLIENT.post(f"/api/v1/brief/{bid2}/keputusan", json={"keputusan": "setujui"}, headers=_hdr(ruang["tokens"]["owner"]))
    assert r.status_code == 200
    with mesin().connect() as conn:
        assert conn.scalar(text("select status from brief where id=:id"), {"id": bid1}) == "digantikan"
        counts = dict(conn.execute(text("select status,count(*) from aset where brief_id=:id group by status"), {"id": bid1}).fetchall())
        assert counts.get("kedaluwarsa") == 3 and counts.get("dipakai") == 1


def test_setujui_leaves_other_campaigns(ruang):
    """Menyetujui brief tidak menggantikan brief aktif milik campaign lain di perusahaan yang sama."""
    _set_status(ruang["bid"], "menunggu")
    with mesin().begin() as conn:
        camp2 = conn.scalar(text("insert into campaign (perusahaan_id,nama,dibuat_oleh) values (:c,'Lain',:u) returning id"), {"c": ruang["cid"], "u": ruang["uids"]["kreatif"]})
        bid2 = conn.scalar(text("insert into brief (campaign_id,versi,profil_id,status,diputuskan_oleh,diputuskan_pada) values (:c,1,:p,'disetujui',:u,now()) returning id"), {"c": camp2, "p": ruang["pid"], "u": ruang["uids"]["owner"]})
    r = CLIENT.post(f"/api/v1/brief/{ruang['bid']}/keputusan", json={"keputusan": "setujui"}, headers=_hdr(ruang["tokens"]["owner"]))
    assert r.status_code == 200
    with mesin().connect() as conn:
        assert conn.scalar(text("select status from brief where id=:id"), {"id": bid2}) == "disetujui"


# ─── buat versi baru ──────────────────────────────────────────────────────────

@pytest.mark.parametrize("dari_status", ["disetujui", "ditolak"])
def test_new_version_ok(ruang, dari_status):
    """Versi baru dari disetujui/ditolak: isi sama, versi naik, versi lama tidak berubah."""
    _set_status(ruang["bid"], dari_status, uid=ruang["uids"]["owner"], catatan="OK")
    r = CLIENT.post(f"/api/v1/campaign/{ruang['camp']}/brief", headers=_hdr(ruang["tokens"]["kreatif"]))
    assert r.status_code == 201
    data = r.json()
    assert data["versi"] == 2 and data["status"] == "draf" and data["isi"] == _FULL_ISI
    assert data["catatan"] is None and data["hitungan"]["bisa_diajukan"] is True
    with mesin().connect() as conn:
        assert conn.scalar(text("select status from brief where id=:id"), {"id": ruang["bid"]}) == dari_status


def test_new_version_409_ongoing(ruang):
    """409 jika masih ada brief dalam pengerjaan (draf/menunggu/perlu_revisi)."""
    for s in ("draf", "menunggu", "perlu_revisi"):
        _set_status(ruang["bid"], s, uid=ruang["uids"]["owner"])
        r = CLIENT.post(f"/api/v1/campaign/{ruang['camp']}/brief", headers=_hdr(ruang["tokens"]["kreatif"]))
        assert r.status_code == 409 and r.json()["error"]["kode"] == "BRIEF_MASIH_DIKERJAKAN"


def test_new_version_uses_confirmed_profile(ruang):
    """Versi baru memakai profil dikonfirmasi terbaru, mengabaikan profil draf."""
    _set_status(ruang["bid"], "disetujui", uid=ruang["uids"]["owner"])
    with mesin().begin() as conn:
        pid2 = conn.scalar(text("insert into profil (perusahaan_id,versi,status,isi,dikonfirmasi_oleh,dikonfirmasi_pada) values (:c,2,'dikonfirmasi',cast(:i as jsonb),:u,now()) returning id"), {"c": ruang["cid"], "i": json.dumps({"batas_diskon_persen": 15}), "u": ruang["uids"]["owner"]})
        conn.execute(text("insert into profil (perusahaan_id,versi,status,isi) values (:c,3,'draf',cast(:i as jsonb))"), {"c": ruang["cid"], "i": json.dumps({"batas_diskon_persen": 50})})
    r = CLIENT.post(f"/api/v1/campaign/{ruang['camp']}/brief", headers=_hdr(ruang["tokens"]["kreatif"]))
    assert r.status_code == 201
    # Batas baru 15% lebih rendah dari total diskon Sales 20%, jadi versi baru belum bisa diajukan.
    assert r.json()["hitungan"]["batas_diskon_persen"] == 15
    assert r.json()["hitungan"]["bisa_diajukan"] is False
    with mesin().connect() as conn:
        assert conn.scalar(text("select profil_id from brief where id=:id"), {"id": r.json()["id"]}) == pid2


# ─── log_aksi ─────────────────────────────────────────────────────────────────

def test_log_aksi(ruang):
    """Alur ajukan, setujui, versi baru, lalu setujui lagi tercatat berurutan beserta pelakunya."""
    owner, kreatif = ruang["uids"]["owner"], ruang["uids"]["kreatif"]
    hk, ho = _hdr(ruang["tokens"]["kreatif"]), _hdr(ruang["tokens"]["owner"])
    bid1 = ruang["bid"]
    setujui = {"keputusan": "setujui"}
    assert CLIENT.post(f"/api/v1/brief/{bid1}/ajukan", headers=hk).status_code == 200
    assert CLIENT.post(f"/api/v1/brief/{bid1}/keputusan", json=setujui, headers=ho).status_code == 200
    bid2 = CLIENT.post(f"/api/v1/campaign/{ruang['camp']}/brief", headers=hk).json()["id"]
    assert CLIENT.post(f"/api/v1/brief/{bid2}/ajukan", headers=hk).status_code == 200
    assert CLIENT.post(f"/api/v1/brief/{bid2}/keputusan", json=setujui, headers=ho).status_code == 200

    with mesin().connect() as conn:
        rows = conn.execute(text("select * from log_aksi where perusahaan_id=:c order by id"), {"c": ruang["cid"]}).fetchall()
    draf, menunggu = {"status": "draf"}, {"status": "menunggu"}
    disetujui = {"status": "disetujui", "catatan": None}
    assert [(r.aksi, str(r.pengguna_id), str(r.objek_id), r.sebelum, r.sesudah) for r in rows] == [
        ("ajukan_brief", kreatif, bid1, draf, menunggu),
        ("setujui_brief", owner, bid1, menunggu, disetujui),
        ("buat_versi_brief", kreatif, bid2, {"versi": 1}, {"versi": 2, "status": "draf"}),
        ("ajukan_brief", kreatif, bid2, draf, menunggu),
        ("gantikan_brief", owner, bid1, {"status": "disetujui"}, {"status": "digantikan"}),
        ("setujui_brief", owner, bid2, menunggu, disetujui),
    ]


# ─── hitungan ─────────────────────────────────────────────────────────────────

def test_hitungan(ruang):
    """Balasan ajukan menyertakan hitungan harga_promo, batas_diskon_persen, bagian_kosong, bisa_diajukan."""
    r = CLIENT.post(f"/api/v1/brief/{ruang['bid']}/ajukan", headers=_hdr(ruang["tokens"]["kreatif"]))
    assert r.status_code == 200
    h = r.json()["hitungan"]
    assert h["harga_promo"] == 135_000      # promo_price(150_000, 10)
    assert h["batas_diskon_persen"] == 25
    assert h["bagian_kosong"] == []
    assert h["bisa_diajukan"] is False      # sudah menunggu keputusan


# ─── serentak ─────────────────────────────────────────────────────────────────

def test_concurrent_approve_exactly_one_wins(ruang):
    """Beberapa setujui bersamaan → tepat satu 200, sisanya 409."""
    _set_status(ruang["bid"], "menunggu")
    n = 4
    barrier = threading.Barrier(n, timeout=10)
    def setujui():
        barrier.wait()
        return TestClient(app).post(f"/api/v1/brief/{ruang['bid']}/keputusan", json={"keputusan": "setujui"}, headers=_hdr(ruang["tokens"]["owner"]))
    with ThreadPoolExecutor(max_workers=n) as ex:
        codes = [f.result(timeout=15).status_code for f in [ex.submit(setujui) for _ in range(n)]]
    assert codes.count(200) == 1 and codes.count(409) == n - 1


def test_concurrent_new_version_exactly_one_wins(ruang):
    """Beberapa buat versi bersamaan → tepat satu 201, sisanya 409."""
    _set_status(ruang["bid"], "disetujui", uid=ruang["uids"]["owner"])
    n = 4
    barrier = threading.Barrier(n, timeout=10)
    def buat():
        barrier.wait()
        return TestClient(app).post(f"/api/v1/campaign/{ruang['camp']}/brief", headers=_hdr(ruang["tokens"]["kreatif"]))
    with ThreadPoolExecutor(max_workers=n) as ex:
        codes = [f.result(timeout=15).status_code for f in [ex.submit(buat) for _ in range(n)]]
    assert codes.count(201) == 1 and codes.count(409) == n - 1


def test_decision_blocked_by_row_lock(ruang):
    """Kunci baris campaign dari koneksi terpisah membuat endpoint membaca status terbaru setelah kunci dilepas."""
    _set_status(ruang["bid"], "menunggu")
    locked = threading.Event()

    def hold_and_decide():
        """Koneksi kedua mengunci campaign, mengubah brief ke ditolak, lalu commit."""
        with mesin().begin() as conn:
            conn.execute(text("select id from campaign where id=:id for update"), {"id": ruang["camp"]})
            locked.set()
            time.sleep(0.4)  # beri waktu API call memulai dan menunggu kunci
            conn.execute(text("update brief set status='ditolak',catatan='x',diputuskan_oleh=:u,diputuskan_pada=now() where id=:id"), {"u": ruang["uids"]["owner"], "id": ruang["bid"]})

    t = threading.Thread(target=hold_and_decide, daemon=True)
    t.start()
    assert locked.wait(timeout=5), "Kunci tidak diperoleh dalam 5 detik"
    r = TestClient(app).post(f"/api/v1/brief/{ruang['bid']}/keputusan", json={"keputusan": "setujui"}, headers=_hdr(ruang["tokens"]["owner"]))
    t.join(timeout=10)
    # Setelah kunci dilepas, endpoint membaca status 'ditolak' → bukan menunggu → 409
    assert r.status_code == 409, f"Diharapkan 409 (bukan menunggu), dapat {r.status_code}: {r.json()}"
