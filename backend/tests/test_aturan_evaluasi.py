"""Tes murni (tanpa database) untuk aturan evaluasi campaign."""
from datetime import date

import pytest

from app.aturan.evaluasi import is_finished, judge_stage


@pytest.mark.parametrize("end,today,expected", [
    (date(2026, 12, 10), date(2026, 12, 9), False),
    (date(2026, 12, 10), date(2026, 12, 10), False),
    (date(2026, 12, 10), date(2026, 12, 11), True),
])
def test_is_finished(end, today, expected):
    assert is_finished(end, today) is expected


@pytest.mark.parametrize("target,result,finished,expected", [
    (100, None, False, "belum_bisa_dinilai"),
    (100, None, True, "belum_bisa_dinilai"),
    (100, 100, False, "tercapai"),
    (100, 120, False, "tercapai"),
    (100, 100, True, "tercapai"),
    (100, 120, True, "tercapai"),
    (100, 99, False, "belum_bisa_dinilai"),
    (100, 99, True, "tidak_tercapai"),
    (100, 0, False, "belum_bisa_dinilai"),
    (100, 0, True, "tidak_tercapai"),
    (0, 0, False, "tercapai"),
    (0, 0, True, "tercapai"),
])
def test_judge_stage(target, result, finished, expected):
    assert judge_stage(target, result, finished) == expected
