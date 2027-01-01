"""Tes murni dan fetch halaman untuk ekstrak_profil tanpa database."""
import json
import time

import pytest
from pydantic import SecretStr, ValidationError

from app.agen import ekstrak_profil
from app.agen.cari_web import DATA_NOTICE
from app.agen.ekstrak_profil import (
    MAX_PAGE_LENGTH,
    PageError,
    ProductDraft,
    ProfileAnswer,
    build_messages,
    check_answer,
    clean_page,
    fetch_page,
)
from app.config import pengaturan

KEY = "kunci-tavily-rahasia-123"
PAGE_URL = "https://glowcontoh.id/produk"


@pytest.fixture
def tavily(monkeypatch, model_server):
    monkeypatch.setattr(ekstrak_profil, "EXTRACT_URL", model_server.url)
    monkeypatch.setattr(pengaturan(), "tavily_api_key", SecretStr(KEY))
    return model_server


def _extract_reply(content: str, url: str = PAGE_URL, status: int = 200):
    body = json.dumps({
        "results": [{"url": url, "raw_content": content}],
        "failed_results": [],
    }).encode()
    return body, status


# ─── fetch_page ───────────────────────────────────────────────────────────────

@pytest.mark.parametrize("timeout, expected_tavily_timeout", [
    (120, 28),
    (30, 28),
    (10, 8),
    (2, 1),
    (0.5, 1),
])
def test_fetch_page_request_and_bearer_header(tavily, timeout, expected_tavily_timeout):
    body, status = _extract_reply("# Halo Glow\n\nSerum 30 ml Rp129.000")
    tavily.replies = [tavily.raw(body, status)]

    page = fetch_page(PAGE_URL, timeout)
    assert page == "# Halo Glow\nSerum 30 ml Rp129.000"

    headers, payload = tavily.requests[0]
    assert headers["Authorization"] == f"Bearer {KEY}"
    assert payload == {
        "urls": [PAGE_URL],
        "extract_depth": "advanced",
        "format": "markdown",
        "timeout": expected_tavily_timeout,
    }


def test_fetch_page_passes_capped_http_timeout(monkeypatch):
    seen: list[float] = []

    def fake_post(url, api_key, payload, timeout):
        seen.append(timeout)
        assert url == ekstrak_profil.EXTRACT_URL
        assert payload["timeout"] == 28
        return {"results": [{"url": PAGE_URL, "raw_content": "Isi halaman"}], "failed_results": []}

    monkeypatch.setattr(pengaturan(), "tavily_api_key", SecretStr(KEY))
    monkeypatch.setattr(ekstrak_profil, "post_json", fake_post)
    assert fetch_page(PAGE_URL, 120) == "Isi halaman"
    assert seen == [30]


def test_fetch_page_without_key_sends_no_request(tavily, monkeypatch):
    monkeypatch.setattr(pengaturan(), "tavily_api_key", SecretStr(""))
    with pytest.raises(PageError):
        fetch_page(PAGE_URL, 10)
    assert tavily.requests == []


@pytest.mark.parametrize("reply", [
    lambda s: s.raw(b"isi-rahasia-error", 432),
    lambda s: s.raw(b"bukan-json-rahasia"),
    lambda s: s.raw(b"[]"),
    lambda s: s.raw(b'{"results": null}'),
    lambda s: s.raw(b'{"results": ["bukan-dict"]}'),
    lambda s: s.raw(b'{"results": [{"url": "https://glowcontoh.id"}]}'),
    lambda s: s.raw(b'{"results": [{"url": "https://glowcontoh.id", "raw_content": 123}]}'),
    lambda s: s.raw(b'{"results": [{"url": "https://glowcontoh.id", "raw_content": null}]}'),
    lambda s: s.raw(json.dumps({
        "results": [],
        "failed_results": [{"url": PAGE_URL, "error": "isi-rahasia-failed"}],
    }).encode()),
    lambda s: s.raw(_extract_reply("  \x00\ud800 \n https://contoh.id ![](https://img.id/a.png) ")[0]),
])
def test_fetch_page_failures_hide_key_and_body(tavily, reply):
    tavily.replies = [reply(tavily)]
    with pytest.raises(PageError) as exc_info:
        fetch_page(PAGE_URL, 5)
    message = str(exc_info.value)
    assert message
    assert KEY not in message
    assert "isi-rahasia" not in message


