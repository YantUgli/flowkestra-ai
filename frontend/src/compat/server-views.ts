/* eslint-disable @typescript-eslint/no-explicit-any */
// Screen reads the original port answered with a fixed empty value. Runs before the ported queries.
import {
  CAMPAIGN_FUNNEL_BLUEPRINTS, computeFunnelDiagnosis, FUNNEL_ASSET_TOOL_META, getBlueprintLabel, hydrateCampaignFunnel,
} from "../convex-shared/lib/campaign_funnel.ts";
import { getFoundationCardsForStage, getFoundationCardStageIds, splitFoundationCardsForFocus } from "../convex-shared/lib/foundation_cards.ts";
import { CORE_FOUNDATION_STAGE_IDS, GROWTH_STAGE_MAP } from "../convex-shared/lib/growth_checklist.ts";
import { computeSessionProgress } from "../convex-shared/lib/strategy_sessions.ts";
import { asArray, safeGet, toDoc, UNHANDLED } from "./rpc-helpers.ts";
import { getApiBase, getToken, isLocalToken } from "./store.ts";

type Args = Record<string, any>;
type Row = Record<string, any>;
type Handler = (args: Args, ws: string) => Promise<any>;

const id = (value: unknown) => encodeURIComponent(String(value));
const at = (ws: string, path: string) => `/workspaces/${id(ws)}${path}`;
const rows = async (path: string, ...keys: string[]): Promise<Row[]> => asArray(await safeGet<any>(path, []), ...keys).map(toDoc);
const one = async (path: string): Promise<Row> => toDoc(await safeGet<any>(path, {})) ?? {};
const byId = (list: Row[], rowId: unknown) => list.find((row) => row._id === rowId) ?? null;

export const fileUrl = (storageId?: string | null) => (storageId ? `${getApiBase()}/api/v1/files/${id(storageId)}` : undefined);

const customerTypeOf = async (ws: string) => (await one(at(ws, ""))).customerType ?? "both";
const currencyOf = async (ws: string): Promise<string> => (await one(at(ws, "/crm/settings"))).defaultCurrency || "IDR";
const myRole = async (ws: string): Promise<Row> => {
  const raw = await safeGet<any>(at(ws, "/members"), {});
  const mine = asArray(raw, "members").find((member: Row) => member.user_id === raw.my_user_id);
  return { role: raw.my_role ?? "member", phoneNumber: mine?.phone_number ?? "", userId: raw.my_user_id };
};

// Foundations
type StageOverview = { status: "todo" | "draft" | "synced"; syncedCount: number; filledCount: number; totalVisible: number };

async function foundationOverview(ws: string) {
  const [cards, customerType] = await Promise.all([rows(at(ws, "/foundations")), customerTypeOf(ws)]);
  const saved = new Map(cards.map((card) => [card.cardKey, card]));
  const stages: Record<string, StageOverview> = {};
  for (const stageId of getFoundationCardStageIds()) {
    const visible = splitFoundationCardsForFocus(stageId, customerType).visible;
    const filled = visible.map((card) => saved.get(card.cardKey)).filter((card) => card?.content?.trim());
    const syncedCount = filled.filter((card) => card?.status === "synced").length;
    stages[stageId] = {
      status: visible.length > 0 && syncedCount === visible.length ? "synced" : filled.length > 0 ? "draft" : "todo",
      syncedCount, filledCount: filled.length, totalVisible: visible.length,
    };
  }
  return { customerType, stages };
}

