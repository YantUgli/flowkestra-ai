"""Tes murni untuk aturan isi caption dan pesan buatan AI."""
from datetime import date

import pytest

from app.agen.isi_promosi import check_promotion, promo_status
from app.aturan.brief import BriefContent
from app.aturan.profil import ProfileContent

BRIEF = BriefContent(
    nama_campaign="Serum Januari", tujuan="Pelanggan lama membeli lagi", produk="Serum Contoh 30 ml",
    tanggal_mulai=date(2027, 1, 18), tanggal_selesai=date(2027, 1, 25),
)
PROFILE = ProfileContent(manfaat_boleh_diklaim=["membantu melembapkan kulit"])
BEFORE, RUNNING = date(2027, 1, 17), date(2027, 1, 18)


def _accepted(text, today=RUNNING, brief=BRIEF, profile=PROFILE):
    try:
        check_promotion(text, brief, profile, today)
    except ValueError as error:
        assert text not in str(error)
        return False
    return True


@pytest.mark.parametrize("today, expected", [
    (date(2027, 1, 17), "belum mulai"), (date(2027, 1, 18), "sedang berjalan"),
    (date(2027, 1, 25), "sedang berjalan"), (date(2027, 1, 26), "sudah selesai"),
])
def test_promo_status(today, expected):
    assert promo_status(BRIEF, today) == expected


def test_status_without_dates():
    assert promo_status(BriefContent(), BEFORE) == "sedang berjalan"


@pytest.mark.parametrize("text, ok", [
    ("Mulai 18 Januari 2027 ada diskon 10%.", True),
    ("Diskon 10% pada 18-25 Januari 2027.", True),
    ("Catat tanggal 18 ya, Kak!", True),
    ("Diskon 10% sampai 25 Januari 2027.", False),
    ("Diskon 10% buat Kakak!", False),
    ("Diskon 10% mulai 18 Februari 2027.", False),
    ("Sekarang ada diskon 10%, berlaku 18 Januari 2027 sampai 25 Januari 2027.", False),
    ("Mulai 18 Januari 2027. Mau saya bantu pesankan SEKARANG?", False),
    ("Hari  ini ada promo 18 Januari 2027.", False),
    ("Saat ini promo 18 Januari 2027.", False),
    ("Serum sedang ada promo mulai 18 Januari 2027.", False),
    ("Serum lagi promo mulai 18 Januari 2027.", False),
    ("Serum kini diskon 10% mulai 18 Januari 2027.", False),
    ("Kami sedang menyiapkan promo untuk 18 Januari 2027.", True),
    ("Yuk pesan lagi, promo mulai 18 Januari 2027.", True),
])
def test_before_start(text, ok):
    assert _accepted(text, BEFORE) is ok


def test_running_promo_may_say_now():
    assert _accepted("Sekarang ada diskon 10%!")


@pytest.mark.parametrize("text", [
    "Stok terbatas, yuk pesan!", "Selama persediaan masih ada.", "#StokTerbatas", "Stok Serum Contoh sudah tersedia lagi.",
    "Pesan sebelum kehabisan stok!", "Gratis ongkir!", "Bebas ongkos kirim.",
    "Serum terlaris kami.", "Produk best seller!", "Best-seller kami.",
])
def test_claims_outside_the_data(text):
    assert not _accepted(text)


@pytest.mark.parametrize("text", ["Sudah saatnya stok serum lagi, Kak!", "Yuk, stok Serum Contoh 30 ml di rumah."])
def test_restocking_is_not_a_stock_claim(text):
    assert _accepted(text)


def test_claims_written_by_the_business_are_allowed():
    brief = BRIEF.model_copy(update={"tujuan": "Menjual edisi khusus, stok terbatas"})
    profile = ProfileContent(manfaat_boleh_diklaim=["gratis ongkir se-Bogor"])
    assert _accepted("Stok terbatas dan gratis ongkir!", brief=brief, profile=profile)


def test_campaign_name_may_contain_now():
    brief = BRIEF.model_copy(update={"nama_campaign": "Cantik Sekarang"})
    assert _accepted("Cantik Sekarang mulai 18 Januari 2027.", BEFORE, brief)
