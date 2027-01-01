/**
 * Shared workspace tab naming, module visibility, and CRM pipeline presets.
 * Pure TypeScript with zero DOM/React/Convex server dependencies so both Convex
 * functions and the Vite frontend (`@/convex/lib/workspace_customization_presets.ts`)
 * can import a single source of truth.
 */

export const SALES_OPS_TAB_KEYS = [
  "inbox",
  "pipeline",
  "contacts",
  "bookings",
  "catalog",
  "automations",
  "settings",
] as const;

export type SalesOpsTabKey = (typeof SALES_OPS_TAB_KEYS)[number];

export const MAX_TAB_LABEL_LENGTH = 32;

const SALES_OPS_TAB_KEY_SET = new Set<string>(SALES_OPS_TAB_KEYS);

export type TabNamingPreset = {
  id: string;
  label: string;
  defaultModules: SalesOpsTabKey[];
  tabLabels: Partial<Record<SalesOpsTabKey, string>>;
};

export const ALL_SALES_OPS_MODULES: Array<{
  key: SalesOpsTabKey;
  defaultLabel: string;
  description: string;
}> = [
  {
    key: "inbox",
    defaultLabel: "Inbox",
    description: "WhatsApp & customer care conversations",
  },
  {
    key: "pipeline",
    defaultLabel: "Pipeline",
    description: "Track deals, jobs, or support cases by stage",
  },
  {
    key: "contacts",
    defaultLabel: "Contacts",
    description: "Customer directory, tags, and CSV import/export",
  },
  {
    key: "bookings",
    defaultLabel: "Booking Calendar",
    description: "Calendar-first appointments, open slots, classes & Google sync",
  },
  {
    key: "catalog",
    defaultLabel: "Catalog",
    description: "Products, treatments, units, prices & deposit terms",
  },
  {
    key: "automations",
    defaultLabel: "Automations",
    description: "AI follow-ups, SLA alerts & approvals",
  },
  {
    key: "settings",
    defaultLabel: "Settings",
    description: "Protection, pixels, WhatsApp routing & modules",
  },
];

const DEFAULT_TAB_LABEL_BY_KEY = new Map<SalesOpsTabKey, string>(
  ALL_SALES_OPS_MODULES.map((m) => [m.key, m.defaultLabel]),
);

