import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  getFirstVisibleTab,
  isTabEnabled,
  type PartialWorkspaceEnabledTabs,
} from "@/convex/lib/workspace_settings.ts";
import type { SalesOpsTabKey } from "@/lib/workspace-editions.ts";

export type GrowthSectionMode =
  | "marketing"
  | "creative_social"
  | "sales_ops"
  | "all";

export type GrowthTab =
  | "overview"
  | "foundations"
  | "briefs"
  | "campaigns"
  | "landing"
  | "social"
  | "calendar"
  | "documents"
  | "inbox"
  | "pipeline"
  | "contacts"
  | "links"
  | "forms"
  | "chatbots"
  | "bookings"
  | "broadcasts"
  | "automations"
  | "approvals"
  | "catalog"
  | "settings";

export type QueuedChatPrompt = {
  id: string;
  text: string;
  localGreeting?: string;
  imageDataUrl?: string;
  autoSend?: boolean;
  startNewChat?: boolean;
  hiddenFromFeed?: boolean;
  waitForCanvasItemId?: Id<"projectCanvasItems">;
};

export type GrowthPageContext = {
  title: string;
  url: string;
  text: string;
};

export type GrowthBreadcrumbItem = {
  label: string;
  onClick?: () => void;
};

export const VALID_TABS = new Set<GrowthTab>([
  "overview",
  "foundations",
  "briefs",
  "campaigns",
  "landing",
  "social",
  "calendar",
  "documents",
  "inbox",
  "pipeline",
  "contacts",
  "links",
  "forms",
  "chatbots",
  "bookings",
  "broadcasts",
  "automations",
  "approvals",
  "catalog",
  "settings",
]);

export const TAB_LABELS: Record<GrowthTab, string> = {
  overview: "Overview",
  foundations: "Strategy Room",
  briefs: "Briefs",
  campaigns: "Campaigns",
  landing: "Landing Pages",
  social: "Media Studio",
  calendar: "Posting Calendar",
  documents: "Documents",
  inbox: "Inbox",
  pipeline: "Pipeline",
  contacts: "Contacts",
  links: "Links",
  forms: "Forms",
  chatbots: "AI Chatbot",
  bookings: "Booking Calendar",
  broadcasts: "Broadcasts",
  automations: "Automations",
  approvals: "Approvals",
  catalog: "Catalog",
  settings: "Settings",
};

export const MARKETING_TABS = new Set<GrowthTab>([
  "overview",
  "foundations",
  "campaigns",
  "forms",
  "links",
  "chatbots",
  "broadcasts",
]);

export const CREATIVE_SOCIAL_TABS = new Set<GrowthTab>([
  "landing",
  "social",
  "calendar",
  "documents",
]);

export function parseTab(raw: string | null): GrowthTab | null {
  if (raw === "suite" || raw === "briefs") return "campaigns";
  if (raw && VALID_TABS.has(raw as GrowthTab)) {
    return raw as GrowthTab;
  }
  return null;
}

export function getAllowedTabs(
  sectionMode: GrowthSectionMode,
  salesOpsVisibleTabs: readonly SalesOpsTabKey[],
  enabledTabs?: PartialWorkspaceEnabledTabs | null,
): Set<GrowthTab> {
  if (sectionMode === "marketing") {
    return new Set<GrowthTab>(
      [
        "overview",
        "foundations",
        "campaigns",
        "forms",
        "links",
        "chatbots",
        "broadcasts",
      ].filter((t) => isTabEnabled(enabledTabs, "marketing", t)) as GrowthTab[],
    );
  }
  if (sectionMode === "creative_social") {
    return new Set<GrowthTab>(
      ["landing", "social", "calendar", "documents"].filter((t) =>
        isTabEnabled(enabledTabs, "creativeSocial", t),
      ) as GrowthTab[],
    );
  }
  if (sectionMode === "sales_ops") {
    return new Set<GrowthTab>(
      ["overview", ...salesOpsVisibleTabs, "approvals"].filter((t) =>
        isTabEnabled(enabledTabs, "salesOps", t),
      ) as GrowthTab[],
    );
  }
  const out = new Set<GrowthTab>();
  for (const t of VALID_TABS) {
    if (MARKETING_TABS.has(t)) {
      if (isTabEnabled(enabledTabs, "marketing", t)) out.add(t);
    } else if (CREATIVE_SOCIAL_TABS.has(t)) {
      if (isTabEnabled(enabledTabs, "creativeSocial", t)) out.add(t);
    } else if (isTabEnabled(enabledTabs, "salesOps", t)) {
      out.add(t);
    }
  }
  return out;
}

