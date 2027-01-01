import { v } from "convex/values";
import { getCartridgeById } from "./cartridges";
import { getIndustryDemoProfile } from "./industry_demo_profiles";
import { VALID_AGENT_COLORS } from "./templates";
import {
  PIPELINE_PRESET_BY_ID,
  SALES_OPS_TAB_KEYS,
  TAB_NAMING_PRESETS,
  MAX_TAB_LABEL_LENGTH,
  sanitizeEnabledModulesInput,
  sanitizeTabLabelsInput,
} from "./workspace_customization_presets";

export const BLUEPRINT_INDUSTRIES = [
  "clinic",
  "academy",
  "agency",
  "realestate",
  "general",
] as const;
export type BlueprintIndustry = (typeof BLUEPRINT_INDUSTRIES)[number];

export const BLUEPRINT_CUSTOMER_TYPES = ["b2c", "b2b", "both"] as const;
export type BlueprintCustomerType = (typeof BLUEPRINT_CUSTOMER_TYPES)[number];

export const STARTER_AGENT_COLORS = VALID_AGENT_COLORS;

export interface WorkspaceBlueprint {
  version: 1;
  detectedIndustry: BlueprintIndustry;
  customerType: BlueprintCustomerType;
  summary: string;
  settings: {
    businessName: string;
    tagline: string;
    website?: string;
    businessEmail?: string;
    businessWhatsapp?: string;
    address?: string;
    defaultCurrency: string;
    accentColor: string;
    tabLabels: Record<string, string>;
    enabledModules: string[];
  };
  pipeline: {
    name: string;
    stages: Array<{ id: string; name: string; color: string; order: number }>;
  };
  catalogItems: Array<{
    name: string;
    category: string;
    price: number;
    currency: string;
    depositPercent?: number;
    description: string;
  }>;
  quoteWidget: {
    name: string;
    title: string;
    description: string;
    basePrice: number;
    currency: string;
    submitButtonText: string;
    whatsappMessageTemplate: string;
    fields: Array<{
      id: string;
      label: string;
      type: "text" | "phone" | "email" | "select" | "number" | "textarea";
      required: boolean;
      placeholder?: string;
      options?: string[];
      mapTo?: "name" | "phone" | "email" | "notes" | "none";
      pricingMode?: "none" | "fixed_option" | "per_unit";
      optionPrices?: Record<string, number>;
      unitPrice?: number;
    }>;
  };
  bookingPage: {
    name: string;
    title: string;
    description: string;
    durationMinutes: number;
    locationType: "in_person" | "google_meet" | "whatsapp_call";
    locationLabel?: string;
    workingDays: number[];
    startTime: string;
    endTime: string;
  };
  knowledgeAndRules: {
    companyOverviewTitle: string;
    companyOverviewMarkdown: string;
    sops: Array<{ title: string; department: string; body: string }>;
    rules: Array<{ title: string; text: string }>;
    memories: Array<{
      text: string;
      kind: "decision" | "client_fact" | "preference" | "constraint";
    }>;
  };
  starterAgent: {
    name: string;
    color: string;
    description: string;
    instructions: string;
    starterPrompts: string[];
    tags: string[];
    roleTitle?: string;
    outcome?: string;
    handoffOwner?: string;
    canDoAlone?: string[];
    escalateWhen?: string[];
    skills?: Array<{
      id: string;
      name: string;
      description: string;
      instructions: string;
      appUrl?: string;
      enabled: boolean;
    }>;
    guardrails?: Array<{
      id: string;
      name: string;
      rule: string;
      enabled: boolean;
    }>;
  };
  tailoredDemoData: {
    contacts: Array<{
      name: string;
      company?: string;
      stageId: string;
      dealValue: number;
      tags: string[];
      notes: string;
      sampleMessage: string;
      sampleAiReply: string;
    }>;
    campaign: {
      name: string;
      goal: string;
      offerSummary: string;
    };
    landingHeadline: string;
    landingSubheadline: string;
    socialCaption: string;
  };
  sourcesUsed: Array<{
    kind: "website" | "document" | "google_drive" | "prompt" | "cartridge";
    label: string;
  }>;
  warnings: string[];
}