async function foundationsBriefing(ws: string) {
  const { stages } = await foundationOverview(ws);
  const essential = CORE_FOUNDATION_STAGE_IDS.filter((stageId) => stages[stageId]);
  const all = Object.values(stages);
  const recommendations = essential.filter((stageId) => stages[stageId].status !== "synced").map((stageId) => {
    const title = GROWTH_STAGE_MAP.get(stageId)?.title ?? stageId;
    const started = stages[stageId].status === "draft";
    const { filledCount, totalVisible } = stages[stageId];
    return {
      id: `${started ? "finish" : "start"}:${stageId}`, kind: started ? "finish_draft" : "start_essential", stageId, title,
      description: started ? `${filledCount} dari ${totalVisible} kartu sudah terisi.` : "Belum ada kartu yang diisi.",
      ctaLabel: started ? "Lanjutkan" : "Mulai", suggestedAction: `Bantu saya ${started ? "menyelesaikan" : "mengisi"} ${title}.`,
    };
  });
  return {
    evergreenRoomId: null,
    summary: {
      liveCount: all.filter((stage) => stage.status === "synced").length,
      draftingCount: all.filter((stage) => stage.status === "draft").length,
      totalCount: all.length,
      essentialLiveCount: essential.length - recommendations.length,
      essentialTotalCount: essential.length,
    },
    recommendations,
    feedsByStage: {},
  };
}

async function checklistState(a: Args, ws: string) {
  const [campaigns, customerType] = await Promise.all([rows(at(ws, "/campaigns")), customerTypeOf(ws)]);
  const campaign = byId(campaigns, a.roomId);
  const scopeKey = campaign ? `campaign:${campaign._id}` : "business";
  const items = await rows(at(ws, `/checklist?scope_key=${id(scopeKey)}`));
  return {
    scopeKey, scopeKind: campaign ? "campaign" : "evergreen", scopeLabel: campaign?.name ?? "Foundations", customerType,
    items, itemsById: Object.fromEntries(items.map((item) => [item.itemId, item])),
  };
}

// Campaign funnel
const cardsOf = (campaign: Row) =>
  hydrateCampaignFunnel(campaign as Parameters<typeof hydrateCampaignFunnel>[0]).funnelSteps.flatMap((stage) => stage.cards);
const usesAsset = (campaign: Row, assetId: string) => cardsOf(campaign).some((card) => card.linkedAssetId === assetId);

const ASSET_SOURCES: Partial<Record<keyof typeof FUNNEL_ASSET_TOOL_META, string>> = {
  social_post: "/social/posts", landing_page: "/landing-pages", lead_form: "/crm/forms",
  rotator_link: "/crm/rotators", chatbot: "/crm/chatbots",
};

export async function linkableAssets(ws: string, kind: string): Promise<Row[]> {
  const path = ASSET_SOURCES[kind as keyof typeof FUNNEL_ASSET_TOOL_META];
  if (!path) return [];
  const [assets, campaigns] = await Promise.all([rows(at(ws, path)), rows(at(ws, "/campaigns"))]);
  return assets.map((asset) => ({
    id: asset._id, title: asset.title || asset.name, slug: asset.slug, status: asset.status,
    isLive: ["published", "active"].includes(asset.status),
    usedInCampaignCount: campaigns.filter((campaign) => usesAsset(campaign, asset._id)).length,
  }));
}

async function funnelMetrics(ws: string, campaign: Row) {
  const linked = new Set(cardsOf(campaign).map((card) => card.linkedAssetId).filter(Boolean));
  const [pages, forms, links, contacts, currency] = await Promise.all([
    rows(at(ws, "/landing-pages")), rows(at(ws, "/crm/forms")), rows(at(ws, "/crm/rotators")),
    rows(at(ws, "/crm/contacts"), "contacts"), currencyOf(ws),
  ]);
  const total = (list: Row[], key: string) =>
    list.filter((row) => linked.has(row._id)).reduce((sum, row) => sum + Number(row[key] ?? 0), 0);
  const leads = contacts.filter((contact) => contact.utmCampaign === campaign.slug);
  const won = leads.filter((contact) => contact.wonAt);
  const landingViews = total(pages, "viewsCount");
  return {
    viewsOrClicks: landingViews + total(links, "clicks"), landingViews, formStarts: 0,
    formSubmissions: total(forms, "submissionsCount"), promoOnlyReplies: 0, realInboxChats: 0,
    broadcastSent: 0, broadcastReplies: 0, leadsCount: leads.length,
    dealsCount: leads.filter((contact) => contact.dealValue).length, wonCount: won.length,
    wonRevenue: won.reduce((sum, contact) => sum + Number(contact.dealValue ?? 0), 0), currency,
  };
}

