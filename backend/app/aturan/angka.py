"""Angka yang ditulis orang dalam gaya Indonesia."""
import re
from decimal import Decimal

MAX_NUMBER = 10**12
# Angka yang lebih panjang dari ini pasti melewati MAX_NUMBER atau bukan jumlah yang wajar
_MAX_LENGTH = 25

_MULTIPLIERS = {
    "ribu": 10**3, "rb": 10**3, "k": 10**3,
    "juta": 10**6, "jt": 10**6,
    "miliar": 10**9, "milyar": 10**9,
    "triliun": 10**12,
}

# Pengulangan posesif (++ dan *+) mencegah sebagian angka terbaca saat ujungnya menempel ke huruf
_NUMBER_RE = re.compile(
    r"(?<![\w])(?<![0-9][.,])(?:rp\.?\s*)?"
    r"([0-9]++(?:[.,][0-9]++)*+)"
    rf"(?:\s*({'|'.join(_MULTIPLIERS)}))?(?!\w)",
    re.IGNORECASE,
)


def _parse(raw: str) -> Decimal | None:
    """Titik atau koma adalah pemisah ribuan kalau semua kelompok sesudahnya tepat tiga angka, selain itu desimal."""
    separators = set(re.findall(r"[.,]", raw))
    fraction = ""
    if len(separators) == 2:
        # "1.500.000,50": pemisah terakhir adalah desimal
        cut = max(raw.rfind("."), raw.rfind(","))
        raw, fraction = raw[:cut], raw[cut + 1:]
    head, *groups = re.split(r"[.,]", raw)
    if head.strip("0") and all(len(group) == 3 for group in groups):
        whole = head + "".join(groups)
    elif not groups:
        whole = head
    elif len(groups) == 1 and not fraction:
        whole, fraction = head, groups[0]
    else:
        return None
    return Decimal(f"{whole}.{fraction or 0}")


def mentioned_numbers(text: str) -> set[int]:
    """Semua bilangan bulat yang disebut di teks, misalnya "Rp5.000.000", "1,5 juta", "20rb", atau "10%"."""
    found: set[int] = set()
    for match in _NUMBER_RE.finditer(text):
        raw, unit = match.groups()
        if len(raw) > _MAX_LENGTH:
            continue
        value = _parse(raw)
        if value is None:
            continue
        value *= _MULTIPLIERS[unit.lower()] if unit else 1
        if value <= MAX_NUMBER and value == value.to_integral_value():
            found.add(int(value))
    return found
