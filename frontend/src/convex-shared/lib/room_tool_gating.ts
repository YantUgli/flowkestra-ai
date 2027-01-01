export type RoomToolGatingInput = {
  isLounge: boolean;
  isChromeCompanion: boolean;
  isGia: boolean;
  isProjectAgent: boolean;
  appSlug?: string;
  roomKind?: string;
  marketingKind?: string;
  buildTargetTab?: string;
  hasOriginatingLandingDraft?: boolean;
  pagePath?: string;
  hasWorkspaceId: boolean;
  hasActingUserId: boolean;
  isPlatformAdmin?: boolean;
  canAct: boolean;
};

export type RoomToolFlags = {
  isMarketingSurface: boolean;
  isGrowthHubRoom: boolean;
  onAgentsPage: boolean;
  onSupportPage: boolean;
  includeGrowthFrameworkTool: boolean;
  includeAgentStudioWriteTools: boolean;
  includeLandingPageTools: boolean;
  includeDocumentStudioTools: boolean;
  includeMarketingAuthoringTools: boolean;
  includeProposeUiActions: boolean;
  includeSupportReportTools: boolean;
  includeBuilderGapTool: boolean;
};

const NON_CANVAS_QUERY_TABS = new Set([
  "landing",
  "social",
  "calendar",
  "documents",
  "briefs",
  "forms",
  "links",
  "chatbots",
  "broadcasts",
  "bookings",
  "automations",
  "inbox",
  "pipeline",
  "contacts",
  "catalog",
  "approvals",
  "settings",
  "overview",
]);

function hasRouteSegment(pagePath: string | undefined, segment: string): boolean {
  if (!pagePath) return false;
  const withoutQueryOrHash = pagePath.split(/[?#]/, 1)[0] ?? "";
  const collapsed = withoutQueryOrHash.trim().toLowerCase().replace(/\/+/g, "/");
  if (!collapsed) return false;
  const withLeadingSlash = collapsed.startsWith("/") ? collapsed : `/${collapsed}`;
  const strippedWorkspace = withLeadingSlash.replace(/^\/w\/[^/]+(?=\/|$)/, "");
  const escaped = segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|/)${escaped}(?:/|$)`).test(strippedWorkspace);
}

function readQueryTabParam(pagePath: string | undefined): string | undefined {
  if (!pagePath) return undefined;
  const qIdx = pagePath.indexOf("?");
  if (qIdx === -1) return undefined;
  const query = pagePath.slice(qIdx + 1).split("#", 1)[0] ?? "";
  for (const part of query.split("&")) {
    const [rawKey, rawVal = ""] = part.split("=", 2);
    if (rawKey.trim().toLowerCase() === "tab") {
      try {
        return decodeURIComponent(rawVal).trim().toLowerCase() || undefined;
      } catch {
        return rawVal.trim().toLowerCase() || undefined;
      }
    }
  }
  return undefined;
}

/**
 * Cross-Page & Pinned-Chat Write-Target Guardrail:
 * Project Canvas authoring (`create_canvas_tab` / `update_canvas_tab`) is only allowed when
 * the user is actually on a Canvas-capable surface (Projects, Campaigns, Foundations Playbook,
 * or Meetings) — NEVER while a Studio build target (e.g. Landing Page Studio) is active,
 * while a Pinned Chat is locked to an originating Landing Page draft, or on non-Canvas tabs
 * like Creative & Social Media, Marketing Briefs, Forms, or Sales & Operations.
 */
export function isCanvasEditingAllowedOnSurface(input: {
  canEditShared: boolean;
  roomStatus?: string;
  buildTargetTab?: string;
  hasOriginatingLandingDraft?: boolean;
  pagePath?: string;
  threadAreaKey?: string;
}): boolean {
  if (!input.canEditShared || input.roomStatus === "archived") return false;
  if (input.buildTargetTab) return false;
  if (input.hasOriginatingLandingDraft) return false;
  if (input.threadAreaKey?.startsWith("briefs:")) return false;
  if (
    hasRouteSegment(input.pagePath, "creative-social") ||
    hasRouteSegment(input.pagePath, "sales-ops")
  ) {
    return false;
  }
  const tab = readQueryTabParam(input.pagePath);
  if (tab && NON_CANVAS_QUERY_TABS.has(tab)) return false;
  return true;
}

/**
 * Computes role- and surface-scoped tool gating flags for room runs.
 * Pure and stable by role/page so OpenAI prompt prefix caching stays intact.
 */
export function computeRoomToolFlags(input: RoomToolGatingInput): RoomToolFlags {
  const isMarketingSurface =
    input.appSlug === "marketing" ||
    input.appSlug === "omni-growth" ||
    Boolean(input.marketingKind);

  const isGrowthHubRoom =
    (input.roomKind === "app" &&
      (input.appSlug === "omni-growth" ||
        input.appSlug === "marketing" ||
        input.appSlug === "sales-ops")) ||
    Boolean(input.marketingKind);

  const onAgentsPage = hasRouteSegment(input.pagePath, "agents");
  const onSupportPage = hasRouteSegment(input.pagePath, "support");

  const includeGrowthFrameworkTool = input.isGia || isGrowthHubRoom;

  const includeAgentStudioWriteTools =
    !input.isLounge &&
    !input.isChromeCompanion &&
    input.hasActingUserId &&
    input.hasWorkspaceId &&
    (input.isGia || onAgentsPage);

  const includeLandingPageTools =
    !input.isLounge &&
    input.canAct &&
    (input.buildTargetTab === "crm-landing" || Boolean(input.hasOriginatingLandingDraft));

  const includeDocumentStudioTools =
    !input.isLounge &&
    input.canAct &&
    input.buildTargetTab === "crm-documents";

  const includeMarketingAuthoringTools =
    !input.isLounge && input.hasWorkspaceId && isMarketingSurface;

  const includeProposeUiActions =
    !input.isLounge && !input.isChromeCompanion && input.canAct;

  const includeSupportReportTools =
    input.hasActingUserId && (input.isGia || onSupportPage);

  const includeBuilderGapTool =
    !input.isLounge && Boolean(input.isPlatformAdmin) && input.hasActingUserId;

  return {
    isMarketingSurface,
    isGrowthHubRoom,
    onAgentsPage,
    onSupportPage,
    includeGrowthFrameworkTool,
    includeAgentStudioWriteTools,
    includeLandingPageTools,
    includeDocumentStudioTools,
    includeMarketingAuthoringTools,
    includeProposeUiActions,
    includeSupportReportTools,
    includeBuilderGapTool,
  };
}
