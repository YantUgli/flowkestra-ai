"""Tes pengisian dan konfirmasi profil perusahaan secara manual."""
import json
import threading
from concurrent.futures import ThreadPoolExecutor

import pytest
from conftest import sql
from fastapi.testclient import TestClient

from app.main import app

CLIENT = TestClient(app)

_COMPLETE_PROFILE = {
    "nama": "Glow Contoh",
    "produk": [{"nama": "Serum 30 ml", "harga_normal": 129_000}],
    "pembeli_utama": "Perempuan 20-30 tahun",
    "gaya_bahasa": "Ramah dan jelas",
    "batas_diskon_persen": 25,
    "manfaat_boleh_diklaim": ["Melembapkan"],
    "kata_terlarang": ["menyembuhkan"],
    "no_wa": "0812-3456-7890",
    "url_halaman": "https://contoh.id/promo",
}


def _patch(body, headers=None):
    return CLIENT.patch("/api/v1/profil", json=body, headers=headers)


def _confirm(headers=None):
    return CLIENT.post("/api/v1/profil/konfirmasi", headers=headers)


def _error(response) -> tuple[int, str]:
    return response.status_code, response.json()["error"]["kode"]


def _set_profile(room, content, source=None, confirmed=True):
    sql(
        "update profil set isi = cast(:i as jsonb), sumber = cast(:s as jsonb),"
        " status = :st, dikonfirmasi_oleh = :u,"
        " dikonfirmasi_pada = case when :ok then now() end"
        " where id = :id",
        i=json.dumps(content),
        s=json.dumps(source or {}),
        st="dikonfirmasi" if confirmed else "draf",
        u=room.users["owner"] if confirmed else None,
        ok=confirmed,
        id=room.profile,
    )


# ─── alur awal tanpa profil ───────────────────────────────────────────────────

def test_fill_in_two_steps_confirm_and_create_campaign(room):
    """Ruang baru tanpa profil: isi bertahap, tolak konfirmasi yang belum lengkap, konfirmasi, lalu buat campaign."""
    sql("delete from profil where perusahaan_id = :c", c=room.company)
    owner = room.headers["owner"]

    assert _error(_confirm(owner)) == (404, "PROFIL_TIDAK_DITEMUKAN")
    assert _confirm(owner).json()["error"]["pesan"] == CLIENT.get("/api/v1/profil", headers=owner).json()["error"]["pesan"]

    first = _patch({
        "nama": "Glow Contoh",
        "produk": [{"nama": "Serum 30 ml", "harga_normal": 129_000}],
        "pembeli_utama": "Perempuan 20-30 tahun",
    }, owner)
    assert first.status_code == 200
    first_body = first.json()
    assert first_body["versi"] == 1
    assert first_body["status"] == "draf"
    assert first_body["dikonfirmasi_oleh"] is None
    assert first_body["dikonfirmasi_pada"] is None

    second = _patch({"gaya_bahasa": "Ramah dan jelas"}, owner)
    assert second.status_code == 200
    assert second.json()["id"] == first_body["id"]
    assert second.json()["versi"] == 1

    incomplete = _confirm(owner)
    assert incomplete.status_code == 422
    assert incomplete.json() == {
        "error": {
            "kode": "PROFIL_BELUM_LENGKAP",
            "pesan": "Lengkapi batas diskon, manfaat yang boleh diklaim, kata terlarang, dan nomor WhatsApp sebelum mengonfirmasi profil",
            "rincian": ["batas_diskon_persen", "manfaat_boleh_diklaim", "kata_terlarang", "no_wa"],
        }
    }

    complete = _patch({
        "batas_diskon_persen": 20,
        "manfaat_boleh_diklaim": ["Melembapkan"],
        "kata_terlarang": ["menyembuhkan"],
        "no_wa": "0812-3456-7890",
    }, owner)
    assert complete.status_code == 200
    assert complete.json()["id"] == first_body["id"]

    confirmed = _confirm(owner)
    assert confirmed.status_code == 200
    confirmed_body = confirmed.json()
    assert confirmed_body["id"] == first_body["id"]
    assert confirmed_body["status"] == "dikonfirmasi"
    assert confirmed_body["dikonfirmasi_oleh"] == str(room.users["owner"])
    assert confirmed_body["dikonfirmasi_pada"] is not None

    campaign = CLIENT.post("/api/v1/campaign", json={"nama": "Promo Baru"}, headers=room.headers["kreatif"])
    assert campaign.status_code == 201
    brief_id = campaign.json()["brief_dikerjakan"]["id"]
    profile_id = sql("select profil_id from brief where id = :id", id=brief_id)[0].profil_id
    assert str(profile_id) == confirmed_body["id"]


