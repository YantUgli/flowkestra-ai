import { MEMORY_KINDS, normalizeMemoryKind, type MemoryKind } from "./project_context";

export type LibrarianMemoryDraft = {
  kind: MemoryKind;
  text: string;
  supersedesId?: string;
};

export type LibrarianRuleProposalDraft = {
  title: string;
  ruleMarkdown: string;
  reason?: string;
};

export type ParsedLibrarianOutput = {
  memories: LibrarianMemoryDraft[];
  proposedRules: LibrarianRuleProposalDraft[];
};

const LIBRARIAN_SENSITIVE_RE =
  /passw|pwd|secret|token|bearer|api.?key|private.?key|credit.?card|cvv|ssn|sk-[a-z0-9_-]{8,}|AIza[0-9a-z_-]{12,}/i;

const TRANSIENT_COMMAND_RE =
  /^(?:ok|okay|oke|siap|yes|no|ya|tidak|thanks|thank you|thx|makasih|retry|coba lagi|scroll (?:up|down)|open [a-z\s]{2,25}|go back|close|cancel|next|prev|done|looks good|good|nice|mantap)[.!]?$/i;

/** Returns true for ephemeral UI navigation commands that hold no durable business knowledge. */
export function isTransientUiCommand(rawText: string): boolean {
  const cleaned = rawText.replace(/\s+/g, " ").trim();
  if (!cleaned) return true;
  if (cleaned.startsWith("[Browser step completed:") || cleaned.startsWith("[Inspector")) {
    return true;
  }
  if (cleaned.length <= 28 && TRANSIENT_COMMAND_RE.test(cleaned)) {
    return true;
  }
  return false;
}

/** Builds a strict scoped prompt for the Silent AI Librarian. */
export function buildLibrarianPrompt(args: {
  roomName: string;
  isIsolatedClient: boolean;
  roomBriefMarkdown?: string;
  existingMemories: Array<{ id: string; kind?: string; text: string }>;
  recentTurns: Array<{ senderName: string; senderType: string; content: string }>;
}): string {
  const existingLines =
    args.existingMemories.length > 0
      ? args.existingMemories
          .map((m, idx) => `${idx + 1}. [id:${m.id}] (${m.kind ?? "decision"}) ${m.text}`)
          .join("\n")
      : "(none recorded yet)";

  const turnsText = args.recentTurns
    .map((t) => `${t.senderType === "user" ? "User" : t.senderName}: ${t.content.slice(0, 1200)}`)
    .join("\n---\n");

  return [
    `You are the silent AI Librarian for GROWTH AGENT room: "${args.roomName}".`,
    args.isIsolatedClient
      ? "SCOPE: ISOLATED CLIENT PROJECT. Only extract durable facts, client ICP, offer details, preferences, constraints, and decisions belonging specifically to THIS client. Never record agency/company global details as this client's facts."
      : "SCOPE: INTERNAL BUSINESS HUB. Extract durable decisions, operational constraints, customer/process preferences, and facts specifically relevant to this hub.",
    "STRICT RULES:",
    "1. Ignore casual chit-chat, greetings, UI navigation commands ('open inbox', 'click X'), and temporary troubleshooting.",
    "2. Never invent information not clearly stated in the recent messages.",
    "3. If a new fact updates or replaces one of the Existing Memories listed below, include `supersedesId` with that existing memory's `[id:...]` so outdated facts are retired.",
    "4. Only include `proposedRules` when the user explicitly establishes a standing instruction or SOP rule for how agents should behave in this room going forward.",
    "5. Never store passwords, API keys, secrets, or tokens.",
    "6. Return ONLY valid JSON with shape:",
    '{"memories":[{"kind":"decision|client_fact|preference|constraint","text":"Concise 1-sentence memory (max 240 chars)","supersedesId":"optional_existing_id"}],"proposedRules":[{"title":"Short rule title","ruleMarkdown":"Clear standing instruction line","reason":"Why this rule was suggested"}]}',
    "",
    args.roomBriefMarkdown?.trim()
      ? `Current ROOM.md rules:\n${args.roomBriefMarkdown.trim().slice(0, 1500)}`
      : "Current ROOM.md rules: (default)",
    "",
    `Existing MEMORY.md entries:\n${existingLines}`,
    "",
    `Recent messages inside "${args.roomName}":\n${turnsText}`,
  ].join("\n\n");
}

/** Parses and sanitizes JSON output from the Librarian model call. */
export function parseLibrarianOutput(
  raw: string,
  validMemoryIds?: Set<string>,
): ParsedLibrarianOutput {
  const empty: ParsedLibrarianOutput = { memories: [], proposedRules: [] };
  if (!raw || typeof raw !== "string") return empty;

  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return empty;

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonMatch[0]);
  } catch {
    return empty;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return empty;
  const record = parsed as Record<string, unknown>;

  const memories: LibrarianMemoryDraft[] = [];
  const seenMemText = new Set<string>();
  if (Array.isArray(record.memories)) {
    for (const item of record.memories.slice(0, 6)) {
      if (!item || typeof item !== "object") continue;
      const m = item as Record<string, unknown>;
      const rawText = typeof m.text === "string" ? m.text.replace(/\s+/g, " ").trim() : "";
      if (!rawText || rawText.length < 8 || LIBRARIAN_SENSITIVE_RE.test(rawText)) continue;
      const text = rawText.slice(0, 280);
      const dedupeKey = text.toLowerCase();
      if (seenMemText.has(dedupeKey)) continue;
      seenMemText.add(dedupeKey);

      const kind =
        normalizeMemoryKind(typeof m.kind === "string" ? m.kind : undefined) ??
        (MEMORY_KINDS[0] as MemoryKind);
      const rawSupersedes =
        typeof m.supersedesId === "string" ? m.supersedesId.trim() : undefined;
      const supersedesId =
        rawSupersedes && (!validMemoryIds || validMemoryIds.has(rawSupersedes))
          ? rawSupersedes
          : undefined;
      memories.push({ kind, text, ...(supersedesId ? { supersedesId } : {}) });
    }
  }

  const proposedRules: LibrarianRuleProposalDraft[] = [];
  const seenRuleTitles = new Set<string>();
  if (Array.isArray(record.proposedRules)) {
    for (const item of record.proposedRules.slice(0, 3)) {
      if (!item || typeof item !== "object") continue;
      const r = item as Record<string, unknown>;
      const title =
        typeof r.title === "string" ? r.title.replace(/\s+/g, " ").trim().slice(0, 80) : "";
      const ruleMarkdown =
        typeof r.ruleMarkdown === "string"
          ? r.ruleMarkdown.replace(/\s+/g, " ").trim().slice(0, 240)
          : "";
      const reason =
        typeof r.reason === "string"
          ? r.reason.replace(/\s+/g, " ").trim().slice(0, 160)
          : undefined;
      if (
        !title ||
        !ruleMarkdown ||
        LIBRARIAN_SENSITIVE_RE.test(title) ||
        LIBRARIAN_SENSITIVE_RE.test(ruleMarkdown)
      ) {
        continue;
      }
      const key = title.toLowerCase();
      if (seenRuleTitles.has(key)) continue;
      seenRuleTitles.add(key);
      proposedRules.push({ title, ruleMarkdown, ...(reason ? { reason } : {}) });
    }
  }

  return { memories, proposedRules };
}
