"""Tes murni (tanpa database) untuk aturan harga dan brief."""
from datetime import date

import pytest
from pydantic import ValidationError

from app.aturan.brief import BriefContent, empty_fields, find_problem
from app.aturan.harga import promo_price

# ─── promo_price ──────────────────────────────────────────────────────────────

@pytest.mark.parametrize("harga,diskon,hasil", [
    (129_000, 10, 116_100),
    (129_000, 15, 109_650),
    (500,       0,    500),          # diskon 0
    (500,     100,      0),          # diskon 100
    (  1,      50,      1),          # 0.5 → 1, tepat setengah ke atas
    (150,       1,    149),          # 148.5 → 149, contoh dari spesifikasi
])
def test_promo_price(harga, diskon, hasil):
    """promo_price menghasilkan harga promo dengan pembulatan tepat setengah ke atas."""
    assert promo_price(harga, diskon) == hasil


# ─── BriefContent & empty_fields ──────────────────────────────────────────────

_URUTAN_FIELD = [
    "nama_campaign", "tujuan", "audiens", "produk",
    "harga_normal", "diskon_persen", "diskon_sales_maks_persen", "kode_promo",
    "channel", "anggaran_rupiah", "tanggal_mulai", "tanggal_selesai",
    "target_reach", "target_klik_wa", "target_order",
]

_LENGKAP = BriefContent(
    nama_campaign="X", tujuan="X", audiens="X", produk="X",
    harga_normal=100_000, diskon_persen=10, diskon_sales_maks_persen=20,
    kode_promo="K", channel=["whatsapp"], anggaran_rupiah=1_000_000,
    tanggal_mulai=date(2025, 1, 1), tanggal_selesai=date(2025, 1, 31),
    target_reach=100, target_klik_wa=50, target_order=10,
)


def test_empty_fields_all_null():
    """BriefContent kosong mengembalikan semua 15 nama field, urutan sesuai model."""
    assert empty_fields(BriefContent()) == _URUTAN_FIELD


def test_empty_fields_complete():
    """Isi lengkap tidak ada field kosong."""
    assert empty_fields(_LENGKAP) == []


def test_empty_fields_zero_not_empty():
    """Angka 0 bukan kosong: anggaran=0 dan semua target=0 tetap dianggap terisi."""
    c = BriefContent(**{**_LENGKAP.model_dump(), "anggaran_rupiah": 0,
                        "target_reach": 0, "target_klik_wa": 0, "target_order": 0})
    assert empty_fields(c) == []


def test_empty_fields_whitespace_string():
    """String spasi dan string kosong dianggap kosong."""
    c = BriefContent(**{**_LENGKAP.model_dump(), "nama_campaign": "  ", "kode_promo": ""})
    assert empty_fields(c) == ["nama_campaign", "kode_promo"]


def test_empty_fields_empty_list():
    """List kosong dianggap kosong."""
    c = BriefContent(**{**_LENGKAP.model_dump(), "channel": []})
    assert empty_fields(c) == ["channel"]


def test_empty_fields_order():
    """Urutan mengikuti model, bukan urutan diatur di input."""
    c = BriefContent(**{**_LENGKAP.model_dump(), "tujuan": None, "nama_campaign": None})
    assert empty_fields(c) == ["nama_campaign", "tujuan"]


@pytest.mark.parametrize("field,nilai", [
    ("harga_normal", 0), ("diskon_persen", 101), ("diskon_sales_maks_persen", -1), ("target_order", -1),
])
def test_brief_content_rejects_out_of_range(field, nilai):
    """Angka di luar batas ditolak saat brief dibaca atau ditulis."""
    with pytest.raises(ValidationError):
        BriefContent(**{field: nilai})


# ─── find_problem ─────────────────────────────────────────────────────────────

def test_find_problem_none_when_ok():
    """Isi lengkap dan valid, batas cukup → tidak ada masalah."""
    assert find_problem(_LENGKAP, company_limit=25) is None