export function getFirstAllowedTab(
  sectionMode: GrowthSectionMode,
  allowedTabs: ReadonlySet<GrowthTab>,
  enabledTabs?: PartialWorkspaceEnabledTabs | null,
): GrowthTab | null {
  if (sectionMode === "marketing") {
    return (getFirstVisibleTab("marketing", enabledTabs, allowedTabs) as GrowthTab | null);
  }
  if (sectionMode === "creative_social") {
    return (getFirstVisibleTab("creativeSocial", enabledTabs, allowedTabs) as GrowthTab | null);
  }
  if (sectionMode === "sales_ops") {
    return (getFirstVisibleTab("salesOps", enabledTabs, allowedTabs) as GrowthTab | null);
  }
  const first = allowedTabs.values().next().value;
  return first ?? null;
}

export function isSalesOpsLabelTab(tab: GrowthTab): tab is SalesOpsTabKey {
  return (
    tab === "inbox" ||
    tab === "pipeline" ||
    tab === "contacts" ||
    tab === "bookings" ||
    tab === "automations" ||
    tab === "catalog" ||
    tab === "settings"
  );
}

export function getGrowthTabDisplayLabel(
  sectionMode: GrowthSectionMode,
  activeTab: GrowthTab,
  getSalesOpsLabel: (tab: SalesOpsTabKey) => string,
): string {
  if (sectionMode === "sales_ops" && isSalesOpsLabelTab(activeTab)) {
    return getSalesOpsLabel(activeTab);
  }
  return TAB_LABELS[activeTab];
}

export function buildCrmPageContext({
  sectionMode,
  isMarketingOrCreative,
  getSalesOpsLabel,
  activeTab,
  pipelineView,
  ticketSummary,
  inboxAttentionCount,
  pendingApprovalsCount,
  studioContexts,
  followMeEnabled,
}: {
  sectionMode: GrowthSectionMode;
  isMarketingOrCreative: boolean;
  getSalesOpsLabel: (tab: SalesOpsTabKey) => string;
  activeTab: GrowthTab;
  pipelineView: "sales" | "tickets";
  ticketSummary?:
    | {
        openCount: number;
        needsReviewCount: number;
        overdueCount: number;
      }
    | null;
  inboxAttentionCount: number;
  pendingApprovalsCount: number;
  studioContexts: {
    automations?: string;
    links?: string;
    forms?: string;
    chatbots?: string;
    broadcasts?: string;
    landing?: string;
    social?: string;
    calendar?: string;
    documents?: string;
    bookings?: string;
    inbox?: string;
  };
  followMeEnabled: boolean;
}): GrowthPageContext {
  const url = typeof window !== "undefined" ? window.location.href : "";
  const hubName =
    sectionMode === "creative_social"
      ? "Creative & Social Media"
      : sectionMode === "marketing"
        ? "Marketing"
        : sectionMode === "sales_ops"
          ? "Sales & Operations"
          : "Growth Hub";
  const tabLabel = getGrowthTabDisplayLabel(sectionMode, activeTab, getSalesOpsLabel);
  const title = `${hubName} · ${tabLabel}`;

  const activeStudioText =
    activeTab === "automations"
      ? studioContexts.automations
      : activeTab === "links"
        ? studioContexts.links
        : activeTab === "forms"
          ? studioContexts.forms
          : activeTab === "chatbots"
            ? studioContexts.chatbots
            : activeTab === "broadcasts"
              ? studioContexts.broadcasts
              : activeTab === "landing"
              ? studioContexts.landing
              : activeTab === "social"
                ? studioContexts.social
                : activeTab === "calendar"
                  ? studioContexts.calendar
                  : activeTab === "documents"
                    ? studioContexts.documents
                    : activeTab === "bookings"
                  ? studioContexts.bookings
                  : activeTab === "inbox"
                    ? studioContexts.inbox
                    : undefined;

  if (activeStudioText) {
    return { title, url, text: activeStudioText };
  }

  const ticketSuffix =
    !isMarketingOrCreative && ticketSummary
      ? ` Support Tickets: ${ticketSummary.openCount} open (${ticketSummary.needsReviewCount} waiting for human review, ${ticketSummary.overdueCount} SLA overdue).`
      : "";
  const commandCenterSuffix =
    !isMarketingOrCreative && activeTab === "overview"
      ? ` Command Center summary: ${inboxAttentionCount} inbox chats needing attention, ${pendingApprovalsCount} pending approvals.`
      : "";

  return {
    title,
    url,
    text: `Currently viewing ${hubName} -> ${tabLabel} tab${
      activeTab === "pipeline"
        ? ` (${pipelineView === "tickets" ? "Support Tickets" : "Sales Pipeline"})`
        : ""
    }. Follow-Me Mode is ${followMeEnabled ? "ON" : "PAUSED"}.${commandCenterSuffix}${ticketSuffix}`,
  };
}