const readiness = (campaign: Row) => {
  const cards = cardsOf(campaign);
  return { ready: cards.filter((card) => card.status === "live").length, total: cards.length };
};

async function funnelWorkspace(a: Args, ws: string) {
  const campaign = byId(await rows(at(ws, "/campaigns")), a.roomId);
  if (!campaign) return null;
  const funnel = hydrateCampaignFunnel(campaign as Parameters<typeof hydrateCampaignFunnel>[0]);
  const metrics = await funnelMetrics(ws, campaign);
  return {
    roomId: campaign._id, campaignId: campaign._id, name: campaign.name, slug: campaign.slug, status: campaign.status,
    archived: false, blueprintKey: funnel.funnelBlueprint, blueprintLabel: getBlueprintLabel(funnel.funnelBlueprint),
    masterBrief: funnel.masterBrief, funnelSteps: funnel.funnelSteps, metrics, readiness: readiness(campaign),
    diagnosis: computeFunnelDiagnosis({ stages: funnel.funnelSteps, metrics }), updatedAt: campaign.updatedAt,
  };
}

async function funnelCampaigns(_a: Args, ws: string) {
  const campaigns = await rows(at(ws, "/campaigns"));
  return {
    blueprints: CAMPAIGN_FUNNEL_BLUEPRINTS.map((plan) => ({
      key: plan.key, title: plan.title, summary: plan.summary, popular: Boolean(plan.popular),
      cardCount: plan.stages.reduce((sum, stage) => sum + stage.cards.length, 0),
    })),
    campaigns: await Promise.all(campaigns.map(async (campaign) => {
      const metrics = await funnelMetrics(ws, campaign);
      const { ready, total } = readiness(campaign);
      return {
        roomId: campaign._id, campaignId: campaign._id, name: campaign.name, slug: campaign.slug, status: campaign.status,
        blueprintKey: campaign.funnelBlueprint, blueprintLabel: getBlueprintLabel(campaign.funnelBlueprint),
        readyCards: ready, totalCards: total, briefSentCount: cardsOf(campaign).filter((card) => card.briefSentAt).length,
        metrics: {
          ...metrics, leads: metrics.leadsCount, visits: metrics.landingViews, clicks: metrics.viewsOrClicks - metrics.landingViews,
          conversionPct: metrics.leadsCount ? Math.round((metrics.wonCount / metrics.leadsCount) * 100) : 0,
        },
        updatedAt: campaign.updatedAt,
      };
    })),
  };
}

// Strategy sessions and briefs
const withProgress = (row: Row | null) => row && { ...row, progress: computeSessionProgress(row.groups ?? []) };

// CRM
async function ticketView(a: Args, ws: string) {
  const ticket = byId(await rows(at(ws, "/crm/tickets"), "tickets"), a.ticketId);
  if (!ticket) return null;
  const [profile, conversations] = await Promise.all([one(`/crm/contacts/${id(ticket.contactId)}/360`), rows(at(ws, "/crm/conversations"))]);
  const conversation = conversations.find((row) => row._id === ticket.conversationId)
    ?? conversations.find((row) => row.contactId === ticket.contactId) ?? null;
  const recentMessages = conversation ? (await rows(`/crm/conversations/${id(conversation._id)}/messages`, "messages")).slice(-8) : [];
  return { ticket, contact: profile.contact ?? null, conversation, recentMessages };
}

