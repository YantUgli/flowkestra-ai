import type { ToolDefinition } from "./gateway";

export const HAND_OFF_TO_HUMAN_TOOL_NAME = "hand_off_to_human";

export const HAND_OFF_TO_HUMAN_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: HAND_OFF_TO_HUMAN_TOOL_NAME,
    description:
      "Hand this conversation off to a human teammate with full context so nobody starts over. Call when an escalation rule applies, the person explicitly asks for a human, or you cannot safely finish the request yourself. Never include raw phone numbers or email addresses in the handoff summary or steps.",
    parameters: {
      type: "object",
      properties: {
        reason: {
          type: "string",
          description: "Short plain-English reason why a human should step in (max 200 chars).",
        },
        inquirySummary: {
          type: "string",
          description:
            "Concise summary of what the person needs and what was discussed so far (max 600 chars; no raw phone/email).",
        },
        stepsTaken: {
          type: "array",
          description:
            "Bullet list of steps or checks you already completed so the human teammate does not repeat them (max 8 items).",
          items: { type: "string" },
        },
      },
      required: ["reason", "inquirySummary", "stepsTaken"],
      additionalProperties: false,
    },
  },
};

const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const PHONE_RE = /(?<!\d)(?:\+\d[\d\s().-]{6,}\d|\(\d{2,4}\)\s*\d[\d\s.-]{4,}\d|\d[\d\s.-]{7,}\d)(?!\d)/g;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function replaceControlChars(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if ((code >= 0 && code <= 8) || code === 11 || code === 12 || (code >= 14 && code <= 31) || code === 127) {
      out += " ";
    } else {
      out += raw[i]!;
    }
  }
  return out;
}

/** Redacts email addresses and phone-like digit sequences from free text while leaving ISO dates intact. */
export function redactContactInfo(raw: string): string {
  return raw
    .replace(EMAIL_RE, "[email redacted]")
    .replace(PHONE_RE, (match) => {
      if (ISO_DATE_RE.test(match.trim())) return match;
      const digits = match.replace(/\D/g, "");
      if (digits.length < 8) return match;
      return "[phone redacted]";
    });
}

/** Strips ASCII control characters and angle-bracket tag breakouts, trims, and caps length. */
export function stripControlAndTags(raw: string, maxLen: number): string {
  return replaceControlChars(raw)
    .replace(/[<>]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, maxLen);
}

export type SanitizedHandoffArgs =
  | {
      ok: true;
      reason: string;
      inquirySummary: string;
      stepsTaken: string[];
    }
  | { ok: false; error: string };

/** Strictly parses and sanitizes LLM arguments for `hand_off_to_human`. */
export function sanitizeHandoffArgs(rawArguments: string): SanitizedHandoffArgs {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawArguments);
  } catch {
    return { ok: false, error: "Invalid JSON arguments for hand_off_to_human." };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "Arguments for hand_off_to_human must be a JSON object." };
  }
  const obj = parsed as Record<string, unknown>;
  const rawReason = typeof obj.reason === "string" ? obj.reason : "";
  const rawSummary = typeof obj.inquirySummary === "string" ? obj.inquirySummary : "";
  const reason = redactContactInfo(stripControlAndTags(rawReason, 200)).slice(0, 200);
  const inquirySummary = redactContactInfo(stripControlAndTags(rawSummary, 600)).slice(0, 600);

  if (!reason) {
    return { ok: false, error: "A non-empty reason is required for hand_off_to_human." };
  }
  if (!inquirySummary) {
    return { ok: false, error: "A non-empty inquirySummary is required for hand_off_to_human." };
  }

  const stepsTaken: string[] = [];
  if (Array.isArray(obj.stepsTaken)) {
    for (const item of obj.stepsTaken) {
      if (typeof item !== "string") continue;
      const cleaned = redactContactInfo(stripControlAndTags(item, 200)).slice(0, 200);
      if (cleaned) stepsTaken.push(cleaned);
      if (stepsTaken.length >= 8) break;
    }
  }

  return { ok: true, reason, inquirySummary, stepsTaken };
}

/** Builds a concise system-prompt instruction explaining when and how to invoke `hand_off_to_human`. */
export function buildHandoffPromptNote(handoffOwner?: string, escalateWhen?: string[]): string {
  const owner = handoffOwner?.trim() ? stripControlAndTags(handoffOwner, 100) : "";
  const triggers = (escalateWhen ?? [])
    .map((x) => stripControlAndTags(x, 160))
    .filter(Boolean)
    .slice(0, 10);

  const lines = [
    "## Human Handoff Tool (`hand_off_to_human`)",
    owner
      ? `When an issue needs a human, call \`${HAND_OFF_TO_HUMAN_TOOL_NAME}\` to loop in **${owner}** with full context so nobody starts over.`
      : `When an issue needs a human, call \`${HAND_OFF_TO_HUMAN_TOOL_NAME}\` to loop in a teammate with full context so nobody starts over.`,
    "- Always include `reason`, `inquirySummary`, and `stepsTaken` (never include raw phone numbers or email addresses).",
    "- After calling the tool, send one calm, brief message letting the person know a teammate is stepping in and already has the context.",
  ];
  if (triggers.length > 0) {
    lines.push("Hand off immediately when any of these apply:");
    for (const t of triggers) {
      lines.push(`- ${t}`);
    }
  }
  return lines.join("\n");
}
