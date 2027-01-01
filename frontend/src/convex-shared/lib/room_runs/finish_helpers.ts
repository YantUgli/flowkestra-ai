import { internal } from "../../_generated/api";
import type { Doc, Id } from "../../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../../_generated/server";
import type { OnboardingStepCard } from "../../schema/rooms";
import { refundMessage } from "../billing";
import { findTourStopIndex, getTourStops } from "../onboarding_script";
import { dispatchRuns } from "../room_orchestrator";
import { NO_REPLY, parseMentions } from "../room_prompt";

export type FinishRunArgs = {
  messageId: Id<"roomMessages">;
  content: string;
  outcome: "done" | "error";
  error?: string;
  firstTokenMs?: number;
  latencyMs: number;
  contextMessages: number;
  promptTokens?: number;
  completionTokens?: number;
};

export async function executeFinishRun(
  ctx: MutationCtx,
  args: FinishRunArgs,
): Promise<null> {
  const message = await ctx.db.get("roomMessages", args.messageId);
  if (!message?.trace || message.status === "stopped") return null;
  const trace = {
    ...message.trace,
    contextMessages: args.contextMessages,
    firstTokenMs: args.firstTokenMs,
    latencyMs: args.latencyMs,
    promptTokens: args.promptTokens,
    completionTokens: args.completionTokens,
  };
  const silent = args.outcome === "done" && args.content.trim() === NO_REPLY;
  if (args.outcome === "error" || silent) {
    await ctx.db.patch("roomMessages", message._id, {
      status: silent ? "skipped" : "error",
      content: silent ? "" : args.content,
      error: args.error,
      trace,
    });
    if (args.outcome === "error" && message.status !== "error") {
      const room = await ctx.db.get("rooms", message.roomId);
      if (room) {
        await refundMessage(ctx, room.workspaceId);
      }
    }
    return null;
  }
  const room = await ctx.db.get("rooms", message.roomId);
  const participants = room
    ? (await Promise.all(room.participantAgentIds.map((id) => ctx.db.get("agents", id)))).filter(
        (a): a is Doc<"agents"> => a !== null,
      )
    : [];
  const mentioned = parseMentions(
    args.content,
    participants.map((a) => ({ id: a._id, name: a.name })),
  ) as Doc<"agents">["_id"][];
  const trimmedFinalContent = args.content.trim();
  // If an agent queued an `inspect` UI plan mid-run (e.g. Round 1) but kept running tools and
  // delivered a complete multi-sentence answer in the same turn, mark the stale inspect plan
  // superseded so the UI doesn't yank navigation or hang on an orphan `approved` plan.
  const staleMidRunInspectPlan =
    message.uiActionPlan &&
    message.uiActionPlan.mode === "inspect" &&
    message.uiActionPlan.status === "approved" &&
    !message.uiActionPlan.executedAt &&
    !message.uiActionPlan.resolvedAt &&
    (trimmedFinalContent.length > 260 || trimmedFinalContent.includes("\n\n"));

  await ctx.db.patch("roomMessages", message._id, {
    status: "done",
    content: trimmedFinalContent,
    mentionedAgentIds: mentioned,
    ...(staleMidRunInspectPlan && message.uiActionPlan
      ? {
          uiActionPlan: {
            ...message.uiActionPlan,
            status: "cancelled",
            resolvedAt: new Date().toISOString(),
            resolvedByName: "Completed directly",
          },
        }
      : {}),
    trace,
  });
  let onboardingStepCard: OnboardingStepCard | undefined;
  if (message.threadId) {
    const thread = await ctx.db.get("projectThreads", message.threadId);
    if (thread) {
      await ctx.db.patch("projectThreads", thread._id, {
        lastMessageAt: new Date().toISOString(),
      });
      if (thread.titleSource !== "manual" && thread.title !== "Project Brief") {
        const threadMsgs = await ctx.db
          .query("roomMessages")
          .withIndex("by_room_and_thread", (q) =>
            q.eq("roomId", message.roomId).eq("threadId", message.threadId),
          )
          .order("asc")
          .take(10);
        const completed = threadMsgs.filter(
          (m) => m.status === "done" && (m.sender.type === "user" || m.sender.type === "agent"),
        );
        if (completed.length >= 2 && (thread.title === "New chat" || completed.length <= 6)) {
          await ctx.scheduler.runAfter(0, internal.room_runs.synthesizeThreadTitle, {
            threadId: thread._id,
          });
        }
      }
      if (room && mentioned.length === 0 && thread.createdBy) {
        const threadOwnerId = thread.createdBy;
        const [onboardingProgress, membership] = await Promise.all([
          ctx.db
            .query("onboardingProgress")
            .withIndex("by_workspace_and_user", (q) =>
              q.eq("workspaceId", room.workspaceId).eq("userId", threadOwnerId),
            )
            .unique(),
          ctx.db
            .query("workspaceMembers")
            .withIndex("by_workspace_and_user", (q) =>
              q.eq("workspaceId", room.workspaceId).eq("userId", threadOwnerId),
            )
            .unique(),
        ]);
        const draft = onboardingProgress?.guidedDraft as Record<string, unknown> | undefined;
        const tourByRoomValues =
          draft?.tourThreadsByRoom &&
          typeof draft.tourThreadsByRoom === "object" &&
          !Array.isArray(draft.tourThreadsByRoom)
            ? Object.values(draft.tourThreadsByRoom as Record<string, unknown>)
            : [];
        const matchesTourThread =
          Boolean(membership) &&
          draft?.tourActive === true &&
          (message.threadId === draft.officeTourThreadId ||
            message.threadId === draft.meetingTourThreadId ||
            message.threadId === draft.tourThreadId ||
            tourByRoomValues.includes(message.threadId));
        if (matchesTourThread) {
          const isAdmin = membership?.role === "owner" || membership?.role === "admin";
          const tourVariant: "admin" | "member" =
            draft?.tourVariant === "member" || !isAdmin ? "member" : "admin";
          const stops = getTourStops(tourVariant === "admin");
          const rawIdx =
            typeof draft?.tourStopIndex === "number" && Number.isFinite(draft.tourStopIndex)
              ? draft.tourStopIndex
              : findTourStopIndex(
                  stops,
                  typeof draft?.tourRoute === "string" ? draft.tourRoute : "",
                );
          const safeIdx = Math.min(stops.length - 1, Math.max(0, Math.round(rawIdx)));
          const stop = stops[safeIdx];
          if (stop) {
            onboardingStepCard = {
              stepKey: stop.key,
              stopIndex: safeIdx,
              totalStops: stops.length,
              canGoBack: safeIdx > 0,
              isFinal: Boolean(stop.isFinal) || safeIdx === stops.length - 1,
            };
          }
        }
      }
    }
  }
  if (onboardingStepCard) {
    await ctx.db.patch("roomMessages", message._id, { onboardingStepCard });
  }
  const updated = await ctx.db.get("roomMessages", message._id);
  if (room && updated && mentioned.length > 0) {
    await dispatchRuns(ctx, { room, parent: updated, targetAgentIds: mentioned });
  }
  return null;
}

