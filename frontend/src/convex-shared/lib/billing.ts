import { ConvexError } from "convex/values";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import {
  CAPABILITY_CREDIT_COST,
  MONTHLY_PRO_RUN_CAP,
  limitMessage,
  PLANS,
  type CapabilityTier,
  type LimitKey,
  type PlanId,
} from "./plans";

/** UTC month key such as "2026-11". Usage resets when the key changes. */
export function monthKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 7);
}

export async function getBillingRow(
  ctx: QueryCtx,
  workspaceId: Id<"workspaces">,
): Promise<Doc<"workspaceBilling"> | null> {
  return await ctx.db
    .query("workspaceBilling")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .unique();
}

export async function getPlanId(ctx: QueryCtx, workspaceId: Id<"workspaces">): Promise<PlanId> {
  return (await getBillingRow(ctx, workspaceId))?.plan ?? "free";
}

export async function getMessagesUsed(ctx: QueryCtx, workspaceId: Id<"workspaces">): Promise<number> {
  const counter = await ctx.db
    .query("usageCounters")
    .withIndex("by_workspace_and_month", (q) => q.eq("workspaceId", workspaceId).eq("month", monthKey()))
    .unique();
  return counter?.messages ?? 0;
}

/** Blocks writes and agent runs for workspaces that are suspended or archived. */
export async function assertNotSuspended(ctx: QueryCtx, workspaceId: Id<"workspaces">): Promise<void> {
  const workspace = await ctx.db.get("workspaces", workspaceId);
  if (!workspace || workspace.deletedAt || workspace.suspendedAt) {
    throw new ConvexError({
      code: "FORBIDDEN",
      message: "This workspace is paused pending renewal or admin action. Restore access in Billing to continue.",
    });
  }
}

/** Throws when adding one more of `key` would exceed the workspace's plan. `current` is the count today. */
export async function assertWithinLimit(
  ctx: QueryCtx,
  workspaceId: Id<"workspaces">,
  key: LimitKey,
  current: number,
): Promise<void> {
  await assertNotSuspended(ctx, workspaceId);
  const plan = await getPlanId(ctx, workspaceId);
  const limit = PLANS[plan].limits[key];
  if (limit !== null && current >= limit) {
    throw new ConvexError({ code: "BAD_REQUEST", message: limitMessage(plan, key) });
  }
}

/** Counts one AI reply against the monthly quota. Returns false when the quota is used up. */
export async function tryConsumeMessage(ctx: MutationCtx, workspaceId: Id<"workspaces">): Promise<boolean> {
  const workspace = await ctx.db.get("workspaces", workspaceId);
  if (!workspace || workspace.deletedAt || workspace.suspendedAt) return false;
  const plan = await getPlanId(ctx, workspaceId);
  const limit = PLANS[plan].limits.messagesPerMonth;
  const month = monthKey();
  const counter = await ctx.db
    .query("usageCounters")
    .withIndex("by_workspace_and_month", (q) => q.eq("workspaceId", workspaceId).eq("month", month))
    .unique();
  const used = counter?.messages ?? 0;
  if (limit !== null && used >= limit) {
    // Fall back to the workspace's Universal AI Credit Wallet when monthly quota is full.
    const wallet = await ctx.db
      .query("saasCreditWallets")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
      .unique();
    if (!wallet || wallet.balance <= 0) {
      return false;
    }
    const now = new Date().toISOString();
    await ctx.db.patch("saasCreditWallets", wallet._id, {
      balance: wallet.balance - 1,
      lifetimeSpent: wallet.lifetimeSpent + 1,
      updatedAt: now,
    });
    return true;
  }
  if (counter) await ctx.db.patch("usageCounters", counter._id, { messages: used + 1 });
  else await ctx.db.insert("usageCounters", { workspaceId, month, messages: 1 });
  return true;
}

/** Same as tryConsumeMessage, but throws a user-facing error. */
export async function consumeMessage(ctx: MutationCtx, workspaceId: Id<"workspaces">): Promise<void> {
  await assertNotSuspended(ctx, workspaceId);
  if (!(await tryConsumeMessage(ctx, workspaceId))) {
    const plan = await getPlanId(ctx, workspaceId);
    throw new ConvexError({ code: "BAD_REQUEST", message: limitMessage(plan, "messagesPerMonth") });
  }
}

/** Refunds one AI reply to the monthly usage counter when a run fails before responding. */
export async function refundMessage(ctx: MutationCtx, workspaceId: Id<"workspaces">): Promise<void> {
  const month = monthKey();
  const counter = await ctx.db
    .query("usageCounters")
    .withIndex("by_workspace_and_month", (q) => q.eq("workspaceId", workspaceId).eq("month", month))
    .unique();
  if (counter && counter.messages > 0) {
    await ctx.db.patch("usageCounters", counter._id, { messages: counter.messages - 1 });
  }
}

