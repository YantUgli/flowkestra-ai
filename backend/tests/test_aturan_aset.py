"""Tes pemeriksaan aset terhadap brief (P-01 sampai P-08), tanpa database."""
import pytest

from app.aturan.aset import check_asset
from app.aturan.brief import BriefContent

BRIEF = BriefContent(
    harga_normal=129_000, diskon_persen=10, diskon_sales_maks_persen=15, kode_promo="GLOW10",
    tanggal_mulai="2027-01-18", tanggal_selesai="2027-01-25",
)
FORBIDDEN = ["menyembuhkan", " obat ", "paling  ampuh", " "]


def _check(content, kind="caption", discount=10, brief=BRIEF, active=True, allowed=True):
    return check_asset(kind, content, discount, brief, FORBIDDEN, brief_is_active=active,
                       recipient_allows_contact=allowed)


def _codes(content, **options) -> list[str]:
    return [v.aturan for v in _check(content, **options)]


def _messages(content, **options) -> list[str]:
    return [v.pesan for v in _check(content, **options)]


@pytest.mark.parametrize("content", [
    "Kulit kusam? Serum Contoh 30 ml siap menemani harimu.",
    "Diskon 10% pakai kode GLOW10, 18-25 Januari 2027. Dari Rp129.000 jadi Rp116.100!",
    "DISKON 10 PERSEN! KODE: glow10",
    "Harga 129rb, cukup bayar 116,1rb sampai 25 Jan",
    "Rp. 129.000,- → Rp116.100,00",
    "Halo sobat glowing, chat kami di 6281234567890 atau 0812-3456-7890, layanan 24/7",
    "Serum Januari 30 ml dengan SPF50, pakai 2 kali dalam 24 jam",
    "Promo khusus minggu ini, link di bio. Kode ada di profil ya, sampai jumpa di 2027",
    "Rp129.000 - 10% = Rp116.100, pakai kode GLOW10-nya ya. Biar kulit makin GLOW",
    "Diskon 10%, kode GLOW10 - 18 Januari 2027",
    "KODE PROMO UNTUK KAMU: GLOW10 - 129rb",
    "Pakai kode GLOW10 untuk serum SPF50. Tanya? Hubungi hanya 0812-3456-7890",
    "",
])
def test_correct_caption_passes(content):
    assert _check(content) == []


def test_demo_scenario():
    """Skenario demo: caption diskon 20% ditahan, lalu lolos setelah diperbaiki menjadi 10%."""
    content = "Diskon {}% khusus minggu ini! Pakai kode GLOW10"
    assert [v.model_dump() for v in _check(content.format(20), discount=20)] == [
        {"aturan": "P-01", "pesan": "Diskon 20% tidak sama dengan diskon campaign 10%"}]
    assert _check(content.format(10), discount=10) == []


@pytest.mark.parametrize("kind, discount, message", [
    ("caption", 9, "Diskon 9% tidak sama dengan diskon campaign 10%"),
    ("caption", 15, "Diskon 15% tidak sama dengan diskon campaign 10%"),
    ("pesan", 0, None),
    ("pesan", 15, None),
    ("pesan", 16, "Diskon 16% melebihi total diskon maksimal Sales 15%"),
])
def test_p01_discount(kind, discount, message):
    assert _messages("Halo Dewi", kind=kind, discount=discount) == ([message] if message else [])


@pytest.mark.parametrize("content, numbers", [
    ("Diskon 20%", ["20"]),
    ("hemat 20 persen", ["20"]),
    ("Diskon 12,5%", ["12,5"]),
    ("Diskon 10-20%", ["20"]),
    ("Diskon 5 sampai 10%", ["5"]),
    ("Diskon 5 s.d. 20 persen", ["5", "20"]),
    ("Diskon 𝟮𝟬％", ["20"]),              # huruf tebal Unicode
    ("Diskon 2\u200b0%", ["20"]),          # karakter tak terlihat di tengah angka
    ("Diskon 10%, eh 20%, ya 20%", ["20"]),
])
def test_p02_wrong_percentage(content, numbers):
    assert _messages(content) == [f"Angka {n}% di teks tidak sama dengan diskon aset 10%" for n in numbers]


@pytest.mark.parametrize("content", [
    "Diskon dua puluh persen", "Diskon besar-besaran!", "Ada potongan khusus", "Setengah harga hari ini",
    "Diskon 10% dan tambahan lima persen", "Diskonnya gede", "Diskon 20 untuk semua",
])
def test_p02_unreadable_discount(content):
    assert _messages(content) == ["Diskon disebut tanpa angka persen yang terbaca"]


@pytest.mark.parametrize("content, price", [
    ("Cuma Rp99.000", "Rp99.000"),
    ("cuma rp 99000", "Rp99.000"),
    ("IDR 99,000 saja", "Rp99.000"),
    ("Rp99.000,00", "Rp99.000"),
    ("99rb aja", "Rp99.000"),
    ("99 ribu aja", "Rp99.000"),
    ("mulai 99k", "Rp99.000"),
    ("116,5rb", "Rp116.500"),
    ("paket 1,2 juta", "Rp1.200.000"),
    ("sekarang 99.000", "Rp99.000"),
    ("harganya 99000", "Rp99.000"),
    ("99000 rupiah", "Rp99.000"),
    ("99000 saja", "Rp99.000"),
    ("harga promo: 99000", "Rp99.000"),
    ("99-129rb", "Rp99.000"),
    ("Rp99.000-129.000", "Rp99.000"),
    ("Rp109.650", "Rp109.650"),            # harga untuk diskon 15%, bukan 10%
])
def test_p03_wrong_price(content, price):
    assert _messages(content) == [f"Harga {price} bukan harga normal Rp129.000 atau harga setelah diskon Rp116.100"]


