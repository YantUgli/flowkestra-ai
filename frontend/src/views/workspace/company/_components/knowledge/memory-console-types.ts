import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  ACCESS_SCOPE_LABELS,
  MEMORY_GOVERNANCE_KIND_LABELS,
  MEMORY_STATUS_LABELS,
  type MemoryAccessScope,
  type MemoryGovernanceKind,
  type MemoryLifecycleStatus,
} from "@/convex/lib/memory_governance.ts";

export type MemoryConsoleView = "active" | "review" | "recheck" | "history";

export type CompanyMemoryAlternative = {
  option: string;
  reasonRejected: string;
};

export type CompanyMemoryRow = {
  _id: Id<"companyMemories">;
  text: string;
  kind?: MemoryGovernanceKind | string;
  status?: MemoryLifecycleStatus | string;
  rationale?: string;
  alternatives?: CompanyMemoryAlternative[];
  validFrom?: string;
  validUntil?: string;
  reviewAfter?: string;
  sourceRoomName?: string;
  sourceQuote?: string;
  confidence?: number;
  accessScope?: MemoryAccessScope | string;
  department?: string;
  decidedByName?: string;
  approvedByName?: string;
  supersededAt?: string;
  supersededBy?: Id<"companyMemories">;
  supersededByText?: string;
  retractedReason?: string;
  reviewedAt?: string;
  createdAt: string;
};

export type AgentProposedRow = {
  _id: Id<"agentMemories">;
  agentId: Id<"agents">;
  agentName: string;
  text: string;
  kind?: string;
  rationale?: string;
  confidence?: number;
  sourceRoomName?: string;
  createdAt: string;
};

export type PromotionRow = {
  _id: Id<"companyPromotionRequests">;
  roomId: Id<"rooms">;
  roomName: string;
  kind: "doc" | "memory";
  title: string;
  content: string;
  memoryKind?: string;
  requestedByName: string;
  rationale?: string;
  validFrom?: string;
  validUntil?: string;
  accessScope?: MemoryAccessScope | string;
  sourceQuote?: string;
  confidence?: number;
  conflictMemoryId?: Id<"companyMemories">;
  conflictStatement?: string;
};

export type CompanyMemoryOverview = {
  isAdmin: boolean;
  active: CompanyMemoryRow[];
  scheduled: CompanyMemoryRow[];
  proposed: CompanyMemoryRow[];
  needsRecheck: CompanyMemoryRow[];
  history: CompanyMemoryRow[];
  agentProposed: AgentProposedRow[];
  pendingPromotions: PromotionRow[];
};

export type KnowledgeGovernanceSettings = {
  ragEnabled: boolean;
  topK: number;
  memoryEnabled: boolean;
  maxMemories: number;
  reviewDaysDecision?: number;
  reviewDaysFact?: number;
  reviewDaysPreference?: number;
  autoActivateConfidence?: number;
};

export type CompanyScopeOption = Exclude<MemoryAccessScope, "private">;

export const COMPANY_SCOPE_OPTIONS: ReadonlyArray<{
  value: CompanyScopeOption;
  label: string;
  hint: string;
}> = [
  {
    value: "org",
    label: ACCESS_SCOPE_LABELS.org,
    hint: "Visible to all teammates and workspace agents",
  },
  {
    value: "team",
    label: ACCESS_SCOPE_LABELS.team,
    hint: "Limited to a specific department or room",
  },
  {
    value: "restricted",
    label: ACCESS_SCOPE_LABELS.restricted,
    hint: "Only admins and workspace owners",
  },
];

export const MEMORY_KIND_OPTIONS: ReadonlyArray<{
  value: MemoryGovernanceKind;
  label: string;
}> = [
  { value: "decision", label: MEMORY_GOVERNANCE_KIND_LABELS.decision },
  { value: "client_fact", label: MEMORY_GOVERNANCE_KIND_LABELS.client_fact },
  { value: "preference", label: MEMORY_GOVERNANCE_KIND_LABELS.preference },
  { value: "constraint", label: MEMORY_GOVERNANCE_KIND_LABELS.constraint },
  { value: "procedure", label: MEMORY_GOVERNANCE_KIND_LABELS.procedure },
  { value: "open_question", label: MEMORY_GOVERNANCE_KIND_LABELS.open_question },
];

