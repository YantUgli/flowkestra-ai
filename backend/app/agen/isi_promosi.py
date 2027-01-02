"""Aturan isi yang sama untuk caption dan pesan Sales buatan AI.

Teks yang disunting orang tidak lewat sini, karena orang tahu sendiri apakah stoknya memang terbatas."""
import re
from datetime import date

from app.aturan.aset import _find_dates, _normalize
from app.aturan.brief import BriefContent
from app.aturan.profil import ProfileContent

NOT_STARTED = "belum mulai"

PROMOTION_RULES = (
    f"- Jika status promo \"{NOT_STARTED}\", sebut tanggal mulai promonya dan ajak pembaca memakai promo itu mulai tanggal tersebut. "
    "Yang belum mulai hanya promonya, jadi jangan menulis seolah produknya baru hadir, baru tersedia, atau baru bisa dipesan. "
    "Jangan memakai kata \"sekarang\", \"hari ini\", \"saat ini\", atau \"sedang promo\", karena promonya belum bisa dipakai.\n"
    "- Jika menyebut diskon atau harga setelah diskon, tulis juga angka persennya.\n"
    "- Jangan menambah keterangan yang tidak ada di data, misalnya soal stok, ongkos kirim, atau produk terlaris.\n"
)

_NOW = re.compile(
    r"\b(?:sekarang|(?:hari|saat|detik)\s+ini|(?:sedang|lagi|kini)\s+(?:ada\s+|di)?(?:promo|diskon))\b", re.IGNORECASE)
_UNSUPPORTED_CLAIMS = {
    # "Saatnya stok serum lagi" berarti membeli, bukan klaim tentang persediaan toko
    "stok": re.compile(
        r"\b(?:stok|stock|persediaan)(?:nya)?\s*(?:[^.!?\n]{0,40}\b)?"
        r"(?:terbatas|menipis|habis|tersedia|tersisa|tinggal|sedikit|masih\s+ada|aman|ready)\b"
        r"|\b(?:sisa|selama|sebelum|kehabisan|ready)\s+(?:stok|stock|persediaan)\b", re.IGNORECASE),
    "ongkos kirim": re.compile(r"\b(?:ongkir|ongkos\s+kirim)", re.IGNORECASE),
    "produk terlaris": re.compile(r"\b(?:terlaris|paling\s+laris|best[\s-]?seller)", re.IGNORECASE),
}


def promo_status(brief: BriefContent, today: date) -> str:
    if brief.tanggal_mulai is not None and today < brief.tanggal_mulai:
        return NOT_STARTED
    if brief.tanggal_selesai is not None and today > brief.tanggal_selesai:
        return "sudah selesai"
    return "sedang berjalan"


def _known_text(brief: BriefContent, profile: ProfileContent) -> str:
    """Tulisan pengguna sendiri. Kata yang ada di sini boleh dipakai lagi oleh AI."""
    texts = [brief.nama_campaign, brief.tujuan, brief.audiens, brief.produk, *(profile.manfaat_boleh_diklaim or [])]
    return "\n".join(filter(None, texts))


def check_promotion(value: str, brief: BriefContent, profile: ProfileContent, today: date) -> None:
    """Melempar ValueError kalau teks menambah klaim sendiri atau menulis promo seolah sudah berlaku."""
    text, known = _normalize(value), _known_text(brief, profile)
    for name, pattern in _UNSUPPORTED_CLAIMS.items():
        if pattern.search(text) and not pattern.search(known):
            raise ValueError(f"Teks menyebut {name} yang tidak ada di data.")

    start = brief.tanggal_mulai
    if start is None or promo_status(brief, today) != NOT_STARTED:
        return
    if _NOW.search(text) and not _NOW.search(known):
        raise ValueError("Teks menulis seolah promo sudah berlaku.")
    if not any(day == start.day and month in (None, start.month) for _, day, month, _ in _find_dates(text)):
        raise ValueError("Teks tidak menyebut tanggal mulai promo.")