def test_confirm_empty_profile_lists_all_required_in_order(room):
    """Draf kosong melaporkan seluruh field wajib dalam urutan dan label yang ditetapkan."""
    sql("delete from profil where perusahaan_id = :c", c=room.company)
    owner = room.headers["owner"]

    assert _patch({}, owner).status_code == 200
    response = _confirm(owner)
    assert response.status_code == 422
    assert response.json() == {
        "error": {
            "kode": "PROFIL_BELUM_LENGKAP",
            "pesan": (
                "Lengkapi nama perusahaan, produk, pembeli utama, gaya bahasa, "
                "batas diskon, manfaat yang boleh diklaim, kata terlarang, "
                "dan nomor WhatsApp sebelum mengonfirmasi profil"
            ),
            "rincian": [
                "nama",
                "produk",
                "pembeli_utama",
                "gaya_bahasa",
                "batas_diskon_persen",
                "manfaat_boleh_diklaim",
                "kata_terlarang",
                "no_wa",
            ],
        }
    }


# ─── draf terpisah dari profil terkonfirmasi ──────────────────────────────────

def test_draft_does_not_affect_campaigns_or_old_profile(room):
    """Perubahan pada profil terkonfirmasi membuat draf baru dan tidak memengaruhi campaign lama atau baru sebelum dikonfirmasi."""
    old_source = dict.fromkeys(_COMPLETE_PROFILE, "https://contoh.id")
    _set_profile(room, _COMPLETE_PROFILE, source=old_source, confirmed=True)
    old_row = sql("select * from profil where id = :id", id=room.profile)[0]

    owner, kreatif = room.headers["owner"], room.headers["kreatif"]
    draft = _patch({"batas_diskon_persen": 10}, owner)
    assert draft.status_code == 200
    draft_body = draft.json()
    assert draft_body["id"] != str(room.profile)
    assert draft_body["versi"] == 2
    assert draft_body["status"] == "draf"
    assert draft_body["isi"]["batas_diskon_persen"] == 10
    assert draft_body["isi"]["nama"] == _COMPLETE_PROFILE["nama"]

    # Campaign baru sebelum draf dikonfirmasi masih memakai profil v1.
    camp_before = CLIENT.post("/api/v1/campaign", json={"nama": "Sebelum"}, headers=kreatif)
    assert camp_before.status_code == 201
    brief_before = camp_before.json()["brief_dikerjakan"]["id"]
    assert sql("select profil_id from brief where id = :id", id=brief_before)[0].profil_id == room.profile

    confirmed = _confirm(owner)
    assert confirmed.status_code == 200
    assert confirmed.json()["id"] == draft_body["id"]
    assert confirmed.json()["status"] == "dikonfirmasi"

    # Campaign baru setelah konfirmasi memakai profil v2.
    camp_after = CLIENT.post("/api/v1/campaign", json={"nama": "Sesudah"}, headers=kreatif)
    assert camp_after.status_code == 201
    brief_after = camp_after.json()["brief_dikerjakan"]["id"]
    assert str(sql("select profil_id from brief where id = :id", id=brief_after)[0].profil_id) == draft_body["id"]

    # Brief lama tetap memakai v1 dan baris v1 tidak berubah sedikit pun.
    assert sql("select profil_id from brief where id = :id", id=room.brief)[0].profil_id == room.profile
    assert sql("select profil_id from brief where id = :id", id=brief_before)[0].profil_id == room.profile
    assert sql("select * from profil where id = :id", id=room.profile)[0] == old_row


# ─── perilaku PATCH, sumber, dan no-op ────────────────────────────────────────

