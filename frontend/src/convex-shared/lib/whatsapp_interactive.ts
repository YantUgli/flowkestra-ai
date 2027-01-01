export type InteractiveButtonItem = {
  id: string;
  title: string;
};

export type InteractiveListRow = {
  id: string;
  title: string;
  description?: string;
};

export type InteractiveListSection = {
  title?: string;
  rows: InteractiveListRow[];
};

export type InteractiveMessagePayload = {
  kind: "buttons" | "list";
  header?: string;
  body: string;
  footer?: string;
  buttons?: InteractiveButtonItem[];
  listButtonText?: string;
  sections?: InteractiveListSection[];
  fallbackTextUsed?: boolean;
};

export const META_INTERACTIVE_LIMITS = {
  maxHeaderChars: 60,
  maxBodyChars: 1024,
  maxFooterChars: 60,
  maxButtons: 3,
  maxButtonTitleChars: 20,
  maxIdChars: 256,
  maxListButtonChars: 20,
  maxSectionTitleChars: 24,
  maxListRowsTotal: 10,
  maxRowTitleChars: 24,
  maxRowDescriptionChars: 72,
} as const;

export const STARTER_INTERACTIVE_PRESETS: ReadonlyArray<{
  name: string;
  payload: InteractiveMessagePayload;
}> = [
  {
    name: "Lead Qualification",
    payload: {
      kind: "buttons",
      body: "Hi! Thanks for reaching out. How can we help you today?",
      buttons: [
        { id: "qual_pricing", title: "See Pricing" },
        { id: "qual_book_call", title: "Book a Call" },
        { id: "qual_human", title: "Talk to a Human" },
      ],
    },
  },
  {
    name: "Book a Consultation",
    payload: {
      kind: "buttons",
      body: "Would you like to schedule a quick intro chat with our team?",
      buttons: [
        { id: "book_this_week", title: "This week" },
        { id: "book_next_week", title: "Next week" },
        { id: "book_send_info", title: "Send info first" },
      ],
    },
  },
  {
    name: "Support Routing",
    payload: {
      kind: "list",
      body: "Please choose a topic so we can connect you with the right specialist.",
      listButtonText: "Choose topic",
      sections: [
        {
          title: "How can we help?",
          rows: [
            {
              id: "sup_billing",
              title: "Billing & Invoices",
              description: "Payments, refunds, or plan changes",
            },
            {
              id: "sup_order",
              title: "Order & Delivery",
              description: "Track status or update delivery details",
            },
            {
              id: "sup_tech",
              title: "Technical Support",
              description: "Help with setup or troubleshooting",
            },
            {
              id: "sup_other",
              title: "Other Question",
              description: "Speak directly with our team",
            },
          ],
        },
      ],
    },
  },
];

function slugifyId(raw: string, fallback: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, META_INTERACTIVE_LIMITS.maxIdChars);
  return cleaned || fallback;
}

function makeUniqueId(candidate: string, seen: Set<string>): string {
  if (!seen.has(candidate)) {
    seen.add(candidate);
    return candidate;
  }
  let idx = 2;
  while (seen.has(`${candidate}_${idx}`.slice(0, META_INTERACTIVE_LIMITS.maxIdChars))) {
    idx += 1;
  }
  const unique = `${candidate}_${idx}`.slice(0, META_INTERACTIVE_LIMITS.maxIdChars);
  seen.add(unique);
  return unique;
}

function truncateClean(value: string, maxLen: number): string {
  return value.replace(/\s+/g, " ").trim().slice(0, maxLen).trim();
}

export function sanitizeInteractivePayload(
  input: InteractiveMessagePayload,
): { ok: true; payload: InteractiveMessagePayload } | { ok: false; error: string } {
  const body = (input.body ?? "").trim().slice(0, META_INTERACTIVE_LIMITS.maxBodyChars);
  if (!body) {
    return { ok: false, error: "Interactive message body cannot be empty." };
  }
  const header = input.header?.trim()
    ? truncateClean(input.header, META_INTERACTIVE_LIMITS.maxHeaderChars)
    : undefined;
  const footer = input.footer?.trim()
    ? truncateClean(input.footer, META_INTERACTIVE_LIMITS.maxFooterChars)
    : undefined;

  if (input.kind === "buttons") {
    const rawButtons = input.buttons ?? [];
    const seenIds = new Set<string>();
    const buttons: InteractiveButtonItem[] = [];
    for (let i = 0; i < rawButtons.length && buttons.length < META_INTERACTIVE_LIMITS.maxButtons; i += 1) {
      const btn = rawButtons[i];
      if (!btn) continue;
      const title = truncateClean(btn.title ?? "", META_INTERACTIVE_LIMITS.maxButtonTitleChars);
      if (!title) continue;
      const baseId = slugifyId(btn.id?.trim() || title, `btn_${i + 1}`);
      const id = makeUniqueId(baseId, seenIds);
      buttons.push({ id, title });
    }
    if (buttons.length === 0) {
      return { ok: false, error: "Add at least 1 button (up to 3 buttons)." };
    }
    return {
      ok: true,
      payload: {
        kind: "buttons",
        ...(header ? { header } : {}),
        body,
        ...(footer ? { footer } : {}),
        buttons,
      },
    };
  }

  const listButtonText =
    truncateClean(input.listButtonText || "", META_INTERACTIVE_LIMITS.maxListButtonChars) ||
    "View options";
  const rawSections = input.sections ?? [];
  const seenIds = new Set<string>();
  const sections: InteractiveListSection[] = [];
  let totalRows = 0;

  for (let sIdx = 0; sIdx < rawSections.length && totalRows < META_INTERACTIVE_LIMITS.maxListRowsTotal; sIdx += 1) {
    const sec = rawSections[sIdx];
    if (!sec) continue;
    const sectionTitle = sec.title?.trim()
      ? truncateClean(sec.title, META_INTERACTIVE_LIMITS.maxSectionTitleChars)
      : undefined;
    const rows: InteractiveListRow[] = [];
    for (let rIdx = 0; rIdx < (sec.rows ?? []).length && totalRows < META_INTERACTIVE_LIMITS.maxListRowsTotal; rIdx += 1) {
      const row = sec.rows[rIdx];
      if (!row) continue;
      const title = truncateClean(row.title ?? "", META_INTERACTIVE_LIMITS.maxRowTitleChars);
      if (!title) continue;
      const description = row.description?.trim()
        ? truncateClean(row.description, META_INTERACTIVE_LIMITS.maxRowDescriptionChars)
        : undefined;
      const baseId = slugifyId(row.id?.trim() || title, `opt_${totalRows + 1}`);
      const id = makeUniqueId(baseId, seenIds);
      rows.push({ id, title, ...(description ? { description } : {}) });
      totalRows += 1;
    }
    if (rows.length > 0) {
      sections.push({ ...(sectionTitle ? { title: sectionTitle } : {}), rows });
    }
  }

  if (totalRows === 0) {
    return { ok: false, error: "Add at least 1 list menu option (up to 10)." };
  }

  return {
    ok: true,
    payload: {
      kind: "list",
      ...(header ? { header } : {}),
      body,
      ...(footer ? { footer } : {}),
      listButtonText,
      sections,
    },
  };
}