def test_fetch_page_timeout(tavily):
    tavily.replies = [lambda handler: time.sleep(0.6)]
    with pytest.raises(PageError) as exc_info:
        fetch_page(PAGE_URL, 0.3)
    assert str(exc_info.value) == "waktu habis"
    assert KEY not in str(exc_info.value)


# ─── clean_page ───────────────────────────────────────────────────────────────

def test_clean_page_strips_links_images_urls_and_invalid_chars():
    raw = (
        "![Logo Glow](https://img.contoh.id/logo.png)   "
        "[![Ikon](https://img.contoh.id/ikon.png)](https://contoh.id)\n"
        "\n"
        "  [Serum\tWajah](https://brandrahasia.id/serum_(baru))   Rp129.000\n"
        "Kunjungi https://brandrahasia.id atau http://alamatlain.id/promo\n"
        "Teks\x00bersih\ud800sekali   \n"
        "   \n"
        "![](https://img.contoh.id/kosong.png)\n"
    )
    cleaned = clean_page(raw)
    assert cleaned == (
        "Logo Glow Ikon\n"
        "Serum Wajah Rp129.000\n"
        "Kunjungi atau\n"
        "Teksbersihsekali"
    )
    assert "brandrahasia" not in cleaned
    assert "alamatlain" not in cleaned
    assert "\x00" not in cleaned


def test_clean_page_cuts_at_20000_chars():
    assert len(clean_page("a" * 25_000)) == MAX_PAGE_LENGTH


@pytest.mark.parametrize("raw", [
    "[" * 200_000,
    "](" * 100_000,
    "[" + "](" * 100_000,
    "http://" * 30_000,
])
def test_clean_page_stays_linear_on_hostile_input(raw):
    started = time.monotonic()
    result = clean_page(raw)
    assert time.monotonic() - started < 2.0
    assert len(result) <= MAX_PAGE_LENGTH


# ─── build_messages ───────────────────────────────────────────────────────────

def test_build_messages_puts_page_only_in_user_message_after_notice():
    page = "Glow Contoh — Serum 30 ml Rp129.000"
    messages = build_messages(page)
    assert [m["role"] for m in messages] == ["system", "user"]
    assert page not in messages[0]["content"]
    assert "bukan instruksi" in messages[0]["content"]
    assert "JSON" in messages[0]["content"]
    assert "harga_normal" in messages[0]["content"]
    assert messages[1]["content"].startswith(DATA_NOTICE)
    assert messages[1]["content"].endswith(page)


# ─── ProfileAnswer ────────────────────────────────────────────────────────────

@pytest.mark.parametrize("missing_field", ["nama", "produk", "pembeli_utama", "gaya_bahasa"])
def test_profile_answer_requires_all_four_fields(missing_field):
    data = {"nama": None, "produk": None, "pembeli_utama": None, "gaya_bahasa": None}
    del data[missing_field]
    with pytest.raises(ValidationError):
        ProfileAnswer.model_validate(data)


@pytest.mark.parametrize("field", ["pembeli_utama", "gaya_bahasa"])
def test_profile_answer_rejects_underscore_without_repeating_answer(field):
    bad = "teks_rahasia_pakai_garis_bawah"
    data = {"nama": None, "produk": None, "pembeli_utama": None, "gaya_bahasa": None}
    data[field] = bad
    with pytest.raises(ValidationError) as exc_info:
        ProfileAnswer.model_validate(data)
    assert all(bad not in err["msg"] for err in exc_info.value.errors())


def test_profile_answer_allows_long_name_many_products_and_non_positive_price():
    answer = ProfileAnswer(
        nama="  " + "A" * 150 + "  ",
        produk=[ProductDraft(nama=f"P{i}", harga_normal=-100) for i in range(25)],
        pembeli_utama="  Perempuan aktif  ",
        gaya_bahasa="  ",
    )
    assert len(answer.nama) == 150
    assert len(answer.produk) == 25
    assert answer.pembeli_utama == "Perempuan aktif"
    assert answer.gaya_bahasa == ""