def test_patch_twice_same_draft_and_noop_skips_version_and_log(room):
    """PATCH berulang menyunting draf yang sama; PATCH tanpa perubahan nyata tidak membuat versi atau log baru."""
    initial = {**_COMPLETE_PROFILE, "produk": [{"nama": "Serum 30 ml", "harga_normal": None}]}
    _set_profile(room, initial, source={"nama": "https://contoh.id", "produk": "https://contoh.id"}, confirmed=True)
    owner = room.headers["owner"]

    # Tidak ada perubahan nyata pada profil terkonfirmasi (termasuk harga_normal default null dan beda huruf besar).
    for payload in (
        {},
        {"nama": "  Glow Contoh  "},
        {"produk": [{"nama": "Serum 30 ml"}]},
        {"manfaat_boleh_diklaim": ["Melembapkan"]},
    ):
        response = _patch(payload, owner)
        assert response.status_code == 200
        assert response.json()["id"] == str(room.profile)
        assert response.json()["versi"] == 1
        assert response.json()["status"] == "dikonfirmasi"

    assert len(sql("select id from profil where perusahaan_id = :c", c=room.company)) == 1
    assert sql("select count(*) as n from log_aksi where perusahaan_id = :c", c=room.company)[0].n == 0

    first = _patch({"nama": "Glow Baru"}, owner)
    second = _patch({"gaya_bahasa": "Santai"}, owner)
    assert first.json()["id"] == second.json()["id"]
    assert second.json()["versi"] == 2
    assert len(sql("select id from profil where perusahaan_id = :c", c=room.company)) == 2
    assert sql("select count(*) as n from log_aksi where perusahaan_id = :c", c=room.company)[0].n == 2

    noop_draft = _patch({"gaya_bahasa": "  Santai "}, owner)
    assert noop_draft.status_code == 200
    assert noop_draft.json()["id"] == first.json()["id"]
    assert sql("select count(*) as n from log_aksi where perusahaan_id = :c", c=room.company)[0].n == 2


def test_source_tracking_for_changed_cleared_and_untouched_fields(room):
    """Sumber berubah jadi manual untuk field yang diubah, dihapus saat null, dan tetap untuk field lain."""
    source = {
        "nama": "https://contoh.id",
        "pembeli_utama": "https://contoh.id/tentang",
        "gaya_bahasa": "https://contoh.id/gaya",
        "url_halaman": "https://contoh.id",
    }
    _set_profile(room, _COMPLETE_PROFILE, source=source, confirmed=False)
    owner = room.headers["owner"]

    response = _patch({
        "nama": "  Glow Diubah  ",
        "url_halaman": None,
        "manfaat_boleh_diklaim": ["Melembapkan", " melembapkan ", "Cepat", "CEPAT"],
        "no_wa": "  +62 812-3456-7890  ",
    }, owner)
    assert response.status_code == 200
    body = response.json()
    assert body["isi"]["nama"] == "Glow Diubah"
    assert body["isi"]["url_halaman"] is None
    assert body["isi"]["manfaat_boleh_diklaim"] == ["Melembapkan", "Cepat"]
    assert body["isi"]["no_wa"] == "+62 812-3456-7890"
    assert body["sumber"] == {
        "nama": "manual",
        "pembeli_utama": "https://contoh.id/tentang",
        "gaya_bahasa": "https://contoh.id/gaya",
        "manfaat_boleh_diklaim": "manual",
        "no_wa": "manual",
    }


def test_lists_null_vs_empty_zero_percent_and_clear(room):
    """Daftar null dianggap belum dijawab, daftar kosong dan 0 persen sah, serta null mengosongkan field."""
    _set_profile(room, {
        **_COMPLETE_PROFILE,
        "produk": [],
        "batas_diskon_persen": 0,
        "manfaat_boleh_diklaim": None,
        "kata_terlarang": None,
        "url_halaman": "https://contoh.id/lama",
    }, confirmed=False)
    owner = room.headers["owner"]

    missing = _confirm(owner)
    assert missing.status_code == 422
    assert missing.json()["error"] == {
        "kode": "PROFIL_BELUM_LENGKAP",
        "pesan": "Lengkapi produk, manfaat yang boleh diklaim, dan kata terlarang sebelum mengonfirmasi profil",
        "rincian": ["produk", "manfaat_boleh_diklaim", "kata_terlarang"],
    }

    patched = _patch({
        "produk": [{"nama": "Sabun Wajah"}],
        "manfaat_boleh_diklaim": [],
        "kata_terlarang": [],
        "url_halaman": None,
    }, owner)
    assert patched.status_code == 200
    assert patched.json()["isi"]["url_halaman"] is None
    assert patched.json()["isi"]["produk"] == [{"nama": "Sabun Wajah", "harga_normal": None}]

    confirmed = _confirm(owner)
    assert confirmed.status_code == 200
    isi = confirmed.json()["isi"]
    assert isi["batas_diskon_persen"] == 0
    assert isi["manfaat_boleh_diklaim"] == []
    assert isi["kata_terlarang"] == []
    assert isi["url_halaman"] is None


