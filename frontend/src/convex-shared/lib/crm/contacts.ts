import { ConvexError, type Infer } from "convex/values";
import { internal } from "../../_generated/api";
import type { Doc, Id } from "../../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../../_generated/server";
import type { crmContactSource } from "../../schema/crm";
import { requireEditorRole, requireMember } from "../auth";
import { assertNotSuspended } from "../billing";
import { PRIORITY_RANK } from "../crm_tickets";
import { redactContactInfo } from "../handoff_tool";
import { cleanText } from "../validation";
import { resolveOrCreateCompanyForContact } from "./companies";
import {
  ensureWorkspaceDefaults,
  resolveContactPipeline,
} from "./settings_catalog";
import {
  assertSameWorkspace,
  cleanOptionalText,
  cleanTagColor,
  cleanTags,
  DEFAULT_TAG_DEFINITIONS,
  mergeUnifiedTags,
  normalizeLegacyLabel,
  normalizePhone,
  sanitizeContactCustomFields,
  TAG_COLOR_OPTIONS,
  type TagColorOption,
} from "./shared";

export async function ensureTagDefinitionsContain(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
  tagsToEnsure: string[],
): Promise<void> {
  if (tagsToEnsure.length === 0) return;
  const { settings } = await ensureWorkspaceDefaults(ctx, workspaceId);
  const current =
    settings.tagDefinitions && settings.tagDefinitions.length > 0
      ? settings.tagDefinitions.map((t) => ({
          name: normalizeLegacyLabel(t.name) || t.name,
          color: cleanTagColor(t.color),
        }))
      : DEFAULT_TAG_DEFINITIONS.map((t) => ({ ...t }));

  const seen = new Set(current.map((t) => t.name.toLowerCase()));
  let changed = !settings.tagDefinitions;
  for (const raw of tagsToEnsure) {
    const clean = normalizeLegacyLabel(raw);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    current.push({ name: clean, color: "slate" });
    changed = true;
    if (current.length >= 40) break;
  }
  if (changed) {
    await ctx.db.patch("crmSettings", settings._id, {
      tagDefinitions: current,
      updatedAt: new Date().toISOString(),
    });
  }
}

async function clearLegacyConversationLabelsForContact(
  ctx: MutationCtx,
  contactId: Id<"crmContacts">,
): Promise<string[]> {
  const convs = await ctx.db
    .query("crmConversations")
    .withIndex("by_contact", (q) => q.eq("contactId", contactId))
    .take(20);
  const collectedLabels: string[] = [];
  const nowIso = new Date().toISOString();
  for (const conv of convs) {
    if (conv.labels && conv.labels.length > 0) {
      collectedLabels.push(...conv.labels);
      await ctx.db.patch("crmConversations", conv._id, {
        labels: undefined,
        updatedAt: nowIso,
      });
    }
  }
  return collectedLabels;
}

async function loadContactFieldDefinitions(
  ctx: Pick<QueryCtx, "db">,
  workspaceId: Id<"workspaces">,
) {
  const settings = await ctx.db
    .query("crmSettings")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .unique();
  return settings?.contactFieldDefinitions ?? [];
}

function normalizeImportPhone(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  let digits = raw.replace(/\D/g, "").slice(0, 24);
  if (!digits) return undefined;
  if (digits.startsWith("0") && digits.length >= 8) {
    digits = `62${digits.slice(1)}`.slice(0, 24);
  }
  return digits.length >= 6 ? digits : undefined;
}

export async function assertRepCanAccessContact(
  ctx: Pick<QueryCtx, "db">,
  workspaceId: Id<"workspaces">,
  membership: Pick<Doc<"workspaceMembers">, "role" | "userId">,
  contactAssignedTo: Id<"users"> | undefined,
): Promise<void> {
  if (membership.role !== "member" && membership.role !== "viewer") {
    return;
  }
  const settings = await ctx.db
    .query("crmSettings")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .unique();
  if (!settings?.restrictSalesToAssigned) {
    return;
  }
  if (contactAssignedTo !== membership.userId) {
    throw new ConvexError({
      code: "FORBIDDEN",
      message: "You only have access to leads assigned to you.",
    });
  }
}