export const TAB_NAMING_PRESETS: Record<string, TabNamingPreset> = {
  clinic: {
    id: "clinic",
    label: "Clinic & Healthcare",
    defaultModules: [
      "inbox",
      "bookings",
      "contacts",
      "catalog",
      "pipeline",
      "automations",
      "settings",
    ],
    tabLabels: {
      inbox: "Patient Inbox",
      contacts: "Patients",
      catalog: "Treatments",
      pipeline: "Follow-Ups",
      automations: "Reminders",
    },
  },
  academy: {
    id: "academy",
    label: "Education & Coaching",
    defaultModules: [
      "inbox",
      "bookings",
      "contacts",
      "catalog",
      "pipeline",
      "automations",
      "settings",
    ],
    tabLabels: {
      inbox: "Admissions Inbox",
      contacts: "Students",
      catalog: "Programs",
      pipeline: "Enrollments",
      bookings: "Trial Calendar",
    },
  },
  workshop: {
    id: "workshop",
    label: "Workshop & Custom Maker",
    defaultModules: [
      "inbox",
      "pipeline",
      "bookings",
      "catalog",
      "contacts",
      "automations",
      "settings",
    ],
    tabLabels: {
      inbox: "Client Inbox",
      pipeline: "Active Jobs",
      catalog: "Parts & Quotes",
      contacts: "Customers",
    },
  },
  realestate: {
    id: "realestate",
    label: "Real Estate & Property",
    defaultModules: [
      "inbox",
      "pipeline",
      "bookings",
      "catalog",
      "contacts",
      "automations",
      "settings",
    ],
    tabLabels: {
      catalog: "Units & Clusters",
      contacts: "Buyers",
    },
  },
  care: {
    id: "care",
    label: "Customer Care & Financial",
    defaultModules: [
      "inbox",
      "pipeline",
      "contacts",
      "catalog",
      "automations",
      "settings",
    ],
    tabLabels: {
      inbox: "Care Inbox",
      pipeline: "Cases & Escalations",
      contacts: "Customers",
      catalog: "Products & FAQs",
      automations: "SLA & Rules",
    },
  },
  ecommerce: {
    id: "ecommerce",
    label: "Retail & E-Commerce",
    defaultModules: [
      "inbox",
      "catalog",
      "contacts",
      "pipeline",
      "automations",
      "settings",
    ],
    tabLabels: {
      inbox: "Care Inbox",
      pipeline: "Orders & Follow-Ups",
      contacts: "Customers",
      catalog: "Products",
    },
  },
  agency: {
    id: "agency",
    label: "Consulting & Agency",
    defaultModules: [
      "inbox",
      "pipeline",
      "bookings",
      "contacts",
      "catalog",
      "automations",
      "settings",
    ],
    tabLabels: {
      catalog: "Products & Catalogs",
    },
  },
  saas: {
    id: "saas",
    label: "Tech & SaaS Startup",
    defaultModules: [
      "inbox",
      "pipeline",
      "bookings",
      "contacts",
      "catalog",
      "automations",
      "settings",
    ],
    tabLabels: {
      catalog: "Plans & Add-ons",
    },
  },
  blank: {
    id: "blank",
    label: "General Business",
    defaultModules: [
      "inbox",
      "pipeline",
      "contacts",
      "bookings",
      "catalog",
      "automations",
      "settings",
    ],
    tabLabels: {},
  },
};

export type PipelineStagePreset = {
  id: string;
  name: string;
  color: string;
  order: number;
};

export type PipelineIndustryPreset = {
  id: string;
  label: string;
  stages: PipelineStagePreset[];
};

