"""Domain unit tests for Fase 2 pure modules."""
from app.domain.document_studio import (
    compute_document_totals,
    extract_and_sanitize_document_html_and_css,
    format_doc_money,
    render_document_html,
)
from app.domain.landing_sanitizer import (
    build_business_prefixed_landing_slug,
    extract_and_sanitize_landing_html_and_css,
    sanitize_safe_public_url,
)
from app.domain.marketing_advisor import compute_marketing_recommendations
from app.domain.marketing_catalog import (
    build_initial_funnel_state,
    classify_post_review_bucket,
    compute_review_counts,
    prefill_brief_groups,
    strip_markdown_snippet,
)


def test_landing_slug_and_sanitizer():
    assert build_business_prefixed_landing_slug("Promo Lebaran", "Kopi Nusantara") == "kopi-nusantara-promo-lebaran"
    assert build_business_prefixed_landing_slug("kopi-nusantara-promo", "Kopi Nusantara") == "kopi-nusantara-promo"
    assert sanitize_safe_public_url("https://localhost/test") is None
    assert sanitize_safe_public_url("http://example.com") is None
    assert sanitize_safe_public_url("https://example.com/page") == "https://example.com/page"

    dirty = (
        '<style>body{color:#111} @import url("https://evil.com/x.css");</style>'
        '<div onclick="alert(1)"><script>alert(2)</script><a href="javascript:alert(3)">Hi</a></div>'
    )
    cleaned = extract_and_sanitize_landing_html_and_css(dirty)
    assert "<script" not in cleaned["html"].lower()
    assert "onclick=" not in cleaned["html"].lower()
    assert "javascript:" not in cleaned["html"].lower()
    assert "@import" not in cleaned["css"].lower()
    assert "color:#111" in cleaned["css"]


def test_document_math_and_sanitizer():
    totals = compute_document_totals(
        items=[{"name": "Paket A", "qty": 2, "unit_price": 500_000}],
        discount=100_000,
        tax_rate=11,
    )
    assert totals["subtotal"] == 1_000_000
    assert totals["discount"] == 100_000
    assert totals["tax_amount"] == 99_000
    assert totals["total"] == 999_000
    assert format_doc_money(999_000, "IDR") == "Rp 999.000"

    dirty_doc = '<img src="data:image/svg+xml;base64,PHN2Zz4=" /><script>x()</script><p>Halo {{customerName}}</p>'
    sanitized = extract_and_sanitize_document_html_and_css(dirty_doc)
    assert "svg+xml" not in sanitized["html"]
    assert "<script" not in sanitized["html"]

    rendered = render_document_html(
        html="<div><h1>{{docHeading}}</h1>{{#items}}<span>{{itemNumber}}:{{itemName}}</span>{{/items}}{{unknownSlot}}</div>",
        css="",
        doc={
            "doc_number": "QT-2027-0001",
            "kind": "quotation",
            "title": "Test",
            "status": "draft",
            "created_at": "2027-01-01",
            "customer_name": "Budi",
            "currency": "IDR",
            **totals,
        },
        brand_kit={"company_name": "Kopi Nusantara", "accent_color": "#2563eb"},
    )
    assert "01:Paket A" in rendered["html"]
    assert "unknownSlot" in rendered["missing_custom_keys"]


def test_marketing_catalog_and_advisor():
    assert strip_markdown_snippet("**Hello** [World](https://a.com)") == "Hello World"
    funnel = build_initial_funnel_state("ig_wa_bridge", "Promo Q1", "promo_q1")
    assert len(funnel["funnel_steps"]) == 4

    groups, sources = prefill_brief_groups(
        [{"heading": "H", "hint": "", "cards": [{"cardId": "c1", "title": "T", "hint": "", "foundationCardKey": "gw_value_proposition"}]}],
        {"gw_value_proposition": "Kopi segar tiap hari"},
    )
    assert sources == ["gw_value_proposition"]
    assert groups[0]["cards"][0]["prefilledFromFoundation"] is True

    assert classify_post_review_bucket("needs_review", "Ubah warna", "2027-01-01") == "changes_requested"
    counts = compute_review_counts([
        {"status": "approved", "review_note": None, "reviewed_at": "2027-01-01"},
        {"status": "needs_review", "review_note": "Fix CTA", "reviewed_at": "2027-01-01"},
        {"status": "draft", "review_note": None, "reviewed_at": None},
    ])
    assert counts == {"total": 3, "waiting": 1, "approved": 1, "changes_requested": 1}

    recs = compute_marketing_recommendations(
        has_strategy_report=False,
        strategy_session_count=0,
        synced_foundation_stages=set(),
        briefs=[],
        campaigns=[],
        landing_pages=[],
        social_posts=[],
    )
    assert len(recs) >= 4
    assert recs[0]["severity"] == "high"