export async function listContactsHandler(
  ctx: QueryCtx,
  args: {
    workspaceId: Id<"workspaces">;
    pipelineId?: Id<"crmPipelines">;
    stageId?: string;
    search?: string;
  },
) {
  const { membership } = await requireMember(ctx, args.workspaceId);
  const settings = await ctx.db
    .query("crmSettings")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
    .unique();
  const isRestrictedRep =
    Boolean(settings?.restrictSalesToAssigned) &&
    (membership.role === "member" || membership.role === "viewer");

  let contacts: Doc<"crmContacts">[];
  if (args.pipelineId && args.stageId) {
    assertSameWorkspace(
      await ctx.db.get("crmPipelines", args.pipelineId),
      args.workspaceId,
      "Pipeline",
    );
    contacts = await ctx.db
      .query("crmContacts")
      .withIndex("by_pipeline_and_stage", (q) =>
        q.eq("pipelineId", args.pipelineId!).eq("stageId", args.stageId!),
      )
      .take(500);
  } else {
    contacts = await ctx.db
      .query("crmContacts")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
      .take(500);
    if (args.pipelineId) {
      contacts = contacts.filter((c) => c.pipelineId === args.pipelineId);
    }
    if (args.stageId) {
      contacts = contacts.filter((c) => c.stageId === args.stageId);
    }
  }

  if (isRestrictedRep) {
    contacts = contacts.filter((c) => c.assignedTo === membership.userId);
  }

  const term = args.search?.trim().toLowerCase();
  if (term) {
    contacts = contacts.filter(
      (c) =>
        c.name.toLowerCase().includes(term) ||
        (c.phone && c.phone.toLowerCase().includes(term)) ||
        (c.email && c.email.toLowerCase().includes(term)) ||
        (c.company && c.company.toLowerCase().includes(term)) ||
        c.tags.some((t) => t.toLowerCase().includes(term)),
    );
  }

  return contacts.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getContactHandler(
  ctx: QueryCtx,
  args: {
    contactId: Id<"crmContacts">;
    workspaceId?: Id<"workspaces">;
  },
) {
  const contact = assertSameWorkspace(
    await ctx.db.get("crmContacts", args.contactId),
    args.workspaceId,
    "Contact",
  );
  const { membership } = await requireMember(ctx, contact.workspaceId);
  await assertRepCanAccessContact(
    ctx,
    contact.workspaceId,
    membership,
    contact.assignedTo,
  );

  const [tasks, conversations] = await Promise.all([
    ctx.db
      .query("crmTasks")
      .withIndex("by_contact", (q) => q.eq("contactId", contact._id))
      .take(100),
    ctx.db
      .query("crmConversations")
      .withIndex("by_contact", (q) => q.eq("contactId", contact._id))
      .take(20),
  ]);

  return { contact, tasks, conversations };
}

export async function getContact360Handler(
  ctx: QueryCtx,
  args: {
    workspaceId: Id<"workspaces">;
    contactId: Id<"crmContacts">;
  },
) {
  const { membership } = await requireMember(ctx, args.workspaceId);
  const contact = assertSameWorkspace(
    await ctx.db.get("crmContacts", args.contactId),
    args.workspaceId,
    "Contact",
  );
  await assertRepCanAccessContact(
    ctx,
    args.workspaceId,
    membership,
    contact.assignedTo,
  );

  const [pipeline, tasks, conversations, workspaceBookings, contactTickets, rawCompanyDoc] = await Promise.all([
    ctx.db.get("crmPipelines", contact.pipelineId),
    ctx.db
      .query("crmTasks")
      .withIndex("by_contact", (q) => q.eq("contactId", contact._id))
      .take(100),
    ctx.db
      .query("crmConversations")
      .withIndex("by_contact", (q) => q.eq("contactId", contact._id))
      .take(20),
    ctx.db
      .query("crmBookings")
      .withIndex("by_workspace_and_start", (q) =>
        q.eq("workspaceId", args.workspaceId),
      )
      .order("desc")
      .take(100),
    ctx.db
      .query("crmTickets")
      .withIndex("by_contact", (q) => q.eq("contactId", contact._id))
      .take(50),
    contact.companyId ? ctx.db.get("crmCompanies", contact.companyId) : Promise.resolve(null),
  ]);
  const companyDoc =
    rawCompanyDoc && rawCompanyDoc.workspaceId === args.workspaceId
      ? rawCompanyDoc
      : null;

  const sortedConvs = conversations
    .slice()
    .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
  const primaryConv = sortedConvs[0] ?? null;

  let messages: Doc<"crmMessages">[] = [];
  let lastInboundAt: string | null = null;
  if (primaryConv) {
    const recent = await ctx.db
      .query("crmMessages")
      .withIndex("by_conversation", (q) =>
        q.eq("conversationId", primaryConv._id),
      )
      .order("desc")
      .take(30);
    const inbound = recent.find((m) => m.direction === "inbound");
    lastInboundAt = inbound?.createdAt ?? null;
    messages = recent.slice(0, 25).reverse();
  }

  const sortedTasks = tasks.slice().sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    return b.createdAt.localeCompare(a.createdAt);
  });

  const normPhone = contact.phone?.replace(/[^\d]/g, "");
  const normEmail = contact.email?.trim().toLowerCase();
  const bookings = workspaceBookings.filter((b) => {
    if (b.contactId === contact._id) return true;
    if (normPhone && b.customerPhone?.replace(/[^\d]/g, "") === normPhone) return true;
    if (normEmail && b.customerEmail?.trim().toLowerCase() === normEmail) return true;
    return false;
  });

  const stage = pipeline?.stages.find((s) => s.id === contact.stageId) ?? null;

  const sortedTickets = contactTickets
    .filter((t) => t.workspaceId === args.workspaceId)
    .sort((a, b) => {
      if (a.stage === "resolved" && b.stage !== "resolved") return 1;
      if (a.stage !== "resolved" && b.stage === "resolved") return -1;
      const pDiff = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
      if (pDiff !== 0) return pDiff;
      return b.createdAt.localeCompare(a.createdAt);
    });

  return {
    contact: {
      ...contact,
      tags: mergeUnifiedTags(contact.tags, primaryConv?.labels),
    },
    pipeline,
    stage,
    conversation: primaryConv,
    messages,
    lastInboundAt,
    tasks: sortedTasks,
    bookings,
    tickets: sortedTickets,
    companyDoc,
  };
}

