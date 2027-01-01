import { internal } from "../../_generated/api";
import type { Doc, Id } from "../../_generated/dataModel";
import { ALLOWED_SCHEDULE_PRESETS } from "../agent_creator";
import type {
  RoomRunBoardContext,
  RoomToolDispatchResult,
  RoomToolHandlerContext,
} from "./types";

export function isSafeUserIdString(raw: string): boolean {
  const trimmed = raw.trim();
  return trimmed.length > 0 && trimmed.length <= 128 && /^[a-zA-Z0-9_;-]+$/.test(trimmed);
}

export function resolveTargetAgentId(
  boardContext: RoomRunBoardContext,
  candidate: unknown,
): Id<"agents"> | null {
  if (typeof candidate === "string" && candidate.trim()) {
    return candidate.trim() as Id<"agents">;
  }
  if (boardContext.instructionAgentId) {
    return boardContext.instructionAgentId;
  }
  const m = boardContext.pagePath?.match(/\/agents\/([^/?#]+)/);
  return m?.[1] ? (m[1] as Id<"agents">) : null;
}

export async function handleAgentCrudTool(
  toolCtx: RoomToolHandlerContext,
  name: string,
  rawArguments: string,
): Promise<RoomToolDispatchResult> {
  const { ctx, messageId, boardContext, emitToolProgress } = toolCtx;

  if (name === "list_workspace_agents" && boardContext.workspaceId) {
    await emitToolProgress("Listing workspace agents...");
    const agents = await ctx.runQuery(internal.room_runs.listWorkspaceAgentsInternal, {
      workspaceId: boardContext.workspaceId,
    });
    return JSON.stringify({ agents });
  }

  if (name === "read_workspace_agent" && boardContext.workspaceId) {
    let parsed: { agentId?: unknown };
    try {
      parsed = JSON.parse(rawArguments) as { agentId?: unknown };
    } catch {
      return "Invalid JSON arguments for read_workspace_agent.";
    }
    const rawId = typeof parsed.agentId === "string" ? parsed.agentId.trim() : "";
    if (!rawId) return "Provide a valid agentId.";
    await emitToolProgress("Reading agent instructions...");
    try {
      const agent = await ctx.runQuery(internal.room_runs.readWorkspaceAgentInternal, {
        workspaceId: boardContext.workspaceId,
        agentId: rawId as Doc<"agents">["_id"],
      });
      await emitToolProgress(`Reading ${agent.name} instructions...`);
      const rawInstr = agent.instructions ?? "";
      const maxInstrChars = 8_000;
      return JSON.stringify({
        ...agent,
        instructions: rawInstr.slice(0, maxInstrChars),
        instructionsLength: rawInstr.length,
        instructionsTruncated: rawInstr.length > maxInstrChars,
        dataSource: "saved_database_record",
        note: "This reflects the last SAVED record in the database. If this agent is currently open on screen with live/unsaved draft edits, prefer Current Open Agent Live Instructions and visible page text.",
      });
    } catch {
      return "Agent not found or does not belong to this workspace.";
    }
  }

  if (
    name === "create_workspace_agent" &&
    boardContext.workspaceId &&
    boardContext.actingUserId
  ) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments) as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for create_workspace_agent.";
    }
    const agentName = typeof parsed.name === "string" ? parsed.name.trim() : "";
    const description = typeof parsed.description === "string" ? parsed.description.trim() : "";
    const instructions = typeof parsed.instructions === "string" ? parsed.instructions.trim() : "";
    const whatWhenSummary =
      typeof parsed.whatWhenSummary === "string"
        ? parsed.whatWhenSummary.trim()
        : description || instructions;
    if (!agentName || !instructions) {
      return "Both 'name' and 'instructions' are required to create an agent.";
    }
    await emitToolProgress(`Hiring and configuring ${agentName}...`);
    const rawIntegrations = Array.isArray(parsed.integrations)
      ? parsed.integrations.filter((x): x is string => typeof x === "string")
      : [];
    const mergedIntegrations = rawIntegrations.length > 0 ? rawIntegrations : ["web"];
    const rawTraits =
      parsed.traits && typeof parsed.traits === "object"
        ? (parsed.traits as Record<string, unknown>)
        : {};
    const clampTrait = (val: unknown, fallback: number) =>
      typeof val === "number" && Number.isFinite(val)
        ? Math.min(100, Math.max(0, Math.round(val)))
        : fallback;
    const rawTrg =
      parsed.recommendedTrigger && typeof parsed.recommendedTrigger === "object"
        ? (parsed.recommendedTrigger as Record<string, unknown>)
        : null;
    const trgKind: "scheduled" | "webhook" | "app" | null =
      rawTrg?.kind === "scheduled" || rawTrg?.kind === "webhook" || rawTrg?.kind === "app"
        ? rawTrg.kind
        : null;
    const trgPreset =
      typeof rawTrg?.schedulePreset === "string" &&
      (ALLOWED_SCHEDULE_PRESETS as readonly string[]).includes(rawTrg.schedulePreset.trim())
        ? rawTrg.schedulePreset.trim()
        : undefined;
    const recommendedTrigger =
      rawTrg && rawTrg.enabled === true && trgKind
        ? {
            enabled: true,
            kind: trgKind,
            slug:
              typeof rawTrg.slug === "string" && rawTrg.slug.trim()
                ? rawTrg.slug.trim()
                : trgKind === "scheduled"
                  ? "scheduled"
                  : "webhook",
            name:
              typeof rawTrg.name === "string" && rawTrg.name.trim()
                ? rawTrg.name.trim()
                : "Automated Run",
            summary:
              typeof rawTrg.summary === "string" && rawTrg.summary.trim()
                ? rawTrg.summary.trim()
                : "Configured automatically by GIA",
            ...(trgPreset ? { schedulePreset: trgPreset } : {}),
            ...(typeof rawTrg.eventType === "string" && rawTrg.eventType.trim()
              ? { eventType: rawTrg.eventType.trim() }
              : {}),
            message:
              typeof rawTrg.message === "string" && rawTrg.message.trim()
                ? rawTrg.message.trim()
                : instructions.slice(0, 400),
            safetyMode: "approval" as const,
          }
        : null;
    let managerUserIdArg: Id<"users"> | undefined;
    if (parsed.managerUserId !== undefined && parsed.managerUserId !== null) {
      if (typeof parsed.managerUserId !== "string") {
        return "Invalid managerUserId. Use a valid workspace member userId.";
      }
      const trimmedManagerId = parsed.managerUserId.trim();
      if (trimmedManagerId) {
        if (!isSafeUserIdString(trimmedManagerId)) {
          return "Invalid managerUserId. Use a valid workspace member userId.";
        }
        managerUserIdArg = trimmedManagerId as Id<"users">;
      }
    }
    try {
      const res = await ctx.runMutation(internal.agent_wizard.createAgentFromChatInternal, {
        workspaceId: boardContext.workspaceId,
        actingUserId: boardContext.actingUserId,
        whatWhenText: whatWhenSummary,
        ...(typeof parsed.roleTitle === "string" && parsed.roleTitle.trim()
          ? { roleTitle: parsed.roleTitle.trim() }
          : {}),
        ...(typeof parsed.outcome === "string" && parsed.outcome.trim()
          ? { outcome: parsed.outcome.trim() }
          : {}),
        ...(typeof parsed.handoffOwner === "string" && parsed.handoffOwner.trim()
          ? { handoffOwner: parsed.handoffOwner.trim() }
          : {}),
        ...(managerUserIdArg ? { managerUserId: managerUserIdArg } : {}),
        ...(typeof parsed.enabled === "boolean" ? { enabled: parsed.enabled } : {}),
        ...(Array.isArray(parsed.canDoAlone)
          ? {
              canDoAlone: parsed.canDoAlone.filter(
                (s): s is string => typeof s === "string" && Boolean(s.trim()),
              ),
            }
          : {}),
        ...(Array.isArray(parsed.escalateWhen)
          ? {
              escalateWhen: parsed.escalateWhen.filter(
                (s): s is string => typeof s === "string" && Boolean(s.trim()),
              ),
            }
          : {}),
        ...(typeof parsed.extraRules === "string" && parsed.extraRules.trim()
          ? { extraRuleText: parsed.extraRules.trim() }
          : {}),
        autoActivateChannels: parsed.autoActivateChannels !== false,
        ...(Array.isArray(parsed.assignedDocIds)
          ? {
              assignedDocIds: parsed.assignedDocIds
                .filter((s): s is string => typeof s === "string" && Boolean(s.trim()))
                .map((s) => s.trim() as Id<"knowledgeDocs">),
            }
          : {}),
        ...(Array.isArray(parsed.assignedSopIds)
          ? {
              assignedSopIds: parsed.assignedSopIds
                .filter((s): s is string => typeof s === "string" && Boolean(s.trim()))
                .map((s) => s.trim() as Id<"sops">),
            }
          : {}),
        ...(Array.isArray(parsed.assignedTemplateIds)
          ? {
              assignedTemplateIds: parsed.assignedTemplateIds
                .filter((s): s is string => typeof s === "string" && Boolean(s.trim()))
                .map((s) => s.trim() as Id<"companyDocTemplates">),
            }
          : {}),
        ...(Array.isArray(parsed.skills)
          ? {
              skills: parsed.skills
                .filter((s): s is Record<string, unknown> => Boolean(s) && typeof s === "object")
                .map((s) => ({
                  name: String(s.name ?? "Skill").trim(),
                  description: String(s.description ?? "").trim() || "Custom workflow skill",
                  ...(typeof s.instructions === "string"
                    ? { instructions: s.instructions.trim() }
                    : {}),
                })),
            }
          : {}),
        blueprint: {
          name: agentName,
          description: description || `Specialist handling: ${whatWhenSummary.slice(0, 140)}`,
          instructions,
          starterPrompts: Array.isArray(parsed.starterPrompts)
            ? parsed.starterPrompts
                .filter((s): s is string => typeof s === "string" && Boolean(s.trim()))
                .slice(0, 6)
            : ["Summarize how you can help me today."],
          tags: Array.isArray(parsed.tags)
            ? parsed.tags
                .filter((s): s is string => typeof s === "string" && Boolean(s.trim()))
                .slice(0, 8)
            : [],
          traits: {
            formality: clampTrait(rawTraits.formality, 52),
            assertiveness: clampTrait(rawTraits.assertiveness, 58),
            empathy: clampTrait(rawTraits.empathy, 62),
            cadenceTags: Array.isArray(rawTraits.cadenceTags)
              ? rawTraits.cadenceTags
                  .filter((s): s is string => typeof s === "string")
                  .slice(0, 6)
              : ["Leads with a summary", "Uses plain language"],
          },
          integrations: mergedIntegrations.length > 0 ? mergedIntegrations : ["web"],
          guardrails: Array.isArray(parsed.guardrails)
            ? parsed.guardrails
                .filter((g): g is Record<string, unknown> => Boolean(g) && typeof g === "object")
                .map((g) => ({
                  name: String(g.name ?? "Safety Rule").trim(),
                  rule: String(g.rule ?? "").trim(),
                }))
                .filter((g) => Boolean(g.rule))
            : [],
          recommendedTrigger,
          rationale: "Set up and saved automatically by GIA.",
        },
      });
      await ctx.runMutation(internal.rooms.setWorkspaceNavDirective, {
        messageId,
        page: "agent_studio",
        route: res.route,
        label: res.agentName,
      });
      const statusSummary = res.enabled
        ? "Status: Active."
        : `Status: Paused (default for review — test in Try ${res.agentName}, then flip Active when ready).`;
      const droppedNote =
        res.droppedIntegrations.length > 0
          ? `\nDropped unsupported integrations: ${res.droppedIntegrations.join(", ")}.`
          : "";
      return `CREATED AND SAVED agent "${res.agentName}" (${res.agentId}) and navigated center screen to ${res.route}. ${statusSummary}${droppedNote}\n\nUse these exact details in your plain-English explanation:\n${res.explanation}`;
    } catch (err) {
      return `Could not create agent: ${err instanceof Error ? err.message : "Permission or limit check failed."}`;
    }
  }

  if (
    name === "update_workspace_agent" &&
    boardContext.workspaceId &&
    boardContext.actingUserId
  ) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments) as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for update_workspace_agent.";
    }
    const targetAgentId = resolveTargetAgentId(boardContext, parsed.agentId);
    if (!targetAgentId) {
      return "Specify which agent to update (or open an agent in Agent Studio first).";
    }
    let updateManagerUserId: Id<"users"> | null | undefined;
    if (parsed.managerUserId === null) {
      updateManagerUserId = null;
    } else if (parsed.managerUserId !== undefined) {
      if (typeof parsed.managerUserId !== "string") {
        return "Invalid managerUserId. Use a valid workspace member userId or null to reset to the workspace owner.";
      }
      const trimmedManagerId = parsed.managerUserId.trim();
      if (trimmedManagerId) {
        if (!isSafeUserIdString(trimmedManagerId)) {
          return "Invalid managerUserId. Use a valid workspace member userId or null to reset to the workspace owner.";
        }
        updateManagerUserId = trimmedManagerId as Id<"users">;
      }
    }
    await emitToolProgress("Saving updates to agent...");
    try {
      const traitsObj =
        parsed.traits && typeof parsed.traits === "object"
          ? (parsed.traits as Record<string, unknown>)
          : undefined;
      const upsertDutyObj =
        parsed.upsertDuty && typeof parsed.upsertDuty === "object"
          ? (parsed.upsertDuty as Record<string, unknown>)
          : undefined;
      const upsertSkillObj =
        parsed.upsertSkill && typeof parsed.upsertSkill === "object"
          ? (parsed.upsertSkill as Record<string, unknown>)
          : undefined;
      const upsertGuardrailObj =
        parsed.upsertGuardrail && typeof parsed.upsertGuardrail === "object"
          ? (parsed.upsertGuardrail as Record<string, unknown>)
          : undefined;
      const res = await ctx.runMutation(internal.agent_wizard.updateAgentFromChatInternal, {
        workspaceId: boardContext.workspaceId,
        actingUserId: boardContext.actingUserId,
        agentId: targetAgentId,
        ...(typeof parsed.name === "string" ? { name: parsed.name } : {}),
        ...(typeof parsed.roleTitle === "string" ? { roleTitle: parsed.roleTitle } : {}),
        ...(typeof parsed.outcome === "string" ? { outcome: parsed.outcome } : {}),
        ...(typeof parsed.handoffOwner === "string"
          ? { handoffOwner: parsed.handoffOwner }
          : {}),
        ...(updateManagerUserId !== undefined ? { managerUserId: updateManagerUserId } : {}),
        ...(typeof parsed.description === "string" ? { description: parsed.description } : {}),
        ...(typeof parsed.removeDutyId === "string"
          ? { removeDutyId: parsed.removeDutyId }
          : {}),
        ...(Array.isArray(parsed.canDoAlone)
          ? {
              canDoAlone: parsed.canDoAlone.filter((s): s is string => typeof s === "string"),
            }
          : {}),
        ...(Array.isArray(parsed.escalateWhen)
          ? {
              escalateWhen: parsed.escalateWhen.filter((s): s is string => typeof s === "string"),
            }
          : {}),
        ...(upsertDutyObj && typeof upsertDutyObj.title === "string"
          ? {
              upsertDuty: {
                ...(typeof upsertDutyObj.id === "string" ? { id: upsertDutyObj.id } : {}),
                title: upsertDutyObj.title,
                ...(typeof upsertDutyObj.summary === "string"
                  ? { summary: upsertDutyObj.summary }
                  : {}),
                ...(typeof upsertDutyObj.triggerLabel === "string"
                  ? { triggerLabel: upsertDutyObj.triggerLabel }
                  : {}),
                ...(Array.isArray(upsertDutyObj.channels)
                  ? {
                      channels: upsertDutyObj.channels.filter(
                        (s): s is string => typeof s === "string",
                      ),
                    }
                  : {}),
                ...(Array.isArray(upsertDutyObj.steps)
                  ? {
                      steps: upsertDutyObj.steps
                        .filter(
                          (s): s is Record<string, unknown> =>
                            Boolean(s) &&
                            typeof s === "object" &&
                            typeof (s as Record<string, unknown>).title === "string",
                        )
                        .map((s) => ({
                          title: s.title as string,
                          ...(typeof s.text === "string" ? { text: s.text } : {}),
                        })),
                    }
                  : {}),
                ...(typeof upsertDutyObj.doneCriteria === "string"
                  ? { doneCriteria: upsertDutyObj.doneCriteria }
                  : {}),
                ...(typeof upsertDutyObj.enabled === "boolean"
                  ? { enabled: upsertDutyObj.enabled }
                  : {}),
              },
            }
          : {}),
        ...(typeof parsed.instructions === "string"
          ? { instructions: parsed.instructions }
          : {}),
        ...(typeof parsed.appendInstructions === "string"
          ? { appendInstructions: parsed.appendInstructions }
          : {}),
        ...(Array.isArray(parsed.starterPrompts)
          ? {
              starterPrompts: parsed.starterPrompts.filter(
                (s): s is string => typeof s === "string",
              ),
            }
          : {}),
        ...(Array.isArray(parsed.tags)
          ? { tags: parsed.tags.filter((s): s is string => typeof s === "string") }
          : {}),
        ...(parsed.model === "lite" || parsed.model === "pro" ? { model: parsed.model } : {}),
        ...(typeof parsed.useWorkspaceDefaults === "boolean"
          ? { useWorkspaceDefaults: parsed.useWorkspaceDefaults }
          : {}),
        ...(typeof parsed.enabled === "boolean" ? { enabled: parsed.enabled } : {}),
        ...(traitsObj
          ? {
              traits: {
                ...(typeof traitsObj.formality === "number"
                  ? { formality: traitsObj.formality }
                  : {}),
                ...(typeof traitsObj.assertiveness === "number"
                  ? { assertiveness: traitsObj.assertiveness }
                  : {}),
                ...(typeof traitsObj.empathy === "number" ? { empathy: traitsObj.empathy } : {}),
                ...(Array.isArray(traitsObj.cadenceTags)
                  ? {
                      cadenceTags: traitsObj.cadenceTags.filter(
                        (s): s is string => typeof s === "string",
                      ),
                    }
                  : {}),
                ...(typeof traitsObj.memory === "string" ? { memory: traitsObj.memory } : {}),
                ...(typeof traitsObj.knowledgeBoundaries === "string"
                  ? { knowledgeBoundaries: traitsObj.knowledgeBoundaries }
                  : {}),
              },
            }
          : {}),
        ...(Array.isArray(parsed.integrations)
          ? {
              integrations: parsed.integrations.filter((s): s is string => typeof s === "string"),
            }
          : {}),
        ...(Array.isArray(parsed.addIntegrations)
          ? {
              addIntegrations: parsed.addIntegrations.filter(
                (s): s is string => typeof s === "string",
              ),
            }
          : {}),
        ...(Array.isArray(parsed.removeIntegrations)
          ? {
              removeIntegrations: parsed.removeIntegrations.filter(
                (s): s is string => typeof s === "string",
              ),
            }
          : {}),
        ...(upsertSkillObj &&
        typeof upsertSkillObj.name === "string" &&
        typeof upsertSkillObj.description === "string"
          ? {
              upsertSkill: {
                ...(typeof upsertSkillObj.id === "string" ? { id: upsertSkillObj.id } : {}),
                name: upsertSkillObj.name,
                description: upsertSkillObj.description,
                ...(typeof upsertSkillObj.instructions === "string"
                  ? { instructions: upsertSkillObj.instructions }
                  : {}),
                ...(typeof upsertSkillObj.enabled === "boolean"
                  ? { enabled: upsertSkillObj.enabled }
                  : {}),
              },
            }
          : {}),
        ...(upsertGuardrailObj &&
        typeof upsertGuardrailObj.name === "string" &&
        typeof upsertGuardrailObj.rule === "string"
          ? {
              upsertGuardrail: {
                ...(typeof upsertGuardrailObj.id === "string"
                  ? { id: upsertGuardrailObj.id }
                  : {}),
                name: upsertGuardrailObj.name,
                rule: upsertGuardrailObj.rule,
                ...(typeof upsertGuardrailObj.enabled === "boolean"
                  ? { enabled: upsertGuardrailObj.enabled }
                  : {}),
              },
            }
          : {}),
      });
      const droppedNote =
        res.droppedIntegrations.length > 0
          ? ` Dropped unsupported integrations: ${res.droppedIntegrations.join(", ")}.`
          : "";
      const waHint = res.whatsappChannelHint ? ` ${res.whatsappChannelHint}` : "";
      return `SAVED updates to "${res.agentName}" (${res.updatedFields.join(", ") || "config"}). Active apps: ${res.integrations.join(", ")}; skills: ${res.skillsCount}; guardrails: ${res.guardrailsCount}.${droppedNote}${waHint}`;
    } catch (err) {
      return `Could not update agent: ${err instanceof Error ? err.message : "Update failed."}`;
    }
  }

  return undefined;
}