# ─── validasi masukan ─────────────────────────────────────────────────────────

@pytest.mark.parametrize("payload", [
    pytest.param({"tidak_dikenal": "x"}, id="field-tidak-dikenal"),
    pytest.param({"produk": [{"nama": "Serum", "stok": 10}]}, id="field-produk-tidak-dikenal"),
    pytest.param({"nama": ""}, id="nama-kosong"),
    pytest.param({"nama": "   "}, id="nama-spasi"),
    pytest.param({"produk": [{"nama": "   "}]}, id="nama-produk-kosong"),
    pytest.param({"nama": "a" * 101}, id="nama-terlalu-panjang"),
    pytest.param({"pembeli_utama": "a" * 501}, id="pembeli-terlalu-panjang"),
    pytest.param({"gaya_bahasa": "a" * 501}, id="gaya-bahasa-terlalu-panjang"),
    pytest.param({"produk": [{"nama": "a" * 101}]}, id="nama-produk-terlalu-panjang"),
    pytest.param({"manfaat_boleh_diklaim": ["a" * 101]}, id="manfaat-terlalu-panjang"),
    pytest.param({"manfaat_boleh_diklaim": [f"m{i}" for i in range(31)]}, id="manfaat-31"),
    pytest.param({"kata_terlarang": [f"k{i}" for i in range(31)]}, id="kata-terlarang-31"),
    pytest.param({"kata_terlarang": ["sama"] * 31}, id="kata-terlarang-31-duplikat"),
    pytest.param({"produk": [{"nama": f"P{i}"} for i in range(21)]}, id="produk-21"),
    pytest.param({"produk": [{"nama": "Serum", "harga_normal": 0}]}, id="harga-nol"),
    pytest.param({"produk": [{"nama": "Serum", "harga_normal": 1_000_000_000_001}]}, id="harga-melebihi-batas"),
    pytest.param({"batas_diskon_persen": -1}, id="persen-negatif"),
    pytest.param({"batas_diskon_persen": 101}, id="persen-101"),
    pytest.param({"no_wa": "02112345"}, id="telepon-tidak-sah"),
    pytest.param({"no_wa": "628123"}, id="telepon-pendek"),
    pytest.param({"no_wa": "bukan-angka"}, id="telepon-huruf"),
    pytest.param({"url_halaman": "javascript:alert(1)"}, id="url-javascript"),
    pytest.param({"url_halaman": "http://contoh.id"}, id="url-http"),
    pytest.param({"url_halaman": "HTTPS://contoh.id"}, id="url-skema-kapital"),
    pytest.param({"url_halaman": "https://"}, id="url-tanpa-host"),
    pytest.param({"url_halaman": "https://contoh.id/" + "a" * 500}, id="url-terlalu-panjang"),
    pytest.param({"url_halaman": "https://contoh.id/ada spasi"}, id="url-spasi"),
    pytest.param({"nama": "Glow\0Contoh"}, id="nul-nama"),
    pytest.param({"produk": [{"nama": "Serum\0A"}]}, id="nul-produk"),
    pytest.param({"manfaat_boleh_diklaim": ["halus\0"]}, id="nul-manfaat"),
    pytest.param({"no_wa": "081234567890\0"}, id="nul-no-wa"),
    pytest.param({"url_halaman": "https://contoh.id/\0"}, id="nul-url"),
])
def test_invalid_inputs_return_422_and_change_nothing(room, payload):
    """Seluruh masukan tidak sah ditolak 422 ISI_TIDAK_SAH tanpa mengubah database atau log."""
    _set_profile(room, _COMPLETE_PROFILE, source={"nama": "https://contoh.id"}, confirmed=True)
    before_row = sql("select * from profil where id = :id", id=room.profile)[0]

    response = _patch(payload, room.headers["owner"])
    assert _error(response) == (422, "ISI_TIDAK_SAH")
    assert sql("select * from profil where perusahaan_id = :c", c=room.company) == [before_row]
    assert sql("select count(*) as n from log_aksi where perusahaan_id = :c", c=room.company)[0].n == 0


# ─── log, otorisasi, status, dan isolasi ──────────────────────────────────────