export function buildGrowthBreadcrumbs({
  sectionMode,
  activeTab,
  getSalesOpsLabel,
  onTabChange,
  isFoundationsActive,
  isPlaybookView,
  selectedFoundationStageTitle,
  onBackToStrategyRoom,
  onSelectFoundationStage,
  isCampaignsActive,
  selectedCampaignRoomId,
  selectedCampaignRoomName,
  onSelectCampaign,
}: {
  sectionMode: GrowthSectionMode;
  activeTab: GrowthTab;
  getSalesOpsLabel: (tab: SalesOpsTabKey) => string;
  onTabChange: (tab: string) => void;
  isFoundationsActive: boolean;
  isPlaybookView: boolean;
  selectedFoundationStageTitle: string | null;
  onBackToStrategyRoom: () => void;
  onSelectFoundationStage: (stageId: string | null) => void;
  isCampaignsActive: boolean;
  selectedCampaignRoomId: Id<"rooms"> | null;
  selectedCampaignRoomName?: string;
  onSelectCampaign: (nextRoomId: Id<"rooms"> | null) => void;
}): GrowthBreadcrumbItem[] {
  const hubItem: GrowthBreadcrumbItem = {
    label:
      sectionMode === "creative_social"
        ? "Creative & Social Media"
        : sectionMode === "marketing"
          ? "Marketing"
          : "Sales & Operations",
    onClick: () =>
      onTabChange(sectionMode === "creative_social" ? "landing" : "overview"),
  };

  if (isFoundationsActive && isPlaybookView) {
    if (selectedFoundationStageTitle) {
      return [
        hubItem,
        { label: "Strategy Room", onClick: onBackToStrategyRoom },
        { label: "Brand Memory", onClick: () => onSelectFoundationStage(null) },
        { label: selectedFoundationStageTitle },
      ];
    }
    return [
      hubItem,
      { label: "Strategy Room", onClick: onBackToStrategyRoom },
      { label: "Brand Memory" },
    ];
  }

  if (isCampaignsActive && selectedCampaignRoomId) {
    return [
      hubItem,
      { label: "Campaigns", onClick: () => onSelectCampaign(null) },
      { label: selectedCampaignRoomName ?? "Campaign" },
    ];
  }

  return [
    hubItem,
    {
      label: getGrowthTabDisplayLabel(sectionMode, activeTab, getSalesOpsLabel),
    },
  ];
}
