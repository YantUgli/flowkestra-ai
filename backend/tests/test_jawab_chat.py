"""Tes prompt dan pemeriksaan jawaban AI untuk chat Marketing dan Sales, tanpa database."""
import json
from datetime import date

import pytest
from pydantic import ValidationError

from app.agen.jawab_chat import ChatContext, build_answer_schema, build_messages
from app.agen.susun_brief import ChatLine
from app.aturan.brief import BriefContent
from app.aturan.profil import ProfileContent

TODAY = date(2026, 12, 31)

FULL_BRIEF = BriefContent.model_validate({
    "nama_campaign": "Serum Januari",
    "tujuan": "Pelanggan lama membeli lagi",
    "audiens": "Perempuan 20-30 tahun",
    "produk": "Serum Contoh 30 ml",
    "harga_normal": 129_000,
    "diskon_persen": 10,
    "diskon_sales_maks_persen": 15,
    "kode_promo": "GLOW10",
    "channel": ["Instagram"],
    "anggaran_rupiah": 5_000_000,
    "tanggal_mulai": "2027-01-18",
    "tanggal_selesai": "2027-01-25",
    "target_reach": 20_000,
    "target_klik_wa": 300,
    "target_order": 60,
})

FULL_PROFILE = ProfileContent.model_validate({
    "nama": "Klinik Contoh",
    "produk": [{"nama": "Serum Contoh 30 ml", "harga_normal": 129_000}],
    "pembeli_utama": "Perempuan muda",
    "gaya_bahasa": "Ramah dan singkat",
    "batas_diskon_persen": 25,
    "manfaat_boleh_diklaim": ["Melembapkan"],
    "kata_terlarang": ["memutihkan"],
    "no_wa": "6281234567890",
    "url_halaman": "https://contoh.id/promo_januari",
})


def _context(
    message="Berapa diskon maksimal?",
    *,
    role="sales",
    today=TODAY,
    profile=FULL_PROFILE,
    brief=FULL_BRIEF,
    chat=(),
):
    return ChatContext(
        role=role,
        today=today,
        profile=profile,
        brief=brief,
        chat=list(chat),
        new_message=message,
    )


def _all_keys(value):
    if isinstance(value, dict):
        for key, item in value.items():
            yield key
            yield from _all_keys(item)
    elif isinstance(value, list):
        for item in value:
            yield from _all_keys(item)


def _payload(context):
    messages = build_messages(context)
    assert [m["role"] for m in messages] == ["system", "user"]
    return json.loads(messages[1]["content"])


def test_full_payload_and_system_prompt():
    context = _context(
        "Berapa diskon maksimal?",
        chat=[ChatLine("pengguna", "Halo"), ChatLine("ai", "Ada yang bisa dibantu?")],
    )
    system, user = build_messages(context)
    payload = json.loads(user["content"])

    assert payload == {
        "peran penanya": "Sales",
        "tanggal hari ini": "31 Desember 2026",
        "brief yang disetujui": {
            "nama campaign": "Serum Januari",
            "tujuan": "Pelanggan lama membeli lagi",
            "audiens": "Perempuan 20-30 tahun",
            "produk": "Serum Contoh 30 ml",
            "harga normal": "Rp129.000",
            "diskon campaign": "10%",
            "total diskon maksimal Sales": "15%",
            "kode promo": "GLOW10",
            "channel": ["Instagram"],
            "anggaran": "Rp5.000.000",
            "tanggal mulai": "18 Januari 2027",
            "tanggal selesai": "25 Januari 2027",
            "target reach": "20.000",
            "target klik WhatsApp": "300",
            "target order": "60",
        },
        "hitungan sistem": {
            "harga setelah diskon campaign": "Rp116.100",
            "harga terendah yang boleh ditawarkan Sales": "Rp109.650",
            "lama campaign dalam hari": 8,
            "status campaign": "belum mulai, 18 hari lagi",
        },
        "profil perusahaan": {
            "nama": "Klinik Contoh",
            "produk": [{"nama": "Serum Contoh 30 ml", "harga normal": "Rp129.000"}],
            "pembeli utama": "Perempuan muda",
            "gaya bahasa": "Ramah dan singkat",
            "batas diskon perusahaan": "25%",
            "manfaat boleh diklaim": ["Melembapkan"],
            "kata terlarang": ["memutihkan"],
            "nomor WhatsApp": "6281234567890",
            "url halaman": "https://contoh.id/promo_januari",
        },
        "percakapan": [
            {"dari": "pengguna", "isi": "Halo"},
            {"dari": "ai", "isi": "Ada yang bisa dibantu?"},
        ],
        "pesan baru": "Berapa diskon maksimal?",
    }
    assert all("_" not in key for key in _all_keys(payload))
    assert _payload(_context(role="marketing"))["peran penanya"] == "Marketing"

    prompt = system["content"]
    assert "_" not in prompt
    for phrase in (
        "Kreatif", "Owner", "diskon campaign", "sudah termasuk",
        "pelanggan", "order", "tautan", "evaluasi", "data", "JSON",
    ):
        assert phrase in prompt


