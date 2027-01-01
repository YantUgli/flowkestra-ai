import type { QueryCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { DEFAULT_CONFIG } from "./agent_config";

/** Temporarily hide The Lounge across navigation, Command Bar, Settings, and routes. Flip to true to restore. */
export const SHOW_LOUNGE_MODULE = false;

export const DEFAULT_ENABLED_MODULES = {
  marketing: true,
  creativeSocial: true,
  salesOps: true,
  backOffice: true,
  lounge: SHOW_LOUNGE_MODULE,
} as const;

export type WorkspaceEnabledModules = {
  marketing: boolean;
  creativeSocial: boolean;
  salesOps: boolean;
  backOffice: boolean;
  lounge: boolean;
};

export type ConfigurableModuleKey = "marketing" | "creativeSocial" | "salesOps";

export type MarketingSubTabKey =
  | "overview"
  | "foundations"
  | "briefs"
  | "campaigns"
  | "links"
  | "forms"
  | "chatbots"
  | "broadcasts";

export type CreativeSocialSubTabKey = "landing" | "social" | "calendar" | "documents";

export type SalesOpsSubTabKey =
  | "overview"
  | "inbox"
  | "pipeline"
  | "contacts"
  | "bookings"
  | "automations"
  | "approvals"
  | "catalog"
  | "settings";

export type WorkspaceEnabledTabs = {
  marketing: Record<MarketingSubTabKey, boolean>;
  creativeSocial: Record<CreativeSocialSubTabKey, boolean>;
  salesOps: Record<SalesOpsSubTabKey, boolean>;
};

export type PartialWorkspaceEnabledTabs = {
  marketing?: Partial<Record<MarketingSubTabKey, boolean>>;
  creativeSocial?: Partial<Record<CreativeSocialSubTabKey, boolean>>;
  salesOps?: Partial<Record<SalesOpsSubTabKey, boolean>>;
};

export type ModuleCatalogTab = {
  key: string;
  label: string;
  hint: string;
};

/**
 * Single source of truth for module sub-tabs. Reused by Workspace Modules toggles
 * (Step 1) and future per-member Agency access controls (Step 2).
 */
export const WORKSPACE_MODULE_CATALOG: Record<ConfigurableModuleKey, readonly ModuleCatalogTab[]> = {
  marketing: [
    { key: "overview", label: "Overview", hint: "Marketing summary & quick actions" },
    { key: "foundations", label: "Strategy Room", hint: "Positioning & Marketing Playbook" },
    { key: "campaigns", label: "Campaigns", hint: "Funnel plans, briefs & live results" },
    { key: "links", label: "Links", hint: "WhatsApp rotator & tracking links" },
    { key: "forms", label: "Forms", hint: "Lead capture forms" },
    { key: "chatbots", label: "AI Chatbot", hint: "Website chat assistant" },
    { key: "broadcasts", label: "Broadcasts", hint: "WhatsApp & campaign announcements" },
  ],
  creativeSocial: [
    { key: "landing", label: "Landing Pages", hint: "Landing page draft studio" },
    { key: "social", label: "Media Studio", hint: "Social post & visual drafts" },
    { key: "calendar", label: "Posting Calendar", hint: "Content schedule & queue" },
    { key: "documents", label: "Documents", hint: "Visual A4 quotes, invoices & letters" },
  ],
  salesOps: [
    { key: "overview", label: "Overview", hint: "Daily sales & ops snapshot" },
    { key: "inbox", label: "Inbox", hint: "WhatsApp & customer conversations" },
    { key: "pipeline", label: "Pipeline", hint: "Sales deals & support tickets" },
    { key: "contacts", label: "Contacts", hint: "Customers, leads & tags" },
    { key: "bookings", label: "Booking Calendar", hint: "Appointments, slots & classes" },
    { key: "automations", label: "Automations", hint: "Follow-ups & triggers" },
    { key: "approvals", label: "Approvals", hint: "Human review queue" },
    { key: "catalog", label: "Catalog", hint: "Offers, services & pricing" },
    { key: "settings", label: "Settings", hint: "Routing, pixels & CRM setup" },
  ],
} as const;

export const DEFAULT_ENABLED_TABS: WorkspaceEnabledTabs = {
  marketing: {
    overview: true,
    foundations: true,
    briefs: true,
    campaigns: true,
    links: true,
    forms: true,
    chatbots: true,
    broadcasts: true,
  },
  creativeSocial: {
    landing: true,
    social: true,
    calendar: true,
    documents: true,
  },
  salesOps: {
    overview: true,
    inbox: true,
    pipeline: true,
    contacts: true,
    bookings: true,
    automations: true,
    approvals: true,
    catalog: true,
    settings: true,
  },
};

export const WORKSPACE_MODULE_PRESET_KEYS = ["strategy_content", "all"] as const;
export type WorkspaceModulePresetKey = (typeof WORKSPACE_MODULE_PRESET_KEYS)[number];

export const WORKSPACE_MODULE_PRESETS: Record<
  WorkspaceModulePresetKey,
  {
    label: string;
    description: string;
    enabledModules: WorkspaceEnabledModules;
    enabledTabs: WorkspaceEnabledTabs;
  }
> = {
  strategy_content: {
    label: "Strategy & Content",
    description: "Focus on Strategy, Campaigns, Landing Pages & Social",
    enabledModules: {
      marketing: true,
      creativeSocial: true,
      salesOps: false,
      backOffice: false,
      lounge: false,
    },
    enabledTabs: {
      marketing: {
        overview: true,
        foundations: true,
        briefs: false,
        campaigns: true,
        links: false,
        forms: false,
        chatbots: false,
        broadcasts: false,
      },
      creativeSocial: {
        landing: true,
        social: true,
        calendar: true,
        documents: true,
      },
      // Keep Sales & Ops sub-tabs enabled internally so toggling Sales & Ops ON restores everything cleanly.
      salesOps: { ...DEFAULT_ENABLED_TABS.salesOps },
    },
  },
  all: {
    label: "Show All",
    description: "Show every live module and tab",
    enabledModules: { ...DEFAULT_ENABLED_MODULES },
    enabledTabs: {
      marketing: { ...DEFAULT_ENABLED_TABS.marketing },
      creativeSocial: { ...DEFAULT_ENABLED_TABS.creativeSocial },
      salesOps: { ...DEFAULT_ENABLED_TABS.salesOps },
    },
  },
};

export function normalizeEnabledTabs(
  raw?: PartialWorkspaceEnabledTabs | null,
): WorkspaceEnabledTabs {
  return {
    marketing: {
      overview: raw?.marketing?.overview ?? DEFAULT_ENABLED_TABS.marketing.overview,
      foundations: raw?.marketing?.foundations ?? DEFAULT_ENABLED_TABS.marketing.foundations,
      briefs: raw?.marketing?.briefs ?? DEFAULT_ENABLED_TABS.marketing.briefs,
      campaigns: raw?.marketing?.campaigns ?? DEFAULT_ENABLED_TABS.marketing.campaigns,
      links: raw?.marketing?.links ?? DEFAULT_ENABLED_TABS.marketing.links,
      forms: raw?.marketing?.forms ?? DEFAULT_ENABLED_TABS.marketing.forms,
      chatbots: raw?.marketing?.chatbots ?? DEFAULT_ENABLED_TABS.marketing.chatbots,
      broadcasts: raw?.marketing?.broadcasts ?? DEFAULT_ENABLED_TABS.marketing.broadcasts,
    },
    creativeSocial: {
      landing: raw?.creativeSocial?.landing ?? DEFAULT_ENABLED_TABS.creativeSocial.landing,
      social: raw?.creativeSocial?.social ?? DEFAULT_ENABLED_TABS.creativeSocial.social,
      calendar: raw?.creativeSocial?.calendar ?? DEFAULT_ENABLED_TABS.creativeSocial.calendar,
      documents: raw?.creativeSocial?.documents ?? DEFAULT_ENABLED_TABS.creativeSocial.documents,
    },
    salesOps: {
      overview: raw?.salesOps?.overview ?? DEFAULT_ENABLED_TABS.salesOps.overview,
      inbox: raw?.salesOps?.inbox ?? DEFAULT_ENABLED_TABS.salesOps.inbox,
      pipeline: raw?.salesOps?.pipeline ?? DEFAULT_ENABLED_TABS.salesOps.pipeline,
      contacts: raw?.salesOps?.contacts ?? DEFAULT_ENABLED_TABS.salesOps.contacts,
      bookings: raw?.salesOps?.bookings ?? DEFAULT_ENABLED_TABS.salesOps.bookings,
      automations: raw?.salesOps?.automations ?? DEFAULT_ENABLED_TABS.salesOps.automations,
      approvals: raw?.salesOps?.approvals ?? DEFAULT_ENABLED_TABS.salesOps.approvals,
      catalog: raw?.salesOps?.catalog ?? DEFAULT_ENABLED_TABS.salesOps.catalog,
      settings: raw?.salesOps?.settings ?? DEFAULT_ENABLED_TABS.salesOps.settings,
    },
  };
}

export function isValidModuleTabKey(
  moduleKey: ConfigurableModuleKey,
  tabKey: string,
): boolean {
  return WORKSPACE_MODULE_CATALOG[moduleKey].some((t) => t.key === tabKey);
}

export function isTabEnabled(
  enabledTabs: PartialWorkspaceEnabledTabs | null | undefined,
  moduleKey: ConfigurableModuleKey,
  tabKey: string,
): boolean {
  const section = enabledTabs?.[moduleKey] as Record<string, boolean | undefined> | undefined;
  return section?.[tabKey] !== false;
}

export function countEnabledTabs(
  enabledTabs: PartialWorkspaceEnabledTabs | null | undefined,
  moduleKey: ConfigurableModuleKey,
): { enabled: number; total: number } {
  const catalog = WORKSPACE_MODULE_CATALOG[moduleKey];
  const enabled = catalog.filter((t) => isTabEnabled(enabledTabs, moduleKey, t.key)).length;
  return { enabled, total: catalog.length };
}

export function isConfigurableModuleKey(
  key: keyof WorkspaceEnabledModules,
): key is ConfigurableModuleKey {
  return key === "marketing" || key === "creativeSocial" || key === "salesOps";
}

export function isModuleEffectivelyVisible(
  enabledModules: Partial<WorkspaceEnabledModules> | null | undefined,
  enabledTabs: PartialWorkspaceEnabledTabs | null | undefined,
  moduleKey: keyof WorkspaceEnabledModules,
): boolean {
  if (moduleKey === "lounge" && !SHOW_LOUNGE_MODULE) return false;
  if (enabledModules?.[moduleKey] === false) return false;
  if (isConfigurableModuleKey(moduleKey)) {
    return countEnabledTabs(enabledTabs, moduleKey).enabled > 0;
  }
  return true;
}

export function applyTabToggle(
  currentModules: WorkspaceEnabledModules,
  currentTabs: WorkspaceEnabledTabs,
  moduleKey: ConfigurableModuleKey,
  tabKey: string,
  enabled: boolean,
): {
  enabledModules: WorkspaceEnabledModules;
  enabledTabs: WorkspaceEnabledTabs;
} {
  const nextTabs: WorkspaceEnabledTabs = {
    marketing: { ...currentTabs.marketing },
    creativeSocial: { ...currentTabs.creativeSocial },
    salesOps: { ...currentTabs.salesOps },
  };
  (nextTabs[moduleKey] as Record<string, boolean>)[tabKey] = enabled;

  const { enabled: remainingOn } = countEnabledTabs(nextTabs, moduleKey);
  const nextModules: WorkspaceEnabledModules = { ...currentModules };
  if (remainingOn === 0) {
    nextModules[moduleKey] = false;
  } else if (enabled && !nextModules[moduleKey]) {
    nextModules[moduleKey] = true;
  }

  return { enabledModules: nextModules, enabledTabs: nextTabs };
}

export function getFirstVisibleTab(
  moduleKey: ConfigurableModuleKey,
  enabledTabs: PartialWorkspaceEnabledTabs | null | undefined,
  allowedPool?: ReadonlySet<string>,
): string | null {
  for (const t of WORKSPACE_MODULE_CATALOG[moduleKey]) {
    if (allowedPool && !allowedPool.has(t.key)) continue;
    if (isTabEnabled(enabledTabs, moduleKey, t.key)) return t.key;
  }
  return null;
}

export function isPresetActive(
  enabledModules: Partial<WorkspaceEnabledModules> | null | undefined,
  enabledTabs: PartialWorkspaceEnabledTabs | null | undefined,
  presetKey: WorkspaceModulePresetKey,
): boolean {
  const preset = WORKSPACE_MODULE_PRESETS[presetKey];
  const normMod: WorkspaceEnabledModules = {
    marketing: enabledModules?.marketing ?? DEFAULT_ENABLED_MODULES.marketing,
    creativeSocial: enabledModules?.creativeSocial ?? DEFAULT_ENABLED_MODULES.creativeSocial,
    salesOps: enabledModules?.salesOps ?? DEFAULT_ENABLED_MODULES.salesOps,
    backOffice: enabledModules?.backOffice ?? DEFAULT_ENABLED_MODULES.backOffice,
    lounge: enabledModules?.lounge ?? DEFAULT_ENABLED_MODULES.lounge,
  };
  const normTabs = normalizeEnabledTabs(enabledTabs);
  const modsMatch = (Object.keys(preset.enabledModules) as Array<keyof WorkspaceEnabledModules>).every(
    (k) => (k === "lounge" && !SHOW_LOUNGE_MODULE ? true : normMod[k] === preset.enabledModules[k]),
  );
  if (!modsMatch) return false;
  if (presetKey === "strategy_content") {
    const mMatch = WORKSPACE_MODULE_CATALOG.marketing.every(
      (t) =>
        normTabs.marketing[t.key as MarketingSubTabKey] ===
        preset.enabledTabs.marketing[t.key as MarketingSubTabKey],
    );
    const cMatch = WORKSPACE_MODULE_CATALOG.creativeSocial.every(
      (t) =>
        normTabs.creativeSocial[t.key as CreativeSocialSubTabKey] ===
        preset.enabledTabs.creativeSocial[t.key as CreativeSocialSubTabKey],
    );
    return mMatch && cMatch;
  }
  return (["marketing", "creativeSocial", "salesOps"] as const).every((m) =>
    WORKSPACE_MODULE_CATALOG[m].every((t) => isTabEnabled(normTabs, m, t.key)),
  );
}

export const WORKSPACE_DEFAULTS = {
  defaultModel: DEFAULT_CONFIG.model,
  defaultMaxRunsPerDay: DEFAULT_CONFIG.maxRunsPerDay,
  defaultMaxStepsPerRun: DEFAULT_CONFIG.maxStepsPerRun,
} as const;

export type WorkspaceDefaults = {
  defaultModel: "lite" | "pro";
  defaultMaxRunsPerDay: number;
  defaultMaxStepsPerRun: number;
  enabledModules: WorkspaceEnabledModules;
  enabledTabs: WorkspaceEnabledTabs;
  dismissedAreaGuides: string[];
};

/** Defaults applied to new agents. Falls back to the built-in values when nothing was saved. */
export async function loadWorkspaceSettings(
  ctx: QueryCtx,
  workspaceId: Id<"workspaces">,
): Promise<WorkspaceDefaults> {
  const row = await ctx.db
    .query("workspaceSettings")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .unique();
  if (!row) {
    return {
      ...WORKSPACE_DEFAULTS,
      enabledModules: { ...DEFAULT_ENABLED_MODULES },
      enabledTabs: normalizeEnabledTabs(),
      dismissedAreaGuides: [],
    };
  }
  return {
    defaultModel: row.defaultModel,
    defaultMaxRunsPerDay: row.defaultMaxRunsPerDay,
    defaultMaxStepsPerRun: row.defaultMaxStepsPerRun,
    enabledModules: {
      marketing: row.enabledModules?.marketing ?? DEFAULT_ENABLED_MODULES.marketing,
      creativeSocial:
        row.enabledModules?.creativeSocial ?? DEFAULT_ENABLED_MODULES.creativeSocial,
      salesOps: row.enabledModules?.salesOps ?? DEFAULT_ENABLED_MODULES.salesOps,
      backOffice: row.enabledModules?.backOffice ?? DEFAULT_ENABLED_MODULES.backOffice,
      lounge: row.enabledModules?.lounge ?? DEFAULT_ENABLED_MODULES.lounge,
    },
    enabledTabs: normalizeEnabledTabs(row.enabledTabs),
    dismissedAreaGuides: Array.isArray(row.dismissedAreaGuides)
      ? row.dismissedAreaGuides
      : [],
  };
}
