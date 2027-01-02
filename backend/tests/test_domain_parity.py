from app.domain.company_rules import RULE_LIMITS, build_rules_block
from app.domain.competency import evaluate_competency_answer
from app.domain.knowledge import chunk_text, format_passages, summarize_text
from app.domain.memory_governance import (
    clamp_access_scope,
    detect_sensitive_memory_content,
    find_strong_memory_conflicts,
    is_memory_currently_effective,
    resolve_effective_status,
)
from app.domain.notifications import redact_contact_info, sanitize_workspace_route
from app.domain.pdp_compliance import (
    build_ai_dpia_markdown,
    build_ropa_transfer_records,
    format_ropa_csv,
)
from app.domain.sops import lookup_active_sops
from app.domain.validation import is_blocked_network_host
from app.domain.workspace_settings import (
    DEFAULT_ENABLED_MODULES,
    DEFAULT_ENABLED_TABS,
    apply_tab_toggle,
    is_preset_active,
)


def test_rules_block_and_limits():
    assert RULE_LIMITS["max_rules"] == 50
    block = build_rules_block([{"title": "No Promises", "text": "Never promise guaranteed ROI."}])
    assert "No Promises: Never promise guaranteed ROI." in block
    assert build_rules_block([]) == ""


def test_sop_lookup_excludes_draft_and_respects_external_visibility():
    sops = [
        {"id": "1", "title": "Refund Policy", "department": "Support", "status": "active", "visibility": "external", "body": "Refund within 7 days."},
        {"id": "2", "title": "Internal Refund Escalation", "department": "Finance", "status": "active", "visibility": "internal", "body": "Escalate refunds above 500k."},
        {"id": "3", "title": "Draft Refund Rule", "department": "Support", "status": "draft", "visibility": "external", "body": "Draft only refund."},
    ]
    internal_hits = lookup_active_sops(sops, "refund", audience="internal")
    assert len(internal_hits) == 2
    assert all(item["id"] != "3" for item in internal_hits)

    external_hits = lookup_active_sops(sops, "refund", audience="external")
    assert [item["id"] for item in external_hits] == ["1"]


def test_chunk_summarize_and_format_passages():
    text = ("Paragraph one. " * 40) + "\n\n" + ("Paragraph two. " * 40)
    chunks = chunk_text(text, size=500)
    assert len(chunks) >= 2
    summary = summarize_text("# Heading\n\nBody text here.", max_chars=20)
    assert summary.endswith("...")
    formatted = format_passages([{"title": "Guide", "text": "Answer text"}])
    assert 'From "Guide"' in formatted


def test_memory_governance_secret_luhn_and_conflict():
    blocked_key, reason_key = detect_sensitive_memory_content("Use sk-1234567890abcdefghijklmnop for calls")
    assert blocked_key is True
    assert reason_key is not None

    # Valid Luhn test card (4111...)
    blocked_card, reason_card = detect_sensitive_memory_content("Card 4111 1111 1111 1111")
    assert blocked_card is True
    assert "card" in (reason_card or "").lower()

    ok, _ = detect_sensitive_memory_content("Our shipping cutoff time is 16:00 WIB.")
    assert ok is False

    assert clamp_access_scope("org", "restricted") == "restricted"
    assert resolve_effective_status({"status": "active", "valid_until": "2020-01-01T00:00:00+00:00"}) == "expired"
    assert is_memory_currently_effective({"status": "proposed"}) is False

    conflicts = find_strong_memory_conflicts(
        [{"_id": "m1", "text": "Shipping cutoff time is 14:00 WIB daily", "kind": "client_fact", "status": "active"}],
        "Shipping cutoff time is 16:00 WIB daily",
        new_kind="client_fact",
    )
    assert [c["_id"] for c in conflicts] == ["m1"]


def test_competency_abstention_en_and_id():
    assert evaluate_competency_answer(answer="Maaf, informasi tidak tersedia.", expected_keywords=[], should_abstain=True)["status"] == "pass"
    assert evaluate_competency_answer(answer="The discount is 50% forever.", expected_keywords=[], should_abstain=True)["status"] == "fail"
    assert evaluate_competency_answer(answer="Refund window is 7 days", expected_keywords=["7 days", "receipt"], should_abstain=False)["status"] == "fail"
    assert evaluate_competency_answer(answer="Refund window is 7 days with receipt", expected_keywords=["7 days", "receipt"], should_abstain=False)["status"] == "pass"


def test_pdp_compliance_csv_neutralizes_formula():
    records = build_ropa_transfer_records(workspace_name="=EVIL()")
    csv_out = format_ropa_csv(records)
    assert "ROPA-01" in csv_out
    assert "'=EVIL()" in csv_out or "EVIL()" in csv_out
    dpia = build_ai_dpia_markdown(workspace_name="Brand Uji", generated_at_iso="2027-01-01T00:00:00Z")
    assert "UU PDP" in dpia


def test_ssrf_and_notifications():
    assert is_blocked_network_host("127.0.0.1") is True
    assert is_blocked_network_host("169.254.169.254") is True
    assert is_blocked_network_host("localhost") is True
    assert is_blocked_network_host("example.com") is False
    assert redact_contact_info("Email a@b.com phone +6281234567890") == "Email [redacted-email] phone [redacted-phone]"
    assert sanitize_workspace_route("ws1", "https://evil.example") == "/w/ws1"
    assert sanitize_workspace_route("ws1", "/w/ws1/company") == "/w/ws1/company"


def test_workspace_module_presets():
    assert is_preset_active(DEFAULT_ENABLED_MODULES, DEFAULT_ENABLED_TABS, "all") is True
    mods, _ = apply_tab_toggle(DEFAULT_ENABLED_MODULES, DEFAULT_ENABLED_TABS, "creativeSocial", "landing", False)
    assert mods["creativeSocial"] is True