export const workspaceBlueprintValidator = v.object({
  version: v.literal(1),
  detectedIndustry: v.union(
    v.literal("clinic"),
    v.literal("academy"),
    v.literal("agency"),
    v.literal("realestate"),
    v.literal("general"),
  ),
  customerType: v.union(v.literal("b2c"), v.literal("b2b"), v.literal("both")),
  summary: v.string(),
  settings: v.object({
    businessName: v.string(),
    tagline: v.string(),
    website: v.optional(v.string()),
    businessEmail: v.optional(v.string()),
    businessWhatsapp: v.optional(v.string()),
    address: v.optional(v.string()),
    defaultCurrency: v.string(),
    accentColor: v.string(),
    tabLabels: v.record(v.string(), v.string()),
    enabledModules: v.array(v.string()),
  }),
  pipeline: v.object({
    name: v.string(),
    stages: v.array(
      v.object({
        id: v.string(),
        name: v.string(),
        color: v.string(),
        order: v.number(),
      }),
    ),
  }),
  catalogItems: v.array(
    v.object({
      name: v.string(),
      category: v.string(),
      price: v.number(),
      currency: v.string(),
      depositPercent: v.optional(v.number()),
      description: v.string(),
    }),
  ),
  quoteWidget: v.object({
    name: v.string(),
    title: v.string(),
    description: v.string(),
    basePrice: v.number(),
    currency: v.string(),
    submitButtonText: v.string(),
    whatsappMessageTemplate: v.string(),
    fields: v.array(
      v.object({
        id: v.string(),
        label: v.string(),
        type: v.union(
          v.literal("text"),
          v.literal("phone"),
          v.literal("email"),
          v.literal("select"),
          v.literal("number"),
          v.literal("textarea"),
        ),
        required: v.boolean(),
        placeholder: v.optional(v.string()),
        options: v.optional(v.array(v.string())),
        mapTo: v.optional(
          v.union(
            v.literal("name"),
            v.literal("phone"),
            v.literal("email"),
            v.literal("notes"),
            v.literal("none"),
          ),
        ),
        pricingMode: v.optional(
          v.union(v.literal("none"), v.literal("fixed_option"), v.literal("per_unit")),
        ),
        optionPrices: v.optional(v.record(v.string(), v.number())),
        unitPrice: v.optional(v.number()),
      }),
    ),
  }),
  bookingPage: v.object({
    name: v.string(),
    title: v.string(),
    description: v.string(),
    durationMinutes: v.number(),
    locationType: v.union(
      v.literal("in_person"),
      v.literal("google_meet"),
      v.literal("whatsapp_call"),
    ),
    locationLabel: v.optional(v.string()),
    workingDays: v.array(v.number()),
    startTime: v.string(),
    endTime: v.string(),
  }),
  knowledgeAndRules: v.object({
    companyOverviewTitle: v.string(),
    companyOverviewMarkdown: v.string(),
    sops: v.array(
      v.object({
        title: v.string(),
        department: v.string(),
        body: v.string(),
      }),
    ),
    rules: v.array(
      v.object({
        title: v.string(),
        text: v.string(),
      }),
    ),
    memories: v.array(
      v.object({
        text: v.string(),
        kind: v.union(
          v.literal("decision"),
          v.literal("client_fact"),
          v.literal("preference"),
          v.literal("constraint"),
        ),
      }),
    ),
  }),
  starterAgent: v.object({
    name: v.string(),
    color: v.string(),
    description: v.string(),
    instructions: v.string(),
    starterPrompts: v.array(v.string()),
    tags: v.array(v.string()),
    roleTitle: v.optional(v.string()),
    outcome: v.optional(v.string()),
    handoffOwner: v.optional(v.string()),
    canDoAlone: v.optional(v.array(v.string())),
    escalateWhen: v.optional(v.array(v.string())),
    skills: v.optional(
      v.array(
        v.object({
          id: v.string(),
          name: v.string(),
          description: v.string(),
          instructions: v.string(),
          appUrl: v.optional(v.string()),
          enabled: v.boolean(),
        }),
      ),
    ),
    guardrails: v.optional(
      v.array(
        v.object({
          id: v.string(),
          name: v.string(),
          rule: v.string(),
          enabled: v.boolean(),
        }),
      ),
    ),
  }),
  tailoredDemoData: v.object({
    contacts: v.array(
      v.object({
        name: v.string(),
        company: v.optional(v.string()),
        stageId: v.string(),
        dealValue: v.number(),
        tags: v.array(v.string()),
        notes: v.string(),
        sampleMessage: v.string(),
        sampleAiReply: v.string(),
      }),
    ),
    campaign: v.object({
      name: v.string(),
      goal: v.string(),
      offerSummary: v.string(),
    }),
    landingHeadline: v.string(),
    landingSubheadline: v.string(),
    socialCaption: v.string(),
  }),
  sourcesUsed: v.array(
    v.object({
      kind: v.union(
        v.literal("website"),
        v.literal("document"),
        v.literal("google_drive"),
        v.literal("prompt"),
        v.literal("cartridge"),
      ),
      label: v.string(),
    }),
  ),
  warnings: v.array(v.string()),
});

const SALES_OPS_KEY_SET = new Set<string>(SALES_OPS_TAB_KEYS);
const FIELD_TYPES = new Set(["text", "phone", "email", "select", "number", "textarea"]);
const MAP_TO_VALUES = new Set(["name", "phone", "email", "notes", "none"]);
const PRICING_MODE_VALUES = new Set(["none", "fixed_option", "per_unit"]);
const LOCATION_TYPES = new Set(["in_person", "google_meet", "whatsapp_call"]);
const MEMORY_KINDS = new Set(["decision", "client_fact", "preference", "constraint"]);
const AGENT_COLOR_SET = new Set<string>(STARTER_AGENT_COLORS);
const SOURCE_KINDS = new Set(["website", "document", "google_drive", "prompt", "cartridge"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stripControlChars(raw: string, replacement: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    const isDisallowed =
      code <= 0x08 ||
      code === 0x0b ||
      code === 0x0c ||
      (code >= 0x0e && code <= 0x1f) ||
      code === 0x7f;
    out += isDisallowed ? replacement : raw[i]!;
  }
  return out;
}

function stripControlAndAngles(raw: string): string {
  // Remove control chars and strip HTML/script tags to neutralize untrusted markup.
  return stripControlChars(raw, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanPlainString(raw: unknown, fallback: string, maxLen: number): string {
  if (typeof raw !== "string") return fallback;
  const cleaned = stripControlAndAngles(raw);
  return cleaned ? cleaned.slice(0, maxLen) : fallback;
}

function cleanOptionalString(raw: unknown, maxLen: number): string | undefined {
  if (typeof raw !== "string") return undefined;
  const cleaned = stripControlAndAngles(raw);
  return cleaned ? cleaned.slice(0, maxLen) : undefined;
}

function cleanMarkdownString(raw: unknown, fallback: string, maxLen: number): string {
  if (typeof raw !== "string") return fallback;
  const cleaned = stripControlChars(raw, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<\/?untrusted_[^>]*>/gi, "")
    .trim();
  return cleaned ? cleaned.slice(0, maxLen) : fallback;
}

function cleanHexColor(raw: unknown, fallback: string): string {
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
      return trimmed.toLowerCase();
    }
  }
  return fallback;
}

function cleanCurrency(raw: unknown, fallback: string): string {
  if (typeof raw === "string") {
    const cleaned = raw.trim().toUpperCase().replace(/[^A-Z]/g, "");
    if (cleaned.length >= 3 && cleaned.length <= 10) return cleaned;
  }
  return fallback;
}

function cleanFiniteNumber(raw: unknown, fallback: number, min = 0, max = 1_000_000_000): number {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return Math.min(max, Math.max(min, raw));
  }
  return fallback;
}

