"""Tes murni (tanpa database) untuk prompt dan validasi jawaban penyusunan tugas."""
import json

import pytest
from pydantic import ValidationError

from app.agen.susun_tugas import build_answer_schema, build_messages
from app.aturan.brief import BriefContent

SAMPLE_BRIEF = BriefContent(
    nama_campaign="Serum Januari",
    tujuan="Pelanggan lama membeli lagi",
    audiens="Perempuan 20-30 tahun",
    produk="Serum Contoh 30 ml",
    harga_normal=129_000,
    diskon_persen=10,
    diskon_sales_maks_persen=15,
    kode_promo="GLOW10",
    channel=["Instagram"],
    anggaran_rupiah=5_000_000,
    tanggal_mulai="2027-01-18",
    tanggal_selesai="2027-01-25",
    target_reach=20_000,
    target_klik_wa=300,
    target_order=60,
)

OK_MARKETING = [
    {"tahap": "tofu", "judul": "Tulis caption promo", "rincian": "Pakai diskon 10% dengan harga Rp116.100."}
]
OK_SALES = [
    {"tahap": "bofu", "judul": "Impor data order", "rincian": "Siapkan daftar pelanggan lama untuk dihubungi."}
]


def _all_keys(value):
    if isinstance(value, dict):
        for key, item in value.items():
            yield key
            yield from _all_keys(item)
    elif isinstance(value, list):
        for item in value:
            yield from _all_keys(item)


def test_schema_name():
    schema = build_answer_schema(SAMPLE_BRIEF)
    assert schema.__name__ == "TaskAnswer"


def test_build_messages_values_and_no_underscore_keys():
    messages = build_messages(SAMPLE_BRIEF)
    assert [m["role"] for m in messages] == ["system", "user"]

    system_text = messages[0]["content"]
    assert "Marketing" in system_text
    assert "Sales" in system_text
    assert "caption" in system_text
    assert "reach" in system_text
    assert "WhatsApp" in system_text
    assert "tofu" in system_text
    assert "mofu" in system_text
    assert "bofu" in system_text
    assert "data semata" in system_text

    payload = json.loads(messages[1]["content"])
    assert all("_" not in key for key in _all_keys(payload))
    assert payload == {
        "nama campaign": "Serum Januari",
        "tujuan": "Pelanggan lama membeli lagi",
        "audiens": "Perempuan 20-30 tahun",
        "produk": "Serum Contoh 30 ml",
        "harga normal": "Rp129.000",
        "diskon campaign": "10%",
        "harga setelah diskon campaign": "Rp116.100",
        "total diskon maksimal Sales": "15%",
        "harga terendah untuk Sales": "Rp109.650",
        "kode promo": "GLOW10",
        "channel": ["Instagram"],
        "anggaran": "Rp5.000.000",
        "tanggal mulai": "18 Januari 2027",
        "tanggal selesai": "25 Januari 2027",
        "target reach": 20_000,
        "target klik WhatsApp": 300,
        "target order": 60,
    }


@pytest.mark.parametrize("text", [
    "Siapkan 3 caption untuk Instagram.",
    "Hubungi 5 pelanggan lama yang sudah waktunya beli lagi.",
    "Jadwalkan tayang pada 18 Januari 2027 sampai 25 Januari 2027.",
    "Cantumkan harga normal Rp129.000 dan harga promo Rp116.100.",
    "Gunakan diskon 10% atau 10 persen dengan kode GLOW10.",
    "Jaga anggaran tetap Rp5.000.000 untuk target 20.000 reach.",
    "Kejar target 300 klik WhatsApp dan 60 order.",
    "Target reach 20000 dan anggaran 5.000.000.",
    "Harga normal Rp 129.000,00.",
])
def test_allowed_texts_for_both_roles(text):
    schema = build_answer_schema(SAMPLE_BRIEF)
    parsed = schema(
        marketing=[{"tahap": "tofu", "judul": "Tulis caption", "rincian": text}],
        sales=[{"tahap": "bofu", "judul": "Kirim pesan", "rincian": text}],
    )
    assert parsed.marketing[0].rincian == text
    assert parsed.sales[0].rincian == text


