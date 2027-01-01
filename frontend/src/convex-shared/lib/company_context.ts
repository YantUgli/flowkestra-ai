import type { QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import type { ToolDefinition } from "./gateway";

export const SOP_LOOKUP_TOOL = "lookup_sop";
export const USER_REMEMBER_TOOL = "remember_user_preference";

export const COMPANY_CONTEXT_LIMITS = {
  maxSopsShown: 30,
  maxTemplatesShown: 12,
  maxUserMemories: 40,
  memoryText: 300,
  sopBodyMax: 6000,
  templateSnippetMax: 140,
} as const;

export type ActingUserProfile = {
  name: string;
  companyRole: string;
  title?: string;
  department?: string;
  language?: string;
  timezone?: string;
};

const BRAND_VOICE_TONE_LABELS: Record<string, string> = {
  friendly: "Friendly & Warm",
  professional: "Professional & Crisp",
  casual: "Casual & Direct",
  executive: "Executive & Concise",
};

const CUSTOMER_FOCUS_PROFILE_LABELS: Record<string, string> = {
  b2b: "B2B only (business buyers — do NOT add B2C consumer examples unless explicitly asked)",
  b2c: "B2C only (everyday consumers — do NOT add B2B enterprise examples unless explicitly asked)",
  both: "Both B2B & B2C (clearly separate business-buyer vs. consumer strategies when relevant)",
};

export const COMPANY_INDUSTRY_OPTIONS: ReadonlyArray<{
  value: string;
  label: string;
}> = [
  { value: "agency", label: "Agency & Consulting" },
  { value: "services", label: "Professional Services" },
  { value: "saas", label: "Software & SaaS" },
  { value: "clinic", label: "Clinic & Healthcare" },
  { value: "retail", label: "Retail & E-Commerce" },
  { value: "fnb", label: "Food & Beverage" },
  { value: "education", label: "Education & Training" },
  { value: "property", label: "Real Estate & Property" },
  { value: "general", label: "General Business" },
];

export const INDUSTRY_LABELS: Record<string, string> = {
  ...Object.fromEntries(COMPANY_INDUSTRY_OPTIONS.map((o) => [o.value, o.label])),
  academy: "Education & Training",
  realestate: "Real Estate & Property",
};

export function normalizeCompanyIndustryValue(raw?: string | null): string {
  const lower = (raw ?? "").trim().toLowerCase();
  if (!lower || lower === "blank") return "general";
  if (lower === "academy") return "education";
  if (lower === "realestate") return "property";
  return lower;
}

export function getCompanyIndustryLabel(raw?: string | null): string {
  const lower = (raw ?? "").trim().toLowerCase();
  if (!lower || lower === "blank") return "";
  return INDUSTRY_LABELS[lower] ?? (raw ?? "").trim();
}

export type CompanyProfileContextInput = {
  businessName?: string | null;
  industry?: string | null;
  customerType?: "b2b" | "b2c" | "both" | null;
  defaultCurrency?: string | null;
  tagline?: string | null;
  website?: string | null;
};

/**
 * Formats Tier 1 Official Company Profile from Settings -> Company Defaults.
 * Always takes precedence over older card hints, scanned reference docs, or older memories.
 */
export function buildCompanyProfileBlock(
  profile: CompanyProfileContextInput | null | undefined,
): string {
  if (!profile) return "";
  const businessName = profile.businessName?.trim();
  const rawIndustry = profile.industry?.trim();
  const industry =
    rawIndustry && rawIndustry.toLowerCase() !== "blank"
      ? (INDUSTRY_LABELS[rawIndustry.toLowerCase()] ?? rawIndustry)
      : "";
  const customerFocus = profile.customerType
    ? (CUSTOMER_FOCUS_PROFILE_LABELS[profile.customerType] ?? profile.customerType)
    : "";
  const currency = profile.defaultCurrency?.trim().toUpperCase();
  const tagline = profile.tagline?.trim();
  const website = profile.website?.trim();

  if (!businessName && !industry && !customerFocus && !currency && !tagline && !website) {
    return "";
  }

  const lines = [
    "## Official Company Profile (Tier 1 Source of Truth — Settings)",
    "Always follow these official Company Defaults from Settings. They override conflicting company names, B2B/B2C focus instructions, industry assumptions, or currency found in older card hints, saved frameworks, scanned reference documents, or older memories:",
  ];
  if (businessName) lines.push(`- Official Business Name: ${businessName}`);
  if (industry) lines.push(`- Industry Sector: ${industry}`);
  if (customerFocus) lines.push(`- Customer Focus: ${customerFocus}`);
  if (currency) lines.push(`- Default Currency: ${currency}`);
  if (tagline) lines.push(`- Tagline: ${tagline}`);
  if (website) lines.push(`- Website: ${website}`);
  return lines.join("\n");
}

/** Formats the company's default brand voice tone and guidelines for the system prompt. */
export function buildBrandVoiceBlock(
  brandKit: { brandVoiceTone?: string; brandVoiceNotes?: string } | null | undefined,
): string {
  if (!brandKit) return "";
  const toneKey = brandKit.brandVoiceTone?.trim();
  const toneLabel = toneKey ? (BRAND_VOICE_TONE_LABELS[toneKey] ?? toneKey) : "";
  const notes = brandKit.brandVoiceNotes?.trim() ?? "";
  if (!toneLabel && !notes) return "";

  const lines = [
    "## Company Brand Voice",
    "Match the company's default voice and style in your replies:",
  ];
  if (toneLabel) {
    lines.push(`- Default Tone: ${toneLabel}`);
  }
  if (notes) {
    lines.push(`- Brand Guidelines: ${notes}`);
  }
  return lines.join("\n");
}

/** Formats the acting user's identity, company role, and preferences for the system prompt. */
export function buildActingUserBlock(profile: ActingUserProfile): string {
  const lines = [
    `- Name: ${profile.name}`,
    `- Company Role: ${profile.companyRole}`,
    profile.title && `- Job Title: ${profile.title}`,
    profile.department && `- Department: ${profile.department}`,
    profile.language && `- Preferred Language: ${profile.language}`,
    profile.timezone && `- Timezone: ${profile.timezone}`,
  ].filter((line): line is string => Boolean(line));

  return `## Acting User\nYou are assisting this team member inside the company:\n${lines.join("\n")}`;
}

/** Lists active SOP titles and instructs the agent how to retrieve full procedures safely. */
export function buildActiveSopsBlock(
  sops: { title: string; department?: string }[],
): string {
  if (sops.length === 0) return "";
  const shown = sops.slice(0, COMPANY_CONTEXT_LIMITS.maxSopsShown);
  const lines = shown.map((s) => `- ${s.title}${s.department ? ` (${s.department})` : ""}`);
  if (sops.length > shown.length) {
    lines.push(`- (...and ${sops.length - shown.length} more active SOPs)`);
  }
  return [
    "## Active Company SOPs",
    "Follow these active Standard Operating Procedures when relevant:",
    lines.join("\n"),
    `Use the ${SOP_LOOKUP_TOOL} tool to read the full steps of an active SOP before answering procedural questions. Cite the SOP title when using it, and if no active SOP covers a question, say so instead of guessing.`,
  ].join("\n");
}

/** Formats assigned company document templates (quotations, invoices, proposals, letters) for the prompt. */
export function buildAssignedTemplatesBlock(
  templates: Doc<"companyDocTemplates">[],
): string {
  if (templates.length === 0) return "";
  const shown = templates.slice(0, COMPANY_CONTEXT_LIMITS.maxTemplatesShown);
  const maxSnippet = COMPANY_CONTEXT_LIMITS.templateSnippetMax;
  const lines = shown.map((t) => {
    const meta = [
      t.kind,
      t.prefix.trim() ? `prefix ${t.prefix.trim()}` : "",
      t.currency.trim(),
      `tax ${t.taxRate}%`,
      `valid ${t.validityDays} days`,
    ]
      .filter(Boolean)
      .join(" | ");
    const rawIntro = t.introText.trim().replace(/\s+/g, " ");
    const rawCover = t.coverMessageTemplate.trim().replace(/\s+/g, " ");
    const snippets: string[] = [];
    if (rawIntro) {
      const clipped = rawIntro.slice(0, maxSnippet);
      snippets.push(`Intro: "${clipped}${rawIntro.length > maxSnippet ? "..." : ""}"`);
    }
    if (rawCover) {
      const clipped = rawCover.slice(0, maxSnippet);
      snippets.push(`Cover: "${clipped}${rawCover.length > maxSnippet ? "..." : ""}"`);
    }
    const suffix = snippets.length > 0 ? ` — ${snippets.join(" · ")}` : "";
    return `- **${t.name}** (${meta})${suffix}`;
  });
  if (templates.length > shown.length) {
    lines.push(`- (...and ${templates.length - shown.length} more assigned templates)`);
  }
  return [
    "## Assigned Document Templates",
    "Follow these assigned company document templates and defaults when drafting quotations, invoices, proposals, or letters:",
    lines.join("\n"),
  ].join("\n");
}

/** Formats per-user personal memory notes inside this company. */
export function buildUserMemoryBlock(memories: string[]): string {
  const notes =
    memories.length > 0
      ? memories.map((m) => `- ${m}`).join("\n")
      : "- (no personal preferences saved yet)";
  return [
    "## Personal User Memory",
    "Private preferences and notes for the current user only (never shared with coworkers or other companies):",
    notes,
    `Use the ${USER_REMEMBER_TOOL} tool when the user shares a lasting personal preference (tone, language, formatting, sign-off). Never save passwords, tokens, or secrets.`,
  ].join("\n");
}

/** Tool definitions for company SOP lookup and personal user memory. */
export function companyToolDefinitions({
  hasActiveSops,
  userMemory,
}: {
  hasActiveSops: boolean;
  userMemory: boolean;
}): ToolDefinition[] {
  const tools: ToolDefinition[] = [];
  if (hasActiveSops) {
    tools.push({
      type: "function",
      function: {
        name: SOP_LOOKUP_TOOL,
        description:
          "Read the full procedure of an active company SOP matching a keyword, department, or title.",
        parameters: {
          type: "object",
          properties: { query: { type: "string" } },
          required: ["query"],
          additionalProperties: false,
        },
      },
    });
  }
  if (userMemory) {
    tools.push({
      type: "function",
      function: {
        name: USER_REMEMBER_TOOL,
        description:
          "Save or update one short, lasting personal preference or instruction specific to the acting user.",
        parameters: {
          type: "object",
          properties: {
            fact: { type: "string", description: "The new or updated personal preference." },
            replaces: {
              type: "string",
              description: "Optional text/keyword of an older preference to replace/supersede.",
            },
          },
          required: ["fact"],
          additionalProperties: false,
        },
      },
    });
  }
  return tools;
}

export type CompanyRunContext = {
  promptBlock: string;
  trace: {
    workspaceId: Id<"workspaces">;
    userId: Id<"users">;
    agentId?: Id<"agents">;
    hasActiveSops: boolean;
    canEditSharedMemory: boolean;
    audience: "internal" | "external";
  };
};

/** Loads acting user identity, company brand voice, active SOPs, assigned templates, and private user memory for an agent run. */
export async function loadCompanyContextForRun(
  ctx: QueryCtx,
  workspaceId: Id<"workspaces">,
  userId: Id<"users">,
  audience: "internal" | "external" = "internal",
  options?: { agentId?: Id<"agents"> },
): Promise<CompanyRunContext> {
  const rawAgent = options?.agentId
    ? await ctx.db.get("agents", options.agentId)
    : null;
  const agent = rawAgent && rawAgent.workspaceId === workspaceId ? rawAgent : null;
  const assignedSopIdSet =
    agent?.assignedSopIds !== undefined ? new Set(agent.assignedSopIds) : null;
  const assignedTemplateIds =
    agent?.assignedTemplateIds && agent.assignedTemplateIds.length > 0
      ? Array.from(new Set(agent.assignedTemplateIds))
      : [];
  const assignedTemplates: Doc<"companyDocTemplates">[] =
    assignedTemplateIds.length > 0
      ? (
          await Promise.all(
            assignedTemplateIds.map((id) => ctx.db.get("companyDocTemplates", id)),
          )
        ).filter(
          (t): t is Doc<"companyDocTemplates"> =>
            t !== null && t.workspaceId === workspaceId,
        )
      : [];
  const templatesBlock = buildAssignedTemplatesBlock(assignedTemplates);
  const traceAgentId = agent?._id;

  if (audience === "external") {
    const [workspace, crmSettings, allSops, brandKit] = await Promise.all([
      ctx.db.get("workspaces", workspaceId),
      ctx.db
        .query("crmSettings")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
        .unique(),
      ctx.db
        .query("sops")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
        .take(200),
      ctx.db
        .query("companyBrandKit")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
        .first(),
    ]);
    const publicSops: Doc<"sops">[] = allSops.filter(
      (s) =>
        s.status === "active" &&
        s.visibility === "external" &&
        (assignedSopIdSet === null || assignedSopIdSet.has(s._id)),
    );
    const companyProfileBlock = buildCompanyProfileBlock({
      businessName: workspace?.name,
      industry: workspace?.industry,
      customerType: workspace?.customerType ?? "both",
      defaultCurrency: crmSettings?.defaultCurrency,
      tagline: brandKit?.tagline,
      website: brandKit?.website,
    });
    const externalBlocks = [
      companyProfileBlock,
      buildBrandVoiceBlock(brandKit),
      buildActiveSopsBlock(publicSops),
      templatesBlock,
    ].filter(Boolean);
    return {
      promptBlock: externalBlocks.join("\n\n"),
      trace: {
        workspaceId,
        userId,
        ...(traceAgentId ? { agentId: traceAgentId } : {}),
        hasActiveSops: publicSops.length > 0,
        canEditSharedMemory: false,
        audience: "external",
      },
    };
  }

  const [workspace, crmSettings, user, membership, settings, allSops, userMemories, brandKit] =
    await Promise.all([
      ctx.db.get("workspaces", workspaceId),
      ctx.db
        .query("crmSettings")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
        .unique(),
      ctx.db.get("users", userId),
      ctx.db
        .query("workspaceMembers")
        .withIndex("by_workspace_and_user", (q) =>
          q.eq("workspaceId", workspaceId).eq("userId", userId),
        )
        .unique(),
      ctx.db
        .query("userSettings")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .unique(),
      ctx.db
        .query("sops")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
        .take(200),
      ctx.db
        .query("userMemories")
        .withIndex("by_workspace_and_user", (q) =>
          q.eq("workspaceId", workspaceId).eq("userId", userId),
        )
        .order("desc")
        .take(COMPANY_CONTEXT_LIMITS.maxUserMemories),
      ctx.db
        .query("companyBrandKit")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
        .first(),
    ]);

  const displayName =
    settings?.displayName?.trim() || user?.name?.trim() || user?.email?.trim() || "Team Member";

  const canEditSharedMemory = membership?.role !== "viewer";

  const activeSops: Doc<"sops">[] = allSops.filter(
    (s) =>
      s.status === "active" &&
      (assignedSopIdSet === null || assignedSopIdSet.has(s._id)),
  );

  const companyProfileBlock = buildCompanyProfileBlock({
    businessName: workspace?.name,
    industry: workspace?.industry,
    customerType: workspace?.customerType ?? "both",
    defaultCurrency: crmSettings?.defaultCurrency,
    tagline: brandKit?.tagline,
    website: brandKit?.website,
  });

  const blocks = [
    companyProfileBlock,
    buildActingUserBlock({
      name: displayName,
      companyRole: membership?.role ?? "member",
      language: settings?.language,
      timezone: settings?.timezone,
    }),
    buildBrandVoiceBlock(brandKit),
    buildActiveSopsBlock(activeSops),
    templatesBlock,
    settings?.adaptToPersonalStyle !== false
      ? buildUserMemoryBlock([...userMemories].filter((m) => !m.supersededAt).reverse().map((m) => m.text))
      : "",
  ].filter(Boolean);

  return {
    promptBlock: blocks.join("\n\n"),
    trace: {
      workspaceId,
      userId,
      ...(traceAgentId ? { agentId: traceAgentId } : {}),
      hasActiveSops: activeSops.length > 0,
      canEditSharedMemory,
      audience: "internal",
    },
  };
}
