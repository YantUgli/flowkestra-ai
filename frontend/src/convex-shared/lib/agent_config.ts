import { ConvexError } from "convex/values";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import type { AgentConfig, AgentDuty, AgentGuardrail, AgentTraits } from "../schema/agents";
import { cleanText } from "./validation";
import { DEFAULT_TRAITS, TRAIT_LIMITS, resolveTraits } from "./personality";
import { cleanSkills } from "./skills";
import { cleanIntegrations } from "./integrations";
import type { WorkspaceDefaults } from "./workspace_settings";

export const DUTY_LIMITS = {
  maxDuties: 15,
  maxStepsPerDuty: 10,
  maxChannelsPerDuty: 8,
  maxAuthorityItems: 12,
  roleTitle: 120,
  title: 120,
  summary: 400,
  triggerLabel: 160,
  channelLabel: 40,
  stepTitle: 100,
  stepText: 500,
  doneCriteria: 400,
  authorityItem: 300,
} as const;

export const GUARDRAIL_LIMITS = {
  maxGuardrails: 20,
  name: 80,
  rule: 500,
} as const;

export const CONFIG_LIMITS = {
  description: 500,
  outcome: 300,
  handoffOwner: 100,
  instructions: 30000,
  maxTags: 10,
  tagLength: 24,
  maxStarterPrompts: 6,
  starterPromptLength: 200,
  runsPerDay: { min: 1, max: 1000 },
  stepsPerRun: { min: 1, max: 50 },
} as const;

export const VAULT_ASSIGNMENT_LIMITS = {
  maxDocs: 100,
  maxSops: 50,
  maxTemplates: 30,
} as const;

export const DEFAULT_AUTO_IMPROVE_SETTINGS = {
  enabled: true,
  requireApproval: false,
  frequency: "Daily" as const,
};

/** Ensures an agent has a default auto-improve settings row without overwriting user preferences. */
export async function ensureAutoImproveSettings(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
  agentId: Id<"agents">,
): Promise<void> {
  const existing = await ctx.db
    .query("autoImproveSettings")
    .withIndex("by_agent", (q) => q.eq("agentId", agentId))
    .unique();
  if (existing) return;
  await ctx.db.insert("autoImproveSettings", {
    workspaceId,
    agentId,
    ...DEFAULT_AUTO_IMPROVE_SETTINGS,
  });
}

export const DEFAULT_CONFIG: AgentConfig = {
  description: "",
  instructions: "",
  model: "lite",
  tags: [],
  starterPrompts: [],
  enabled: true,
  maxRunsPerDay: 100,
  maxStepsPerRun: 10,
  useWorkspaceDefaults: false,
  roleTitle: "",
  outcome: "",
  managerUserId: undefined,
  handoffOwner: "",
  duties: [],
  canDoAlone: [],
  escalateWhen: [],
  traits: DEFAULT_TRAITS,
  skills: [],
  integrations: ["web"],
  guardrails: [],
  assignedDocIds: undefined,
  assignedSopIds: undefined,
  assignedTemplateIds: undefined,
};

function clampInt(value: number, field: string, min: number, max: number) {
  if (!Number.isFinite(value)) {
    throw new ConvexError({ code: "BAD_REQUEST", message: `${field} is invalid` });
  }
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function clampLimit(value: number, field: string, bounds: { min: number; max: number }) {
  return clampInt(value, field, bounds.min, bounds.max);
}

export function cleanAuthorityList(input: string[] | undefined, field: string): string[] {
  const list = (input ?? [])
    .map((item) => cleanText(item, field, { max: DUTY_LIMITS.authorityItem }))
    .filter((item) => item.length > 0);
  if (list.length > DUTY_LIMITS.maxAuthorityItems) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: `Use at most ${DUTY_LIMITS.maxAuthorityItems} ${field.toLowerCase()} items`,
    });
  }
  return list;
}

