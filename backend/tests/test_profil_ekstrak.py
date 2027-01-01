"""Tes integrasi POST /profil/ekstrak dengan server lokal untuk Tavily dan model."""
import json
import uuid

import pytest
from conftest import ModelServer, sql
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.agen import ekstrak_profil, process
from app.agen.model import Provider
from app.config import pengaturan
from app.main import app

CLIENT = TestClient(app)
PAGE_URL = "https://glowcontoh.id/produk"
PAGE_TEXT = (
    "# Glow Contoh\n\n"
    "Produk unggulan kami:\n"
    "- **Serum** 30 ml — Rp129.000\n"
    "- Toner 100 ml — 89rb\n"
    "Cocok untuk perempuan usia 20-30 tahun dengan gaya ramah dan jelas."
)
MODEL_REPLY = {
    "nama": "Glow Contoh",
    "produk": [
        {"nama": "Serum 30 ml", "harga_normal": 129_000},
        {"nama": "Toner 100 ml", "harga_normal": 89_000},
    ],
    "pembeli_utama": "Perempuan usia 20-30 tahun.",
    "gaya_bahasa": "Ramah dan jelas.",
}


@pytest.fixture
def models(monkeypatch, model_server):
    providers = [Provider(model_server.url, SecretStr("k"), name, {}) for name in ("utama", "cadangan")]
    monkeypatch.setattr(process, "configured_providers", lambda: providers)
    return model_server


@pytest.fixture
def tavily(monkeypatch):
    server = ModelServer()
    monkeypatch.setattr(ekstrak_profil, "EXTRACT_URL", server.url)
    monkeypatch.setattr(pengaturan(), "tavily_api_key", SecretStr("kunci-tavily-tes"))
    yield server
    server.close()


def _tavily_ok(server: ModelServer, content: str = PAGE_TEXT, url: str = PAGE_URL):
    return server.raw(json.dumps({
        "results": [{"url": url, "raw_content": content}],
        "failed_results": [],
    }).encode())


def _tavily_empty(server: ModelServer, url: str = PAGE_URL):
    return server.raw(json.dumps({
        "results": [],
        "failed_results": [{"url": url, "error": "timeout dari situs"}],
    }).encode())


def _read_sse(response):
    blocks = [block.split("\n") for block in response.text.strip().split("\n\n")]
    return [(e.removeprefix("event: "), json.loads(d.removeprefix("data: "))) for e, d in blocks]


def _extract(room, body=None, role="owner"):
    payload = {"url": PAGE_URL} if body is None else body
    return CLIENT.post("/api/v1/profil/ekstrak", json=payload, headers=room.headers[role])


def _count_processes(company_id):
    return sql("select count(*) as total from proses where perusahaan_id = :c", c=company_id)[0].total