export async function createContactHandler(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    name: string;
    phone?: string;
    email?: string;
    company?: string;
    companyId?: Id<"crmCompanies">;
    pipelineId?: Id<"crmPipelines">;
    stageId?: string;
    dealValue?: number;
    currency?: string;
    tags?: string[];
    customFields?: Record<string, string>;
    notes?: string;
    assignedTo?: Id<"users">;
    source?: Infer<typeof crmContactSource>;
  },
) {
  await requireEditorRole(ctx, args.workspaceId);
  await assertNotSuspended(ctx, args.workspaceId);

  let pipeline = await resolveContactPipeline(
    ctx,
    args.workspaceId,
    args.pipelineId,
  );
  if (!pipeline) {
    const defaults = await ensureWorkspaceDefaults(ctx, args.workspaceId);
    pipeline = defaults.pipeline;
  }

  const stageId = args.stageId ?? pipeline.stages[0]?.id ?? "new_lead";
  if (!pipeline.stages.some((s) => s.id === stageId)) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "Selected stage does not exist in this pipeline",
    });
  }

  let customFields: Record<string, string> | undefined;
  if (args.customFields !== undefined) {
    const definitions = await loadContactFieldDefinitions(
      ctx,
      args.workspaceId,
    );
    const cleaned = sanitizeContactCustomFields(args.customFields, definitions);
    if (Object.keys(cleaned).length > 0) {
      customFields = cleaned;
    }
  }

  const nowIso = new Date().toISOString();
  const cleanedEmail = cleanOptionalText(args.email, "Email", 160);
  const resolvedCompany = await resolveOrCreateCompanyForContact(ctx, {
    workspaceId: args.workspaceId,
    companyId: args.companyId,
    companyName: args.company,
    contactEmail: cleanedEmail,
    assignedTo: args.assignedTo,
    nowIso,
  });
  const contactId = await ctx.db.insert("crmContacts", {
    workspaceId: args.workspaceId,
    name: cleanText(args.name, "Contact name", { min: 1, max: 120 }),
    phone: normalizePhone(args.phone),
    email: cleanedEmail,
    ...(resolvedCompany.companyName ? { company: resolvedCompany.companyName } : {}),
    ...(resolvedCompany.companyId ? { companyId: resolvedCompany.companyId } : {}),
    pipelineId: pipeline._id,
    stageId,
    dealValue:
      args.dealValue !== undefined && Number.isFinite(args.dealValue)
        ? Math.max(0, args.dealValue)
        : undefined,
    currency: cleanOptionalText(args.currency, "Currency", 10)?.toUpperCase(),
    tags: cleanTags(args.tags),
    ...(customFields ? { customFields } : {}),
    notes: cleanOptionalText(args.notes, "Notes", 4000),
    assignedTo: args.assignedTo,
    source: args.source ?? "manual",
    createdAt: nowIso,
    updatedAt: nowIso,
  });
  await ctx.scheduler.runAfter(0, internal.crm_automations.fireEventAutomations, {
    workspaceId: args.workspaceId,
    triggerType: "new_lead",
    contactId,
  });
  await ctx.scheduler.runAfter(0, internal.trigger_runner.dispatchAppEventTriggers, {
    workspaceId: args.workspaceId,
    sourceSlug: "growth-agent",
    eventType: "New CRM Lead",
    sourceEvent: "New CRM Lead",
    payloadJson: JSON.stringify({
      event: "new_crm_lead",
      contactId,
      name: redactContactInfo(cleanText(args.name, "Contact name", { min: 1, max: 120 })).slice(0, 120),
      company: resolvedCompany.companyName
        ? redactContactInfo(resolvedCompany.companyName).slice(0, 120)
        : undefined,
      stageId,
      source: args.source ?? "manual",
      createdAt: nowIso,
    }),
    idempotencyKey: `new_crm_lead:${contactId}`,
  });
  return contactId;
}

