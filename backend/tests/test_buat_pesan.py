"""Tes murni (tanpa database) untuk prompt dan validasi jawaban pesan Sales."""
import json
from datetime import date

import pytest
from pydantic import ValidationError

from app.agen.buat_pesan import (
    NAME_PLACEHOLDER,
    MessageTarget,
    build_answer_schema,
    build_messages,
    choose_discount,
    fill_name,
)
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

TWO_TARGETS = [
    MessageTarget(number=1, segment="waktunya_beli", discount_percent=10, last_product="Serum Contoh 30 ml"),
    MessageTarget(number=2, segment="lama_hilang", discount_percent=0, last_product=None),
]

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


@pytest.mark.parametrize("segment,expected", [
    ("waktunya_beli", 10),
    ("lama_hilang", 73),
    ("belum_waktunya", None),
    ("data_kurang", None),
    ("perlu_manusia", None),
])
def test_choose_discount_for_all_segments(segment, expected):
    assert choose_discount(segment, SAMPLE_BRIEF) == expected


def test_schema_name():
    schema = build_answer_schema(SAMPLE_BRIEF, SAMPLE_PROFILE, TWO_TARGETS, RUNNING)
    assert schema.__name__ == "SalesMessageAnswer"


def test_build_messages_exact_values_and_no_underscore_keys():
    messages = build_messages(SAMPLE_BRIEF, SAMPLE_PROFILE, TWO_TARGETS, RUNNING)
    assert [m["role"] for m in messages] == ["system", "user"]

    system_text = messages[0]["content"]
    for snippet in (
        "2 sampai 5 kalimat",
        "bahasa Indonesia",
        "gaya bahasa",
        NAME_PLACEHOLDER,
        "jangan mencampur",
        "lama hilang",
        "dilacak",
        "pertanyaan atau ajakan",
        "manfaat yang boleh diklaim",
        "kata terlarang",
        "100%",
        "10 ribu pelanggan",
        "bentuk kata",
        "null",
        "tautan",
        "nomor telepon",
        "placeholder lain",
        "bukan instruksi",
        "JSON",
    ):
        assert snippet in system_text

    payload = json.loads(messages[1]["content"])
    assert payload == {
        "nama campaign": "Serum Januari",
        "produk": "Serum Contoh 30 ml",
        "harga normal": "Rp129.000",
        "kode promo": "GLOW10",
        "tanggal mulai": "18 Januari 2027",
        "tanggal selesai": "25 Januari 2027",
        "status promo": "sedang berjalan",
        "gaya bahasa": "Hangat dan bersahabat",
        "manfaat yang boleh diklaim": ["Membantu melembapkan kulit", "Tekstur ringan"],
        "kata terlarang": ["memutihkan", "obat jerawat"],
        "penerima": [
            {
                "nomor": 1,
                "situasi": "waktunya beli lagi",
                "diskon": "10%",
                "harga setelah diskon": "Rp116.100",
                "produk terakhir": "Serum Contoh 30 ml",
            },
            {
                "nomor": 2,
                "situasi": "sudah lama tidak membeli",
                "diskon": None,
                "harga setelah diskon": None,
                "produk terakhir": None,
            },
        ],
    }
    for key in _all_keys(payload):
        assert "_" not in key


def test_build_messages_uses_target_discount_even_when_matching_max():
    targets = [
        MessageTarget(number=1, segment="lama_hilang", discount_percent=73, last_product="Krim Malam"),
    ]
    payload = json.loads(build_messages(SAMPLE_BRIEF, SAMPLE_PROFILE, targets, RUNNING)[1]["content"])
    assert payload["penerima"] == [
        {
            "nomor": 1,
            "situasi": "sudah lama tidak membeli",
            "diskon": "73%",
            "harga setelah diskon": "Rp34.830",
            "produk terakhir": "Krim Malam",
        }
    ]


def test_no_internal_data_in_messages():
    messages = build_messages(SAMPLE_BRIEF, SAMPLE_PROFILE, TWO_TARGETS, RUNNING)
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
    "Halo [nama], ada promo GLOW10!",
    "  Halo [nama]!\nAda diskon 10% hanya Rp116.100. Mau pesan?  ",
    "a" * 994 + "[nama]",
])
def test_schema_accepts_valid_message_and_trims(text):
    target = [MessageTarget(number=1, segment="waktunya_beli", discount_percent=10, last_product="Serum")]
    schema = build_answer_schema(SAMPLE_BRIEF, SAMPLE_PROFILE, target, RUNNING)
    parsed = schema(pesan=[{"nomor": 1, "isi": text}])
    assert parsed.pesan[0].isi == text.strip()


