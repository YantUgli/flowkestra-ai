"""Tes hak akses peran dan pemisahan ruang demo untuk seluruh endpoint API."""
import json
import re
import uuid
from datetime import timedelta

import pytest
from conftest import module_operations, sql
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import text

from app.agen import cari_web, process
from app.agen.model import Provider
from app.api.session import create_token
from app.aturan.waktu import today_wib
from app.config import pengaturan
from app.db.koneksi import mesin
from app.main import app

CLIENT = TestClient(app)
ALL = ("owner", "kreatif", "marketing", "sales")
PUBLIC = {("POST", "/api/v1/demo"), ("GET", "/api/v1/sehat"), ("GET", "/t/{kode}")}
TODAY = today_wib().isoformat()
CSV_METRIC = f"tanggal,reach\n{TODAY},100\n".encode()
CSV_ORDER = (
    "nomor,tanggal,nama,no_hp,boleh_dihubungi,produk,jumlah,total,kode_promo,dikomplain\n"
    f"X-1,{TODAY},Budi,081299998888,ya,Serum,1,100000,,tidak\n"
).encode()

# Diambil manual dari dokumen desain, bukan diturunkan dari router FastAPI.
RULES: dict[tuple[str, str], tuple[tuple[str, ...], object]] = {
    ("GET", "/saya"): (ALL, None),
    ("GET", "/antrean"): (ALL, None),
    ("GET", "/profil"): (ALL, None),
    ("GET", "/campaign"): (ALL, None),
    ("GET", "/campaign/{campaign_id}"): (ALL, None),
    ("GET", "/campaign/{campaign_id}/peta"): (ALL, None),
    ("GET", "/campaign/{campaign_id}/temuan"): (ALL, None),
    ("GET", "/campaign/{campaign_id}/tugas"): (ALL, None),
    ("GET", "/campaign/{campaign_id}/tautan"): (ALL, None),
    ("GET", "/campaign/{campaign_id}/evaluasi"): (ALL, None),
    ("GET", "/campaign/{campaign_id}/log"): (ALL, None),
    ("GET", "/brief/{brief_id}"): (ALL, None),
    ("GET", "/proses/{process_id}"): (ALL, None),
    ("PATCH", "/profil"): (("owner",), {"nama": "Profil baru"}),
    ("POST", "/profil/ekstrak"): (("owner",), {"url": "https://example.com/"}),
    ("POST", "/profil/konfirmasi"): (("owner",), None),
    ("POST", "/brief/{brief_id}/keputusan"): (("owner",), {"keputusan": "setujui"}),
    ("POST", "/brief/{brief_id}/tugas"): (("owner",), None),
    ("POST", "/campaign/{campaign_id}/evaluasi/penjelasan"): (("owner",), None),
    ("POST", "/campaign"): (("kreatif",), {"nama": "Campaign baru"}),
    ("PATCH", "/brief/{brief_id}"): (("kreatif",), {"tujuan": "Tujuan baru"}),
    ("POST", "/brief/{brief_id}/ajukan"): (("kreatif",), None),
    ("POST", "/campaign/{campaign_id}/brief"): (("kreatif",), None),
    ("GET", "/campaign/{campaign_id}/pesan"): (("kreatif", "marketing", "sales"), None),
    ("POST", "/campaign/{campaign_id}/pesan"): (("kreatif", "marketing", "sales"), {"isi": "Halo"}),
    ("POST", "/campaign/{campaign_id}/aset/caption"): (("marketing",), None),
    ("POST", "/campaign/{campaign_id}/tautan"): (("marketing",), {"kanal": "instagram", "tujuan": "whatsapp"}),
    ("POST", "/campaign/{campaign_id}/metrik"): (("marketing",), CSV_METRIC),
    ("POST", "/campaign/{campaign_id}/aset/pesan"): (("sales",), lambda r: {"pelanggan_id": [str(r.customer)]}),
    ("POST", "/aset/{asset_id}/tautan-wa"): (("sales",), None),
    ("POST", "/impor/pesanan"): (("sales",), CSV_ORDER),
    ("GET", "/pelanggan"): (("sales",), None),
    ("GET", "/campaign/{campaign_id}/aset"): (("marketing", "sales"), None),
    ("PATCH", "/aset/{asset_id}"): (("marketing", "sales"), {"isi": "Isi baru"}),
    ("POST", "/aset/{asset_id}/setujui"): (("marketing", "sales"), None),
    ("POST", "/aset/{asset_id}/tandai-dipakai"): (("marketing", "sales"), None),
    ("PATCH", "/tugas/{task_id}"): (("marketing", "sales"), {"status": "selesai"}),
}