function cleanStageId(raw: unknown, idx: number): string {
  if (typeof raw === "string") {
    const slug = raw
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 32);
    if (slug) return slug;
  }
  return `stage_${idx + 1}`;
}

function cleanTimeHm(raw: unknown, fallback: string): string {
  if (typeof raw === "string") {
    const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(raw.trim());
    if (match) {
      return `${match[1]!.padStart(2, "0")}:${match[2]!}`;
    }
  }
  return fallback;
}

export function normalizeBlueprintIndustry(raw?: string): BlueprintIndustry {
  const val = (raw ?? "").trim().toLowerCase();
  if (val === "clinic" || val === "academy" || val === "agency" || val === "realestate") {
    return val;
  }
  return "general";
}

export function buildCartridgeBlueprintFallback(opts: {
  businessName: string;
  industry?: string;
  customerType?: BlueprintCustomerType;
  ownerPrompt?: string;
  sourcesUsed?: WorkspaceBlueprint["sourcesUsed"];
  warnings?: string[];
}): WorkspaceBlueprint {
  const detectedIndustry = normalizeBlueprintIndustry(opts.industry);
  const customerType: BlueprintCustomerType = opts.customerType ?? "both";
  const businessName = cleanPlainString(opts.businessName, "My Business", 60);
  const cartridgeId = detectedIndustry === "general" ? "agency" : detectedIndustry;
  const cartridge = getCartridgeById(cartridgeId) ?? getCartridgeById("agency")!;
  const tabPreset =
    TAB_NAMING_PRESETS[detectedIndustry === "general" ? "blank" : detectedIndustry] ??
    TAB_NAMING_PRESETS.blank!;
  const pipelinePreset =
    PIPELINE_PRESET_BY_ID[detectedIndustry === "general" ? "blank" : detectedIndustry] ??
    PIPELINE_PRESET_BY_ID.blank!;
  const demoProfile = getIndustryDemoProfile(
    detectedIndustry === "general" ? "agency" : detectedIndustry,
  );

  const stages = pipelinePreset.stages.slice(0, 7).map((s, idx) => ({
    id: s.id,
    name: s.name,
    color: s.color,
    order: idx,
  }));
  const validStageIds = new Set(stages.map((s) => s.id));
  const fallbackStageId = stages[0]?.id ?? "new_lead";

  const starterSpec = cartridge.agents[0] ?? {
    name: "Growth Concierge",
    color: "indigo" as const,
    roleTitle: "Inbound Growth & Follow-Up Concierge",
    description: `Handles inbound inquiries and customer follow-ups for ${businessName}.`,
    outcome: `Respond to 95% of inbound inquiries for ${businessName} within 5 minutes.`,
    handoffOwner: "Operations Manager",
    canDoAlone: [
      `Answer common questions using ${businessName}'s Company Brain.`,
      "Collect lead goals and contact details to prepare quick quotes.",
    ],
    escalateWhen: [
      "A customer asks for custom discounts, refunds, or contract exceptions.",
      "An urgent complaint or missing policy question requires human judgment.",
    ],
    skills: [
      {
        id: "starter-inquiry-reply",
        name: "Lead Inquiry Reply",
        description: "Drafts warm first replies grounded in Company Brain.",
        instructions:
          "1. Acknowledge the customer's question.\n2. Pull verified details from Company Brain.\n3. Close with one clear next step.",
        enabled: true as const,
      },
      {
        id: "starter-follow-up",
        name: "Polite Follow-Up",
        description: "Prepares concise follow-up messages for unanswered inquiries.",
        instructions:
          "1. Reference the earlier inquiry briefly.\n2. Offer a quick option to reply or book time.",
        enabled: true as const,
      },
    ],
    guardrails: [
      {
        id: "starter-verified-facts",
        name: "Verified Facts Only",
        rule: "Never invent pricing, availability, or policy terms missing from Company Brain.",
        enabled: true as const,
      },
      {
        id: "starter-escalate-exceptions",
        name: "Escalate Exceptions",
        rule: "Hand off complaints, refund requests, and custom pricing asks to the Operations Manager.",
        enabled: true as const,
      },
    ],
    instructions: `## Voice & Format\nWrite warmly and concisely for ${businessName}.\n\n## Workflow\n1. Check Company Brain before replying.\n2. Answer clearly and propose one next step.`,
    starterPrompts: ["Summarize our core offerings for a new lead."],
    tags: ["concierge"],
  };

  const agentColor = AGENT_COLOR_SET.has(starterSpec.color) ? starterSpec.color : "indigo";
  const ownerSummaryNote = opts.ownerPrompt?.trim()
    ? `\n\n### Owner Notes\n${cleanMarkdownString(opts.ownerPrompt, "", 2000)}`
    : "";

  const tabLabels: Record<string, string> = {};
  for (const [k, label] of Object.entries(tabPreset.tabLabels)) {
    if (typeof label === "string" && label.trim()) {
      tabLabels[k] = label.trim().slice(0, MAX_TAB_LABEL_LENGTH);
    }
  }

  return {
    version: 1,
    detectedIndustry,
    customerType,
    summary: `${businessName} workspace configured for ${tabPreset.label}.`,
    settings: {
      businessName,
      tagline: cartridge.tagline.slice(0, 140),
      defaultCurrency: cartridge.quoteForm.currency,
      accentColor: "#2563eb",
      tabLabels,
      enabledModules: [...tabPreset.defaultModules],
    },
    pipeline: {
      name: `${businessName} Pipeline`.slice(0, 80),
      stages,
    },
    catalogItems: demoProfile.catalogItems.slice(0, 6).map((item) => ({
      name: item.name.replace(/^\[Demo\]\s*/i, ""),
      category: item.category,
      price: item.price,
      currency: item.currency || cartridge.quoteForm.currency,
      depositPercent: item.depositPercent,
      description: item.description,
    })),
    quoteWidget: {
      name: cartridge.quoteForm.name,
      title: cartridge.quoteForm.title,
      description: cartridge.quoteForm.description,
      basePrice: cartridge.quoteForm.basePrice,
      currency: cartridge.quoteForm.currency,
      submitButtonText: cartridge.quoteForm.submitButtonText,
      whatsappMessageTemplate: cartridge.quoteForm.whatsappMessageTemplate,
      fields: cartridge.quoteForm.fields.map((f) => ({
        id: f.id,
        label: f.label,
        type: f.type,
        required: f.required,
        ...(f.placeholder ? { placeholder: f.placeholder } : {}),
        ...(f.options ? { options: [...f.options] } : {}),
        ...(f.mapTo ? { mapTo: f.mapTo } : {}),
        ...(f.pricingMode ? { pricingMode: f.pricingMode } : {}),
        ...(f.optionPrices ? { optionPrices: { ...f.optionPrices } } : {}),
        ...(typeof f.unitPrice === "number" ? { unitPrice: f.unitPrice } : {}),
      })),
    },
    bookingPage: {
      name: demoProfile.bookingPages.appointment.name.replace(/^\[Demo\]\s*/i, ""),
      title: demoProfile.bookingPages.appointment.title.replace(/^\[Demo\]\s*/i, ""),
      description: demoProfile.bookingPages.appointment.description,
      durationMinutes: demoProfile.bookingPages.appointment.durationMinutes,
      locationType: demoProfile.bookingPages.appointment.locationType,
      locationLabel: demoProfile.bookingPages.appointment.locationLabel,
      workingDays: [1, 2, 3, 4, 5],
      startTime: "09:00",
      endTime: "17:00",
    },
    knowledgeAndRules: {
      companyOverviewTitle: `${businessName} Overview`,
      companyOverviewMarkdown: `# ${businessName}\n\n${cartridge.tagline}${ownerSummaryNote}`,
      sops: cartridge.sops.slice(0, 4).map((s) => ({ ...s })),
      rules: cartridge.rules.slice(0, 6).map((r) => ({ ...r })),
      memories: [
        {
          text: `${businessName} focuses on ${customerType.toUpperCase()} customers in the ${tabPreset.label} space.`,
          kind: "client_fact",
        },
      ],
    },
    starterAgent: {
      name: starterSpec.name,
      color: agentColor,
      description: starterSpec.description,
      instructions: starterSpec.instructions,
      starterPrompts: starterSpec.starterPrompts.slice(0, 4),
      tags: starterSpec.tags.slice(0, 8),
      roleTitle: starterSpec.roleTitle,
      outcome: starterSpec.outcome,
      handoffOwner: starterSpec.handoffOwner,
      canDoAlone: [...starterSpec.canDoAlone],
      escalateWhen: [...starterSpec.escalateWhen],
      skills: starterSpec.skills.map((s) => ({ ...s })),
      guardrails: starterSpec.guardrails.map((g) => ({ ...g })),
    },
    tailoredDemoData: {
      contacts: demoProfile.leads.slice(0, 4).map((lead) => ({
        name: lead.name,
        company: lead.company,
        stageId: validStageIds.has(lead.stageId) ? lead.stageId : fallbackStageId,
        dealValue: lead.dealValue,
        tags: lead.tags.slice(0, 5),
        notes: lead.notes,
        sampleMessage: lead.messages[0]?.content ?? `Hi ${businessName}, I'd like more details.`,
        sampleAiReply:
          lead.messages[1]?.content ??
          `Hi ${lead.name}! Thanks for reaching out to ${businessName}. How can we help today?`,
      })),
      campaign: {
        name: demoProfile.marketing.campaignName.replace(/^\[Demo\]\s*/i, ""),
        goal: demoProfile.marketing.campaignGoal,
        offerSummary: demoProfile.marketing.landingSubheadline,
      },
      landingHeadline: demoProfile.marketing.landingHeadline,
      landingSubheadline: demoProfile.marketing.landingSubheadline,
      socialCaption:
        demoProfile.marketing.socialPosts[0]?.caption ??
        `Discover how ${businessName} helps customers faster.`,
    },
    sourcesUsed: opts.sourcesUsed?.length
      ? opts.sourcesUsed
      : [{ kind: "cartridge", label: cartridge.name }],
    warnings: opts.warnings ? [...opts.warnings] : [],
  };
}