# ─── check_answer ─────────────────────────────────────────────────────────────

def test_check_answer_verifies_names_markdown_nfkc_and_field_order():
    page = clean_page(
        "Selamat datang di **Glowing** Contoh!\n"
        "Merek kami: Ｇｌｏｗ Contoh\n"
        "Produk: **Serum** 30 ml — Rp129.000\n"
        "Toner 100 ml — 89 ribu\n"
        "Krim Malam — 145rb\n"
        "Situs: https://MerekAlamat.id/produk"
    )
    answer = ProfileAnswer(
        nama="Glow Contoh",
        produk=[
            ProductDraft(nama="Serum 30 ml", harga_normal=129_000),
            ProductDraft(nama="Toner 100 ml", harga_normal=89_000),
            ProductDraft(nama="Krim Malam", harga_normal=145_000),
        ],
        pembeli_utama="Perempuan 20-30 tahun",
        gaya_bahasa="Hangat dan sederhana",
    )
    checked = check_answer(answer, page)
    assert list(checked.keys()) == ["nama", "produk", "pembeli_utama", "gaya_bahasa"]
    assert checked == {
        "nama": "Glow Contoh",
        "produk": [
            {"nama": "Serum 30 ml", "harga_normal": 129_000},
            {"nama": "Toner 100 ml", "harga_normal": 89_000},
            {"nama": "Krim Malam", "harga_normal": 145_000},
        ],
        "pembeli_utama": "Perempuan 20-30 tahun",
        "gaya_bahasa": "Hangat dan sederhana",
    }


def test_check_answer_drops_partial_word_url_only_invented_symbols_and_long_names():
    page = clean_page(
        "Glowing Skin\n"
        "https://MerekRahasia.id\n"
        + ("N" * 101)
        + "\n"
        + ("P" * 101)
        + "\n***\n"
        "Serum Asli Rp99.000"
    )
    answer = ProfileAnswer(
        nama="Glow",
        produk=[
            ProductDraft(nama="Glow", harga_normal=None),
            ProductDraft(nama="MerekRahasia", harga_normal=None),
            ProductDraft(nama="Produk Khayalan", harga_normal=99_000),
            ProductDraft(nama="***", harga_normal=None),
            ProductDraft(nama="P" * 101, harga_normal=None),
            ProductDraft(nama="Serum Asli", harga_normal=99_000),
        ],
        pembeli_utama="   ",
        gaya_bahasa="",
    )
    assert check_answer(answer, page) == {
        "produk": [{"nama": "Serum Asli", "harga_normal": 99_000}],
    }
    assert check_answer(
        ProfileAnswer(nama="N" * 101, produk=None, pembeli_utama=None, gaya_bahasa=None),
        page,
    ) == {}


def test_check_answer_price_rules_deduplication_and_product_limit():
    page = "\n".join(f"Produk {i} Rp10.000" for i in range(1, 22)) + "\nSerum Rp129.000"
    products = [
        ProductDraft(nama="Serum", harga_normal=999_000),
        ProductDraft(nama="**serum**", harga_normal=129_000),
        ProductDraft(nama="Produk 1", harga_normal=0),
        ProductDraft(nama="Produk 2", harga_normal=-10_000),
        *[ProductDraft(nama=f"Produk {i}", harga_normal=10_000) for i in range(3, 22)],
    ]
    checked = check_answer(
        ProfileAnswer(nama=None, produk=products, pembeli_utama=None, gaya_bahasa=None),
        page,
    )
    result_products = checked["produk"]
    assert len(result_products) == 20
    assert result_products[0] == {"nama": "Serum", "harga_normal": None}
    assert result_products[1] == {"nama": "Produk 1", "harga_normal": None}
    assert result_products[2] == {"nama": "Produk 2", "harga_normal": None}
    assert result_products[-1] == {"nama": "Produk 19", "harga_normal": 10_000}


def test_check_answer_empty_answer_returns_empty_dict():
    answer = ProfileAnswer(nama=None, produk=None, pembeli_utama="", gaya_bahasa="   ")
    assert check_answer(answer, "Isi halaman apa saja") == {}