/**
 * Converts an interactive button/list card into clean numbered plain text for QR lines.
 */
export function formatInteractiveFallbackText(
  payload: InteractiveMessagePayload,
): string {
  const parts: string[] = [];
  if (payload.header?.trim()) {
    parts.push(`*${payload.header.trim()}*`);
  }
  parts.push(payload.body.trim());

  if (payload.kind === "buttons") {
    const btns = (payload.buttons ?? []).slice(0, META_INTERACTIVE_LIMITS.maxButtons);
    if (btns.length > 0) {
      const lines = btns.map((b, idx) => `${idx + 1}. ${b.title}`);
      parts.push(`Reply with an option:\n${lines.join("\n")}`);
    }
  } else {
    const lines: string[] = [];
    let counter = 1;
    for (const sec of payload.sections ?? []) {
      if (sec.title?.trim()) {
        lines.push(`${sec.title.trim()}:`);
      }
      for (const row of sec.rows ?? []) {
        if (counter > META_INTERACTIVE_LIMITS.maxListRowsTotal) break;
        lines.push(
          row.description?.trim()
            ? `${counter}. ${row.title} — ${row.description.trim()}`
            : `${counter}. ${row.title}`,
        );
        counter += 1;
      }
    }
    if (lines.length > 0) {
      parts.push(`Reply with an option:\n${lines.join("\n")}`);
    }
  }

  if (payload.footer?.trim()) {
    parts.push(payload.footer.trim());
  }

  return parts.join("\n\n").slice(0, 4000);
}

const QUICK_REPLIES_TAG_RE = /\[QUICK_REPLIES:\s*([^\]]+)\]/gi;

/**
 * Parses and ALWAYS strips optional `[QUICK_REPLIES: A | B | C]` tags from AI replies.
 */
export function extractQuickRepliesFromAiText(rawText: string): {
  cleanText: string;
  buttons: InteractiveButtonItem[] | null;
} {
  let capturedRaw = "";
  const stripped = rawText
    .replace(QUICK_REPLIES_TAG_RE, (_match, group: string) => {
      if (!capturedRaw && typeof group === "string") {
        capturedRaw = group;
      }
      return "";
    })
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!capturedRaw) {
    return { cleanText: stripped || rawText.trim(), buttons: null };
  }

  const seenIds = new Set<string>();
  const buttons: InteractiveButtonItem[] = [];
  for (const piece of capturedRaw.split("|")) {
    if (buttons.length >= META_INTERACTIVE_LIMITS.maxButtons) break;
    const title = truncateClean(piece, META_INTERACTIVE_LIMITS.maxButtonTitleChars);
    if (!title) continue;
    const id = makeUniqueId(slugifyId(title, `qr_${buttons.length + 1}`), seenIds);
    buttons.push({ id, title });
  }

  return {
    cleanText: stripped,
    buttons: buttons.length > 0 ? buttons : null,
  };
}

export function buildCallRequestInteractivePayload(
  contactName?: string | null,
): InteractiveMessagePayload {
  const firstName = contactName?.trim().split(/\s+/)[0] || "";
  const greeting = firstName ? `Hi ${firstName},` : "Hi,";
  return {
    kind: "buttons",
    body: `${greeting} would you like a quick phone call from our team?`,
    buttons: [
      { id: "call_request_now", title: "Call me now" },
      { id: "call_request_schedule", title: "Book a time" },
    ],
  };
}

export const QUICK_REPLIES_PROMPT_HINT =
  "WhatsApp Interactive Replies: When offering 2–3 clear next-step choices (like viewing pricing, booking a call, or speaking with a human), you may append one single tag at the very end of your reply in the exact format `[QUICK_REPLIES: Option 1 | Option 2 | Option 3]`. Keep each option concise (max 20 characters, max 3 options). Never explain the tag.";