export function stripMentionsForTitle(text: string, agentNames: string[]): string {
  let out = text
    .replace(/^\[Selected excerpt from "[^"]*":[\s\S]*?\]\s*/i, "")
    .replace(/\[Quote from [\s\S]*?\]\s*/gi, "")
    .replace(/\[Attached reference saved to Source Docs:[^\]]*\]/gi, "");
  const sortedNames = [...agentNames].sort((a, b) => b.length - a.length);
  for (const name of sortedNames) {
    if (!name.trim()) continue;
    const escaped = name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(`@${escaped}\\b`, "gi"), "");
  }
  return out.replace(/@[a-z0-9_-]+/gi, "").replace(/\s+/g, " ").trim();
}

export async function loadThreadTitleContext(
  ctx: QueryCtx,
  threadId: Id<"projectThreads">,
) {
  const thread = await ctx.db.get("projectThreads", threadId);
  if (!thread || thread.titleSource === "manual" || thread.title === "Project Brief") {
    return null;
  }
  const room = await ctx.db.get("rooms", thread.roomId);
  const participants = room
    ? (await Promise.all(room.participantAgentIds.map((id) => ctx.db.get("agents", id)))).filter(
        (a): a is Doc<"agents"> => a !== null,
      )
    : [];
  const agentNames = participants.map((a) => a.name);
  const msgs = await ctx.db
    .query("roomMessages")
    .withIndex("by_room_and_thread", (q) =>
      q.eq("roomId", thread.roomId).eq("threadId", thread._id),
    )
    .order("asc")
    .take(10);
  const doneMsgs = msgs.filter(
    (m) => m.status === "done" && (m.sender.type === "user" || m.sender.type === "agent"),
  );
  const interactions = doneMsgs.slice(0, 6).map((m) => ({
    role: m.sender.type === "user" ? "User" : "Agent",
    text: stripMentionsForTitle(m.content, agentNames).slice(0, 400),
  }));
  if (interactions.length < 2) return null;
  const firstUserText =
    doneMsgs.find((m) => m.sender.type === "user")?.content ?? doneMsgs[0]?.content ?? "";
  const fallbackTitle = stripMentionsForTitle(firstUserText, agentNames).slice(0, 48).trim();
  return {
    interactions,
    agentNames,
    isStillDefault: thread.title === "New chat",
    fallbackTitle,
  };
}

export async function applyThreadTitlePatch(
  ctx: MutationCtx,
  args: { threadId: Id<"projectThreads">; title: string; agentNames?: string[] },
): Promise<null> {
  const thread = await ctx.db.get("projectThreads", args.threadId);
  if (!thread || thread.titleSource === "manual" || thread.title === "Project Brief") {
    return null;
  }
  const cleaned = stripMentionsForTitle(args.title, args.agentNames ?? [])
    .replace(/^title\s*:\s*/i, "")
    .replace(/^["'“”‘’#*]+|["'“”‘’#*]+$/g, "")
    .replace(/[.!?]+$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
  if (!cleaned || cleaned.toLowerCase() === "new chat") return null;
  await ctx.db.patch("projectThreads", thread._id, {
    title: cleaned,
    titleSource: "auto",
  });
  return null;
}