function cleanStringList(
  raw: unknown,
  fallback: string[] | undefined,
  maxItems: number,
  maxLen: number,
): string[] | undefined {
  if (Array.isArray(raw)) {
    const cleaned = raw
      .filter((item): item is string => typeof item === "string")
      .map((item) => stripControlAndAngles(item).slice(0, maxLen))
      .filter(Boolean)
      .slice(0, maxItems);
    if (cleaned.length > 0) return cleaned;
  }
  return fallback && fallback.length > 0 ? fallback.slice(0, maxItems) : undefined;
}

function cleanSlugId(raw: unknown, fallbackPrefix: string, idx: number, maxLen: number): string {
  if (typeof raw === "string") {
    const cleaned = stripControlAndAngles(raw)
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, maxLen);
    if (cleaned) return cleaned;
  }
  return `${fallbackPrefix}-${idx + 1}`.slice(0, maxLen);
}

function cleanBlueprintAppUrl(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const cleaned = stripControlAndAngles(raw)
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/+$/, "")
    .slice(0, 120);
  return cleaned || undefined;
}

function cleanBlueprintSkills(
  raw: unknown,
  fallback: WorkspaceBlueprint["starterAgent"]["skills"],
): WorkspaceBlueprint["starterAgent"]["skills"] {
  if (Array.isArray(raw)) {
    const seenIds = new Set<string>();
    const seenNames = new Set<string>();
    const parsed: NonNullable<WorkspaceBlueprint["starterAgent"]["skills"]> = [];
    for (let i = 0; i < raw.length && parsed.length < 10; i += 1) {
      const item = raw[i];
      if (!isRecord(item)) continue;
      const name = cleanOptionalString(item.name, 60);
      const description = cleanOptionalString(item.description, 300);
      const instructions = cleanMarkdownString(item.instructions, "", 4000);
      if (!name || !description || !instructions) continue;
      const nameKey = name.toLowerCase();
      if (seenNames.has(nameKey)) continue;
      seenNames.add(nameKey);
      let id = cleanSlugId(item.id ?? name, "skill", parsed.length, 64);
      let suffix = 2;
      while (seenIds.has(id)) {
        const tail = `-${suffix}`;
        id = `${id.slice(0, 64 - tail.length)}${tail}`;
        suffix += 1;
      }
      seenIds.add(id);
      const appUrl = cleanBlueprintAppUrl(item.appUrl);
      parsed.push({
        id,
        name,
        description,
        instructions,
        ...(appUrl ? { appUrl } : {}),
        enabled: typeof item.enabled === "boolean" ? item.enabled : true,
      });
    }
    if (parsed.length > 0) return parsed;
  }
  return fallback && fallback.length > 0 ? fallback.map((s) => ({ ...s })) : undefined;
}