@pytest.mark.parametrize("text", [
    "Tawarkan diskon hingga 15% untuk pelanggan lama.",
    "Diskon maksimal 15 persen.",
    "Diskon maksimal 15 %.",
    "Boleh sampai harga terendah Rp109.650.",
    "Harga paling rendah Rp 109.650.",
    "Batas bawah harga adalah 109.650.",
])
def test_sales_limit_rejected_for_marketing_and_accepted_for_sales(text):
    schema = build_answer_schema(SAMPLE_BRIEF)
    with pytest.raises(ValidationError) as exc_info:
        schema(marketing=[{"tahap": "tofu", "judul": "Tulis caption", "rincian": text}], sales=OK_SALES)
    assert all(text not in err["msg"] for err in exc_info.value.errors())

    parsed = schema(marketing=OK_MARKETING, sales=[{"tahap": "bofu", "judul": "Kirim pesan", "rincian": text}])
    assert parsed.sales[0].rincian == text


@pytest.mark.parametrize("text", [
    "Diskon spesial 12% minggu ini.",
    "Diskon 12,5 % khusus member.",
    "Potongan 12 persen.",
    "Diskon 12.5% hari ini.",
    "Diskon 10,5% saja.",
    "Naikkan 1.000%.",
    "Harga spesial Rp99.000 saja.",
    "Bayar Rp 50 hari ini.",
    "Harga Rp50000.",
    "Harga Rp129.000,50.",
    "Harga Rp12,5.",
    "Anggaran Rp50rb.",
    "Anggaran Rp5 juta.",
    "Reach mencapai 14.200.",
    "Omzet 1.234.567.",
    "Cek target_reach sebelum unggah.",
    "Pakai kode_promo di caption.",
    "Gunakan kode GLOW_10.",
    "Teks rusak\x00di tengah.",
])
@pytest.mark.parametrize("role", ["marketing", "sales"])
def test_rejected_texts_in_judul_and_rincian(text, role):
    schema = build_answer_schema(SAMPLE_BRIEF)
    for field in ("judul", "rincian"):
        draft = {"tahap": "tofu" if role == "marketing" else "bofu", "judul": "Judul aman", "rincian": "Rincian aman."}
        draft[field] = text
        kwargs = {
            "marketing": [draft] if role == "marketing" else OK_MARKETING,
            "sales": [draft] if role == "sales" else OK_SALES,
        }
        with pytest.raises(ValidationError) as exc_info:
            schema(**kwargs)
        assert all(text not in err["msg"] for err in exc_info.value.errors())


def test_underscore_allowed_only_when_matching_promo_code_ignoring_case():
    brief = SAMPLE_BRIEF.model_copy(update={"kode_promo": "GLOW_10"})
    schema = build_answer_schema(brief)

    parsed = schema(
        marketing=[{"tahap": "tofu", "judul": "Tulis caption GLOW_10", "rincian": "Sebut kode glow_10 di akhir."}],
        sales=OK_SALES,
    )
    assert parsed.marketing[0].judul == "Tulis caption GLOW_10"

    for bad in ("GLOW_20", "GLOW_10_VIP", "kode_promo"):
        with pytest.raises(ValidationError) as exc_info:
            schema(
                marketing=[{"tahap": "tofu", "judul": "Tulis caption", "rincian": f"Pakai {bad}."}],
                sales=OK_SALES,
            )
        assert all(bad not in err["msg"] for err in exc_info.value.errors())