export async function updateContactHandler(
  ctx: MutationCtx,
  args: {
    contactId: Id<"crmContacts">;
    workspaceId?: Id<"workspaces">;
    name?: string;
    phone?: string;
    email?: string;
    company?: string;
    companyId?: Id<"crmCompanies">;
    clearCompany?: boolean;
    pipelineId?: Id<"crmPipelines">;
    stageId?: string;
    dealValue?: number;
    currency?: string;
    tags?: string[];
    customFields?: Record<string, string>;
    notes?: string;
    assignedTo?: Id<"users">;
    clearAssignedTo?: boolean;
  },
) {
  const contact = assertSameWorkspace(
    await ctx.db.get("crmContacts", args.contactId),
    args.workspaceId,
    "Contact",
  );
  const { membership: callerMembership } = await requireEditorRole(
    ctx,
    contact.workspaceId,
  );
  await assertNotSuspended(ctx, contact.workspaceId);
  await assertRepCanAccessContact(
    ctx,
    contact.workspaceId,
    callerMembership,
    contact.assignedTo,
  );

  const targetPipelineId = args.pipelineId ?? contact.pipelineId;
  const pipeline = assertSameWorkspace(
    await ctx.db.get("crmPipelines", targetPipelineId),
    contact.workspaceId,
    "Pipeline",
  );

  const targetStageId = args.stageId ?? contact.stageId;
  if (
    (args.pipelineId !== undefined || args.stageId !== undefined) &&
    !pipeline.stages.some((s) => s.id === targetStageId)
  ) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "Selected stage does not exist in this pipeline",
    });
  }

  const nowIso = new Date().toISOString();
  const patch: Partial<Doc<"crmContacts">> = {
    updatedAt: nowIso,
  };
  if (args.name !== undefined) {
    patch.name = cleanText(args.name, "Contact name", { min: 1, max: 120 });
  }
  if (args.phone !== undefined) {
    patch.phone = normalizePhone(args.phone);
  }
  const nextEmail =
    args.email !== undefined
      ? cleanOptionalText(args.email, "Email", 160)
      : contact.email;
  if (args.email !== undefined) {
    patch.email = nextEmail;
  }
  if (
    args.clearCompany === true ||
    args.company !== undefined ||
    args.companyId !== undefined
  ) {
    const resolvedCompany = await resolveOrCreateCompanyForContact(ctx, {
      workspaceId: contact.workspaceId,
      companyId: args.companyId,
      companyName: args.company,
      clearCompany: args.clearCompany,
      contactEmail: nextEmail,
      assignedTo: contact.assignedTo,
      isDemo: contact.isDemo,
      nowIso,
    });
    patch.companyId = resolvedCompany.companyId;
    patch.company = resolvedCompany.companyName;
  } else if (
    args.email !== undefined &&
    !contact.companyId &&
    !contact.company?.trim()
  ) {
    const resolvedCompany = await resolveOrCreateCompanyForContact(ctx, {
      workspaceId: contact.workspaceId,
      contactEmail: nextEmail,
      assignedTo: contact.assignedTo,
      isDemo: contact.isDemo,
      nowIso,
    });
    if (resolvedCompany.companyId) {
      patch.companyId = resolvedCompany.companyId;
      patch.company = resolvedCompany.companyName;
    }
  }
  if (args.pipelineId !== undefined) {
    patch.pipelineId = pipeline._id;
  }
  if (args.stageId !== undefined) {
    patch.stageId = targetStageId;
  }
  if (args.dealValue !== undefined) {
    patch.dealValue = Number.isFinite(args.dealValue)
      ? Math.max(0, args.dealValue)
      : undefined;
  }
  if (args.currency !== undefined) {
    patch.currency = cleanOptionalText(
      args.currency,
      "Currency",
      10,
    )?.toUpperCase();
  }
  if (args.tags !== undefined) {
    patch.tags = cleanTags(args.tags);
  }
  if (args.customFields !== undefined) {
    const definitions = await loadContactFieldDefinitions(
      ctx,
      contact.workspaceId,
    );
    const merged = sanitizeContactCustomFields(
      { ...(contact.customFields ?? {}), ...args.customFields },
      definitions,
      contact.customFields,
    );
    patch.customFields = Object.keys(merged).length > 0 ? merged : undefined;
  }
  if (args.notes !== undefined) {
    patch.notes = cleanOptionalText(args.notes, "Notes", 4000);
  }
  let ownerSynced = false;
  let nextAssignedTo: Id<"users"> | undefined = contact.assignedTo;
  let nextOperatorName: string | undefined = contact.assignedOperatorName;
  let nextOperatorPhone: string | undefined = contact.assignedOperatorPhone;

  if (args.clearAssignedTo) {
    ownerSynced = true;
    nextAssignedTo = undefined;
    nextOperatorName = undefined;
    nextOperatorPhone = undefined;
    patch.assignedTo = undefined;
    patch.assignedOperatorName = undefined;
    patch.assignedOperatorPhone = undefined;
  } else if (args.assignedTo !== undefined) {
    const membership = await ctx.db
      .query("workspaceMembers")
      .withIndex("by_workspace_and_user", (q) =>
        q.eq("workspaceId", contact.workspaceId).eq("userId", args.assignedTo!),
      )
      .unique();
    if (!membership) {
      throw new ConvexError({
        code: "FORBIDDEN",
        message: "Assigned team member does not belong to this workspace",
      });
    }
    const memberUser = await ctx.db.get("users", args.assignedTo);
    ownerSynced = true;
    nextAssignedTo = args.assignedTo;
    nextOperatorName = memberUser?.name?.trim() || memberUser?.email?.trim() || undefined;
    nextOperatorPhone = normalizePhone(membership.phoneNumber);
    patch.assignedTo = nextAssignedTo;
    patch.assignedOperatorName = nextOperatorName;
    patch.assignedOperatorPhone = nextOperatorPhone;
  }

  await ctx.db.patch("crmContacts", contact._id, patch);

  if (args.tags !== undefined) {
    await clearLegacyConversationLabelsForContact(ctx, contact._id);
    await ensureTagDefinitionsContain(
      ctx,
      contact.workspaceId,
      patch.tags ?? [],
    );
  }

  if (ownerSynced) {
    const convs = await ctx.db
      .query("crmConversations")
      .withIndex("by_contact", (q) => q.eq("contactId", contact._id))
      .take(20);
    await Promise.all(
      convs.map((conv) =>
        ctx.db.patch("crmConversations", conv._id, {
          assignedTo: nextAssignedTo,
          assignedOperatorName: nextOperatorName,
          assignedOperatorPhone: nextOperatorPhone,
        }),
      ),
    );
  }

  return contact._id;
}

export async function listWorkspaceTagsWithCounts(
  ctx: Pick<QueryCtx, "db">,
  workspaceId: Id<"workspaces">,
) {
  const [settings, contacts, conversations] = await Promise.all([
    ctx.db
      .query("crmSettings")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
      .unique(),
    ctx.db
      .query("crmContacts")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
      .take(500),
    ctx.db
      .query("crmConversations")
      .withIndex("by_workspace_and_last_message", (q) =>
        q.eq("workspaceId", workspaceId),
      )
      .take(500),
  ]);

  const labelsByContact = new Map<Id<"crmContacts">, string[]>();
  for (const conv of conversations) {
    if (conv.labels && conv.labels.length > 0) {
      const list = labelsByContact.get(conv.contactId) ?? [];
      list.push(...conv.labels);
      labelsByContact.set(conv.contactId, list);
    }
  }

  const baseDefs =
    settings?.tagDefinitions && settings.tagDefinitions.length > 0
      ? settings.tagDefinitions.map((d) => ({
          name: normalizeLegacyLabel(d.name) || d.name.trim(),
          color: cleanTagColor(d.color),
        }))
      : DEFAULT_TAG_DEFINITIONS.map((d) => ({ ...d }));

  const countsByLower = new Map<string, number>();
  const adhocNamesByLower = new Map<string, string>();

  for (const c of contacts) {
    const merged = mergeUnifiedTags(c.tags, labelsByContact.get(c._id));
    for (const t of merged) {
      const key = t.toLowerCase();
      countsByLower.set(key, (countsByLower.get(key) ?? 0) + 1);
      if (!adhocNamesByLower.has(key)) adhocNamesByLower.set(key, t);
    }
  }

  const result: Array<{ name: string; color: string; count: number }> = [];
  const seen = new Set<string>();
  for (const def of baseDefs) {
    const key = def.name.toLowerCase();
    if (!def.name || seen.has(key)) continue;
    seen.add(key);
    result.push({
      name: def.name,
      color: def.color,
      count: countsByLower.get(key) ?? 0,
    });
  }
  for (const [key, name] of adhocNamesByLower.entries()) {
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({
      name,
      color: "slate",
      count: countsByLower.get(key) ?? 0,
    });
  }

  return {
    tags: result,
    palette: [...TAG_COLOR_OPTIONS],
  };
}

