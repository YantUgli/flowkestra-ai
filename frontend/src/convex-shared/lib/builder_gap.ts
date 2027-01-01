import type {
  BuilderGapModule,
  BuilderGapSeverity,
  BuilderGapStatus,
} from "../schema/builder_gaps";
import { sanitizePagePath } from "./support_report";

export const BUILDER_GAP_MODULES: ReadonlyArray<{
  value: BuilderGapModule;
  label: string;
}> = [
  { value: "landing_page_studio", label: "Landing Page Studio" },
  { value: "strategy_room", label: "Strategy Room" },
  { value: "social_studio", label: "Social Studio" },
  { value: "forms_studio", label: "Forms & Calculators" },
  { value: "crm_inbox", label: "CRM Inbox & Pipeline" },
  { value: "automations", label: "Automations" },
  { value: "meeting_room", label: "Meeting Room" },
  { value: "agents_studio", label: "AI Team Studio" },
  { value: "back_office", label: "Back Office & Vault" },
  { value: "other", label: "Other" },
];

export const BUILDER_GAP_MODULE_LABELS: Record<BuilderGapModule, string> = Object.fromEntries(
  BUILDER_GAP_MODULES.map((m) => [m.value, m.label]),
) as Record<BuilderGapModule, string>;

export const BUILDER_GAP_SEVERITIES: readonly BuilderGapSeverity[] = [
  "critical",
  "high",
  "medium",
];

export const BUILDER_GAP_STATUSES: readonly BuilderGapStatus[] = [
  "open",
  "planned",
  "built",
  "verified",
  "dismissed",
];

/** Unresolved tickets that still need Agy's attention or verification. */
export const STANDING_BUILDER_GAP_STATUSES: readonly BuilderGapStatus[] = [
  "open",
  "planned",
  "built",
];

const STANDING_STATUS_SET = new Set<BuilderGapStatus>(STANDING_BUILDER_GAP_STATUSES);

const SEVERITY_PRIORITY_RANK: Record<BuilderGapSeverity, number> = {
  critical: 0,
  high: 1,
  medium: 2,
};

const STATUS_PRIORITY_RANK: Record<BuilderGapStatus, number> = {
  open: 0,
  planned: 1,
  built: 2,
  verified: 3,
  dismissed: 4,
};

export function isStandingBuilderGapStatus(status: BuilderGapStatus): boolean {
  return STANDING_STATUS_SET.has(status);
}

/** Sorts Builder Gap tickets by severity (critical -> high -> medium), then standing status, then newest first. */
export function sortBuilderGapsByPriority<
  T extends { severity: BuilderGapSeverity; status: BuilderGapStatus; createdAt: number },
>(tickets: readonly T[]): T[] {
  return [...tickets].sort((a, b) => {
    const sevDiff = SEVERITY_PRIORITY_RANK[a.severity] - SEVERITY_PRIORITY_RANK[b.severity];
    if (sevDiff !== 0) return sevDiff;
    const statusDiff = STATUS_PRIORITY_RANK[a.status] - STATUS_PRIORITY_RANK[b.status];
    if (statusDiff !== 0) return statusDiff;
    return b.createdAt - a.createdAt;
  });
}

const VALID_MODULE_SET = new Set<string>(BUILDER_GAP_MODULES.map((m) => m.value));
const VALID_SEVERITY_SET = new Set<string>(BUILDER_GAP_SEVERITIES);

function stripControlChars(input: string): string {
  let out = "";
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code === 9 || code === 10 || (code >= 32 && code !== 127)) {
      out += input[i];
    }
  }
  return out;
}

function cleanSingleLine(raw: unknown, maxLen: number): string {
  if (typeof raw !== "string") return "";
  return stripControlChars(raw).replace(/[\r\n]+/g, " ").trim().slice(0, maxLen);
}

function cleanMultiLine(raw: unknown, maxLen: number): string {
  if (typeof raw !== "string") return "";
  return stripControlChars(raw).trim().slice(0, maxLen);
}

