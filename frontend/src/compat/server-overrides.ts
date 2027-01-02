/* eslint-disable @typescript-eslint/no-explicit-any */
// Replaces the ported mappings that dropped what the user typed. Runs before them, so the ported files stay as they came.
import { ConvexError } from "./convex-values.ts";
import { asArray, extractId, NotAvailableError, toDoc, UNHANDLED } from "./rpc-helpers.ts";
import { FUNNEL_ASSET_TOOL_META } from "../convex-shared/lib/campaign_funnel.ts";
import { dispatchServerMutation, dispatchServerQuery } from "./server-actions.ts";
import { currentWorkspace, linkableAssets } from "./server-views.ts";
import { fastapiFetch, getApiBase, getToken, isLocalToken } from "./store.ts";

type Args = Record<string, any>;
type Handler = (args: Args, ws: string) => Promise<any>;

const id = (value: unknown) => encodeURIComponent(String(value));
const send = (method: string, path: string, body?: unknown) =>
  fastapiFetch<any>(path, { method, ...(body === undefined ? {} : { body }) });
const post = (path: string, body: unknown = {}) => send("POST", path, body);
const snake = (key: string) => key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

/** Wraps HTTP errors as `ConvexError` so `getErrorMessage` shows the server's reason. */
async function serverSend(method: string, path: string, body: unknown = {}): Promise<any> {
  try {
    return await send(method, path, body);
  } catch (err) {
    if (err instanceof Error && typeof (err as { status?: unknown }).status === "number" && err.message) {
      throw new ConvexError({ message: err.message });
    }
    throw err;
  }
}
const wizardPost = (path: string, body: unknown = {}) => serverSend("POST", path, body);

const stringifyCut = (value: unknown, max: number): string | null => {
  if (value === undefined || value === null || value === "") return null;
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.slice(0, max) || null;
};

function cleanInspectionPageContext(value: unknown): string | undefined {
  if (typeof value !== "string" || !value) return undefined;
  let text = value;
  try {
    const parsed = JSON.parse(value);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const rest = { ...(parsed as Record<string, unknown>) };
      delete rest.screenshotDataUrl;
      text = JSON.stringify(rest);
    }
  } catch {
    // Not JSON; keep raw text and cut below.
  }
  return text.slice(0, 6000) || undefined;
}

function fields(args: Args, skip: string[], convert: (key: string) => string, missing: null | undefined): Args {
  const out: Args = {};
  for (const [key, value] of Object.entries(args)) {
    if (key === "workspaceId" || skip.includes(key)) continue;
    if (value !== undefined) out[convert(key)] = value;
    else if (missing === null) out[convert(key)] = null;
  }
  return out;
}

/** What the user changed. A missing value is left as it was. */
const changed = (args: Args, ...skip: string[]) => fields(args, skip, snake, undefined);
/** A whole form being saved. A field the user emptied is sent as null, which the server clears. */
const full = (args: Args, ...skip: string[]) => fields(args, skip, snake, null);

const save = async (rowId: unknown, updatePath: string, createPath: string, args: Args, ...skip: string[]) =>
  extractId(
    rowId
      ? await send("PATCH", `${updatePath}/${id(rowId)}`, full(args, ...skip))
      : await post(createPath, changed(args, ...skip)),
  );

/** "Unassigned" reaches us either as a flag or as an explicit undefined. */
function withAssignee(args: Args, ...skip: string[]): Args {
  const body = changed(args, "assignedTo", "clearAssignedTo", ...skip);
  if (args.clearAssignedTo) body.assigned_to = null;
  else if ("assignedTo" in args) body.assigned_to = args.assignedTo ?? null;
  return body;
}

async function rowOf(path: string, rowId: unknown): Promise<Args> {
  const row = asArray(await fastapiFetch(path)).find((item: any) => item.id === rowId);
  if (!row) throw new Error("Data tidak ditemukan. Muat ulang halaman, lalu coba lagi.");
  return row;
}

async function uploadUrl(target: string): Promise<string> {
  if (!target) throw new Error("Buka workspace dulu sebelum mengunggah berkas.");
  const { ticket } = await post(`/workspaces/${id(target)}/files/ticket`);
  return `${getApiBase()}/api/v1/files/upload/${id(ticket)}`;
}

const upload: Handler = (_args, ws) => uploadUrl(ws);

function selectedModel(explicit: unknown): string | null {
  return String(explicit || globalThis.window?.localStorage?.getItem("fk_selected_ai_model") || "").trim() || null;
}

const funnelCard = (a: Args, body: Args) =>
  send("PATCH", `/campaigns/${id(a.campaignId ?? a.roomId)}/funnel-card`, body).then(toDoc);

const STARTER_PRESETS = [
  { name: "Konfirmasi jadwal", body: "Apakah jadwalnya sudah sesuai?", buttons: ["Sudah sesuai", "Ubah jadwal"] },
  { name: "Pilih kebutuhan", body: "Kakak ingin dibantu soal apa?", buttons: ["Info produk", "Status pesanan", "Bicara dengan tim"] },
].map((preset) => ({ ...preset, buttons: preset.buttons.map((title, i) => ({ id: `btn_${i + 1}`, title })) }));

const COPY_PATHS: Record<string, string> = { social_post: "/social/posts", landing_page: "/landing-pages" };