def test_empty_brief_and_profile_payload():
    profile = ProfileContent(manfaat_boleh_diklaim=[], kata_terlarang=[])
    payload = _payload(_context(role="marketing", profile=profile, brief=BriefContent()))

    assert payload == {
        "peran penanya": "Marketing",
        "tanggal hari ini": "31 Desember 2026",
        "brief yang disetujui": {
            "nama campaign": None,
            "tujuan": None,
            "audiens": None,
            "produk": None,
            "harga normal": None,
            "diskon campaign": None,
            "total diskon maksimal Sales": None,
            "kode promo": None,
            "channel": None,
            "anggaran": None,
            "tanggal mulai": None,
            "tanggal selesai": None,
            "target reach": None,
            "target klik WhatsApp": None,
            "target order": None,
        },
        "hitungan sistem": {
            "harga setelah diskon campaign": None,
            "harga terendah yang boleh ditawarkan Sales": None,
            "lama campaign dalam hari": None,
            "status campaign": None,
        },
        "profil perusahaan": {
            "nama": None,
            "produk": None,
            "pembeli utama": None,
            "gaya bahasa": None,
            "batas diskon perusahaan": None,
            "manfaat boleh diklaim": "tidak ada",
            "kata terlarang": "tidak ada",
            "nomor WhatsApp": None,
            "url halaman": None,
        },
        "percakapan": [],
        "pesan baru": "Berapa diskon maksimal?",
    }

    null_lists = _payload(_context(profile=ProfileContent(), brief=BriefContent()))["profil perusahaan"]
    assert null_lists["manfaat boleh diklaim"] is None
    assert null_lists["kata terlarang"] is None
    assert all("_" not in key for key in _all_keys(payload))


@pytest.mark.parametrize("today, start, end, days, status", [
    (date(2026, 12, 31), date(2027, 1, 18), date(2027, 1, 25), 8, "belum mulai, 18 hari lagi"),
    (date(2027, 1, 17), date(2027, 1, 18), date(2027, 1, 25), 8, "belum mulai, 1 hari lagi"),
    (date(2027, 1, 18), date(2027, 1, 18), date(2027, 1, 25), 8, "sedang berjalan, sisa 7 hari"),
    (date(2027, 1, 22), date(2027, 1, 18), date(2027, 1, 25), 8, "sedang berjalan, sisa 3 hari"),
    (date(2027, 1, 24), date(2027, 1, 18), date(2027, 1, 25), 8, "sedang berjalan, sisa 1 hari"),
    (date(2027, 1, 25), date(2027, 1, 18), date(2027, 1, 25), 8, "hari terakhir"),
    (date(2027, 1, 26), date(2027, 1, 18), date(2027, 1, 25), 8, "sudah selesai"),
    (date(2027, 1, 17), date(2027, 1, 18), date(2027, 1, 18), 1, "belum mulai, 1 hari lagi"),
    (date(2027, 1, 18), date(2027, 1, 18), date(2027, 1, 18), 1, "hari terakhir"),
    (date(2027, 1, 19), date(2027, 1, 18), date(2027, 1, 18), 1, "sudah selesai"),
    (date(2027, 1, 18), date(2027, 1, 25), date(2027, 1, 18), None, None),
    (date(2027, 1, 18), date(2027, 1, 18), None, None, None),
    (date(2027, 1, 18), None, date(2027, 1, 25), None, None),
])
def test_campaign_status_and_duration(today, start, end, days, status):
    brief = FULL_BRIEF.model_copy(update={"tanggal_mulai": start, "tanggal_selesai": end})
    calc = _payload(_context(today=today, brief=brief))["hitungan sistem"]
    assert calc["lama campaign dalam hari"] == days
    assert calc["status campaign"] == status


def test_schema_name_length_and_trimming():
    schema = build_answer_schema(_context())
    assert schema.__name__ == "ChatAnswer"
    parsed = schema(pesan="  " + "a" * 1500 + "  ")
    assert len(parsed.pesan) == 1500

    for bad in ("", "   ", "a" * 1501):
        with pytest.raises(ValidationError):
            schema(pesan=bad)


@pytest.mark.parametrize("text", [
    "Diskon campaign 10% dengan kode GLOW10.",
    "Harga promo Rp116.100, atau 116100, sama dengan 116,1 ribu.",
    "Setara juga dengan 116.1rb atau 116,1k.",
    "Harga normal Rp129.000, harga terendah Sales Rp109.650.",
    "Target reach 20.000, sama dengan 20rb, 20 ribu, atau 20k.",
    "Anggaran Rp5.000.000 atau 5 juta atau 5jt.",
    "Rentang diskon 10-15% sesuai brief.",
    "Mulai 18 Januari 2027 sampai 25 Januari 2027 selama 8 hari.",
    "Status: belum mulai, 18 hari lagi.",
    "Hubungi nomor 6281234567890.",
    "Lihat https://contoh.id/promo_januari atau PROMO_JANUARI.",
    "Kode GLOW10 atau glow10.",
    "Produk Serum Contoh 30ml.",
    "Produk Serum Contoh 30ML.",
    "Ada 2 hal:\n1. Pakai kode GLOW10.\n2. Maksimal 15%.",
    "Bisa dipakai 3 kali.",
    "Nilai 0 dan batas 10 hal.",
    "Informasi itu belum ada di brief. Kreatif bisa menambahkannya.",
])
def test_schema_accepts_valid_answers(text):
    schema = build_answer_schema(_context())
    assert schema(pesan=f"  {text}  ").pesan == text


