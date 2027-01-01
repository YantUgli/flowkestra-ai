export type CrmTicketStage =
  | "new"
  | "ai_investigating"
  | "waiting_customer"
  | "escalated_human"
  | "resolved";

export type CrmTicketPriority = "urgent" | "high" | "medium" | "low";

export type CrmTicketCategory =
  | "billing_refund"
  | "delivery"
  | "technical"
  | "complaint"
  | "general";

export type CrmTicketSource =
  | "whatsapp"
  | "chatbot"
  | "manual"
  | "ai_copilot";

export const CRM_TICKET_STAGES: ReadonlyArray<{
  id: CrmTicketStage;
  name: string;
  color: string;
  order: number;
}> = [
  { id: "new", name: "New Ticket", color: "#64748b", order: 0 },
  {
    id: "ai_investigating",
    name: "AI Investigating",
    color: "#3b82f6",
    order: 1,
  },
  {
    id: "waiting_customer",
    name: "Waiting on Customer",
    color: "#f59e0b",
    order: 2,
  },
  {
    id: "escalated_human",
    name: "Escalated / Human",
    color: "#ef4444",
    order: 3,
  },
  { id: "resolved", name: "Resolved", color: "#10b981", order: 4 },
];

export const SLA_HOURS_BY_PRIORITY: Record<CrmTicketPriority, number> = {
  urgent: 1,
  high: 4,
  medium: 12,
  low: 24,
};

export const PRIORITY_RANK: Record<CrmTicketPriority, number> = {
  low: 1,
  medium: 2,
  high: 3,
  urgent: 4,
};

export function computeSlaDueAt(
  priority: CrmTicketPriority,
  baseMs: number = Date.now(),
): string {
  const hours = SLA_HOURS_BY_PRIORITY[priority] ?? 12;
  return new Date(baseMs + hours * 60 * 60 * 1000).toISOString();
}

export function formatTicketNumber(seq: number): string {
  const safeSeq = Math.max(1, Math.floor(seq));
  return `TK-${1000 + safeSeq}`;
}

export function parseTicketNumberSeq(ticketNumber: string): number {
  const match = /^TK-(\d+)$/i.exec(ticketNumber.trim());
  if (!match) return 0;
  const num = Number(match[1]);
  if (!Number.isFinite(num) || num <= 1000) return 0;
  return num - 1000;
}

const REFUND_BILLING_TERMS = [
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
];

const COMPLAINT_ESCALATION_TERMS = [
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
];

const DELIVERY_TERMS = [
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
];

const TECHNICAL_TERMS = [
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
];

const GENERAL_ISSUE_TERMS = [
  "issue with",
  "problem with",
  "masalah dengan",
  "ada masalah",
  "ada kendala",
  "kendala",
  "need help with",
  "tolong bantu",
];

function containsPhrase(haystackLower: string, term: string): boolean {
  const clean = term.trim().toLowerCase();
  if (!clean) return false;
  // For very short words like "bug" or "batal", require word boundaries to avoid substrings.
  if (/^[a-z0-9]{1,5}$/.test(clean)) {
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`\\b${escaped}\\b`, "i").test(haystackLower);
  }
  return haystackLower.includes(clean);
}

function buildSuggestedTitle(
  category: CrmTicketCategory,
  messageText: string,
): string {
  const cleaned = messageText.replace(/\s+/g, " ").trim();
  const snippet = cleaned.slice(0, 72) + (cleaned.length > 72 ? "..." : "");
  const prefixByCategory: Record<CrmTicketCategory, string> = {
    billing_refund: "Billing / Refund",
    delivery: "Delivery Issue",
    technical: "Technical Issue",
    complaint: "Customer Complaint",
    general: "Support Request",
  };
  return snippet
    ? `${prefixByCategory[category]}: ${snippet}`
    : `${prefixByCategory[category]}`;
}

export type InboundSupportClassification = {
  isSupportIssue: boolean;
  category: CrmTicketCategory;
  priority: CrmTicketPriority;
  requiresHumanReview: boolean;
  reviewReason?: string;
  suggestedStage: CrmTicketStage;
  suggestedTitle: string;
};