def test_extract_without_profile_creates_v1_draft_steps_and_log(room, tavily, models):
    sql("delete from profil where perusahaan_id = :c", c=room.company)
    tavily.replies = [_tavily_ok(tavily)]
    models.replies = [models.answer(json.dumps(MODEL_REPLY))]

    response = _extract(room, {"url": f"  {PAGE_URL}  "})
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")

    events = _read_sse(response)
    pid = events[0][1]["proses_id"]
    result = events[-1][1]["hasil"]

    expected_isi = {
        "nama": "Glow Contoh",
        "produk": [
            {"nama": "Serum 30 ml", "harga_normal": 129_000},
            {"nama": "Toner 100 ml", "harga_normal": 89_000},
        ],
        "pembeli_utama": "Perempuan usia 20-30 tahun.",
        "gaya_bahasa": "Ramah dan jelas.",
        "batas_diskon_persen": None,
        "manfaat_boleh_diklaim": None,
        "kata_terlarang": None,
        "no_wa": None,
        "url_halaman": PAGE_URL,
    }
    expected_sumber = {
        "nama": PAGE_URL,
        "produk": PAGE_URL,
        "pembeli_utama": "perkiraan",
        "gaya_bahasa": "perkiraan",
        "url_halaman": PAGE_URL,
    }
    summary = "Draf diisi: nama perusahaan, produk, pembeli utama, dan gaya bahasa"
    assert events == [
        ("mulai", {"proses_id": pid, "jenis": "ekstrak_profil"}),
        ("langkah", {"urutan": 1, "nama": "baca_halaman", "ringkasan": "Membaca halaman glowcontoh.id", "status": "selesai"}),
        ("langkah", {"urutan": 2, "nama": "ekstrak_profil", "ringkasan": "Merangkum isi halaman", "status": "selesai"}),
        ("langkah", {"urutan": 3, "nama": "periksa_profil", "ringkasan": summary, "status": "selesai"}),
        ("selesai", {"proses_id": pid, "hasil": {
            "id": result["id"],
            "versi": 1,
            "status": "draf",
            "isi": expected_isi,
            "sumber": expected_sumber,
            "dikonfirmasi_oleh": None,
            "dikonfirmasi_pada": None,
        }}),
    ]

    steps = sql("select urutan, nama, status, masukan, keluaran from langkah where proses_id = :pid order by urutan", pid=pid)
    assert [(s.urutan, s.nama, s.status) for s in steps] == [
        (1, "baca_halaman", "selesai"),
        (2, "ekstrak_profil", "selesai"),
        (3, "periksa_profil", "selesai"),
    ]
    assert steps[0].masukan == {"url": PAGE_URL}
    assert steps[0].keluaran["panjang"] > 0
    assert steps[2].keluaran == {
        "ringkasan": summary,
        "diisi": ["nama", "produk", "pembeli_utama", "gaya_bahasa"],
        "kosong": [],
        "dipertahankan": [],
    }

    logs = sql("select aksi, objek, objek_id, pengguna_id from log_aksi where perusahaan_id = :c", c=room.company)
    assert len(logs) == 1
    assert (logs[0].aksi, logs[0].objek, str(logs[0].objek_id), logs[0].pengguna_id) == (
        "ekstrak_profil", "profil", result["id"], room.users["owner"],
    )


def test_confirmed_profile_unchanged_and_new_campaign_uses_old_profile(room, tavily, models):
    old_row = sql("select * from profil where id = :id", id=room.profile)[0]
    tavily.replies = [_tavily_ok(tavily)]
    models.replies = [models.answer(json.dumps(MODEL_REPLY))]

    events = _read_sse(_extract(room))
    result = events[-1][1]["hasil"]
    assert events[-1][0] == "selesai"
    assert result["id"] != str(room.profile)
    assert result["versi"] == 2
    assert result["status"] == "draf"
    assert result["isi"]["batas_diskon_persen"] == 25

    assert sql("select * from profil where id = :id", id=room.profile)[0] == old_row

    campaign = CLIENT.post("/api/v1/campaign", json={"nama": "Promo V1"}, headers=room.headers["kreatif"])
    assert campaign.status_code == 201
    brief_id = campaign.json()["brief_dikerjakan"]["id"]
    assert sql("select profil_id from brief where id = :id", id=brief_id)[0].profil_id == room.profile


def test_existing_draft_is_updated_in_place_and_same_page_twice_skips_write(room, tavily, models):
    sql("update profil set status = 'draf', dikonfirmasi_oleh = null, dikonfirmasi_pada = null where id = :id", id=room.profile)
    tavily.replies = [_tavily_ok(tavily), _tavily_ok(tavily)]
    models.replies = [models.answer(json.dumps(MODEL_REPLY)), models.answer(json.dumps(MODEL_REPLY))]

    first = _read_sse(_extract(room))[-1][1]["hasil"]
    assert first["id"] == str(room.profile)
    assert first["versi"] == 1
    assert sql("select count(*) as n from log_aksi where perusahaan_id = :c", c=room.company)[0].n == 1

    second = _read_sse(_extract(room))[-1][1]["hasil"]
    assert second == first
    assert len(sql("select id from profil where perusahaan_id = :c", c=room.company)) == 1
    assert sql("select count(*) as n from log_aksi where perusahaan_id = :c", c=room.company)[0].n == 1