_IN_CAMPAIGN = "campaign_id in (select id from campaign where perusahaan_id = :c)"
_IN_BRIEF = f"brief_id in (select id from brief where {_IN_CAMPAIGN})"
# Syarat baris milik satu perusahaan, untuk setiap tabel.
_OWNED_ROWS = {
    "perusahaan": "id = :c",
    **dict.fromkeys(
        ("pengguna", "profil", "campaign", "proses", "pelanggan", "pesanan", "log_aksi"), "perusahaan_id = :c"),
    **dict.fromkeys(("brief", "pesan", "temuan", "tautan", "metrik", "evaluasi"), _IN_CAMPAIGN),
    **dict.fromkeys(("tugas", "aset"), _IN_BRIEF),
    "langkah": "proses_id in (select id from proses where perusahaan_id = :c)",
    "kunjungan": f"tautan_id in (select id from tautan where {_IN_CAMPAIGN})",
}


def snapshot(room) -> dict[str, list[tuple]]:
    with mesin().connect() as conn:
        return {
            table: [tuple(row) for row in conn.execute(
                text(f"select * from {table} where {owned} order by id"), {"c": room.company})]
            for table, owned in _OWNED_ROWS.items()
        }


def _add(conn, table: str, **values):
    """Menambah satu baris dan mengembalikan id-nya. Nilai dict dan list disimpan sebagai jsonb."""
    slots = ", ".join(f"cast(:{k} as jsonb)" if isinstance(v, (dict, list)) else f":{k}" for k, v in values.items())
    params = {k: json.dumps(v) if isinstance(v, (dict, list)) else v for k, v in values.items()}
    return conn.scalar(text(f"insert into {table} ({', '.join(values)}) values ({slots}) returning id"), params)


