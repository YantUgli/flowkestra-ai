import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import {
  DEFAULT_KNOWLEDGE_SETTINGS,
  KNOWLEDGE_LIMITS,
  formatPassages,
  type KnowledgeSettings,
  type PromptKnowledge,
} from "./knowledge";
import { logMemoryLineage, notifyAdminsOfMemoryReview } from "./memory_audit";
import {
  DEFAULT_AUTO_ACTIVATE_CONFIDENCE,
  DEFAULT_REVIEW_DAYS,
  MEMORY_RATIONALE_MAX,
  MEMORY_SOURCE_QUOTE_MAX,
  MEMORY_TEXT_MAX,
  canMemberReadScopedRecord,
  computeDefaultReviewAfter,
  detectSensitiveMemoryContent,
  findStrongMemoryConflicts,
  isMemoryCurrentlyEffective,
  normalizeIsoDateInput,
  resolveEffectiveStatus,
  type MemoryGovernanceKind,
} from "./memory_governance";

export type LoadedKnowledgeSettings = KnowledgeSettings & {
  reviewDaysDecision: number;
  reviewDaysFact: number;
  reviewDaysPreference: number;
  autoActivateConfidence: number;
};

export async function loadKnowledgeSettings(
  ctx: QueryCtx,
  workspaceId: Id<"workspaces">,
): Promise<LoadedKnowledgeSettings> {
  const row = await ctx.db
    .query("knowledgeSettings")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .unique();
  if (!row) {
    return {
      ...DEFAULT_KNOWLEDGE_SETTINGS,
      reviewDaysDecision: DEFAULT_REVIEW_DAYS.decision,
      reviewDaysFact: DEFAULT_REVIEW_DAYS.client_fact,
      reviewDaysPreference: DEFAULT_REVIEW_DAYS.preference,
      autoActivateConfidence: DEFAULT_AUTO_ACTIVATE_CONFIDENCE,
    };
  }
  return {
    ragEnabled: row.ragEnabled,
    topK: row.topK,
    memoryEnabled: row.memoryEnabled,
    maxMemories: row.maxMemories,
    reviewDaysDecision: row.reviewDaysDecision ?? DEFAULT_REVIEW_DAYS.decision,
    reviewDaysFact: row.reviewDaysFact ?? DEFAULT_REVIEW_DAYS.client_fact,
    reviewDaysPreference: row.reviewDaysPreference ?? DEFAULT_REVIEW_DAYS.preference,
    autoActivateConfidence: row.autoActivateConfidence ?? DEFAULT_AUTO_ACTIVATE_CONFIDENCE,
  };
}

export type Audience = "internal" | "external";

export type KnowledgeRun = {
  /** Goes into the system prompt. */
  prompt: PromptKnowledge | undefined;
  /** Stored on the run trace so the action knows which tools to offer. Set server-side only. */
  trace:
    | { workspaceId: Id<"workspaces">; agentId: Id<"agents">; search: boolean; memory: boolean; audience: Audience }
    | undefined;
};

function canReadKnowledgeDocForAudience(
  doc: { visibility?: string; accessScope?: string },
  audience: Audience,
  memberRole?: string,
  userId?: Id<"users">,
): boolean {
  if (audience === "external") {
    return (
      doc.visibility === "external" &&
      doc.accessScope !== "restricted" &&
      doc.accessScope !== "private"
    );
  }
  if (memberRole !== undefined) {
    return canMemberReadScopedRecord(doc, memberRole, userId ?? "");
  }
  return !doc.accessScope || doc.accessScope === "org" || doc.accessScope === "team";
}