export function inferBuilderGapModule(context: {
  pagePath?: string;
  buildTargetTab?: string;
  appSlug?: string;
  roomKind?: string;
  marketingKind?: string;
}): BuilderGapModule {
  const tab = context.buildTargetTab?.toLowerCase() ?? "";
  if (tab === "crm-documents") return "back_office";
  if (tab === "crm-landing") return "landing_page_studio";
  if (tab === "crm-social") return "social_studio";
  if (tab === "crm-forms") return "forms_studio";
  if (tab === "crm-automations") return "automations";
  if (context.roomKind === "meeting") return "meeting_room";
  if (context.marketingKind === "evergreen" || context.marketingKind === "campaign") {
    return "strategy_room";
  }

  const path = (context.pagePath ?? "").toLowerCase();
  if (path.includes("tab=documents")) return "back_office";
  if (path.includes("tab=landing") || path.includes("/p/")) return "landing_page_studio";
  if (path.includes("tab=social") || path.includes("/creative-social")) return "social_studio";
  if (path.includes("tab=forms")) return "forms_studio";
  if (path.includes("tab=automations")) return "automations";
  if (path.includes("/marketing") || path.includes("strategy")) return "strategy_room";
  if (path.includes("/sales-ops") || path.includes("tab=inbox") || path.includes("tab=pipeline")) {
    return "crm_inbox";
  }
  if (path.includes("/meeting")) return "meeting_room";
  if (path.includes("/agents")) return "agents_studio";
  if (
    path.includes("/knowledge") ||
    path.includes("/settings") ||
    path.includes("/documents") ||
    path.includes("/back-office")
  ) {
    return "back_office";
  }
  if (context.appSlug === "sales-ops") return "crm_inbox";
  if (context.appSlug === "marketing" || context.appSlug === "omni-growth") {
    return "strategy_room";
  }
  return "other";
}

function normalizeModule(raw: unknown, fallback: BuilderGapModule): BuilderGapModule {
  if (typeof raw !== "string") return fallback;
  const cleaned = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (VALID_MODULE_SET.has(cleaned)) return cleaned as BuilderGapModule;
  if (cleaned.includes("landing")) return "landing_page_studio";
  if (cleaned.includes("strategy") || cleaned.includes("playbook") || cleaned.includes("foundation")) {
    return "strategy_room";
  }
  if (cleaned.includes("social") || cleaned.includes("creative")) return "social_studio";
  if (cleaned.includes("form") || cleaned.includes("quote") || cleaned.includes("calculator")) {
    return "forms_studio";
  }
  if (cleaned.includes("crm") || cleaned.includes("inbox") || cleaned.includes("pipeline") || cleaned.includes("sales")) {
    return "crm_inbox";
  }
  if (cleaned.includes("auto") || cleaned.includes("trigger")) return "automations";
  if (cleaned.includes("meeting") || cleaned.includes("board")) return "meeting_room";
  if (cleaned.includes("agent")) return "agents_studio";
  if (cleaned.includes("vault") || cleaned.includes("setting") || cleaned.includes("office")) {
    return "back_office";
  }
  return fallback;
}

function normalizeSeverity(raw: unknown): BuilderGapSeverity {
  if (typeof raw !== "string") return "high";
  const cleaned = raw.trim().toLowerCase();
  if (VALID_SEVERITY_SET.has(cleaned)) return cleaned as BuilderGapSeverity;
  if (cleaned === "p0" || cleaned === "blocker" || cleaned === "urgent") return "critical";
  if (cleaned === "p1" || cleaned === "major") return "high";
  if (cleaned === "p2" || cleaned === "low" || cleaned === "minor") return "medium";
  return "high";
}

export type SanitizedBuilderGapInput = {
  title: string;
  module: BuilderGapModule;
  severity: BuilderGapSeverity;
  screenPath?: string;
  screenTitle?: string;
  userGoal: string;
  whatAgentTried: string;
  missingCapability: string;
  suggestedFix?: string;
};

export function sanitizeLogBuilderGapInput(
  rawArguments: string,
  defaults: {
    pagePath?: string;
    pageTitle?: string;
    buildTargetTab?: string;
    appSlug?: string;
    roomKind?: string;
    marketingKind?: string;
  } = {},
): { ok: true; data: SanitizedBuilderGapInput } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawArguments);
  } catch {
    return { ok: false, error: "Tool arguments must be valid JSON." };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "Tool arguments must be a JSON object." };
  }
  const obj = parsed as Record<string, unknown>;

  const title = cleanSingleLine(obj.title, 140);
  if (title.length < 4) {
    return { ok: false, error: "Provide a clear title (at least 4 characters)." };
  }

  const userGoal = cleanMultiLine(obj.userGoal, 800);
  if (userGoal.length < 4) {
    return { ok: false, error: "Provide userGoal describing what the user/tester tried to achieve." };
  }

  const whatAgentTried = cleanMultiLine(obj.whatAgentTried, 1200);
  if (whatAgentTried.length < 4) {
    return {
      ok: false,
      error: "Provide whatAgentTried describing the exact tool or control you attempted.",
    };
  }

  const missingCapability = cleanMultiLine(obj.missingCapability, 1200);
  if (missingCapability.length < 4) {
    return {
      ok: false,
      error: "Provide missingCapability describing the exact missing tool, parameter, or UI control.",
    };
  }

  const suggestedFix = cleanMultiLine(obj.suggestedFix, 1500) || undefined;
  const fallbackModule = inferBuilderGapModule(defaults);
  const module = normalizeModule(obj.module, fallbackModule);
  const severity = normalizeSeverity(obj.severity);

  const explicitPath =
    typeof obj.screenPath === "string" ? sanitizePagePath(obj.screenPath) : undefined;
  const screenPath = explicitPath ?? sanitizePagePath(defaults.pagePath);

  const explicitTitle = cleanSingleLine(obj.screenTitle, 160);
  const screenTitle = explicitTitle || cleanSingleLine(defaults.pageTitle, 160) || undefined;

  return {
    ok: true,
    data: {
      title,
      module,
      severity,
      ...(screenPath ? { screenPath } : {}),
      ...(screenTitle ? { screenTitle } : {}),
      userGoal,
      whatAgentTried,
      missingCapability,
      ...(suggestedFix ? { suggestedFix } : {}),
    },
  };
}