export function cleanDuties(input: AgentDuty[] | undefined): AgentDuty[] {
  const list = input ?? [];
  if (list.length > DUTY_LIMITS.maxDuties) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: `Use at most ${DUTY_LIMITS.maxDuties} duties`,
    });
  }
  return list.map((duty) => {
    const steps = (duty.steps ?? []).slice(0, DUTY_LIMITS.maxStepsPerDuty).map((step) => ({
      title: cleanText(step.title, "Step title", { min: 1, max: DUTY_LIMITS.stepTitle }),
      text: cleanText(step.text, "Step detail", { max: DUTY_LIMITS.stepText }),
    }));
    const seen = new Set<string>();
    const channels = (duty.channels ?? [])
      .map((c) => cleanText(c, "Channel", { max: DUTY_LIMITS.channelLabel }))
      .filter((c) => {
        const key = c.toLowerCase();
        if (!c || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, DUTY_LIMITS.maxChannelsPerDuty);
    return {
      id: cleanText(duty.id, "Duty ID", { min: 1, max: 100 }),
      title: cleanText(duty.title, "Duty title", { min: 1, max: DUTY_LIMITS.title }),
      summary: cleanText(duty.summary ?? "", "Duty summary", { max: DUTY_LIMITS.summary }),
      triggerLabel: cleanText(duty.triggerLabel ?? "", "Duty trigger", {
        max: DUTY_LIMITS.triggerLabel,
      }),
      channels,
      steps,
      doneCriteria: cleanText(duty.doneCriteria ?? "", "Definition of done", {
        max: DUTY_LIMITS.doneCriteria,
      }),
      enabled: duty.enabled !== false,
      ...(duty.linkedTriggerId ? { linkedTriggerId: duty.linkedTriggerId } : {}),
    };
  });
}

export function cleanGuardrails(input: AgentGuardrail[] | undefined): AgentGuardrail[] {
  const list = input ?? [];
  if (list.length > GUARDRAIL_LIMITS.maxGuardrails) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: `Use at most ${GUARDRAIL_LIMITS.maxGuardrails} guardrails`,
    });
  }
  return list.map((g) => ({
    id: cleanText(g.id, "Guardrail ID", { min: 1, max: 100 }),
    name: cleanText(g.name, "Guardrail name", { min: 1, max: GUARDRAIL_LIMITS.name }),
    rule: cleanText(g.rule, "Guardrail rule", { min: 1, max: GUARDRAIL_LIMITS.rule }),
    enabled: g.enabled,
  }));
}

/**
 * Deduplicates and caps assigned Vault IDs while preserving `undefined`
 * (Inherit All Company Vault) as distinct from an explicit array (`[]` or `[...]`).
 */
export function cleanAssignedIds<T extends string>(
  input: T[] | undefined,
  max: number,
): T[] | undefined {
  if (input === undefined) return undefined;
  const seen = new Set<string>();
  const result: T[] = [];
  for (const id of input) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    result.push(id);
    if (result.length >= max) break;
  }
  return result;
}

export function resolveEffectiveSettings(
  config: Pick<AgentConfig, "model" | "maxRunsPerDay" | "maxStepsPerRun" | "useWorkspaceDefaults">,
  defaults: WorkspaceDefaults,
): { model: "lite" | "pro"; maxRunsPerDay: number; maxStepsPerRun: number } {
  if (config.useWorkspaceDefaults) {
    return {
      model: defaults.defaultModel,
      maxRunsPerDay: defaults.defaultMaxRunsPerDay,
      maxStepsPerRun: defaults.defaultMaxStepsPerRun,
    };
  }
  return {
    model: config.model,
    maxRunsPerDay: config.maxRunsPerDay,
    maxStepsPerRun: config.maxStepsPerRun,
  };
}

function cleanTraits(input: AgentTraits | undefined): AgentTraits {
  const traits = resolveTraits(input);
  const { score, maxCadenceTags, cadenceTagLength, textLength } = TRAIT_LIMITS;
  const seen = new Set<string>();
  const cadenceTags = traits.cadenceTags
    .map((t) => cleanText(t, "Cadence tag", { max: cadenceTagLength }))
    .filter((t) => {
      const key = t.toLowerCase();
      if (!t || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  if (cadenceTags.length > maxCadenceTags) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: `Use at most ${maxCadenceTags} cadence tags`,
    });
  }
  return {
    formality: clampInt(traits.formality, "Formality", score.min, score.max),
    assertiveness: clampInt(traits.assertiveness, "Assertiveness", score.min, score.max),
    empathy: clampInt(traits.empathy, "Empathy", score.min, score.max),
    cadenceTags,
    memory: cleanText(traits.memory, "Memory", { max: textLength }),
    knowledgeBoundaries: cleanText(traits.knowledgeBoundaries, "Knowledge boundaries", {
      max: textLength,
    }),
  };
}

