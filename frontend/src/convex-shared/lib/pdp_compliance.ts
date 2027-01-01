export const DEFAULT_UU_PDP_CONSENT = {
  enabled: false,
  requireServiceConsent: true,
  serviceConsentLabel:
    "I consent to my contact details being processed to fulfill this request/booking (UU PDP Law No. 27/2022).",
  marketingConsentEnabled: true,
  marketingConsentLabel:
    "I agree to receive promotional updates and follow-ups via WhatsApp or email (optional).",
  crossBorderConsentEnabled: true,
  crossBorderConsentLabel:
    "I acknowledge that AI-assisted responses may process inquiry text via secure international cloud sub-processors (Art. 56 UU PDP).",
};

export interface RopaTransferRecord {
  activityId: string;
  processingActivity: string;
  lawfulBasis: string;
  dataCategories: string;
  processorVendor: string;
  destinationJurisdiction: string;
  transferMechanism: string;
  retentionSchedule: string;
  technicalSafeguards: string;
  volumeThisMonth: number;
}

export function buildRopaTransferRecords(params: {
  workspaceName: string;
  formsCount: number;
  unbundledConsentFormsCount: number;
  consentedContactsCount: number;
  whatsappChannelsCount: number;
  metaCloudChannelsCount: number;
  aiRunsThisMonth: number;
}): RopaTransferRecord[] {
  return [
    {
      activityId: "ROPA-01",
      processingActivity: `${params.workspaceName} — Lead Capture & CRM Intake (${params.formsCount} forms, ${params.unbundledConsentFormsCount} UU PDP unbundled)`,
      lawfulBasis: "Explicit Unbundled Consent (Art. 20(2)(a) UU PDP & PP 33/2026)",
      dataCategories: "Name, phone number, email, company, inquiry notes, consent timestamp",
      processorVendor: "Convex Cloud (Workspace Database)",
      destinationJurisdiction: "United States / AWS Cloud",
      transferMechanism: "Art. 56(3) Binding Safeguards + Explicit Subject Consent",
      retentionSchedule: "Active customer lifecycle + 24 months or upon erasure request",
      technicalSafeguards: "Workspace isolation, RBAC, TLS in transit, encrypted storage",
      volumeThisMonth: params.consentedContactsCount,
    },
    {
      activityId: "ROPA-02",
      processingActivity: `${params.workspaceName} — AI Co-Pilot & Automated Reply Assistance`,
      lawfulBasis: "Contractual Necessity / Explicit Consent (Art. 20 UU PDP)",
      dataCategories: "Customer inquiry text, conversation history, scoped knowledge context",
      processorVendor: "OpenAI API (Cloud LLM Processor)",
      destinationJurisdiction: "United States",
      transferMechanism: "Art. 56(3) Data Processing Addendum + Zero-Training API Safeguards",
      retentionSchedule: "30-day API abuse logs (zero model training); workspace audit trail",
      technicalSafeguards: "Untrusted input isolation, Ancillary Scope guardrails, HITL approval gates",
      volumeThisMonth: params.aiRunsThisMonth,
    },
    {
      activityId: "ROPA-03",
      processingActivity: `${params.workspaceName} — WhatsApp Customer Messaging (${params.whatsappChannelsCount} lines, ${params.metaCloudChannelsCount} Official Meta Cloud)`,
      lawfulBasis: "Explicit Consent / Customer Service Inquiry",
      dataCategories: "WhatsApp phone number, display name, message content, opt-out status",
      processorVendor:
        params.metaCloudChannelsCount > 0
          ? "Meta Platforms (WhatsApp Cloud API)"
          : "Workspace WhatsApp Gateway",
      destinationJurisdiction: "United States / Global Edge",
      transferMechanism: "Art. 56 Meta WhatsApp Business Data Processing Terms",
      retentionSchedule: "Until contact opt-out or deletion request",
      technicalSafeguards: "Opt-out enforcement, Ancillary Bot Guardrails, ConfirmDelete gates",
      volumeThisMonth: params.whatsappChannelsCount,
    },
  ];
}

function escapeCsvCell(value: string | number): string {
  const s = String(value);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function formatRopaCsv(records: RopaTransferRecord[]): string {
  const headers = [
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
  ];
  const rows = records.map((r) =>
    [
      r.activityId,
      r.processingActivity,
      r.lawfulBasis,
      r.dataCategories,
      r.processorVendor,
      r.destinationJurisdiction,
      r.transferMechanism,
      r.retentionSchedule,
      r.technicalSafeguards,
      r.volumeThisMonth,
    ]
      .map(escapeCsvCell)
      .join(","),
  );
  return [headers.map(escapeCsvCell).join(","), ...rows].join("\n");
}

export function buildAiDpiaMarkdown(params: {
  workspaceName: string;
  generatedAtIso: string;
  activeAgentsCount: number;
  unbundledConsentFormsCount: number;
  metaCloudChannelsCount: number;
}): string {
  return `# AI Data Protection Impact Assessment (DPIA)
**Regulation:** Indonesia Law No. 27/2022 (UU PDP) & Government Regulation No. 33/2026 (Effective Jan 16, 2027)
**Workspace / Controller:** ${params.workspaceName}
**Generated:** ${params.generatedAtIso}

---

## 1. Scope & Purpose of AI Processing
- **Active AI Agents:** ${params.activeAgentsCount}
- **Unbundled Consent Forms Enabled:** ${params.unbundledConsentFormsCount}
- **Official Meta Cloud API Lines:** ${params.metaCloudChannelsCount}
- **Purpose:** Assisting human staff with customer inquiries, appointment bookings, lead qualification, and internal SOP retrieval.

## 2. High-Risk Triggers Assessed (PP 33/2026)
- Automated text generation and lead scoring via LLM APIs.
- Cross-border transmission of inquiry text to international AI and messaging sub-processors (OpenAI, Convex, Meta).

## 3. Built-In Technical & Organizational Safeguards
1. **Unbundled Explicit Consent (PP 33/2026):** Forms Studio supports separate, unchecked-by-default checkboxes for (a) Core Service Processing, (b) Optional Marketing/WhatsApp, and (c) Cross-Border AI Processing with timestamped audit logs.
2. **Human-in-the-Loop (HITL) & ConfirmDelete Gates:** High-impact actions (broadcasts, stage mutations, record deletions) require explicit human confirmation.
3. **Prompt-Injection & Scope Guardrails:** External customer messages are isolated inside \`<untrusted_customer_message>\` boundaries and governed by Meta 2026 Ancillary Scope rules.
4. **Access Control & Auditability:** Role-based access control (Owner/Admin/Member/Viewer), immutable Decision Lineage logs, and opt-out enforcement.

## 4. 3x24 Hour Breach & Data Subject Rights Readiness
- **Breach Notification Clock:** Internal incident escalation and written notification to affected data subjects and the PDP supervisory authority within **3 x 24 hours (72 hours)** of discovery (including data corruption or loss of access per PP 33/2026).
- **Data Subject Rights:** Contact opt-out, correction, and deletion supported via CRM Contacts & Activity & Audits.
`;
}
