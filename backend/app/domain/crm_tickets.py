"""1:1 port of convex/lib/crm_tickets.ts and convex/lib/support_report.ts."""
from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone
from typing import Any
from urllib.parse import urlparse

CRM_TICKET_STAGES: list[dict[str, Any]] = [
    {"id": "new", "name": "New Ticket", "color": "#64748b", "order": 0},
    {"id": "ai_investigating", "name": "AI Investigating", "color": "#3b82f6", "order": 1},
    {"id": "waiting_customer", "name": "Waiting on Customer", "color": "#f59e0b", "order": 2},
    {"id": "escalated_human", "name": "Escalated / Human", "color": "#ef4444", "order": 3},
    {"id": "resolved", "name": "Resolved", "color": "#10b981", "order": 4},
]

SLA_HOURS_BY_PRIORITY: dict[str, int] = {
    "urgent": 1,
    "high": 4,
    "medium": 12,
    "low": 24,
}

PRIORITY_RANK: dict[str, int] = {
    "low": 1,
    "medium": 2,
    "high": 3,
    "urgent": 4,
}

REFUND_BILLING_TERMS = (
    "refund",
    "uang kembali",
    "kembalikan dana",
    "minta balik uang",
    "chargeback",
    "double charge",
    "tagihan salah",
    "overcharged",
    "cancel order",
    "cancel subscription",
    "batalkan pesanan",
    "minta batal",
)

COMPLAINT_ESCALATION_TERMS = (
    "complaint",
    "komplain",
    "angry",
    "marah",
    "kecewa",
    "disappointed",
    "manager",
    "supervisor",
    "speak to someone",
    "human agent",
    "scam",
    "penipuan",
    "terrible service",
    "layanan buruk",
)

DELIVERY_TERMS = (
    "belum sampai",
    "late delivery",
    "telat kirim",
    "pengiriman telat",
    "pengiriman bermasalah",
    "missing item",
    "wrong item",
    "barang salah",
    "barang kurang",
    "paket hilang",
    "rusak",
    "broken",
    "damaged",
    "cacat",
)

TECHNICAL_TERMS = (
    "error",
    "bug",
    "crash",
    "not working",
    "tidak bisa",
    "gagal login",
    "can't login",
    "cant login",
    "cannot login",
    "system down",
    "down terus",
)

GENERAL_ISSUE_TERMS = (
    "issue with",
    "problem with",
    "masalah dengan",
    "ada masalah",
    "ada kendala",
    "kendala",
    "need help with",
    "tolong bantu",
)


def compute_sla_due_at(priority: str, base_dt: datetime | None = None) -> str:
    hours = SLA_HOURS_BY_PRIORITY.get(priority, 12)
    origin = base_dt or datetime.now(timezone.utc)
    return (origin + timedelta(hours=hours)).isoformat()


def format_ticket_number(seq: int) -> str:
    safe_seq = max(1, int(seq))
    return f"TK-{1000 + safe_seq}"


def parse_ticket_number_seq(ticket_number: str) -> int:
    match = re.match(r"^TK-(\d+)$", (ticket_number or "").strip(), flags=re.IGNORECASE)
    if not match:
        return 0
    num = int(match.group(1))
    return num - 1000 if num > 1000 else 0


def _contains_phrase(haystack_lower: str, term: str) -> bool:
    clean = (term or "").strip().lower()
    if not clean:
        return False
    if re.match(r"^[a-z0-9]{1,5}$", clean):
        return bool(re.search(rf"\b{re.escape(clean)}\b", haystack_lower, flags=re.IGNORECASE))
    return clean in haystack_lower


def _build_suggested_title(category: str, message_text: str) -> str:
    cleaned = re.sub(r"\s+", " ", (message_text or "")).strip()
    snippet = cleaned[:72] + ("..." if len(cleaned) > 72 else "")
    prefix_map = {
        "billing_refund": "Billing / Refund",
        "delivery": "Delivery Issue",
        "technical": "Technical Issue",
        "complaint": "Customer Complaint",
        "general": "Support Request",
    }
    prefix = prefix_map.get(category, "Support Request")
    return f"{prefix}: {snippet}" if snippet else prefix