def test_log_rows_record_only_changed_fields_and_status(room):
    """Log perubahan hanya memuat field yang berubah beserta sebelum, sesudah, dan pelakunya."""
    _set_profile(room, _COMPLETE_PROFILE, confirmed=True)
    owner = room.headers["owner"]

    draft = _patch({"nama": "Glow V2", "batas_diskon_persen": 15}, owner).json()
    confirmed = _confirm(owner).json()
    assert confirmed["id"] == draft["id"]

    logs = sql("select * from log_aksi where perusahaan_id = :c order by id", c=room.company)
    assert [
        (row.aksi, row.objek, str(row.objek_id), str(row.pengguna_id), row.sebelum, row.sesudah)
        for row in logs
    ] == [
        (
            "ubah_profil",
            "profil",
            draft["id"],
            str(room.users["owner"]),
            {"nama": "Glow Contoh", "batas_diskon_persen": 25},
            {"nama": "Glow V2", "batas_diskon_persen": 15},
        ),
        (
            "konfirmasi_profil",
            "profil",
            draft["id"],
            str(room.users["owner"]),
            {"status": "draf"},
            {"status": "dikonfirmasi"},
        ),
    ]


def test_auth_and_double_confirm(room):
    """401 tanpa token, 403 untuk selain Owner, dan 409 saat mengonfirmasi profil yang sudah dikonfirmasi."""
    assert _error(_patch({"nama": "X"})) == (401, "TOKEN_TIDAK_SAH")
    assert _error(_confirm()) == (401, "TOKEN_TIDAK_SAH")

    for role in ("kreatif", "marketing", "sales"):
        headers = room.headers[role]
        assert _error(_patch({"nama": "X"}, headers)) == (403, "PERAN_TIDAK_BERHAK")
        assert _error(_confirm(headers)) == (403, "PERAN_TIDAK_BERHAK")

    _set_profile(room, _COMPLETE_PROFILE, confirmed=False)
    owner = room.headers["owner"]
    assert _confirm(owner).status_code == 200
    twice = _confirm(owner)
    assert _error(twice) == (409, "STATUS_TIDAK_SESUAI")
    assert twice.json()["error"]["pesan"] == "Profil ini sudah dikonfirmasi."


def test_two_rooms_isolated(make_room):
    """Perubahan dan konfirmasi profil di satu ruang tidak memengaruhi ruang lain."""
    room, other = make_room(), make_room()
    _set_profile(room, _COMPLETE_PROFILE, confirmed=True)
    _set_profile(other, {**_COMPLETE_PROFILE, "nama": "Ruang Lain"}, confirmed=True)
    other_before = sql("select * from profil where id = :id", id=other.profile)[0]

    assert _patch({"nama": "Berubah"}, room.headers["owner"]).status_code == 200
    assert _confirm(room.headers["owner"]).status_code == 200

    assert sql("select * from profil where perusahaan_id = :c", c=other.company) == [other_before]
    assert sql("select count(*) as n from log_aksi where perusahaan_id = :c", c=other.company)[0].n == 0


# ─── serentak ─────────────────────────────────────────────────────────────────

def test_concurrent_patches_create_single_draft_with_all_changes(room):
    """Empat PATCH serentak pada profil terkonfirmasi menghasilkan tepat satu draf baru berisi keempat perubahan."""
    _set_profile(room, _COMPLETE_PROFILE, confirmed=True)
    changes = [
        {"nama": "Glow Serentak"},
        {"pembeli_utama": "Mahasiswa"},
        {"gaya_bahasa": "Ringkas"},
        {"batas_diskon_persen": 12},
    ]
    barrier = threading.Barrier(len(changes), timeout=10)

    def send(payload):
        barrier.wait()
        return TestClient(app).patch("/api/v1/profil", json=payload, headers=room.headers["owner"])

    with ThreadPoolExecutor(max_workers=len(changes)) as executor:
        responses = [future.result(timeout=15) for future in [executor.submit(send, p) for p in changes]]

    assert [r.status_code for r in responses] == [200, 200, 200, 200]
    rows = sql("select * from profil where perusahaan_id = :c order by versi", c=room.company)
    assert len(rows) == 2
    assert rows[0].id == room.profile and rows[0].status == "dikonfirmasi"
    assert rows[0].isi["nama"] == "Glow Contoh"
    assert rows[1].versi == 2 and rows[1].status == "draf"
    assert rows[1].isi["nama"] == "Glow Serentak"
    assert rows[1].isi["pembeli_utama"] == "Mahasiswa"
    assert rows[1].isi["gaya_bahasa"] == "Ringkas"
    assert rows[1].isi["batas_diskon_persen"] == 12