export async function listWorkspaceTagsHandler(
  ctx: QueryCtx,
  args: { workspaceId: Id<"workspaces"> },
) {
  await requireMember(ctx, args.workspaceId);
  return await listWorkspaceTagsWithCounts(ctx, args.workspaceId);
}

export async function upsertWorkspaceTagDefinition(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    name: string;
    color?: string;
    previousName?: string;
  },
): Promise<{ name: string; color: TagColorOption }> {
  const name = normalizeLegacyLabel(
    cleanText(args.name, "Tag name", { min: 1, max: 40 }),
  );
  const { settings } = await ensureWorkspaceDefaults(ctx, args.workspaceId);
  const current =
    settings.tagDefinitions && settings.tagDefinitions.length > 0
      ? settings.tagDefinitions.map((d) => ({
          name: normalizeLegacyLabel(d.name) || d.name,
          color: cleanTagColor(d.color),
        }))
      : DEFAULT_TAG_DEFINITIONS.map((d) => ({ ...d }));

  const prevKey = args.previousName?.trim().toLowerCase();
  const targetKey = name.toLowerCase();
  const existingMatch = current.find(
    (d) => d.name.toLowerCase() === (prevKey || targetKey),
  );
  const color: TagColorOption = args.color
    ? cleanTagColor(args.color)
    : existingMatch?.color ?? "slate";
  const nowIso = new Date().toISOString();

  let updatedDefs: Array<{ name: string; color: string }>;
  if (prevKey) {
    let replaced = false;
    updatedDefs = current
      .filter((d) => {
        const k = d.name.toLowerCase();
        if (k === targetKey && k !== prevKey) return false;
        return true;
      })
      .map((d) => {
        if (d.name.toLowerCase() === prevKey) {
          replaced = true;
          return { name, color };
        }
        return d;
      });
    if (!replaced && !updatedDefs.some((d) => d.name.toLowerCase() === targetKey)) {
      updatedDefs.push({ name, color });
    }
  } else {
    const idx = current.findIndex((d) => d.name.toLowerCase() === targetKey);
    if (idx >= 0) {
      updatedDefs = current.map((d, i) => (i === idx ? { name, color } : d));
    } else {
      updatedDefs = [...current, { name, color }].slice(0, 40);
    }
  }

  await ctx.db.patch("crmSettings", settings._id, {
    tagDefinitions: updatedDefs,
    updatedAt: nowIso,
  });

  if (prevKey && prevKey !== targetKey) {
    const contacts = await ctx.db
      .query("crmContacts")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
      .take(500);
    for (const c of contacts) {
      if (c.tags.some((t) => normalizeLegacyLabel(t).toLowerCase() === prevKey)) {
        const nextTags = cleanTags(
          c.tags.map((t) =>
            normalizeLegacyLabel(t).toLowerCase() === prevKey ? name : t,
          ),
        );
        await ctx.db.patch("crmContacts", c._id, {
          tags: nextTags,
          updatedAt: nowIso,
        });
      }
    }
  }

  return { name, color };
}

export async function upsertWorkspaceTagHandler(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    name: string;
    color?: string;
    previousName?: string;
  },
) {
  await requireEditorRole(ctx, args.workspaceId);
  await assertNotSuspended(ctx, args.workspaceId);
  return await upsertWorkspaceTagDefinition(ctx, {
    workspaceId: args.workspaceId,
    name: args.name,
    color: args.color,
    previousName: args.previousName,
  });
}

export async function deleteWorkspaceTagHandler(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    name: string;
    removeFromContacts?: boolean;
  },
) {
  await requireEditorRole(ctx, args.workspaceId);
  await assertNotSuspended(ctx, args.workspaceId);

  const targetKey = normalizeLegacyLabel(args.name).toLowerCase();
  if (!targetKey) return { deleted: false };

  const { settings } = await ensureWorkspaceDefaults(ctx, args.workspaceId);
  const current =
    settings.tagDefinitions && settings.tagDefinitions.length > 0
      ? settings.tagDefinitions
      : DEFAULT_TAG_DEFINITIONS.map((d) => ({ ...d }));

  const nextDefs = current.filter(
    (d) => normalizeLegacyLabel(d.name).toLowerCase() !== targetKey,
  );
  const nowIso = new Date().toISOString();

  await ctx.db.patch("crmSettings", settings._id, {
    tagDefinitions: nextDefs,
    updatedAt: nowIso,
  });

  if (args.removeFromContacts ?? true) {
    const [contacts, convs] = await Promise.all([
      ctx.db
        .query("crmContacts")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
        .take(500),
      ctx.db
        .query("crmConversations")
        .withIndex("by_workspace_and_last_message", (q) =>
          q.eq("workspaceId", args.workspaceId),
        )
        .take(500),
    ]);
    for (const c of contacts) {
      if (c.tags.some((t) => normalizeLegacyLabel(t).toLowerCase() === targetKey)) {
        await ctx.db.patch("crmContacts", c._id, {
          tags: c.tags.filter(
            (t) => normalizeLegacyLabel(t).toLowerCase() !== targetKey,
          ),
          updatedAt: nowIso,
        });
      }
    }
    for (const conv of convs) {
      if (
        conv.labels &&
        conv.labels.some((l) => normalizeLegacyLabel(l).toLowerCase() === targetKey)
      ) {
        const remaining = conv.labels.filter(
          (l) => normalizeLegacyLabel(l).toLowerCase() !== targetKey,
        );
        await ctx.db.patch("crmConversations", conv._id, {
          labels: remaining.length > 0 ? remaining : undefined,
          updatedAt: nowIso,
        });
      }
    }
  }

  return { deleted: true };
}