/** Decides which knowledge tools an agent gets and loads its active, effective memory notes. */
export async function loadKnowledgeForRun(
  ctx: QueryCtx,
  workspaceId: Id<"workspaces">,
  agentId: Id<"agents">,
  audience: Audience = "internal",
  access?: { memberRole?: string; userId?: Id<"users"> },
): Promise<KnowledgeRun> {
  const settings = await loadKnowledgeSettings(ctx, workspaceId);
  const rawAgent = await ctx.db.get("agents", agentId);
  const agent = rawAgent && rawAgent.workspaceId === workspaceId ? rawAgent : null;
  const isProjectAgent = agent?.scope === "project";
  const assignedDocIdSet =
    agent?.assignedDocIds !== undefined ? new Set(agent.assignedDocIds) : null;
  let search = false;
  if (settings.ragEnabled) {
    if (audience === "external") {
      // External contacts may only search documents explicitly marked "external" (Client-Safe) and non-restricted.
      const [companyDocs, agentDocs] = await Promise.all([
        isProjectAgent || (assignedDocIdSet !== null && assignedDocIdSet.size === 0)
          ? Promise.resolve([] as Doc<"knowledgeDocs">[])
          : assignedDocIdSet !== null
            ? Promise.all(
                Array.from(assignedDocIdSet).map((id) => ctx.db.get("knowledgeDocs", id)),
              ).then((docs) =>
                docs.filter(
                  (d): d is Doc<"knowledgeDocs"> => d !== null && d.workspaceId === workspaceId,
                ),
              )
            : ctx.db
                .query("knowledgeDocs")
                .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
                .take(100),
        ctx.db
          .query("agentDocs")
          .withIndex("by_agent", (q) => q.eq("agentId", agentId))
          .take(25),
      ]);
      search =
        companyDocs.some((d) => canReadKnowledgeDocForAudience(d, "external")) ||
        agentDocs.some((d) => canReadKnowledgeDocForAudience(d, "external"));
    } else {
      // Offer search when there is readable company knowledge (for workspace agents) OR agent-specific reference files.
      let anyCompanyDoc: Doc<"knowledgeDocs"> | null = null;
      if (!isProjectAgent) {
        if (assignedDocIdSet !== null) {
          if (assignedDocIdSet.size > 0) {
            const assignedDocs = await Promise.all(
              Array.from(assignedDocIdSet).map((id) => ctx.db.get("knowledgeDocs", id)),
            );
            anyCompanyDoc =
              assignedDocs.find(
                (d): d is Doc<"knowledgeDocs"> =>
                  d !== null &&
                  d.workspaceId === workspaceId &&
                  canReadKnowledgeDocForAudience(d, "internal", access?.memberRole, access?.userId),
              ) ?? null;
          }
        } else {
          const docs = await ctx.db
            .query("knowledgeDocs")
            .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
            .take(100);
          anyCompanyDoc =
            docs.find((d) =>
              canReadKnowledgeDocForAudience(d, "internal", access?.memberRole, access?.userId),
            ) ?? null;
        }
      }
      if (anyCompanyDoc !== null) {
        search = true;
      } else {
        const agentDocs = await ctx.db
          .query("agentDocs")
          .withIndex("by_agent", (q) => q.eq("agentId", agentId))
          .take(25);
        const anyAgentDoc = agentDocs.find((d) =>
          canReadKnowledgeDocForAudience(d, "internal", access?.memberRole, access?.userId),
        );
        if (anyAgentDoc !== undefined) {
          search = true;
        } else if (!isProjectAgent) {
          const [anyMarketingDoc, anyMarketingRoom] = await Promise.all([
            ctx.db
              .query("marketingDocs")
              .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
              .first(),
            ctx.db
              .query("rooms")
              .withIndex("by_workspace_and_last_message", (q) => q.eq("workspaceId", workspaceId))
              .take(50),
          ]);
          search =
            anyMarketingDoc !== null ||
            anyMarketingRoom.some((r) => Boolean(r.marketingKind));
        }
      }
    }
  }
  // External contacts never read or write internal agent persistent memories.
  const memory = audience === "internal" && settings.memoryEnabled;
  if (!search && !memory) return { prompt: undefined, trace: undefined };
  const nowIso = new Date().toISOString();
  const limit = Math.min(settings.maxMemories, KNOWLEDGE_LIMITS.memoryHardCap);
  const rawNotes = memory
    ? await ctx.db
        .query("agentMemories")
        .withIndex("by_agent", (q) => q.eq("agentId", agentId))
        .order("desc")
        .take(Math.min(Math.max(limit * 2, limit + 40), 200))
    : [];
  const notes = rawNotes.filter((m) => isMemoryCurrentlyEffective(m, nowIso)).slice(0, limit);

  // Keep General (Business / Company-Wide) Marketing Memories top-of-mind for all internal agents.
  let marketingTopOfMind: string[] = [];
  if (memory && !isProjectAgent) {
    const wsRooms = await ctx.db
      .query("rooms")
      .withIndex("by_workspace_and_last_message", (q) => q.eq("workspaceId", workspaceId))
      .take(50);
    const generalMarketingRoom = wsRooms.find(
      (r) => r.marketingKind === "evergreen" && r.status !== "archived",
    );
    if (generalMarketingRoom) {
      const mktMemories = await ctx.db
        .query("projectMemories")
        .withIndex("by_room", (q) => q.eq("roomId", generalMarketingRoom._id))
        .order("desc")
        .take(40);
      marketingTopOfMind = mktMemories
        .filter((m) => isMemoryCurrentlyEffective(m, nowIso))
        .slice(0, 12)
        .reverse()
        .map((m) => `[Business Marketing Memory] ${m.text}`);
    }
  }

  return {
    prompt: {
      search,
      memory,
      memories: [...marketingTopOfMind, ...notes.reverse().map((m) => m.text)],
    },
    trace: { workspaceId, agentId, search, memory, audience },
  };
}

