"""1:1 port of convex/lib/pdp_compliance.ts (UU PDP No. 27/2022 & PP No. 33/2026)."""
from typing import Any


def build_ropa_transfer_records(
    *,
    workspace_name: str,
    forms_count: int = 0,
    unbundled_consent_forms_count: int = 0,
    consented_contacts_count: int = 0,
    whatsapp_channels_count: int = 0,
    meta_cloud_channels_count: int = 0,
    ai_runs_this_month: int = 0,
) -> list[dict[str, Any]]:
    return [
        {
            "activityId": "ROPA-01",
            "processingActivity": f"{workspace_name}: Lead Capture & CRM Intake ({forms_count} forms, {unbundled_consent_forms_count} UU PDP unbundled)",
            "lawfulBasis": "Explicit Unbundled Consent (Art. 20(2)(a) UU PDP & PP 33/2026)",
            "dataCategories": "Name, phone number, email, company, inquiry notes, consent timestamp",
            "processorVendor": "PostgreSQL / Neon (Workspace Database)",
            "destinationJurisdiction": "Singapore / Cloud Region",
            "transferMechanism": "Art. 56(3) Binding Safeguards + Explicit Subject Consent",
            "retentionSchedule": "Active customer lifecycle + 24 months or upon erasure request",
            "technicalSafeguards": "Workspace isolation, RBAC, TLS in transit, encrypted storage",
            "volumeThisMonth": consented_contacts_count,
        },
        {
            "activityId": "ROPA-02",
            "processingActivity": f"{workspace_name}: AI Co-Pilot & Automated Reply Assistance",
            "lawfulBasis": "Contractual Necessity / Explicit Consent (Art. 20 UU PDP)",
            "dataCategories": "Customer inquiry text, conversation history, scoped knowledge context",
            "processorVendor": "Configured Cloud LLM Processor",
            "destinationJurisdiction": "United States / Global Edge",
            "transferMechanism": "Art. 56(3) Data Processing Addendum + Zero-Training API Safeguards",
            "retentionSchedule": "30-day API abuse logs (zero model training); workspace audit trail",
            "technicalSafeguards": "Untrusted input isolation, Ancillary Scope guardrails, HITL approval gates",
            "volumeThisMonth": ai_runs_this_month,
        },
        {
            "activityId": "ROPA-03",
            "processingActivity": f"{workspace_name}: WhatsApp Customer Messaging ({whatsapp_channels_count} lines, {meta_cloud_channels_count} Official Meta Cloud)",
            "lawfulBasis": "Explicit Consent / Customer Service Inquiry",
            "dataCategories": "WhatsApp phone number, display name, message content, opt-out status",
            "processorVendor": "Meta Platforms (WhatsApp Cloud API)" if meta_cloud_channels_count > 0 else "Workspace WhatsApp Gateway",
            "destinationJurisdiction": "United States / Global Edge",
            "transferMechanism": "Art. 56 Meta WhatsApp Business Data Processing Terms",
            "retentionSchedule": "Until contact opt-out or deletion request",
            "technicalSafeguards": "Opt-out enforcement, Ancillary Bot Guardrails, ConfirmDelete gates",
            "volumeThisMonth": whatsapp_channels_count,
        },
    ]


def _escape_csv_cell(value: Any) -> str:
    s = str(value)
    # Neutralize CSV formula injection (=, +, -, @).
    if s and s[0] in ("=", "+", "-", "@"):
        s = f"'{s}"
    if any(ch in s for ch in (",", '"', "\n", "\r")):
        return f'"{s.replace(chr(34), chr(34) * 2)}"'
    return s


def format_ropa_csv(records: list[dict[str, Any]]) -> str:
    headers = [
        "Activity ID",
        "Processing Activity",
        "Lawful Basis",
        "Data Categories",
        "Processor / Sub-Processor",
        "Destination Jurisdiction",
        "Cross-Border Mechanism (Art. 56 UU PDP)",
        "Retention Schedule",
        "Technical Safeguards",
        "Observed Volume",
    ]
    rows = [
        ",".join(
            _escape_csv_cell(r[k])
            for k in (
                "activityId",
                "processingActivity",
                "lawfulBasis",
                "dataCategories",
                "processorVendor",
                "destinationJurisdiction",
                "transferMechanism",
                "retentionSchedule",
                "technicalSafeguards",
                "volumeThisMonth",
            )
        )
        for r in records
    ]
    return "\n".join([",".join(_escape_csv_cell(h) for h in headers), *rows])


def build_ai_dpia_markdown(
    *,
    workspace_name: str,
    generated_at_iso: str,
    active_agents_count: int = 0,
    unbundled_consent_forms_count: int = 0,
    meta_cloud_channels_count: int = 0,
) -> str:
    return (
        "# AI Data Protection Impact Assessment (DPIA)\n"
        "**Regulation:** Indonesia Law No. 27/2022 (UU PDP) & Government Regulation No. 33/2026 (Effective Jan 16, 2027)\n"
        f"**Workspace / Controller:** {workspace_name}\n"
        f"**Generated:** {generated_at_iso}\n\n"
        "---\n\n"
        "## 1. Scope & Purpose of AI Processing\n"
        f"- **Active AI Agents:** {active_agents_count}\n"
        f"- **Unbundled Consent Forms Enabled:** {unbundled_consent_forms_count}\n"
        f"- **Official Meta Cloud API Lines:** {meta_cloud_channels_count}\n"
        "- **Purpose:** Assisting human staff with customer inquiries, appointment bookings, lead qualification, and internal SOP retrieval.\n\n"
        "## 2. Built-In Technical & Organizational Safeguards\n"
        "1. **Unbundled Explicit Consent (PP 33/2026):** Separate checkboxes for Core Service, Optional Marketing, and Cross-Border AI.\n"
        "2. **Human-in-the-Loop (HITL) Gates:** High-impact actions require explicit human confirmation.\n"
        "3. **Secret & Payment Card Blocking:** Memory governance blocks API keys, JWTs, private keys, and Luhn-valid cards before persistence.\n"
        "4. **Access Control & Auditability:** Role-based access control (owner/admin/member/viewer) and Decision Lineage audit logs.\n\n"
        "## 3. 3x24 Hour Breach & Data Subject Rights Readiness\n"
        "- Internal incident escalation and written notification within **3 x 24 hours (72 hours)** of discovery.\n"
        "- Data subject correction, opt-out, and erasure supported via workspace administration.\n"
    )
