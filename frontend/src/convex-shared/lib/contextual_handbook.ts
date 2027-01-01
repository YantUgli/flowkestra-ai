import { APP_KNOWLEDGE_TOPICS, type AppKnowledgeTopic } from "./app_knowledge_map";

export type ContextualHandbookInput = {
  pagePath?: string;
  appSlug?: string;
  marketingKind?: string;
  isLounge?: boolean;
  customerType?: "b2b" | "b2c" | "both";
  isGia?: boolean;
};

const MAX_CONTEXTUAL_HANDBOOK_CHARS = 1600;

const TOPIC_BY_ID = new Map<string, AppKnowledgeTopic>(
  APP_KNOWLEDGE_TOPICS.map((topic) => [topic.id, topic]),
);

const PATH_SEGMENT_RULES: ReadonlyArray<readonly [segment: string, topicId: string]> = [
  ["marketing", "marketing"],
  ["creative-social", "marketing"],
  ["sales-ops", "sales-ops"],
  ["back-office", "back-office"],
  ["agents", "agents"],
  ["settings", "settings"],
  ["members", "settings"],
  ["knowledge", "knowledge-base"],
  ["sops", "playbooks"],
  ["governance", "governance"],
  ["meeting", "meeting-room"],
  ["rooms", "project-suites"],
  ["support", "support"],
  ["account", "support"],
];

const APP_SLUG_TOPIC_MAP: Readonly<Record<string, string>> = {
  marketing: "marketing",
  "creative-social": "marketing",
  "omni-growth": "marketing",
  "sales-ops": "sales-ops",
  "back-office": "back-office",
};

const GROWTH_SURFACE_TOPIC_IDS = new Set(["marketing", "sales-ops", "back-office"]);

const CUSTOMER_FOCUS_LINES: Readonly<Record<"b2b" | "b2c" | "both", string>> = {
  b2b: "Customer focus: B2B (tailor for buying committees, ROI, qualification & QBRs).",
  b2c: "Customer focus: B2C (tailor for purchase triggers, quick checkout, WhatsApp & promos).",
  both: "Customer focus: Both B2B & B2C (tailor recommendations to each segment explicitly).",
};

function normalizePagePath(pagePath: string | undefined): string {
  if (!pagePath) return "";
  const withoutQueryOrHash = pagePath.split(/[?#]/, 1)[0] ?? "";
  const collapsed = withoutQueryOrHash.trim().toLowerCase().replace(/\/+/g, "/");
  if (!collapsed) return "";
  const withLeadingSlash = collapsed.startsWith("/") ? collapsed : `/${collapsed}`;
  const strippedWorkspace = withLeadingSlash.replace(/^\/w\/[^/]+(?=\/|$)/, "");
  if (strippedWorkspace.length > 1 && strippedWorkspace.endsWith("/")) {
    return strippedWorkspace.slice(0, -1);
  }
  return strippedWorkspace;
}

function matchesSegment(path: string, segment: string): boolean {
  const escaped = segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^\\/${escaped}(?:\\/|$)`).test(path);
}

function resolveTopicId(
  normalizedPath: string,
  normalizedAppSlug: string,
  normalizedMarketingKind: string,
): string | null {
  if (normalizedPath) {
    for (const [segment, topicId] of PATH_SEGMENT_RULES) {
      if (matchesSegment(normalizedPath, segment)) {
        return topicId;
      }
    }
  }

  if (normalizedAppSlug) {
    const slugTopic = APP_SLUG_TOPIC_MAP[normalizedAppSlug];
    if (slugTopic) return slugTopic;
  }

  if (normalizedMarketingKind) {
    return "marketing";
  }

  return null;
}

function truncateCleanly(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  if (maxLength <= 3) return "...".slice(0, Math.max(0, maxLength));

  const budget = maxLength - 3;
  const slice = text.slice(0, budget);
  const lastNewline = slice.lastIndexOf("\n");
  if (lastNewline >= Math.floor(budget * 0.6)) {
    return `${slice.slice(0, lastNewline).trimEnd()}...`;
  }
  const lastSpace = slice.lastIndexOf(" ");
  if (lastSpace >= Math.floor(budget * 0.6)) {
    return `${slice.slice(0, lastSpace).trimEnd()}...`;
  }
  return `${slice.trimEnd()}...`;
}

/**
 * Pure, browser-safe helper returning at most one screen-matched app handbook snippet
 * (<= 1600 chars) plus optional B2B/B2C & campaign/evergreen scope notes for GIA.
 */
export function buildContextualHandbookHint(input: ContextualHandbookInput): string {
  if (input.isLounge === true) {
    return "";
  }

  const normalizedPath = normalizePagePath(input.pagePath);
  const normalizedAppSlug = (input.appSlug ?? "").trim().toLowerCase();
  const normalizedMarketingKind = (input.marketingKind ?? "").trim().toLowerCase();

  const topicId = resolveTopicId(normalizedPath, normalizedAppSlug, normalizedMarketingKind);
  if (!topicId) return "";

  const topic = TOPIC_BY_ID.get(topicId);
  if (!topic) return "";

  const header = `[Active Screen Reference — ${topic.title} (${topic.route})]`;
  const footerLines: string[] = [];

  const isGrowthSurface =
    GROWTH_SURFACE_TOPIC_IDS.has(topicId) || Boolean(normalizedMarketingKind);

  if (input.isGia && isGrowthSurface) {
    if (input.customerType && CUSTOMER_FOCUS_LINES[input.customerType]) {
      footerLines.push(CUSTOMER_FOCUS_LINES[input.customerType]);
    }

    if (normalizedMarketingKind === "campaign") {
      footerLines.push(
        "Active scope: Campaign room (includes campaign-only stages rc_paid and ex_cro).",
      );
    } else if (
      normalizedMarketingKind === "evergreen" ||
      /(?:^|\/)foundations(?:\/|$)/.test(normalizedPath)
    ) {
      footerLines.push("Active scope: Evergreen Foundations (company-wide).");
    }
  }

  const footer = footerLines.length > 0 ? `\n${footerLines.join("\n")}` : "";
  const fullText = `${header}\n${topic.details}${footer}`;
  if (fullText.length <= MAX_CONTEXTUAL_HANDBOOK_CHARS) {
    return fullText;
  }

  const detailsBudget = MAX_CONTEXTUAL_HANDBOOK_CHARS - header.length - 1 - footer.length;
  if (detailsBudget > 40) {
    const truncatedDetails = truncateCleanly(topic.details, detailsBudget);
    const composed = `${header}\n${truncatedDetails}${footer}`;
    return composed.length <= MAX_CONTEXTUAL_HANDBOOK_CHARS
      ? composed
      : truncateCleanly(composed, MAX_CONTEXTUAL_HANDBOOK_CHARS);
  }

  return truncateCleanly(fullText, MAX_CONTEXTUAL_HANDBOOK_CHARS);
}
