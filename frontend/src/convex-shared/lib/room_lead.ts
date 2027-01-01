import type { Doc } from "../_generated/dataModel";
import type { RoomAgentRef } from "./room_prompt";

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Expands an agent name like "GIA (Growth Intelligent Assistant)" to searchable aliases ["GIA (Growth Intelligent Assistant)", "GIA"]. */
export function expandAgentAliases(name: string): string[] {
  const trimmed = name.trim();
  if (!trimmed) return [];
  const aliases = new Set<string>([trimmed]);
  const parenIdx = trimmed.indexOf("(");
  if (parenIdx > 0) {
    const base = trimmed.slice(0, parenIdx).trim();
    if (base.length >= 2) aliases.add(base);
  }
  return [...aliases];
}

function buildAliasEntries(agents: RoomAgentRef[]): Array<{ id: string; name: string; alias: string }> {
  const entries: Array<{ id: string; name: string; alias: string }> = [];
  for (const agent of agents) {
    for (const alias of expandAgentAliases(agent.name)) {
      entries.push({ id: agent.id, name: agent.name, alias });
    }
  }
  entries.sort((a, b) => b.alias.length - a.alias.length);
  return entries;
}

/**
 * Resolves @mentions while supporting shortened base names like "@GIA" for "GIA (Growth Intelligent Assistant)".
 */
export function parseMentionsWithAliases(content: string, agents: RoomAgentRef[]): string[] {
  const found = new Set<string>();
  let remaining = content;
  for (const entry of buildAliasEntries(agents)) {
    const pattern = new RegExp(`(^|[^\\w])@${escapeRegExp(entry.alias)}(?![\\w])`, "i");
    if (!pattern.test(remaining)) continue;
    found.add(entry.id);
    remaining = remaining.replace(new RegExp(`@${escapeRegExp(entry.alias)}(?![\\w])`, "gi"), " ");
  }
  return [...found];
}

/**
 * Detects explicit room handover / takeover instructions such as:
 *  - "@GIA handover to AIFOS"
 *  - "GIA please give way to @AIFOS"
 *  - "@AIFOS take over the room pls"
 *  - "let AIFOS lead this session"
 */
export function detectLeadTransferRequest(
  content: string,
  agents: RoomAgentRef[],
): { targetAgentId: string; targetAgentName: string } | null {
  const trimmed = content.trim();
  if (!trimmed || agents.length === 0) return null;

  const entries = buildAliasEntries(agents);
  if (entries.length === 0) return null;

  // Pattern A: Transfer target explicitly comes right after a handover/switch verb:
  // e.g., "@GIA handover to AIFOS", "give way to @AIFOS", "pass the room to AIFOS", "switch to AIFOS".
  for (const entry of entries) {
    const escaped = escapeRegExp(entry.alias);
    const toTargetRe = new RegExp(
      `(?:^|[^\\w])(?:hand\\s*over|hand\\s*off|give\\s+way|pass(?:\\s+(?:it|this|the\\s+(?:room|lead|chat|session|facilitation|floor)))?|transfer(?:\\s+(?:the\\s+)?(?:lead|room|chat|session|facilitation))?|switch|delegate)(?:\\s+(?:over\\s+)?to|\\s+to)\\s+@?${escaped}(?![\\w])`,
      "i",
    );
    if (toTargetRe.test(trimmed)) {
      return { targetAgentId: entry.id, targetAgentName: entry.name };
    }
  }

  // Pattern B: "let AIFOS lead/take over", "ask AIFOS to lead/take over", "make AIFOS lead"
  for (const entry of entries) {
    const escaped = escapeRegExp(entry.alias);
    const letTargetRe = new RegExp(
      `(?:^|[^\\w])(?:let|have|make|ask)\\s+@?${escaped}(?:\\s+to)?\\s+(?:take\\s*over|lead|facilitate|run\\s+(?:the|this))(?![\\w])`,
      "i",
    );
    if (letTargetRe.test(trimmed)) {
      return { targetAgentId: entry.id, targetAgentName: entry.name };
    }
  }

  // Pattern C: "@AIFOS take over ...", "AIFOS take over the room", "@AIFOS lead the room"
  for (const entry of entries) {
    const escaped = escapeRegExp(entry.alias);
    const directTakeoverRe = new RegExp(
      `(?:^|[^\\w])@?${escaped}\\b[^.?!\\n]{0,40}\\b(?:take\\s*over|lead\\s+(?:the|this)\\s+(?:room|chat|session|facilitation)|facilitate\\s+(?:the|this))(?![\\w])`,
      "i",
    );
    if (directTakeoverRe.test(trimmed)) {
      return { targetAgentId: entry.id, targetAgentName: entry.name };
    }
  }

  return null;
}

export function pickDefaultRoomLeader(
  _room: Pick<Doc<"rooms">, "marketingKind" | "appSlug">,
  participants: Doc<"agents">[],
): Doc<"agents"> | null {
  const enabled = participants.filter((a) => a.enabled);
  return enabled.find((a) => a.systemRole === "gia") ?? enabled[0] ?? participants[0] ?? null;
}

export function pickEffectiveRoomLead({
  room,
  thread,
  participants,
}: {
  room: Pick<Doc<"rooms">, "marketingKind" | "appSlug" | "leadAgentId">;
  thread?: Pick<Doc<"projectThreads">, "leadAgentId"> | null;
  participants: Doc<"agents">[];
}): Doc<"agents"> | null {
  const enabled = participants.filter((a) => a.enabled);
  const storedId = thread ? thread.leadAgentId : room.leadAgentId;
  if (storedId) {
    const match = enabled.find((a) => a._id === storedId);
    if (match) return match;
  }
  return pickDefaultRoomLeader(room, participants);
}
