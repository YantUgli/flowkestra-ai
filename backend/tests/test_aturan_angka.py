import pytest

from app.aturan.angka import mentioned_numbers


@pytest.mark.parametrize("text, expected", [
    ("5000000", {5_000_000}),
    ("5.000.000", {5_000_000}),
    ("5,000,000", {5_000_000}),
    ("Rp5.000.000", {5_000_000}),
    ("Rp 5.000.000,-", {5_000_000}),
    ("rp. 5.000", {5_000}),
    ("5 juta", {5_000_000}),
    ("5jt", {5_000_000}),
    ("1,5 juta", {1_500_000}),
    ("1.5 JUTA", {1_500_000}),
    ("0,5 juta", {500_000}),
    ("20rb", {20_000}),
    ("20 ribu", {20_000}),
    ("20k", {20_000}),
    ("1 miliar", {10**9}),
    ("1 triliun", {10**12}),
    ("2 triliun", set()),
    ("10%", {10}),
    ("10 persen", {10}),
    ("0", {0}),
])
def test_formats(text, expected):
    assert mentioned_numbers(text) == expected


@pytest.mark.parametrize("text, expected", [
    ("5.000", {5_000}),
    ("5.00", {5}),
    ("0.500", set()),
    ("1.500 ribu", {1_500_000}),
    ("1.500.000,00", {1_500_000}),
    ("1.500.000,50", set()),
    ("1.50.000", set()),
    ("diskon 10%.", {10}),
    ("Anggaran 5.000.000. Target 40, ya", {5_000_000, 40}),
    ("3,5", set()),
    ("10-20%", {10, 20}),
    ("5 jutaan", {5}),
    ("GLOW10", set()),
    ("GLOW10.000", set()),
    ("10x", set()),
    ("10.000abc", set()),
    ("v1.5", set()),
    ("9" * 400, set()),
    ("9" * 5000 + " juta", set()),
    ("1" + ".000" * 100, set()),
    ("tanpa angka", set()),
    ("", set()),
])
def test_edge_cases(text, expected):
    assert mentioned_numbers(text) == expected
