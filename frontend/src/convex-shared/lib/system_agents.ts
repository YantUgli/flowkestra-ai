import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { cleanConfig, DEFAULT_CONFIG } from "./agent_config";
import {
  GIA_COLOR,
  GIA_DEFAULT_NAME,
  GIA_DESCRIPTION,
  GIA_ROLE,
  GIA_STARTER_PROMPTS,
  extractCustomInstructionsTail,
  isGia,
} from "./gia";
import {
  buildCompanyInterviewGreeting,
  buildWorkspaceReadyGreeting,
} from "./onboarding_script";
import { loadWorkspaceSettings } from "./workspace_settings";

const MAX_AGENTS_SCAN = 200;

const LEGACY_GIA_NAMES = new Set([
  "chief of staff",
  "growth assistant",
  "marketing strategist",
  "gaia",
]);

const LEGACY_GIA_STARTER_PROMPT_SET = new Set([
  "Walk me through setting up my workspace step by step.",
  "Check our marketing and suggest what to fix first.",
  "What AI teammates should we create for our business?",
]);

const LEGACY_LEAKED_GREETING_RE = /no (?:fixed|rigid) templates or forced labels/i;

async function refreshUntouchedLegacyGiaGreetings(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
  giaName: string,
): Promise<void> {
  const rooms = await ctx.db
    .query("rooms")
    .withIndex("by_workspace_and_last_message", (q) => q.eq("workspaceId", workspaceId))
    .take(50);
  const officeRoom = rooms.find(
    (r) => r.roomKind === "app" && r.appSlug === "workspace-office",
  );
  if (!officeRoom) return;

  const recentMsgs = await ctx.db
    .query("roomMessages")
    .withIndex("by_room", (q) => q.eq("roomId", officeRoom._id))
    .order("desc")
    .take(20);
  const staleMsgs = recentMsgs.filter(
    (m) =>
      m.sender.type === "agent" &&
      m.threadId !== undefined &&
      LEGACY_LEAKED_GREETING_RE.test(m.content),
  );
  if (staleMsgs.length === 0) return;

  const [workspace, docs, demoContacts, demoCatalog] = await Promise.all([
    ctx.db.get("workspaces", workspaceId),
    ctx.db
      .query("knowledgeDocs")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
      .take(1),
    ctx.db
      .query("crmContacts")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
      .take(10),
    ctx.db
      .query("crmCatalogItems")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
      .take(10),
  ]);
  const companyName = workspace?.name?.trim() || "your company";
  const isConfigured = docs.length > 0 || demoCatalog.length > 0 || demoContacts.length > 0;
  const hasSampleData =
    demoContacts.some((c) => c.isDemo === true) ||
    demoCatalog.some((c) => c.isDemo === true);

  const seenThreads = new Set<string>();
  for (const stale of staleMsgs) {
    if (!stale.threadId) continue;
    const key = String(stale.threadId);
    if (seenThreads.has(key)) continue;
    seenThreads.add(key);

    const threadMsgs = await ctx.db
      .query("roomMessages")
      .withIndex("by_room_and_thread", (q) =>
        q.eq("roomId", officeRoom._id).eq("threadId", stale.threadId!),
      )
      .take(20);
    if (threadMsgs.some((m) => m.sender.type === "user")) continue;

    await ctx.db.patch("roomMessages", stale._id, {
      content: isConfigured
        ? buildWorkspaceReadyGreeting(companyName, giaName, hasSampleData)
        : buildCompanyInterviewGreeting(companyName, giaName),
    });
  }
}

export async function ensureGiaForWorkspace(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
  actorUserId?: Id<"users">,
): Promise<Id<"agents">> {
  const existingAgents = await ctx.db
    .query("agents")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .take(MAX_AGENTS_SCAN);
  const existing = existingAgents.find((a) => isGia(a));
  if (existing) {
    const patch: Partial<typeof existing> = {};
    if (LEGACY_GIA_NAMES.has(existing.name.trim().toLowerCase())) {
      patch.name = GIA_DEFAULT_NAME;
    }
    if (!existing.enabled) {
      patch.enabled = true;
    }
    if (existing.color !== GIA_COLOR) {
      patch.color = GIA_COLOR;
    }
    if (existing.description !== GIA_DESCRIPTION) {
      patch.description = GIA_DESCRIPTION;
    }
    const cleanedTail = extractCustomInstructionsTail(existing, existing.instructions);
    if (cleanedTail !== existing.instructions) {
      patch.instructions = cleanedTail;
    }
    const existingPrompts = existing.starterPrompts ?? [];
    if (
      existingPrompts.length === 0 ||
      (existingPrompts.length === LEGACY_GIA_STARTER_PROMPT_SET.size &&
        existingPrompts.every((p) => LEGACY_GIA_STARTER_PROMPT_SET.has(p)))
    ) {
      patch.starterPrompts = GIA_STARTER_PROMPTS;
    }
    const currentTags = existing.tags ?? [];
    if (!currentTags.includes("gia") || !currentTags.includes("built-in")) {
      const nextTags = [
        "gia",
        "built-in",
        ...currentTags.filter((t) => t !== "gia" && t !== "built-in"),
      ].slice(0, 10);
      patch.tags = nextTags;
    }
    if (existing.integrations?.includes("web_search")) {
      patch.integrations = existing.integrations.map((s) =>
        s === "web_search" ? "web" : s,
      );
    }
    if (Object.keys(patch).length > 0) {
      await ctx.db.patch("agents", existing._id, patch);
    }
    await refreshUntouchedLegacyGiaGreetings(
      ctx,
      workspaceId,
      patch.name ?? existing.name,
    );
    return existing._id;
  }

  const settings = await loadWorkspaceSettings(ctx, workspaceId);
  const config = cleanConfig({
    ...DEFAULT_CONFIG,
    useWorkspaceDefaults: true,
    model: "lite",
    maxRunsPerDay: settings.defaultMaxRunsPerDay,
    maxStepsPerRun: settings.defaultMaxStepsPerRun,
    description: GIA_DESCRIPTION,
    instructions: "",
    starterPrompts: GIA_STARTER_PROMPTS,
    tags: ["gia", "built-in"],
    enabled: true,
    integrations: ["web"],
  });

  const agentId = await ctx.db.insert("agents", {
    workspaceId,
    name: GIA_DEFAULT_NAME,
    color: GIA_COLOR,
    systemRole: GIA_ROLE,
    latestVersion: actorUserId ? 1 : undefined,
    ...config,
  });

  if (actorUserId) {
    await ctx.db.insert("agentVersions", {
      agentId,
      version: 1,
      config,
      publishedAt: new Date().toISOString(),
      publishedBy: actorUserId,
    });
  }

  return agentId;
}
