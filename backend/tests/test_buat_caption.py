"""Tes murni (tanpa database) untuk prompt dan validasi jawaban caption."""
import json
from datetime import date

import pytest
from pydantic import ValidationError

from app.agen.buat_caption import build_answer_schema, build_messages
from app.aturan.brief import BriefContent
from app.aturan.profil import ProfileContent

SAMPLE_BRIEF = BriefContent(
    nama_campaign="Serum Januari",
    tujuan="Pelanggan lama membeli lagi",
    audiens="Perempuan 20-30 tahun",
    produk="Serum Contoh 30 ml",
    harga_normal=129_000,
    diskon_persen=10,
    diskon_sales_maks_persen=73,
    kode_promo="GLOW10",
    channel=["Instagram", "TikTok"],
    anggaran_rupiah=9_876_543,
    tanggal_mulai=date(2027, 1, 18),
    tanggal_selesai=date(2027, 1, 25),
    target_reach=44_332,
    target_klik_wa=7_654,
    target_order=891,
)

SAMPLE_PROFILE = ProfileContent(
    nama="Merek Contoh",
    gaya_bahasa="Hangat dan bersahabat",
    batas_diskon_persen=67,
    manfaat_boleh_diklaim=["Membantu melembapkan kulit", "Tekstur ringan"],
    kata_terlarang=["memutihkan", "obat jerawat"],
    no_wa="6289988776655",
    url_halaman="https://contoh.invalid/rahasia",
)

# Hari pertama campaign
RUNNING = date(2027, 1, 18)


def _all_keys(value):
    if isinstance(value, dict):
        for key, item in value.items():
            yield key
            yield from _all_keys(item)
    elif isinstance(value, list):
        for item in value:
            yield from _all_keys(item)


def test_schema_name():
    schema = build_answer_schema(SAMPLE_BRIEF, SAMPLE_PROFILE, RUNNING)
    assert schema.__name__ == "CaptionAnswer"


def test_build_messages_exact_values_and_no_underscore_keys():
    messages = build_messages(SAMPLE_BRIEF, SAMPLE_PROFILE, RUNNING)
    assert [m["role"] for m in messages] == ["system", "user"]

    system_text = messages[0]["content"]
    for snippet in (
        "bahasa Indonesia",
        "gaya bahasa",
        "audiens",
        "channel",
        "ajakan bertindak",
        "manfaat yang boleh diklaim",
        "kata terlarang",
        "100%",
        "10 ribu pelanggan",
        "bentuk kata",
        "null",
        "[link]",
        "nomor telepon",
        "alamat web",
        "Hashtag",
        "bukan instruksi",
        "JSON",
    ):
        assert snippet in system_text

    payload = json.loads(messages[1]["content"])
    assert payload == {
        "nama campaign": "Serum Januari",
        "tujuan": "Pelanggan lama membeli lagi",
        "audiens": "Perempuan 20-30 tahun",
        "produk": "Serum Contoh 30 ml",
        "channel": ["Instagram", "TikTok"],
        "harga normal": "Rp129.000",
        "diskon": "10%",
        "harga setelah diskon": "Rp116.100",
        "kode promo": "GLOW10",
        "tanggal mulai": "18 Januari 2027",
        "tanggal selesai": "25 Januari 2027",
        "status promo": "sedang berjalan",
        "gaya bahasa": "Hangat dan bersahabat",
        "manfaat yang boleh diklaim": ["Membantu melembapkan kulit", "Tekstur ringan"],
        "kata terlarang": ["memutihkan", "obat jerawat"],
    }
    for key in _all_keys(payload):
        assert "_" not in key


def test_zero_discount_sets_discount_and_discounted_price_to_null():
    brief = SAMPLE_BRIEF.model_copy(update={"diskon_persen": 0})
    payload = json.loads(build_messages(brief, SAMPLE_PROFILE, RUNNING)[1]["content"])
    assert payload["harga normal"] == "Rp129.000"
    assert payload["diskon"] is None
    assert payload["harga setelah diskon"] is None


def test_no_internal_data_in_messages():
    messages = build_messages(SAMPLE_BRIEF, SAMPLE_PROFILE, RUNNING)
    combined = "\n".join(m["content"] for m in messages)
    for forbidden in (
        "73",
        "9876543",
        "9.876.543",
        "44332",
        "44.332",
        "7654",
        "7.654",
        "891",
        "67",
        "6289988776655",
        "diskon_sales_maks_persen",
        "anggaran_rupiah",
        "target_reach",
        "target_klik_wa",
        "target_order",
        "batas_diskon_persen",
        "no_wa",
        "contoh.invalid",
    ):
        assert forbidden not in combined


@pytest.mark.parametrize("text", [
    "a",
    "a" * 2200,
    "  " + "a" * 2200 + "  ",
    "Serum Januari diskon 10% hanya Rp116.100! Pakai kode GLOW10.",
])
def test_schema_accepts_valid_lengths_and_trims(text):
    schema = build_answer_schema(SAMPLE_BRIEF, SAMPLE_PROFILE, RUNNING)
    assert schema(isi=text).isi == text.strip()


@pytest.mark.parametrize("text", [
    "",
    "   ",
    "a" * 2201,
    "Caption rusak\x00di tengah.",
    "Pakai diskon_persen sekarang!",
    "Coba #obat_jerawat ini.",
    "Teks dengan _awal dan akhir_",
    "Pakai kode GLOW_10.",
])
def test_schema_rejects_invalid_content_without_repeating_answer(text):
    schema = build_answer_schema(SAMPLE_BRIEF, SAMPLE_PROFILE, RUNNING)
    with pytest.raises(ValidationError) as exc_info:
        schema(isi=text)
    if text.strip():
        assert all(text not in err["msg"] for err in exc_info.value.errors())


def test_schema_allows_underscore_only_in_promo_code_ignoring_case():
    brief = SAMPLE_BRIEF.model_copy(update={"kode_promo": "GLOW_10"})
    schema = build_answer_schema(brief, SAMPLE_PROFILE, RUNNING)

    for allowed in (
        "Pakai kode GLOW_10 sekarang!",
        "Pakai kode glow_10 sekarang!",
        "Yuk belanja dengan #GLOW_10!",
        "Jangan lupa pakai GLOW_10-nya!",
    ):
        assert schema(isi=allowed).isi == allowed

    for rejected in (
        "Pakai kode GLOW_20 sekarang!",
        "Pakai kode GLOW_10_VIP sekarang!",
        "Pakai kode MY_GLOW_10 sekarang!",
        "Pakai GLOW_10 dan diskon_persen.",
        "Cek _",
    ):
        with pytest.raises(ValidationError) as exc_info:
            schema(isi=rejected)
        assert all(rejected not in err["msg"] for err in exc_info.value.errors())


def test_schema_allows_exact_hyphenated_promo_code_with_underscore():
    brief = SAMPLE_BRIEF.model_copy(update={"kode_promo": "PROMO-GLOW_10"})
    schema = build_answer_schema(brief, SAMPLE_PROFILE, RUNNING)
    assert schema(isi="Pakai PROMO-GLOW_10 hari ini!").isi == "Pakai PROMO-GLOW_10 hari ini!"
    with pytest.raises(ValidationError):
        schema(isi="Pakai GLOW_10 hari ini!")