async function campaignSources(ws: string) {
  const groups = new Map<string, Row>();
  for (const contact of (await rows(at(ws, "/crm/contacts"), "contacts")).filter((row) => row.utmCampaign || row.utmSource)) {
    const key = `${contact.utmSource ?? ""}|${contact.utmCampaign ?? ""}`;
    const group = groups.get(key) ?? {
      key, utmSource: contact.utmSource || "langsung", utmCampaign: contact.utmCampaign || "Tanpa campaign",
      leads: 0, wonCount: 0, wonRevenue: 0,
    };
    group.leads += 1;
    if (contact.wonAt) {
      group.wonCount += 1;
      group.wonRevenue += Number(contact.dealValue ?? 0);
    }
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.leads - a.leads);
}

async function revenueSources(ws: string) {
  const sources = new Map<string, Row>();
  const [contacts, currency] = await Promise.all([rows(at(ws, "/crm/contacts"), "contacts"), currencyOf(ws)]);
  for (const contact of contacts) {
    const sourceName = contact.sourceFormName || contact.sourceRotatorName || contact.source || "manual";
    const key = `${contact.source}:${sourceName}`;
    const row = sources.get(key) ?? { sourceType: contact.source, sourceName, totalDeals: 0, wonDeals: 0, wonValue: 0 };
    row.totalDeals += 1;
    if (contact.wonAt) {
      row.wonDeals += 1;
      row.wonValue += Number(contact.dealValue ?? 0);
    }
    sources.set(key, row);
  }
  const bySource = [...sources.values()].sort((a, b) => b.wonValue - a.wonValue);
  const sum = (key: string) => bySource.reduce((total, row) => total + row[key], 0);
  return { currency, bySource, broadcastRoi: [], totalWonDeals: sum("wonDeals"), totalWonValue: sum("wonValue") };
}

async function channelsView(a: Args, ws: string) {
  const [channels, chatbots, { role }] = await Promise.all([
    rows(at(ws, "/channels"), "channels"), rows(at(ws, "/crm/chatbots")), myRole(ws),
  ]);
  return {
    myRole: role, workspaceChannels: channels,
    chatbotWidgets: chatbots.filter((bot) => bot.agentId === a.agentId),
    dedicatedChannel: channels.find((channel) => channel.scope === "agent" && channel.assignedAgentId === a.agentId) ?? null,
  };
}

async function identity(_a: Args, ws: string) {
  const [workspace, kit, settings, crm] = await Promise.all([
    one(at(ws, "")), one(at(ws, "/brand-kit")), one(at(ws, "/settings")), one(at(ws, "/crm/settings")),
  ]);
  return {
    businessName: workspace.name, name: workspace.name, industry: workspace.industry ?? "",
    customerType: workspace.customerType ?? "b2c", defaultCurrency: crm.defaultCurrency ?? "IDR", tagline: kit.tagline ?? "",
    logoLightStorageId: kit.logoLightStorageId ?? null, logoDarkStorageId: kit.logoDarkStorageId ?? null,
    logoLightUrl: fileUrl(kit.logoLightStorageId) ?? kit.logoLightUrl ?? kit.logoUrl ?? "",
    logoDarkUrl: fileUrl(kit.logoDarkStorageId) ?? kit.logoDarkUrl ?? "",
    accentColor: kit.accentColor ?? "#2563eb", businessEmail: kit.email ?? "",
    businessWhatsapp: settings.businessWhatsapp ?? kit.phone ?? "", website: kit.website ?? "", address: kit.address ?? "",
    taxId: kit.taxId ?? "", bankDetails: kit.bankDetails ?? "", signatureName: kit.signatureName ?? "",
    signatureTitle: kit.signatureTitle ?? "",
  };
}

const withFileUrl = (row: Row) => ({ ...row, url: fileUrl(row.storageId) });