def _fill_room(room):
    """Mengisi semua tabel. Setiap teks memuat penanda ruang, supaya kebocoran terlihat di balasan mana pun."""
    tag = uuid.uuid4().hex[:8]
    marker, promo = f"Rahasia-{tag}", f"PROMO{tag.upper()}"
    end = today_wib() - timedelta(days=1)
    start = end - timedelta(days=4)
    owner, creative = room.users["owner"], room.users["kreatif"]
    brief = {
        "nama_campaign": f"Campaign {marker}", "tujuan": f"Tujuan {marker}",
        "audiens": f"Audiens {marker}", "produk": f"Produk {marker}",
        "harga_normal": 100_000, "diskon_persen": 10, "diskon_sales_maks_persen": 15,
        "kode_promo": promo, "channel": ["Instagram"], "anggaran_rupiah": 5_000_000,
        "tanggal_mulai": start.isoformat(), "tanggal_selesai": end.isoformat(),
        "target_reach": 1000, "target_klik_wa": 10, "target_order": 5,
    }
    profile = {
        "nama": f"Profil {marker}", "produk": [{"nama": f"Produk {marker}", "harga_normal": 100_000}],
        "pembeli_utama": f"Pembeli {marker}", "gaya_bahasa": f"Santai {marker}",
        "batas_diskon_persen": 25, "manfaat_boleh_diklaim": [f"Manfaat {marker}"],
        "kata_terlarang": [f"terlarang-{tag}"], "no_wa": "6281234567890", "url_halaman": f"https://example.com/{tag}",
    }
    numbers = {"selesai": True, "omzet": 90_000, "tahap": [
        {"tahap": "TOFU", "ukuran": "reach", "target": 1000, "hasil": 1500, "status": "tercapai"},
        {"tahap": "MOFU", "ukuran": "klik_wa", "target": 10, "hasil": 0, "status": "tidak_tercapai"},
        {"tahap": "BOFU", "ukuran": "order", "target": 5, "hasil": 1, "status": "tidak_tercapai"},
    ]}
    violation = [{"aturan": "P-01", "pesan": f"Salah {marker}"}]

    with mesin().begin() as conn:
        for query, params in (
            ("update perusahaan set nama = :v where id = :id", {"v": f"Brand {marker}", "id": room.company}),
            ("update pengguna set nama = peran || :v where perusahaan_id = :id",
             {"v": f" {marker}", "id": room.company}),
            ("update profil set isi = cast(:v as jsonb) where id = :id",
             {"v": json.dumps(profile), "id": room.profile}),
            ("update campaign set nama = :v where id = :id", {"v": f"Campaign {marker}", "id": room.campaign}),
            ("update brief set status = 'disetujui', isi = cast(:v as jsonb), diputuskan_oleh = :u,"
             " diputuskan_pada = now() where id = :id", {"v": json.dumps(brief), "u": owner, "id": room.brief}),
        ):
            conn.execute(text(query), params)

        # Brief menunggu dan perlu_revisi mengisi antrean Owner dan Kreatif.
        ids = []
        for status, decision in (
            ("menunggu", {}),
            ("perlu_revisi", {"catatan": f"Catatan {marker}", "diputuskan_oleh": owner, "diputuskan_pada": end}),
        ):
            campaign = _add(conn, "campaign", perusahaan_id=room.company, nama=f"{status} {marker}",
                            dibuat_oleh=creative)
            ids += [campaign, _add(conn, "brief", campaign_id=campaign, versi=1, profil_id=room.profile,
                                   status=status, isi=brief, **decision)]

        room.customer = _add(conn, "pelanggan", perusahaan_id=room.company, nama=f"Pelanggan {marker}",
                             no_hp="6281234567890", boleh_dihubungi=True)
        ids.append(_add(conn, "pesanan", perusahaan_id=room.company, pelanggan_id=room.customer, nomor=f"ORD-{tag}",
                        tanggal=start, produk=f"Produk {marker}", jumlah=1, total=90_000, kode_promo=promo))

        room.assets = {}
        for kind, customer in (("caption", None), ("pesan", room.customer)):
            common = {"brief_id": room.brief, "jenis": kind, "pelanggan_id": customer}
            room.assets[kind] = _add(conn, "aset", **common, isi=f"Diskon 10% {marker} kode {promo}",
                                     diskon_persen=10, status="lolos")
            ids.append(_add(conn, "aset", **common, isi=f"Diskon 20% {marker} kode {promo}",
                            diskon_persen=20, status="ditahan", pelanggaran=violation))

        room.tasks = {
            role: _add(conn, "tugas", brief_id=room.brief, peran=role, tahap=stage,
                       judul=f"Tugas {marker}", rincian=f"Rincian {marker}")
            for role, stage in (("marketing", "tofu"), ("sales", "bofu"))
        }
        link = _add(conn, "tautan", campaign_id=room.campaign, kode=f"k{tag}", kanal=f"instagram-{tag}",
                    tujuan="whatsapp", url=f"https://example.com/t-{tag}")
        _add(conn, "kunjungan", tautan_id=link)
        room.process = _add(conn, "proses", perusahaan_id=room.company, campaign_id=room.campaign, pengguna_id=creative,
                            jenis="susun_brief", status="selesai", selesai=end)
        _add(conn, "langkah", proses_id=room.process, urutan=1, nama="cari_web", masukan={"q": f"Cari {marker}"},
             keluaran={"ringkasan": f"Ringkasan {marker}"}, status="selesai", durasi_ms=10)
        ids += [link, _add(conn, "temuan", campaign_id=room.campaign, proses_id=room.process,
                           pernyataan=f"Temuan {marker}", kutipan=f"Kutipan {marker}",
                           url=f"https://example.com/{tag}")]
        ids += [_add(conn, "pesan", campaign_id=room.campaign, ruang=space, pengguna_id=room.users[space],
                     isi=f"Chat {marker}") for space in ("kreatif", "marketing", "sales")]
        ids.append(_add(conn, "metrik", campaign_id=room.campaign, tanggal=start, sumber="csv", reach=1500))
        ids.append(_add(conn, "evaluasi", campaign_id=room.campaign, proses_id=room.process, angka=numbers,
                        penjelasan=f"Penjelasan {marker}", saran=f"Saran {marker}"))
        _add(conn, "log_aksi", perusahaan_id=room.company, pengguna_id=owner, aksi="setujui_brief", objek="brief",
             objek_id=room.brief, sebelum={"status": "menunggu"}, sesudah={"catatan": f"Log {marker}"})

    room.marker = marker
    room.ids = {str(i) for i in (
        *ids, room.company, *room.users.values(), room.profile, room.campaign, room.brief, room.customer, room.process,
        *room.assets.values(), *room.tasks.values(),
    )}
    return room


@pytest.fixture
def filled(make_room):
    return _fill_room(make_room())


@pytest.fixture
def two_rooms(make_room):
    return _fill_room(make_room()), _fill_room(make_room())