def classify_inbound_support_message(
    text: str,
    escalation_keywords: list[str] | None = None,
) -> dict[str, Any]:
    normalized = re.sub(r"\s+", " ", (text or "")).strip()
    lower = normalized.lower()
    if not lower:
        return {
            "is_support_issue": False,
            "category": "general",
            "priority": "low",
            "requires_human_review": False,
            "review_reason": None,
            "suggested_stage": "new",
            "suggested_title": "Support Request",
        }

    matched_refund = next((t for t in REFUND_BILLING_TERMS if _contains_phrase(lower, t)), None)
    if matched_refund:
        priority = (
            "urgent"
            if any(k in lower for k in ("chargeback", "double", "scam", "urgent"))
            else "high"
        )
        return {
            "is_support_issue": True,
            "category": "billing_refund",
            "priority": priority,
            "requires_human_review": True,
            "review_reason": f'Refund or billing request detected ("{matched_refund}"). Human approval required.',
            "suggested_stage": "escalated_human",
            "suggested_title": _build_suggested_title("billing_refund", normalized),
        }

    matched_complaint = next((t for t in COMPLAINT_ESCALATION_TERMS if _contains_phrase(lower, t)), None)
    matched_ws_esc = next((kw for kw in (escalation_keywords or []) if _contains_phrase(lower, kw)), None)
    if matched_complaint or matched_ws_esc:
        trigger = matched_complaint or matched_ws_esc or "escalation"
        category = "billing_refund" if trigger.lower() in {"refund", "cancel"} else "complaint"
        priority = (
            "urgent"
            if any(k in lower for k in ("angry", "marah", "scam", "penipuan", "urgent"))
            else "high"
        )
        return {
            "is_support_issue": True,
            "category": category,
            "priority": priority,
            "requires_human_review": True,
            "review_reason": f'Customer escalation keyword detected ("{trigger}"). Human review required.',
            "suggested_stage": "escalated_human",
            "suggested_title": _build_suggested_title(category, normalized),
        }

    matched_delivery = next((t for t in DELIVERY_TERMS if _contains_phrase(lower, t)), None)
    if matched_delivery:
        return {
            "is_support_issue": True,
            "category": "delivery",
            "priority": "high",
            "requires_human_review": False,
            "review_reason": None,
            "suggested_stage": "ai_investigating",
            "suggested_title": _build_suggested_title("delivery", normalized),
        }

    matched_tech = next((t for t in TECHNICAL_TERMS if _contains_phrase(lower, t)), None)
    if matched_tech:
        priority = "high" if ("down" in lower or "crash" in lower) else "medium"
        return {
            "is_support_issue": True,
            "category": "technical",
            "priority": priority,
            "requires_human_review": False,
            "review_reason": None,
            "suggested_stage": "ai_investigating",
            "suggested_title": _build_suggested_title("technical", normalized),
        }

    matched_general = next((t for t in GENERAL_ISSUE_TERMS if _contains_phrase(lower, t)), None)
    if matched_general:
        return {
            "is_support_issue": True,
            "category": "general",
            "priority": "medium",
            "requires_human_review": False,
            "review_reason": None,
            "suggested_stage": "ai_investigating",
            "suggested_title": _build_suggested_title("general", normalized),
        }

    return {
        "is_support_issue": False,
        "category": "general",
        "priority": "low",
        "requires_human_review": False,
        "review_reason": None,
        "suggested_stage": "new",
        "suggested_title": _build_suggested_title("general", normalized),
    }


# ---------------------------------------------------------------------------
# Support feedback markdown helpers (convex/lib/support_report.ts)
# ---------------------------------------------------------------------------

SUPPORT_DOC_MAX_CHARS = 200_000
DEFAULT_SUPPORT_DOC_HEADER = (
    "# Flowkestra Support & Feedback Report\n\n"
    "_Log bug dan permintaan fitur saat pengujian lintas workspace. "
    "Salin laporan ini atau arsipkan saat satu siklus pengujian selesai._"
)


def sanitize_safe_image_url(url: str | None) -> str | None:
    if not url:
        return None
    trimmed = url.strip()[:1200]
    if not trimmed:
        return None
    parsed = urlparse(trimmed)
    if parsed.scheme in {"http", "https"} and parsed.netloc:
        return trimmed
    return None


def format_support_report_entry(
    *,
    kind: str,
    title: str,
    summary: str,
    steps_or_context: str | None = None,
    page_path: str | None = None,
    page_title: str | None = None,
    workspace_name: str | None = None,
    severity: str | None = None,
    screenshot_url: str | None = None,
    via: str = "Manual",
    created_at_dt: datetime | None = None,
) -> str:
    tag = "REQUEST" if kind == "request" else "BUG"
    ts_dt = created_at_dt or datetime.now(timezone.utc)
    ts = ts_dt.strftime("%Y-%m-%d %H:%M UTC")
    screen_parts = [
        p
        for p in [
            (page_title or "").strip(),
            f"`{page_path.strip()}`" if page_path and page_path.strip() else "",
            f"Workspace: {workspace_name.strip()}" if workspace_name and workspace_name.strip() else "",
        ]
        if p
    ]
    lines = [
        "---",
        f"### [{tag}] {title.strip()}",
        f"- **Logged:** {ts}",
    ]
    if severity in {"low", "medium", "high"}:
        lines.append(f"- **Severity:** {severity}")
    lines.append(f"- **Via:** {via.strip() or 'Manual'}")
    if screen_parts:
        lines.append(f"- **Screen:** {' - '.join(screen_parts)}")
    lines.extend(["", f"**Summary:** {summary.strip()}"])
    if steps_or_context and steps_or_context.strip():
        lines.extend(["", f"**Details / Steps:** {steps_or_context.strip()}"])
    safe_url = sanitize_safe_image_url(screenshot_url)
    if safe_url:
        alt = re.sub(r"[\r\n\[\]]+", " ", title).strip()[:80] or "Screenshot"
        lines.extend(["", f"![{alt}]({safe_url})"])
    return "\n".join(lines)


def append_entry_to_support_doc(existing_content: str, markdown_block: str) -> str:
    base = existing_content.rstrip() if existing_content.strip() else DEFAULT_SUPPORT_DOC_HEADER
    block = markdown_block.strip()
    if not block:
        return base
    combined = f"{base}\n\n{block}"
    if len(combined) <= SUPPORT_DOC_MAX_CHARS:
        return combined
    return combined[-SUPPORT_DOC_MAX_CHARS:]


def count_support_entries(content: str) -> int:
    return len(re.findall(r"^### \[(BUG|REQUEST)\]", content or "", flags=re.IGNORECASE | re.MULTILINE))
