import type { MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { normalizePhoneDigits } from "./whatsapp_rules";

const TOKEN_DIGITS = "23456789";
const TOKEN_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const TOKEN_ALPHABET = `${TOKEN_DIGITS}${TOKEN_LETTERS}`;
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
export const WHATSAPP_APPROVAL_COMMAND_REGEX =
  /^(APPROVE|REJECT|YES|NO|SETUJU|TOLAK)\s+([2-9A-HJ-NP-Z]{6})(?:\s+([\s\S]{1,200}))?$/i;

export type ApprovalSourceKind =
  | "document_approval"
  | "automation_proposal"
  | "stage_suggestion"
  | "brain_promotion"
  | "trigger_proposal"
  | "human_handoff";

export function generateApprovalCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += TOKEN_ALPHABET[bytes[i]! % TOKEN_ALPHABET.length]!;
  }
  return out;
}

export async function resolvePrimaryWhatsappChannelId(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
): Promise<Id<"whatsappChannels"> | undefined> {
  const channels = await ctx.db
    .query("whatsappChannels")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .take(20);
  const connected =
    channels.find(
      (c) =>
        (c.scope ?? "workspace") === "workspace" &&
        c.status === "connected" &&
        !c.isDemo,
    ) ??
    channels.find((c) => c.status === "connected" && !c.isDemo) ??
    channels.find((c) => !c.isDemo);
  return connected?._id;
}

export async function issueWhatsappApprovalTokensHelper(
  ctx: MutationCtx,
  params: {
    workspaceId: Id<"workspaces">;
    sourceKind: ApprovalSourceKind;
    sourceId: string;
    subItemId?: string;
    requiredRole: "editor" | "admin";
    title: string;
    summary: string;
    targetUserId?: Id<"users">;
  },
): Promise<{ tokenId: Id<"whatsappApprovalTokens">; code: string; recipientCount: number } | null> {
  const channelId = await resolvePrimaryWhatsappChannelId(ctx, params.workspaceId);
  if (!channelId) return null;

  const phoneSet = new Set<string>();
  const recipientPhones: string[] = [];

  if (params.targetUserId) {
    const member = await ctx.db
      .query("workspaceMembers")
      .withIndex("by_workspace_and_user", (q) =>
        q.eq("workspaceId", params.workspaceId).eq("userId", params.targetUserId!),
      )
      .unique();
    if (!member || member.role === "viewer") return null;
    if (params.requiredRole === "admin" && member.role !== "owner" && member.role !== "admin") {
      return null;
    }
    const rawPhone = member.phoneNumber?.trim();
    if (!rawPhone) return null;
    const digits = normalizePhoneDigits(rawPhone);
    if (digits.length < 8) return null;
    recipientPhones.push(digits);
  } else {
    const members = await ctx.db
      .query("workspaceMembers")
      .withIndex("by_workspace_and_user", (q) => q.eq("workspaceId", params.workspaceId))
      .take(100);

    for (const m of members) {
      if (m.role === "viewer") continue;
      if (params.requiredRole === "admin" && m.role !== "owner" && m.role !== "admin") {
        continue;
      }
      const rawPhone = m.phoneNumber?.trim();
      if (!rawPhone) continue;
      const digits = normalizePhoneDigits(rawPhone);
      if (digits.length < 8 || phoneSet.has(digits)) continue;
      phoneSet.add(digits);
      recipientPhones.push(digits);
      if (recipientPhones.length >= 5) break;
    }
  }

  if (recipientPhones.length === 0) return null;

  let code = generateApprovalCode();
  for (let attempt = 0; attempt < 5; attempt++) {
    const existing = await ctx.db
      .query("whatsappApprovalTokens")
      .withIndex("by_workspace_and_code", (q) =>
        q.eq("workspaceId", params.workspaceId).eq("code", code),
      )
      .first();
    if (!existing) break;
    code = generateApprovalCode();
  }

  const nowMs = Date.now();
  const tokenId = await ctx.db.insert("whatsappApprovalTokens", {
    workspaceId: params.workspaceId,
    channelId,
    code,
    sourceKind: params.sourceKind,
    sourceId: params.sourceId,
    ...(params.subItemId ? { subItemId: params.subItemId } : {}),
    requiredRole: params.requiredRole,
    status: "pending",
    expiresAt: nowMs + TOKEN_TTL_MS,
    createdAt: nowMs,
  });

  const cleanTitle = params.title.trim().slice(0, 120);
  const cleanSummary = params.summary.trim().slice(0, 300);
  const text = [
    `[APPROVAL REQUIRED · Code: ${code}]`,
    cleanTitle,
    cleanSummary,
    "",
    "Reply:",
    `APPROVE ${code}`,
    `REJECT ${code}`,
  ].join("\n");

  const nowIso = new Date(nowMs).toISOString();
  for (const phone of recipientPhones) {
    await ctx.db.insert("crmWhatsappOutbox", {
      workspaceId: params.workspaceId,
      channelId,
      phone,
      text,
      kind: "team_digest",
      status: "pending",
      createdAt: nowIso,
    });
  }

  return { tokenId, code, recipientCount: recipientPhones.length };
}

export async function resolveMatchingApprovalTokensHelper(
  ctx: MutationCtx,
  params: {
    workspaceId: Id<"workspaces">;
    sourceKind: ApprovalSourceKind;
    sourceId: string;
    subItemId?: string;
    status: "approved" | "rejected" | "cancelled";
    resolvedByUserId?: Id<"users">;
    resolvedByPhone?: string;
    excludeTokenId?: Id<"whatsappApprovalTokens">;
  },
): Promise<void> {
  const tokens = await ctx.db
    .query("whatsappApprovalTokens")
    .withIndex("by_source", (q) =>
      q.eq("sourceKind", params.sourceKind).eq("sourceId", params.sourceId),
    )
    .take(50);

  const nowMs = Date.now();
  for (const token of tokens) {
    if (token._id === params.excludeTokenId) continue;
    if (token.workspaceId !== params.workspaceId) continue;
    if (token.status !== "pending") continue;
    if (params.subItemId !== undefined && token.subItemId !== params.subItemId) continue;
    await ctx.db.patch("whatsappApprovalTokens", token._id, {
      status: params.status,
      resolvedAt: nowMs,
      ...(params.resolvedByUserId ? { resolvedByUserId: params.resolvedByUserId } : {}),
      ...(params.resolvedByPhone ? { resolvedByPhone: params.resolvedByPhone } : {}),
    });
  }
}