/** Best matching passages for a query, as text for the model. */
export async function searchPassages(
  ctx: QueryCtx,
  workspaceId: Id<"workspaces">,
  query: string,
  agentId?: Id<"agents">,
  audience: Audience = "internal",
  memberRole?: string,
  userId?: Id<"users">,
): Promise<string> {
  const text = query.trim().slice(0, 300);
  if (!text) return "Provide a search query.";
  const nowIso = new Date().toISOString();
  const settings = await loadKnowledgeSettings(ctx, workspaceId);
  const rawAgent = agentId ? await ctx.db.get("agents", agentId) : null;
  const agent = rawAgent && rawAgent.workspaceId === workspaceId ? rawAgent : null;
  const isProjectAgent = agent?.scope === "project";
  const assignedDocIdSet =
    agent?.assignedDocIds !== undefined ? new Set(agent.assignedDocIds) : null;
  const takeCount =
    audience === "external" || memberRole !== undefined ? settings.topK * 4 : settings.topK;
  const companyTakeCount =
    assignedDocIdSet !== null ? Math.max(takeCount, settings.topK * 4) : takeCount;
  const companySearchAllowed =
    !isProjectAgent && !(assignedDocIdSet !== null && assignedDocIdSet.size === 0);

  let filteredCompanyHits: Doc<"knowledgeChunks">[] = [];
  let filteredAgentHits: Doc<"agentChunks">[] = [];

  if (audience === "external") {
    if (companySearchAllowed) {
      const preFilteredCompany = await ctx.db
        .query("knowledgeChunks")
        .withSearchIndex("search_text_by_visibility", (q) =>
          q.search("text", text).eq("workspaceId", workspaceId).eq("visibility", "external"),
        )
        .take(companyTakeCount);
      const scopedCompany =
        assignedDocIdSet !== null
          ? preFilteredCompany.filter((h) => assignedDocIdSet.has(h.docId))
          : preFilteredCompany;
      const preIds = Array.from(new Set(scopedCompany.map((h) => h.docId)));
      const preDocs = await Promise.all(preIds.map((id) => ctx.db.get("knowledgeDocs", id)));
      const allowedPre = new Set(
        preDocs
          .filter((d): d is Doc<"knowledgeDocs"> =>
            Boolean(d && d.workspaceId === workspaceId && canReadKnowledgeDocForAudience(d, "external")),
          )
          .map((d) => d._id),
      );
      filteredCompanyHits = scopedCompany.filter((h) => allowedPre.has(h.docId));

      // Backwards compatibility for older chunks created before `visibility` was denormalized onto chunks.
      if (filteredCompanyHits.length === 0) {
        const legacyHits = await ctx.db
          .query("knowledgeChunks")
          .withSearchIndex("search_text", (q) => q.search("text", text).eq("workspaceId", workspaceId))
          .take(companyTakeCount);
        const scopedLegacy =
          assignedDocIdSet !== null
            ? legacyHits.filter((h) => assignedDocIdSet.has(h.docId))
            : legacyHits;
        const legacyIds = Array.from(new Set(scopedLegacy.map((h) => h.docId)));
        const legacyDocs = await Promise.all(legacyIds.map((id) => ctx.db.get("knowledgeDocs", id)));
        const allowedLegacy = new Set(
          legacyDocs
            .filter((d): d is Doc<"knowledgeDocs"> =>
              Boolean(d && d.workspaceId === workspaceId && canReadKnowledgeDocForAudience(d, "external")),
            )
            .map((d) => d._id),
        );
        filteredCompanyHits = scopedLegacy.filter((h) => allowedLegacy.has(h.docId));
      }
    }

    if (agentId) {
      const preFilteredAgent = await ctx.db
        .query("agentChunks")
        .withSearchIndex("search_text_by_visibility", (q) =>
          q.search("text", text).eq("agentId", agentId).eq("visibility", "external"),
        )
        .take(takeCount);
      const preAgentIds = Array.from(new Set(preFilteredAgent.map((h) => h.docId)));
      const preAgentDocs = await Promise.all(preAgentIds.map((id) => ctx.db.get("agentDocs", id)));
      const allowedPreAgent = new Set(
        preAgentDocs
          .filter((d): d is Doc<"agentDocs"> =>
            Boolean(d && d.workspaceId === workspaceId && canReadKnowledgeDocForAudience(d, "external")),
          )
          .map((d) => d._id),
      );
      filteredAgentHits = preFilteredAgent.filter((h) => allowedPreAgent.has(h.docId));

      // Backwards compatibility for older agent chunks created before `visibility` was denormalized.
      if (filteredAgentHits.length === 0) {
        const legacyAgentHits = await ctx.db
          .query("agentChunks")
          .withSearchIndex("search_text", (q) => q.search("text", text).eq("agentId", agentId))
          .take(takeCount);
        const legacyAgentIds = Array.from(new Set(legacyAgentHits.map((h) => h.docId)));
        const legacyAgentDocs = await Promise.all(legacyAgentIds.map((id) => ctx.db.get("agentDocs", id)));
        const allowedLegacyAgent = new Set(
          legacyAgentDocs
            .filter((d): d is Doc<"agentDocs"> =>
              Boolean(d && d.workspaceId === workspaceId && canReadKnowledgeDocForAudience(d, "external")),
            )
            .map((d) => d._id),
        );
        filteredAgentHits = legacyAgentHits.filter((h) => allowedLegacyAgent.has(h.docId));
      }
    }
  } else {
    const rawCompanyHits: Doc<"knowledgeChunks">[] = companySearchAllowed
      ? await ctx.db
          .query("knowledgeChunks")
          .withSearchIndex("search_text", (q) => q.search("text", text).eq("workspaceId", workspaceId))
          .take(companyTakeCount)
      : [];
    const scopedCompanyHits: Doc<"knowledgeChunks">[] =
      assignedDocIdSet !== null
        ? rawCompanyHits.filter((h) => assignedDocIdSet.has(h.docId))
        : rawCompanyHits;
    const companyDocIds = Array.from(new Set(scopedCompanyHits.map((h) => h.docId)));
    const companyDocs = await Promise.all(companyDocIds.map((id) => ctx.db.get("knowledgeDocs", id)));
    const allowedCompany = new Set(
      companyDocs
        .filter((d): d is Doc<"knowledgeDocs"> =>
          Boolean(
            d &&
              d.workspaceId === workspaceId &&
              canReadKnowledgeDocForAudience(d, "internal", memberRole, userId),
          ),
        )
        .map((d) => d._id),
    );
    filteredCompanyHits = scopedCompanyHits.filter((h) => allowedCompany.has(h.docId));

    const rawAgentHits: Doc<"agentChunks">[] = agentId
      ? await ctx.db
          .query("agentChunks")
          .withSearchIndex("search_text", (q) => q.search("text", text).eq("agentId", agentId))
          .take(takeCount)
      : [];
    if (rawAgentHits.length > 0) {
      const agentDocIds = Array.from(new Set(rawAgentHits.map((h) => h.docId)));
      const agentDocs = await Promise.all(agentDocIds.map((id) => ctx.db.get("agentDocs", id)));
      const allowedAgent = new Set(
        agentDocs
          .filter((d): d is Doc<"agentDocs"> =>
            Boolean(
              d &&
                d.workspaceId === workspaceId &&
                canReadKnowledgeDocForAudience(d, "internal", memberRole, userId),
            ),
          )
          .map((d) => d._id),
      );
      filteredAgentHits = rawAgentHits.filter((h) => allowedAgent.has(h.docId));
    }
  }

  let marketingPassages: Array<{ title: string; text: string }> = [];
  if (audience === "internal" && !isProjectAgent) {
    const terms = text.toLowerCase().split(/\s+/).filter((w) => w.length >= 2);
    const [mDocs, wsRooms] = await Promise.all([
      ctx.db
        .query("marketingDocs")
        .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
        .take(40),
      ctx.db
        .query("rooms")
        .withIndex("by_workspace_and_last_message", (q) => q.eq("workspaceId", workspaceId))
        .take(50),
    ]);
    const marketingRooms = wsRooms.filter((r) => Boolean(r.marketingKind) && r.status !== "archived");

    const projectPassages: Array<{ title: string; text: string }> = [];
    for (const mr of marketingRooms.slice(0, 10)) {
      const [canvasItems, memories, srcChunks] = await Promise.all([
        ctx.db
          .query("projectCanvasItems")
          .withIndex("by_room", (q) => q.eq("roomId", mr._id))
          .take(15),
        ctx.db
          .query("projectMemories")
          .withIndex("by_room", (q) => q.eq("roomId", mr._id))
          .take(30),
        ctx.db
          .query("projectDocChunks")
          .withSearchIndex("search_text", (q) => q.search("text", text).eq("roomId", mr._id))
          .take(2),
      ]);
      const matchingMem = memories
        .filter((m) => isMemoryCurrentlyEffective(m, nowIso))
        .filter((m) => {
          const hay = m.text.toLowerCase();
          return terms.length === 0 || terms.some((t) => hay.includes(t));
        })
        .slice(0, 4);
      if (matchingMem.length > 0) {
        projectPassages.push({
          title: `Memory (${mr.name})`,
          text: matchingMem.map((m) => `- ${m.text}`).join("\n"),
        });
      }
      for (const ch of srcChunks) {
        projectPassages.push({
          title: `${ch.title} (${mr.name})`,
          text: ch.text.slice(0, 900),
        });
      }
      for (const item of canvasItems) {
        const hay = `${item.title}\n${item.content}`.toLowerCase();
        if (terms.length === 0 || terms.some((t) => hay.includes(t))) {
          projectPassages.push({
            title: `${item.title} (${mr.name})`,
            text: item.content.slice(0, 900),
          });
        }
      }
    }

    const legacyPassages = mDocs
      .filter((d) => {
        if (d.status === "archived") return false;
        const hay = `${d.title}\n${d.content}`.toLowerCase();
        return terms.length === 0 || terms.some((t) => hay.includes(t));
      })
      .slice(0, 2)
      .map((d) => ({
        title: `${d.title} (Marketing)`,
        text: d.content.slice(0, 900),
      }));

    marketingPassages = [...projectPassages, ...legacyPassages].slice(0, 8);
  }

  const combined = [
    ...filteredAgentHits.map((h) => ({ title: `${h.title} (Agent file)`, text: h.text })),
    ...filteredCompanyHits.map((h) => ({ title: h.title, text: h.text })),
    ...marketingPassages,
  ].slice(0, settings.topK);
  return formatPassages(combined);
}