function cleanBlueprintGuardrails(
  raw: unknown,
  fallback: WorkspaceBlueprint["starterAgent"]["guardrails"],
): WorkspaceBlueprint["starterAgent"]["guardrails"] {
  if (Array.isArray(raw)) {
    const seenIds = new Set<string>();
    const seenNames = new Set<string>();
    const parsed: NonNullable<WorkspaceBlueprint["starterAgent"]["guardrails"]> = [];
    for (let i = 0; i < raw.length && parsed.length < 20; i += 1) {
      const item = raw[i];
      if (!isRecord(item)) continue;
      const name = cleanOptionalString(item.name, 80);
      const rule = cleanOptionalString(item.rule, 500);
      if (!name || !rule) continue;
      const nameKey = name.toLowerCase();
      if (seenNames.has(nameKey)) continue;
      seenNames.add(nameKey);
      let id = cleanSlugId(item.id ?? name, "guardrail", parsed.length, 100);
      let suffix = 2;
      while (seenIds.has(id)) {
        const tail = `-${suffix}`;
        id = `${id.slice(0, 100 - tail.length)}${tail}`;
        suffix += 1;
      }
      seenIds.add(id);
      parsed.push({
        id,
        name,
        rule,
        enabled: typeof item.enabled === "boolean" ? item.enabled : true,
      });
    }
    if (parsed.length > 0) return parsed;
  }
  return fallback && fallback.length > 0 ? fallback.map((g) => ({ ...g })) : undefined;
}

