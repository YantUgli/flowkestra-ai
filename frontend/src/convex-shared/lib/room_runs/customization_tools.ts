import { internal } from "../../_generated/api";
import type { ToolDefinition } from "../gateway";
import {
  CUSTOMIZABLE_AREA_KEYS,
  isCustomizableAreaKey,
} from "../room_first_visit_guides";
import type { RoomToolDispatchResult, RoomToolHandlerContext } from "./types";

export const CUSTOMIZATION_TOOL_NAMES = {
  populateAreaSample: "populate_area_sample_data",
  clearAreaSample: "clear_area_sample_data",
  customizeWorkspaceStructure: "customize_workspace_structure",
  openGuidedPopup: "open_guided_popup",
} as const;

export const POPULATE_AREA_SAMPLE_DATA_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: CUSTOMIZATION_TOOL_NAMES.populateAreaSample,
    description:
      "Generate and load realistic sample data specifically tailored to this company's actual business for ONE workspace room/tab (tagged safely as Sample Data so real records are never touched). Use when the user accepts your offer to try sample data on an empty screen. Always tell the user what sample items you created and how they can clear them anytime via the top 'Clear sample data' bar or by asking you.",
    parameters: {
      type: "object",
      properties: {
        area: {
          type: "string",
          enum: [...CUSTOMIZABLE_AREA_KEYS],
          description:
            "Target workspace area to populate with tailored sample data (e.g., 'inbox', 'pipeline', 'contacts', 'bookings', 'catalog', 'automations', 'campaigns', 'links', 'forms', 'chatbots', 'broadcasts', 'landing', 'social', 'calendar').",
        },
        businessHint: {
          type: "string",
          description:
            "Optional short note about the user's specific business or use case mentioned in chat (e.g., 'B2B corporate leadership workshops for HR managers').",
        },
      },
      required: ["area"],
    },
  },
};

export const CLEAR_AREA_SAMPLE_DATA_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: CUSTOMIZATION_TOOL_NAMES.clearAreaSample,
    description:
      "Remove ONLY sample data (tagged isDemo) from a specific workspace area or across the entire workspace. Real customer records are never touched.",
    parameters: {
      type: "object",
      properties: {
        area: {
          type: "string",
          enum: [...CUSTOMIZABLE_AREA_KEYS, "all"],
          description:
            "Which area's sample data to clear, or 'all' to clear sample data across every area.",
        },
      },
      required: ["area"],
    },
  },
};

export const CUSTOMIZE_WORKSPACE_STRUCTURE_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: CUSTOMIZATION_TOOL_NAMES.customizeWorkspaceStructure,
    description:
      "Rename Sales & Operations tabs (inbox, pipeline, contacts, bookings, catalog, automations) and/or customize the workspace's default Pipeline stages live to match the user's own business terminology. Pass empty string for a tab key to reset that tab back to its default name.",
    parameters: {
      type: "object",
      properties: {
        tabLabels: {
          type: "object",
          description:
            "Map of Sales & Ops tab keys (inbox, pipeline, contacts, bookings, catalog, automations) to custom display names (max 32 chars each).",
          additionalProperties: { type: "string" },
        },
        resetAllTabLabels: {
          type: "boolean",
          description: "Set true to reset all Sales & Ops tab names back to their default names.",
        },
        pipelineStages: {
          type: "array",
          description:
            "Optional ordered list of 2–10 custom Pipeline stages (e.g., Inquiry, Needs Assessment, Proposal Sent, Confirmed, Delivered).",
          items: {
            type: "object",
            properties: {
              name: { type: "string", description: "Stage display name (max 40 chars)." },
              color: { type: "string", description: "Optional hex color like #2563eb." },
            },
            required: ["name"],
          },
        },
      },
    },
  },
};

export const OPEN_GUIDED_POPUP_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: CUSTOMIZATION_TOOL_NAMES.openGuidedPopup,
    description:
      "Open GIA's focused Guided Pop-Up window ONLY for focused setup interviews and checklists: 'workspace_setup' (AI-guided company interview + website/file scan + tailored blueprint), 'interview' (focused Q&A session), or 'custom_guide' (step-by-step checklist). NEVER use this for workspace guided tours — call `navigate_workspace` with `startTour: true` instead so the live Follow-Me tour runs directly on screen.",
    parameters: {
      type: "object",
      properties: {
        mode: {
          type: "string",
          enum: ["workspace_setup", "interview", "custom_guide"],
          description: "Guided pop-up session mode to launch.",
        },
        title: {
          type: "string",
          description: "Short plain-English title for the pop-up header (max 80 chars).",
        },
        subtitle: {
          type: "string",
          description: "Optional 1-line description shown under the title.",
        },
        initialPrompt: {
          type: "string",
          description:
            "Optional warm opening message from GIA for 'workspace_setup' or 'interview' mode.",
        },
        steps: {
          type: "array",
          description:
            "Ordered steps (2–8) for 'guided_tour' or 'custom_guide' mode. Each step has a title, plain-English description, and optional relative workspace route (e.g. '/sales-ops?tab=inbox').",
          items: {
            type: "object",
            properties: {
              title: { type: "string" },
              description: { type: "string" },
              route: { type: "string" },
              actionLabel: { type: "string" },
            },
            required: ["title", "description"],
          },
        },
      },
      required: ["mode", "title"],
    },
  },
};

