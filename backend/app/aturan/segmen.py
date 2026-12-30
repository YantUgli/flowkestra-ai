"""Pengelompokan pelanggan dari riwayat ordernya."""
from datetime import date
from fractions import Fraction
from statistics import median
from typing import Literal

Segment = Literal["perlu_manusia", "data_kurang", "belum_waktunya", "waktunya_beli", "lama_hilang"]

MIN_ORDER_DATES = 3
# Titik awal, disesuaikan setelah diuji dengan data. Fraction membuat perbandingan di batasnya tepat.
DUE_RATIO = Fraction("0.9")
LOST_RATIO = Fraction("1.5")


def find_segment(orders: list[tuple[date, bool]], today: date) -> tuple[Segment, str]:
    """Mengembalikan segmen dan alasannya dari pasangan (tanggal order, dikomplain)."""
    dates = sorted({day for day, _ in orders})
    if any(complained for day, complained in orders if day == dates[-1]):
        return "perlu_manusia", "Order terakhir dikomplain, perlu ditangani Sales langsung"
    if len(dates) < MIN_ORDER_DATES:
        return "data_kurang", f"Baru {len(dates)} tanggal order, minimal {MIN_ORDER_DATES} untuk menghitung jarak beli"

    usual_gap = median((later - earlier).days for earlier, later in zip(dates, dates[1:]))
    days_since = max((today - dates[-1]).days, 0)
    ratio = Fraction(days_since) / Fraction(usual_gap)
    last_order = f"{days_since} hari lalu" if days_since else "hari ini"
    reason = f"Biasanya beli tiap {f'{usual_gap:g}'.replace('.', ',')} hari, order terakhir {last_order}"
    if ratio < DUE_RATIO:
        return "belum_waktunya", reason
    if ratio <= LOST_RATIO:
        return "waktunya_beli", reason
    return "lama_hilang", reason
