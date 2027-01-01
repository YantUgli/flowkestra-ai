/**
 * Shared Major Area definitions and pure helpers for living ongoing threads
 * and smart auto-compacting dividers (used by both Convex and frontend).
 */

export const AUTO_COMPACT_THRESHOLD = 20;

export const AREA_LABELS: Record<string, string> = {
  agents: "Agents & Hiring",
  "sales-ops": "Sales & Operations",
  marketing: "Marketing",
  "creative-social": "Creative & Social Media",
  foundations: "Foundations",
  "back-office": "Back Office",
  knowledge: "Knowledge Base",
  sops: "Playbooks & Rules",
  governance: "Activity & Audits",
  settings: "Settings",
  overview: "Business Overview",
  support: "Support & Feedback",
  account: "Personal Settings",
};

export function getAreaLabel(areaKey: string): string {
  return AREA_LABELS[areaKey] ?? "Workspace Office";
}

export function resolveWorkspaceAreaFromPath(pathname: string): {
  areaKey: string;
  label: string;
} {
  const clean = pathname.split("?")[0] ?? pathname;
  if (/\/agents(\/|$)/.test(clean)) return { areaKey: "agents", label: AREA_LABELS.agents };
  if (/\/sales-ops(\/|$)/.test(clean)) return { areaKey: "sales-ops", label: AREA_LABELS["sales-ops"] };
  if (/\/marketing(\/|$)/.test(clean)) return { areaKey: "marketing", label: AREA_LABELS.marketing };
  if (/\/creative-social(\/|$)/.test(clean)) return { areaKey: "creative-social", label: AREA_LABELS["creative-social"] };
  if (/\/foundations(\/|$)/.test(clean)) return { areaKey: "foundations", label: AREA_LABELS.foundations };
  if (/\/back-office(\/|$)/.test(clean)) return { areaKey: "back-office", label: AREA_LABELS["back-office"] };
  if (/\/knowledge(\/|$)/.test(clean)) return { areaKey: "knowledge", label: AREA_LABELS.knowledge };
  if (/\/sops(\/|$)/.test(clean)) return { areaKey: "sops", label: AREA_LABELS.sops };
  if (/\/governance(\/|$)/.test(clean)) return { areaKey: "governance", label: AREA_LABELS.governance };
  if (/\/settings(\/|$)/.test(clean)) return { areaKey: "settings", label: AREA_LABELS.settings };
  if (/\/support(\/|$)/.test(clean)) return { areaKey: "support", label: AREA_LABELS.support };
  if (/\/account(\/|$)/.test(clean)) return { areaKey: "account", label: AREA_LABELS.account };
  return { areaKey: "overview", label: AREA_LABELS.overview };
}

export function formatArchiveTitle(baseTitle: string, isoDate: string): string {
  const date = new Date(isoDate);
  const formatted = Number.isNaN(date.getTime())
    ? isoDate.slice(0, 10)
    : date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
  const trimmed = baseTitle.replace(/\s*·\s*[A-Z][a-z]{2}\s+\d{1,2},\s+\d{4}$/, "").trim();
  return `${trimmed || "Chat"} · ${formatted}`.slice(0, 80);
}

function truncateLine(raw: string, max: number): string {
  const single = raw.replace(/\s+/g, " ").trim();
  if (single.length <= max) return single;
  return `${single.slice(0, max - 1).trimEnd()}…`;
}

export function buildCompactSummary(
  messages: Array<{ senderType: "user" | "agent" | "system"; content: string }>,
  label: string,
): { header: string; body: string } {
  const userMsgs = messages.filter((m) => m.senderType === "user" && m.content.trim().length > 0);
  const agentMsgs = messages.filter((m) => m.senderType === "agent" && m.content.trim().length > 0);
  const count = userMsgs.length + agentMsgs.length;

  const firstAsk = userMsgs[0] ? truncateLine(userMsgs[0].content, 110) : "";
  const latestAsk =
    userMsgs.length > 1 ? truncateLine(userMsgs[userMsgs.length - 1]!.content, 100) : "";
  const latestReply =
    agentMsgs.length > 0 ? truncateLine(agentMsgs[agentMsgs.length - 1]!.content, 140) : "";

  const header = `${label} · ${count} ${count === 1 ? "msg" : "msgs"}`;
  const lines: string[] = [];
  if (firstAsk) lines.push(`- Asked: ${firstAsk}`);
  if (latestAsk) lines.push(`- Latest request: ${latestAsk}`);
  if (latestReply) lines.push(`- Outcome: ${latestReply}`);
  if (lines.length === 0) lines.push("- Earlier conversation folded for a clean screen.");

  return { header, body: lines.join("\n") };
}