export const RECHECK_DAY_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "default", label: "Automatic (by type)" },
  { value: "30", label: "30 days" },
  { value: "60", label: "60 days" },
  { value: "90", label: "90 days" },
  { value: "180", label: "180 days" },
  { value: "365", label: "1 year" },
];

export function normalizeMemoryView(raw: string | null): MemoryConsoleView {
  if (raw === "review") return "review";
  if (raw === "recheck") return "recheck";
  if (raw === "history") return "history";
  return "active";
}

export function getMemoryKindLabel(kind?: string): string {
  if (!kind) return "Fact";
  if (kind in MEMORY_GOVERNANCE_KIND_LABELS) {
    return MEMORY_GOVERNANCE_KIND_LABELS[kind as MemoryGovernanceKind];
  }
  return kind.replace(/_/g, " ");
}

export function getAccessScopeLabel(scope?: string, department?: string): string {
  const key = (scope ?? "org") as MemoryAccessScope;
  const base = key in ACCESS_SCOPE_LABELS ? ACCESS_SCOPE_LABELS[key] : ACCESS_SCOPE_LABELS.restricted;
  if (key === "team" && department?.trim()) {
    return `${base} · ${department.trim()}`;
  }
  return base;
}

export function getMemoryStatusLabel(status?: string): string {
  if (status === "retracted") return "Retired";
  if (status && status in MEMORY_STATUS_LABELS) {
    return MEMORY_STATUS_LABELS[status as MemoryLifecycleStatus];
  }
  return "Active";
}

export function formatShortDate(iso?: string): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(ms));
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function formatRecheckHint(reviewAfter?: string, validUntil?: string): string | null {
  const now = Date.now();
  if (validUntil) {
    const expMs = Date.parse(validUntil);
    if (!Number.isNaN(expMs)) {
      const daysLeft = Math.ceil((expMs - now) / DAY_MS);
      if (daysLeft <= 0) return "Expired";
      if (daysLeft <= 14) {
        return daysLeft === 1 ? "Expires tomorrow" : `Expires in ${daysLeft} days`;
      }
    }
  }
  if (reviewAfter) {
    const revMs = Date.parse(reviewAfter);
    if (!Number.isNaN(revMs)) {
      const daysLeft = Math.ceil((revMs - now) / DAY_MS);
      if (daysLeft < 0) {
        const overdue = Math.abs(daysLeft);
        return overdue === 1 ? "Check-in overdue by 1 day" : `Check-in overdue by ${overdue} days`;
      }
      if (daysLeft === 0) return "Check-in due today";
      if (daysLeft <= 30) {
        return daysLeft === 1 ? "Recheck tomorrow" : `Recheck in ${daysLeft} days`;
      }
      const formatted = formatShortDate(reviewAfter);
      return formatted ? `Recheck ${formatted}` : null;
    }
  }
  if (validUntil) {
    const formatted = formatShortDate(validUntil);
    return formatted ? `Expires ${formatted}` : null;
  }
  return null;
}

export function formatConfidenceLabel(confidence?: number): string | null {
  if (typeof confidence !== "number" || Number.isNaN(confidence)) return null;
  const pct = Math.round(Math.max(0, Math.min(1, confidence)) * 100);
  return `${pct}% sure`;
}

export function toDateInputValue(iso?: string): string {
  if (!iso) return "";
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  return new Date(ms).toISOString().slice(0, 10);
}

export function fromDateInputValue(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const ms = Date.parse(`${trimmed}T00:00:00.000Z`);
  if (Number.isNaN(ms)) return undefined;
  return new Date(ms).toISOString();
}
