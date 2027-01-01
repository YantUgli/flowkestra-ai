/**
 * Enterprise AI Memory Governance helpers (pure, zero-DB, unit-testable).
 * Enforces deterministic access-scope clamping, secret blocking, time-aware
 * validity (validFrom / validUntil / reviewAfter), and safe conflict detection.
 */

export const MEMORY_ACCESS_SCOPES = ["private", "restricted", "team", "org"] as const;
export type MemoryAccessScope = (typeof MEMORY_ACCESS_SCOPES)[number];

export const ACCESS_SCOPE_LABELS: Record<MemoryAccessScope, string> = {
  org: "Everyone on Team",
  team: "Department / Room",
  restricted: "Admins & Owners Only",
  private: "Personal / Private",
};

/** Strictly ordered from narrowest (0) to widest (3). */
export const ACCESS_SCOPE_RANK: Record<MemoryAccessScope, number> = {
  private: 0,
  restricted: 1,
  team: 2,
  org: 3,
};

export const MEMORY_LIFECYCLE_STATUSES = [
  "proposed",
  "active",
  "superseded",
  "retracted",
  "expired",
] as const;
export type MemoryLifecycleStatus = (typeof MEMORY_LIFECYCLE_STATUSES)[number];

export const MEMORY_STATUS_LABELS: Record<MemoryLifecycleStatus, string> = {
  proposed: "Waiting for Review",
  active: "Active",
  superseded: "Replaced",
  retracted: "Retracted",
  expired: "Expired",
};

export const MEMORY_GOVERNANCE_KINDS = [
  "decision",
  "client_fact",
  "preference",
  "constraint",
  "procedure",
  "open_question",
] as const;
export type MemoryGovernanceKind = (typeof MEMORY_GOVERNANCE_KINDS)[number];

export const MEMORY_GOVERNANCE_KIND_LABELS: Record<MemoryGovernanceKind, string> = {
  decision: "Decision",
  client_fact: "Fact",
  preference: "Preference",
  constraint: "Rule / Constraint",
  procedure: "Procedure",
  open_question: "Open Question",
};

export const DEFAULT_AUTO_ACTIVATE_CONFIDENCE = 0.85;
export const MEMORY_TEXT_MAX = 500;
export const MEMORY_RATIONALE_MAX = 600;
export const MEMORY_SOURCE_QUOTE_MAX = 400;
export const MEMORY_MAX_ALTERNATIVES = 5;

export const DEFAULT_REVIEW_DAYS: Record<MemoryGovernanceKind, number> = {
  open_question: 30,
  preference: 60,
  client_fact: 90,
  constraint: 120,
  decision: 180,
  procedure: 180,
};

const DAY_MS = 24 * 60 * 60 * 1000;
const EXPIRING_SOON_DAYS = 14;

/** Never allows a memory to widen beyond its source room or document access scope. */
export function clampAccessScope(
  candidate: string | undefined,
  maxAllowed: MemoryAccessScope = "org",
): MemoryAccessScope {
  const safeCap: MemoryAccessScope =
    maxAllowed in ACCESS_SCOPE_RANK ? maxAllowed : "restricted";
  const safeCand: MemoryAccessScope =
    candidate && candidate in ACCESS_SCOPE_RANK
      ? (candidate as MemoryAccessScope)
      : "restricted";
  return ACCESS_SCOPE_RANK[safeCand] <= ACCESS_SCOPE_RANK[safeCap]
    ? safeCand
    : safeCap;
}

/** Computes default next review timestamp (ISO-8601 UTC) from kind & effective start date. */
export function computeDefaultReviewAfter(
  kind: string | undefined,
  validFromIso: string,
  customDays?: number,
): string {
  const baseMs = Date.parse(validFromIso);
  const startMs = Number.isNaN(baseMs) ? Date.now() : baseMs;
  const normalizedKind: MemoryGovernanceKind =
    kind && kind in DEFAULT_REVIEW_DAYS
      ? (kind as MemoryGovernanceKind)
      : "client_fact";
  const days =
    typeof customDays === "number" && customDays >= 7 && customDays <= 730
      ? Math.round(customDays)
      : DEFAULT_REVIEW_DAYS[normalizedKind];
  return new Date(startMs + days * DAY_MS).toISOString();
}

export function resolveEffectiveStatus(mem: {
  status?: string;
  supersededAt?: string;
  validUntil?: string;
}, nowIso: string = new Date().toISOString()): MemoryLifecycleStatus {
  if (mem.status === "retracted") return "retracted";
  if (mem.status === "superseded" || mem.supersededAt) return "superseded";
  if (mem.status === "proposed") return "proposed";
  if (mem.status === "expired") return "expired";
  if (mem.validUntil && mem.validUntil <= nowIso) return "expired";
  return "active";
}

