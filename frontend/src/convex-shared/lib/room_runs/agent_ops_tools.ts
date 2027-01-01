import { ConvexError } from "convex/values";
import { internal } from "../../_generated/api";
import type { Id } from "../../_generated/dataModel";
import { MANAGE_COMPANY_VAULT_TOOL_NAME } from "../company_vault_tools";
import { MANAGE_DOCUMENT_STUDIO_TOOL_NAME } from "../document_studio_tools";
import { resolveTargetAgentId } from "./agent_crud_tools";
import type { RoomToolDispatchResult, RoomToolHandlerContext } from "./types";

function isSafeConvexId(raw: string): boolean {
  return raw.length > 0 && raw.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(raw);
}

function formatAssistantToolError(err: unknown, fallback: string): string {
  if (err instanceof ConvexError) {
    if (typeof err.data === "string" && err.data.trim()) {
      return err.data.trim();
    }
    if (
      err.data &&
      typeof err.data === "object" &&
      "message" in err.data &&
      typeof (err.data as { message?: unknown }).message === "string"
    ) {
      const msg = (err.data as { message: string }).message.trim();
      if (msg) return msg;
    }
  }
  if (
    err instanceof Error &&
    /ArgumentValidationError|does not match validator/i.test(err.message)
  ) {
    return "That ID was not recognized. Please check the exact ID and try again.";
  }
  return fallback;
}