export function validateAndSanitizeWorkspaceBlueprint(
  raw: unknown,
  fallback: WorkspaceBlueprint,
): WorkspaceBlueprint {
  const obj = isRecord(raw) ? raw : {};

  const detectedIndustry =
    typeof obj.detectedIndustry === "string" &&
    (BLUEPRINT_INDUSTRIES as readonly string[]).includes(obj.detectedIndustry)
      ? (obj.detectedIndustry as BlueprintIndustry)
      : fallback.detectedIndustry;

  const customerType =
    typeof obj.customerType === "string" &&
    (BLUEPRINT_CUSTOMER_TYPES as readonly string[]).includes(obj.customerType)
      ? (obj.customerType as BlueprintCustomerType)
      : fallback.customerType;

  const summary = cleanPlainString(obj.summary, fallback.summary, 500);

  // Settings
  const rawSettings = isRecord(obj.settings) ? obj.settings : {};
  const businessName = cleanPlainString(
    rawSettings.businessName,
    fallback.settings.businessName,
    60,
  );
  const tagline = cleanPlainString(rawSettings.tagline, fallback.settings.tagline, 180);
  const website = cleanOptionalString(rawSettings.website, 160) ?? fallback.settings.website;
  const rawEmail = cleanOptionalString(rawSettings.businessEmail, 120);
  const businessEmail =
    rawEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail.toLowerCase())
      ? rawEmail.toLowerCase()
      : fallback.settings.businessEmail;
  const rawWa = cleanOptionalString(rawSettings.businessWhatsapp, 24);
  const businessWhatsapp = rawWa
    ? rawWa.replace(/[^\d+\s-]/g, "").trim().slice(0, 24) || undefined
    : fallback.settings.businessWhatsapp;
  const address = cleanOptionalString(rawSettings.address, 300) ?? fallback.settings.address;
  const defaultCurrency = cleanCurrency(
    rawSettings.defaultCurrency,
    fallback.settings.defaultCurrency,
  );
  const accentColor = cleanHexColor(rawSettings.accentColor, fallback.settings.accentColor);

  let tabLabels: Record<string, string> = { ...fallback.settings.tabLabels };
  if (isRecord(rawSettings.tabLabels)) {
    const preFiltered: Record<string, string> = {};
    for (const [k, val] of Object.entries(rawSettings.tabLabels)) {
      if (!SALES_OPS_KEY_SET.has(k) || typeof val !== "string") continue;
      const cleaned = stripControlAndAngles(val).slice(0, MAX_TAB_LABEL_LENGTH);
      if (cleaned) preFiltered[k] = cleaned;
    }
    try {
      tabLabels = sanitizeTabLabelsInput(preFiltered) as Record<string, string>;
    } catch {
      tabLabels = { ...fallback.settings.tabLabels };
    }
  }

  let enabledModules = [...fallback.settings.enabledModules];
  if (Array.isArray(rawSettings.enabledModules)) {
    const filtered = rawSettings.enabledModules
      .filter((m): m is string => typeof m === "string" && SALES_OPS_KEY_SET.has(m));
    if (filtered.length > 0) {
      try {
        enabledModules = sanitizeEnabledModulesInput(filtered);
      } catch {
        enabledModules = [...fallback.settings.enabledModules];
      }
    }
  }

  // Pipeline (3-7 stages)
  const rawPipeline = isRecord(obj.pipeline) ? obj.pipeline : {};
  const pipelineName = cleanPlainString(rawPipeline.name, fallback.pipeline.name, 80);
  const seenStageIds = new Set<string>();
  const parsedStages: Array<{ id: string; name: string; color: string; order: number }> = [];
  if (Array.isArray(rawPipeline.stages)) {
    for (let i = 0; i < Math.min(7, rawPipeline.stages.length); i += 1) {
      const s = rawPipeline.stages[i];
      if (!isRecord(s)) continue;
      let id = cleanStageId(s.id ?? s.name, i);
      while (seenStageIds.has(id)) {
        id = `${id.slice(0, 26)}_${i + 1}`;
      }
      seenStageIds.add(id);
      const name = cleanPlainString(s.name, `Stage ${i + 1}`, 40);
      const color = cleanHexColor(s.color, fallback.pipeline.stages[i]?.color ?? "#6366f1");
      parsedStages.push({ id, name, color, order: parsedStages.length });
    }
  }
  const stages =
    parsedStages.length >= 3
      ? parsedStages
      : fallback.pipeline.stages.slice(0, 7).map((s, idx) => ({ ...s, order: idx }));
  const validStageIds = new Set(stages.map((s) => s.id));
  const defaultStageId = stages[0]!.id;

  // Catalog Items (<= 12)
  const catalogItems: WorkspaceBlueprint["catalogItems"] = [];
  if (Array.isArray(obj.catalogItems)) {
    for (const item of obj.catalogItems.slice(0, 12)) {
      if (!isRecord(item)) continue;
      const name = cleanOptionalString(item.name, 100);
      if (!name) continue;
      const depositRaw =
        typeof item.depositPercent === "number" && Number.isFinite(item.depositPercent)
          ? Math.min(100, Math.max(0, Math.round(item.depositPercent)))
          : undefined;
      catalogItems.push({
        name,
        category: cleanPlainString(item.category, "General", 60),
        price: cleanFiniteNumber(item.price, 0, 0, 1_000_000_000),
        currency: cleanCurrency(item.currency, defaultCurrency),
        ...(depositRaw !== undefined ? { depositPercent: depositRaw } : {}),
        description: cleanPlainString(item.description, name, 400),
      });
    }
  }
  const finalCatalogItems =
    catalogItems.length > 0 ? catalogItems : fallback.catalogItems.slice(0, 12);

  // Quote Widget
  const rawQuote = isRecord(obj.quoteWidget) ? obj.quoteWidget : {};
  const quoteFields: WorkspaceBlueprint["quoteWidget"]["fields"] = [];
  if (Array.isArray(rawQuote.fields)) {
    const seenFieldIds = new Set<string>();
    const rawFieldList: unknown[] = rawQuote.fields;
    for (let i = 0; i < Math.min(10, rawFieldList.length); i += 1) {
      const f: unknown = rawFieldList[i];
      if (!isRecord(f)) continue;
      const label = cleanOptionalString(f.label, 80);
      if (!label) continue;
      let id = cleanStageId(f.id ?? label, i);
      while (seenFieldIds.has(id)) id = `${id.slice(0, 26)}_${i + 1}`;
      seenFieldIds.add(id);
      const type =
        typeof f.type === "string" && FIELD_TYPES.has(f.type)
          ? (f.type as WorkspaceBlueprint["quoteWidget"]["fields"][number]["type"])
          : "text";
      const mapTo =
        typeof f.mapTo === "string" && MAP_TO_VALUES.has(f.mapTo)
          ? (f.mapTo as WorkspaceBlueprint["quoteWidget"]["fields"][number]["mapTo"])
          : undefined;
      const pricingMode =
        typeof f.pricingMode === "string" && PRICING_MODE_VALUES.has(f.pricingMode)
          ? (f.pricingMode as WorkspaceBlueprint["quoteWidget"]["fields"][number]["pricingMode"])
          : undefined;
      const options = Array.isArray(f.options)
        ? f.options
            .filter((o): o is string => typeof o === "string")
            .map((o) => stripControlAndAngles(o).slice(0, 80))
            .filter(Boolean)
            .slice(0, 12)
        : undefined;
      let optionPrices: Record<string, number> | undefined;
      if (isRecord(f.optionPrices)) {
        const cleanedPrices: Record<string, number> = {};
        for (const [optKey, priceVal] of Object.entries(f.optionPrices) as Array<[string, unknown]>) {
          const cleanKey = stripControlAndAngles(optKey).slice(0, 80);
          if (cleanKey && typeof priceVal === "number" && Number.isFinite(priceVal) && priceVal >= 0) {
            cleanedPrices[cleanKey] = priceVal;
          }
        }
        if (Object.keys(cleanedPrices).length > 0) optionPrices = cleanedPrices;
      }
      const unitPrice =
        typeof f.unitPrice === "number" && Number.isFinite(f.unitPrice) && f.unitPrice >= 0
          ? f.unitPrice
          : undefined;
      const placeholder = cleanOptionalString(f.placeholder, 100);
      quoteFields.push({
        id,
        label,
        type,
        required: typeof f.required === "boolean" ? f.required : true,
        ...(placeholder ? { placeholder } : {}),
        ...(options && options.length > 0 ? { options } : {}),
        ...(mapTo ? { mapTo } : {}),
        ...(pricingMode ? { pricingMode } : {}),
        ...(optionPrices ? { optionPrices } : {}),
        ...(unitPrice !== undefined ? { unitPrice } : {}),
      });
    }
  }
  const quoteWidget: WorkspaceBlueprint["quoteWidget"] = {
    name: cleanPlainString(rawQuote.name, fallback.quoteWidget.name, 100),
    title: cleanPlainString(rawQuote.title, fallback.quoteWidget.title, 140),
    description: cleanPlainString(rawQuote.description, fallback.quoteWidget.description, 400),
    basePrice: cleanFiniteNumber(rawQuote.basePrice, fallback.quoteWidget.basePrice, 0, 1_000_000_000),
    currency: cleanCurrency(rawQuote.currency, defaultCurrency),
    submitButtonText: cleanPlainString(
      rawQuote.submitButtonText,
      fallback.quoteWidget.submitButtonText,
      60,
    ),
    whatsappMessageTemplate: cleanPlainString(
      rawQuote.whatsappMessageTemplate,
      fallback.quoteWidget.whatsappMessageTemplate,
      300,
    ),
    fields: quoteFields.length > 0 ? quoteFields : fallback.quoteWidget.fields,
  };

  // Booking Page
  const rawBooking = isRecord(obj.bookingPage) ? obj.bookingPage : {};
  const workingDaysRaw = Array.isArray(rawBooking.workingDays)
    ? Array.from(
        new Set(
          rawBooking.workingDays.filter(
            (d): d is number => typeof d === "number" && Number.isInteger(d) && d >= 0 && d <= 6,
          ),
        ),
      )
    : [];
  const bookingPage: WorkspaceBlueprint["bookingPage"] = {
    name: cleanPlainString(rawBooking.name, fallback.bookingPage.name, 120),
    title: cleanPlainString(rawBooking.title, fallback.bookingPage.title, 140),
    description: cleanPlainString(rawBooking.description, fallback.bookingPage.description, 400),
    durationMinutes: Math.round(
      cleanFiniteNumber(rawBooking.durationMinutes, fallback.bookingPage.durationMinutes, 10, 240),
    ),
    locationType:
      typeof rawBooking.locationType === "string" && LOCATION_TYPES.has(rawBooking.locationType)
        ? (rawBooking.locationType as WorkspaceBlueprint["bookingPage"]["locationType"])
        : fallback.bookingPage.locationType,
    locationLabel:
      cleanOptionalString(rawBooking.locationLabel, 120) ?? fallback.bookingPage.locationLabel,
    workingDays: workingDaysRaw.length > 0 ? workingDaysRaw : fallback.bookingPage.workingDays,
    startTime: cleanTimeHm(rawBooking.startTime, fallback.bookingPage.startTime),
    endTime: cleanTimeHm(rawBooking.endTime, fallback.bookingPage.endTime),
  };

  // Knowledge & Rules (sops <= 4, rules <= 6, memories <= 6)
  const rawKnowledge = isRecord(obj.knowledgeAndRules) ? obj.knowledgeAndRules : {};
  const sops: WorkspaceBlueprint["knowledgeAndRules"]["sops"] = [];
  if (Array.isArray(rawKnowledge.sops)) {
    for (const s of rawKnowledge.sops.slice(0, 4)) {
      if (!isRecord(s)) continue;
      const title = cleanOptionalString(s.title, 120);
      const body = cleanMarkdownString(s.body, "", 12000);
      if (!title || !body) continue;
      sops.push({
        title,
        department: cleanPlainString(s.department, "Operations", 80),
        body,
      });
    }
  }
  const rules: WorkspaceBlueprint["knowledgeAndRules"]["rules"] = [];
  if (Array.isArray(rawKnowledge.rules)) {
    for (const r of rawKnowledge.rules.slice(0, 6)) {
      if (!isRecord(r)) continue;
      const title = cleanOptionalString(r.title, 100);
      const text = cleanOptionalString(r.text, 1000);
      if (!title || !text) continue;
      rules.push({ title, text });
    }
  }
  const memories: WorkspaceBlueprint["knowledgeAndRules"]["memories"] = [];
  if (Array.isArray(rawKnowledge.memories)) {
    for (const m of rawKnowledge.memories.slice(0, 6)) {
      if (!isRecord(m)) continue;
      const text = cleanOptionalString(m.text, 500);
      if (!text) continue;
      const kind =
        typeof m.kind === "string" && MEMORY_KINDS.has(m.kind)
          ? (m.kind as WorkspaceBlueprint["knowledgeAndRules"]["memories"][number]["kind"])
          : "client_fact";
      memories.push({ text, kind });
    }
  }
  const knowledgeAndRules: WorkspaceBlueprint["knowledgeAndRules"] = {
    companyOverviewTitle: cleanPlainString(
      rawKnowledge.companyOverviewTitle,
      fallback.knowledgeAndRules.companyOverviewTitle,
      120,
    ),
    companyOverviewMarkdown: cleanMarkdownString(
      rawKnowledge.companyOverviewMarkdown,
      fallback.knowledgeAndRules.companyOverviewMarkdown,
      30_000,
    ),
    sops: sops.length > 0 ? sops : fallback.knowledgeAndRules.sops.slice(0, 4),
    rules: rules.length > 0 ? rules : fallback.knowledgeAndRules.rules.slice(0, 6),
    memories: memories.length > 0 ? memories : fallback.knowledgeAndRules.memories.slice(0, 6),
  };

  // Starter Agent
  const rawAgent = isRecord(obj.starterAgent) ? obj.starterAgent : {};
  const roleTitle = cleanPlainString(rawAgent.roleTitle, fallback.starterAgent.roleTitle ?? "", 120);
  const outcome = cleanPlainString(rawAgent.outcome, fallback.starterAgent.outcome ?? "", 300);
  const handoffOwner = cleanPlainString(
    rawAgent.handoffOwner,
    fallback.starterAgent.handoffOwner ?? "",
    100,
  );
  const canDoAlone = cleanStringList(rawAgent.canDoAlone, fallback.starterAgent.canDoAlone, 12, 300);
  const escalateWhen = cleanStringList(
    rawAgent.escalateWhen,
    fallback.starterAgent.escalateWhen,
    12,
    300,
  );
  const skills = cleanBlueprintSkills(rawAgent.skills, fallback.starterAgent.skills);
  const guardrails = cleanBlueprintGuardrails(
    rawAgent.guardrails,
    fallback.starterAgent.guardrails,
  );
  const starterAgent: WorkspaceBlueprint["starterAgent"] = {
    name: cleanPlainString(rawAgent.name, fallback.starterAgent.name, 60),
    color:
      typeof rawAgent.color === "string" && AGENT_COLOR_SET.has(rawAgent.color)
        ? rawAgent.color
        : fallback.starterAgent.color,
    description: cleanPlainString(rawAgent.description, fallback.starterAgent.description, 300),
    instructions: cleanMarkdownString(
      rawAgent.instructions,
      fallback.starterAgent.instructions,
      4000,
    ),
    starterPrompts: Array.isArray(rawAgent.starterPrompts)
      ? rawAgent.starterPrompts
          .filter((p): p is string => typeof p === "string")
          .map((p) => stripControlAndAngles(p).slice(0, 160))
          .filter(Boolean)
          .slice(0, 4)
      : fallback.starterAgent.starterPrompts.slice(0, 4),
    tags: Array.isArray(rawAgent.tags)
      ? Array.from(
          new Set(
            rawAgent.tags
              .filter((t): t is string => typeof t === "string")
              .map((t) =>
                stripControlAndAngles(t)
                  .toLowerCase()
                  .slice(0, 24)
                  .replace(/[-_\s]+$/g, "")
                  .trim(),
              )
              .filter(Boolean),
          ),
        ).slice(0, 8)
      : fallback.starterAgent.tags.slice(0, 8),
    ...(roleTitle ? { roleTitle } : {}),
    ...(outcome ? { outcome } : {}),
    ...(handoffOwner ? { handoffOwner } : {}),
    ...(canDoAlone ? { canDoAlone } : {}),
    ...(escalateWhen ? { escalateWhen } : {}),
    ...(skills ? { skills } : {}),
    ...(guardrails ? { guardrails } : {}),
  };

  // Tailored Demo Data (contacts <= 4; stageId guaranteed to match pipeline.stages[].id)
  const rawDemo = isRecord(obj.tailoredDemoData) ? obj.tailoredDemoData : {};
  const contacts: WorkspaceBlueprint["tailoredDemoData"]["contacts"] = [];
  if (Array.isArray(rawDemo.contacts)) {
    for (const c of rawDemo.contacts.slice(0, 4)) {
      if (!isRecord(c)) continue;
      const name = cleanOptionalString(c.name, 80);
      if (!name) continue;
      const rawStage = typeof c.stageId === "string" ? c.stageId.trim() : "";
      const stageId = validStageIds.has(rawStage) ? rawStage : defaultStageId;
      const company = cleanOptionalString(c.company, 80);
      contacts.push({
        name,
        ...(company ? { company } : {}),
        stageId,
        dealValue: cleanFiniteNumber(c.dealValue, 0, 0, 1_000_000_000),
        tags: Array.isArray(c.tags)
          ? Array.from(
              new Set(
                c.tags
                  .filter((t): t is string => typeof t === "string")
                  .map((t) =>
                    stripControlAndAngles(t)
                      .slice(0, 24)
                      .replace(/[-_\s]+$/g, "")
                      .trim(),
                  )
                  .filter(Boolean),
              ),
            ).slice(0, 5)
          : ["Lead"],
        notes: cleanPlainString(c.notes, "Demo inquiry", 300),
        sampleMessage: cleanPlainString(
          c.sampleMessage,
          `Hi ${businessName}, I'd like to learn more.`,
          400,
        ),
        sampleAiReply: cleanPlainString(
          c.sampleAiReply,
          `Hi ${name}! Thanks for contacting ${businessName}. How can I assist you?`,
          500,
        ),
      });
    }
  }
  const fallbackContacts = fallback.tailoredDemoData.contacts.slice(0, 4).map((c) => ({
    ...c,
    stageId: validStageIds.has(c.stageId) ? c.stageId : defaultStageId,
  }));
  const rawCampaign = isRecord(rawDemo.campaign) ? rawDemo.campaign : {};
  const tailoredDemoData: WorkspaceBlueprint["tailoredDemoData"] = {
    contacts: contacts.length > 0 ? contacts : fallbackContacts,
    campaign: {
      name: cleanPlainString(
        rawCampaign.name,
        fallback.tailoredDemoData.campaign.name,
        100,
      ),
      goal: cleanPlainString(
        rawCampaign.goal,
        fallback.tailoredDemoData.campaign.goal,
        240,
      ),
      offerSummary: cleanPlainString(
        rawCampaign.offerSummary,
        fallback.tailoredDemoData.campaign.offerSummary,
        300,
      ),
    },
    landingHeadline: cleanPlainString(
      rawDemo.landingHeadline,
      fallback.tailoredDemoData.landingHeadline,
      140,
    ),
    landingSubheadline: cleanPlainString(
      rawDemo.landingSubheadline,
      fallback.tailoredDemoData.landingSubheadline,
      280,
    ),
    socialCaption: cleanPlainString(
      rawDemo.socialCaption,
      fallback.tailoredDemoData.socialCaption,
      500,
    ),
  };

  // Sources & warnings
  const sourcesUsed: WorkspaceBlueprint["sourcesUsed"] = [];
  if (Array.isArray(obj.sourcesUsed)) {
    for (const s of obj.sourcesUsed.slice(0, 10)) {
      if (!isRecord(s)) continue;
      const kind =
        typeof s.kind === "string" && SOURCE_KINDS.has(s.kind)
          ? (s.kind as WorkspaceBlueprint["sourcesUsed"][number]["kind"])
          : "prompt";
      const label = cleanOptionalString(s.label, 120);
      if (label) sourcesUsed.push({ kind, label });
    }
  }
  const warnings: string[] = Array.isArray(obj.warnings)
    ? obj.warnings
        .filter((w): w is string => typeof w === "string")
        .map((w) => stripControlAndAngles(w).slice(0, 240))
        .filter(Boolean)
        .slice(0, 10)
    : [...fallback.warnings];

  return {
    version: 1,
    detectedIndustry,
    customerType,
    summary,
    settings: {
      businessName,
      tagline,
      ...(website ? { website } : {}),
      ...(businessEmail ? { businessEmail } : {}),
      ...(businessWhatsapp ? { businessWhatsapp } : {}),
      ...(address ? { address } : {}),
      defaultCurrency,
      accentColor,
      tabLabels,
      enabledModules,
    },
    pipeline: {
      name: pipelineName,
      stages,
    },
    catalogItems: finalCatalogItems,
    quoteWidget,
    bookingPage,
    knowledgeAndRules,
    starterAgent,
    tailoredDemoData,
    sourcesUsed: fallback.sourcesUsed.length > 0 ? fallback.sourcesUsed : sourcesUsed,
    warnings: Array.from(new Set([...fallback.warnings, ...warnings])).slice(0, 10),
  };
}
