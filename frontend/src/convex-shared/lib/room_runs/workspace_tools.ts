import { api, internal } from "../../_generated/api";
import type { Id } from "../../_generated/dataModel";
import {
  browserSessionId,
  callBrowserGateway,
  formatVisualSnapshotForAgent,
} from "../../browser_actions";
import { runBusinessScanCore } from "../../business_scan";
import { LOOKUP_APP_GUIDE_TOOL_NAME, lookupAppGuide } from "../app_knowledge_map";
import { ASSISTANT_TOOL_NAMES, parseAssistantToolCall } from "../assistant_prompt";
import {
  LOOKUP_GROWTH_FRAMEWORK_TOOL_NAME,
  lookupGrowthFramework,
  type GrowthFrameworkLookupInput,
} from "../growth_framework_map";
import { HAND_OFF_TO_HUMAN_TOOL_NAME, sanitizeHandoffArgs } from "../handoff_tool";
import { findIntegration, getProviderForSlug, PROVIDER_LABELS } from "../integrations";
import {
  parseNavigateWorkspaceArgs,
  parseOnboardingDraftArgs,
  TOUR_PAGE_LABELS,
  TOUR_PAGE_ROUTES,
} from "../onboarding_script";
import { NO_REPLY } from "../room_prompt";
import {
  sanitizeSafeImageUrl,
  sanitizeSupportReportDraftInput,
} from "../support_report";
import {
  BUILDER_GAP_MODULE_LABELS,
  sanitizeLogBuilderGapInput,
} from "../builder_gap";
import { sanitizeUiActionPlanInput } from "../ui_snapshot";
import type { RoomToolDispatchResult, RoomToolHandlerContext } from "./types";

export type InternalOmniPublicRoute = {
  kind: "form" | "landing" | "whatsapp" | "booking" | "chatbot";
  slug: string;
  path: string;
};

/**
 * Recognizes internal OMNI public routes (`/f/:slug`, `/p/:slug`, `/wa/:slug`,
 * `/book/:slug`, `/chat/:slug`) whether passed as relative paths or full URLs on
 * the app's own domain, so agents can verify live public forms/pages directly via
 * Convex even when the Playwright Browser Gateway is offline.
 */