export async function toggleContactTagHandler(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    contactId: Id<"crmContacts">;
    tag: string;
  },
) {
  const contact = assertSameWorkspace(
    await ctx.db.get("crmContacts", args.contactId),
    args.workspaceId,
    "Contact",
  );
  const { membership } = await requireEditorRole(ctx, contact.workspaceId);
  await assertNotSuspended(ctx, contact.workspaceId);
  await assertRepCanAccessContact(
    ctx,
    contact.workspaceId,
    membership,
    contact.assignedTo,
  );

  const tagName = normalizeLegacyLabel(
    cleanText(args.tag, "Tag", { min: 1, max: 40 }),
  );
  const tagKey = tagName.toLowerCase();

  const legacyLabels = await clearLegacyConversationLabelsForContact(
    ctx,
    contact._id,
  );
  const current = mergeUnifiedTags(contact.tags, legacyLabels);
  const hasTag = current.some((t) => t.toLowerCase() === tagKey);
  const next = hasTag
    ? current.filter((t) => t.toLowerCase() !== tagKey)
    : [...current, tagName].slice(0, 20);

  await ctx.db.patch("crmContacts", contact._id, {
    tags: next,
    updatedAt: new Date().toISOString(),
  });

  if (!hasTag) {
    await ensureTagDefinitionsContain(ctx, contact.workspaceId, [tagName]);
  }

  return { tags: next, added: !hasTag };
}

export async function moveContactStageHandler(
  ctx: MutationCtx,
  args: {
    contactId: Id<"crmContacts">;
    stageId: string;
    pipelineId?: Id<"crmPipelines">;
    workspaceId?: Id<"workspaces">;
  },
) {
  const contact = assertSameWorkspace(
    await ctx.db.get("crmContacts", args.contactId),
    args.workspaceId,
    "Contact",
  );
  const { membership } = await requireEditorRole(ctx, contact.workspaceId);
  await assertNotSuspended(ctx, contact.workspaceId);
  await assertRepCanAccessContact(
    ctx,
    contact.workspaceId,
    membership,
    contact.assignedTo,
  );

  const targetPipelineId = args.pipelineId ?? contact.pipelineId;
  const pipeline = assertSameWorkspace(
    await ctx.db.get("crmPipelines", targetPipelineId),
    contact.workspaceId,
    "Pipeline",
  );

  if (!pipeline.stages.some((s) => s.id === args.stageId)) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "Target stage does not exist in this pipeline",
    });
  }

  const nowIso = new Date().toISOString();
  const targetStage = pipeline.stages.find((s) => s.id === args.stageId);
  const isWonStage =
    args.stageId.toLowerCase() === "won" ||
    targetStage?.name.trim().toLowerCase() === "won";

  const contactPatch: Partial<Doc<"crmContacts">> = {
    pipelineId: pipeline._id,
    stageId: args.stageId,
    updatedAt: nowIso,
  };

  if (isWonStage && !contact.wonAt) {
    contactPatch.wonAt = nowIso;
  }

  if (isWonStage && !contact.attributedToBrainAt) {
    const sourceParts = [
      contact.sourceFormName ? `Form "${contact.sourceFormName}"` : "",
      contact.sourceRotatorName
        ? `Rotator "${contact.sourceRotatorName}"`
        : "",
      contact.lastBroadcastName
        ? `Broadcast "${contact.lastBroadcastName}"`
        : "",
      contact.utmCampaign ? `Campaign "${contact.utmCampaign}"` : "",
    ].filter(Boolean);
    const sourceSummary =
      sourceParts.length > 0 ? sourceParts.join(" + ") : `Source: ${contact.source}`;
    const valueSummary =
      typeof contact.dealValue === "number" && contact.dealValue > 0
        ? ` (${contact.currency ?? "USD"} ${contact.dealValue.toLocaleString()})`
        : "";

    await ctx.db.insert("companyMemories", {
      workspaceId: contact.workspaceId,
      text: `Won deal: ${contact.name}${valueSummary} via ${sourceSummary}.`,
      kind: "decision",
      sourceRoomName: "Sales & Operations",
      createdAt: nowIso,
    });
    contactPatch.attributedToBrainAt = nowIso;
  }

  await ctx.db.patch("crmContacts", contact._id, contactPatch);
  if (contact.stageId !== args.stageId) {
    await ctx.scheduler.runAfter(0, internal.crm_automations.fireEventAutomations, {
      workspaceId: contact.workspaceId,
      triggerType: "stage_changed",
      contactId: contact._id,
      stageId: args.stageId,
    });
    await ctx.scheduler.runAfter(0, internal.trigger_runner.dispatchAppEventTriggers, {
      workspaceId: contact.workspaceId,
      sourceSlug: "growth-agent",
      eventType: "Deal Stage Changed",
      sourceEvent: "Deal Stage Changed",
      payloadJson: JSON.stringify({
        event: "deal_stage_changed",
        contactId: contact._id,
        contactName: redactContactInfo(contact.name).slice(0, 120),
        fromStageId: contact.stageId,
        toStageId: args.stageId,
        toStageName: targetStage?.name?.slice(0, 80),
        pipelineId: pipeline._id,
        dealValue: contact.dealValue,
        currency: contact.currency,
        changedAt: nowIso,
      }),
      idempotencyKey: `stage_changed:${contact._id}:${contact.stageId}:${args.stageId}:${nowIso}`,
    });
  }
  return contact._id;
}