def test_manual_fields_including_empty_list_kept_and_cleared_field_filled(room, tavily, models):
    owner = room.headers["owner"]
    CLIENT.patch("/api/v1/profil", json={
        "nama": "Nama Manual",
        "produk": [],
        "gaya_bahasa": "Gaya Manual",
        "url_halaman": "https://manual.contoh.id/",
    }, headers=owner)
    CLIENT.patch("/api/v1/profil", json={"gaya_bahasa": None}, headers=owner)

    tavily.replies = [_tavily_ok(tavily)]
    models.replies = [models.answer(json.dumps(MODEL_REPLY))]
    events = _read_sse(_extract(room))
    result = events[-1][1]["hasil"]
    pid = events[0][1]["proses_id"]

    assert result["isi"]["nama"] == "Nama Manual"
    assert result["isi"]["produk"] == []
    assert result["isi"]["url_halaman"] == "https://manual.contoh.id/"
    assert result["isi"]["pembeli_utama"] == "Perempuan usia 20-30 tahun."
    assert result["isi"]["gaya_bahasa"] == "Ramah dan jelas."
    assert result["sumber"] == {
        "nama": "manual",
        "produk": "manual",
        "url_halaman": "manual",
        "pembeli_utama": "perkiraan",
        "gaya_bahasa": "perkiraan",
    }

    step = sql("select keluaran from langkah where proses_id = :pid and nama = 'periksa_profil'", pid=pid)[0]
    assert step.keluaran == {
        "ringkasan": (
            "Draf diisi: pembeli utama dan gaya bahasa. "
            "Isian manual dipertahankan: nama perusahaan dan produk"
        ),
        "diisi": ["pembeli_utama", "gaya_bahasa"],
        "kosong": [],
        "dipertahankan": ["nama", "produk"],
    }


def test_owner_patch_during_model_reply_wins(room, tavily, models):
    tavily.replies = [_tavily_ok(tavily)]

    def patch_and_reply(handler):
        CLIENT.patch("/api/v1/profil", json={"nama": "Nama Baru Owner"}, headers=room.headers["owner"])
        models.answer(json.dumps(MODEL_REPLY))(handler)

    models.replies = [patch_and_reply]
    events = _read_sse(_extract(room))
    result = events[-1][1]["hasil"]
    pid = events[0][1]["proses_id"]

    assert result["isi"]["nama"] == "Nama Baru Owner"
    assert result["sumber"]["nama"] == "manual"
    assert result["isi"]["pembeli_utama"] == "Perempuan usia 20-30 tahun."

    step = sql("select keluaran from langkah where proses_id = :pid and nama = 'periksa_profil'", pid=pid)[0]
    assert "nama" in step.keluaran["dipertahankan"]
    assert "nama" not in step.keluaran["diisi"]


def test_empty_usable_fields_summary(room, tavily, models):
    tavily.replies = [_tavily_ok(tavily)]
    models.replies = [models.answer(json.dumps({
        "nama": "Nama Khayalan",
        "produk": None,
        "pembeli_utama": None,
        "gaya_bahasa": None,
    }))]
    events = _read_sse(_extract(room))
    pid = events[0][1]["proses_id"]
    step = sql("select keluaran from langkah where proses_id = :pid and nama = 'periksa_profil'", pid=pid)[0]
    assert step.keluaran == {
        "ringkasan": "Tidak ada isian yang ditemukan di halaman",
        "diisi": [],
        "kosong": ["nama", "produk", "pembeli_utama", "gaya_bahasa"],
        "dipertahankan": [],
    }


def test_summary_when_every_found_field_is_manual(room, tavily, models):
    CLIENT.patch("/api/v1/profil", json={"nama": "Nama Manual"}, headers=room.headers["owner"])
    tavily.replies = [_tavily_ok(tavily)]
    models.replies = [models.answer(json.dumps({
        "nama": "Glow Contoh", "produk": None, "pembeli_utama": None, "gaya_bahasa": None,
    }))]
    events = _read_sse(_extract(room))
    assert events[-2][1]["ringkasan"] == "Isian manual dipertahankan: nama perusahaan"
    assert events[-1][1]["hasil"]["isi"]["nama"] == "Nama Manual"


def test_unreadable_page_fails_without_model_call_and_allows_retry(room, tavily, models):
    old_row = sql("select * from profil where id = :id", id=room.profile)[0]
    tavily.replies = [_tavily_empty(tavily), _tavily_ok(tavily)]
    models.replies = [models.answer(json.dumps(MODEL_REPLY))]

    events = _read_sse(_extract(room))
    pid = events[0][1]["proses_id"]
    assert events[-1] == (
        "gagal",
        {
            "kode": "HALAMAN_TIDAK_TERBACA",
            "pesan": "Halaman belum bisa dibaca. Periksa alamatnya, atau isi profil secara manual.",
        },
    )
    assert len(models.requests) == 0
    assert sql("select * from profil where perusahaan_id = :c", c=room.company) == [old_row]
    assert sql("select count(*) as n from log_aksi where perusahaan_id = :c", c=room.company)[0].n == 0

    step = sql("select status, keluaran from langkah where proses_id = :pid and nama = 'baca_halaman'", pid=pid)[0]
    assert step.status == "gagal"
    assert "galat" in step.keluaran

    # Percobaan ulang bisa langsung dijalankan.
    retry_events = _read_sse(_extract(room))
    assert retry_events[-1][0] == "selesai"


