"""Unit tests for Fase 3 pure domain logic ports."""
import pytest
from fastapi import HTTPException

from app.domain.crm_form_calc import (
    calculate_form_quote,
    format_quote_estimate_text,
    sanitize_raw_custom_css,
    sanitize_raw_custom_html,
)
from app.domain.crm_rotator_booking import (
    apply_rotator_template,
    build_wa_url,
    generate_booking_slots_for_date,
    pick_rotator_operator,
)
from app.domain.crm_shared import (
    clean_contact_field_definitions,
    detect_opt_in_keyword,
    detect_opt_out_keyword,
    extract_core_company_key,
    extract_work_email_domain,
    jid_to_phone,
    normalize_company_domain,
    normalize_company_name,
    normalize_phone,
    sanitize_contact_custom_fields,
)
from app.domain.crm_tickets import (
    append_entry_to_support_doc,
    classify_inbound_support_message,
    compute_sla_due_at,
    count_support_entries,
    format_support_report_entry,
    format_ticket_number,
    parse_ticket_number_seq,
)


def test_phone_jid_and_opt_keywords():
    assert normalize_phone("0812-3456-7890", indonesia_0_to_62=True) == "6281234567890"
    assert jid_to_phone("6281234567890@s.whatsapp.net") == "6281234567890"
    assert jid_to_phone("12345@lid") is None
    assert jid_to_phone("group@g.us") is None
    assert detect_opt_out_keyword("Berhenti!") == "berhenti"
    assert detect_opt_out_keyword("halo apa kabar") is None
    assert detect_opt_in_keyword("LANJUT.") == "lanjut"


def test_company_normalization_and_domain_guards():
    assert normalize_company_name("PT. Karya  Wood") == "pt karya wood"
    assert extract_core_company_key("PT. Karya Wood Tbk.") == "karya wood"
    assert normalize_company_domain("https://www.KopiNusantara.co.id/promo") == "kopinusantara.co.id"
    assert extract_work_email_domain("rina@gmail.com") is None
    assert extract_work_email_domain("rina@kopinusantara.co.id") == "kopinusantara.co.id"
    with pytest.raises(HTTPException):
        normalize_company_domain("gmail.com")
    with pytest.raises(HTTPException):
        normalize_company_domain("127.0.0.1")


def test_custom_field_definitions_and_sanitization():
    defs = clean_contact_field_definitions(
        [
            {"key": "budget_tier", "label": "Budget Tier", "type": "select", "options": ["Basic", "Pro"]},
            {"key": "launch_date", "label": "Launch Date", "type": "date"},
        ]
    )
    cleaned = sanitize_contact_custom_fields(
        {"budget_tier": "Pro", "launch_date": "2027-02-01", "legacy_note": "ok"},
        defs,
    )
    assert cleaned == {"budget_tier": "Pro", "launch_date": "2027-02-01", "legacy_note": "ok"}
    with pytest.raises(HTTPException):
        sanitize_contact_custom_fields({"budget_tier": "InvalidTier"}, defs)


def test_quote_calculator_and_xss_sanitizer():
    fields = [
        {"id": "qty", "label": "Jumlah Cup", "type": "number", "pricingMode": "per_unit", "unitPrice": 15000, "unitLabel": "cup"},
        {
            "id": "addons",
            "label": "Add-on",
            "type": "checkbox",
            "pricingMode": "fixed_option",
            "optionPrices": {"Custom Sleeve": 50000, "Barista": 200000},
        },
        {
            "id": "urgency",
            "label": "Urgency",
            "type": "select",
            "pricingMode": "multiplier",
            "optionPrices": {"Express": 1.2},
        },
    ]
    quote = calculate_form_quote(
        fields,
        {"mode": "quote_calculator", "currency": "IDR", "basePrice": 100000, "estimateRangePercent": 10},
        {"qty": 10, "addons": "Custom Sleeve, Barista", "urgency": "Express"},
    )
    # (100000 + 150000 + 50000 + 200000) * 1.2 = 600000
    assert quote["enabled"] is True
    assert quote["total"] == 600000
    assert quote["minTotal"] == 540000
    assert quote["maxTotal"] == 660000
    assert " - " in format_quote_estimate_text(quote)

    safe_html = sanitize_raw_custom_html('<div onclick="alert(1)">OK<script>evil()</script><a href="javascript:alert(2)">x</a></div>')
    assert "<script" not in (safe_html or "").lower()
    assert "onclick" not in (safe_html or "").lower()
    assert "javascript:" not in (safe_html or "").lower()

    safe_css = sanitize_raw_custom_css("@import url('http://evil'); .a { color: red; background: expression(alert(1)); }")
    assert "@import" not in (safe_css or "").lower()
    assert "expression(" not in (safe_css or "").lower()


def test_tickets_classifier_sla_and_support_markdown():
    assert format_ticket_number(1) == "TK-1001"
    assert parse_ticket_number_seq("TK-1042") == 42
    assert compute_sla_due_at("urgent").endswith("+00:00")

    refund = classify_inbound_support_message("Saya mau minta refund karena double charge!")
    assert refund["is_support_issue"] is True
    assert refund["category"] == "billing_refund"
    assert refund["priority"] == "urgent"
    assert refund["requires_human_review"] is True
    assert refund["suggested_stage"] == "escalated_human"

    delivery = classify_inbound_support_message("Paket saya belum sampai dari kemarin")
    assert delivery["category"] == "delivery"
    assert delivery["requires_human_review"] is False

    normal = classify_inbound_support_message("Halo, apakah buka hari Minggu?")
    assert normal["is_support_issue"] is False

    entry = format_support_report_entry(kind="bug", title="Tombol macet", summary="Tidak merespons di mobile")
    doc = append_entry_to_support_doc("", entry)
    assert count_support_entries(doc) == 1
    assert "—" not in doc


def test_rotator_wa_url_and_booking_slots():
    ops = [
        {"id": "1", "name": "Rina", "phone": "6281111111", "active": True},
        {"id": "2", "name": "Budi", "phone": "6282222222", "active": True},
        {"id": "3", "name": "Off", "phone": "6283333333", "active": False},
    ]
    op1, idx1 = pick_rotator_operator(ops, "round_robin", 0)
    op2, idx2 = pick_rotator_operator(ops, "round_robin", idx1)
    assert op1["name"] == "Rina" and op2["name"] == "Budi" and idx2 == 0
    msg = apply_rotator_template("Halo [oname] dari [utm_source]", oname="Rina", utm_source="ig")
    assert msg == "Halo Rina dari ig"
    assert build_wa_url("6281111111", msg).startswith("https://wa.me/6281111111?text=")

    # 2027-01-04 is Monday (JS dow=1)
    slots = generate_booking_slots_for_date(
        date_str="2027-01-04",
        duration_minutes=60,
        buffer_minutes=0,
        working_days=[1, 2, 3, 4, 5],
        start_time="09:00",
        end_time="11:00",
        blocked_dates=[],
        tz_offset_minutes=420,
        existing_bookings=[
            {"start_at": "2027-01-04T02:00:00Z", "end_at": "2027-01-04T03:00:00Z", "status": "confirmed"}
        ],
    )
    assert len(slots) == 2
    assert slots[0]["available"] is False
    assert slots[1]["available"] is True