def test_required_roles_list_bounds_and_trimming():
    schema = build_answer_schema(SAMPLE_BRIEF)

    with pytest.raises(ValidationError):
        schema(marketing=OK_MARKETING)
    with pytest.raises(ValidationError):
        schema(sales=OK_SALES)
    with pytest.raises(ValidationError):
        schema(marketing=[], sales=OK_SALES)
    with pytest.raises(ValidationError):
        schema(marketing=OK_MARKETING, sales=[])
    with pytest.raises(ValidationError):
        schema(marketing=OK_MARKETING * 6, sales=OK_SALES)
    with pytest.raises(ValidationError):
        schema(marketing=OK_MARKETING, sales=OK_SALES * 6)

    parsed = schema(
        marketing=[{"tahap": "tofu", "judul": "  " + "a" * 100 + "  ", "rincian": "  " + "b" * 500 + "  "}],
        sales=OK_SALES,
    )
    assert len(parsed.marketing[0].judul) == 100
    assert len(parsed.marketing[0].rincian) == 500

    for bad_draft in (
        {"tahap": "tofu", "judul": "   ", "rincian": "Isi valid."},
        {"tahap": "tofu", "judul": "a" * 101, "rincian": "Isi valid."},
        {"tahap": "tofu", "judul": "Judul valid", "rincian": "   "},
        {"tahap": "tofu", "judul": "Judul valid", "rincian": "b" * 501},
    ):
        with pytest.raises(ValidationError):
            schema(marketing=[bad_draft], sales=OK_SALES)


@pytest.mark.parametrize("role", ["marketing", "sales"])
@pytest.mark.parametrize("bad_stage", [None, "", "atas", "TOFU", "MOFU", "BOFU", 123])
def test_invalid_and_missing_tahap(role, bad_stage):
    schema = build_answer_schema(SAMPLE_BRIEF)
    missing = {"judul": "Judul aman", "rincian": "Rincian aman."}
    invalid = {**missing, "tahap": bad_stage}
    for draft in (missing, invalid):
        kwargs = {
            "marketing": [draft] if role == "marketing" else OK_MARKETING,
            "sales": [draft] if role == "sales" else OK_SALES,
        }
        with pytest.raises(ValidationError):
            schema(**kwargs)


def test_marketing_requires_tofu_and_sales_requires_bofu():
    schema = build_answer_schema(SAMPLE_BRIEF)

    for stages in (("mofu",), ("bofu",), ("mofu", "bofu")):
        marketing = [
            {"tahap": stage, "judul": f"Judul unik marketing {stage}", "rincian": f"Rincian rahasia {stage}."}
            for stage in stages
        ]
        with pytest.raises(ValidationError) as exc_info:
            schema(marketing=marketing, sales=OK_SALES)
        assert all("Judul unik marketing" not in err["msg"] for err in exc_info.value.errors())
        assert all("Rincian rahasia" not in err["msg"] for err in exc_info.value.errors())

    for stages in (("tofu",), ("mofu",), ("tofu", "mofu")):
        sales = [
            {"tahap": stage, "judul": f"Judul unik sales {stage}", "rincian": f"Rincian rahasia {stage}."}
            for stage in stages
        ]
        with pytest.raises(ValidationError) as exc_info:
            schema(marketing=OK_MARKETING, sales=sales)
        assert all("Judul unik sales" not in err["msg"] for err in exc_info.value.errors())
        assert all("Rincian rahasia" not in err["msg"] for err in exc_info.value.errors())

    parsed = schema(
        marketing=[
            {"tahap": "mofu", "judul": "Buat tautan", "rincian": "Pasang tautan untuk klik WhatsApp."},
            {"tahap": "tofu", "judul": "Tulis caption", "rincian": "Gunakan diskon 10%."},
        ],
        sales=[
            {"tahap": "mofu", "judul": "Jawab chat", "rincian": "Tanggapi pertanyaan calon pembeli."},
            {"tahap": "bofu", "judul": "Impor order", "rincian": "Siapkan data pelanggan lama."},
        ],
    )
    assert [t.tahap for t in parsed.marketing] == ["mofu", "tofu"]
    assert [t.tahap for t in parsed.sales] == ["mofu", "bofu"]