async function linkAsset(a: Args, ws: string): Promise<Args> {
  const asset = (await linkableAssets(ws, a.assetKind)).find((item) => item.id === a.assetId);
  if (!asset) throw new Error("Aset tidak ditemukan. Muat ulang halaman, lalu coba lagi.");
  let linked = asset;
  if (a.mode === "copy_draft") {
    if (!COPY_PATHS[a.assetKind]) throw new Error("Jenis aset ini belum bisa disalin. Pilih pakai bersama.");
    const copy = toDoc(await post(`${COPY_PATHS[a.assetKind]}/${id(asset.id)}/duplicate`));
    linked = { id: copy._id, title: copy.title ?? asset.title, slug: copy.slug, isLive: false };
  }
  await funnelCard(a, {
    card_id: a.cardId, linked_asset_id: linked.id, linked_asset_title: linked.title, linked_asset_slug: linked.slug,
    linked_asset_mode: a.mode === "copy_draft" ? "campaign_owned" : "live_shared", status: linked.isLive ? "live" : "draft",
  });
  return { linkedAssetId: linked.id, linkedAssetTitle: linked.title };
}

const saveMasterBrief = async (a: Args, brief: Args) =>
  toDoc(await send("PATCH", `/campaigns/${id(a.campaignId ?? a.roomId)}`, { master_brief: brief, goal: brief.goal, offer_summary: brief.offer }));

/** Marks every filled card of a stage, then the stage itself. */
async function setFoundationLive(a: Args, ws: string): Promise<boolean> {
  const cards = asArray(await fastapiFetch(`/workspaces/${id(ws)}/foundations`))
    .filter((card: any) => card.stage_id === a.stageId && card.content?.trim());
  if (a.live && cards.length > 0) await post(`/workspaces/${id(ws)}/foundations/${id(a.stageId)}/sync-playbook`);
  if (!a.live)
    for (const card of cards)
      await send("PUT", `/workspaces/${id(ws)}/foundations`, { card_key: card.card_key, stage_id: a.stageId, status: "draft" });
  await send("PUT", `/workspaces/${id(ws)}/checklist`, { item_id: a.stageId, status: a.live ? "done" : "in_progress" });
  return true;
}

async function startReportScan(a: Args, ws: string): Promise<Args> {
  for (const doc of a.uploadedDocs ?? [])
    await post(`/workspaces/${id(ws)}/strategy-references`, { kind: "file", title: doc.title, content: doc.text });
  return toDoc(await send("PUT", `/workspaces/${id(ws)}/strategy-report`, {
    source_website_url: a.websiteUrl, source_social_handle: a.socialHandle, quick_answers: a.quickAnswers, status: "ready",
  }));
}

async function saveLandingPage(a: Args, ws: string): Promise<string> {
  const pageId = a.pageId ?? a.id;
  const saved = await save(pageId, "/landing-pages", `/workspaces/${id(ws)}/landing-pages`, a, "pageId", "id", "status", "publish");
  if (a.status === "published" || a.publish) await post(`/landing-pages/${id(saved)}/publish`);
  else if (pageId && a.status === "draft") await post(`/landing-pages/${id(saved)}/unpublish`);
  return saved;
}

async function saveDocTemplate(a: Args, ws: string): Promise<string> {
  const body = changed(a, "templateId");
  return extractId(
    a.templateId
      ? await send("PUT", `/doc-templates/${id(a.templateId)}`, body)
      : await post(`/workspaces/${id(ws)}/doc-templates`, body),
  );
}

const decide = async (a: Args, body: Args) => {
  await post(`/approvals/${id(a.approvalId ?? a.queueItemId ?? a.itemId)}/decide`, body);
  return true;
};

async function saveIdentity(a: Args, ws: string): Promise<boolean> {
  const kit = changed(
    a, "businessName", "industry", "customerType", "defaultCurrency", "businessEmail", "businessWhatsapp",
    "clearLightLogo", "clearDarkLogo", "syncBrandKit",
  );
  if (a.businessName !== undefined) kit.company_name = a.businessName;
  if (a.businessEmail !== undefined) kit.email = a.businessEmail;
  if (a.businessWhatsapp !== undefined) kit.phone = a.businessWhatsapp;
  if (a.clearLightLogo) Object.assign(kit, { logo_light_storage_id: null, logo_light_url: null });
  if (a.clearDarkLogo) Object.assign(kit, { logo_dark_storage_id: null, logo_dark_url: null });
  await send("PATCH", `/workspaces/${id(ws)}`, {
    name: a.businessName, industry: a.industry, customer_type: a.customerType,
  });
  await send("PATCH", `/workspaces/${id(ws)}/brand-kit`, kit);
  if (a.businessWhatsapp !== undefined)
    await send("PATCH", `/workspaces/${id(ws)}/settings`, { business_whatsapp: a.businessWhatsapp });
  if (a.defaultCurrency) await send("PATCH", `/workspaces/${id(ws)}/crm/settings`, { default_currency: a.defaultCurrency });
  return true;
}

/** Ensures the workspace marketing room exists; safe to call repeatedly. */
const ensureMarketingRoom = (ws: string) =>
  post(`/workspaces/${id(ws)}/rooms/ensure-app`, { areaKey: "marketing", name: "Marketing" });

const EMPTY_BROWSER_SNAPSHOT = { url: "", title: "", text: "", interactiveElements: [] };

const clampRound = (value: unknown, min: number, max: number): number | undefined =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.round(value)))
    : undefined;

const browserNavBody = (a: Args): Args => ({
  url: a.url,
  ...(a.itemId !== undefined ? { item_id: a.itemId } : {}),
});