def test_find_problem_a_fires_before_b():
    """Isian kosong → masalah a sebelum masalah tanggal terbalik."""
    c = BriefContent(**{**_LENGKAP.model_dump(),
                        "nama_campaign": None, "tanggal_selesai": date(2024, 1, 1)})
    p = find_problem(c, company_limit=25)
    assert p.code == "BRIEF_BELUM_LENGKAP"
    assert "nama_campaign" in p.fields


def test_find_problem_a_all_fields():
    """Semua field kosong → fields berisi semua 15 nama field dalam urutan model."""
    p = find_problem(BriefContent(), company_limit=25)
    assert p.code == "BRIEF_BELUM_LENGKAP"
    assert p.fields == _URUTAN_FIELD


@pytest.mark.parametrize("n,pesan", [
    (1, "Lengkapi nama campaign sebelum meminta persetujuan"),
    (2, "Lengkapi nama campaign dan tujuan sebelum meminta persetujuan"),
    (3, "Lengkapi nama campaign, tujuan, dan audiens sebelum meminta persetujuan"),
])
def test_find_problem_a_label_format(n, pesan):
    """Format label: satu, dua (dan), tiga atau lebih (koma + dan sebelum terakhir)."""
    empty_names = _URUTAN_FIELD[:n]
    c = BriefContent(**{k: None for k in empty_names},
                     **{k: v for k, v in _LENGKAP.model_dump().items() if k not in empty_names})
    assert find_problem(c, company_limit=25).message == pesan


def test_find_problem_b_date_reversed():
    """tanggal_selesai < tanggal_mulai → BRIEF_TIDAK_SAH masalah b."""
    c = BriefContent(**{**_LENGKAP.model_dump(), "tanggal_selesai": date(2024, 12, 31)})
    p = find_problem(c, company_limit=25)
    assert p.code == "BRIEF_TIDAK_SAH"
    assert set(p.fields) == {"tanggal_mulai", "tanggal_selesai"}


def test_find_problem_b_same_date_ok():
    """tanggal_selesai == tanggal_mulai diizinkan (hari yang sama boleh)."""
    c = BriefContent(**{**_LENGKAP.model_dump(),
                        "tanggal_mulai": date(2025, 6, 1), "tanggal_selesai": date(2025, 6, 1)})
    assert find_problem(c, company_limit=25) is None


def test_find_problem_c_diskon_exceeds_sales():
    """diskon_persen > diskon_sales_maks_persen → masalah c."""
    c = BriefContent(**{**_LENGKAP.model_dump(), "diskon_persen": 25, "diskon_sales_maks_persen": 20})
    p = find_problem(c, company_limit=30)
    assert p.code == "BRIEF_TIDAK_SAH"
    assert set(p.fields) == {"diskon_persen", "diskon_sales_maks_persen"}


def test_find_problem_c_equal_ok():
    """diskon_persen == diskon_sales_maks_persen diizinkan (sama boleh)."""
    c = BriefContent(**{**_LENGKAP.model_dump(), "diskon_persen": 20, "diskon_sales_maks_persen": 20})
    assert find_problem(c, company_limit=25) is None


def test_find_problem_d_no_limit():
    """company_limit None → BRIEF_TIDAK_SAH masalah d, fields [batas_diskon_persen]."""
    p = find_problem(_LENGKAP, company_limit=None)
    assert p.code == "BRIEF_TIDAK_SAH"
    assert p.fields == ["batas_diskon_persen"]


def test_find_problem_e_exceeds_company():
    """diskon_sales_maks_persen > company_limit → masalah e, pesan menyebut nilai batas."""
    c = BriefContent(**{**_LENGKAP.model_dump(), "diskon_sales_maks_persen": 30})
    p = find_problem(c, company_limit=25)
    assert p.code == "BRIEF_TIDAK_SAH"
    assert p.fields == ["diskon_sales_maks_persen"]
    assert "25%" in p.message


def test_find_problem_e_equal_ok():
    """diskon_sales_maks_persen == company_limit diizinkan (sama boleh)."""
    c = BriefContent(**{**_LENGKAP.model_dump(), "diskon_sales_maks_persen": 25})
    assert find_problem(c, company_limit=25) is None