export type CreditCapDecision = {
  allowed: boolean;
  effectiveTier: CapabilityTier;
  creditsCharged: number;
  fallbackToLite: boolean;
  reason?: string;
};

/**
 * 3-Layer Hybrid Pricing & Trust-First Soft Cap:
 * - Weights credit cost by capability (lite=1, pro=3, image=5, voice=2).
 * - Auto-falls back to fast Lite mode when the monthly Pro cap is reached
 *   and wallet credits cannot cover Pro, never silently auto-upgrading.
 * - Pauses AI actions only when both monthly quota and credit wallet are exhausted.
 */
export async function consumeCapabilityCredits(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
  requestedTier: CapabilityTier,
): Promise<CreditCapDecision> {
  const workspace = await ctx.db.get("workspaces", workspaceId);
  if (!workspace || workspace.deletedAt || workspace.suspendedAt) {
    return {
      allowed: false,
      effectiveTier: requestedTier,
      creditsCharged: 0,
      fallbackToLite: false,
      reason: "Workspace suspended",
    };
  }

  const plan = await getPlanId(ctx, workspaceId);
  const limit = PLANS[plan].limits.messagesPerMonth;
  const proCap = MONTHLY_PRO_RUN_CAP[plan];
  const month = monthKey();

  const [counter, wallet] = await Promise.all([
    ctx.db
      .query("usageCounters")
      .withIndex("by_workspace_and_month", (q) =>
        q.eq("workspaceId", workspaceId).eq("month", month),
      )
      .unique(),
    ctx.db
      .query("saasCreditWallets")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
      .unique(),
  ]);

  const used = counter?.messages ?? 0;
  const proRuns = counter?.proRuns ?? 0;
  const liteRuns = counter?.liteRuns ?? 0;
  const walletBalance = wallet?.balance ?? 0;

  let effectiveTier: CapabilityTier = requestedTier;
  let fallbackToLite = false;

  // Enforce Pro monthly soft cap -> auto-fallback to Lite unless wallet covers Pro.
  if (
    requestedTier === "pro" &&
    proCap !== null &&
    proRuns >= proCap &&
    walletBalance < CAPABILITY_CREDIT_COST.pro
  ) {
    effectiveTier = "lite";
    fallbackToLite = true;
  }

  let cost = CAPABILITY_CREDIT_COST[effectiveTier];
  const hasMonthlyRoom = limit === null || used + cost <= limit;
  const hasWalletRoom = walletBalance >= cost;

  // If Pro cannot fit in remaining monthly quota or wallet, soft-fallback to Lite (1 credit).
  if (!hasMonthlyRoom && !hasWalletRoom && effectiveTier === "pro") {
    const liteCost = CAPABILITY_CREDIT_COST.lite;
    if ((limit === null || used + liteCost <= limit) || walletBalance >= liteCost) {
      effectiveTier = "lite";
      fallbackToLite = true;
      cost = liteCost;
    }
  }

  const canUseMonthly = limit === null || used + cost <= limit;
  if (canUseMonthly) {
    const nextProRuns = proRuns + (effectiveTier === "pro" ? 1 : 0);
    const nextLiteRuns = liteRuns + (effectiveTier === "lite" ? 1 : 0);
    if (counter) {
      await ctx.db.patch("usageCounters", counter._id, {
        messages: used + cost,
        proRuns: nextProRuns,
        liteRuns: nextLiteRuns,
      });
    } else {
      await ctx.db.insert("usageCounters", {
        workspaceId,
        month,
        messages: cost,
        proRuns: effectiveTier === "pro" ? 1 : 0,
        liteRuns: effectiveTier === "lite" ? 1 : 0,
      });
    }
    return {
      allowed: true,
      effectiveTier,
      creditsCharged: cost,
      fallbackToLite,
    };
  }

  if (wallet && wallet.balance >= cost) {
    const now = new Date().toISOString();
    await ctx.db.patch("saasCreditWallets", wallet._id, {
      balance: wallet.balance - cost,
      lifetimeSpent: wallet.lifetimeSpent + cost,
      updatedAt: now,
    });
    if (counter) {
      await ctx.db.patch("usageCounters", counter._id, {
        proRuns: proRuns + (effectiveTier === "pro" ? 1 : 0),
        liteRuns: liteRuns + (effectiveTier === "lite" ? 1 : 0),
      });
    }
    return {
      allowed: true,
      effectiveTier,
      creditsCharged: cost,
      fallbackToLite,
    };
  }

  return {
    allowed: false,
    effectiveTier,
    creditsCharged: 0,
    fallbackToLite,
    reason: limitMessage(plan, "messagesPerMonth"),
  };
}