/** Normalizes and validates agent config before it is stored. */
export function cleanConfig(config: AgentConfig): AgentConfig {
  const tags = [
    ...new Set(
      config.tags
        .map((t) => t.trim().toLowerCase())
        .filter((t) => t.length > 0),
    ),
  ];
  if (tags.length > CONFIG_LIMITS.maxTags) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: `Use at most ${CONFIG_LIMITS.maxTags} tags`,
    });
  }
  tags.forEach((t) =>
    cleanText(t, "Tag", { max: CONFIG_LIMITS.tagLength }),
  );

  const starterPrompts = config.starterPrompts
    .map((p) => cleanText(p, "Starter prompt", { max: CONFIG_LIMITS.starterPromptLength }))
    .filter((p) => p.length > 0);
  if (starterPrompts.length > CONFIG_LIMITS.maxStarterPrompts) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: `Use at most ${CONFIG_LIMITS.maxStarterPrompts} starter prompts`,
    });
  }

  const { runsPerDay, stepsPerRun } = CONFIG_LIMITS;
  const assignedDocIds = cleanAssignedIds(
    config.assignedDocIds,
    VAULT_ASSIGNMENT_LIMITS.maxDocs,
  );
  const assignedSopIds = cleanAssignedIds(
    config.assignedSopIds,
    VAULT_ASSIGNMENT_LIMITS.maxSops,
  );
  const assignedTemplateIds = cleanAssignedIds(
    config.assignedTemplateIds,
    VAULT_ASSIGNMENT_LIMITS.maxTemplates,
  );
  return {
    description: cleanText(config.description, "Description", {
      max: CONFIG_LIMITS.description,
    }),
    instructions: cleanText(config.instructions, "Instructions", {
      max: CONFIG_LIMITS.instructions,
    }),
    model: config.model,
    tags,
    starterPrompts,
    enabled: config.enabled,
    maxRunsPerDay: clampInt(config.maxRunsPerDay, "Runs per day", runsPerDay.min, runsPerDay.max),
    maxStepsPerRun: clampInt(config.maxStepsPerRun, "Steps per run", stepsPerRun.min, stepsPerRun.max),
    useWorkspaceDefaults: config.useWorkspaceDefaults ?? false,
    roleTitle: cleanText(config.roleTitle ?? "", "Role title", { max: DUTY_LIMITS.roleTitle }),
    outcome: cleanText(config.outcome ?? "", "Outcome", { max: CONFIG_LIMITS.outcome }),
    handoffOwner: cleanText(config.handoffOwner ?? "", "Handoff owner", {
      max: CONFIG_LIMITS.handoffOwner,
    }),
    ...(config.managerUserId !== undefined ? { managerUserId: config.managerUserId } : {}),
    duties: cleanDuties(config.duties),
    canDoAlone: cleanAuthorityList(config.canDoAlone, "Can decide alone"),
    escalateWhen: cleanAuthorityList(config.escalateWhen, "Escalation rule"),
    traits: cleanTraits(config.traits),
    skills: cleanSkills(config.skills),
    integrations: cleanIntegrations(config.integrations),
    guardrails: cleanGuardrails(config.guardrails),
    ...(assignedDocIds !== undefined ? { assignedDocIds } : {}),
    ...(assignedSopIds !== undefined ? { assignedSopIds } : {}),
    ...(assignedTemplateIds !== undefined ? { assignedTemplateIds } : {}),
  };
}

export function sameConfig(a: AgentConfig, b: AgentConfig): boolean {
  // Missing optional fields (older agents) count as the defaults so they are not reported as changed.
  const normalize = (c: AgentConfig): AgentConfig => ({
    ...c,
    useWorkspaceDefaults: c.useWorkspaceDefaults ?? false,
    roleTitle: c.roleTitle ?? "",
    outcome: c.outcome ?? "",
    handoffOwner: c.handoffOwner ?? "",
    managerUserId: c.managerUserId ?? undefined,
    duties: c.duties ?? [],
    canDoAlone: c.canDoAlone ?? [],
    escalateWhen: c.escalateWhen ?? [],
    traits: resolveTraits(c.traits),
    skills: c.skills ?? [],
    integrations: c.integrations ?? [],
    guardrails: c.guardrails ?? [],
    // Preserve `undefined` (Inherit All) vs explicit array (`[]` or `[...]`).
    assignedDocIds: c.assignedDocIds,
    assignedSopIds: c.assignedSopIds,
    assignedTemplateIds: c.assignedTemplateIds,
  });
  const left = normalize(a);
  const right = normalize(b);
  return (Object.keys(DEFAULT_CONFIG) as (keyof AgentConfig)[]).every(
    (key) => JSON.stringify(left[key]) === JSON.stringify(right[key]),
  );
}

export function pickConfig(source: AgentConfig): AgentConfig {
  return {
    description: source.description,
    instructions: source.instructions,
    model: source.model,
    tags: source.tags,
    starterPrompts: source.starterPrompts,
    enabled: source.enabled,
    maxRunsPerDay: source.maxRunsPerDay,
    maxStepsPerRun: source.maxStepsPerRun,
    useWorkspaceDefaults: source.useWorkspaceDefaults ?? false,
    roleTitle: source.roleTitle,
    outcome: source.outcome,
    handoffOwner: source.handoffOwner,
    ...(source.managerUserId !== undefined ? { managerUserId: source.managerUserId } : {}),
    duties: source.duties,
    canDoAlone: source.canDoAlone,
    escalateWhen: source.escalateWhen,
    traits: source.traits,
    skills: source.skills,
    integrations: source.integrations,
    guardrails: source.guardrails,
    ...(source.assignedDocIds !== undefined ? { assignedDocIds: source.assignedDocIds } : {}),
    ...(source.assignedSopIds !== undefined ? { assignedSopIds: source.assignedSopIds } : {}),
    ...(source.assignedTemplateIds !== undefined
      ? { assignedTemplateIds: source.assignedTemplateIds }
      : {}),
  };
}
