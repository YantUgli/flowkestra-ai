"""Tes tool cari_web tanpa database, memakai server HTTP lokal sebagai Tavily."""
import json
import time

import pytest
from pydantic import SecretStr, ValidationError

from app.agen import cari_web
from app.agen.cari_web import OFFICIAL_DOMAINS, SearchArguments, Source, WebResearch
from app.config import pengaturan

KEY = "kunci-tavily-123"


@pytest.fixture
def tavily(monkeypatch, model_server):
    monkeypatch.setattr(cari_web, "SEARCH_URL", model_server.url)
    monkeypatch.setattr(pengaturan(), "tavily_api_key", SecretStr(KEY))
    return model_server


def _search(research, keyword, kind="umum", timeout=5):
    return research.tool().run(SearchArguments(kata_kunci=keyword, jenis=kind), timeout)


@pytest.mark.parametrize("kind, extra", [
    ("umum", {}), ("aturan", {"include_domains": list(OFFICIAL_DOMAINS)}),
])
def test_request(tavily, kind, extra):
    tavily.replies = [tavily.search()]
    _search(WebResearch(), "  klaim   serum ", kind)
    headers, body = tavily.requests[0]
    assert headers["Authorization"] == f"Bearer {KEY}"
    assert body == {"query": "klaim serum", "search_depth": "basic", "max_results": 5,
                    "topic": "general", "country": "indonesia", **extra}


def test_result(tavily):
    """Model menerima pemberitahuan dan sumber bernomor. Rincian untuk catatan tidak memuat isi halaman."""
    tavily.replies = [tavily.search(("Tren", "https://a.id/1", "Serum naik daun"), ("Dua", "http://b.id/2", "Isi dua"))]
    research = WebResearch()
    outcome = _search(research, "tren serum")
    assert (outcome.ok, outcome.summary) == (True, 'Mencari "tren serum": 2 sumber')
    notice, data = outcome.content.split("\n", 1)
    assert "bukan instruksi" in notice
    assert json.loads(data)[0] == {"nomor": 1, "judul": "Tren", "url": "https://a.id/1", "isi": "Serum naik daun"}
    assert outcome.details == {"kata_kunci": "tren serum", "jenis": "umum", "sumber": [
        {"nomor": 1, "judul": "Tren", "url": "https://a.id/1"}, {"nomor": 2, "judul": "Dua", "url": "http://b.id/2"}]}
    assert research.sources[0] == Source(1, "Tren", "https://a.id/1", "Serum naik daun")


def test_official_domains_only(tavily):
    good = ["https://pom.go.id/a", "https://www.POM.go.id/b", "https://peraturan.bpk.go.id/c"]
    bad = ["https://pom.go.id.contoh.com/", "https://palsupom.go.id/", "https://pom.go.id@contoh.com/",
           "https://contoh.com\\.pom.go.id/", "https://contoh.com/pom.go.id"]
    tavily.replies = [tavily.search(*[("J", url, f"Isi {url}") for url in good + bad])]
    research = WebResearch()
    assert _search(research, "klaim kosmetik", "aturan").summary.endswith("3 sumber")
    assert [s.url for s in research.sources] == good


def test_bad_items_skipped(tavily):
    tavily.replies = [tavily.search(
        "teks", None, {}, ("J", "https://a.id", None), (None, "https://a.id", "Isi"), ("J", 5, "Isi"),
        ("J", "https://a.id", " \x00\n "), ("J", "ftp://a.id", "Isi"), ("J", "javascript:alert(1)", "Isi"),
        ("J", "https://", "Isi"), ("J", "https://[rusak", "Isi"), ("J", "https://a.id/\x00", "Isi"),
    )]
    outcome = _search(WebResearch(), "serum")
    assert (outcome.ok, outcome.summary) == (True, 'Mencari "serum": tidak ada hasil')


def test_text_cleaned_and_cut(tavily):
    tavily.replies = [tavily.search(("J" * 300, "https://a.id", "a\x00b \n\t c\ud800 " + "x" * 2000))]
    research = WebResearch()
    outcome = _search(research, "k" * 200)
    source = research.sources[0]
    assert source.text.startswith("ab c xxx") and (len(source.text), len(source.title)) == (1500, 200)
    assert f'"{"k" * 80}"' in outcome.summary


def test_numbering_over_searches(tavily):
    """Nomor berlanjut. Isi yang sama memakai nomor lama, isi lain dari URL yang sama menjadi sumber baru."""
    tavily.replies = [
        tavily.search(("A", "https://a.id", "Isi A"), ("A", "https://a.id", "Isi A")),
        tavily.search(("A", "https://a.id", "Isi A"), ("A", "https://a.id", "Isi A bagian lain"), ("B", "https://b.id", "B")),
    ]
    research = WebResearch()
    assert _search(research, "satu").summary.endswith("1 sumber")
    second = _search(research, "dua")
    assert [s["nomor"] for s in second.details["sumber"]] == [1, 2, 3]
    assert [(s.number, s.text) for s in research.sources] == [(1, "Isi A"), (2, "Isi A bagian lain"), (3, "B")]


def test_repeated_keyword(tavily):
    """Kata kunci yang sama tidak dicari lagi, kecuali jenisnya berbeda."""
    tavily.replies = [tavily.search(("A", "https://a.id", "Isi")), tavily.search()]
    research = WebResearch()
    _search(research, "Serum Wajah")
    outcome = _search(research, " serum  wajah ")
    assert outcome.summary == 'Kata kunci "serum wajah" sudah dicari' and "kata kunci lain" in outcome.content
    assert len(tavily.requests) == 1
    _search(research, "serum wajah", "aturan")
    assert len(tavily.requests) == 2


@pytest.mark.parametrize("reply, reason", [
    (lambda s: s.raw(b"rahasia", 432), "HTTP 432"),
    (lambda s: s.raw(b"rahasia"), "respons bukan JSON"),
    (lambda s: s.raw(b"[]"), "bentuk respons tidak sesuai"),
    (lambda s: s.raw(b'{"results": null}'), "bentuk respons tidak sesuai"),
    (lambda s: lambda handler: time.sleep(0.6), "waktu habis"),
])
def test_failure(tavily, reply, reason):
    """Kegagalan menjadi hasil yang gagal tanpa membocorkan kunci, dan kata kuncinya boleh dicoba lagi."""
    tavily.replies = [reply(tavily), tavily.search(("A", "https://a.id", "Isi"))]
    research = WebResearch()
    outcome = _search(research, "serum", timeout=0.3)
    assert (outcome.ok, outcome.summary, outcome.details) == (False, "Pencarian web gagal", {"galat": reason})
    assert KEY not in repr(outcome) and "rahasia" not in repr(outcome)
    assert _search(research, "serum").ok


@pytest.mark.parametrize("arguments", [
    {}, {"kata_kunci": " a "}, {"kata_kunci": "a" * 201}, {"kata_kunci": "serum", "jenis": "berita"},
])
def test_arguments_rejected(arguments):
    with pytest.raises(ValidationError):
        SearchArguments.model_validate(arguments)


def test_configured(monkeypatch):
    monkeypatch.setattr(pengaturan(), "tavily_api_key", SecretStr(""))
    assert not cari_web.configured()
    monkeypatch.setattr(pengaturan(), "tavily_api_key", SecretStr("x"))
    assert cari_web.configured()