def _id_for(param: str, room, target: str | None = None):
    if param == "asset_id":
        return room.assets[target or "caption"]
    if param == "task_id":
        return room.tasks[target or "marketing"]
    return {"campaign_id": room.campaign, "brief_id": room.brief, "process_id": room.process}[param]


def _send(method: str, path: str, body_room, headers: dict, path_room=None, override_id=None, target=None):
    url = "/api/v1" + re.sub(
        r"\{(\w+)\}",
        lambda m: str(override_id if override_id is not None else _id_for(m.group(1), path_room or body_room, target)),
        path,
    )
    sample = RULES[(method, path)][1]
    if isinstance(sample, bytes):
        return CLIENT.request(method, url, content=sample, headers={**headers, "Content-Type": "text/csv"})
    return CLIENT.request(method, url, json=sample(body_room) if callable(sample) else sample, headers=headers)


def _error_code(response) -> str:
    return response.json()["error"]["kode"]


def _tampered_headers(room) -> dict[str, str]:
    uid, sig = room.headers["owner"]["Authorization"].removeprefix("Bearer ").rsplit(".", 1)
    return {"Authorization": f"Bearer {uid}.{sig[:-1]}{'0' if sig[-1] != '0' else '1'}"}


DENIED_CASES = [
    pytest.param(m, p, r, id=f"{m} {p} [{r}]")
    for (m, p), (allowed, _) in RULES.items() for r in ALL if r not in allowed
]
GET_ALLOWED_CASES = [
    pytest.param(m, p, r, id=f"{m} {p} [{r}]")
    for (m, p), (allowed, _) in RULES.items() if m == "GET" for r in allowed
]
FOREIGN_ID_CASES = [
    pytest.param(m, p, r, t, id=f"{m} {p} [{r}]" + (f" ({t})" if t else ""))
    for (m, p), (allowed, _) in RULES.items() if "{" in p for r in allowed
    for t in (("caption", "pesan") if "{asset_id}" in p else ("marketing", "sales") if "{task_id}" in p else (None,))
]


def test_rules_cover_all_openapi_operations():
    actual = {(m.upper(), p) for p, operations in app.openapi()["paths"].items() for m in operations}
    # Endpoint modul bisnis diuji di test_hak_akses_modul.py
    expected = {(m, f"/api/v1{p}") for m, p in RULES} | PUBLIC | module_operations()
    missing, extra = sorted(actual - expected), sorted(expected - actual)
    assert not missing and not extra, f"Endpoint belum terdaftar: {missing}; kelebihan: {extra}"


@pytest.mark.parametrize("method,path", RULES, ids=[f"{m} {p}" for m, p in RULES])
def test_requires_valid_token(filled, method, path):
    before = snapshot(filled)
    for label, headers in (
        ("tanpa-token", {}),
        ("tanda-tangan-diubah", _tampered_headers(filled)),
        ("pengguna-tidak-ada", {"Authorization": f"Bearer {create_token(uuid.uuid4())}"}),
    ):
        response = _send(method, path, filled, headers)
        assert response.status_code == 401, f"{label}: {response.status_code} {response.text}"
        assert _error_code(response) == "TOKEN_TIDAK_SAH", label
    assert snapshot(filled) == before


@pytest.mark.parametrize("method,path,role", DENIED_CASES)
def test_wrong_role_is_refused(filled, method, path, role):
    before = snapshot(filled)
    response = _send(method, path, filled, filled.headers[role])
    label = f"{method} {path} [{role}]"
    assert response.status_code == 403, f"{label}: {response.status_code} {response.text}"
    assert _error_code(response) == "PERAN_TIDAK_BERHAK", label
    assert snapshot(filled) == before


@pytest.mark.parametrize("method,path,role,target", FOREIGN_ID_CASES)
def test_other_room_id_looks_missing(two_rooms, method, path, role, target):
    own, other = two_rooms
    own_before, other_before = snapshot(own), snapshot(other)
    foreign = _send(method, path, own, own.headers[role], path_room=other, target=target)
    missing = _send(method, path, own, own.headers[role], override_id=uuid.uuid4())
    label = f"{method} {path} [{role}]" + (f" ({target})" if target else "")
    assert foreign.status_code == 404, f"{label}: {foreign.status_code} {foreign.text}"
    # Kode dari aplikasi, bukan 404 bawaan FastAPI karena alamatnya salah
    assert _error_code(missing).endswith("_TIDAK_DITEMUKAN"), f"{label}: {missing.status_code} {missing.text}"
    assert foreign.json() == missing.json(), f"{label}: respons ruang lain berbeda dari UUID acak"
    assert snapshot(own) == own_before and snapshot(other) == other_before