def test_p03_uses_asset_discount():
    """Pesan Sales berdiskon 15% memakai harga 15%, bukan harga campaign."""
    assert _codes("Untuk Kak Dewi Rp109.650 (diskon 15%)", kind="pesan", discount=15) == []
    assert _codes("Untuk Kak Dewi Rp116.100", kind="pesan", discount=15) == ["P-03"]


@pytest.mark.parametrize("content, code", [
    ("Pakai kode GLOW20", "GLOW20"),
    ("kode promo: glow20", "glow20"),
    ("Kode voucher kamu: HEMAT50", "HEMAT50"),
    ("kode voucher kamu: hemat50", "hemat50"),
    ("Pakai kode MERDEKA", "MERDEKA"),
    ("Langsung ketik GLOW20 di kasir", "GLOW20"),
    ("Pakai kode GLOW10, atau GLOW15 untuk member", "GLOW15"),
    ("Pakai kode GLOW10-VIP", "GLOW10-VIP"),
    ("Pakai kode glow 20", "glow"),
])
def test_p04_wrong_code(content, code):
    assert _messages(content) == [f"Kode {code} tidak sama dengan kode promo GLOW10"]


@pytest.mark.parametrize("content, dates", [
    ("Mulai 20 Januari 2027", ["20 Januari 2027"]),
    ("Mulai 20 Jan", ["20 Jan"]),
    ("Berlaku 18 Januari 2026", ["18 Januari 2026"]),
    ("Berlaku 18 Februari", ["18 Februari"]),
    ("Berlaku 31 Februari", ["31 Februari"]),
    ("s.d. 25/2", ["25/2"]),
    ("Promo 18/1-26/1", ["26/1"]),
    ("s.d. 26/01/2027", ["26/01/2027"]),
    ("s.d. 26-01-27", ["26-01-27"]),
    ("s.d. 2027-01-26", ["2027-01-26"]),
    ("s.d. 26.01.2027", ["26.01.2027"]),
    ("sampai tanggal 26", ["tanggal 26"]),
    ("sampai tanggal 26 Januari", ["26 Januari"]),
    ("sampai tgl. 26 ya", ["tgl. 26"]),
])
def test_p05_wrong_date(content, dates):
    assert _messages(content) == [
        f'Tanggal "{d}" bukan tanggal mulai atau selesai campaign (18 Januari 2027 dan 25 Januari 2027)' for d in dates]


@pytest.mark.parametrize("content, wrong_day", [
    ("18-26 Januari 2027", "26 Januari"), ("20–25 Jan", "20 Jan"), ("20 sampai 25 Januari", "20 Januari"),
    ("20 s.d. 25 Januari", "20 Januari"),
])
def test_p05_range(content, wrong_day):
    messages = _messages(content)
    assert len(messages) == 1 and messages[0].startswith(f'Tanggal "{wrong_day}')


@pytest.mark.parametrize("content", [
    "18/1", "25/01/2027", "18-01-27", "2027-01-25", "18.01.2027", "tanggal 18", "tgl 25", "18 s.d. 25 Januari",
    "18 january - 25 january 2027",
])
def test_p05_correct_date(content):
    assert _check(content) == []


@pytest.mark.parametrize("content, words", [
    ("Serum ini MENYEMBUHKAN jerawat", ["menyembuhkan"]),
    ("#obat_jerawat", ["obat"]),
    ("Serum paling\nampuh, bukan obat", ["obat", "paling  ampuh"]),
    ("Obatnya kulit kusam", ["obat"]),
    ("Sobat glowing, sudah terobati? Obati", []),
])
def test_p06_forbidden_words(content, words):
    assert _messages(content) == [f'Kata "{w}" tidak boleh dipakai' for w in words]


@pytest.mark.parametrize("kind, allowed, codes", [
    ("pesan", True, []), ("pesan", False, ["P-07"]), ("pesan", None, ["P-07"]), ("caption", None, []),
])
def test_p07_consent(kind, allowed, codes):
    """Izin yang tidak diketahui dianggap tidak mengizinkan."""
    assert _codes("Halo Dewi", kind=kind, allowed=allowed) == codes


def test_p08_inactive_brief():
    assert _messages("Halo", active=False) == ["Brief yang menjadi acuan bukan versi aktif"]


def test_all_rules_in_order():
    content = "Obat ampuh! Diskon 30%, cuma Rp50.000 pakai kode GLOW30 sampai 30 Januari"
    codes = _codes(content, kind="pesan", discount=20, active=False, allowed=False)
    assert codes == [f"P-0{n}" for n in range(1, 9)]


def test_incomplete_brief_holds():
    """Isian brief yang kosong menahan aset, bukan membuat pemeriksaan gagal."""
    codes = _codes("Diskon 10%, Rp129.000, kode GLOW10, 18 Januari", brief=BriefContent())
    assert codes == ["P-01", "P-03", "P-04", "P-05"]