const browserActBody = (a: Args): Args => {
  const body: Args = { action: a.action };
  const x = clampRound(a.x, 0, 1280);
  const y = clampRound(a.y, 0, 4000);
  const deltaY = clampRound(a.deltaY, -4000, 4000);
  if (a.itemId !== undefined) body.item_id = a.itemId;
  if (x !== undefined) body.x = x;
  if (y !== undefined) body.y = y;
  if (a.text !== undefined) body.text = a.text;
  if (a.submit !== undefined) body.submit = a.submit;
  if (deltaY !== undefined) body.delta_y = deltaY;
  return body;
};

const base64ByteLength = (b64: string): number => {
  const clean = b64.replace(/\s+/g, "");
  const padding = clean.endsWith("==") ? 2 : clean.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((clean.length * 3) / 4) - padding);
};

/** Catatan terakhir tiap browser. Dikirim balik supaya sesinya bisa dilanjutkan di container lain. */
const browserResume = new Map<string, string>();

const toBrowserSnapshot = (res: any) => ({
  ok: true,
  url: res.url,
  title: res.title,
  text: res.text,
  interactiveElements: [],
  screenshotDataUrl: res.screenshot_data_url,
  viewport: res.viewport,
});

async function browserCall(path: string, body: Args, toResult: (res: any) => Args, empty: Args = {}): Promise<Args> {
  try {
    return toResult(await post(path, body));
  } catch (err) {
    if (err instanceof Error && typeof (err as { status?: unknown }).status === "number") {
      return { ok: false, ...empty, error: err.message };
    }
    throw err;
  }
}

function browserView(owner: string, kind: "navigate" | "act", a: Args, body: Args): Promise<Args> {
  const key = `${owner}#${a.itemId ?? ""}`;
  const resume = browserResume.get(key);
  return browserCall(
    `${owner}/browser/${kind}`,
    resume ? { ...body, resume } : body,
    (res) => {
      if (res.resume) browserResume.set(key, res.resume);
      return toBrowserSnapshot(res);
    },
    EMPTY_BROWSER_SNAPSHOT,
  );
}

/** "Ask GIA" on the marketing screens opens one chat per topic in the marketing room. */
async function marketingChat(ws: string, area: string, title: string): Promise<Args> {
  const room = await ensureMarketingRoom(ws);
  const thread = await post(`/rooms/${id(room.id)}/threads/ensure-area`, { areaKey: area.slice(0, 64), title: title.slice(0, 120) });
  return { roomId: room.id, threadId: extractId(thread), canvasItemId: null };
}

const unavailable: Handler = async () => {
  throw new NotAvailableError();
};

