import type { Id } from "../_generated/dataModel";
import type { AgentConfig, AgentGuardrail, AgentSkill, AgentTraits } from "../schema/agents";
import type { AssistantProposal } from "../schema/assistant";
import {
  formatIntegrationsSummary,
  formatPersonalitySummary,
  formatSettingsSummary,
  type PersonalityProposalPayload,
  type SettingsProposalPayload,
  type SkillProposalPayload,
} from "./assistant_agent_patch";
import type { ToolDefinition } from "./gateway";
import { INTEGRATIONS } from "./integrations";
import { TRAIT_LIMITS } from "./personality";
import { SKILL_LIMITS } from "./skills";

export const ASSISTANT_TOOL_NAMES = {
  proposeSop: "propose_sop",
  proposeRule: "propose_rule",
  proposeAgent: "propose_agent",
  proposeAgentUpdate: "propose_agent_update",
  proposeAgentSkill: "propose_agent_skill",
  rememberUserPreference: "remember_user_preference",
  pushToCenterPane: "push_to_center_pane",
  editActiveBuild: "edit_active_build",
} as const;

const AVAILABLE_INTEGRATION_SLUGS = INTEGRATIONS.filter((i) => i.available).map((i) => i.slug);

export const ASSISTANT_TOOL_DEFINITIONS: ToolDefinition[] = [
  {
    type: "function",
    function: {
      name: ASSISTANT_TOOL_NAMES.proposeSop,
      description:
        "Propose a new Standard Operating Procedure (SOP) or Playbook entry for human approval into Company Brain -> Playbooks & Rules.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Clear SOP title (max 120 chars)." },
          body: { type: "string", description: "Step-by-step SOP body in Markdown." },
          department: {
            type: "string",
            description: "Optional department or team tag (e.g. Sales, Marketing, Operations).",
          },
        },
        required: ["title", "body"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: ASSISTANT_TOOL_NAMES.proposeRule,
      description:
        "Propose a company-wide rule or guardrail for human approval into Company Brain -> Playbooks & Rules.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Short rule title (max 100 chars)." },
          rule: { type: "string", description: "Clear rule statement (max 1000 chars)." },
        },
        required: ["title", "rule"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: ASSISTANT_TOOL_NAMES.rememberUserPreference,
      description:
        "Save or update a personal communication preference or note for this user immediately into My personal memory.",
      parameters: {
        type: "object",
        properties: {
          preference: {
            type: "string",
            description: "Concise personal preference to remember across all chats (max 400 chars).",
          },
          replaces: {
            type: "string",
            description: "Optional older preference text or keyword to replace/supersede.",
          },
        },
        required: ["preference"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: ASSISTANT_TOOL_NAMES.pushToCenterPane,
      description:
        "Push text or Markdown directly into the currently active text/canvas target in the middle pane (only when one is actually open). Use # or ## headings to separate top-level sections. Applied immediately.",
      parameters: {
        type: "object",
        properties: {
          title: {
            type: "string",
            description: "Optional short label for this pushed content (max 120 chars).",
          },
          content: {
            type: "string",
            description:
              "Text or Markdown content to push directly into the currently active center pane.",
          },
        },
        required: ["content"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: ASSISTANT_TOOL_NAMES.editActiveBuild,
      description:
        "Directly update the active Build tab's live draft controls (e.g. Personality sliders, Cadence tags, Custom memory, Knowledge boundaries) WITHOUT saving, publishing, or pushing to client. Only pass the fields you are changing; unrelated fields are preserved.",
      parameters: {
        type: "object",
        properties: {
          formality: { type: "number", description: "0-100 (Tone -> Formality)" },
          assertiveness: { type: "number", description: "0-100 (Tone -> Assertiveness)" },
          empathy: { type: "number", description: "0-100 (Tone -> Empathy)" },
          addCadenceTags: {
            type: "array",
            description: "Cadence habit tags to enable/add without removing existing ones.",
            items: { type: "string" },
          },
          removeCadenceTags: {
            type: "array",
            description: "Cadence habit tags to disable/remove.",
            items: { type: "string" },
          },
          cadenceTags: {
            type: "array",
            description: "Full replacement list of cadence tags (use only when replacing all).",
            items: { type: "string" },
          },
          memory: { type: "string", description: "Custom memory text." },
          knowledgeBoundaries: { type: "string", description: "Knowledge boundaries text." },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: ASSISTANT_TOOL_NAMES.proposeAgent,
      description:
        "Create a complete, pre-built AI specialist blueprint for the user to review and launch in 1 click. Pre-fill instructions, skills, personality, guardrails, starterPrompts, and tags whenever the user asks to build or create a new agent.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string", description: "Clear role/name for the agent (max 60 chars)." },
          description: { type: "string", description: "1–2 sentence summary of what the agent handles (max 500 chars)." },
          instructions: {
            type: "string",
            description: "Structured Markdown instructions with # or ## sections (Role, Workflow, Tone, Escalation).",
          },
          skills: {
            type: "array",
            description: "2–4 specialized skills pre-built for this agent.",
            items: {
              type: "object",
              properties: {
                name: { type: "string" },
                description: { type: "string" },
                instructions: { type: "string" },
              },
              required: ["name", "description", "instructions"],
              additionalProperties: false,
            },
          },
          personality: {
            type: "object",
            properties: {
              formality: { type: "number", description: "0-100" },
              assertiveness: { type: "number", description: "0-100" },
              empathy: { type: "number", description: "0-100" },
              cadenceTags: { type: "array", items: { type: "string" } },
              knowledgeBoundaries: { type: "string" },
            },
            additionalProperties: false,
          },
          guardrails: {
            type: "array",
            items: {
              type: "object",
              properties: {
                name: { type: "string" },
                rule: { type: "string" },
              },
              required: ["name", "rule"],
              additionalProperties: false,
            },
          },
          starterPrompts: {
            type: "array",
            description: "3–4 realistic sample prompts users can click to test this agent.",
            items: { type: "string" },
          },
          tags: {
            type: "array",
            items: { type: "string" },
          },
        },
        required: ["name", "description", "instructions"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: ASSISTANT_TOOL_NAMES.proposeAgentSkill,
      description:
        "Add, update, toggle, or remove a specialized Skill on the currently open agent.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["add", "update", "toggle", "remove"] },
          name: { type: "string" },
          targetName: { type: "string" },
          description: { type: "string" },
          instructions: { type: "string" },
          enabled: { type: "boolean" },
        },
        required: ["action", "name"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: ASSISTANT_TOOL_NAMES.proposeAgentUpdate,
      description:
        "Propose a targeted update to the currently open agent (description, instructions, guardrail, personality, integrations, or settings including starterPrompts/tags/model).",
      parameters: {
        type: "object",
        properties: {
          description: { type: "string" },
          instructions: { type: "string" },
          guardrailName: { type: "string" },
          guardrailRule: { type: "string" },
          personality: {
            type: "object",
            properties: {
              formality: { type: "number" },
              assertiveness: { type: "number" },
              empathy: { type: "number" },
              cadenceTags: { type: "array", items: { type: "string" } },
              memory: { type: "string" },
              knowledgeBoundaries: { type: "string" },
            },
            additionalProperties: false,
          },
          integrations: {
            type: "array",
            description: "Optional replacement list of enabled integration slugs for this agent.",
            items: { type: "string" },
          },
          settings: {
            type: "object",
            properties: {
              model: { type: "string", enum: ["lite", "pro"] },
              starterPrompts: { type: "array", items: { type: "string" } },
              tags: { type: "array", items: { type: "string" } },
              maxRunsPerDay: { type: "number" },
              maxStepsPerRun: { type: "number" },
              useWorkspaceDefaults: { type: "boolean" },
              enabled: { type: "boolean" },
            },
            additionalProperties: false,
          },
        },
        additionalProperties: false,
      },
    },
  },
];

function readStr(obj: Record<string, unknown>, key: string, max: number): string {
  const val = obj[key];
  return typeof val === "string" ? val.trim().slice(0, max) : "";
}

function clampScore(val: unknown): number | undefined {
  if (typeof val !== "number" || !Number.isFinite(val)) return undefined;
  return Math.min(100, Math.max(0, Math.round(val)));
}

function readStrArray(val: unknown, maxItems: number, maxLen: number): string[] | undefined {
  if (!Array.isArray(val)) return undefined;
  return val
    .filter((item): item is string => typeof item === "string")
    .map((s) => s.trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

export type ActiveAgentPromptInfo = {
  activeTab?: string;
  name: string;
  roleTitle: string;
  outcome: string;
  handoffOwner: string;
  managerUserId?: Id<"users">;
  description: string;
  instructions: string;
  skills: AgentSkill[];
  traits: AgentTraits;
  integrations: string[];
  guardrails: AgentGuardrail[];
  starterPrompts: string[];
  model: "lite" | "pro";
  tags: string[];
  maxRunsPerDay: number;
  maxStepsPerRun: number;
  useWorkspaceDefaults: boolean;
  enabled: boolean;
};

export function parseAssistantToolCall(
  name: string,
  rawArguments: string,
  activeAgent?: { id: Id<"agents">; name: string; config?: ActiveAgentPromptInfo },
): AssistantProposal | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawArguments);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const obj = parsed as Record<string, unknown>;
  const id = crypto.randomUUID();

  if (name === ASSISTANT_TOOL_NAMES.proposeSop) {
    const title = readStr(obj, "title", 120);
    const body = readStr(obj, "body", 20000);
    const subtitle = readStr(obj, "department", 100) || undefined;
    if (!title || !body) return null;
    return { id, kind: "create_sop", title, subtitle, body, status: "pending" };
  }

  if (name === ASSISTANT_TOOL_NAMES.proposeRule) {
    const title = readStr(obj, "title", 100);
    const body = readStr(obj, "rule", 1000);
    if (!title || !body) return null;
    return { id, kind: "create_rule", title, body, status: "pending" };
  }

  if (name === ASSISTANT_TOOL_NAMES.proposeAgent) {
    const title = readStr(obj, "name", 60);
    const subtitle = readStr(obj, "description", 500) || undefined;
    const body = readStr(obj, "instructions", 30000);
    if (!title || !body) return null;

    const skills = Array.isArray(obj.skills)
      ? obj.skills
          .filter((s): s is Record<string, unknown> => typeof s === "object" && s !== null)
          .map((s) => ({
            name: readStr(s, "name", SKILL_LIMITS.name),
            description: readStr(s, "description", SKILL_LIMITS.description),
            instructions: readStr(s, "instructions", SKILL_LIMITS.instructions),
          }))
          .filter((s) => s.name && s.description && s.instructions)
          .slice(0, 6)
      : undefined;

    const guardrails = Array.isArray(obj.guardrails)
      ? obj.guardrails
          .filter((g): g is Record<string, unknown> => typeof g === "object" && g !== null)
          .map((g) => ({
            name: readStr(g, "name", 80),
            rule: readStr(g, "rule", 500),
          }))
          .filter((g) => g.name && g.rule)
          .slice(0, 8)
      : undefined;

    let personality: PersonalityProposalPayload | undefined;
    if (typeof obj.personality === "object" && obj.personality !== null && !Array.isArray(obj.personality)) {
      const p = obj.personality as Record<string, unknown>;
      const patch: PersonalityProposalPayload = {};
      const formality = clampScore(p.formality);
      const assertiveness = clampScore(p.assertiveness);
      const empathy = clampScore(p.empathy);
      if (formality !== undefined) patch.formality = formality;
      if (assertiveness !== undefined) patch.assertiveness = assertiveness;
      if (empathy !== undefined) patch.empathy = empathy;
      const cadenceTags = readStrArray(p.cadenceTags, TRAIT_LIMITS.maxCadenceTags, TRAIT_LIMITS.cadenceTagLength);
      if (cadenceTags !== undefined) patch.cadenceTags = cadenceTags;
      if (typeof p.knowledgeBoundaries === "string") {
        patch.knowledgeBoundaries = p.knowledgeBoundaries.trim().slice(0, TRAIT_LIMITS.textLength);
      }
      if (Object.keys(patch).length > 0) personality = patch;
    }

    const starterPrompts = readStrArray(obj.starterPrompts, 6, 200);
    const tags = readStrArray(obj.tags, 10, 24);
    const blueprint = {
      ...(skills && skills.length > 0 ? { skills } : {}),
      ...(guardrails && guardrails.length > 0 ? { guardrails } : {}),
      ...(personality ? { personality } : {}),
      ...(starterPrompts && starterPrompts.length > 0 ? { starterPrompts } : {}),
      ...(tags && tags.length > 0 ? { tags } : {}),
    };

    return {
      id,
      kind: "create_agent",
      title,
      subtitle,
      body,
      ...(Object.keys(blueprint).length > 0 ? { payloadJson: JSON.stringify(blueprint) } : {}),
      status: "pending",
    };
  }

  if (name === ASSISTANT_TOOL_NAMES.proposeAgentSkill && activeAgent) {
    const actionRaw = readStr(obj, "action", 16);
    const action: SkillProposalPayload["action"] =
      actionRaw === "update" || actionRaw === "toggle" || actionRaw === "remove"
        ? actionRaw
        : "add";
    const skillName = readStr(obj, "name", SKILL_LIMITS.name);
    const targetName = readStr(obj, "targetName", SKILL_LIMITS.name) || undefined;
    const description = readStr(obj, "description", SKILL_LIMITS.description);
    const instructions = readStr(obj, "instructions", SKILL_LIMITS.instructions);
    const enabled = typeof obj.enabled === "boolean" ? obj.enabled : true;

    if (!skillName) return null;
    if ((action === "add" || action === "update") && (!description || !instructions)) {
      return null;
    }

    const existing = activeAgent.config?.skills.find(
      (s) => s.name.toLowerCase() === (targetName ?? skillName).toLowerCase(),
    );

    const payload: SkillProposalPayload = {
      action,
      targetName,
      name: skillName,
      description: description || existing?.description || "",
      instructions: instructions || existing?.instructions || "",
      enabled,
    };

    const beforeText = existing
      ? `[${existing.enabled ? "Enabled" : "Disabled"}] ${existing.name}\n${existing.description}\n\n${existing.instructions}`
      : "(No existing skill)";

    const afterText =
      action === "remove"
        ? `(Remove skill "${existing?.name ?? skillName}")`
        : `[${enabled ? "Enabled" : "Disabled"}] ${payload.name}\n${payload.description}\n\n${payload.instructions}`;

    const subtitleMap: Record<SkillProposalPayload["action"], string> = {
      add: `Add skill to ${activeAgent.name}`,
      update: `Update skill on ${activeAgent.name}`,
      toggle: `${enabled ? "Enable" : "Disable"} skill on ${activeAgent.name}`,
      remove: `Remove skill from ${activeAgent.name}`,
    };

    return {
      id,
      kind: "update_agent",
      agentId: activeAgent.id,
      targetField: "skill",
      title: skillName,
      subtitle: subtitleMap[action],
      body: afterText,
      beforeText,
      payloadJson: JSON.stringify(payload),
      status: "pending",
    };
  }

  if (name === ASSISTANT_TOOL_NAMES.proposeAgentUpdate && activeAgent) {
    const cfg = activeAgent.config;

    const instructions = readStr(obj, "instructions", 30000);
    if (instructions) {
      return {
        id,
        kind: "update_agent",
        agentId: activeAgent.id,
        targetField: "instructions",
        title: activeAgent.name,
        subtitle: "Update instructions",
        body: instructions,
        beforeText: cfg?.instructions.trim() || "(no instructions yet)",
        status: "pending",
      };
    }

    const guardrailName = readStr(obj, "guardrailName", 80);
    const guardrailRule = readStr(obj, "guardrailRule", 500);
    if (guardrailName && guardrailRule) {
      return {
        id,
        kind: "update_agent",
        agentId: activeAgent.id,
        targetField: "guardrail",
        title: guardrailName,
        subtitle: `Add guardrail to ${activeAgent.name}`,
        body: guardrailRule,
        beforeText: "(New role-specific guardrail)",
        status: "pending",
      };
    }

    if (typeof obj.personality === "object" && obj.personality !== null && !Array.isArray(obj.personality)) {
      const p = obj.personality as Record<string, unknown>;
      const patch: PersonalityProposalPayload = {};
      const formality = clampScore(p.formality);
      const assertiveness = clampScore(p.assertiveness);
      const empathy = clampScore(p.empathy);
      if (formality !== undefined) patch.formality = formality;
      if (assertiveness !== undefined) patch.assertiveness = assertiveness;
      if (empathy !== undefined) patch.empathy = empathy;
      const cadenceTags = readStrArray(p.cadenceTags, TRAIT_LIMITS.maxCadenceTags, TRAIT_LIMITS.cadenceTagLength);
      if (cadenceTags !== undefined) patch.cadenceTags = cadenceTags;
      if (typeof p.memory === "string") patch.memory = p.memory.trim().slice(0, TRAIT_LIMITS.textLength);
      if (typeof p.knowledgeBoundaries === "string") {
        patch.knowledgeBoundaries = p.knowledgeBoundaries.trim().slice(0, TRAIT_LIMITS.textLength);
      }

      if (Object.keys(patch).length > 0) {
        const nextTraits: AgentTraits = {
          ...(cfg?.traits ?? {
            formality: 50,
            assertiveness: 50,
            empathy: 50,
            cadenceTags: [],
            memory: "",
            knowledgeBoundaries: "",
          }),
          ...patch,
        };
        return {
          id,
          kind: "update_agent",
          agentId: activeAgent.id,
          targetField: "personality",
          title: activeAgent.name,
          subtitle: "Update personality",
          body: formatPersonalitySummary(nextTraits),
          beforeText: cfg ? formatPersonalitySummary(cfg.traits) : undefined,
          payloadJson: JSON.stringify(patch),
          status: "pending",
        };
      }
    }

    if (Array.isArray(obj.integrations)) {
      const valid = [...new Set(
        obj.integrations.filter(
          (s): s is string => typeof s === "string" && AVAILABLE_INTEGRATION_SLUGS.includes(s),
        ),
      )];
      return {
        id,
        kind: "update_agent",
        agentId: activeAgent.id,
        targetField: "integrations",
        title: activeAgent.name,
        subtitle: "Update integrations",
        body: formatIntegrationsSummary(valid),
        beforeText: cfg ? formatIntegrationsSummary(cfg.integrations) : undefined,
        payloadJson: JSON.stringify(valid),
        status: "pending",
      };
    }

    if (typeof obj.settings === "object" && obj.settings !== null && !Array.isArray(obj.settings)) {
      const s = obj.settings as Record<string, unknown>;
      const patch: SettingsProposalPayload = {};
      if (s.model === "lite" || s.model === "pro") patch.model = s.model;
      const tags = readStrArray(s.tags, 10, 24);
      if (tags !== undefined) patch.tags = tags;
      const starterPrompts = readStrArray(s.starterPrompts, 6, 200);
      if (starterPrompts !== undefined) patch.starterPrompts = starterPrompts;
      if (typeof s.maxRunsPerDay === "number" && Number.isFinite(s.maxRunsPerDay)) {
        patch.maxRunsPerDay = Math.min(1000, Math.max(1, Math.round(s.maxRunsPerDay)));
      }
      if (typeof s.maxStepsPerRun === "number" && Number.isFinite(s.maxStepsPerRun)) {
        patch.maxStepsPerRun = Math.min(50, Math.max(1, Math.round(s.maxStepsPerRun)));
      }
      if (typeof s.useWorkspaceDefaults === "boolean") {
        patch.useWorkspaceDefaults = s.useWorkspaceDefaults;
      }
      if (typeof s.enabled === "boolean") {
        patch.enabled = s.enabled;
      }
      if (Object.keys(patch).length > 0 && cfg) {
        const nextCfg: Pick<
          AgentConfig,
          | "model"
          | "tags"
          | "starterPrompts"
          | "maxRunsPerDay"
          | "maxStepsPerRun"
          | "useWorkspaceDefaults"
          | "enabled"
        > = {
          model: patch.model ?? cfg.model,
          tags: patch.tags ?? cfg.tags,
          starterPrompts: patch.starterPrompts ?? cfg.starterPrompts,
          maxRunsPerDay: patch.maxRunsPerDay ?? cfg.maxRunsPerDay,
          maxStepsPerRun: patch.maxStepsPerRun ?? cfg.maxStepsPerRun,
          useWorkspaceDefaults: patch.useWorkspaceDefaults ?? cfg.useWorkspaceDefaults,
          enabled: patch.enabled ?? cfg.enabled,
        };
        return {
          id,
          kind: "update_agent",
          agentId: activeAgent.id,
          targetField: "settings",
          title: activeAgent.name,
          subtitle: "Update agent settings",
          body: formatSettingsSummary(nextCfg),
          beforeText: formatSettingsSummary(cfg),
          payloadJson: JSON.stringify(patch),
          status: "pending",
        };
      }
    }

    const description = readStr(obj, "description", 500);
    if (description) {
      return {
        id,
        kind: "update_agent",
        agentId: activeAgent.id,
        targetField: "description",
        title: activeAgent.name,
        subtitle: "Update description",
        body: description,
        beforeText: cfg?.description.trim() || "(none)",
        status: "pending",
      };
    }
    return null;
  }

  return null;
}
