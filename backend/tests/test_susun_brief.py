"""Tes prompt dan pemeriksaan hasil AI untuk menyusun brief, tanpa database."""
import json
from dataclasses import replace
from datetime import date

import pytest
from pydantic import ValidationError

from app.agen.cari_web import DATA_NOTICE, Source
from app.agen.susun_brief import (
    BriefContext, ChatLine, Finding, FindingDraft, accept_changes, build_answer_schema,
    build_messages, build_reply, build_research_messages, check_findings,
)
from app.aturan.brief import BriefContent
from app.aturan.profil import ProfileContent

PROFILE = ProfileContent.model_validate({"produk": [{"nama": "Serum", "harga_normal": 129000}], "batas_diskon_persen": 25})
TEXT = "Penjualan serum wajah naik 30 persen — “terutama” di kalangan mahasiswa."
SOURCES = [Source(1, "Tren", "https://a.id", TEXT), Source(2, "Lain", "https://b.id", "Isi yang sama sekali berbeda di sini.")]


def _context(message="Halo", chat=(), brief=None, note=None, findings=()):
    return BriefContext(date(2026, 12, 31), PROFILE, BriefContent(**(brief or {})), note, list(chat), message, list(findings))


def _answer(context, **changes):
    data = {"brief": {}, "temuan": [], "pesan": "Apa tujuannya?", "pilihan": None, **changes}
    return build_answer_schema(context).model_validate(data)


# ─── prompt ───────────────────────────────────────────────────────────────────

def test_messages():
    """Data campaign ada di pesan kedua, dan isi web hanya di pesan ketiga yang ditandai sebagai data."""
    context = _context(
        "Anggaran 5 juta", [ChatLine("ai", "Berapa anggarannya?", ["1 juta", "5 juta"])], {"tujuan": "Naikkan order"},
        "Perjelas audiens", [Finding("Tren naik", "kutipan lama", "https://lama.id")])
    system, data, web = build_messages(context, SOURCES)
    payload = json.loads(data["content"])
    assert payload["tanggal hari ini"] == "2026-12-31"
    assert payload["profil perusahaan"]["produk"] == [{"nama": "Serum", "harga_normal": 129000}]
    assert payload["isi brief"]["tujuan"] == "Naikkan order"
    assert "anggaran" in payload["bagian yang masih kosong"] and "tujuan" not in payload["bagian yang masih kosong"]
    assert payload["catatan owner"] == "Perjelas audiens"
    assert payload["temuan sebelumnya"] == [{"pernyataan": "Tren naik", "url": "https://lama.id"}]
    assert payload["percakapan"] == [{"dari": "ai", "isi": "Berapa anggarannya?", "pilihan": ["1 juta", "5 juta"]}]
    assert payload["pesan baru"] == "Anggaran 5 juta"
    assert web["role"] == "user" and web["content"].startswith(DATA_NOTICE) and TEXT in web["content"]
    assert TEXT not in system["content"] + data["content"]
    assert build_messages(context, []) == [system, data]
    research = build_research_messages(context)
    assert research[1] == data and research[0] != system


# ─── bentuk jawaban ───────────────────────────────────────────────────────────

@pytest.mark.parametrize("message, ok", [
    ("Kode GLOW_10 sudah dicatat.", True),
    ("Kode glow_10. Apa tujuannya?", True),
    ("Berapa anggaran_rupiah?", False),
    ("GLOW_10 dicatat, isi target_order.", False),
])
def test_field_names_in_message(message, ok):
    context = _context("Pakai kode GLOW_10")
    if ok:
        assert _answer(context, pesan=message).pesan == message
    else:
        with pytest.raises(ValidationError) as error:
            _answer(context, pesan=message)
        assert message not in error.value.errors(include_input=False)[0]["msg"]


@pytest.mark.parametrize("changes", [
    {"pesan": "  "}, {"pesan": "a" * 1001}, {"brief": None}, {"brief": {"diskon_persen": 120}},
    {"temuan": [{"pernyataan": "a", "kutipan": "b", "sumber": 1}] * 6},
])
def test_answer_rejected(changes):
    with pytest.raises(ValidationError):
        _answer(_context(), **changes)


@pytest.mark.parametrize("options, expected", [
    (None, None),
    ([], None),
    (["Satu"], None),
    (["Satu", " satu ", ""], None),
    ([" Satu ", "Dua", "a" * 101], ["Satu", "Dua"]),
    (["1", "2", "3", "4", "5"], ["1", "2", "3", "4"]),
])
def test_options(options, expected):
    assert _answer(_context(), pilihan=options).pilihan == expected


@pytest.mark.parametrize("options, expected", [
    (["10%", "15%", "25%", "30%"], ["10%", "15%", "25%"]),  # batas usaha di PROFILE 25%
    (["10 persen", "26 persen", "Belum ada diskon"], ["10 persen", "Belum ada diskon"]),
    (["20-30%", "10%", "5%"], ["10%", "5%"]),
    (["30%", "40%", "10%"], None),
    (["Rp500.000", "Rp1.000.000"], ["Rp500.000", "Rp1.000.000"]),
])
def test_discount_options_stay_within_company_limit(options, expected):
    assert _answer(_context(), pilihan=options).pilihan == expected