export const VIEWS: Record<string, Handler> = {
  "foundations:getFoundationCardOverview": (_a, ws) => foundationOverview(ws),
  "foundations:getFoundationCardsForStageQuery": async (a, ws) => {
    const [cards, customerType] = await Promise.all([rows(at(ws, "/foundations")), customerTypeOf(ws)]);
    const keys = new Set(getFoundationCardsForStage(a.stageId).map((card) => card.cardKey));
    return { customerType, stageId: a.stageId, cards: cards.filter((card) => keys.has(card.cardKey)) };
  },
  "foundations:getFoundationsBriefing": (_a, ws) => foundationsBriefing(ws),
  "growth_checklist:getState": checklistState,
  "campaign_funnels:getFunnelWorkspace": funnelWorkspace,
  "campaign_funnels:listFunnelCampaigns": funnelCampaigns,
  "campaign_funnels:listLinkableAssets": (a, ws) => linkableAssets(ws, a.assetKind),
  "campaign_funnels:getAssetCampaignUsage": async (a, ws) => {
    const campaigns = (await rows(at(ws, "/campaigns"))).filter((campaign) => usesAsset(campaign, a.assetId));
    return { count: campaigns.length, campaigns: campaigns.map(({ _id, name }) => ({ roomId: _id, name })) };
  },
  "marketing:listMarketingProjects": async (_a, ws) => {
    const [evergreen, campaigns] = await Promise.all([
      // Read-only: room creation happens via ensureMarketingProjects.
      safeGet<any>(`/rooms/app_${id(ws)}_marketing`, null),
      rows(at(ws, "/campaigns")),
    ]);
    return { evergreen: evergreen ? toDoc(evergreen) : null, campaigns };
  },
  "marketing:getCampaignByRoom": async (a, ws) => byId(await rows(at(ws, "/campaigns")), a.roomId),
  "strategy_sessions:getSession": async (a, ws) => withProgress(byId(await rows(at(ws, "/strategy-sessions")), a.sessionId)),
  "marketing_briefs:getBrief": async (a, ws) => withProgress(byId(await rows(at(ws, "/briefs")), a.briefId)),
  "marketing_advisor:listBriefing": async (_a, ws) => {
    const openItems = (await rows(at(ws, "/recommendations"))).filter((item) => (item.status ?? "open") === "open");
    return { openItems, items: openItems, allHealthy: openItems.length === 0, needsInitialScan: false, lastCheckedAt: Date.now() };
  },

  "crm:getContact": async (a) => {
    const profile = await safeGet<any>(`/crm/contacts/${id(a.contactId)}/360`, null);
    return profile && toDoc(profile);
  },
  "crm_tickets:getTicket": ticketView,
  "crm_tickets:getOpenTicketsByContact": async (a, ws) =>
    (await rows(at(ws, "/crm/tickets"), "tickets")).filter((ticket) => ticket.contactId === a.contactId && !ticket.resolvedAt),
  "crm:getInboxAttentionCount": async (_a, ws) =>
    (await rows(at(ws, "/crm/conversations"))).filter((row) => !row.archived && (row.unreadCount > 0 || row.status === "needs_human")).length,
  "crm:getWhatsappReceivingStatus": async (_a, ws) => {
    const [settings, channels] = await Promise.all([one(at(ws, "/crm/settings")), rows(at(ws, "/channels"), "channels")]);
    return { enabled: Boolean(settings.whatsappReceivingEnabled), connected: channels.some((channel) => channel.status === "connected") };
  },
  "crm:getCampaignAttributionStats": (_a, ws) => campaignSources(ws),
  "crm:getRevenueAttributionSummary": (_a, ws) => revenueSources(ws),
  "crm_inbox_plus:getInboxAssets": async (_a, ws) => {
    const [catalog, forms, bookingPages] = await Promise.all([
      rows(at(ws, "/crm/catalog")), rows(at(ws, "/crm/forms")), rows(at(ws, "/crm/booking-pages")),
    ]);
    const active = (list: Row[]) => list.filter((row) => row.status === "active");
    return { catalog: catalog.filter((item) => item.active), forms: active(forms), bookingPages: active(bookingPages) };
  },
  "crm_intake:listFormSessions": async (a, ws) => {
    const forms = (await rows(at(ws, "/crm/forms"))).filter((form) => !a.formId || form._id === a.formId);
    const sessions = await Promise.all(forms.map(async (form) =>
      (await rows(`/crm/forms/${id(form._id)}/sessions`)).map((session) => ({ ...session, formName: form.name }))));
    return sessions.flat();
  },
  "crm_bookings:getPublicBookingPage": async (a) => {
    const found = await safeGet<any>(`/public/booking/${id(a.slug)}`, null);
    if (!found) return null;
    const page = toDoc(found.page);
    const label = (date: string) =>
      new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(date));
    const linkedPrograms = page.linkedPrograms.map((program: any) => ({
      ...toDoc(program), price: program.price ?? undefined,
      sessions: program.sessions.map((session: any) => ({ ...toDoc(session), dateLabel: label(session.date) })),
    }));
    return { ...page, linkedPrograms };
  },
  "crm_intake:getPublicLeadFormsBySlugs": async (a) => {
    const forms = await Promise.all((a.slugs ?? []).map((slug: string) => safeGet<any>(`/public/forms/${id(slug)}`, null)));
    return forms.filter((form) => form?.slug).map(toDoc);
  },

  "members:getMyMembership": (_a, ws) => myRole(ws),
  "knowledge:getPermissions": async (_a, ws) => ({ isAdmin: ["owner", "admin"].includes((await myRole(ws)).role) }),
  "knowledge:getMyAiStyle": async () => ({ adaptToPersonalStyle: Boolean((await one("/users/me/settings")).adaptToPersonalStyle) }),
  "billing:getBillingProfile": async (_a, ws) => {
    const settings = await one(at(ws, "/settings"));
    return Object.fromEntries(["billingCompanyName", "billingEmail", "billingTaxId", "billingAddress"]
      .map((key) => [key, settings[key] ?? ""]));
  },
  "workspaces:getBusinessIdentity": identity,
  "channels:getAgentChannelsView": channelsView,
  "channels:getChannel": async (a, ws) => byId(await rows(at(ws, "/channels"), "channels"), a.channelId),
  "meeting:getWorkspaceDirectory": async (_a, ws) => {
    const [raw, agents, rooms] = await Promise.all([rows(at(ws, "/members"), "members"), rows(at(ws, "/agents")), rows(at(ws, "/rooms"))]);
    const humans = raw.map((member) => ({ ...member, _id: member.userId }));
    return { members: humans, humans, agents, rooms };
  },
  "room_brain:listRoomAuditMessages": async (a) => (await rows(`/rooms/${id(a.roomId)}/messages`, "messages")).slice(-50).reverse(),
  "agent_files:getAgentDoc": async (a) => {
    const doc = await safeGet<any>(`/agents/docs/${id(a.docId)}`, null);
    return doc && toDoc(doc);
  },
  "support_feedback:getMyDocument": async () => {
    const { doc } = await one("/support/feedback");
    return { content: "", entryCount: 0, ...doc, attachments: (doc?.attachments ?? []).map(withFileUrl) };
  },
};

/** Views that make sense without a workspace, such as a public page or the signed-in person's own notes. */
const NO_WORKSPACE = new Set([
  "agent_files:getAgentDoc",
  "crm:getContact", "crm_bookings:getPublicBookingPage", "crm_intake:getPublicLeadFormsBySlugs", "knowledge:getMyAiStyle", "room_brain:listRoomAuditMessages",
  "support_feedback:getMyDocument",
]);

export function currentWorkspace(): string {
  return /\/w\/([^/?#]+)/.exec(globalThis.window?.location?.pathname ?? "")?.[1] ?? "";
}

export async function dispatchView(rpcKey: string, args: Args): Promise<any> {
  const handler = Object.hasOwn(VIEWS, rpcKey) ? VIEWS[rpcKey] : undefined;
  if (!handler || isLocalToken(getToken())) return UNHANDLED;
  const ws = args.workspaceId || currentWorkspace();
  if (!ws && !NO_WORKSPACE.has(rpcKey)) return UNHANDLED;
  return handler(args, ws);
}
