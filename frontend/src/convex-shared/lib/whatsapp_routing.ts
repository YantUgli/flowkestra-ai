export type RoutingAgentCandidate = {
  id: string;
  name: string;
  roleTitle?: string;
  description?: string;
  tags?: readonly string[];
  skills?: readonly { name?: string; description?: string; enabled?: boolean }[];
};

export type ExternalTeamRouteReason = "single" | "sticky" | "keyword" | "default";

const STOP_WORDS = new Set([
  // English function/filler words
  "the",
  "and",
  "for",
  "with",
  "you",
  "your",
  "our",
  "can",
  "are",
  "was",
  "were",
  "have",
  "has",
  "had",
  "this",
  "that",
  "these",
  "those",
  "from",
  "about",
  "help",
  "please",
  "what",
  "when",
  "where",
  "which",
  "who",
  "how",
  "want",
  "need",
  "like",
  "just",
  "not",
  "but",
  "all",
  "any",
  "will",
  "would",
  "could",
  "should",
  "may",
  "might",
  "hello",
  "hey",
  "good",
  "morning",
  "afternoon",
  "evening",
  // Indonesian function/filler words
  "hai",
  "halo",
  "selamat",
  "pagi",
  "siang",
  "sore",
  "malam",
  "apa",
  "yang",
  "dan",
  "untuk",
  "dengan",
  "saya",
  "aku",
  "kami",
  "kita",
  "kamu",
  "anda",
  "bisa",
  "mau",
  "ingin",
  "ada",
  "tidak",
  "bukan",
  "ini",
  "itu",
  "dari",
  "pada",
  "atau",
  "juga",
  "tapi",
  "namun",
  "karena",
  "jika",
  "kalau",
  "apakah",
  "bagaimana",
  "siapa",
  "kapan",
  "dimana",
  "berapa",
  "mohon",
  "tolong",
  "terima",
  "kasih",
  "makasih",
  "iya",
  "nya",
  "dong",
  "deh",
  "kak",
  "pak",
  "mas",
  "mba",
  "mbak",
  "bang",
  "sis",
  "bro",
]);

function tokenize(text: string): Set<string> {
  const normalized = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  const tokens = new Set<string>();
  if (!normalized) return tokens;
  for (const part of normalized.split(/\s+/)) {
    if (part.length < 3 || STOP_WORDS.has(part)) continue;
    tokens.add(part);
  }
  return tokens;
}

function scoreOverlap(messageTokens: Set<string>, fieldText: string, weight: number): number {
  if (!fieldText.trim() || messageTokens.size === 0) return 0;
  const fieldTokens = tokenize(fieldText);
  let score = 0;
  for (const token of messageTokens) {
    if (fieldTokens.has(token)) {
      score += weight;
    }
  }
  return score;
}

function scoreCandidate(messageTokens: Set<string>, candidate: RoutingAgentCandidate): number {
  const activeSkills = (candidate.skills ?? []).filter((s) => s.enabled !== false);
  const skillNames = activeSkills.map((s) => s.name ?? "").join(" ");
  const skillDescriptions = activeSkills.map((s) => s.description ?? "").join(" ");
  const tagText = (candidate.tags ?? []).join(" ");
  return (
    scoreOverlap(messageTokens, candidate.name, 4) +
    scoreOverlap(messageTokens, candidate.roleTitle ?? "", 3) +
    scoreOverlap(messageTokens, tagText, 3) +
    scoreOverlap(messageTokens, skillNames, 2) +
    scoreOverlap(messageTokens, `${candidate.description ?? ""} ${skillDescriptions}`, 1)
  );
}

/**
 * Deterministically routes an inbound external WhatsApp message to an active
 * team agent without exposing internal @mention bypasses or running an extra LLM call.
 */
export function routeExternalTeamAgent(params: {
  messageText: string;
  candidates: readonly RoutingAgentCandidate[];
  defaultAgentId?: string;
  stickyAgentId?: string;
}): { agentId: string; reason: ExternalTeamRouteReason } {
  const { messageText, candidates, defaultAgentId, stickyAgentId } = params;
  if (candidates.length === 0) {
    throw new Error("routeExternalTeamAgent requires at least one active candidate.");
  }

  if (candidates.length === 1) {
    return { agentId: candidates[0]!.id, reason: "single" };
  }

  if (stickyAgentId && candidates.some((c) => c.id === stickyAgentId)) {
    return { agentId: stickyAgentId, reason: "sticky" };
  }

  const messageTokens = tokenize(messageText);
  if (messageTokens.size > 0) {
    const ranked = candidates
      .map((c) => ({ id: c.id, score: scoreCandidate(messageTokens, c) }))
      .sort((a, b) => b.score - a.score);
    const best = ranked[0]!;
    const secondBest = ranked[1]?.score ?? 0;
    if (best.score >= 3 && best.score > secondBest) {
      return { agentId: best.id, reason: "keyword" };
    }
  }

  const fallback =
    (defaultAgentId ? candidates.find((c) => c.id === defaultAgentId) : undefined) ??
    candidates[0]!;
  return { agentId: fallback.id, reason: "default" };
}