export async function handleAgentOpsTool(
  toolCtx: RoomToolHandlerContext,
  name: string,
  rawArguments: string,
): Promise<RoomToolDispatchResult> {
  const { ctx, messageId, boardContext, toolFlags, emitToolProgress } = toolCtx;

  if (
    name === "manage_agent_trigger" &&
    boardContext.workspaceId &&
    boardContext.actingUserId
  ) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments) as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for manage_agent_trigger.";
    }
    const targetAgentId = resolveTargetAgentId(boardContext, parsed.agentId);
    if (!targetAgentId) {
      return "Specify agentId or open an agent in Agent Studio first.";
    }
    const action =
      parsed.action === "create" || parsed.action === "toggle" || parsed.action === "update"
        ? parsed.action
        : null;
    if (!action) return "Action must be create, toggle, or update.";
    await emitToolProgress("Configuring agent trigger...");
    try {
      const res = await ctx.runMutation(
        internal.agent_wizard.manageAgentTriggerFromChatInternal,
        {
          workspaceId: boardContext.workspaceId,
          actingUserId: boardContext.actingUserId,
          agentId: targetAgentId,
          action,
          ...(typeof parsed.triggerId === "string"
            ? { triggerId: parsed.triggerId as Id<"agentTriggers"> }
            : {}),
          ...(parsed.kind === "scheduled" ||
          parsed.kind === "webhook" ||
          parsed.kind === "app"
            ? { kind: parsed.kind }
            : {}),
          ...(typeof parsed.slug === "string" ? { slug: parsed.slug } : {}),
          ...(typeof parsed.name === "string" ? { name: parsed.name } : {}),
          ...(typeof parsed.summary === "string" ? { summary: parsed.summary } : {}),
          ...(typeof parsed.schedulePreset === "string"
            ? { schedulePreset: parsed.schedulePreset }
            : {}),
          ...(typeof parsed.eventType === "string" ? { eventType: parsed.eventType } : {}),
          ...(typeof parsed.message === "string" ? { message: parsed.message } : {}),
          ...(typeof parsed.enabled === "boolean" ? { enabled: parsed.enabled } : {}),
          ...(parsed.safetyMode === "approval" || parsed.safetyMode === "auto"
            ? { safetyMode: parsed.safetyMode }
            : {}),
        },
      );
      return `Trigger ${res.action}: "${res.name}" (${JSON.stringify(res)}).`;
    } catch (err) {
      return `Could not configure trigger: ${err instanceof Error ? err.message : "Trigger error."}`;
    }
  }

  if (
    name === "manage_agent_channel" &&
    boardContext.workspaceId &&
    boardContext.actingUserId
  ) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments) as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for manage_agent_channel.";
    }
    const targetAgentId = resolveTargetAgentId(boardContext, parsed.agentId);
    if (!targetAgentId) {
      return "Specify agentId or open an agent in Agent Studio first.";
    }
    const action =
      parsed.action === "list" ||
      parsed.action === "set_access" ||
      parsed.action === "set_override"
        ? parsed.action
        : null;
    if (!action) return "Action must be list, set_access, or set_override.";
    await emitToolProgress("Checking agent channels...");
    try {
      const res = await ctx.runMutation(
        internal.agent_wizard.manageAgentChannelFromChatInternal,
        {
          workspaceId: boardContext.workspaceId,
          actingUserId: boardContext.actingUserId,
          agentId: targetAgentId,
          action,
          ...(typeof parsed.channelId === "string"
            ? { channelId: parsed.channelId as Id<"whatsappChannels"> }
            : {}),
          ...(typeof parsed.allowed === "boolean" ? { allowed: parsed.allowed } : {}),
          ...(typeof parsed.scheduleEnabled === "boolean"
            ? { scheduleEnabled: parsed.scheduleEnabled }
            : {}),
          ...(Array.isArray(parsed.activeDays)
            ? {
                activeDays: parsed.activeDays.filter((d): d is number => typeof d === "number"),
              }
            : {}),
          ...(typeof parsed.startHour === "number" ? { startHour: parsed.startHour } : {}),
          ...(typeof parsed.endHour === "number" ? { endHour: parsed.endHour } : {}),
          ...(typeof parsed.dailyLimitEnabled === "boolean"
            ? { dailyLimitEnabled: parsed.dailyLimitEnabled }
            : {}),
          ...(typeof parsed.dailyLimitCount === "number"
            ? { dailyLimitCount: parsed.dailyLimitCount }
            : {}),
        },
      );
      return JSON.stringify(res);
    } catch (err) {
      return `Could not update channel: ${err instanceof Error ? err.message : "Channel error."}`;
    }
  }

  if (name === "navigate_agent_studio" && boardContext.workspaceId) {
    let parsed: { agentId?: unknown; section?: unknown; label?: unknown };
    try {
      parsed = JSON.parse(rawArguments) as {
        agentId?: unknown;
        section?: unknown;
        label?: unknown;
      };
    } catch {
      return "Invalid JSON arguments for navigate_agent_studio.";
    }
    const targetAgentId = resolveTargetAgentId(boardContext, parsed.agentId);
    if (!targetAgentId) {
      return "Specify agentId or open an agent in Agent Studio first.";
    }
    const section =
      typeof parsed.section === "string" && parsed.section.trim()
        ? parsed.section.trim()
        : "instructions";
    let targetAgentRoomId: Id<"rooms"> | null = null;
    if (isSafeConvexId(String(targetAgentId))) {
      try {
        const targetAgent = await ctx.runQuery(
          internal.crm_copilot.getAgentNavigationTargetInternal,
          {
            workspaceId: boardContext.workspaceId,
            agentId: targetAgentId,
          },
        );
        targetAgentRoomId = targetAgent?.roomId ?? null;
      } catch {
        // Fall back to workspace agent route if lookup fails.
      }
    }
    const route = targetAgentRoomId
      ? `/rooms/${targetAgentRoomId}/agents/${targetAgentId}/${section}`
      : `/agents/${targetAgentId}/${section}`;
    const label =
      typeof parsed.label === "string" && parsed.label.trim()
        ? parsed.label.trim()
        : `Agent ${section}`;
    await ctx.runMutation(internal.rooms.setWorkspaceNavDirective, {
      messageId,
      page: "agent_studio",
      route,
      label,
    });
    return boardContext.canAct
      ? `Opened Agent Studio tab (${section}) in the middle workspace.`
      : `Staged clickable link to Agent Studio (${section}).`;
  }

  if (
    name === "check_company_setup_readiness" &&
    boardContext.workspaceId &&
    boardContext.actingUserId
  ) {
    await emitToolProgress("Checking workspace setup readiness...");
    try {
      const res = await ctx.runQuery(internal.agent_wizard.checkCompanySetupReadiness, {
        workspaceId: boardContext.workspaceId,
        userId: boardContext.actingUserId,
      });
      return JSON.stringify(res);
    } catch (err) {
      return `Could not check workspace readiness: ${err instanceof Error ? err.message : "Readiness check failed."}`;
    }
  }

  if (
    name === "list_company_vault" &&
    boardContext.workspaceId &&
    boardContext.actingUserId
  ) {
    await emitToolProgress("Listing Company Vault items...");
    try {
      const res = await ctx.runQuery(internal.agent_wizard.listCompanyVaultForAssistant, {
        workspaceId: boardContext.workspaceId,
        userId: boardContext.actingUserId,
      });
      return JSON.stringify(res);
    } catch (err) {
      return `Could not list Company Vault: ${err instanceof Error ? err.message : "Vault lookup failed."}`;
    }
  }

  if (
    name === "assign_agent_vault" &&
    boardContext.workspaceId &&
    boardContext.actingUserId
  ) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments) as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for assign_agent_vault.";
    }
    const targetAgentId = resolveTargetAgentId(boardContext, parsed.agentId);
    if (!targetAgentId) {
      return "Specify agentId or open an agent in Agent Studio first.";
    }
    await emitToolProgress("Updating agent Company Vault assignments...");
    try {
      const toIdArray = <T extends string>(val: unknown): T[] | undefined =>
        Array.isArray(val)
          ? val
              .filter((s): s is string => typeof s === "string" && Boolean(s.trim()))
              .map((s) => s.trim() as T)
          : undefined;
      const assignedDocIds = toIdArray<Id<"knowledgeDocs">>(parsed.assignedDocIds);
      const assignedSopIds = toIdArray<Id<"sops">>(parsed.assignedSopIds);
      const assignedTemplateIds = toIdArray<Id<"companyDocTemplates">>(
        parsed.assignedTemplateIds,
      );
      const linkChatbotIds = toIdArray<Id<"crmChatbotWidgets">>(parsed.linkChatbotIds);
      const unlinkChatbotIds = toIdArray<Id<"crmChatbotWidgets">>(parsed.unlinkChatbotIds);
      const res = await ctx.runMutation(internal.agent_wizard.assignAgentVaultForAssistant, {
        workspaceId: boardContext.workspaceId,
        userId: boardContext.actingUserId,
        agentId: targetAgentId,
        ...(typeof parsed.resetAll === "boolean" ? { resetAll: parsed.resetAll } : {}),
        ...(assignedDocIds !== undefined ? { assignedDocIds } : {}),
        ...(assignedSopIds !== undefined ? { assignedSopIds } : {}),
        ...(assignedTemplateIds !== undefined ? { assignedTemplateIds } : {}),
        ...(linkChatbotIds !== undefined ? { linkChatbotIds } : {}),
        ...(unlinkChatbotIds !== undefined ? { unlinkChatbotIds } : {}),
      });
      return JSON.stringify(res);
    } catch (err) {
      return `Could not assign Company Vault items: ${err instanceof Error ? err.message : "Vault assignment failed."}`;
    }
  }

  if (
    name === "run_agent_dry_run" &&
    boardContext.workspaceId &&
    boardContext.actingUserId
  ) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments) as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for run_agent_dry_run.";
    }
    const targetAgentId = resolveTargetAgentId(boardContext, parsed.agentId);
    if (!targetAgentId) {
      return "Specify agentId or open an agent in Agent Studio first.";
    }
    const rawScenarios = Array.isArray(parsed.scenarios) ? parsed.scenarios : [];
    const scenarios = rawScenarios
      .filter((s): s is Record<string, unknown> => Boolean(s) && typeof s === "object")
      .map((s) => ({
        question: typeof s.question === "string" ? s.question.trim() : "",
        expectedKeywords: Array.isArray(s.expectedKeywords)
          ? s.expectedKeywords
              .filter((k): k is string => typeof k === "string" && Boolean(k.trim()))
              .map((k) => k.trim())
          : [],
        ...(typeof s.shouldAbstain === "boolean" ? { shouldAbstain: s.shouldAbstain } : {}),
      }))
      .filter((s) => s.question.length >= 3)
      .slice(0, 3);
    if (scenarios.length === 0) {
      return "Provide 1 to 3 valid test scenarios (each with a question and expectedKeywords array).";
    }
    const saveAsChecks = parsed.saveAsChecks !== false;
    await emitToolProgress("Running pre-launch dry-run scenarios...");
    try {
      const res = await ctx.runAction(internal.governance.runDryRunForAssistant, {
        workspaceId: boardContext.workspaceId,
        userId: boardContext.actingUserId,
        agentId: targetAgentId,
        scenarios,
        saveAsChecks,
      });
      return JSON.stringify(res);
    } catch (err) {
      return `Could not complete dry run: ${err instanceof Error ? err.message : "Dry-run test failed."}`;
    }
  }

  if (
    name === "get_agent_health_report" &&
    toolFlags.includeAgentStudioWriteTools &&
    boardContext.workspaceId &&
    boardContext.actingUserId
  ) {
    let parsed: Record<string, unknown>;
    try {
      parsed = rawArguments.trim()
        ? (JSON.parse(rawArguments) as Record<string, unknown>)
        : {};
    } catch {
      return "Invalid JSON arguments for get_agent_health_report.";
    }
    let targetAgentId: Id<"agents"> | undefined;
    if (parsed.agentId !== undefined && parsed.agentId !== null && parsed.agentId !== "") {
      if (typeof parsed.agentId !== "string" || !isSafeConvexId(parsed.agentId.trim())) {
        return "Provide a valid agentId (or omit agentId to inspect the whole AI team).";
      }
      targetAgentId = parsed.agentId.trim() as Id<"agents">;
    }
    await emitToolProgress("Checking AI team health report...");
    try {
      const res = await ctx.runQuery(
        internal.agent_analytics.getTeamHealthReportForAssistant,
        {
          workspaceId: boardContext.workspaceId,
          userId: boardContext.actingUserId,
          ...(targetAgentId ? { agentId: targetAgentId } : {}),
        },
      );
      return JSON.stringify(res);
    } catch (err) {
      return `Could not load AI team health report: ${formatAssistantToolError(err, "Health report lookup failed.")}`;
    }
  }

  if (
    name === "run_agent_health_scan" &&
    toolFlags.includeAgentStudioWriteTools &&
    boardContext.workspaceId &&
    boardContext.actingUserId
  ) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments) as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for run_agent_health_scan.";
    }
    const rawAgentId = typeof parsed.agentId === "string" ? parsed.agentId.trim() : "";
    if (!rawAgentId || !isSafeConvexId(rawAgentId)) {
      return "Specify a valid agentId to run a health scan.";
    }
    await emitToolProgress("Running agent health scan...");
    try {
      const res = await ctx.runAction(internal.auto_improve.runHealthScanForAssistant, {
        workspaceId: boardContext.workspaceId,
        userId: boardContext.actingUserId,
        agentId: rawAgentId as Id<"agents">,
      });
      return JSON.stringify(res);
    } catch (err) {
      return `Could not run agent health scan: ${formatAssistantToolError(err, "Health scan failed.")}`;
    }
  }

  if (
    name === "resolve_agent_improvement" &&
    toolFlags.includeAgentStudioWriteTools &&
    boardContext.workspaceId &&
    boardContext.actingUserId
  ) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments) as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for resolve_agent_improvement.";
    }
    const rawImprovementId =
      typeof parsed.improvementId === "string" ? parsed.improvementId.trim() : "";
    if (!rawImprovementId || !isSafeConvexId(rawImprovementId)) {
      return "Specify a valid improvementId to resolve.";
    }
    const rawAction = typeof parsed.action === "string" ? parsed.action.trim() : "";
    if (rawAction !== "approve" && rawAction !== "dismiss" && rawAction !== "revert") {
      return "Specify action as 'approve', 'dismiss', or 'revert'.";
    }
    await emitToolProgress(
      rawAction === "approve"
        ? "Applying approved agent fix..."
        : rawAction === "revert"
          ? "Reverting agent fix..."
          : "Dismissing agent fix...",
    );
    try {
      const res = await ctx.runMutation(internal.auto_improve.resolveImprovementForAssistant, {
        workspaceId: boardContext.workspaceId,
        userId: boardContext.actingUserId,
        improvementId: rawImprovementId as Id<"agentImprovements">,
        action: rawAction,
      });
      return JSON.stringify(res);
    } catch (err) {
      return `Could not update agent improvement: ${formatAssistantToolError(err, "Could not resolve the improvement.")}`;
    }
  }

  if (
    name === "scan_workforce_opportunities" &&
    toolFlags.includeAgentStudioWriteTools &&
    boardContext.workspaceId &&
    boardContext.actingUserId
  ) {
    await emitToolProgress("Scanning AI team opportunities...");
    try {
      const res = await ctx.runMutation(internal.workforce_advisor.scanForAssistant, {
        workspaceId: boardContext.workspaceId,
        userId: boardContext.actingUserId,
      });
      return JSON.stringify(res);
    } catch (err) {
      return `Could not scan workforce opportunities: ${formatAssistantToolError(err, "Workforce scan failed.")}`;
    }
  }

  if (
    name === MANAGE_COMPANY_VAULT_TOOL_NAME &&
    boardContext.workspaceId &&
    boardContext.actingUserId &&
    boardContext.canAct !== false
  ) {
    let parsed: Record<string, unknown>;
    try {
      parsed = rawArguments.trim()
        ? (JSON.parse(rawArguments) as Record<string, unknown>)
        : {};
    } catch {
      return "Invalid JSON arguments for manage_company_vault.";
    }
    const action = typeof parsed.action === "string" ? parsed.action.trim() : "";
    const progressByAction: Record<string, string> = {
      list_summary: "Checking Company Vault...",
      add_rule: "Adding company rule...",
      update_rule: "Updating company rule...",
      toggle_rule: "Toggling company rule...",
      add_sop: "Saving guide / playbook...",
      update_sop: "Updating guide / playbook...",
      save_brand_voice: "Updating brand voice...",
      add_template: "Adding document template...",
      update_template: "Updating document template...",
      seed_starter_templates: "Adding starter document templates...",
      add_doc: "Adding Company Vault document...",
      update_doc: "Updating Company Vault document...",
      add_memory: "Saving company memory...",
    };
    await emitToolProgress(progressByAction[action] ?? "Updating Company Vault...");
    try {
      if (action === "list_summary") {
        const res = await ctx.runQuery(
          internal.company_vault_agent.getCompanyVaultSummaryForAssistant,
          {
            workspaceId: boardContext.workspaceId,
            userId: boardContext.actingUserId,
          },
        );
        return JSON.stringify(res);
      }
      const forwardedKeys = [
        "action",
        "ruleId",
        "sopId",
        "docId",
        "templateId",
        "title",
        "text",
        "enabled",
        "body",
        "department",
        "status",
        "visibility",
        "brandVoiceTone",
        "brandVoiceNotes",
        "summary",
        "accessScope",
        "sourceKind",
        "kind",
        "name",
        "prefix",
        "currency",
        "taxRate",
        "validityDays",
        "headerTitle",
        "introText",
        "termsText",
        "footerNote",
        "coverMessageTemplate",
        "isDefault",
        "memoryKind",
        "rationale",
      ] as const;
      const forwardedPayload: Record<string, unknown> = {};
      for (const key of forwardedKeys) {
        if (parsed[key] !== undefined) {
          forwardedPayload[key] = parsed[key];
        }
      }
      const res = await ctx.runMutation(
        internal.company_vault_agent.manageCompanyVaultForAssistant,
        {
          workspaceId: boardContext.workspaceId,
          userId: boardContext.actingUserId,
          payloadJson: JSON.stringify(forwardedPayload),
        },
      );
      return JSON.stringify(res);
    } catch (err) {
      return `Could not update Company Vault: ${formatAssistantToolError(err, "Company Vault request failed.")}`;
    }
  }

  if (
    name === MANAGE_DOCUMENT_STUDIO_TOOL_NAME &&
    boardContext.workspaceId &&
    boardContext.actingUserId &&
    boardContext.canAct !== false
  ) {
    let parsed: Record<string, unknown>;
    try {
      parsed = rawArguments.trim()
        ? (JSON.parse(rawArguments) as Record<string, unknown>)
        : {};
    } catch {
      return "Invalid JSON arguments for manage_document_studio.";
    }
    const action = typeof parsed.action === "string" ? parsed.action.trim() : "";
    if (/delete|remove|trash|clear/i.test(action)) {
      return "Permanent deletes stay human-only. Please remove templates directly in the UI.";
    }
    try {
      if (action === "list_templates") {
        await emitToolProgress("Listing document templates...");
        const res = await ctx.runQuery(
          internal.document_studio_agent.listDocumentTemplatesForAssistant,
          {
            workspaceId: boardContext.workspaceId,
            userId: boardContext.actingUserId,
          },
        );
        return JSON.stringify(res);
      }
      if (action === "get_template_design") {
        const templateId =
          typeof parsed.templateId === "string" ? parsed.templateId.trim() : "";
        if (!templateId) {
          return "Provide templateId (from list_templates) to read a template design.";
        }
        await emitToolProgress("Reading template design...");
        const res = await ctx.runQuery(
          internal.document_studio_agent.getTemplateDesignForAssistant,
          {
            workspaceId: boardContext.workspaceId,
            userId: boardContext.actingUserId,
            templateId,
          },
        );
        return JSON.stringify(res);
      }
      if (action === "publish_template") {
        const templateId =
          typeof parsed.templateId === "string" ? parsed.templateId.trim() : "";
        if (!templateId) {
          return "Provide templateId (from list_templates) to publish a template.";
        }
        await emitToolProgress("Publishing document template...");
        const res = await ctx.runMutation(
          internal.document_studio_agent.publishTemplateDesignForAssistant,
          {
            workspaceId: boardContext.workspaceId,
            userId: boardContext.actingUserId,
            templateId,
          },
        );
        return JSON.stringify(res);
      }
      return "Unsupported action. Use list_templates, get_template_design, or publish_template.";
    } catch (err) {
      return `Could not complete Documents Studio action: ${formatAssistantToolError(err, "Documents Studio request failed.")}`;
    }
  }

  return undefined;
}
