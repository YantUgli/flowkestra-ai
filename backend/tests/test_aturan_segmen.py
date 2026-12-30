"""Tes aturan segmen pelanggan (Rancangan Teknis Bagian 7.3)."""
from datetime import date, datetime, timedelta, timezone

import pytest

from app.aturan import waktu
from app.aturan.segmen import find_segment

TODAY = date(2027, 1, 20)


def orders(*days_ago, complained=()):
    return [(TODAY - timedelta(days=d), d in complained) for d in days_ago]


@pytest.mark.parametrize("days_since,segment", [
    (0, "belum_waktunya"), (8, "belum_waktunya"),
    (9, "waktunya_beli"), (10, "waktunya_beli"), (15, "waktunya_beli"),
    (16, "lama_hilang"), (300, "lama_hilang"),
])
def test_ratio_limits(days_since, segment):
    """Jarak beli 10 hari: rasio tepat 0,9 dan 1,5 masih waktunya_beli."""
    history = orders(days_since, days_since + 10, days_since + 20)
    assert find_segment(history, TODAY)[0] == segment


def test_reason_matches_design_example():
    assert find_segment(orders(35, 67, 99), TODAY) == (
        "waktunya_beli", "Biasanya beli tiap 32 hari, order terakhir 35 hari lalu")


def test_median_ignores_one_long_gap():
    """Jarak 10, 10, dan 200 hari: median 10, sedangkan rata-ratanya 73."""
    assert find_segment(orders(12, 22, 32, 232), TODAY)[0] == "waktunya_beli"


def test_median_may_be_half_day():
    assert find_segment(orders(0, 10, 21), TODAY)[1] == "Biasanya beli tiap 10,5 hari, order terakhir hari ini"


def test_two_products_on_one_day_count_once():
    assert find_segment(orders(10, 10, 20), TODAY) == (
        "data_kurang", "Baru 2 tanggal order, minimal 3 untuk menghitung jarak beli")


def test_complaint_on_latest_order_goes_to_human_first():
    assert find_segment(orders(10, 20, 30, complained=[10]), TODAY)[0] == "perlu_manusia"
    assert find_segment(orders(10, complained=[10]), TODAY)[0] == "perlu_manusia"
    # Satu dari dua produk di tanggal terakhir dikomplain
    assert find_segment([*orders(10, complained=[10]), *orders(10, 20, 30)], TODAY)[0] == "perlu_manusia"


def test_old_complaint_does_not_matter():
    assert find_segment(orders(10, 20, 30, complained=[20, 30]), TODAY)[0] == "waktunya_beli"


def test_input_order_does_not_matter():
    history = orders(10, 20, 30, complained=[10])
    assert find_segment(history[::-1], TODAY) == find_segment(history, TODAY)


def test_today_follows_wib(monkeypatch):
    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return datetime(2027, 1, 19, 17, 0, tzinfo=timezone.utc).astimezone(tz)

    monkeypatch.setattr(waktu, "datetime", Clock)
    assert waktu.today_wib() == TODAY
