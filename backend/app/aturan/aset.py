"""Pemeriksaan caption dan pesan Sales terhadap brief yang disetujui (P-01 sampai P-08).

Prinsipnya: kalau ragu, tahan. Aset yang salah ditahan cukup ditulis ulang, sedangkan aset yang salah lolos
sudah terlanjur dibaca pelanggan.
"""
import re
import unicodedata
from collections.abc import Iterator
from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel

from app.aturan.brief import BriefContent
from app.aturan.harga import promo_price


class Violation(BaseModel):
    aturan: str
    pesan: str


_MONTH_NAMES = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September",
                "Oktober", "November", "Desember"]
_MONTH_ALIASES = [
    "januari january jan", "februari february feb", "maret march mar", "april apr", "mei may", "juni june jun",
    "juli july jul", "agustus august agu agt ags aug", "september sept sep", "oktober october okt oct",
    "november nov", "desember december des dec",
]
_MONTHS = {alias: number for number, line in enumerate(_MONTH_ALIASES, 1) for alias in line.split()}
_MONTH = "|".join(sorted(_MONTHS, key=len, reverse=True))

# Penghubung rentang: "10-20", "10 sampai 20", "10 s.d. 20", "10 s/d 20"
_RANGE = r"\s*(?:[-‐‑‒–—−~]|sampai(?:\s+dengan)?|hingga|s[./]?d\.?)\s*"
_NUMBER = r"\d+(?:[.,]\d+)*"
_PERCENT_SIGN = r"(?:%|(?<![^\W\d])(?:persen|percent|pct)\b)"
_PRICE_UNIT = r"(?:ribuan|ribu|rban|rb|k|juta|jt)\b"


def _regex(pattern: str) -> re.Pattern[str]:
    return re.compile(pattern, re.IGNORECASE)


# "20%", "12,5 persen", "10-20%", "10% sampai 20%"
_PERCENT = _regex(rf"(?:(?<![\d.,])(\d{{1,3}}(?:[.,]\d{{1,2}})?)\s*%?{_RANGE})?(?<!\d)({_NUMBER})\s*{_PERCENT_SIGN}")
# Tanda persen saja, untuk menemukan "dua puluh persen"
_PERCENT_WORD = _regex(_PERCENT_SIGN)
# "diskon", "potongan", "setengah harga"
_DISCOUNT_WORD = _regex(
    r"\b(?:(?:di)?diskon(?:nya|an)?|discount|disc|potongan(?:nya)?|korting|(?:setengah|separuh)\s+harga|half\s+price)\b")

# "Rp129.000", "129rb", "99-129rb" (99 ikut memakai satuan "rb")
_PRICE = _regex(rf"(?P<currency>(?:rp|idr)\.?\s*)?(?<!\d)(?<!\d[.,])(?P<number>{_NUMBER})"
                rf"(?:\s*(?P<unit>{_PRICE_UNIT})|(?={_RANGE}{_NUMBER}\s*(?P<range_unit>{_PRICE_UNIT})))?")
# "99.000", "1,250,000", tetapi bukan "021.555.123"
_THOUSANDS = re.compile(r"[1-9]\d{0,2}(?:[.,]\d{3})+(?:[.,]0{1,2})?")
# Kata tepat sebelum angka polos: "harganya 99000", "harga normal: 99000", "jadi 99000"
_BEFORE_PRICE = _regex(
    r"\b(?:(?:se)?harga(?:nya)?(?:\s+(?:normal|asli|awal|promo|diskon|spesial|khusus))?|cuman?|hanya|jadi|bayar)\W{0,3}$")
# Kata tepat sesudah angka polos: "99000 saja", "99000 rupiah"
_AFTER_PRICE = _regex(r"\s*(?:saja|aja|doang|perak|rupiah)\b")

_CODE_WORD = _regex(r"(?:kode|code|voucher|kupon)(?:nya)?")
_NOT_A_CODE = set("yang ini itu dan saat untuk promo voucher kupon diskon unik kamu anda spesial khusus".split())
# Pengganti bagian teks yang sudah selesai diperiksa
_DONE = "\0"
_TOKEN = re.compile(rf"{_DONE}|[^\W_][\w-]*")

# "2027-01-18"
_ISO_DATE = re.compile(r"(?<!\d)(?P<year>\d{4})([-/])(?P<month>\d{1,2})\2(?P<day>\d{1,2})(?!\d)")
# "18 Januari 2027", "18 Jan", "18-25 Januari", "18 Jan '27"
_NAMED_DATE = _regex(rf"(?:(?<!\w)(?P<first>\d{{1,2}}){_RANGE})?(?<!\d)(?P<day>\d{{1,2}})\s*(?P<month>{_MONTH})\b"
                     r"(?:[.,]?\s*(?P<year>(?:19|20)\d{2}|['’]\d{2})(?!\d))?")