export async function deleteContactHandler(
  ctx: MutationCtx,
  args: {
    contactId: Id<"crmContacts">;
    workspaceId?: Id<"workspaces">;
  },
) {
  const contact = assertSameWorkspace(
    await ctx.db.get("crmContacts", args.contactId),
    args.workspaceId,
    "Contact",
  );
  const { membership } = await requireEditorRole(ctx, contact.workspaceId);
  await assertNotSuspended(ctx, contact.workspaceId);
  await assertRepCanAccessContact(
    ctx,
    contact.workspaceId,
    membership,
    contact.assignedTo,
  );

  const [tasks, conversations, suggestions] = await Promise.all([
    ctx.db
      .query("crmTasks")
      .withIndex("by_contact", (q) => q.eq("contactId", contact._id))
      .collect(),
    ctx.db
      .query("crmConversations")
      .withIndex("by_contact", (q) => q.eq("contactId", contact._id))
      .collect(),
    ctx.db
      .query("crmStageSuggestions")
      .withIndex("by_contact", (q) => q.eq("contactId", contact._id))
      .collect(),
  ]);

  for (const conv of conversations) {
    const messages = await ctx.db
      .query("crmMessages")
      .withIndex("by_conversation", (q) => q.eq("conversationId", conv._id))
      .collect();
    await Promise.all(
      messages.map((m) => ctx.db.delete("crmMessages", m._id)),
    );
    await ctx.db.delete("crmConversations", conv._id);
  }

  await Promise.all([
    ...tasks.map((t) => ctx.db.delete("crmTasks", t._id)),
    ...suggestions.map((s) => ctx.db.delete("crmStageSuggestions", s._id)),
  ]);
  await ctx.db.delete("crmContacts", contact._id);
  return null;
}

export async function bulkImportContactsHandler(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    rows: Array<{
      name: string;
      phone?: string;
      email?: string;
      company?: string;
      tags?: string[];
      notes?: string;
    }>;
  },
) {
  await requireEditorRole(ctx, args.workspaceId);
  await assertNotSuspended(ctx, args.workspaceId);
  if (args.rows.length > 200) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "Import up to 200 contacts per batch",
    });
  }

  let pipeline = await resolveContactPipeline(ctx, args.workspaceId, undefined);
  if (!pipeline) {
    const defaults = await ensureWorkspaceDefaults(ctx, args.workspaceId);
    pipeline = defaults.pipeline;
  }
  const defaultStageId = pipeline.stages[0]?.id ?? "new_lead";
  const nowIso = new Date().toISOString();

  let created = 0;
  let skipped = 0;
  for (const row of args.rows) {
    const name = row.name.trim().slice(0, 120);
    if (!name) {
      skipped += 1;
      continue;
    }
    const phone = normalizeImportPhone(row.phone);
    if (phone) {
      const existing = await ctx.db
        .query("crmContacts")
        .withIndex("by_workspace_and_phone", (q) =>
          q.eq("workspaceId", args.workspaceId).eq("phone", phone),
        )
        .first();
      if (existing) {
        skipped += 1;
        continue;
      }
    }
    const tags = (row.tags ?? [])
      .map((t) => t.trim().slice(0, 40))
      .filter(Boolean)
      .slice(0, 12);
    const email = row.email?.trim().slice(0, 160) || undefined;
    const companyName = row.company?.trim().slice(0, 120) || undefined;
    const resolvedCompany = await resolveOrCreateCompanyForContact(ctx, {
      workspaceId: args.workspaceId,
      companyName,
      contactEmail: email,
      nowIso,
    });
    await ctx.db.insert("crmContacts", {
      workspaceId: args.workspaceId,
      name,
      phone,
      email,
      ...(resolvedCompany.companyName ? { company: resolvedCompany.companyName } : {}),
      ...(resolvedCompany.companyId ? { companyId: resolvedCompany.companyId } : {}),
      pipelineId: pipeline._id,
      stageId: defaultStageId,
      tags,
      notes: row.notes?.trim().slice(0, 2000) || undefined,
      source: "manual",
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    created += 1;
  }
  return { created, skipped };
}

export async function bulkUpdateContactsHandler(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    contactIds: Id<"crmContacts">[];
    action: "add_tag" | "move_stage" | "assign_owner" | "delete";
    tag?: string;
    stageId?: string;
    assignedTo?: Id<"users">;
  },
) {
  const { membership } = await requireEditorRole(ctx, args.workspaceId);
  await assertNotSuspended(ctx, args.workspaceId);
  const nowIso = new Date().toISOString();
  let updated = 0;

  const targetIds = args.contactIds.slice(0, 100);
  const loadedContacts = await Promise.all(
    targetIds.map((contactId) => ctx.db.get("crmContacts", contactId)),
  );

  for (const contact of loadedContacts) {
    if (!contact || contact.workspaceId !== args.workspaceId) continue;
    await assertRepCanAccessContact(
      ctx,
      args.workspaceId,
      membership,
      contact.assignedTo,
    );
  }

  for (const contact of loadedContacts) {
    if (!contact || contact.workspaceId !== args.workspaceId) continue;

    if (args.action === "delete") {
      const [tasks, conversations, suggestions] = await Promise.all([
        ctx.db.query("crmTasks").withIndex("by_contact", (q) => q.eq("contactId", contact._id)).collect(),
        ctx.db.query("crmConversations").withIndex("by_contact", (q) => q.eq("contactId", contact._id)).collect(),
        ctx.db.query("crmStageSuggestions").withIndex("by_contact", (q) => q.eq("contactId", contact._id)).collect(),
      ]);
      for (const conv of conversations) {
        const msgs = await ctx.db.query("crmMessages").withIndex("by_conversation", (q) => q.eq("conversationId", conv._id)).collect();
        await Promise.all(msgs.map((m) => ctx.db.delete("crmMessages", m._id)));
        await ctx.db.delete("crmConversations", conv._id);
      }
      await Promise.all([
        ...tasks.map((t) => ctx.db.delete("crmTasks", t._id)),
        ...suggestions.map((s) => ctx.db.delete("crmStageSuggestions", s._id)),
      ]);
      await ctx.db.delete("crmContacts", contact._id);
      updated += 1;
    } else if (args.action === "add_tag" && args.tag?.trim()) {
      const nextTag = args.tag.trim().slice(0, 40);
      if (!contact.tags.includes(nextTag)) {
        await ctx.db.patch("crmContacts", contact._id, {
          tags: [...contact.tags, nextTag].slice(0, 20),
          updatedAt: nowIso,
        });
      }
      updated += 1;
    } else if (args.action === "move_stage" && args.stageId) {
      await ctx.db.patch("crmContacts", contact._id, {
        stageId: args.stageId,
        ...(args.stageId === "won" && !contact.wonAt ? { wonAt: nowIso } : {}),
        updatedAt: nowIso,
      });
      updated += 1;
    } else if (args.action === "assign_owner") {
      await ctx.db.patch("crmContacts", contact._id, {
        assignedTo: args.assignedTo,
        updatedAt: nowIso,
      });
      const convs = await ctx.db
        .query("crmConversations")
        .withIndex("by_contact", (q) => q.eq("contactId", contact._id))
        .collect();
      await Promise.all(
        convs.map((conv) =>
          ctx.db.patch("crmConversations", conv._id, {
            assignedTo: args.assignedTo,
            updatedAt: nowIso,
          }),
        ),
      );
      updated += 1;
    }
  }
  return { updated };
}

