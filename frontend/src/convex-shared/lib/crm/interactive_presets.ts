import { ConvexError } from "convex/values";
import type { Id } from "../../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../../_generated/server";
import { requireEditorRole, requireMember } from "../auth";
import { assertNotSuspended } from "../billing";
import { cleanText } from "../validation";
import {
  sanitizeInteractivePayload,
  STARTER_INTERACTIVE_PRESETS,
  type InteractiveButtonItem,
  type InteractiveListSection,
} from "../whatsapp_interactive";
import { assertSameWorkspace } from "./shared";

export async function listInteractivePresetsHandler(
  ctx: QueryCtx,
  args: { workspaceId: Id<"workspaces"> },
) {
  await requireMember(ctx, args.workspaceId);
  const rows = await ctx.db
    .query("crmInteractivePresets")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
    .take(100);
  return rows.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

export async function upsertInteractivePresetHandler(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    presetId?: Id<"crmInteractivePresets">;
    name: string;
    kind: "buttons" | "list";
    header?: string;
    body: string;
    footer?: string;
    buttons?: InteractiveButtonItem[];
    listButtonText?: string;
    sections?: InteractiveListSection[];
  },
) {
  const { user } = await requireEditorRole(ctx, args.workspaceId);
  await assertNotSuspended(ctx, args.workspaceId);

  const name = cleanText(args.name, "Preset name", { min: 1, max: 80 });
  const sanitized = sanitizeInteractivePayload({
    kind: args.kind,
    header: args.header,
    body: args.body,
    footer: args.footer,
    buttons: args.buttons,
    listButtonText: args.listButtonText,
    sections: args.sections,
  });
  if (!sanitized.ok) {
    throw new ConvexError({ code: "BAD_REQUEST", message: sanitized.error });
  }

  const nowIso = new Date().toISOString();
  const payload = sanitized.payload;

  if (args.presetId) {
    const existing = assertSameWorkspace(
      await ctx.db.get("crmInteractivePresets", args.presetId),
      args.workspaceId,
      "Interactive preset",
    );
    await ctx.db.patch("crmInteractivePresets", existing._id, {
      name,
      kind: payload.kind,
      header: payload.header,
      body: payload.body,
      footer: payload.footer,
      buttons: payload.buttons,
      listButtonText: payload.listButtonText,
      sections: payload.sections,
      updatedAt: nowIso,
    });
    return existing._id;
  }

  return await ctx.db.insert("crmInteractivePresets", {
    workspaceId: args.workspaceId,
    name,
    kind: payload.kind,
    ...(payload.header ? { header: payload.header } : {}),
    body: payload.body,
    ...(payload.footer ? { footer: payload.footer } : {}),
    ...(payload.buttons ? { buttons: payload.buttons } : {}),
    ...(payload.listButtonText ? { listButtonText: payload.listButtonText } : {}),
    ...(payload.sections ? { sections: payload.sections } : {}),
    createdBy: user._id,
    createdAt: nowIso,
    updatedAt: nowIso,
  });
}

export async function deleteInteractivePresetHandler(
  ctx: MutationCtx,
  args: {
    presetId: Id<"crmInteractivePresets">;
    workspaceId?: Id<"workspaces">;
  },
) {
  const preset = assertSameWorkspace(
    await ctx.db.get("crmInteractivePresets", args.presetId),
    args.workspaceId,
    "Interactive preset",
  );
  await requireEditorRole(ctx, preset.workspaceId);
  await assertNotSuspended(ctx, preset.workspaceId);
  await ctx.db.delete("crmInteractivePresets", preset._id);
  return null;
}

export async function seedStarterInteractivePresetsHandler(
  ctx: MutationCtx,
  args: { workspaceId: Id<"workspaces"> },
): Promise<{ seeded: number }> {
  const { user } = await requireEditorRole(ctx, args.workspaceId);
  await assertNotSuspended(ctx, args.workspaceId);

  const existing = await ctx.db
    .query("crmInteractivePresets")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
    .take(100);
  const existingNames = new Set(existing.map((p) => p.name.trim().toLowerCase()));

  const nowIso = new Date().toISOString();
  let seeded = 0;
  for (const starter of STARTER_INTERACTIVE_PRESETS) {
    if (existingNames.has(starter.name.trim().toLowerCase())) continue;
    const sanitized = sanitizeInteractivePayload(starter.payload);
    if (!sanitized.ok) continue;
    const payload = sanitized.payload;
    await ctx.db.insert("crmInteractivePresets", {
      workspaceId: args.workspaceId,
      name: starter.name,
      kind: payload.kind,
      ...(payload.header ? { header: payload.header } : {}),
      body: payload.body,
      ...(payload.footer ? { footer: payload.footer } : {}),
      ...(payload.buttons ? { buttons: payload.buttons } : {}),
      ...(payload.listButtonText ? { listButtonText: payload.listButtonText } : {}),
      ...(payload.sections ? { sections: payload.sections } : {}),
      createdBy: user._id,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    existingNames.add(starter.name.trim().toLowerCase());
    seeded += 1;
  }

  return { seeded };
}