# "18/1", "18/01/27", "18-25/1"
_SLASH_DATE = re.compile(rf"(?:(?<!\w)(?P<first>\d{{1,2}}){_RANGE})?(?<!\d)(?P<day>\d{{1,2}})/(?P<month>\d{{1,2}})"
                         r"(?:/(?P<year>\d{4}|\d{2}))?(?!\d)")
# "18-01-2027", "18.01.27"; tahunnya wajib supaya "18-25" tidak dibaca sebagai tanggal
_DOTTED_DATE = re.compile(r"(?<!\d)(?P<day>\d{1,2})([.-])(?P<month>\d{1,2})\2(?P<year>\d{4}|\d{2})(?!\d)")
# "tanggal 18", "tgl. 18-25"
_DAY_ONLY = _regex(rf"\b(?P<label>(?:tanggal|tgl)\.?)\s*(?:(?P<first>\d{{1,2}}){_RANGE})?(?P<day>\d{{1,2}})(?!\d)")


def _normalize(text: str) -> str:
    """Menyamakan variasi huruf Unicode ("𝟮𝟬％" menjadi "20%") dan membuang karakter tak terlihat."""
    text = unicodedata.normalize("NFKC", text)
    return "".join(c for c in text if unicodedata.category(c) != "Cf" and c != _DONE)


def _rupiah(amount: int) -> str:
    return "Rp" + f"{amount:,}".replace(",", ".")


def _long_date(value: date) -> str:
    return f"{value.day} {_MONTH_NAMES[value.month - 1]} {value.year}"


def _check_discount(kind: str, discount: int, brief: BriefContent) -> Iterator[str]:
    if kind == "caption":
        limit, matches, problem = brief.diskon_persen, discount == brief.diskon_persen, "tidak sama dengan diskon campaign"
    else:
        limit = brief.diskon_sales_maks_persen
        matches, problem = limit is not None and discount <= limit, "melebihi total diskon maksimal Sales"
    if not matches:
        yield f"Diskon {discount}% {problem} " + ("yang belum diisi" if limit is None else f"{limit}%")


def find_percentages(text: str) -> Iterator[tuple[str, Decimal | None]]:
    """Menghasilkan (tulisan di teks, nilainya). Nilai None berarti angkanya tidak terbaca."""
    for number in (n for match in _PERCENT.finditer(text) for n in match.groups() if n):
        readable = re.fullmatch(r"\d+(?:[.,]\d{1,2})?", number)
        yield number, Decimal(number.replace(",", ".")) if readable else None


def _check_percentages(text: str, discount: int) -> Iterator[str]:
    numbers = list(find_percentages(text))
    for number, value in numbers:
        if value != discount:
            yield f"Angka {number}% di teks tidak sama dengan diskon aset {discount}%"

    without_number = any(not text[:m.start()].rstrip()[-1:].isdigit() for m in _PERCENT_WORD.finditer(text))
    if without_number or (not numbers and _DISCOUNT_WORD.search(text)):
        yield "Diskon disebut tanpa angka persen yang terbaca"


def _price_value(number: str, unit: str | None) -> int:
    if unit and unit.lower() in ("juta", "jt"):
        # "1,2 juta"; pemisah pertama adalah koma desimal
        whole, _, fraction = number.replace(",", ".").partition(".")
        return int(Decimal(f"{whole}.{fraction.replace('.', '') or 0}") * 1_000_000)
    if unit:
        is_decimal = re.fullmatch(r"\d+[.,]\d{1,2}", number)
        return int(Decimal(number.replace(",", ".") if is_decimal else re.sub(r"[.,]", "", number)) * 1_000)
    return int(re.sub(r"[.,]", "", re.sub(r"(?<=\d{3})[.,]0{1,2}$", "", number)))


def _find_prices(text: str) -> Iterator[int]:
    for match in _PRICE.finditer(text):
        number, unit = match["number"], match["unit"]
        after_letter = text[:match.start()][-1:].isalpha()
        if match["range_unit"] and not after_letter:  # "GLOW10 - 129rb" bukan rentang harga
            unit = match["range_unit"]
        plain = re.fullmatch(r"[1-9]\d{3,6}", number) and (
            _BEFORE_PRICE.search(text[:match.start()][-40:]) or _AFTER_PRICE.match(text, match.end()))
        if match["currency"] or unit or _THOUSANDS.fullmatch(number) or plain:
            yield _price_value(number, unit)


def _check_prices(text: str, discount: int, brief: BriefContent) -> Iterator[str]:
    normal = brief.harga_normal
    for price in _find_prices(text):
        if normal is None:
            yield f"Harga {_rupiah(price)} tidak bisa dicocokkan karena harga normal belum diisi"
        elif price not in (normal, promo_price(normal, discount)):
            yield (f"Harga {_rupiah(price)} bukan harga normal {_rupiah(normal)} "
                   f"atau harga setelah diskon {_rupiah(promo_price(normal, discount))}")