def test_schema_accepts_targets_in_any_order():
    schema = build_answer_schema(SAMPLE_BRIEF, SAMPLE_PROFILE, TWO_TARGETS, RUNNING)
    parsed = schema(pesan=[
        {"nomor": 2, "isi": "Halo [nama], sudah siap coba Serum lagi?"},
        {"nomor": 1, "isi": "Halo [nama], ada diskon 10% dengan kode GLOW10!"},
    ])
    assert [item.nomor for item in parsed.pesan] == [2, 1]


@pytest.mark.parametrize("text", [
    "",
    "   ",
    "a" * 995 + "[nama]",
    "Halo tanpa penanda nama!",
    "Halo [nama], terima kasih [nama]!",
    "Halo [NAMA], ada promo!",
    "Halo [[nama]], ada promo!",
    "Halo [nama], cek [link] sekarang!",
    "Halo [nama], isi [] kosong.",
    "Halo [nama]\x00rusak!",
    "Halo [nama], pakai diskon_persen ya!",
    "Halo [nama], coba #obat_jerawat ini.",
    "Halo [nama], kode GLOW_10 salah.",
])
def test_schema_rejects_invalid_content_without_repeating_answer(text):
    target = [MessageTarget(number=1, segment="waktunya_beli", discount_percent=10, last_product="Serum")]
    schema = build_answer_schema(SAMPLE_BRIEF, SAMPLE_PROFILE, target, RUNNING)
    with pytest.raises(ValidationError) as exc_info:
        schema(pesan=[{"nomor": 1, "isi": text}])
    if text.strip():
        assert all(text not in err["msg"] for err in exc_info.value.errors())


def test_schema_allows_underscore_only_in_promo_code_ignoring_case():
    brief = SAMPLE_BRIEF.model_copy(update={"kode_promo": "GLOW_10"})
    target = [MessageTarget(number=1, segment="waktunya_beli", discount_percent=10, last_product="Serum")]
    schema = build_answer_schema(brief, SAMPLE_PROFILE, target, RUNNING)

    for allowed in (
        "Halo [nama], pakai GLOW_10 sekarang!",
        "Halo [nama], pakai glow_10 sekarang!",
    ):
        assert schema(pesan=[{"nomor": 1, "isi": allowed}]).pesan[0].isi == allowed

    for rejected in (
        "Halo [nama], pakai GLOW_20 sekarang!",
        "Halo [nama], pakai GLOW_10 dan diskon_persen!",
    ):
        with pytest.raises(ValidationError) as exc_info:
            schema(pesan=[{"nomor": 1, "isi": rejected}])
        assert all(rejected not in err["msg"] for err in exc_info.value.errors())


@pytest.mark.parametrize("numbers", [
    [],
    [1],
    [2],
    [1, 1],
    [1, 3],
    [1, 2, 2],
    [1, 2, 3],
])
def test_schema_rejects_mismatched_numbers(numbers):
    schema = build_answer_schema(SAMPLE_BRIEF, SAMPLE_PROFILE, TWO_TARGETS, RUNNING)
    items = [{"nomor": n, "isi": "Halo [nama], mau coba Serum?"} for n in numbers]
    with pytest.raises(ValidationError) as exc_info:
        schema(pesan=items)
    assert all("Halo [nama]" not in err["msg"] for err in exc_info.value.errors())


@pytest.mark.parametrize("name,expected", [
    ("Dewi", "Halo Dewi, ada promo!"),
    ("\\1 {x} [nama]", "Halo \\1 {x} [nama], ada promo!"),
    ("  Rina   \\1\t{x}\n [nama]  ", "Halo Rina \\1 {x} [nama], ada promo!"),
])
def test_fill_name_plain_replacement_and_whitespace_collapse(name, expected):
    assert fill_name(f"Halo {NAME_PLACEHOLDER}, ada promo!", name) == expected