export const OVERRIDES: Record<string, Handler> = {
  // Files
  "chatbots:generateChatbotAvatarUploadUrl": upload,
  "knowledge:generateUploadUrl": upload,
  "meeting:generateUploadUrl": upload,
  "project_board:generateUploadUrl": upload,
  "social:generateSocialMediaUploadUrl": upload,
  "landing_pages:generateLandingUploadUrl": upload,
  "workspaces:generateLogoUploadUrl": upload,
  "crm_intake:generateRotatorAvatarUploadUrl": upload,
  "support_feedback:generateScreenshotUploadUrl": upload,
  "rooms:generateChatAssetUploadUrl": upload,
  "crm_media:generateMediaUploadUrl": async (_a, ws) => ({ uploadUrl: await uploadUrl(ws) }),
  "project_board:resolveStorageUrl": async (a) => `${getApiBase()}/api/v1/files/${id(a.storageId)}`,

  // Social posts, landing pages
  "social:upsertSocialPost": (a, ws) =>
    save(a.postId ?? a.id, "/social/posts", `/workspaces/${id(ws)}/social/posts`, a, "postId", "id"),
  "social:updatePostSchedule": async (a) => toDoc(await send("PATCH", `/social/posts/${id(a.postId)}`, changed(a, "postId"))),
  "social:savePostResults": async (a) => toDoc(await send("PATCH", `/social/posts/${id(a.postId)}`, changed(a, "postId"))),
  "social:retryFailedPost": async (a) => {
    await post(`/social/posts/${id(a.postId)}/reopen`);
    if (a.scheduledAt) await send("PATCH", `/social/posts/${id(a.postId)}`, { scheduled_at: a.scheduledAt });
    return true;
  },
  "social:savePostingPlan": async (a, ws) => toDoc(await send("PUT", `/workspaces/${id(ws)}/social/plan`, changed(a))),
  "social:saveCustomTemplate": async (a, ws) => extractId(await post(`/workspaces/${id(ws)}/social/custom-templates`, changed(a))),
  "social:saveStyleReference": async (a, ws) => extractId(await post(`/workspaces/${id(ws)}/social/style-references`, changed(a))),
  "social:draftPostWithAi": (a, ws) => post(`/workspaces/${id(ws)}/social/ai/draft`, changed(a)),
  "landing_pages:upsertLandingPage": saveLandingPage,
  "landing_pages:unpublishLandingPage": async (a) => {
    await post(`/landing-pages/${id(a.pageId)}/unpublish`);
    return true;
  },

  // Documents
  "documents:saveBrandVoice": async (a, ws) => toDoc(await send("PATCH", `/workspaces/${id(ws)}/brand-kit`, changed(a))),
  "documents:upsertDocTemplate": saveDocTemplate,
  "documents:saveDocTemplateDesign": saveDocTemplate,
  "documents:publishDocTemplateDesign": async (a, ws) => {
    await saveDocTemplate(a, ws);
    await post(`/doc-templates/${id(a.templateId)}/publish`);
    return true;
  },
  "documents:createBusinessDocument": async (a, ws) => {
    const made = extractId(await post(`/workspaces/${id(ws)}/documents`, changed(a, "stageForApproval")));
    if (a.stageForApproval) await post(`/documents/${id(made)}/submit-approval`);
    return made;
  },
  "documents:approveAndSendQueueItem": (a) =>
    decide(a, { decision: "approve", message: a.editedMessage, items: a.editedItems, discount: a.editedDiscount }),
  "documents:rejectQueueItem": (a) => decide(a, { decision: "reject", rejection_reason: a.reason ?? a.rejectionReason }),

  // Campaigns, strategy, briefs
  "campaign_funnels:attachAssetToSlot": (a) =>
    funnelCard(a, {
      card_id: a.slotId, linked_asset_id: a.assetId, linked_asset_title: a.assetTitle, linked_asset_slug: a.assetSlug,
      status: a.isLive ? "live" : "draft",
    }),
  "campaign_funnels:unlinkAssetFromCard": (a) => funnelCard(a, { card_id: a.cardId, unlink_asset: true }),
  "campaign_funnels:linkExistingAsset": linkAsset,
  "campaign_funnels:addFunnelCard": async (a) => {
    const meta = FUNNEL_ASSET_TOOL_META[a.assetKind as keyof typeof FUNNEL_ASSET_TOOL_META];
    return toDoc(await post(`/campaigns/${id(a.roomId)}/funnel-cards`, {
      ...changed(a, "roomId"), code: meta?.code ?? "", tool_label: meta?.toolLabel ?? "",
    }));
  },
  "campaign_funnels:removeFunnelCard": (a) => send("DELETE", `/campaigns/${id(a.roomId)}/funnel-cards/${id(a.cardId)}`),
  "campaign_funnels:updateMasterBrief": ({ workspaceId: _ws, roomId, campaignId, ...brief }) =>
    saveMasterBrief({ roomId, campaignId }, brief),
  "campaign_funnels:markFunnelBriefSent": (a) =>
    a.target === "card"
      ? funnelCard(a, { card_id: a.cardId, status: "brief_sent", owner: a.owner })
      : saveMasterBrief(a, { briefStatus: "sent", briefSentAt: new Date().toISOString(), owner: a.owner }),
  "campaign_funnels:updateFunnelCard": (a) => funnelCard(a, changed(a, "roomId", "campaignId")),
  "marketing:saveDeliverableContent": async (a) =>
    toDoc(await post(`/campaigns/${id(a.campaignId ?? a.roomId)}/deliverables`, {
      id: a.deliverableId, content: a.content, title: a.title,
    })),
  "growth_checklist:updateItem": async (a, ws) => toDoc(await send("PUT", `/workspaces/${id(ws)}/checklist`, changed(a))),
  "foundations:saveFoundationCard": async (a, ws) =>
    toDoc(await send("PUT", `/workspaces/${id(ws)}/foundations`, { card_key: a.cardKey, content: a.content })),
  "foundations:setFoundationLive": setFoundationLive,
  "foundations:setFoundationCardSynced": async (a, ws) =>
    toDoc(await send("PUT", `/workspaces/${id(ws)}/foundations`, { card_key: a.cardKey, status: a.synced ? "synced" : "draft" })),
  "strategy_report:startReportScan": startReportScan,
  "strategy_sessions:launchFromTemplate": async (a, ws) => extractId(await post(`/workspaces/${id(ws)}/strategy-sessions`, changed(a))),
  "strategy_sessions:updateSessionMetadata": async (a) =>
    toDoc(await send("PATCH", `/strategy-sessions/${id(a.sessionId)}`, changed(a, "sessionId"))),
  "strategy_sessions:saveSessionCard": async (a) =>
    toDoc(await send("PATCH", `/strategy-sessions/${id(a.sessionId)}`, { card: { card_id: a.cardId, content: a.content } })),
  "strategy_sessions:setSessionSynced": async (a) =>
    toDoc(await send("PATCH", `/strategy-sessions/${id(a.sessionId)}`, { status: a.synced ? "synced" : "draft" })),
  "strategy_sessions:updateSessionSchedule": async (a) =>
    toDoc(await send("PATCH", `/strategy-sessions/${id(a.sessionId)}`, { schedule: a.schedule })),
  "strategy_sessions:saveSessionAsTemplate": async (a, ws) => {
    const from = await rowOf(`/workspaces/${id(ws)}/strategy-sessions`, a.sessionId);
    return extractId(await post(`/workspaces/${id(ws)}/strategy-templates`, {
      title: a.title ?? from.title, summary: from.summary ?? "", cycle_stage: from.cycle_stage, scope: from.scope,
      schedule: a.schedule ?? from.schedule ?? "manual", groups: from.groups,
    }));
  },
  "strategy_references:addFileReference": async (a, ws) =>
    extractId(await post(`/workspaces/${id(ws)}/strategy-references`, { kind: "file", ...changed(a) })),
  "marketing_briefs:launchFromTemplate": async (a, ws) => {
    const from = a.templateSlug
      ? asArray(await fastapiFetch(`/workspaces/${id(ws)}/brief-templates`)).find((t: any) => t.slug === a.templateSlug)
      : undefined;
    return extractId(await post(`/workspaces/${id(ws)}/briefs`, {
      ...changed(a), title: a.title ?? from?.title ?? "Brief baru", brief_type: a.briefType ?? from?.brief_type ?? "custom",
    }));
  },
  "marketing_briefs:updateBriefMetadata": async (a) => toDoc(await send("PATCH", `/briefs/${id(a.briefId)}`, changed(a, "briefId"))),
  "marketing_briefs:saveBriefCard": async (a) =>
    toDoc(await send("PATCH", `/briefs/${id(a.briefId)}`, { card: { card_id: a.cardId, content: a.content } })),
  "marketing_briefs:saveBriefAsTemplate": async (a, ws) => {
    const from = await rowOf(`/workspaces/${id(ws)}/briefs`, a.briefId);
    return extractId(await post(`/workspaces/${id(ws)}/brief-templates`, {
      title: a.title ?? from.title, summary: a.summary ?? from.summary ?? "", brief_type: from.brief_type, groups: from.groups,
    }));
  },

  // CRM
  "crm:createContact": async (a, ws) => extractId(await post(`/workspaces/${id(ws)}/crm/contacts`, changed(a))),
  "crm:updateContact": async (a) => toDoc(await send("PATCH", `/crm/contacts/${id(a.contactId)}`, withAssignee(a, "contactId"))),
  "crm_companies:updateCompany": async (a) =>
    toDoc(await send("PATCH", `/crm/companies/${id(a.companyId)}`, withAssignee(a, "companyId"))),
  "crm_tickets:createTicket": async (a, ws) => extractId(await post(`/workspaces/${id(ws)}/crm/tickets`, changed(a))),
  "crm_tickets:updateTicket": async (a) =>
    toDoc(await send("PATCH", `/crm/tickets/${id(a.ticketId)}`, withAssignee(a, "ticketId"))),
  "crm:startContactConversation": async (a, ws) =>
    extractId(await post(`/workspaces/${id(ws)}/crm/conversations`, {
      contact_id: a.contactId, external_jid: a.externalJid ?? a.phone ?? `${a.contactId}@s.whatsapp.net`, mode: "manual",
    })),
  "crm:sendHumanReply": async (a) =>
    toDoc(await post(`/crm/conversations/${id(a.conversationId)}/messages`, {
      direction: "outbound_human", ...changed(a, "conversationId"),
    })),
  "crm:resolveStageSuggestion": async (a) => {
    const no = ["dismiss", "dismissed", "reject", "rejected"].includes(a.decision ?? a.action);
    await post(`/crm/stage-suggestions/${id(a.suggestionId)}/resolve`, { action: no ? "dismiss" : "approve" });
    return true;
  },
  "crm:updateSettings": async (a, ws) => toDoc(await send("PATCH", `/workspaces/${id(ws)}/crm/settings`, changed(a))),
  "crm:setWhatsappReceivingEnabled": async (a, ws) =>
    toDoc(await send("PATCH", `/workspaces/${id(ws)}/crm/settings`, { whatsapp_receiving_enabled: Boolean(a.enabled) })),
  "crm_intake:upsertRotatorLink": (a, ws) =>
    save(a.rotatorId, "/crm/rotators", `/workspaces/${id(ws)}/crm/rotators`, a, "rotatorId"),
  "crm_intake:upsertLeadForm": (a, ws) => save(a.formId, "/crm/forms", `/workspaces/${id(ws)}/crm/forms`, a, "formId"),
  "crm_bookings:saveBookingPage": (a, ws) =>
    save(a.pageId, "/crm/booking-pages", `/workspaces/${id(ws)}/crm/booking-pages`, a, "pageId"),
  "crm_bookings:saveCalendarSlot": async (a, ws) => {
    const body = changed(a, "slotId");
    return extractId(
      a.slotId
        ? await send("PUT", `/crm/calendar-slots/${id(a.slotId)}`, body)
        : await post(`/workspaces/${id(ws)}/crm/calendar-slots`, body),
    );
  },
  "crm_bookings:createManualBooking": async ({ createCrmContact, ...a }, ws) =>
    extractId(await post(`/workspaces/${id(ws)}/crm/bookings`, { ...changed(a), create_contact: Boolean(createCrmContact) })),
  "crm_bookings:createPublicBooking": async (a) => toDoc(await post(`/public/booking/${id(a.slug)}/book`, changed(a, "slug"))),
  "chatbots:upsertChatbot": (a, ws) =>
    save(a.chatbotId, "/crm/chatbots", `/workspaces/${id(ws)}/crm/chatbots`, a, "chatbotId"),
  "chatbots:sendPublicChatbotMessage": async (a) => toDoc(await post(`/public/chatbot/${id(a.slug)}/message`, changed(a, "slug"))),
  "chatbots:capturePublicChatbotLead": async (a) => toDoc(await post(`/public/chatbot/${id(a.slug)}/lead`, changed(a, "slug"))),

  // Knowledge
  "knowledge:addDoc": async ({ body, ...a }, ws) =>
    extractId(await post(`/workspaces/${id(ws)}/knowledge/docs`, {
      visibility: "internal", access_scope: "org", ...changed(a), content: a.content ?? body ?? "",
    })),
  "agent_files:addAgentDoc": async ({ agentId, body, ...a }, ws) =>
    extractId(await post(`/workspaces/${id(ws)}/agents/${id(agentId)}/docs`, {
      visibility: "internal", access_scope: "org", ...changed(a), content: a.content ?? body ?? "",
    })),
  "sops:create": async (a, ws) => extractId(await post(`/workspaces/${id(ws)}/sops`, changed(a))),
  "sops:update": async (a, ws) => {
    const visibility = a.visibility ?? (await rowOf(`/workspaces/${id(ws)}/sops`, a.id)).visibility;
    return toDoc(await send("PATCH", `/sops/${id(a.id)}`, { ...changed(a, "id"), visibility }));
  },
  "knowledge:setDocAccessScope": async (a) => {
    await send("PATCH", `/knowledge/docs/${id(a.docId)}/scope`, changed(a, "docId"));
    return true;
  },
  "knowledge:addCompanyMemory": async ({ replacesId, ...a }, ws) =>
    extractId(await post(`/workspaces/${id(ws)}/memories/company`, {
      access_scope: "org", ...changed(a), ...(replacesId ? { replaces: replacesId } : {}),
    })),
  "knowledge:recheckCompanyMemory": async (a) =>
    toDoc(await post(`/memories/company/${id(a.memoryId)}/recheck`, { extend_days: a.extendDays })),
  "knowledge:updateCompanyMemoryScope": async (a) =>
    toDoc(await send("PATCH", `/memories/company/${id(a.memoryId)}/scope`, changed(a, "memoryId"))),

  // Rooms and agents
  "rooms:ensureAppRoom": async (a, ws) =>
    extractId(await post(`/workspaces/${id(ws)}/rooms/ensure-app`, { areaKey: a.appSlug ?? a.areaKey ?? "office", name: a.name })),
  "rooms:create": async (a, ws) => extractId(await post(`/workspaces/${id(ws)}/rooms`, { ...a, workspaceId: undefined })),
  "rooms:update": async ({ roomId, ...a }) => {
    await send("PATCH", `/rooms/${id(roomId)}`, a);
    return true;
  },
  "rooms:clearMessages": async (a) => {
    const query = a.threadId ? `?thread_id=${id(a.threadId)}` : a.mainOnly ? "?main_only=true" : "";
    await send("DELETE", `/rooms/${id(a.roomId)}/messages${query}`);
    return true;
  },
  "rooms:resetMeetingRoom": (a) => post(`/rooms/${id(a.roomId)}/reset`, { title: a.nextTitle }),
  "projects:ensureMajorAreaThread": async (a) =>
    extractId(await post(`/rooms/${id(a.roomId)}/threads/ensure-area`, {
      areaKey: a.areaKey ?? "general", title: a.title ?? a.defaultTitle ?? "Obrolan",
    })),
  "rooms:send": async (a) => {
    const content = String(a.content ?? "").trim();
    if (!content) return null;
    await post(`/rooms/${id(a.roomId)}/messages`, {
      content,
      threadId: a.threadId ?? null,
      agentId: a.agentId ?? null,
      model: selectedModel(a.model),
      pageContext: stringifyCut(a.pageContext, 6000),
      uiSnapshot: stringifyCut(a.uiSnapshot, 30000),
      canAct: Boolean(a.canAct),
      ...(a.presetPrompt ? { presetPrompt: true } : {}),
      screenId: stringifyCut(a.screenId, 80),
      chainId: stringifyCut(a.chainId, 80),
      attachmentName: a.attachedAssetName ?? (a.imageDataUrl ? "gambar layar" : null),
    });
    return null;
  },
  "rooms:resolveUiActionPlan": (a) => {
    const body: Args = { planId: a.planId, status: a.status };
    if (a.completedSteps !== undefined) body.completedSteps = a.completedSteps;
    if (a.error !== undefined) body.error = a.error;
    return serverSend("PATCH", `/room-messages/${id(a.messageId)}/ui-plan`, body);
  },
  "rooms:submitUiInspectionResult": (a) => {
    const body: Args = { planId: a.planId };
    const uiSnapshot = stringifyCut(a.uiSnapshot, 30000);
    if (uiSnapshot !== null) body.uiSnapshot = uiSnapshot;
    const pageContext = cleanInspectionPageContext(a.pageContext);
    if (pageContext !== undefined) body.pageContext = pageContext;
    if (a.error !== undefined) body.error = a.error;
    return serverSend("POST", `/room-messages/${id(a.messageId)}/ui-plan/inspection`, body);
  },
  "test_chat:send": async (a) => {
    const res = await post(`/agents/${id(a.agentId)}/test-chat`, {
      content: String(a.content ?? "").trim(), sessionId: a.sessionId ?? null, model: selectedModel(a.model),
      instructions: a.draft?.instructions,
    });
    return res?.sessionId ?? null;
  },
  "channels:createWorkspaceWhatsAppChannel": async ({ defaultAgentId, ...a }, ws) =>
    extractId(await post(`/workspaces/${id(ws)}/channels`, { ...a, workspaceId: undefined, assignedAgentId: defaultAgentId })),
  "agent_wizard:startGuidedCreation": async (a, ws) => {
    const res = await wizardPost(`/workspaces/${id(ws)}/agent-wizard/start`, changed({ initialPrompt: a.initialPrompt || undefined }));
    return { threadId: res.thread_id, wizardId: res.wizard_id };
  },
  "agent_wizard:stepGuidedCreation": async (a, ws) =>
    (await wizardPost(`/workspaces/${id(ws)}/agent-wizard/${id(a.wizardId)}/step`, changed(a, "threadId", "wizardId"))).card,
  "agent_wizard:completeGuidedCreation": async (a, ws) => {
    const res = await wizardPost(`/workspaces/${id(ws)}/agent-wizard/${id(a.wizardId)}/complete`, changed(a, "threadId", "wizardId"));
    return { route: `/agents/${res.agent_id}`, agentName: res.agent_name };
  },

  // Workspace
  "workspaces:create": async ({ websiteUrl, ...a }) => {
    const made = extractId(await post("/workspaces", changed(a)));
    if (websiteUrl) await send("PATCH", `/workspaces/${id(made)}/brand-kit`, { website: websiteUrl });
    return made;
  },
  "workspaces:updateBusinessIdentity": saveIdentity,
  "workspaces:updateProfile": async (a, ws) => toDoc(await send("PATCH", `/workspaces/${id(ws)}`, changed(a))),
  "workspaces:setModuleEnabled": async (a, ws) => {
    await send("PUT", `/workspaces/${id(ws)}/modules`, { enabled_modules: a.enabledModules ?? { [a.moduleKey]: Boolean(a.enabled) } });
    return true;
  },
  "workspaces:applyModulePreset": async (a, ws) => {
    await post(`/workspaces/${id(ws)}/modules/preset`, { preset_key: a.preset ?? a.presetKey });
    return true;
  },

  // Rules and SOPs: the screens send "id", the ported mapping waits for "ruleId" and "sopId"
  "rules:update": async (a) => toDoc(await send("PATCH", `/rules/${id(a.id)}`, changed(a, "id"))),
  "rules:setEnabled": (a) => send("PATCH", `/rules/${id(a.id)}/enabled`, { enabled: a.enabled }),
  "rules:remove": (a) => send("DELETE", `/rules/${id(a.id)}`),
  "sops:remove": (a) => send("DELETE", `/sops/${id(a.id)}`),
  "sops:setVisibility": (a) => send("PATCH", `/sops/${id(a.id)}/visibility`, { visibility: a.visibility }),

  // AI drafts. Nothing here is approved or sent.
  "sops_ai:generate": async (a, ws) => (await post(`/workspaces/${id(ws)}/assist/sop`, changed(a))).body,
  "generate:starterPrompts": async (a) => (await post(`/agents/${id(a.agentId)}/assist/starter-prompts`)).prompts,
  "marketing_briefs:generateBriefSummary": (a) => post(`/briefs/${id(a.briefId)}/assist/summary`),
  "strategy_session_export:generateExecutiveSummary": (a) => post(`/strategy-sessions/${id(a.sessionId)}/assist/summary`),
  "crm_ai:scanStageSuggestions": (_a, ws) => post(`/workspaces/${id(ws)}/crm/stage-suggestions/scan`),
  "librarian:captureMeetingDecisions": async (a) => ({
    memoriesAdded: (await post(`/rooms/${id(a.roomId)}/assist/decisions`)).memories_added,
  }),

  // Web pages
  "projects:searchWeb": (a) => post(`/rooms/${id(a.roomId)}/web/search`, { query: a.query }),
  "projects:readWeb": (a) => post(`/rooms/${id(a.roomId)}/web/read`, { url: a.url }),
  "projects:importWebsiteToKnowledgeBase": async (a) => {
    const page = await post(`/rooms/${id(a.roomId)}/web/read`, { url: a.url });
    if (!page.ok) return { ok: false, error: page.error };
    const title = (a.title || page.title || new URL(page.url).hostname).slice(0, 120);
    await dispatchServerMutation("projects:addDoc", {
      roomId: a.roomId, title, body: page.text, sourceUrl: page.url, itemKind: "web_snapshot",
    });
    return { ok: true, title };
  },
  "browser_actions:navigateWorkspace": (a, ws) =>
    browserView(`/workspaces/${id(ws)}`, "navigate", a, browserNavBody(a)),
  "browser_actions:actWorkspace": (a, ws) =>
    browserView(`/workspaces/${id(ws)}`, "act", a, browserActBody(a)),
  "browser_actions:navigate": (a) =>
    browserView(`/rooms/${id(a.roomId)}`, "navigate", a, browserNavBody(a)),
  "browser_actions:act": (a) =>
    browserView(`/rooms/${id(a.roomId)}`, "act", a, browserActBody(a)),
  "browser_actions:exportVisualDocumentPdf": (a, ws) =>
    browserCall(`/workspaces/${id(ws)}/browser/pdf`, { html: a.fullHtml }, (res) => ({
      ok: true,
      pdfBase64: res.pdf_base64,
      byteLength: base64ByteLength(String(res.pdf_base64 ?? "")),
    })),

  // What an agent may read, and notes that go to the whole company
  "agents:updateVaultAssignments": async (a) => send("PUT", `/agents/${id(a.agentId)}/vault`, changed(a, "agentId")),
  "agent_files:setAgentDocVisibility": (a) => send("PATCH", `/agents/docs/${id(a.docId)}`, { visibility: a.visibility }),
  "agent_files:removeAgentDoc": (a) => send("DELETE", `/agents/docs/${id(a.docId)}`),
  "knowledge:reviewAgentMemory": (a) => post(`/memories/agent/${id(a.memoryId)}/review`, { decision: a.decision }),
  "room_brain:promoteMemoryToCompany": async (a) => {
    const note = await send("GET", `/records/${id(a.memoryId)}`);
    const path = `/workspaces/${id(note.workspace_id)}/memories/company`;
    const known = asArray(await send("GET", path), "items")
      .some((item: any) => item.effective_status === "active" && item.text.trim() === note.text.trim());
    if (!known) await post(path, { text: note.text, kind: note.kind });
    return { alreadyExists: known };
  },
  "room_brain:appendBlockToKnowledge": async (a) => {
    const brain = await dispatchServerQuery("room_brain:getRoomBrain", { roomId: a.roomId });
    const source = a.presenterName ? `\n\n_Dari ${a.presenterName}_` : "";
    const image = a.imageUrl ? `\n\n![${a.title}](${a.imageUrl})` : "";
    await dispatchServerMutation("room_brain:updateRoomKnowledge", {
      roomId: a.roomId,
      roomKnowledgeMarkdown: `${brain.roomKnowledgeMarkdown}\n\n## ${a.title}\n\n${a.content ?? ""}${image}${source}`.trim(),
    });
    return { ok: true };
  },

  // Campaign plan and strategy
  "marketing:updateCampaignPlan": async (a) => {
    const path = `/campaigns/${id(a.roomId)}/deliverables`;
    if (a.removeDeliverableId) return toDoc(await send("DELETE", `${path}/${id(a.removeDeliverableId)}`));
    if (a.toggleDeliverableId) {
      return toDoc(await post(path, { id: a.toggleDeliverableId, status: a.toggleDone ? "done" : "pending" }));
    }
    return toDoc(await post(path, a.addDeliverable));
  },
  "marketing:ensureMarketingProjects": async (_a, ws) => toDoc(await ensureMarketingRoom(ws)),
  "foundations:ensureFoundationDoc": async () => ({ canvasItemId: undefined }),
  "foundations:focusFoundationInChat": (a, ws) =>
    marketingChat(ws, `foundation-${a.stageId ?? "home"}`, a.stageId ? `Fondasi: ${a.stageId}` : "Fondasi"),
  "strategy_report:focusStrategyRoomInChat": (_a, ws) => marketingChat(ws, "strategy", "Strategi"),
  "marketing:focusCampaignInChat": async (a, ws) => {
    if (!a.roomId) return marketingChat(ws, "campaigns", "Campaign");
    const campaign = await rowOf(`/workspaces/${id(ws)}/campaigns`, a.roomId);
    return marketingChat(ws, `campaign-${a.roomId}`, campaign.name);
  },
  "strategy_sessions:deleteTemplate": (a) => send("DELETE", `/strategy-templates/${id(a.templateId)}`),
  "strategy_sessions:launchCampaignFromSession": async (a, ws) => {
    const session = await rowOf(`/workspaces/${id(ws)}/strategy-sessions`, a.sessionId);
    const campaign = await post(`/workspaces/${id(ws)}/campaigns`, {
      name: session.title.slice(0, 80), ...(session.summary ? { goal: session.summary.slice(0, 400) } : {}),
    });
    return { roomId: campaign.id, name: campaign.name };
  },

  // Forms and bookings
  "crm_intake:upsertPublicFormSession": (a) =>
    post(`/public/forms/${id(a.slug)}/progress`, changed(a, "slug", "values")),
  "crm_intake:assignFormSession": (a) => send("PATCH", `/crm/form-sessions/${id(a.sessionId)}`, changed(a, "sessionId")),
  "crm_intake:deleteFormSession": (a) => send("DELETE", `/crm/form-sessions/${id(a.sessionId)}`),
  "crm_bookings:toggleBlockedDate": (a, ws) => post(`/workspaces/${id(ws)}/crm/blocked-dates/toggle`, { date: a.date }),
  "crm_bookings:getPublicAvailableSlots": async (a) => ({
    slots: (await send("GET", `/public/booking/${id(a.slug)}?date=${id(a.date)}`)).slots
      .filter((slot: any) => slot.available)
      .map((slot: any) => ({ ...toDoc(slot), time: slot.label.split(" ")[0], spotsLeft: slot.remaining_seats })),
  }),
  "crm_intake:submitPublicLeadForm": async ({ slug, values, consentAudit, ...a }) =>
    toDoc(await post(`/public/forms/${id(slug)}/submit`, {
      ...changed({ sessionToken: a.sessionToken, utmSource: a.utmSource, utmMedium: a.utmMedium, utmCampaign: a.utmCampaign }),
      values,
      // Only what the visitor ticked. No answer is not consent.
      service_accepted: consentAudit?.serviceAccepted === true,
      marketing_accepted: consentAudit?.marketingAccepted === true,
      cross_border_accepted: consentAudit?.crossBorderAccepted === true,
    })),
  "crm_intake:resolveRotatorClick": async (a) =>
    toDoc(await post(`/public/rotator/${id(a.slug)}/click`, changed({
      operatorId: a.operatorId, utmSource: a.utmSource, utmMedium: a.utmMedium, utmCampaign: a.utmCampaign,
    }))),
  "crm:seedStarterInteractivePresets": async (_a, ws) => {
    const saved = asArray(await dispatchServerQuery("crm:listInteractivePresets", { workspaceId: ws }));
    const missing = STARTER_PRESETS.filter((preset) => !saved.some((item: any) => item.name === preset.name));
    for (const preset of missing) {
      await dispatchServerMutation("crm:upsertInteractivePreset", { workspaceId: ws, kind: "buttons", ...preset });
    }
    return { seeded: missing.length };
  },

  // Support notes
  "support_feedback:archiveAndStartFresh": async (a) =>
    toDoc(await post("/support/feedback/archive", { title: a.title, content: a.currentContent })),
  "support_feedback:attachScreenshot": async (a) =>
    toDoc(await post("/support/feedback/attachments", { storage_id: a.storageId, name: a.name })),
  "support_feedback:removeAttachment": (a) => send("DELETE", `/support/feedback/attachments/${id(a.attachmentId)}`),
  "support_feedback:clearMyDocument": () => send("DELETE", "/support/feedback"),

  // Platform admin. Reaching into an owner's account has no server side yet, so it must not look finished.
  "saas/admin:extendBusinessRetention": (a) =>
    send("PATCH", `/saas/admin/businesses/${id(a.workspaceId)}`, {
      action: "extend_retention", dataRetainedUntil: a.dataRetainedUntil,
    }),
  "saas/admin:startSupportView": unavailable,
  "saas/admin_actions:setOwnerPassword": unavailable,
};

export async function dispatchOverride(rpcKey: string, args: Args): Promise<any> {
  const handler = Object.hasOwn(OVERRIDES, rpcKey) ? OVERRIDES[rpcKey] : undefined;
  if (!handler || isLocalToken(getToken())) return UNHANDLED;
  return (await handler(args, args.workspaceId || currentWorkspace())) ?? null;
}