export function parseInternalOmniPublicRoute(rawUrl: string): InternalOmniPublicRoute | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let pathname: string;
  if (trimmed.startsWith("/")) {
    pathname = trimmed.split(/[?#]/, 1)[0] ?? "";
  } else {
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    const configuredHosts = [
      process.env.SITE_URL,
      process.env.CONVEX_SITE_URL,
    ]
      .map((u) => {
        if (!u) return null;
        try {
          return new URL(u).hostname.toLowerCase();
        } catch {
          return null;
        }
      })
      .filter((h): h is string => Boolean(h));
    const isAppHost =
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "growthteam.id" ||
      host.endsWith(".growthteam.id") ||
      configuredHosts.includes(host);
    if (!isAppHost) return null;
    pathname = parsed.pathname;
  }

  const m = /^\/(f|p|wa|book|chat)\/([a-z0-9][a-z0-9_-]{0,99})\/?$/i.exec(pathname);
  if (!m) return null;
  const prefix = m[1]!.toLowerCase();
  const slug = m[2]!.toLowerCase();
  const kindMap: Record<string, InternalOmniPublicRoute["kind"]> = {
    f: "form",
    p: "landing",
    wa: "whatsapp",
    book: "booking",
    chat: "chatbot",
  };
  const kind = kindMap[prefix];
  if (!kind) return null;
  return { kind, slug, path: `/${prefix}/${slug}` };
}

async function verifyInternalOmniPublicRoute(
  ctx: RoomToolHandlerContext["ctx"],
  route: InternalOmniPublicRoute,
): Promise<string> {
  if (route.kind === "form") {
    const form = await ctx.runQuery(api.crm_intake.getPublicLeadForm, {
      slug: route.slug,
    });
    if (!form) {
      return `Public OMNI Form Check (${route.path}): NOT FOUND. No form exists at "${route.path}". Check the slug in Marketing -> Forms.`;
    }
    const isLive = form.status === "active";
    const fieldSummary = (form.fields ?? [])
      .slice(0, 15)
      .map(
        (f: { label?: string; type?: string; required?: boolean }, idx: number) =>
          `  ${idx + 1}. ${f.label || "Field"} (${f.type || "text"}${f.required ? ", required" : ""})`,
      )
      .join("\n");
    return [
      `Public OMNI Form Verification (Direct Read-Only Check — no submission made):`,
      `Path: ${route.path}`,
      `Status: ${isLive ? "LIVE (publicly reachable & ready for visitors)" : `PAUSED (${form.status}) — visitors cannot submit until reactivated`}`,
      `Form Name: ${form.name}`,
      `Display Title: ${form.title}`,
      form.description ? `Description: ${form.description}` : "",
      `Embed Mode: ${form.embedMode} | Submit Button: "${form.submitButtonText}"`,
      `Fields (${form.fields?.length ?? 0}):`,
      fieldSummary || "  (no fields configured yet)",
      `Landing Page Embed Tag: <div data-omni-form="${form.slug}"></div>`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (route.kind === "landing") {
    const page = await ctx.runQuery(api.landing_pages.getPublicLandingPageBySlug, {
      slug: route.slug,
    });
    if (!page) {
      return `Public Landing Page Check (${route.path}): NOT PUBLICLY VISIBLE (either still in Draft / Unpublished, or slug does not exist). Visitors opening "${route.path}" without signing in will see a Page Not Found screen.`;
    }
    const htmlLen = page.htmlContent?.length ?? 0;
    const embeddedForms = [
      ...new Set(
        [...(page.htmlContent ?? "").matchAll(/data-omni-form=["']([a-z0-9-]+)["']/gi)].map(
          (m) => m[1]!,
        ),
      ),
    ];
    return [
      `Public Landing Page Verification (Direct Read-Only Check):`,
      `Path: ${route.path}`,
      `Status: LIVE (publicly visible to visitors)`,
      `Title: ${page.title}`,
      page.seoTitle ? `SEO Title: ${page.seoTitle}` : "",
      page.seoDescription ? `SEO Description: ${page.seoDescription}` : "",
      `Render Mode: ${page.renderMode} | HTML Size: ${htmlLen} chars`,
      embeddedForms.length > 0
        ? `Embedded OMNI Forms: ${embeddedForms.map((s) => `/f/${s}`).join(", ")}`
        : "Embedded OMNI Forms: none",
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (route.kind === "whatsapp") {
    const rot = await ctx.runQuery(api.crm_intake.getPublicRotatorLink, {
      slug: route.slug,
    });
    if (!rot) {
      return `Public WhatsApp Link Check (${route.path}): NOT FOUND. No WhatsApp rotator link exists at "${route.path}".`;
    }
    return [
      `Public WhatsApp Link Verification (Direct Read-Only Check):`,
      `Path: ${route.path}`,
      `Status: ${rot.status === "active" ? "LIVE (active)" : `PAUSED (${rot.status})`}`,
      `Name: ${rot.name}`,
    ].join("\n");
  }

  if (route.kind === "booking") {
    const booking = await ctx.runQuery(api.crm_bookings.getPublicBookingPage, {
      slug: route.slug,
    });
    if (!booking) {
      return `Public Booking Page Check (${route.path}): NOT FOUND. No booking page exists at "${route.path}".`;
    }
    return [
      `Public Booking Page Verification (Direct Read-Only Check):`,
      `Path: ${route.path}`,
      `Status: ${booking.status === "active" ? "LIVE (active)" : `PAUSED (${booking.status})`}`,
      `Title: ${booking.title || booking.name}`,
    ].join("\n");
  }

  const bot = await ctx.runQuery(api.chatbots.getPublicChatbot, {
    slug: route.slug,
  });
  if (!bot) {
    return `Public AI Chatbot Check (${route.path}): NOT FOUND. No chatbot widget exists at "${route.path}".`;
  }
  return [
    `Public AI Chatbot Verification (Direct Read-Only Check):`,
    `Path: ${route.path}`,
    `Status: ${bot.status === "active" && !bot.agentPaused ? "LIVE (active)" : `PAUSED (widget=${bot.status}, agentPaused=${bot.agentPaused})`}`,
    `Name: ${bot.name} (Agent: ${bot.agentName})`,
  ].join("\n");
}

export async function stageIntegrationRequest(
  toolCtx: RoomToolHandlerContext,
  opts: {
    slug: string;
    reason?: string;
    errorCode?: "INTEGRATION_NOT_CONNECTED" | "INTEGRATION_RECONNECT_REQUIRED";
  },
): Promise<string> {
  const { ctx, messageId, boardContext } = toolCtx;
  if (!boardContext.workspaceId || !boardContext.actingUserId || boardContext.isLounge) {
    return "Unable to request integration access in this context.";
  }
  const def = findIntegration(opts.slug);
  if (!def || def.slug === "web") {
    return `Unknown or unsupported integration slug: ${opts.slug}`;
  }
  const provider = getProviderForSlug(def.slug) ?? def.slug;
  const providerLabel = PROVIDER_LABELS[provider] ?? def.name;
  const conns = (await ctx.runQuery(internal.connections.getAllForWorkspaceInternal, {
    workspaceId: boardContext.workspaceId,
    agentId: boardContext.isProjectAgent ? boardContext.agentId : undefined,
  })) as Array<{ provider: string; agentId?: Id<"agents">; status: string }>;
  const hasConn = conns.some(
    (c) =>
      c.provider === provider &&
      c.status === "connected" &&
      (boardContext.isProjectAgent
        ? c.agentId === boardContext.agentId
        : !c.agentId || c.agentId === boardContext.agentId),
  );
  const kind =
    opts.errorCode === "INTEGRATION_RECONNECT_REQUIRED"
      ? ("reconnect_provider" as const)
      : !hasConn
        ? boardContext.isProjectAgent
          ? ("connect_agent_provider" as const)
          : ("connect_workspace_provider" as const)
        : ("grant_agent_slug" as const);
  await ctx.runMutation(internal.rooms.appendIntegrationRequest, {
    messageId,
    request: {
      id: crypto.randomUUID(),
      kind,
      provider,
      providerLabel,
      slug: def.slug,
      slugLabel: def.name,
      agentId: boardContext.agentId,
      agentName: boardContext.agentName,
      isProjectAgent: boardContext.isProjectAgent,
      ...(opts.reason ? { reason: opts.reason.slice(0, 240) } : {}),
      status: "pending",
    },
  });
  const actionLabel =
    kind === "grant_agent_slug"
      ? `Grant ${boardContext.agentName} Access to ${def.name}`
      : kind === "reconnect_provider"
        ? `Reconnect ${providerLabel}`
        : boardContext.isProjectAgent
          ? `Connect ${providerLabel} for ${boardContext.agentName}`
          : `Connect ${providerLabel}`;
  return `Staged a 1-click '${actionLabel}' button in chat for the user. Explain briefly that you're ready once they click it, and do not claim the external action succeeded.`;
}

export async function handleWorkspaceTool(
  toolCtx: RoomToolHandlerContext,
  name: string,
  rawArguments: string,
): Promise<RoomToolDispatchResult> {
  const {
    ctx,
    messageId,
    imageDataUrl,
    boardContext,
    activeAgent,
    onboarding,
    canHandoffToHuman,
    stagedProposals,
    runState,
    emitToolProgress,
  } = toolCtx;

  const sessionId = browserSessionId(boardContext.roomId, boardContext.activeCanvasItemId);

  if (name === HAND_OFF_TO_HUMAN_TOOL_NAME && canHandoffToHuman && boardContext.workspaceId) {
    if (runState.roomHandedOff) {
      return "Handoff already recorded. Send one brief reassuring message letting the person know a teammate is stepping in.";
    }
    const sanitized = sanitizeHandoffArgs(rawArguments);
    if (!sanitized.ok) return sanitized.error;
    const res = await ctx.runMutation(internal.notifications.recordRoomHandoffInternal, {
      workspaceId: boardContext.workspaceId,
      roomId: boardContext.feedRoomId,
      ...(boardContext.threadId ? { threadId: boardContext.threadId } : {}),
      agentId: boardContext.agentId,
      reason: sanitized.reason,
      inquirySummary: sanitized.inquirySummary,
      stepsTaken: sanitized.stepsTaken,
    });
    if (!res.ok) return res.reason;
    runState.roomHandedOff = true;
    return "Human handoff recorded and the agent's manager has been notified with full context. Send one calm, brief reply letting the person know a teammate will pick this up directly from here.";
  }

  if (name === "transfer_room_lead" && !boardContext.isLounge) {
    let parsed: { targetAgentName?: unknown };
    try {
      parsed = JSON.parse(rawArguments) as { targetAgentName?: unknown };
    } catch {
      return "Invalid JSON arguments for transfer_room_lead.";
    }
    const targetAgentName =
      typeof parsed.targetAgentName === "string" ? parsed.targetAgentName.trim() : "";
    if (!targetAgentName) return "targetAgentName is required.";
    const res = await ctx.runMutation(internal.rooms.handoffLeadFromRun, {
      sourceMessageId: messageId,
      targetAgentName,
    });
    if (!res.ok) return res.reason ?? "Could not transfer room lead.";
    return `Handed over room leadership to ${res.agentName}. Now output ONLY "${NO_REPLY}" so ${res.agentName} takes the floor cleanly.`;
  }

  if (name === "send_facilitator_brief" && boardContext.facilitatorMode && boardContext.agentId) {
    let parsed: {
      category?: unknown;
      message?: unknown;
      suggestedPrompts?: unknown;
    };
    try {
      parsed = JSON.parse(rawArguments) as {
        category?: unknown;
        message?: unknown;
        suggestedPrompts?: unknown;
      };
    } catch {
      return "Invalid JSON arguments for send_facilitator_brief.";
    }
    const msgText = typeof parsed.message === "string" ? parsed.message.trim() : "";
    if (!msgText) return "Brief message cannot be empty.";
    const allowedCategories = new Set([
      "observation",
      "tension",
      "suggestion",
      "summary",
      "general",
    ]);
    const category =
      typeof parsed.category === "string" && allowedCategories.has(parsed.category)
        ? (parsed.category as
            | "observation"
            | "tension"
            | "suggestion"
            | "summary"
            | "general")
        : "observation";
    const suggestedPrompts = Array.isArray(parsed.suggestedPrompts)
      ? parsed.suggestedPrompts
          .filter((item): item is string => typeof item === "string")
          .slice(0, 3)
      : undefined;
    await ctx.runMutation(internal.facilitator.insertAgentBrief, {
      roomId: boardContext.roomId,
      threadId: boardContext.threadId,
      agentId: boardContext.agentId,
      linkedRoomMessageId: messageId,
      category,
      content: msgText,
      suggestedPrompts,
    });
    return "Delivered private coaching brief to facilitator's phone (hidden from main room chat).";
  }

  if (name === "update_onboarding_draft" && onboarding?.active) {
    const patch = parseOnboardingDraftArgs(rawArguments, onboarding.isAdmin);
    if (!patch) return "No valid onboarding fields were provided.";
    await ctx.runMutation(internal.onboarding.applyAgentDraftPatch, {
      workspaceId: onboarding.workspaceId,
      userId: onboarding.userId,
      mode: onboarding.mode,
      patch,
    });
    return `Saved onboarding draft (${Object.keys(patch).join(", ")}).`;
  }

  if (name === "navigate_workspace") {
    const nav = parseNavigateWorkspaceArgs(rawArguments);
    if (!nav) return "Invalid workspace page.";
    const route = TOUR_PAGE_ROUTES[nav.page];
    const label = TOUR_PAGE_LABELS[nav.page] ?? nav.page;
    const shouldDriveTour = Boolean(
      (onboarding?.active || onboarding?.tourActive || nav.startTour || nav.finishTour) &&
        boardContext.workspaceId &&
        boardContext.actingUserId,
    );
    if (!shouldDriveTour) {
      await ctx.runMutation(internal.rooms.setWorkspaceNavDirective, {
        messageId,
        page: nav.page,
        route,
        label,
      });
    }
    let navResult: {
      route: string;
      tourNavSeq: number;
      tourThreadId: string | null;
      stopIndex?: number;
      stopLabel?: string;
      totalStops: number;
    } | null = null;
    if (shouldDriveTour && boardContext.workspaceId && boardContext.actingUserId) {
      navResult = await ctx.runMutation(internal.onboarding.navigateForTour, {
        workspaceId: onboarding?.workspaceId ?? boardContext.workspaceId,
        userId: onboarding?.userId ?? boardContext.actingUserId,
        page: nav.page,
        startTour: nav.startTour,
        finishTour: nav.finishTour,
        tourIntro: nav.tourIntro,
      });
    }
    if (nav.startTour) {
      const stepNum = (navResult?.stopIndex ?? 0) + 1;
      const totalStops = navResult?.totalStops ?? 7;
      const startedLabel = navResult?.stopLabel || label;
      return `Started the live Follow-Me Guided Tour at Step ${stepNum} of ${totalStops} (${startedLabel}) — top progress bar, automatic screen navigation, and right-pane walkthrough are now active.`;
    }
    if (nav.finishTour) {
      return `Finished the live Follow-Me Guided Tour cleanly.`;
    }
    return boardContext.canAct || shouldDriveTour
      ? `Navigated user screen to ${label}.`
      : `Staged clickable navigation link to ${label} (Act/Follow-Me is paused).`;
  }

  if (name === LOOKUP_APP_GUIDE_TOOL_NAME) {
    let topic: string | undefined;
    try {
      const parsed = JSON.parse(rawArguments || "{}") as { topic?: unknown };
      if (typeof parsed.topic === "string") topic = parsed.topic;
    } catch {
      // Fall back to full topic index.
    }
    return lookupAppGuide(topic);
  }

  if (name === LOOKUP_GROWTH_FRAMEWORK_TOOL_NAME) {
    const input: GrowthFrameworkLookupInput = {};
    try {
      const parsed = JSON.parse(rawArguments || "{}") as Record<string, unknown>;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        if (typeof parsed.query === "string") {
          const trimmed = parsed.query.trim().slice(0, 120);
          if (trimmed) input.query = trimmed;
        }
        if (
          parsed.customerType === "b2b" ||
          parsed.customerType === "b2c" ||
          parsed.customerType === "both"
        ) {
          input.customerType = parsed.customerType;
        }
        if (parsed.scope === "evergreen" || parsed.scope === "campaign") {
          input.scope = parsed.scope;
        }
      }
    } catch {
      // Fall back to full methodology overview.
    }
    return lookupGrowthFramework(input);
  }

  if (
    name === ASSISTANT_TOOL_NAMES.proposeSop ||
    name === ASSISTANT_TOOL_NAMES.proposeRule
  ) {
    const proposal = parseAssistantToolCall(name, rawArguments, activeAgent);
    if (!proposal) {
      return "Could not parse proposal fields. Check required fields and try again.";
    }
    stagedProposals.push(proposal);
    await ctx.runMutation(internal.rooms.setProposals, {
      messageId,
      proposals: stagedProposals,
    });
    return `Staged "${proposal.title}" as a 1-click card in chat for human approval.`;
  }

  if (name === "list_workspace_canvas_tabs" && boardContext.workspaceId) {
    let parsed: { query?: unknown; kind?: unknown; includeArchivedRooms?: unknown } = {};
    try {
      parsed = JSON.parse(rawArguments || "{}") as typeof parsed;
    } catch {
      parsed = {};
    }
    const query =
      typeof parsed.query === "string" && parsed.query.trim()
        ? parsed.query.trim().slice(0, 120)
        : undefined;
    const validKinds = ["doc", "code", "web", "board"] as const;
    const kind =
      typeof parsed.kind === "string" &&
      validKinds.includes(parsed.kind as (typeof validKinds)[number])
        ? (parsed.kind as (typeof validKinds)[number])
        : undefined;
    const tabs = await ctx.runQuery(internal.projects.listWorkspaceCanvasTabsInternal, {
      workspaceId: boardContext.workspaceId,
      ...(query ? { query } : {}),
      ...(kind ? { kind } : {}),
      includeArchivedRooms: Boolean(parsed.includeArchivedRooms),
    });
    if (tabs.length === 0) {
      return query
        ? `No Project Canvas tabs matched "${query}" across this workspace.`
        : "No Project Canvas tabs found across this workspace.";
    }
    const lines = tabs.map(
      (t, idx) =>
        `${idx + 1}. "${t.title}" | kind=${t.kind} | itemId="${t.itemId}" | owningRoom="${t.roomName}" (${t.roomCategory}) | updated=${t.updatedAt}`,
    );
    return [
      `Found ${tabs.length} Project Canvas tab(s) across workspace rooms:`,
      ...lines,
      "To delete a specific tab safely, call `propose_delete_canvas_tab` with its exact `itemId` so the user gets a 1-click confirmation card.",
    ].join("\n");
  }

  if (name === "propose_delete_canvas_tab" && boardContext.workspaceId) {
    let parsed: { itemId?: unknown; reason?: unknown };
    try {
      parsed = JSON.parse(rawArguments) as { itemId?: unknown; reason?: unknown };
    } catch {
      return "Invalid JSON arguments for propose_delete_canvas_tab.";
    }
    const rawItemId = typeof parsed.itemId === "string" ? parsed.itemId.trim() : "";
    if (!rawItemId) {
      return "itemId is required. Call list_workspace_canvas_tabs first to look up the exact itemId.";
    }
    const targetTab = await ctx.runQuery(internal.projects.getCanvasItemForDeleteInternal, {
      workspaceId: boardContext.workspaceId,
      itemId: rawItemId,
    });
    if (!targetTab) {
      return `No Project Canvas tab found with itemId "${rawItemId}" in this workspace. Call list_workspace_canvas_tabs to verify the exact ID before proposing deletion.`;
    }
    const reason =
      typeof parsed.reason === "string" && parsed.reason.trim()
        ? parsed.reason.trim().slice(0, 400)
        : `Delete only the "${targetTab.title}" (${targetTab.kind}) Canvas tab from "${targetTab.roomName}". Marketing briefs and Landing Page Studio drafts remain untouched.`;
    const proposal = {
      id: crypto.randomUUID(),
      kind: "delete_canvas_tab" as const,
      title: `Delete Canvas Tab: ${targetTab.title}`.slice(0, 120),
      subtitle: `Owning room: ${targetTab.roomName} (${targetTab.roomCategory}) · Type: ${targetTab.kind.toUpperCase()} · ID: ${targetTab.itemId}`,
      body: `${reason}\n\nSafety guarantee: Deletes ONLY this single Project Canvas tab. Marketing briefs, Landing Page Studio drafts, and all other tabs stay untouched.`,
      payloadJson: JSON.stringify({
        itemId: targetTab.itemId,
        roomId: targetTab.roomId,
        roomName: targetTab.roomName,
        tabTitle: targetTab.title,
        tabKind: targetTab.kind,
      }),
      status: "pending" as const,
    };
    stagedProposals.push(proposal);
    await ctx.runMutation(internal.rooms.setProposals, {
      messageId,
      proposals: stagedProposals,
    });
    return `Staged a 1-click delete confirmation card for "${targetTab.title}" (${targetTab.kind}, id="${targetTab.itemId}") in "${targetTab.roomName}" (${targetTab.roomCategory}). Ask the user to click Approve Delete on the card below — nothing has been deleted yet.`;
  }

  if (name === "browser_open") {
    let parsed: { url?: string };
    try {
      parsed = JSON.parse(rawArguments) as { url?: string };
    } catch {
      return "Invalid JSON arguments for browser_open.";
    }
    const rawUrl = parsed.url?.trim();
    if (!rawUrl) return "Provide a URL to open.";

    const internalRoute = parseInternalOmniPublicRoute(rawUrl);
    if (internalRoute && rawUrl.startsWith("/")) {
      return await verifyInternalOmniPublicRoute(ctx, internalRoute);
    }

    const snap = await callBrowserGateway("/session/navigate", {
      sessionId,
      url: rawUrl,
    });
    if (!snap.ok && internalRoute) {
      return await verifyInternalOmniPublicRoute(ctx, internalRoute);
    }
    if (!snap.ok && /Browser Gateway unavailable|ECONNREFUSED|connection refused/i.test(snap.error ?? "")) {
      return `Live Browser Gateway is not running in this environment, so live browser rendering is unavailable for "${rawUrl}". Use \`web_read\` or \`inspect_reference_website\` for public https:// pages, or ask the user to paste a screenshot if you need to inspect visual styling. Do not retry \`browser_open\` in a loop.`;
    }
    return formatVisualSnapshotForAgent(snap);
  }

  if (name === "browser_read") {
    const snap = await callBrowserGateway("/session/state", {
      sessionId,
      ...(boardContext.activeBrowserUrl ? { url: boardContext.activeBrowserUrl } : {}),
    });
    if (!snap.ok && /Browser Gateway unavailable|ECONNREFUSED|connection refused/i.test(snap.error ?? "")) {
      return "Live Browser Gateway is not running in this environment. Use the active Studio / Workspace screen context already attached to this conversation or direct workspace read tools instead — do not retry `browser_read`.";
    }
    return formatVisualSnapshotForAgent(snap);
  }

  if (name === "browser_act") {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments) as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for browser_act.";
    }
    const snap = await callBrowserGateway("/session/act", {
      sessionId,
      ...parsed,
    });
    return formatVisualSnapshotForAgent(snap);
  }

  if (name === "propose_ui_actions") {
    const res = sanitizeUiActionPlanInput(rawArguments, {
      canAct: boardContext.canAct,
      agentId: boardContext.agentId,
      agentName: boardContext.agentName,
      agentColor: boardContext.agentColor,
    });
    if (!res.ok) {
      return `Invalid UI action plan: ${res.error}`;
    }
    await emitToolProgress("Preparing Inspector steps...");
    await ctx.runMutation(internal.rooms.setUiActionPlan, {
      messageId,
      plan: res.plan,
    });
    if (res.plan.requiresApproval) {
      return `Proposed UI action plan "${res.plan.summary}" (${res.plan.steps.length} steps) for user approval before execution.`;
    }
    if (res.plan.mode === "inspect") {
      return `Queued approved UI inspection plan "${res.plan.summary}" (${res.plan.steps.length} steps). Give a brief status line now — once the Inspector opens the screen, you will automatically receive the fresh snapshot to continue.`;
    }
    return `Queued approved UI action plan "${res.plan.summary}" (${res.plan.steps.length} steps) for live cursor execution.`;
  }

  if (name === "propose_support_report") {
    if (!boardContext.actingUserId) {
      return "Unable to draft a Support & Feedback report without a signed-in user.";
    }
    let parsedExplicitShot: string | undefined;
    try {
      const rawObj = JSON.parse(rawArguments) as Record<string, unknown>;
      if (typeof rawObj?.screenshotUrl === "string") {
        parsedExplicitShot = sanitizeSafeImageUrl(rawObj.screenshotUrl);
      }
    } catch {
      // handled by sanitizer
    }

    let defaultScreenshotUrl =
      parsedExplicitShot ?? sanitizeSafeImageUrl(boardContext.latestAttachedAssetUrl);
    let defaultScreenshotStorageId =
      !parsedExplicitShot && defaultScreenshotUrl
        ? boardContext.latestAttachedAssetStorageId
        : undefined;

    if (!defaultScreenshotUrl && imageDataUrl?.startsWith("data:image/")) {
      const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/i.exec(
        imageDataUrl.trim(),
      );
      if (match && match[2].length <= 14_000_000) {
        try {
          const mime =
            match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
          const binary = atob(match[2]);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i += 1) {
            bytes[i] = binary.charCodeAt(i);
          }
          const blob = new Blob([bytes], { type: mime });
          const storedId = await ctx.storage.store(blob);
          const resolvedUrl = await ctx.storage.getUrl(storedId);
          if (resolvedUrl) {
            defaultScreenshotUrl = resolvedUrl;
            defaultScreenshotStorageId = storedId;
          }
        } catch {
          // Ignore malformed screenshot payload; still allow text bug draft
        }
      }
    }

    const res = sanitizeSupportReportDraftInput(rawArguments, {
      pagePath: boardContext.pagePath,
      pageTitle: boardContext.pageTitle,
      workspaceName: boardContext.workspaceName,
      screenshotUrl: defaultScreenshotUrl,
      screenshotStorageId: defaultScreenshotStorageId,
      agentId: boardContext.agentId,
      agentName: boardContext.agentName,
    });
    if (!res.ok) {
      return `Invalid support report draft: ${res.error}`;
    }
    await emitToolProgress("Drafting Support & Feedback report...");
    await ctx.runMutation(internal.rooms.setSupportReportDraft, {
      messageId,
      draft: res.draft,
    });
    return `Drafted ${res.draft.kind} report "${res.draft.title}" for user approval. Do NOT claim it is logged yet — show the draft details concisely in chat and ask the user to click "Approve & Add to Report" or reply to confirm.`;
  }

  if (name === "confirm_pending_support_report") {
    if (!boardContext.actingUserId) {
      return "Unable to confirm Support & Feedback report without a signed-in user.";
    }
    const res = await ctx.runMutation(internal.rooms.approveLatestPendingSupportDraft, {
      roomId: boardContext.feedRoomId,
      threadId: boardContext.threadId,
      userId: boardContext.actingUserId,
      excludeMessageId: messageId,
    });
    if (!res.ok) {
      return res.error;
    }
    return `Logged ${res.kind} report "${res.title}" to the user's Support & Feedback document.`;
  }

  if (name === "log_builder_gap") {
    if (!boardContext.isPlatformAdmin || !boardContext.actingUserId || boardContext.isLounge) {
      return "Builder Gap Inbox logging is restricted to Platform Admins inside workspace rooms.";
    }
    const sanitized = sanitizeLogBuilderGapInput(rawArguments, {
      pagePath: boardContext.pagePath,
      pageTitle: boardContext.pageTitle,
      buildTargetTab: boardContext.buildTargetTab,
      appSlug: boardContext.appSlug,
      roomKind: boardContext.roomKind,
      marketingKind: boardContext.marketingKind,
    });
    if (!sanitized.ok) {
      return `Invalid builder gap report: ${sanitized.error}`;
    }
    await emitToolProgress("Logging capability gap to Builder Gap Inbox...");
    const saved = await ctx.runMutation(internal.builder_gaps.createFromAgentRun, {
      ...(boardContext.workspaceId ? { workspaceId: boardContext.workspaceId } : {}),
      workspaceName: boardContext.workspaceName,
      roomId: boardContext.feedRoomId,
      messageId,
      reportedByUserId: boardContext.actingUserId,
      reportedByAgentId: boardContext.agentId,
      reportedByAgentName: boardContext.agentName,
      ...sanitized.data,
    });
    const modLabel = BUILDER_GAP_MODULE_LABELS[sanitized.data.module] ?? sanitized.data.module;
    if (saved.deduplicated) {
      return `Builder Gap "${sanitized.data.title}" (${modLabel}) was already logged in this message (ticketId: ${saved.ticketId}).`;
    }
    return `Logged Builder Gap "${sanitized.data.title}" [${sanitized.data.severity.toUpperCase()} · ${modLabel}] to the internal Builder Gap Inbox (ticketId: ${saved.ticketId}). A live summary card is now shown in chat for the Platform Admin and Agy to review. Do not claim you edited code or fixed the app yourself.`;
  }

  if (name === "request_integration_access") {
    let parsedReq: { slug?: string; reason?: string };
    try {
      parsedReq = JSON.parse(rawArguments) as { slug?: string; reason?: string };
    } catch {
      parsedReq = {};
    }
    const slug = String(parsedReq.slug ?? "").trim();
    const reason = String(parsedReq.reason ?? "").trim() || undefined;
    return await stageIntegrationRequest(toolCtx, { slug, reason });
  }

  if (name === "stage_workspace_blueprint") {
    if (
      !boardContext.isGia ||
      boardContext.isLounge ||
      !boardContext.actingUserId ||
      !boardContext.workspaceId
    ) {
      return "Workspace blueprint scanning is only available to GIA inside an internal workspace.";
    }
    const authCheck = await ctx.runQuery(internal.business_scan.assertUserCanScanInternal, {
      workspaceId: boardContext.workspaceId,
      actingUserId: boardContext.actingUserId,
    });
    if (!authCheck.ok) {
      return authCheck.reason;
    }
    let parsedScan: {
      websiteUrl?: string;
      ownerPrompt?: string;
      industryOverride?: string;
      customerTypeOverride?: "b2c" | "b2b" | "both";
    } = {};
    try {
      parsedScan = JSON.parse(rawArguments) as typeof parsedScan;
    } catch {
      parsedScan = {};
    }
    await emitToolProgress("Scanning your business & drafting blueprint...");
    try {
      const { blueprintId, blueprint } = await runBusinessScanCore(ctx, {
        workspaceId: boardContext.workspaceId,
        userId: boardContext.actingUserId,
        workspaceName: authCheck.workspace.name,
        workspaceIndustry: authCheck.workspace.industry,
        workspaceCustomerType: authCheck.workspace.customerType,
        websiteUrl: parsedScan.websiteUrl,
        ownerPrompt: parsedScan.ownerPrompt,
        industryOverride: parsedScan.industryOverride,
        customerTypeOverride: parsedScan.customerTypeOverride,
      });
      const highlights = [
        `${blueprint.pipeline.stages.length} pipeline stages`,
        `${blueprint.catalogItems.length} catalog items`,
        "Quote widget & booking page",
        `Starter agent: ${blueprint.starterAgent.name}`,
      ];
      await ctx.runMutation(internal.rooms.setStagedBlueprintRef, {
        messageId,
        ref: {
          id: crypto.randomUUID(),
          blueprintId,
          title: `${blueprint.settings.businessName} Workspace Blueprint`,
          summary: blueprint.summary,
          detectedIndustry: blueprint.detectedIndustry,
          highlights,
          status: "pending",
        },
      });
      return `Staged a Workspace Blueprint preview card for "${blueprint.settings.businessName}" (${blueprint.detectedIndustry}, ${highlights.join(", ")}). Invite the user to click **Review & Apply Blueprint** on the card below to review and apply it to their workspace.`;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not scan business sources.";
      return `Unable to draft blueprint: ${msg}`;
    }
  }

  return undefined;
}

export async function runBaseIntegrationWithReconnectHandling(
  toolCtx: RoomToolHandlerContext,
  baseIntegrations: { run: (name: string, rawArguments: string) => Promise<string> },
  name: string,
  rawArguments: string,
): Promise<string> {
  const { boardContext } = toolCtx;
  const rawResult = await baseIntegrations.run(name, rawArguments);
  if (boardContext.actingUserId && !boardContext.isLounge) {
    try {
      const parsedOut = JSON.parse(rawResult) as {
        errorCode?: string;
        slug?: string;
        message?: string;
      };
      if (
        (parsedOut.errorCode === "INTEGRATION_NOT_CONNECTED" ||
          parsedOut.errorCode === "INTEGRATION_RECONNECT_REQUIRED") &&
        typeof parsedOut.slug === "string"
      ) {
        return await stageIntegrationRequest(toolCtx, {
          slug: parsedOut.slug,
          reason: parsedOut.message,
          errorCode: parsedOut.errorCode,
        });
      }
    } catch {
      // Non-JSON tool output; pass through as-is.
    }
  }
  return rawResult;
}