@pytest.mark.parametrize("text", [
    "Pesan rusak\x00di tengah.",
    "Lihat bagian diskon_persen.",
    "Kode GLOW_10 belum ada.",
    "Link https://contoh.id/promo_februari.",
    "Link https://contoh.id/promo_j.",
    "Diskon maksimal 35%.",
    "Diskon 5%.",
    "Diskon 5 %.",
    "Diskon 5 persen.",
    "Diskon 0%.",
    "Diskon 5-15%.",
    "Diskon 5 sampai 15 persen.",
    "Diskon 10-40%.",
    "Harga 5-10rb.",
    "Harga Rp5.",
    "Harga Rp 5.",
    "Harga rp. 5.",
    "Harga 5rb.",
    "Harga 5 ribu.",
    "Harga 5k.",
    "Harga 6 juta.",
    "Harga 6jt.",
    "Harga 5 jutaan.",
    "Harga 5 ribuan.",
    "Harga Rp99.000.",
    "Harga 116 ribu.",
    "Harga 116,1 juta.",
    "Target 11.000.",
    "Ada 11 hal.",
    "Ada 05 hal.",
    "Mulai 18/01/2027.",
    "Mulai 18/1/2027.",
    "Mulai 18/02/2027.",
    "Mulai 2027-01-18.",
    "Mulai 2027-02-18.",
    "Mulai 18.01.2027.",
    "Pecahan 1/2.",
    "Pecahan ½.",
    "Nomor 1.50.000.",
    "Nilai 1.500.000,50.",
    "Angka 2 triliun.",
    "Nomor 6281234567891.",
    "Nomor 628123456789.",
    "Kode GLOW20.",
    "Kode GLOW10x.",
    "Kode GLOW10.000.",
    "Bonus x2.",
    "Beli 2x.",
    "Harga 10.000abc.",
    "Versi v1.5.",
    "Isi 50ml.",
    "Isi 30mlx.",
    "Isi 300ml.",
    "Diskon ４０％.",
    "Diskon 𝟒𝟎%.",
    "Diskon ٤٠%.",
    "Angka " + "9" * 400 + ".",
])
def test_schema_rejects_invalid_answers(text):
    schema = build_answer_schema(_context())
    with pytest.raises(ValidationError) as exc_info:
        schema(pesan=text)
    assert all(text not in err["msg"] for err in exc_info.value.errors(include_input=False))


@pytest.mark.parametrize("known_message, answer, ok", [
    ("Boleh diskon 12,5%?", "Diskon 12,5% belum ada di brief.", True),
    ("Boleh diskon 12,5%?", "Diskon 2,5% tidak ada di brief.", False),
    ("Boleh diskon 12,5%?", "Diskon 12,50% tidak ada di brief.", False),
    ("Cek angka 1.50.000.", "Angka 1.50.000 belum ada di brief.", True),
    ("Cek angka 1.50.000.", "Angka 1.50.001 belum ada di brief.", False),
    ("Pakai kode GLOW_10.", "Kode glow_10 belum ada di brief.", True),
    ("Pakai kode GLOW_10.", "Kode glow_1 belum ada di brief.", False),
    ("Produk 30ml.", "Ukuran 30ml tercantum.", True),
    ("Boleh diskon 40%?", "Batas diskon tetap 15%, bukan 40%.", True),
])
def test_known_from_new_message(known_message, answer, ok):
    schema = build_answer_schema(_context(known_message))
    if ok:
        assert schema(pesan=answer).pesan == answer
    else:
        with pytest.raises(ValidationError):
            schema(pesan=answer)


def test_earlier_user_lines_count_but_ai_lines_do_not():
    context = _context(
        "Ulangi lagi",
        chat=[
            ChatLine("pengguna", "Pelanggan tanya diskon 40% dan kode KODE77"),
            ChatLine("ai", "Diskon 55% pakai kode RAHASIA99 dan kolom nama_rahasia"),
        ],
    )
    schema = build_answer_schema(context)
    assert schema(pesan="Untuk 40% dan KODE77 tidak boleh, batasnya 15%.").pesan
    for bad in ("Diskonnya 55%.", "Pakai RAHASIA99.", "Lihat nama_rahasia."):
        with pytest.raises(ValidationError):
            schema(pesan=bad)