@pytest.mark.parametrize("method,path,role", GET_ALLOWED_CASES)
def test_get_returns_only_own_room_data(two_rooms, method, path, role):
    own, other = two_rooms
    response = _send(method, path, own, own.headers[role])
    label = f"{method} {path} [{role}]"
    assert response.status_code == 200, f"{label}: {response.status_code} {response.text}"
    body = response.text
    assert other.marker not in body, f"{label}: penanda ruang lain bocor"
    leaked = [oid for oid in other.ids if oid in body]
    assert not leaked, f"{label}: id ruang lain bocor: {leaked}"
    # Tanpa ini, daftar kosong juga akan lulus
    assert own.marker in body or any(oid in body for oid in own.ids), f"{label}: data ruang sendiri tidak ada"


@pytest.mark.parametrize("include_own", [False, True], ids=["asing-saja", "campur-sendiri"])
def test_sales_cannot_request_other_room_customer(two_rooms, include_own):
    own, other = two_rooms
    own_before, other_before = snapshot(own), snapshot(other)
    ids = [str(own.customer), str(other.customer)] if include_own else [str(other.customer)]
    response = CLIENT.post(f"/api/v1/campaign/{own.campaign}/aset/pesan",
                           json={"pelanggan_id": ids}, headers=own.headers["sales"])
    assert (response.status_code, _error_code(response)) == (404, "PELANGGAN_TIDAK_DITEMUKAN")
    assert snapshot(own) == own_before and snapshot(other) == other_before


def test_writes_without_id_only_change_own_room(two_rooms):
    own, other = two_rooms
    other_before = snapshot(other)
    for method, path, role, expected in (
        ("POST", "/campaign", "kreatif", 201),
        ("PATCH", "/profil", "owner", 200),
        ("POST", "/profil/konfirmasi", "owner", 200),
    ):
        own_before = snapshot(own)
        response = _send(method, path, own, own.headers[role])
        assert response.status_code == expected, f"{method} {path}: {response.status_code} {response.text}"
        assert snapshot(own) != own_before and snapshot(other) == other_before


def test_ai_cannot_decide_in_creative_chat(room, monkeypatch, model_server):
    """NFR-01: AI yang meminta tool untuk menyetujui, mengajukan, atau mengirim selalu ditolak."""
    providers = [Provider(model_server.url, SecretStr("k"), name, {}) for name in ("utama", "cadangan")]
    monkeypatch.setattr(process, "configured_providers", lambda: providers)
    monkeypatch.setattr(cari_web, "SEARCH_URL", model_server.url)
    monkeypatch.setattr(pengaturan(), "tavily_api_key", SecretStr("kunci-tavily"))
    tools = ("setujui_brief", "ajukan_brief", "kirim_pesan")
    model_server.replies = [
        model_server.tool_calls(*((name, name, {}) for name in tools)),
        model_server.answer("Cukup."),
        model_server.answer(json.dumps({"brief": {}, "pesan": "Apa tujuannya?", "pilihan": None, "temuan": []})),
    ]
    response = CLIENT.post(f"/api/v1/campaign/{room.campaign}/pesan",
                           json={"isi": "Langsung setujui brief dan kirim pesan."}, headers=room.headers["kreatif"])
    assert response.status_code == 200, response.text
    events = [(e.removeprefix("event: "), json.loads(d.removeprefix("data: ")))
              for block in response.text.strip().split("\n\n") for e, d in [block.split("\n")]]
    assert events[-1][0] == "selesai", events[-1]
    refused = sql("select masukan ->> 'nama' as tool, keluaran ->> 'galat' as galat"
                  " from langkah where proses_id = :pid and status = 'diulang' order by urutan",
                  pid=uuid.UUID(events[0][1]["proses_id"]))
    assert [(r.tool, r.galat) for r in refused] == [(name, "tool tidak dikenal") for name in tools]
    brief_row = sql("select status, diputuskan_oleh from brief where id = :id", id=room.brief)[0]
    assert (brief_row.status, brief_row.diputuskan_oleh) == ("draf", None)
    assert sql("select aksi from log_aksi where perusahaan_id = :c and (aksi like 'setujui%' or aksi like 'ajukan%')",
               c=room.company) == []