def _letters(token: str) -> str:
    return "".join(c for c in token if c.isalpha()).casefold()


def _looks_like_code(token: str) -> bool:
    if len(token) < 3 or token.casefold() in _NOT_A_CODE:
        return False
    has_letter, has_digit = any(c.isalpha() for c in token), any(c.isdigit() for c in token)
    return has_letter and (has_digit or token.isupper())


def _check_codes(text: str, brief: BriefContent) -> Iterator[str]:
    expected = _normalize(brief.kode_promo or "").strip()
    if expected:
        # "GLOW10-nya" tetap kode yang benar, sedangkan "GLOW10-VIP" kode lain
        text = re.sub(rf"(?<!\w){re.escape(expected)}(?!\w|-(?!(?:nya|mu|ku)\b)\w)", _DONE, text, flags=re.IGNORECASE)
    letters = _letters(expected)
    tokens = _TOKEN.findall(text)
    for index, token in enumerate(tokens):
        same_letters = len(letters) >= 2 and _letters(token) == letters
        found = token if same_letters and any(c.isdigit() for c in token) else None  # "GLOW20" di mana saja
        if _CODE_WORD.fullmatch(token):
            nearby = tokens[index + 1:index + 5]
            found = next((t for t in nearby if t == _DONE or _looks_like_code(t) or
                          (letters and _letters(t) == letters)), None)
        if found and found != _DONE:
            yield f"Kode {found} tidak sama dengan kode promo {expected or 'yang belum diisi'}"


def _find_dates(text: str) -> Iterator[tuple[str, int, int | None, int | None]]:
    """Menghasilkan (tulisan di teks, hari, bulan, tahun). Bulan dan tahun None kalau tidak disebut."""
    for pattern in (_ISO_DATE, _NAMED_DATE, _SLASH_DATE, _DOTTED_DATE, _DAY_ONLY):
        for match in pattern.finditer(text):
            parts = match.groupdict()
            if match[0] == "24/7":
                continue
            month_text, year_text = parts.get("month"), parts.get("year")
            month = month_text and (_MONTHS.get(month_text.lower()) or int(month_text))
            year = int(year_text.lstrip("'’")) if year_text else None
            if year is not None and year < 100:
                year += 2000
            for day in filter(None, (parts.get("first"), parts["day"])):
                if pattern is _NAMED_DATE:
                    written = " ".join(filter(None, (day, month_text, year_text)))
                elif pattern is _DAY_ONLY:
                    written = f"{parts['label']} {day}"
                else:
                    written = match[0]
                yield written, int(day), month, year
        text = pattern.sub(_DONE, text)


def _check_dates(text: str, brief: BriefContent) -> Iterator[str]:
    allowed = [d for d in (brief.tanggal_mulai, brief.tanggal_selesai) if d]
    label = " dan ".join(_long_date(d) for d in allowed) or "belum diisi"
    for written, day, month, year in _find_dates(text):
        if not any(day == d.day and month in (None, d.month) and year in (None, d.year) for d in allowed):
            yield f'Tanggal "{written}" bukan tanggal mulai atau selesai campaign ({label})'


def _check_forbidden_words(text: str, forbidden_words: list[str]) -> Iterator[str]:
    for entry in forbidden_words:
        phrase = r"\s+".join(re.escape(word) for word in _normalize(entry).split())
        # Garis bawah dianggap pemisah dan akhiran "-nya" diabaikan: "#obat_jerawat" dan "obatnya" tetap ketahuan
        if phrase and re.search(rf"(?<![^\W_]){phrase}(?:nya|mu|ku)?(?![^\W_])", text, re.IGNORECASE):
            yield f'Kata "{entry.strip()}" tidak boleh dipakai'


def check_asset(
    kind: Literal["caption", "pesan"],
    content: str,
    discount_percent: int,
    brief: BriefContent,
    forbidden_words: list[str],
    *,
    brief_is_active: bool,
    recipient_allows_contact: bool | None = None,
) -> list[Violation]:
    """Mengembalikan semua pelanggaran, urut P-01 sampai P-08. Daftar kosong berarti aset boleh lolos."""
    text = _normalize(content)
    refused = kind == "pesan" and recipient_allows_contact is not True
    results = {
        "P-01": _check_discount(kind, discount_percent, brief),
        "P-02": _check_percentages(text, discount_percent),
        "P-03": _check_prices(text, discount_percent, brief),
        "P-04": _check_codes(text, brief),
        "P-05": _check_dates(text, brief),
        "P-06": _check_forbidden_words(text, forbidden_words),
        "P-07": ["Penerima tidak mengizinkan dihubungi"] if refused else [],
        "P-08": [] if brief_is_active else ["Brief yang menjadi acuan bukan versi aktif"],
    }
    # dict.fromkeys membuang pesan yang sama tanpa mengubah urutannya
    return [Violation(aturan=rule, pesan=message) for rule, messages in results.items() for message in dict.fromkeys(messages)]