/** Hard gate: returns true ONLY when a memory should be injected into an AI prompt right now. */
export function isMemoryCurrentlyEffective(
  mem: {
    status?: string;
    supersededAt?: string;
    validFrom?: string;
    validUntil?: string;
  },
  nowIso: string = new Date().toISOString(),
): boolean {
  const effectiveStatus = resolveEffectiveStatus(mem, nowIso);
  if (effectiveStatus !== "active") return false;
  if (mem.validFrom && mem.validFrom > nowIso) return false;
  if (mem.validUntil && mem.validUntil <= nowIso) return false;
  return true;
}

/** True when an active memory is past its check-in date OR expiring within 14 days. */
export function isMemoryDueForRecheck(
  mem: {
    status?: string;
    supersededAt?: string;
    validFrom?: string;
    validUntil?: string;
    reviewAfter?: string;
  },
  nowIso: string = new Date().toISOString(),
): boolean {
  if (!isMemoryCurrentlyEffective(mem, nowIso)) return false;
  const nowMs = Date.parse(nowIso);
  if (mem.reviewAfter && mem.reviewAfter <= nowIso) return true;
  if (mem.validUntil) {
    const expMs = Date.parse(mem.validUntil);
    if (!Number.isNaN(expMs) && expMs > nowMs && expMs - nowMs <= EXPIRING_SOON_DAYS * DAY_MS) {
      return true;
    }
  }
  return false;
}

export function canMemberReadScopedRecord(
  record: { accessScope?: string; createdByUserId?: string; approvedBy?: string },
  role: string,
  userId: string,
): boolean {
  const isAdmin = role === "owner" || role === "admin";
  const scope = (record.accessScope ?? "org") as MemoryAccessScope;
  if (scope === "org") return true;
  if (scope === "team") return true; // Workspace-level members share team/dept visibility unless explicitly room-restricted.
  if (scope === "restricted") return isAdmin;
  if (scope === "private") {
    return (
      isAdmin ||
      record.createdByUserId === userId ||
      record.approvedBy === userId
    );
  }
  return isAdmin;
}

