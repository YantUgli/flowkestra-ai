import type { MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";

/** Records a structured, secret-free memory governance event in decisionLineage. */
export async function logMemoryLineage(
  ctx: MutationCtx,
  params: {
    workspaceId: Id<"workspaces">;
    userId?: Id<"users">;
    actorName: string;
    agentId?: Id<"agents">;
    agentName?: string;
    roomId?: Id<"rooms">;
    action:
      | "memory_saved"
      | "memory_proposed"
      | "memory_approved"
      | "memory_rejected"
      | "memory_superseded"
      | "memory_retracted"
      | "memory_rechecked"
      | "memory_access_changed"
      | "memory_blocked_secret";
    summary: string;
    outcome?: "allowed" | "blocked" | "needs_approval";
    resultNote?: string;
  },
): Promise<void> {
  await ctx.db.insert("decisionLineage", {
    workspaceId: params.workspaceId,
    ...(params.userId ? { userId: params.userId } : {}),
    actorName: params.actorName.slice(0, 80),
    ...(params.agentId ? { agentId: params.agentId } : {}),
    ...(params.agentName ? { agentName: params.agentName.slice(0, 80) } : {}),
    ...(params.roomId ? { roomId: params.roomId } : {}),
    action: params.action,
    summary: params.summary.slice(0, 260),
    outcome: params.outcome ?? "allowed",
    ...(params.resultNote ? { resultNote: params.resultNote.slice(0, 260) } : {}),
    createdAt: new Date().toISOString(),
  });
}

/** Sends a quiet alert to workspace Owners & Admins when a memory needs review. */
export async function notifyAdminsOfMemoryReview(
  ctx: MutationCtx,
  params: {
    workspaceId: Id<"workspaces">;
    title: string;
    summary: string;
    agentId?: Id<"agents">;
  },
): Promise<void> {
  const members = await ctx.db
    .query("workspaceMembers")
    .withIndex("by_workspace_and_user", (q) => q.eq("workspaceId", params.workspaceId))
    .take(50);
  const now = Date.now();
  const route = `/w/${params.workspaceId}/knowledge?tab=memory&view=review`;
  for (const m of members) {
    if (m.role !== "owner" && m.role !== "admin") continue;
    await ctx.db.insert("notifications", {
      workspaceId: params.workspaceId,
      userId: m.userId,
      kind: "memory_review",
      title: params.title.slice(0, 120),
      summary: params.summary.slice(0, 220),
      route,
      ...(params.agentId ? { agentId: params.agentId } : {}),
      createdAt: now,
    });
  }
}
