export type WhatsAppChannelLike = {
  scope?: "workspace" | "agent";
  agentId?: string;
  defaultAgentId?: string;
  allowedAgentIds?: readonly string[];
  label?: string;
  displayName?: string;
  phoneNumber?: string;
};

export type DutyChannelLike = {
  enabled?: boolean;
  channels?: readonly string[];
};

/**
 * Returns the display labels of all WhatsApp channels assigned to `agentId`.
 * Matches the exact ownership/sharing rule used across Agent Job Descriptions.
 */
export function collectAssignedWhatsAppLabels(
  channels: readonly WhatsAppChannelLike[],
  agentId: string,
): string[] {
  const labels: string[] = [];
  for (const ch of channels) {
    const scope = ch.scope ?? (ch.agentId ? "agent" : "workspace");
    const defaultId = ch.defaultAgentId ?? ch.agentId;
    const allowedIds = ch.allowedAgentIds ?? [];
    if (
      (scope === "agent" && ch.agentId === agentId) ||
      (scope === "workspace" && (defaultId === agentId || allowedIds.includes(agentId)))
    ) {
      labels.push(
        ch.label?.trim() ||
          ch.displayName?.trim() ||
          ch.phoneNumber?.trim() ||
          "WhatsApp",
      );
    }
  }
  return labels;
}

/**
 * Resolves the deduplicated list of active channels shown for an agent.
 * Includes trimmed channels from enabled duties plus assigned `WhatsApp (<label>)`
 * entries. Falls back to `["Workspace Chat"]` only when nothing else is active.
 */
export function resolveAgentActiveChannels(params: {
  duties?: readonly DutyChannelLike[];
  whatsappLabels?: readonly string[];
  chatbotLabels?: readonly string[];
}): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  const pushUnique = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(trimmed);
  };

  for (const duty of params.duties ?? []) {
    if (duty.enabled === false) continue;
    for (const ch of duty.channels ?? []) {
      pushUnique(ch);
    }
  }

  for (const rawLabel of params.whatsappLabels ?? []) {
    const label = rawLabel.trim();
    if (!label) continue;
    pushUnique(`WhatsApp (${label})`);
  }

  for (const rawLabel of params.chatbotLabels ?? []) {
    const label = rawLabel.trim();
    if (!label) continue;
    pushUnique(`Website Chatbot (${label})`);
  }

  if (result.length === 0) {
    return ["Workspace Chat"];
  }
  return result;
}

/**
 * Cleans markdown headings, inline formatting, and robotic prompt prefixes
 * (for example, `"You are <Name>, the user's ... in GROWTH AGENT — "`) so
 * executive briefs read naturally in plain English.
 */
export function cleanRoleBriefSummary(
  text: string | null | undefined,
  fallback = "",
): string {
  if (!text) return fallback;

  let cleaned = text.replace(/\r\n/g, "\n").trim();
  if (!cleaned) return fallback;

  const lines = cleaned.split("\n");
  const hasNonHeadingContent = lines.some((line) => {
    const trimmed = line.trim();
    return trimmed.length > 0 && !/^#{1,6}\s+/.test(trimmed);
  });

  if (!hasNonHeadingContent) {
    cleaned = lines
      .map((line) => line.replace(/^\s*#{1,6}\s+/, "").trim())
      .filter((line) => line.length > 0)
      .join(" ");
  } else {
    // Drop leading heading-only lines so a top heading like "## Overview" doesn't
    // erase the body that follows it, then cut any mid-string heading section.
    let startIdx = 0;
    while (startIdx < lines.length) {
      const trimmed = lines[startIdx]!.trim();
      if (!trimmed || /^#{1,6}\s+/.test(trimmed)) {
        startIdx += 1;
        continue;
      }
      break;
    }
    cleaned = lines.slice(startIdx).join("\n").trim();
    cleaned = cleaned.replace(/\s+#{1,6}\s+[\s\S]*$/, "").trim();
  }

  // Strip inline markdown formatting and leading bullet markers per line.
  cleaned = cleaned
    .split("\n")
    .map((line) => line.replace(/^\s*[-*]\s+/, ""))
    .join("\n")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/\*(.+?)\*/g, "$1");

  // Strip robotic self-introduction prompt prefixes.
  const withoutPrefix = cleaned.replace(
    /^you\s+are\s+[^.\n]{1,160}?\bin\s+growth\s+agent\b\s*(?:[—–:-]+\s*)/i,
    "",
  );
  if (withoutPrefix !== cleaned) {
    cleaned = withoutPrefix.trim();
    if (cleaned && /^[a-z]/.test(cleaned)) {
      cleaned = cleaned[0].toUpperCase() + cleaned.slice(1);
    }
  }

  // Collapse excess whitespace into single spaces for a crisp one-paragraph quote.
  cleaned = cleaned.replace(/\s+/g, " ").trim();
  return cleaned || fallback;
}