export const WORKSPACE_CUSTOMIZATION_TOOLS: ToolDefinition[] = [
  POPULATE_AREA_SAMPLE_DATA_TOOL,
  CLEAR_AREA_SAMPLE_DATA_TOOL,
  CUSTOMIZE_WORKSPACE_STRUCTURE_TOOL,
  OPEN_GUIDED_POPUP_TOOL,
];

export async function handleCustomizationTool(
  toolCtx: RoomToolHandlerContext,
  name: string,
  rawArguments: string,
): Promise<RoomToolDispatchResult> {
  const { ctx, messageId, boardContext } = toolCtx;
  if (!boardContext.workspaceId || !boardContext.actingUserId) {
    return undefined;
  }

  if (name === CUSTOMIZATION_TOOL_NAMES.populateAreaSample) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments) as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for populate_area_sample_data.";
    }
    const rawArea = typeof parsed.area === "string" ? parsed.area.trim().toLowerCase() : "";
    if (!isCustomizableAreaKey(rawArea)) {
      return `Invalid area "${rawArea}". Valid areas: ${CUSTOMIZABLE_AREA_KEYS.join(", ")}.`;
    }
    const businessHint =
      typeof parsed.businessHint === "string" ? parsed.businessHint.trim().slice(0, 300) : undefined;

    try {
      const res = await ctx.runAction(internal.area_sample_data.generateAndSeedAreaSampleInternal, {
        workspaceId: boardContext.workspaceId,
        actingUserId: boardContext.actingUserId,
        area: rawArea,
        ...(businessHint ? { businessHint } : {}),
      });
      await ctx.runMutation(internal.crm_copilot.appendStepInternal, {
        messageId,
        label: `Loaded ${res.createdCount} tailored sample item(s) in ${rawArea}`,
        status: "done",
      });
      return JSON.stringify({
        ok: true,
        area: res.area,
        createdCount: res.createdCount,
        createdNames: res.createdNames,
        tailoredWithAi: res.tailoredWithAi,
        howToRemove:
          "Click 'Clear sample data' in the calm top bar on this screen, clear everything in Settings → Company Defaults → Sample Data, or ask me 'clear sample data' anytime.",
      });
    } catch (err) {
      return `Could not load sample data: ${err instanceof Error ? err.message : "unknown error"}`;
    }
  }

  if (name === CUSTOMIZATION_TOOL_NAMES.clearAreaSample) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments) as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for clear_area_sample_data.";
    }
    const rawArea = typeof parsed.area === "string" ? parsed.area.trim().toLowerCase() : "all";
    const targetArea =
      rawArea === "all"
        ? "all"
        : isCustomizableAreaKey(rawArea)
          ? rawArea
          : null;
    if (!targetArea) {
      return `Invalid area "${rawArea}". Use 'all' or one of: ${CUSTOMIZABLE_AREA_KEYS.join(", ")}.`;
    }
    try {
      const res = await ctx.runMutation(internal.area_sample_data.clearAreaSampleDataInternal, {
        workspaceId: boardContext.workspaceId,
        actingUserId: boardContext.actingUserId,
        area: targetArea,
      });
      await ctx.runMutation(internal.crm_copilot.appendStepInternal, {
        messageId,
        label: `Cleared ${res.removed} sample item(s) from ${targetArea === "all" ? "workspace" : targetArea}`,
        status: "done",
      });
      return JSON.stringify(res);
    } catch (err) {
      return `Could not clear sample data: ${err instanceof Error ? err.message : "unknown error"}`;
    }
  }

  if (name === CUSTOMIZATION_TOOL_NAMES.customizeWorkspaceStructure) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments) as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for customize_workspace_structure.";
    }
    const rawLabels =
      parsed.tabLabels && typeof parsed.tabLabels === "object"
        ? (parsed.tabLabels as Record<string, unknown>)
        : undefined;
    const cleanedLabels: Record<string, string> | undefined = rawLabels
      ? Object.fromEntries(
          Object.entries(rawLabels).filter(
            (entry): entry is [string, string] => typeof entry[1] === "string",
          ),
        )
      : undefined;
    const resetAllTabLabels = parsed.resetAllTabLabels === true;
    const rawStages = Array.isArray(parsed.pipelineStages)
      ? parsed.pipelineStages
          .filter(
            (s): s is Record<string, unknown> =>
              Boolean(s && typeof s === "object" && typeof (s as Record<string, unknown>).name === "string"),
          )
          .map((s) => ({
            name: String(s.name),
            ...(typeof s.color === "string" ? { color: s.color } : {}),
          }))
      : undefined;

    if (!resetAllTabLabels && !cleanedLabels && (!rawStages || rawStages.length === 0)) {
      return "Provide tabLabels, resetAllTabLabels, or pipelineStages to update.";
    }

    try {
      const res = await ctx.runMutation(
        internal.area_sample_data.applyWorkspaceCustomizationInternal,
        {
          workspaceId: boardContext.workspaceId,
          actingUserId: boardContext.actingUserId,
          ...(cleanedLabels ? { tabLabels: cleanedLabels } : {}),
          ...(resetAllTabLabels ? { resetAllTabLabels: true } : {}),
          ...(rawStages && rawStages.length > 0 ? { pipelineStages: rawStages } : {}),
        },
      );
      await ctx.runMutation(internal.crm_copilot.appendStepInternal, {
        messageId,
        label: res.changes[0] ?? "Customized workspace structure",
        status: "done",
      });
      return JSON.stringify(res);
    } catch (err) {
      return `Could not customize workspace: ${err instanceof Error ? err.message : "unknown error"}`;
    }
  }

  if (name === CUSTOMIZATION_TOOL_NAMES.openGuidedPopup) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments) as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for open_guided_popup.";
    }
    const modeRaw = typeof parsed.mode === "string" ? parsed.mode.trim() : "";
    if (modeRaw === "guided_tour") {
      try {
        await ctx.runMutation(internal.onboarding.startTourForUserInternal, {
          workspaceId: boardContext.workspaceId,
          userId: boardContext.actingUserId,
          initialStopIndex: 0,
        });
        await ctx.runMutation(internal.crm_copilot.appendStepInternal, {
          messageId,
          label: "Started live Follow-Me Guided Tour",
          status: "done",
        });
        return JSON.stringify({
          ok: true,
          mode: "follow_me_tour",
          message:
            "Started the live Follow-Me Guided Tour across your workspace (no blocking pop-up).",
        });
      } catch (err) {
        return `Could not start guided tour: ${err instanceof Error ? err.message : "unknown error"}`;
      }
    }
    const validModes = new Set(["workspace_setup", "interview", "custom_guide"]);
    if (!validModes.has(modeRaw)) {
      return "Invalid mode. Use workspace_setup, interview, or custom_guide (use navigate_workspace with startTour: true for guided tours).";
    }
    const mode = modeRaw as "workspace_setup" | "interview" | "custom_guide";
    const title =
      typeof parsed.title === "string" && parsed.title.trim()
        ? parsed.title.trim().slice(0, 80)
        : mode === "workspace_setup"
          ? "Set Up Your Workspace with GIA"
          : "GIA Guided Session";
    const subtitle =
      typeof parsed.subtitle === "string" && parsed.subtitle.trim()
        ? parsed.subtitle.trim().slice(0, 180)
        : undefined;
    const initialPrompt =
      typeof parsed.initialPrompt === "string" && parsed.initialPrompt.trim()
        ? parsed.initialPrompt.trim().slice(0, 600)
        : undefined;

    if (mode === "workspace_setup") {
      const scanAuth = await ctx.runQuery(internal.business_scan.assertUserCanScanInternal, {
        workspaceId: boardContext.workspaceId,
        actingUserId: boardContext.actingUserId,
      });
      if (!scanAuth.ok) {
        return `Permission denied: ${scanAuth.reason}`;
      }
    }

    const rawSteps = Array.isArray(parsed.steps)
      ? parsed.steps
          .filter(
            (s): s is Record<string, unknown> =>
              Boolean(
                s &&
                  typeof s === "object" &&
                  typeof (s as Record<string, unknown>).title === "string" &&
                  typeof (s as Record<string, unknown>).description === "string",
              ),
          )
          .slice(0, 8)
          .map((s) => {
            const rawRoute = typeof s.route === "string" ? s.route.trim() : "";
            const safeRoute = rawRoute.startsWith("/") && !rawRoute.startsWith("//")
              ? rawRoute.slice(0, 160)
              : undefined;
            return {
              title: String(s.title).trim().slice(0, 80),
              description: String(s.description).trim().slice(0, 400),
              ...(safeRoute ? { route: safeRoute } : {}),
              ...(typeof s.actionLabel === "string" && s.actionLabel.trim()
                ? { actionLabel: s.actionLabel.trim().slice(0, 48) }
                : {}),
            };
          })
          .filter((s) => s.title.length > 0 && s.description.length > 0)
      : undefined;

    try {
      await ctx.runMutation(internal.rooms.setGuidedPopupDirective, {
        messageId,
        mode,
        title,
        ...(subtitle ? { subtitle } : {}),
        ...(initialPrompt ? { initialPrompt } : {}),
        ...(rawSteps && rawSteps.length > 0 ? { steps: rawSteps } : {}),
        actingUserId: boardContext.actingUserId,
      });
      await ctx.runMutation(internal.crm_copilot.appendStepInternal, {
        messageId,
        label: `Opened GIA Guided Pop-Up: ${title}`,
        status: "done",
      });
      return JSON.stringify({
        ok: true,
        mode,
        title,
        message: "Guided Pop-Up opened on the user's screen.",
      });
    } catch (err) {
      return `Could not open guided pop-up: ${err instanceof Error ? err.message : "unknown error"}`;
    }
  }

  return undefined;
}