def test_discount_options_without_company_limit():
    context = replace(_context(), profile=PROFILE.model_copy(update={"batas_diskon_persen": None}))
    assert _answer(context, pilihan=["30%", "40%"]).pilihan == ["30%", "40%"]


# ─── kutipan ──────────────────────────────────────────────────────────────────

def _check(quote, number=1, earlier=()):
    return check_findings([FindingDraft(pernyataan="P", kutipan=quote, sumber=number)], SOURCES, earlier)


@pytest.mark.parametrize("quote", [
    "Penjualan serum wajah naik 30 persen",
    "PENJUALAN  serum\nwajah naik",
    'naik 30 persen - "terutama" di kalangan',
])
def test_quote_kept(quote):
    assert _check(quote) == [Finding("P", quote, "https://a.id")]


@pytest.mark.parametrize("quote, number", [
    ("Penjualan serum wajah naik 90 persen", 1),    # karangan
    ("Penjualan serum wajah naik 30 persen", 2),    # ada di sumber lain
    ("Penjualan serum wajah naik 30 persen", 9),    # sumber tidak ada
    ("serum wajah", 1),                             # terlalu pendek
])
def test_quote_dropped(quote, number):
    assert _check(quote, number) == []


def test_duplicate_quotes_dropped():
    quote = "Penjualan serum wajah naik"
    drafts = [FindingDraft(pernyataan=p, kutipan=k, sumber=1) for p, k in [("A", quote), ("B", quote.upper())]]
    assert [f.statement for f in check_findings(drafts, SOURCES, [])] == ["A"]
    assert _check(quote, earlier=[Finding("Lama", quote.upper(), "https://a.id")]) == []


# ─── isian yang diterima ──────────────────────────────────────────────────────

def _accept(context, **values):
    return accept_changes(context, BriefContent(**values))


@pytest.mark.parametrize("message, chat, values", [
    ("Anggaran 5 juta", [], {"anggaran_rupiah": 5_000_000}),
    ("Lanjut", [ChatLine("pengguna", "target 40 order"), ChatLine("ai", "Baik")], {"target_order": 40}),
    ("Ya", [ChatLine("ai", "Diskonnya 10%?")], {"diskon_persen": 10}),
    ("Yang kedua", [ChatLine("ai", "Berapa reach?", ["10 ribu", "20 ribu"])], {"target_reach": 20_000}),
    ("Lanjut", [], {"harga_normal": 129_000}),
    ("Tanpa diskon", [], {"diskon_persen": 0, "diskon_sales_maks_persen": 0}),
    ("Kodenya glow10", [], {"kode_promo": "GLOW10"}),
    ("Lanjut", [], {"nama_campaign": "Glow Up", "channel": ["Instagram"]}),
])
def test_accepted(message, chat, values):
    assert _accept(_context(message, chat), **values) == (values, [])


@pytest.mark.parametrize("message, chat, values", [
    ("Lanjut", [], {"anggaran_rupiah": 5_000_000}),
    ("Lanjut", [], {"harga_normal": 99_000}),
    ("Lanjut", [], {"target_order": 0}),
    ("Ya", [ChatLine("ai", "Diskonnya 10%?"), ChatLine("pengguna", "Nanti"), ChatLine("ai", "Oke")], {"diskon_persen": 10}),
    ("Lanjut", [], {"target_klik_wa": 129_000}),    # harga di profil hanya berlaku untuk harga normal
    ("Buat kodenya", [], {"kode_promo": "GLOW10"}),
])
def test_rejected(message, chat, values):
    assert _accept(_context(message, chat), **values) == ({}, list(values))


def test_number_only_in_web_source_is_rejected():
    """Angka 30 ada di sumber web yang dikirim ke model, tetapi tidak pernah disebut pengguna."""
    context = _context("Buat promo serum")
    assert "30 persen" in build_messages(context, SOURCES)[2]["content"]
    assert _accept(context, diskon_persen=30) == ({}, ["diskon_persen"])


def test_empty_never_clears_and_same_is_no_change():
    context = _context("Lanjut", brief={"tujuan": "Order", "channel": ["Instagram"], "anggaran_rupiah": 700})
    assert _accept(context, tujuan=" ", channel=[], anggaran_rupiah=700) == ({}, [])


def test_changes_are_json_ready():
    changes, _ = _accept(_context("Mulai besok"), tanggal_mulai=date(2027, 1, 1))
    assert changes == {"tanggal_mulai": "2027-01-01"}


@pytest.mark.parametrize("rejected, addition", [
    ([], ""),
    (["anggaran_rupiah"], " Saya belum mencatat anggaran. Tulis dalam angka supaya bisa dicatat."),
    (["anggaran_rupiah", "target_order"],
     " Saya belum mencatat anggaran dan target order. Tulis dalam angka supaya bisa dicatat."),
    (["diskon_persen", "anggaran_rupiah", "target_order"],
     " Saya belum mencatat diskon campaign, anggaran, dan target order. Tulis dalam angka supaya bisa dicatat."),
    (["kode_promo"], " Saya belum mencatat kode promo karena belum disebut di chat."),
    (["kode_promo", "anggaran_rupiah"],
     " Saya belum mencatat anggaran. Tulis dalam angka supaya bisa dicatat."
     " Saya belum mencatat kode promo karena belum disebut di chat."),
])
def test_reply(rejected, addition):
    assert build_reply("Apa tujuannya?", rejected) == "Apa tujuannya?" + addition