export const PIPELINE_INDUSTRY_PRESETS: PipelineIndustryPreset[] = [
  {
    id: "blank",
    label: "General Business",
    stages: [
      { id: "new_lead", name: "New Lead", color: "#6366f1", order: 0 },
      { id: "contacted", name: "Contacted", color: "#0ea5e9", order: 1 },
      { id: "qualified", name: "Qualified", color: "#f59e0b", order: 2 },
      { id: "proposal", name: "Proposal", color: "#8b5cf6", order: 3 },
      { id: "won", name: "Won", color: "#10b981", order: 4 },
      { id: "lost", name: "Lost", color: "#64748b", order: 5 },
    ],
  },
  {
    id: "clinic",
    label: "Clinic & Healthcare",
    stages: [
      { id: "new_inquiry", name: "New Inquiry", color: "#6366f1", order: 0 },
      { id: "consultation_booked", name: "Consultation Booked", color: "#0ea5e9", order: 1 },
      { id: "treatment_plan", name: "Treatment Plan Sent", color: "#f59e0b", order: 2 },
      { id: "post_visit", name: "Post-Visit Follow-Up", color: "#8b5cf6", order: 3 },
      { id: "won", name: "Treated / Paid", color: "#10b981", order: 4 },
      { id: "lost", name: "Cancelled / Lost", color: "#64748b", order: 5 },
    ],
  },
  {
    id: "academy",
    label: "Education & Coaching",
    stages: [
      { id: "new_inquiry", name: "New Inquiry", color: "#6366f1", order: 0 },
      { id: "placement", name: "Placement / Discovery", color: "#0ea5e9", order: 1 },
      { id: "trial_booked", name: "Trial Class Booked", color: "#f59e0b", order: 2 },
      { id: "tuition_sent", name: "Tuition Sent", color: "#8b5cf6", order: 3 },
      { id: "won", name: "Enrolled", color: "#10b981", order: 4 },
      { id: "lost", name: "Not Enrolled", color: "#64748b", order: 5 },
    ],
  },
  {
    id: "workshop",
    label: "Workshop & Custom Maker",
    stages: [
      { id: "new_request", name: "New Request", color: "#6366f1", order: 0 },
      { id: "scoping", name: "Specs & Measurement", color: "#0ea5e9", order: 1 },
      { id: "quoted", name: "Quote Sent", color: "#f59e0b", order: 2 },
      { id: "in_production", name: "In Production", color: "#8b5cf6", order: 3 },
      { id: "won", name: "Delivered & Paid", color: "#10b981", order: 4 },
      { id: "lost", name: "Cancelled", color: "#64748b", order: 5 },
    ],
  },
  {
    id: "realestate",
    label: "Real Estate & Property",
    stages: [
      { id: "new_buyer", name: "New Buyer", color: "#6366f1", order: 0 },
      { id: "qualified", name: "Budget Qualified", color: "#0ea5e9", order: 1 },
      { id: "viewing_booked", name: "Viewing Booked", color: "#f59e0b", order: 2 },
      { id: "offer_financing", name: "Offer / Financing", color: "#8b5cf6", order: 3 },
      { id: "won", name: "Closed / Sold", color: "#10b981", order: 4 },
      { id: "lost", name: "Lost", color: "#64748b", order: 5 },
    ],
  },
  {
    id: "care",
    label: "Customer Care & Financial",
    stages: [
      { id: "new_case", name: "New Case", color: "#6366f1", order: 0 },
      { id: "triaged", name: "Triaged", color: "#0ea5e9", order: 1 },
      { id: "in_review", name: "In Review", color: "#f59e0b", order: 2 },
      { id: "escalated", name: "Escalated", color: "#ef4444", order: 3 },
      { id: "won", name: "Resolved", color: "#10b981", order: 4 },
      { id: "lost", name: "Closed / Unresolved", color: "#64748b", order: 5 },
    ],
  },
  {
    id: "ecommerce",
    label: "Retail & E-Commerce",
    stages: [
      { id: "new_inquiry", name: "Product Inquiry", color: "#6366f1", order: 0 },
      { id: "quote_sent", name: "Quote / Cart Sent", color: "#0ea5e9", order: 1 },
      { id: "awaiting_payment", name: "Awaiting Payment", color: "#f59e0b", order: 2 },
      { id: "shipped", name: "Shipped / Follow-Up", color: "#8b5cf6", order: 3 },
      { id: "won", name: "Completed", color: "#10b981", order: 4 },
      { id: "lost", name: "Abandoned / Cancelled", color: "#64748b", order: 5 },
    ],
  },
  {
    id: "agency",
    label: "Consulting & Agency",
    stages: [
      { id: "new_lead", name: "New Lead", color: "#6366f1", order: 0 },
      { id: "discovery", name: "Discovery Call", color: "#0ea5e9", order: 1 },
      { id: "audit", name: "Scope & Audit", color: "#f59e0b", order: 2 },
      { id: "proposal", name: "Proposal Sent", color: "#8b5cf6", order: 3 },
      { id: "won", name: "Retainer Signed", color: "#10b981", order: 4 },
      { id: "lost", name: "Closed Lost", color: "#64748b", order: 5 },
    ],
  },
  {
    id: "saas",
    label: "Tech & SaaS Startup",
    stages: [
      { id: "new_signup", name: "New Lead / Signup", color: "#6366f1", order: 0 },
      { id: "qualified", name: "Qualified", color: "#0ea5e9", order: 1 },
      { id: "demo_booked", name: "Demo Booked", color: "#f59e0b", order: 2 },
      { id: "trial_proposal", name: "Pilot / Proposal", color: "#8b5cf6", order: 3 },
      { id: "won", name: "Converted Paid", color: "#10b981", order: 4 },
      { id: "lost", name: "Churned / Lost", color: "#64748b", order: 5 },
    ],
  },
];

export const PIPELINE_PRESET_BY_ID: Record<string, PipelineIndustryPreset> =
  Object.fromEntries(PIPELINE_INDUSTRY_PRESETS.map((preset) => [preset.id, preset]));