/**
 * Classifies an inbound WhatsApp or Website AI Chatbot message in English or Bahasa Indonesia.
 * Refunds, billing disputes, cancellations, and escalation keywords require human review and pause AI.
 */
export function classifyInboundSupportMessage(
  text: string,
  escalationKeywords: string[] = [],
): InboundSupportClassification {
  const normalized = text.replace(/\s+/g, " ").trim();
  const lower = normalized.toLowerCase();

  if (!lower) {
    return {
      isSupportIssue: false,
      category: "general",
      priority: "low",
      requiresHumanReview: false,
      suggestedStage: "new",
      suggestedTitle: "Support Request",
    };
  }

  const matchedRefund = REFUND_BILLING_TERMS.find((t) =>
    containsPhrase(lower, t),
  );
  const matchedComplaint = COMPLAINT_ESCALATION_TERMS.find((t) =>
    containsPhrase(lower, t),
  );
  const matchedWorkspaceEsc = escalationKeywords.find((kw) =>
    containsPhrase(lower, kw),
  );

  // Check refund / billing first so "refund" + "complaint" stays categorized as billing_refund
  if (matchedRefund) {
    return {
      isSupportIssue: true,
      category: "billing_refund",
      priority:
        lower.includes("chargeback") ||
        lower.includes("double") ||
        lower.includes("scam") ||
        lower.includes("urgent")
          ? "urgent"
          : "high",
      requiresHumanReview: true,
      reviewReason: `Refund or billing request detected ("${matchedRefund}"). Human approval required.`,
      suggestedStage: "escalated_human",
      suggestedTitle: buildSuggestedTitle("billing_refund", normalized),
    };
  }

  if (matchedComplaint || matchedWorkspaceEsc) {
    const trigger = matchedComplaint ?? matchedWorkspaceEsc ?? "escalation";
    const isCancelOrRefundEsc =
      trigger.toLowerCase() === "refund" ||
      trigger.toLowerCase() === "cancel";
    const category: CrmTicketCategory = isCancelOrRefundEsc
      ? "billing_refund"
      : "complaint";
    const priority: CrmTicketPriority =
      lower.includes("angry") ||
      lower.includes("marah") ||
      lower.includes("scam") ||
      lower.includes("penipuan") ||
      lower.includes("urgent")
        ? "urgent"
        : "high";
    return {
      isSupportIssue: true,
      category,
      priority,
      requiresHumanReview: true,
      reviewReason: `Customer escalation keyword detected ("${trigger}"). Human review required.`,
      suggestedStage: "escalated_human",
      suggestedTitle: buildSuggestedTitle(category, normalized),
    };
  }

  const matchedDelivery = DELIVERY_TERMS.find((t) => containsPhrase(lower, t));
  if (matchedDelivery) {
    return {
      isSupportIssue: true,
      category: "delivery",
      priority: "high",
      requiresHumanReview: false,
      suggestedStage: "ai_investigating",
      suggestedTitle: buildSuggestedTitle("delivery", normalized),
    };
  }

  const matchedTech = TECHNICAL_TERMS.find((t) => containsPhrase(lower, t));
  if (matchedTech) {
    return {
      isSupportIssue: true,
      category: "technical",
      priority: lower.includes("down") || lower.includes("crash") ? "high" : "medium",
      requiresHumanReview: false,
      suggestedStage: "ai_investigating",
      suggestedTitle: buildSuggestedTitle("technical", normalized),
    };
  }

  const matchedGeneral = GENERAL_ISSUE_TERMS.find((t) =>
    containsPhrase(lower, t),
  );
  if (matchedGeneral) {
    return {
      isSupportIssue: true,
      category: "general",
      priority: "medium",
      requiresHumanReview: false,
      suggestedStage: "ai_investigating",
      suggestedTitle: buildSuggestedTitle("general", normalized),
    };
  }

  return {
    isSupportIssue: false,
    category: "general",
    priority: "low",
    requiresHumanReview: false,
    suggestedStage: "new",
    suggestedTitle: buildSuggestedTitle("general", normalized),
  };
}