function luhnCheck(digits: string): boolean {
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = Number(digits[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

const SECRET_PATTERNS: ReadonlyArray<{ re: RegExp; reason: string }> = [
  { re: /\bsk-[A-Za-z0-9_-]{20,}\b/, reason: "Looks like an API secret key" },
  { re: /\bsk_live_[A-Za-z0-9]{16,}\b/, reason: "Looks like a live payment key" },
  { re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/, reason: "Looks like a GitHub token" },
  { re: /\bAKIA[0-9A-Z]{16}\b/, reason: "Looks like an AWS access key" },
  { re: /\bxox[baprs]-[A-Za-z0-9-]{16,}\b/, reason: "Looks like a Slack token" },
  { re: /\bAIza[0-9A-Za-z_-]{30,}\b/, reason: "Looks like a Google API key" },
  { re: /\beyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/, reason: "Looks like a bearer/JWT auth token" },
  { re: /-----BEGIN\s+[A-Z0-9\s]*PRIVATE KEY-----/, reason: "Contains a private cryptographic key" },
  { re: /\b(?:password|passwd|api[_-]?key|client[_-]?secret|access[_-]?token)\s*[:=]\s*["']?[^\s"',;]{6,}/i, reason: "Contains an inline password or credential" },
];

/** Deterministic server-side secret & payment card blocker (never logs or echoes the raw secret). */
export function detectSensitiveMemoryContent(
  text: string,
): { blocked: boolean; reason?: string } {
  const safe = text ?? "";
  for (const rule of SECRET_PATTERNS) {
    if (rule.re.test(safe)) {
      return { blocked: true, reason: rule.reason };
    }
  }
  const cardCandidates = safe.match(/\b(?:\d[ -]*?){13,19}\b/g) ?? [];
  for (const cand of cardCandidates) {
    const digits = cand.replace(/\D/g, "");
    if (digits.length >= 13 && digits.length <= 19 && luhnCheck(digits)) {
      return { blocked: true, reason: "Looks like a payment card number" };
    }
  }
  return { blocked: false };
}

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "our", "your", "their",
  "are", "was", "were", "will", "have", "has", "had", "been", "being", "can",
  "could", "should", "would", "into", "over", "under", "about", "after", "before",
  "also", "only", "more", "most", "some", "such", "than", "then", "them", "they",
  "all", "any", "per", "not", "now", "new", "use", "using", "used", "takes", "take",
  "make", "made", "get", "set", "keep", "always", "never", "when", "what", "who",
  "which", "where", "how", "why", "dan", "yang", "untuk", "dengan", "dari", "ini",
  "itu", "akan", "bisa", "harus", "tidak", "kami", "kita", "mereka", "adalah",
  "pada", "atau", "juga", "sudah", "belum", "karena", "agar", "saat",
]);

export function tokenizeSignificantTerms(text: string): Set<string> {
  const raw = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ");
  const out = new Set<string>();
  for (const tok of raw) {
    if (tok.length >= 3 && !STOP_WORDS.has(tok)) {
      out.add(tok);
    }
  }
  return out;
}

export function computeTermOverlap(
  a: string,
  b: string,
): { jaccard: number; sharedCount: number; coverageOfSmaller: number } {
  const setA = tokenizeSignificantTerms(a);
  const setB = tokenizeSignificantTerms(b);
  if (setA.size === 0 || setB.size === 0) {
    return { jaccard: 0, sharedCount: 0, coverageOfSmaller: 0 };
  }
  let shared = 0;
  for (const t of setA) {
    if (setB.has(t)) shared += 1;
  }
  const union = setA.size + setB.size - shared;
  const smaller = Math.min(setA.size, setB.size);
  return {
    jaccard: union > 0 ? shared / union : 0,
    sharedCount: shared,
    coverageOfSmaller: smaller > 0 ? shared / smaller : 0,
  };
}

export type ConflictCandidate = {
  _id: string;
  text: string;
  kind?: string;
  status?: string;
  supersededAt?: string;
  validUntil?: string;
};

/**
 * Finds likely contradicting/superseding active memories without the old 2-word accident bug.
 * Requires strong phrase containment for explicit `replaces`, OR high meaningful-term overlap.
 */
export function findStrongMemoryConflicts<T extends ConflictCandidate>(
  existing: T[],
  newStatement: string,
  opts?: { newKind?: string; replaces?: string; nowIso?: string },
): T[] {
  const nowIso = opts?.nowIso ?? new Date().toISOString();
  const replacesClean = opts?.replaces?.trim().toLowerCase() ?? "";
  const matches: T[] = [];

  for (const m of existing) {
    if (!isMemoryCurrentlyEffective(m, nowIso)) continue;
    const lower = m.text.trim().toLowerCase();
    if (!lower) continue;

    // 1. Explicit `replaces` phrase must be a strong match (exact substring or >=60% term coverage & >=2 shared terms)
    if (replacesClean.length >= 4) {
      if (lower.includes(replacesClean) || replacesClean.includes(lower)) {
        matches.push(m);
        continue;
      }
      const repOverlap = computeTermOverlap(replacesClean, lower);
      if (
        (repOverlap.sharedCount >= 2 && repOverlap.coverageOfSmaller >= 0.6) ||
        repOverlap.jaccard >= 0.55
      ) {
        matches.push(m);
        continue;
      }
    }

    // 2. Implicit conflict check (when kinds align or both unspecified)
    if (opts?.newKind && m.kind && opts.newKind !== m.kind) continue;
    const overlap = computeTermOverlap(newStatement, lower);
    if (
      overlap.jaccard >= 0.55 ||
      (overlap.sharedCount >= 3 && overlap.coverageOfSmaller >= 0.65)
    ) {
      matches.push(m);
    }
  }

  return matches;
}

export function sanitizeAlternatives(
  raw: unknown,
): Array<{ option: string; reasonRejected: string }> | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: Array<{ option: string; reasonRejected: string }> = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const option = typeof rec.option === "string" ? rec.option.trim().slice(0, 140) : "";
    const reasonRejected =
      typeof rec.reasonRejected === "string"
        ? rec.reasonRejected.trim().slice(0, 220)
        : typeof rec.reason_rejected === "string"
          ? rec.reason_rejected.trim().slice(0, 220)
          : "";
    if (option) out.push({ option, reasonRejected: reasonRejected || "Not chosen" });
    if (out.length >= MEMORY_MAX_ALTERNATIVES) break;
  }
  return out.length > 0 ? out : undefined;
}

export function normalizeIsoDateInput(raw?: string): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  const ts = Date.parse(trimmed);
  if (Number.isNaN(ts)) return undefined;
  return new Date(ts).toISOString();
}