/** Validates and normalizes custom workspace tab label overrides. */
export function sanitizeTabLabelsInput(
  input: Record<string, string>,
): Partial<Record<SalesOpsTabKey, string>> {
  const entries = Object.entries(input);
  if (entries.length > SALES_OPS_TAB_KEYS.length) {
    throw new Error(
      `Too many tab labels provided (maximum ${SALES_OPS_TAB_KEYS.length})`,
    );
  }

  const cleaned: Partial<Record<SalesOpsTabKey, string>> = {};
  for (const [key, rawValue] of entries) {
    if (!SALES_OPS_TAB_KEY_SET.has(key)) {
      throw new Error(`Unknown tab key "${key}"`);
    }
    if (typeof rawValue !== "string") {
      throw new Error(`Tab label for "${key}" must be a string`);
    }
    const trimmed = rawValue.trim();
    if (trimmed.length === 0) {
      continue;
    }
    if (trimmed.length > MAX_TAB_LABEL_LENGTH) {
      throw new Error(
        `Tab label for "${key}" cannot exceed ${MAX_TAB_LABEL_LENGTH} characters`,
      );
    }
    cleaned[key as SalesOpsTabKey] = trimmed;
  }
  return cleaned;
}

/** Validates, deduplicates, and guarantees `"settings"` remains enabled. */
export function sanitizeEnabledModulesInput(input: string[]): SalesOpsTabKey[] {
  if (input.length > SALES_OPS_TAB_KEYS.length * 2) {
    throw new Error("Too many modules specified");
  }
  const unique: SalesOpsTabKey[] = [];
  const seen = new Set<SalesOpsTabKey>();
  for (const rawKey of input) {
    if (!SALES_OPS_TAB_KEY_SET.has(rawKey)) {
      throw new Error(`Unknown Sales Ops module "${rawKey}"`);
    }
    const key = rawKey as SalesOpsTabKey;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(key);
    }
  }
  if (!seen.has("settings")) {
    unique.push("settings");
  }
  return unique;
}

/**
 * Resolves visible Sales & Operations tabs and display labels.
 * Industry is kept purely as AI context and never overrides tab names:
 * priority is explicit customTabLabels -> neutral default module label.
 */
export function resolveEditionConfig(
  industry?: string,
  enabledModules?: string[],
  customTabLabels?: Record<string, string> | null,
): {
  edition: TabNamingPreset;
  visibleTabs: SalesOpsTabKey[];
  tabLabels: Record<SalesOpsTabKey, string>;
  getLabel: (key: SalesOpsTabKey) => string;
} {
  const preset = industry ? TAB_NAMING_PRESETS[industry] : undefined;
  const edition: TabNamingPreset = {
    ...TAB_NAMING_PRESETS.blank,
    id: industry?.trim() || "blank",
    label: preset?.label ?? (industry?.trim() || "General Business"),
    tabLabels: {},
  };

  const validRequestedModules = (enabledModules ?? []).filter((m): m is SalesOpsTabKey =>
    SALES_OPS_TAB_KEY_SET.has(m),
  );
  const baseList =
    validRequestedModules.length > 0
      ? validRequestedModules
      : TAB_NAMING_PRESETS.blank.defaultModules;

  // Always keep settings accessible so admins can re-enable modules
  const visibleTabs = Array.from(new Set<SalesOpsTabKey>([...baseList, "settings"]));

  const getLabel = (key: SalesOpsTabKey): string => {
    const custom = customTabLabels?.[key]?.trim();
    if (custom) return custom;
    return DEFAULT_TAB_LABEL_BY_KEY.get(key) ?? key;
  };

  const tabLabels = Object.fromEntries(
    SALES_OPS_TAB_KEYS.map((k) => [k, getLabel(k)]),
  ) as Record<SalesOpsTabKey, string>;

  return { edition, visibleTabs, tabLabels, getLabel };
}