def test_model_fails_three_times_stores_nothing(room, tavily, models):
    old_row = sql("select * from profil where id = :id", id=room.profile)[0]
    tavily.replies = [_tavily_ok(tavily)]
    bad = json.dumps({**MODEL_REPLY, "pembeli_utama": "pembeli_pakai_garis_bawah"})
    models.replies = [models.answer(bad)] * 3

    events = _read_sse(_extract(room))
    assert [body["model"] for _, body in models.requests] == ["utama", "utama", "cadangan"]
    assert events[-1][0] == "gagal"
    assert events[-1][1]["kode"] == "MODEL_GAGAL"
    assert sql("select * from profil where perusahaan_id = :c", c=room.company) == [old_row]
    assert sql("select count(*) as n from log_aksi where perusahaan_id = :c", c=room.company)[0].n == 0


@pytest.mark.parametrize("payload", [
    {"url": "http://glowcontoh.id"},
    {"url": "https://glowcontoh.id/ada spasi"},
    {"url": "https://"},
    {"url": ""},
    {"url": "https://glowcontoh.id/" + "a" * (501 - len("https://glowcontoh.id/"))},
    {"url": PAGE_URL, "tambahan": "tidak boleh"},
])
def test_invalid_addresses_return_422_without_process(room, payload):
    response = _extract(room, payload)
    assert (response.status_code, response.json()["error"]["kode"]) == (422, "ISI_TIDAK_SAH")
    assert _count_processes(room.company) == 0


def test_auth_and_roles_return_401_403_without_process(room):
    assert CLIENT.post("/api/v1/profil/ekstrak", json={"url": PAGE_URL}).status_code == 401
    for role in ("kreatif", "marketing", "sales"):
        response = _extract(room, role=role)
        assert (response.status_code, response.json()["error"]["kode"]) == (403, "PERAN_TIDAK_BERHAK")
    assert _count_processes(room.company) == 0


def test_extract_isolated_between_rooms(make_room, tavily, models):
    room, other = make_room(), make_room()
    other_before = sql("select * from profil where id = :id", id=other.profile)[0]
    tavily.replies = [_tavily_ok(tavily)]
    models.replies = [models.answer(json.dumps(MODEL_REPLY))]

    events = _read_sse(_extract(room))
    assert events[-1][0] == "selesai"
    assert sql("select * from profil where perusahaan_id = :c", c=other.company) == [other_before]
    assert sql("select count(*) as n from log_aksi where perusahaan_id = :c", c=other.company)[0].n == 0


def test_extracted_draft_can_be_confirmed_after_filling_remaining_fields(room, tavily, models):
    sql("delete from profil where perusahaan_id = :c", c=room.company)
    tavily.replies = [_tavily_ok(tavily)]
    models.replies = [models.answer(json.dumps(MODEL_REPLY))]

    extracted = _read_sse(_extract(room))[-1][1]["hasil"]
    assert extracted["status"] == "draf"

    owner = room.headers["owner"]
    patched = CLIENT.patch("/api/v1/profil", json={
        "batas_diskon_persen": 20,
        "manfaat_boleh_diklaim": ["Melembapkan kulit"],
        "kata_terlarang": ["menyembuhkan"],
        "no_wa": "0812-3456-7890",
    }, headers=owner)
    assert patched.status_code == 200

    confirmed = CLIENT.post("/api/v1/profil/konfirmasi", headers=owner)
    assert confirmed.status_code == 200
    assert confirmed.json()["id"] == extracted["id"]
    assert confirmed.json()["status"] == "dikonfirmasi"
    assert confirmed.json()["dikonfirmasi_oleh"] == str(room.users["owner"])
    assert confirmed.json()["dikonfirmasi_pada"] is not None
