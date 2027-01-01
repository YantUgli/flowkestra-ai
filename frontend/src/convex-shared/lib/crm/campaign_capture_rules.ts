export const DEFAULT_CAMPAIGN_TRIGGER_KEYWORDS: readonly string[] = [
  "yes",
  "ya",
  "iya",
  "ok",
  "oke",
  "okay",
  "info",
  "price",
  "harga",
  "interested",
  "minat",
  "mau",
  "promo",
  "link",
  "dm",
  "catalog",
  "katalog",
  "thanks",
  "terima kasih",
  "makasih",
  "stop",
  "start",
];

const FILLER_WORDS = new Set<string>([
  "please",
  "pls",
  "plz",
  "dong",
  "kak",
  "min",
  "ya",
  "nih",
  "banget",
  "thank",
  "you",
  "yaa",
  "kah",
  "bro",
  "sis",
  "gan",
  "om",
  "pak",
  "bu",
]);

const PROMOTE_INTERACTIVE_SUBSTRINGS = [
  "call_request",
  "human",
  "agent",
  "support",
  "quote",
  "escalat",
  "refund",
  "complaint",
] as const;

const PROMOTE_INTERACTIVE_EXACT = new Set<string>([
  "call_request_now",
  "qual_human",
  "sup_other",
]);

const ACK_EMOJI_RE = /^(?:[\u{1F44D}\u{1F64F}\u{1F44C}\u{1F525}\u{2764}\u{2705}\u{1F60A}]\uFE0F?\s*){1,3}$/u;

const LEADING_TRAILING_PUNCT_RE = /^[\s!.,?"'()[\]{}]+|[\s!.,?"'()[\]{}]+$/g;

function normalizeTriggerText(raw: string): string {
  return raw
    .replace(LEADING_TRAILING_PUNCT_RE, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function isPromotingInteractiveReply(interactiveReplyId?: string): boolean {
  if (!interactiveReplyId) return false;
  const lower = interactiveReplyId.trim().toLowerCase();
  if (!lower) return false;
  if (PROMOTE_INTERACTIVE_EXACT.has(lower)) return true;
  return PROMOTE_INTERACTIVE_SUBSTRINGS.some((sub) => lower.includes(sub));
}

export function isConversationHiddenFromInbox(conv: {
  inboxVisibility?: string;
}): boolean {
  return conv.inboxVisibility === "campaign_only";
}

/**
 * Determines whether an inbound message is strictly a short promo trigger or
 * 1-word acknowledgement that should stay in Quiet Campaign Capture (Contacts 360°
 * + Broadcast stats) instead of entering the human Inbox.
 */
export function isCampaignTriggerMessage(params: {
  text: string;
  interactiveReplyId?: string;
  triggerKeywords: readonly string[];
  escalated?: boolean;
  hasMedia?: boolean;
}): { isCampaignTrigger: boolean; reason?: string } {
  if (params.escalated || params.hasMedia) {
    return { isCampaignTrigger: false };
  }
  if (isPromotingInteractiveReply(params.interactiveReplyId)) {
    return { isCampaignTrigger: false };
  }

  const rawTrimmed = params.text.trim();
  if (!rawTrimmed) {
    return { isCampaignTrigger: false };
  }

  // Short pure acknowledgement emoji(s) like "👍" or "🙏🔥"
  if (ACK_EMOJI_RE.test(rawTrimmed)) {
    return {
      isCampaignTrigger: true,
      reason: `Promo reply: ${rawTrimmed.slice(0, 20)}`,
    };
  }

  const normalized = normalizeTriggerText(rawTrimmed);
  if (!normalized || normalized.length > 28) {
    return { isCampaignTrigger: false };
  }

  // Numbers indicate real inquiries (quantities, dates, budgets, order IDs)
  if (/\d/.test(normalized)) {
    return { isCampaignTrigger: false };
  }

  const keywordSet = new Set<string>();
  const phraseKeywords: string[] = [];
  for (const kw of params.triggerKeywords) {
    const clean = normalizeTriggerText(kw);
    if (!clean) continue;
    keywordSet.add(clean);
    if (clean.includes(" ")) {
      phraseKeywords.push(clean);
    }
  }

  if (keywordSet.size === 0) {
    return { isCampaignTrigger: false };
  }

  const words = normalized.split(" ").filter(Boolean);
  if (words.length === 0 || words.length > 3) {
    return { isCampaignTrigger: false };
  }

  // Never suppress multi-word questions
  if (rawTrimmed.includes("?") && words.length > 2) {
    return { isCampaignTrigger: false };
  }

  // Exact match against single-word or multi-word trigger keyword
  if (keywordSet.has(normalized)) {
    return {
      isCampaignTrigger: true,
      reason: `Promo reply: ${rawTrimmed.slice(0, 32)}`,
    };
  }

  // Short 2-word combination (<= 20 chars) where every word is a trigger keyword
  // or a polite filler (e.g., "mau info", "info harga", "yes please", "ya mau")
  if (words.length <= 2 && normalized.length <= 20) {
    let matchedKeyword = false;
    const allAllowed = words.every((w) => {
      if (keywordSet.has(w)) {
        matchedKeyword = true;
        return true;
      }
      return FILLER_WORDS.has(w);
    });
    if (allAllowed && matchedKeyword) {
      return {
        isCampaignTrigger: true,
        reason: `Promo reply: ${rawTrimmed.slice(0, 32)}`,
      };
    }
  }

  // Multi-word phrase keyword + single polite filler (e.g., "terima kasih kak")
  for (const phrase of phraseKeywords) {
    if (normalized === phrase) {
      return {
        isCampaignTrigger: true,
        reason: `Promo reply: ${rawTrimmed.slice(0, 32)}`,
      };
    }
    const phraseWords = phrase.split(" ");
    if (
      words.length === phraseWords.length + 1 &&
      normalized.startsWith(`${phrase} `) &&
      FILLER_WORDS.has(words[words.length - 1]!)
    ) {
      return {
        isCampaignTrigger: true,
        reason: `Promo reply: ${rawTrimmed.slice(0, 32)}`,
      };
    }
  }

  return { isCampaignTrigger: false };
}