export async function mergeContactsHandler(
  ctx: MutationCtx,
  args: {
    workspaceId: Id<"workspaces">;
    primaryId: Id<"crmContacts">;
    secondaryIds: Id<"crmContacts">[];
  },
) {
  const { membership } = await requireEditorRole(ctx, args.workspaceId);
  await assertNotSuspended(ctx, args.workspaceId);
  const primary = assertSameWorkspace(
    await ctx.db.get("crmContacts", args.primaryId),
    args.workspaceId,
    "Primary contact",
  );
  await assertRepCanAccessContact(
    ctx,
    args.workspaceId,
    membership,
    primary.assignedTo,
  );

  const tagSet = new Set(primary.tags);
  const noteParts = primary.notes ? [primary.notes] : [];
  const customFields: Record<string, string> = { ...(primary.customFields ?? {}) };
  let phone = primary.phone;
  let email = primary.email;
  let companyId = primary.companyId;
  let company = primary.company;

  for (const secId of args.secondaryIds) {
    if (secId === primary._id) continue;
    const sec = await ctx.db.get("crmContacts", secId);
    if (!sec || sec.workspaceId !== args.workspaceId) continue;
    await assertRepCanAccessContact(
      ctx,
      args.workspaceId,
      membership,
      sec.assignedTo,
    );

    if (!phone && sec.phone) phone = sec.phone;
    if (!email && sec.email) email = sec.email;
    if (!companyId && sec.companyId) {
      companyId = sec.companyId;
      company = sec.company ?? company;
    } else if (!company && sec.company) {
      company = sec.company;
    }
    for (const t of sec.tags) tagSet.add(t);
    if (sec.customFields) {
      for (const [k, v] of Object.entries(sec.customFields)) {
        if (!customFields[k]) customFields[k] = v;
      }
    }
    if (sec.notes) noteParts.push(`[Merged from ${sec.name}]\n${sec.notes}`);

    const [tasks, conversations, suggestions] = await Promise.all([
      ctx.db.query("crmTasks").withIndex("by_contact", (q) => q.eq("contactId", sec._id)).collect(),
      ctx.db.query("crmConversations").withIndex("by_contact", (q) => q.eq("contactId", sec._id)).collect(),
      ctx.db.query("crmStageSuggestions").withIndex("by_contact", (q) => q.eq("contactId", sec._id)).collect(),
    ]);
    await Promise.all([
      ...tasks.map((t) => ctx.db.patch("crmTasks", t._id, { contactId: primary._id })),
      ...conversations.map((c) => ctx.db.patch("crmConversations", c._id, { contactId: primary._id })),
      ...suggestions.map((s) => ctx.db.patch("crmStageSuggestions", s._id, { contactId: primary._id })),
    ]);
    await ctx.db.delete("crmContacts", sec._id);
  }

  const nowIso = new Date().toISOString();
  if (!companyId && (company?.trim() || email)) {
    const resolvedCompany = await resolveOrCreateCompanyForContact(ctx, {
      workspaceId: args.workspaceId,
      companyName: company,
      contactEmail: email,
      assignedTo: primary.assignedTo,
      isDemo: primary.isDemo,
      nowIso,
    });
    companyId = resolvedCompany.companyId;
    company = resolvedCompany.companyName;
  }

  await ctx.db.patch("crmContacts", primary._id, {
    phone,
    email,
    companyId,
    company,
    tags: Array.from(tagSet).slice(0, 20),
    ...(Object.keys(customFields).length > 0 ? { customFields } : {}),
    notes: noteParts.join("\n\n").slice(0, 4000) || undefined,
    updatedAt: nowIso,
  });
  return null;
}

export async function setContactOptOutHandler(
  ctx: MutationCtx,
  args: {
    contactId: Id<"crmContacts">;
    optedOut: boolean;
    reason?: string;
    workspaceId?: Id<"workspaces">;
  },
) {
  const contact = assertSameWorkspace(
    await ctx.db.get("crmContacts", args.contactId),
    args.workspaceId,
    "Contact",
  );
  const { membership } = await requireEditorRole(ctx, contact.workspaceId);
  await assertNotSuspended(ctx, contact.workspaceId);
  await assertRepCanAccessContact(
    ctx,
    contact.workspaceId,
    membership,
    contact.assignedTo,
  );

  const nowIso = new Date().toISOString();
  const reason = cleanOptionalText(args.reason, "Opt-out reason", 120);
  await ctx.db.patch("crmContacts", contact._id, {
    optedOut: args.optedOut,
    optedOutAt: args.optedOut ? nowIso : undefined,
    optOutReason: args.optedOut ? reason ?? "Marked manually" : undefined,
    updatedAt: nowIso,
  });
  return contact._id;
}