export type SaveMemoryOptions = {
  kind?: MemoryGovernanceKind;
  rationale?: string;
  replaces?: string;
  confidence?: number;
  validFrom?: string;
  validUntil?: string;
  sourceQuote?: string;
  sourceRoomName?: string;
};

function customReviewDaysForKind(
  kind: MemoryGovernanceKind | undefined,
  settings: LoadedKnowledgeSettings,
): number | undefined {
  if (kind === "decision") return settings.reviewDaysDecision;
  if (kind === "client_fact") return settings.reviewDaysFact;
  if (kind === "preference") return settings.reviewDaysPreference;
  return undefined;
}

/** Saves one note with secret blocking, confidence review gating, and non-destructive superseding. */
export async function saveMemory(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
  agentId: Id<"agents">,
  fact: string,
  opts?: SaveMemoryOptions,
): Promise<string> {
  const text = fact.trim().replace(/\s+/g, " ").slice(0, MEMORY_TEXT_MAX);
  if (!text) return "Nothing to save.";
  const rationale = opts?.rationale?.trim().replace(/\s+/g, " ").slice(0, MEMORY_RATIONALE_MAX) || undefined;
  const sourceQuote =
    opts?.sourceQuote?.trim().replace(/\s+/g, " ").slice(0, MEMORY_SOURCE_QUOTE_MAX) || undefined;
  const agent = await ctx.db.get("agents", agentId);
  if (!agent || agent.workspaceId !== workspaceId) return "Memory is not available.";

  const secretCheck =
    [text, rationale ?? "", sourceQuote ?? ""]
      .map((field) => detectSensitiveMemoryContent(field))
      .find((res) => res.blocked) ?? null;
  if (secretCheck) {
    await logMemoryLineage(ctx, {
      workspaceId,
      actorName: agent.name,
      agentId,
      agentName: agent.name,
      action: "memory_blocked_secret",
      summary: `Blocked sensitive note on ${agent.name} (${secretCheck.reason ?? "sensitive content"})`,
      outcome: "blocked",
      resultNote: secretCheck.reason,
    });
    return "Blocked: could not save because this note looks like a secret or payment card.";
  }

  const settings = await loadKnowledgeSettings(ctx, workspaceId);
  if (!settings.memoryEnabled) return "Memory is turned off for this workspace.";
  const limit = Math.min(settings.maxMemories, KNOWLEDGE_LIMITS.memoryHardCap);
  const allExisting = await ctx.db
    .query("agentMemories")
    .withIndex("by_agent", (q) => q.eq("agentId", agentId))
    .order("desc")
    .take(limit + 105);

  const now = new Date().toISOString();
  const activeExisting = allExisting.filter((m) => isMemoryCurrentlyEffective(m, now));
  const proposedExisting = allExisting.filter((m) => resolveEffectiveStatus(m, now) === "proposed");
  const confidence =
    typeof opts?.confidence === "number" && Number.isFinite(opts.confidence)
      ? Math.min(1, Math.max(0, opts.confidence))
      : undefined;
  const needsReview = confidence !== undefined && confidence < settings.autoActivateConfidence;

  if (activeExisting.some((m) => m.text.toLowerCase() === text.toLowerCase())) {
    return "Already remembered.";
  }
  if (needsReview && proposedExisting.some((m) => m.text.toLowerCase() === text.toLowerCase())) {
    return "Already waiting for review (Waiting for Review).";
  }

  const validFrom = normalizeIsoDateInput(opts?.validFrom) ?? now;
  const validUntil = normalizeIsoDateInput(opts?.validUntil);
  const reviewAfter = computeDefaultReviewAfter(
    opts?.kind,
    validFrom,
    customReviewDaysForKind(opts?.kind, settings),
  );

  if (needsReview) {
    await ctx.db.insert("agentMemories", {
      workspaceId,
      agentId,
      text,
      kind: opts?.kind,
      status: "proposed",
      rationale,
      validFrom,
      validUntil,
      reviewAfter,
      confidence,
      sourceQuote,
      sourceRoomName: opts?.sourceRoomName?.trim().slice(0, 120) || undefined,
      updatedAt: now,
    });
    await logMemoryLineage(ctx, {
      workspaceId,
      actorName: agent.name,
      agentId,
      agentName: agent.name,
      action: "memory_proposed",
      summary: `Proposed note for ${agent.name}: ${text.slice(0, 120)}`,
      outcome: "needs_approval",
      resultNote: `Confidence ${confidence.toFixed(2)} below auto-save threshold ${settings.autoActivateConfidence.toFixed(2)}`,
    });
    await notifyAdminsOfMemoryReview(ctx, {
      workspaceId,
      agentId,
      title: "Agent note waiting for review",
      summary: `${agent.name} wants to remember: ${text.slice(0, 160)}`,
    });
    return "Saved for admin review (Waiting for Review).";
  }

  const conflicts = findStrongMemoryConflicts(activeExisting, text, {
    newKind: opts?.kind,
    replaces: opts?.replaces,
    nowIso: now,
  });
  const newId = await ctx.db.insert("agentMemories", {
    workspaceId,
    agentId,
    text,
    kind: opts?.kind,
    status: "active",
    rationale,
    validFrom,
    validUntil,
    reviewAfter,
    confidence,
    sourceQuote,
    sourceRoomName: opts?.sourceRoomName?.trim().slice(0, 120) || undefined,
    updatedAt: now,
  });

  const conflictIds = new Set(conflicts.map((c) => c._id));
  for (const old of conflicts) {
    await ctx.db.patch("agentMemories", old._id, {
      status: "superseded",
      supersededAt: now,
      supersededBy: newId,
      validUntil: old.validUntil ?? now,
      updatedAt: now,
    });
    await logMemoryLineage(ctx, {
      workspaceId,
      actorName: agent.name,
      agentId,
      agentName: agent.name,
      action: "memory_superseded",
      summary: `Replaced outdated note on ${agent.name}: ${old.text.slice(0, 120)}`,
      outcome: "allowed",
    });
  }

  // Soft-expire active overflow entries so history is preserved while active list stays trimmed to limit.
  const remainingActive = activeExisting.filter((m) => !conflictIds.has(m._id));
  for (const old of remainingActive.slice(limit - 1)) {
    await ctx.db.patch("agentMemories", old._id, {
      status: "expired",
      supersededAt: now,
      updatedAt: now,
    });
  }

  // Only hard-delete extremely old retired rows beyond limit + 100.
  if (allExisting.length > limit + 100) {
    const retired = allExisting.filter(
      (m) =>
        !conflictIds.has(m._id) &&
        !isMemoryCurrentlyEffective(m, now) &&
        resolveEffectiveStatus(m, now) !== "proposed",
    );
    for (const stale of retired.slice(100)) {
      await ctx.db.delete("agentMemories", stale._id);
    }
  }

  await logMemoryLineage(ctx, {
    workspaceId,
    actorName: agent.name,
    agentId,
    agentName: agent.name,
    action: "memory_saved",
    summary: `Saved note on ${agent.name}: ${text.slice(0, 120)}`,
    outcome: "allowed",
    resultNote: conflicts.length > 0 ? `Replaced ${conflicts.length} outdated note(s)` : undefined,
  });
  return "Saved to memory.";
}