export type BuilderGapBriefRecord = {
  _id?: string;
  title: string;
  module: BuilderGapModule;
  severity: BuilderGapSeverity;
  status: BuilderGapStatus;
  workspaceName?: string;
  screenPath?: string;
  screenTitle?: string;
  reportedByAgentName: string;
  userGoal: string;
  whatAgentTried: string;
  missingCapability: string;
  suggestedFix?: string;
  devNotes?: string;
  createdAt: number;
};

export type FormatBuilderGapBriefOptions = {
  sourceOrigin?: string;
  scopeLabel?: string;
};

function describeSourceOrigin(rawOrigin?: string): string | null {
  const origin = rawOrigin?.trim();
  if (!origin) return null;
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(origin);
  return isLocal ? `Local App (\`${origin}\`)` : `Online App (\`${origin}\`)`;
}

/** Formats one or more Builder Gap tickets into a clean Markdown handoff brief for Agy. */
export function formatBuilderGapBriefForAgy(
  tickets: BuilderGapBriefRecord[],
  options?: FormatBuilderGapBriefOptions,
): string {
  if (tickets.length === 0) return "";
  const ordered = tickets.length > 1 ? sortBuilderGapsByPriority(tickets) : tickets;
  const header =
    ordered.length === 1
      ? "# Builder Gap Ticket for Agy"
      : `# Builder Gap Inbox Handoff for Agy (${ordered.length} tickets)`;

  const sevCounts: Record<BuilderGapSeverity, number> = { critical: 0, high: 0, medium: 0 };
  for (const t of ordered) {
    sevCounts[t.severity] += 1;
  }
  const sevSummary = [
    sevCounts.critical > 0 ? `${sevCounts.critical} Critical` : null,
    sevCounts.high > 0 ? `${sevCounts.high} High` : null,
    sevCounts.medium > 0 ? `${sevCounts.medium} Medium` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const sourceDesc = describeSourceOrigin(options?.sourceOrigin);
  const metaParts = [
    sourceDesc ? `**Source:** ${sourceDesc}` : null,
    options?.scopeLabel ? `**Scope:** ${options.scopeLabel}` : null,
    ordered.length > 1 && sevSummary ? `**Breakdown:** ${sevSummary}` : null,
  ].filter(Boolean);

  const sections = ordered.map((t, idx) => {
    const prefix = ordered.length > 1 ? `${idx + 1}. ` : "";
    const sev = t.severity.toUpperCase();
    const mod = BUILDER_GAP_MODULE_LABELS[t.module] ?? t.module;
    const screenParts = [
      t.screenTitle,
      t.screenPath ? `\`${t.screenPath}\`` : undefined,
      t.workspaceName ? `Workspace: ${t.workspaceName}` : undefined,
    ].filter(Boolean);

    const lines: string[] = [
      `## ${prefix}[${sev}] ${t.title}`,
      `- **Module:** ${mod} | **Status:** ${t.status} | **Reported by:** ${t.reportedByAgentName}`,
    ];
    if (t._id) {
      lines.push(`- **Ticket ID:** \`${t._id}\``);
    }
    if (screenParts.length > 0) {
      lines.push(`- **Screen:** ${screenParts.join(" — ")}`);
    }
    lines.push(
      `- **User Goal:** ${t.userGoal}`,
      `- **What Was Tried:** ${t.whatAgentTried}`,
      `- **Missing Capability:** ${t.missingCapability}`,
    );
    if (t.suggestedFix) {
      lines.push(`- **Suggested Fix:** ${t.suggestedFix}`);
    }
    if (t.devNotes) {
      lines.push(`- **Dev Notes:** ${t.devNotes}`);
    }
    return lines.join("\n");
  });

  const introLines = [
    header,
    "_Inspect these capability gaps from the Builder Gap Inbox, propose a build plan, and implement the approved fixes._",
    ...(metaParts.length > 0 ? [`- ${metaParts.join(" | ")}`] : []),
    "",
  ];

  return [...introLines, sections.join("\n\n---\n\n")].join("\n");
}
