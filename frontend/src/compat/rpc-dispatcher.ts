/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  DEFAULT_ENABLED_MODULES,
  DEFAULT_ENABLED_TABS,
} from "../convex-shared/lib/workspace_settings.ts";
import { CAMPAIGN_FUNNEL_BLUEPRINTS } from "../convex-shared/lib/campaign_funnel.ts";
import {
  fastapiFetch,
  getLocalKv,
  getLocalList,
  getToken,
  isFallbackEligibleError,
  isLocalToken,
  makeId,
  notify,
  setLocalKv,
  setLocalList,
} from "./store.ts";
import { UNHANDLED, asArray, pickAgentConfigFields, safeGet, toDoc } from "./rpc-helpers.ts";
import { dispatchFase1Mutation } from "./mutations-fase1.ts";
import { dispatchFase2Mutation } from "./mutations-fase2.ts";
import { dispatchFase3Mutation } from "./mutations-fase3.ts";
import { dispatchFase4Mutation } from "./mutations-fase4.ts";
import { dispatchLocalFallbackMutation, dispatchLocalFallbackQuery } from "./local-fallback.ts";
import { dispatchSaasAdminMutation, dispatchSaasAdminQuery } from "./saas-admin-compat.ts";
import { isBackgroundCall, NotAvailableError } from "./rpc-helpers.ts";
import { dispatchOverride } from "./server-overrides.ts";
import { dispatchView } from "./server-views.ts";
import { dispatchServerMutation, dispatchServerQuery } from "./server-actions.ts";
import { dispatchLiveQuery } from "../live/compat.ts";

function normalizeAgent(raw: any, workspaceId: string): any {
  const base = defaultGiaAgent(workspaceId);
  if (!raw || typeof raw !== "object") return base;
  const isGia = Boolean(raw.isGia || raw.systemRole === "gia" || raw._id === `gia_${workspaceId}`);
  const roleVal = String(raw.roleTitle || raw.role || (isGia ? "Growth Operations Lead" : "AI Specialist"));
  return {
    ...base,
    ...raw,
    ...pickAgentConfigFields(raw),
    _id: raw._id || base._id,
    workspaceId: raw.workspaceId || workspaceId,
    name: String(raw.name || (isGia ? "GIA" : "Assistant")),
    role: roleVal,
    roleTitle: roleVal,
    systemRole: isGia ? "gia" : raw.systemRole,
    description: typeof raw.description === "string" ? raw.description : isGia ? base.description : "",
    instructions: typeof raw.instructions === "string" ? raw.instructions : base.instructions,
    color: raw.color || (isGia ? "teal" : "blue"),
    isGia,
    enabled: raw.enabled !== false,
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    starterPrompts: Array.isArray(raw.starterPrompts) ? raw.starterPrompts : [],
    duties: Array.isArray(raw.duties) ? raw.duties : [],
    canDoAlone: Array.isArray(raw.canDoAlone) ? raw.canDoAlone : [],
    escalateWhen: Array.isArray(raw.escalateWhen) ? raw.escalateWhen : [],
    skills: Array.isArray(raw.skills) ? raw.skills : [],
    integrations: Array.isArray(raw.integrations) ? raw.integrations : [],
    guardrails: Array.isArray(raw.guardrails) ? raw.guardrails : [],
    traits: {
      formality: 50,
      assertiveness: 50,
      empathy: 50,
      cadenceTags: [],
      memory: "",
      knowledgeBoundaries: "",
      ...(raw.traits && typeof raw.traits === "object" ? raw.traits : {}),
    },
  };
}

function normalizeRoomMessage(m: any): any {
  const isAgent = m?.senderType === "agent" || m?.authorType === "agent" || m?.role === "assistant";
  const isSystem = m?.senderType === "system" || m?.role === "system";
  return {
    ...m,
    _id: m?._id || makeId("msg"),
    _creationTime: Number(m?._creationTime || Date.now()),
    senderType: isSystem ? "system" : isAgent ? "agent" : "user",
    senderName: String(m?.senderName || m?.authorName || (isAgent ? "GIA" : "You")),
    senderColor: m?.senderColor || (isAgent ? "teal" : undefined),
    senderUserId: !isAgent && !isSystem ? (m?.senderUserId || "me") : undefined,
    content: String(m?.content ?? ""),
    status: m?.status || "done",
  };
}

function findAgentById(agentId: string, wsIdHint?: string): any {
  const inferredWs = wsIdHint || (agentId.startsWith("gia_") ? agentId.slice(4) : "");
  if (inferredWs) {
    const found = listWorkspaceAgents(inferredWs).find((a) => a._id === agentId);
    if (found) return normalizeAgent(found, inferredWs);
  }
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem("fk_v2_ui_compat_state_v1");
      if (raw) {
        const parsed = JSON.parse(raw) as { collections?: Record<string, any[]> };
        const cols = parsed?.collections || {};
        for (const [k, list] of Object.entries(cols)) {
          if (!k.startsWith("agents:") || !Array.isArray(list)) continue;
          const match = list.find((a) => a && a._id === agentId);
          if (match) return normalizeAgent(match, k.slice("agents:".length));
        }
      }
    } catch {
      // Ignore storage errors
    }
  }
  return {
    ...defaultGiaAgent(inferredWs || "workspace"),
    _id: agentId,
  };
}

function defaultGiaAgent(workspaceId: string): any {
  return {
    _id: `gia_${workspaceId}`,
    _creationTime: Date.now(),
    workspaceId,
    name: "GIA",
    role: "Growth Operations Lead",
    roleTitle: "Growth Operations Lead",
    systemRole: "gia",
    scope: "workspace",
    description: "Built-in workspace orchestrator for strategy, marketing, CRM, and operations.",
    instructions: "You are GIA, the workspace Growth Operations Lead.",
    personality: "calm, concise, structured",
    color: "teal",
    isGia: true,
    enabled: true,
    model: "lite",
    tags: [],
    starterPrompts: [],
    maxRunsPerDay: 100,
    maxStepsPerRun: 8,
    useWorkspaceDefaults: false,
    outcome: "",
    handoffOwner: "",
    managerUserId: undefined,
    duties: [],
    canDoAlone: [],
    escalateWhen: [],
    traits: {
      formality: 50,
      assertiveness: 50,
      empathy: 50,
      cadenceTags: [],
      memory: "",
      knowledgeBoundaries: "",
    },
    skills: [],
    integrations: [],
    guardrails: [],
    draft: null,
    publishedVersion: 1,
    hasUnpublishedChanges: false,
    config: {
      instructions: "You are GIA, the workspace Growth Operations Lead.",
      personality: "calm, concise, structured",
      guardrails: "",
      model: "lite",
      maxRunsPerDay: 100,
      maxStepsPerRun: 8,
      integrations: [],
      skills: [],
      duties: [],
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

function listWorkspaceAgents(workspaceId: string): any[] {
  const saved = getLocalList(`agents:${workspaceId}`).map((a) => normalizeAgent(a, workspaceId));
  const hasGia = saved.some((a) => a.isGia || a._id === `gia_${workspaceId}`);
  return hasGia ? saved : [defaultGiaAgent(workspaceId), ...saved];
}

function defaultModuleSettings(workspaceId: string): any {
  return {
    workspaceId,
    defaultModel: "lite",
    defaultMaxRunsPerDay: 100,
    defaultMaxStepsPerRun: 8,
    billingCompanyName: "",
    billingEmail: "",
    billingTaxId: "",
    billingAddress: "",
    businessWhatsapp: "",
    enabledModules: { ...DEFAULT_ENABLED_MODULES },
    enabledTabs: {
      marketing: { ...DEFAULT_ENABLED_TABS.marketing },
      creativeSocial: { ...DEFAULT_ENABLED_TABS.creativeSocial },
      salesOps: { ...DEFAULT_ENABLED_TABS.salesOps },
    },
    dismissedAreaGuides: [],
    activePresets: {},
  };
}

function defaultRoomObj(id: string, workspaceId: string, name: string, roomKind = "project", areaKey?: string): any {
  return {
    _id: id,
    _creationTime: Date.now(),
    workspaceId,
    name,
    description: "",
    status: "active",
    ownerType: "internal",
    roomKind,
    areaKey,
    participantAgentIds: [`gia_${workspaceId}`],
    participantUserIds: [],
    activeThreadId: null,
    docCount: 0,
    memoryCount: 0,
    lastMessageAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

function mapWorkspace(row: any): any {
  if (!row) return null;
  const stats = row.stats || {};
  return {
    ...toDoc(row),
    _id: row.id,
    name: row.name,
    ownerId: row.owner_id,
    industry: row.industry ?? undefined,
    customerType: row.customer_type ?? "b2c",
    role: row.role ?? "owner",
    tabLabels: row.tab_labels ?? {},
    suspendedAt: row.suspended_at ?? undefined,
    suspendedReason: row.suspended_reason ?? undefined,
    createdAt: row.created_at,
    stats,
  };
}

function mapUser(row: any): any {
  if (!row) return null;
  return {
    _id: row.id,
    _creationTime: row.created_at ? Date.parse(row.created_at) || Date.now() : Date.now(),
    name: row.name || row.display_name || row.email,
    displayName: row.display_name || row.name || row.email,
    email: row.email,
    image: row.image ?? undefined,
    emailVerificationTime: row.email_verification_time ?? Date.now(),
  };
}

export async function dispatchQuery(rpcKey: string, args: Record<string, any> = {}): Promise<any> {
  const wsId = args.workspaceId || "";

  const liveRes = dispatchLiveQuery(rpcKey);
  if (liveRes !== UNHANDLED) return liveRes;

  const view = await dispatchView(rpcKey, args);
  if (view !== UNHANDLED) return view;

  const serverRes = await dispatchServerQuery(rpcKey, args);
  if (serverRes !== UNHANDLED) return serverRes;

  // ---------------- Platform Super Admin & Builder Gaps (works in both FastAPI & local mode) ----------------
  const adminRes = await dispatchSaasAdminQuery(rpcKey, args);
  if (adminRes !== UNHANDLED) return adminRes;

  if (isLocalToken(getToken())) {
    const localRes = dispatchLocalFallbackQuery(rpcKey, args);
    if (localRes !== UNHANDLED) return localRes;
  }

  // ---------------- Public Auth / SaaS Config ----------------
  if (rpcKey === "handoffs:getHandoffByToken" || rpcKey === "workspaces:getRecoverySnapshot") return null;

  // ---------------- Auth & User ----------------
  if (rpcKey === "users:getCurrentUser") {
    if (!getToken()) return null;
    try {
      const me = await fastapiFetch("/users/me");
      return mapUser(me);
    } catch (err: any) {
      if (err?.status === 401 || isLocalToken(getToken())) return null;
      throw err;
    }
  }
  if (rpcKey === "users:getSettings") {
    if (!getToken()) return null;
    const data = await safeGet<any>("/users/me/settings", null);
    return data ? toDoc(data) : { displayName: "", timezone: "Asia/Jakarta", language: "en", density: "comfortable", notifications: {} };
  }

  // ---------------- Workspaces ----------------
  if (rpcKey === "workspaces:listMine") {
    if (!getToken()) return [];
    const rows = await safeGet<any[]>("/workspaces", []);
    return Array.isArray(rows) ? rows.map(mapWorkspace) : [];
  }
  if (rpcKey === "workspaces:get") {
    if (!wsId || !getToken()) return null;
    const row = await safeGet<any>(`/workspaces/${wsId}`, null);
    return mapWorkspace(row);
  }
  if (rpcKey === "workspaces:getDefaults") {
    const base = defaultModuleSettings(wsId);
    if (!wsId) return base;
    const row = await safeGet<any>(`/workspaces/${wsId}/settings`, null);
    if (!row) return base;
    const mapped = toDoc(row);
    return {
      ...base,
      ...mapped,
      enabledModules: { ...base.enabledModules, ...(mapped.enabledModules || {}) },
      enabledTabs: {
        marketing: { ...base.enabledTabs.marketing, ...(mapped.enabledTabs?.marketing || {}) },
        creativeSocial: { ...base.enabledTabs.creativeSocial, ...(mapped.enabledTabs?.creativeSocial || {}) },
        salesOps: { ...base.enabledTabs.salesOps, ...(mapped.enabledTabs?.salesOps || {}) },
      },
    };
  }
  if (rpcKey === "workspaces:getBusinessIdentity") {
    if (!wsId) {
      return {
        businessName: "Workspace",
        name: "Workspace",
        industry: "",
        customerType: "b2c",
        defaultCurrency: "IDR",
        tagline: "",
        logoLightStorageId: null,
        logoLightUrl: "",
        logoDarkStorageId: null,
        logoDarkUrl: "",
        accentColor: "#2563eb",
        businessEmail: "",
        businessWhatsapp: "",
        billingEmail: "",
        website: "",
        address: "",
        taxId: "",
        bankDetails: "",
        signatureName: "",
        signatureTitle: "Sales & Operations",
      };
    }
    const [ws, settings, brandKit, crmSettings] = await Promise.all([
      safeGet<any>(`/workspaces/${wsId}`, null),
      safeGet<any>(`/workspaces/${wsId}/settings`, null),
      safeGet<any>(`/workspaces/${wsId}/brand-kit`, null),
      safeGet<any>(`/workspaces/${wsId}/crm/settings`, null),
    ]);
    return {
      businessName: ws?.name || "Workspace",
      name: ws?.name || "Workspace",
      industry: ws?.industry || "",
      customerType: ws?.customer_type || "b2c",
      defaultCurrency: crmSettings?.default_currency || "IDR",
      tagline: brandKit?.tagline || "",
      logoLightStorageId: null,
      logoLightUrl: brandKit?.logo_light_url || brandKit?.logo_url || "",
      logoDarkStorageId: null,
      logoDarkUrl: brandKit?.logo_dark_url || "",
      accentColor: brandKit?.accent_color || "#2563eb",
      businessEmail: brandKit?.email || "",
      businessWhatsapp: settings?.business_whatsapp || brandKit?.phone || "",
      billingEmail: settings?.billing_email || "",
      website: brandKit?.website || "",
      address: brandKit?.address || "",
      taxId: brandKit?.tax_id || "",
      bankDetails: brandKit?.bank_details || "",
      signatureName: brandKit?.signature_name || "",
      signatureTitle: brandKit?.signature_title || "Sales & Operations",
    };
  }

  // ---------------- Overview (Real FastAPI Aggregation) ----------------
  if (rpcKey === "overview:getBusinessOverview") {
    if (!wsId) return null;
    const [ws, approvals, ticketsData, bookings, docs, contacts, companies, campaigns, members] =
      await Promise.all([
        safeGet<any>(`/workspaces/${wsId}`, null),
        safeGet<any[]>(`/workspaces/${wsId}/approvals`, []),
        safeGet<any>(`/workspaces/${wsId}/crm/tickets`, { tickets: [] }),
        safeGet<any[]>(`/workspaces/${wsId}/crm/bookings`, []),
        safeGet<any[]>(`/workspaces/${wsId}/documents`, []),
        safeGet<any[]>(`/workspaces/${wsId}/crm/contacts`, []),
        safeGet<any[]>(`/workspaces/${wsId}/crm/companies`, []),
        safeGet<any[]>(`/workspaces/${wsId}/campaigns`, []),
        safeGet<any[]>(`/workspaces/${wsId}/members`, []),
      ]);
    const stats = ws?.stats || {};
    const pendingApprovals = Array.isArray(approvals)
      ? approvals.filter((a) => a.status === "pending").map((a) => ({
          _id: a.id,
          kind: a.kind || "quotation_send",
          title: a.title,
          customerName: a.customer_name || "",
          summary: a.summary || "",
          requestedBy: a.requested_by || "",
          createdAt: a.created_at,
        }))
      : [];
    const tickets = Array.isArray(ticketsData?.tickets) ? ticketsData.tickets : [];
    const escalated = tickets.filter((t: any) => t.stage === "escalated_human" || t.requires_human_review);
    const openTickets = tickets.filter((t: any) => t.stage !== "resolved");
    const wonContacts = (contacts || []).filter((c: any) => c.stage_id === "won" || c.won_at);
    const wonValue = wonContacts.reduce((s: number, c: any) => s + Number(c.deal_value || 0), 0);
    const openContacts = (contacts || []).filter((c: any) => c.stage_id !== "won" && c.stage_id !== "lost");
    const openPipelineValue = openContacts.reduce((s: number, c: any) => s + Number(c.deal_value || 0), 0);
    const onServer = !isLocalToken(getToken());
    const agents = onServer
      ? asArray(await safeGet<any[]>(`/workspaces/${wsId}/agents`, []))
      : listWorkspaceAgents(wsId);
    const rooms = onServer ? asArray(await safeGet<any[]>(`/workspaces/${wsId}/rooms`, [])) : getLocalList(`rooms:${wsId}`);
    const memberList = asArray(members, "members");
    const ownersAdmins = memberList.filter((m: any) => m.role === "owner" || m.role === "admin").length;
    const unpaidDocs = (docs || []).filter((d: any) => d.status === "sent" || d.status === "accepted");
    const paidDocs = (docs || []).filter((d: any) => d.status === "paid");
    const waitingApprovalDocs = (docs || []).filter((d: any) => d.status === "waiting_approval");
    const activeCampaigns = (campaigns || []).filter((c: any) => c.status === "active").length;
    const confirmedBookings = (bookings || []).filter((b: any) => b.status === "confirmed");

    const salesOps = {
      wonDealsCount: wonContacts.length,
      wonValue,
      openDealsCount: openContacts.length,
      openPipelineValue,
      totalContacts: (contacts || []).length,
      currency: "IDR",
      stageCounts: [],
      unreadConversationsCount: 0,
      needsHumanCount: 0,
      recentConversations: [],
      openTicketsCount: openTickets.length,
      overdueTicketsCount: 0,
      humanReviewTicketsCount: escalated.length,
      urgentTickets: escalated.slice(0, 5).map((t: any) => ({
        _id: t.id,
        ticketNumber: t.ticket_number,
        title: t.title,
        priority: t.priority || "high",
        stage: t.stage,
        slaDueAt: t.sla_due_at || new Date().toISOString(),
      })),
      upcomingBookingsCount: confirmedBookings.length,
      upcomingBookings: confirmedBookings.slice(0, 5).map((b: any) => ({
        _id: b.id,
        customerName: b.customer_name,
        bookingPageName: b.booking_page_name || "Booking",
        startAt: b.start_at,
        endAt: b.end_at,
        dealAmount: b.deal_amount ?? null,
        currency: b.currency ?? "IDR",
      })),
      pendingApprovalsCount: pendingApprovals.length,
      recentApprovals: pendingApprovals.slice(0, 5),
      pendingStageSuggestionsCount: 0,
      waitingAutomationRunsCount: 0,
    };

    const marketing = {
      activeCampaignsCount: activeCampaigns,
      totalCampaignsCount: (campaigns || []).length,
      formSubmissionsCount: (contacts || []).filter((c: any) => c.source === "form").length,
      socialPostsCount: stats.social_posts ?? 0,
      landingPagesCount: stats.landing_pages ?? 0,
      scheduledPostsCount: 0,
      briefsCount: stats.briefs ?? 0,
    };

    const backOffice = {
      totalDocsCount: (docs || []).length,
      waitingApprovalDocsCount: waitingApprovalDocs.length,
      sentOrUnpaidDocsCount: unpaidDocs.length,
      unpaidTotalValue: unpaidDocs.reduce((s: number, d: any) => s + Number(d.total || 0), 0),
      paidTotalValue: paidDocs.reduce((s: number, d: any) => s + Number(d.total || 0), 0),
      currency: "IDR",
      syncedLogsCount: 0,
      unsyncedWonDealsCount: wonContacts.length,
      recentDocs: (docs || []).slice(0, 5).map((d: any) => ({
        _id: d.id,
        docNumber: d.doc_number,
        kind: d.kind,
        title: d.title,
        customerName: d.customer_name,
        total: d.total || 0,
        currency: d.currency || "IDR",
        status: d.status || "draft",
        updatedAt: d.updated_at || d.created_at,
      })),
    };

    const governanceAlerts = {
      flaggedCount: 0,
      failedChecksCount: 0,
      accuracyRatePct: null,
      recentFlagged: [],
    };
    const pendingPromotions = { count: 0, items: [] };
    const totalAttentionCount = pendingApprovals.length + escalated.length;

    return {
      workspaceId: wsId,
      workspaceName: ws?.name || "Workspace",
      myRole: ws?.role || "owner",
      enabledModules: { ...DEFAULT_ENABLED_MODULES },
      agents: {
        total: agents.length,
        enabled: agents.filter((a) => a.enabled !== false).length,
        disabled: agents.filter((a) => a.enabled === false).length,
        projectAgentsCount: 0,
        runsToday: 0,
        topAgents: agents.slice(0, 6).map((a) => ({
          _id: a._id,
          name: a.name,
          color: a.color || "teal",
          enabled: a.enabled !== false,
          runsToday: 0,
        })),
      },
      team: {
        total: memberList.length || 1,
        ownersAdmins: ownersAdmins || 1,
        membersViewers: Math.max(0, memberList.length - ownersAdmins),
        whatsappCleared: 0,
        activeInvitesCount: 0,
      },
      office: {
        activeProjectSuitesCount: rooms.length,
        knowledgeDocsCount: stats.knowledge_docs ?? 0,
      },
      pendingPromotions,
      governanceAlerts,
      credits: {
        balance: 10000,
        monthlyAllowance: 10000,
        planSlug: "pro",
        status: "active",
        messagesThisMonth: 0,
        proRunsThisMonth: 0,
        liteRunsThisMonth: 0,
      },
      salesOps,
      marketing,
      backOffice,
      attentionSummary: {
        totalAttentionCount,
        pendingPromotionsCount: 0,
        governanceFlaggedCount: 0,
        failedChecksCount: 0,
        pendingApprovalsCount: pendingApprovals.length,
        needsHumanCount: 0,
        urgentTicketsCount: escalated.length,
        pendingStageSuggestionsCount: 0,
        waitingAutomationRunsCount: 0,
      },
      companiesCount: (companies || []).length,
    };
  }
  if (rpcKey === "overview:getSalesOpsOverview" && wsId) {
    const [ws, ticketsData, bookings, contacts, approvals, conversations, pipelines, tasks, catalog, suggestions] = await Promise.all([
      safeGet<any>(`/workspaces/${wsId}`, null),
      safeGet<any>(`/workspaces/${wsId}/crm/tickets`, { tickets: [] }),
      safeGet<any[]>(`/workspaces/${wsId}/crm/bookings`, []),
      safeGet<any[]>(`/workspaces/${wsId}/crm/contacts`, []),
      safeGet<any[]>(`/workspaces/${wsId}/approvals`, []),
      safeGet<any[]>(`/workspaces/${wsId}/crm/conversations`, []),
      safeGet<any[]>(`/workspaces/${wsId}/crm/pipelines`, []),
      safeGet<any[]>(`/workspaces/${wsId}/crm/tasks`, []),
      safeGet<any[]>(`/workspaces/${wsId}/crm/catalog`, []),
      safeGet<any[]>(`/workspaces/${wsId}/crm/stage-suggestions`, []),
    ]);
    const tickets = Array.isArray(ticketsData?.tickets) ? ticketsData.tickets : [];
    const openTickets = tickets.filter((t: any) => t.stage !== "resolved");
    const escalated = openTickets.filter((t: any) => t.stage === "escalated_human" || t.requires_human_review);
    const wonContacts = (contacts || []).filter((c: any) => c.stage_id === "won" || c.won_at);
    const openContacts = (contacts || []).filter((c: any) => c.stage_id !== "won" && c.stage_id !== "lost");
    const pendingApps = (approvals || []).filter((a: any) => a.status === "pending");
    const confirmedBookings = (bookings || []).filter((b: any) => b.status === "confirmed");
    const lostCount = (contacts || []).filter((c: any) => c.stage_id === "lost").length;
    const closedCount = wonContacts.length + lostCount;
    const now = new Date().toISOString();
    const visible = asArray(conversations).filter((c: any) => !c.archived);
    const openTasks = asArray(tasks).filter((t: any) => !t.completed);
    const mainPipeline = asArray(pipelines).find((p: any) => p.is_default) ?? asArray(pipelines)[0];
    return {
      workspaceId: wsId,
      workspaceName: ws?.name || "",
      myRole: ws?.role || "owner",
      restrictedToAssigned: false,
      serverNowIso: new Date().toISOString(),
      currency: "IDR",
      totalAttentionCount: pendingApps.length + escalated.length,
      inbox: {
        openConversationsCount: visible.filter((c: any) => c.status !== "closed").length,
        unreadConversationsCount: visible.filter((c: any) => c.unread_count > 0).length,
        needsHumanCount: visible.filter((c: any) => c.status === "needs_human").length,
        recentConversations: [],
      },
      pipeline: {
        wonDealsCount: wonContacts.length,
        wonValue: wonContacts.reduce((s: number, c: any) => s + Number(c.deal_value || 0), 0),
        openDealsCount: openContacts.length,
        openPipelineValue: openContacts.reduce((s: number, c: any) => s + Number(c.deal_value || 0), 0),
        winRatePct: closedCount ? Math.round((wonContacts.length / closedCount) * 100) : 0,
        primaryPipelineName: mainPipeline?.name ?? "",
        stageCounts: asArray(mainPipeline?.stages).map((stage: any) => {
          const inStage = asArray(contacts).filter((c: any) => c.stage_id === stage.id);
          return {
            id: stage.id,
            name: stage.name,
            color: stage.color,
            count: inStage.length,
            value: inStage.reduce((sum: number, c: any) => sum + Number(c.deal_value || 0), 0),
          };
        }),
        totalContacts: (contacts || []).length,
        pendingStageSuggestionsCount: asArray(suggestions).filter((x: any) => x.status === "pending").length,
      },
      tickets: {
        openTicketsCount: openTickets.length,
        overdueTicketsCount: openTickets.filter((t: any) => t.sla_due_at && t.sla_due_at < now).length,
        humanReviewTicketsCount: escalated.length,
        urgentTicketsAttentionCount: escalated.length,
        urgentTickets: escalated.slice(0, 5),
      },
      bookings: {
        upcomingBookingsCount: confirmedBookings.length,
        activeBookingPagesCount: ws?.stats?.bookings ?? 0,
        googleCalendarConnected: false,
        upcomingBookings: confirmedBookings.slice(0, 5).map(toDoc),
      },
      approvals: {
        pendingApprovalsCount: pendingApps.length,
        recentApprovals: pendingApps.slice(0, 5).map(toDoc),
      },
      automations: { activeCount: 0, totalCount: 0, waitingRunsCount: 0 },
      tasks: { openCount: openTasks.length, overdueCount: openTasks.filter((t: any) => t.due_at && t.due_at < now).length },
      catalog: { activeCount: asArray(catalog).filter((x: any) => x.active !== false).length, totalCount: asArray(catalog).length },
      channels: { whatsappReceivingEnabled: false, googleCalendarConnected: false },
    };
  }
  if (rpcKey === "marketing:getOverview" && wsId) {
    const [ws, campaigns, contacts, forms, rotators] = await Promise.all([
      safeGet<any>(`/workspaces/${wsId}`, null),
      safeGet<any[]>(`/workspaces/${wsId}/campaigns`, []),
      safeGet<any[]>(`/workspaces/${wsId}/crm/contacts`, []),
      safeGet<any[]>(`/workspaces/${wsId}/crm/forms`, []),
      safeGet<any[]>(`/workspaces/${wsId}/crm/rotators`, []),
    ]);
    const wonDeals = (contacts || []).filter((c: any) => c.stage_id === "won" || c.won_at);
    return {
      industry: ws?.industry || "b2c",
      customerType: ws?.customer_type || "b2c",
      evergreenRoomId: null,
      foundationsSummary: {
        doneCount: 0,
        inProgressCount: 0,
        totalCount: 9,
        progressPct: 0,
        nextStageTitle: "Positioning",
        coreDoneCount: 0,
        coreTotalCount: 6,
      },
      coreFoundations: [],
      pillars: [],
      foundationCount: 0,
      campaignsCount: (campaigns || []).length,
      activeCampaignsCount: (campaigns || []).filter((c: any) => c.status === "active").length,
      knowledgeDocsCount: ws?.stats?.knowledge_docs ?? 0,
      metrics: {
        leads: (contacts || []).length,
        wonCount: wonDeals.length,
        conversionPct: (contacts || []).length > 0 ? Math.round((wonDeals.length / (contacts || []).length) * 100) : 0,
        wonRevenue: wonDeals.reduce((s: number, c: any) => s + Number(c.deal_value || 0), 0),
        demoLeadsCount: 0,
        formsCount: (forms || []).length,
        linksCount: (rotators || []).length,
        broadcastsCount: 0,
      },
      recentCampaigns: (campaigns || []).slice(0, 6).map(toDoc),
    };
  }
  if (rpcKey === "crm_tickets:getTicketSummary" && wsId) {
    const r = await safeGet<any>(`/workspaces/${wsId}/crm/tickets`, { tickets: [] });
    const rows = Array.isArray(r?.tickets) ? r.tickets : [];
    const open = rows.filter((t: any) => t.stage !== "resolved");
    return {
      openCount: open.length,
      needsReviewCount: open.filter((t: any) => t.requires_human_review || t.stage === "escalated_human").length,
      overdueCount: 0,
    };
  }
  if (rpcKey === "crm:getInboxAttentionCount") {
    return 0;
  }
  if (rpcKey === "crm:getCampaignAttributionStats") {
    return [];
  }
  if (rpcKey === "documents:getBrandAndTemplates" && wsId) {
    const [kit, templates] = await Promise.all([
      safeGet<any>(`/workspaces/${wsId}/brand-kit`, null),
      safeGet<any>(`/workspaces/${wsId}/doc-templates`, []),
    ]);
    return { brandKit: kit ? toDoc(kit) : null, templates: asArray(templates).map(toDoc) };
  }
  if (rpcKey === "knowledge:listCompanyMemoryOverview" && wsId) {
    const raw = await safeGet<any>(`/workspaces/${wsId}/memories/company`, { items: [], counts: {} });
    const all = asArray(raw, "items", "memories").map(toDoc);
    const counts = raw?.counts || {};
    const active = all.filter((m: any) => {
      const st = m.effectiveStatus || m.status;
      return !st || st === "active";
    });
    const proposed = all.filter((m: any) => (m.effectiveStatus || m.status) === "proposed");
    const needsRecheck = all.filter((m: any) => Boolean(m.dueForRecheck) || (m.effectiveStatus || m.status) === "needs_recheck");
    return {
      memories: all,
      active,
      proposed,
      needsRecheck,
      pendingCount: Number(counts.proposed ?? proposed.length),
      staleCount: Number(counts.due_recheck ?? needsRecheck.length),
    };
  }

  // ---------------- Fase 1: Members, Knowledge, Rules, SOPs, Governance, Notifications ----------------
  if (rpcKey === "members:list" && wsId) {
    const raw = await safeGet<any>(`/workspaces/${wsId}/members`, { members: [] });
    const rows = asArray(raw, "members").map(toDoc);
    const members = rows.map((m: any) => ({
      membershipId: m.membershipId || m._id || m.id || makeId("mem"),
      userId: m.userId || m.id || "me",
      name: m.name || m.displayName || m.email || "Workspace Owner",
      email: m.email ?? null,
      role: m.role || "owner",
      phoneNumber: m.phoneNumber ?? null,
    }));
    return {
      members,
      myRole: raw?.my_role || members[0]?.role || "owner",
      myUserId: raw?.my_user_id || members[0]?.userId || "me",
    };
  }
  if (rpcKey === "members:getMyMembership") {
    return { role: "owner", phoneNumber: "" };
  }
  if (rpcKey === "members:listInvites" && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/invites`, [])).map(toDoc);
  }
  if (rpcKey === "members:previewInvite" && args.token) {
    const r = await safeGet<any>(`/invites/${encodeURIComponent(args.token)}/preview`, null);
    return r ? toDoc(r) : null;
  }
  if (rpcKey === "knowledge:listDocs" && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/knowledge/docs`, [])).map(toDoc);
  }
  if (rpcKey === "knowledge:getDoc") {
    if (!args.docId) return null;
    const r = await safeGet<any>(`/knowledge/docs/${args.docId}`, null);
    return r ? toDoc(r) : null;
  }
  if ((rpcKey === "knowledge:listCompanyMemories" || rpcKey === "knowledge:listMemories") && wsId) {
    const raw = await safeGet<any>(`/workspaces/${wsId}/memories/company`, { items: [] });
    return asArray(raw, "items", "memories").map(toDoc);
  }
  if (rpcKey === "knowledge:listUserMemories" && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/memories/personal`, [])).map(toDoc);
  }
  if (rpcKey === "knowledge:getSettings" && wsId) {
    const r = await safeGet<any>(`/workspaces/${wsId}/knowledge/settings`, {});
    return toDoc(r);
  }
  if (rpcKey === "knowledge:getMyAiStyle") {
    return { adaptToPersonalStyle: true };
  }
  if (rpcKey === "knowledge:getPermissions") {
    return { isAdmin: true };
  }
  if (rpcKey === "knowledge_vectors:getEmbeddingStats") {
    return { totalChunks: 0, indexedChunks: 0, totalMemories: 0, indexedMemories: 0 };
  }
  if (rpcKey === "ontology:getKnowledgeGraph") {
    return { nodes: [], edges: [], projects: wsId ? getLocalList(`rooms:${wsId}`).map((r) => ({ _id: r._id, name: r.name, clientName: r.clientName })) : [] };
  }
  if (rpcKey === "rules:list" && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/rules`, [])).map(toDoc);
  }
  if (rpcKey === "sops:list" && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/sops`, [])).map(toDoc);
  }
  if (rpcKey === "governance:listLineage" && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/governance/lineage`, [])).map(toDoc);
  }
  if ((rpcKey === "governance:listCompetencyChecks" || rpcKey === "governance:listChecks") && wsId) {
    const rows = asArray(await safeGet<any>(`/workspaces/${wsId}/governance/checks`, [])).map(toDoc);
    return rows.map((c: any) => {
      const ag = findAgentById(String(c.agentId || `gia_${wsId}`), wsId);
      return {
        ...c,
        agentName: c.agentName || ag?.name || "GIA",
        agentColor: c.agentColor || ag?.color || "teal",
        expectedKeywords: Array.isArray(c.expectedKeywords) ? c.expectedKeywords : [],
        shouldAbstain: Boolean(c.shouldAbstain),
      };
    });
  }
  if (rpcKey === "governance:getPrivacyComplianceExportPack") {
    const fallbackPack = {
      regulation: "Indonesia UU PDP No. 27/2022 & PP No. 33/2026",
      effectiveDate: "2027-01-16",
      generatedAtIso: new Date().toISOString(),
      summary: { formsCount: 0, unbundledConsentFormsCount: 0, consentedContactsCount: 0, whatsappChannelsCount: 0, metaCloudChannelsCount: 0, activeAgentsCount: 1, aiRunsThisMonth: 0 },
      ropaRecords: [],
      ropaCsv: "",
      dpiaMarkdown: "",
    };
    if (!wsId) return fallbackPack;
    const raw = await safeGet<any>(`/workspaces/${wsId}/governance/privacy-export`, null);
    if (!raw || typeof raw !== "object") return fallbackPack;
    return { ...fallbackPack, ...toDoc(raw) };
  }
  if ((rpcKey === "notifications:list" || rpcKey === "notifications:listMine") && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/notifications`, [])).map(toDoc);
  }
  if (rpcKey === "notifications:getUnreadCount" && wsId) {
    const r = await safeGet<any>(`/workspaces/${wsId}/notifications/unread-count`, { count: 0 });
    return { count: typeof r === "number" ? r : Number(r?.count ?? 0) };
  }

  // ---------------- Fase 2: Marketing, Creative, Documents, Approvals ----------------
  if (rpcKey === "marketing:listCampaigns" && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/campaigns`, [])).map(toDoc);
  }
  if (rpcKey === "marketing:listMarketingProjects" && wsId) {
    const campaigns = asArray(await safeGet<any>(`/workspaces/${wsId}/campaigns`, [])).map(toDoc);
    return { evergreen: null, campaigns };
  }
  if (rpcKey === "marketing:getCampaignByRoom") return null;
  if (rpcKey === "marketing:listDocs" && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/marketing/docs`, [])).map(toDoc);
  }
  if (rpcKey === "foundations:list" && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/foundations`, [])).map(toDoc);
  }
  if (rpcKey === "foundations:getFoundationCardOverview") {
    return { customerType: "b2c", stages: [] };
  }
  if (rpcKey === "foundations:getFoundationCardsForStageQuery") {
    return { customerType: "b2c", stageId: args.stageId || "positioning", cards: [] };
  }
  if (rpcKey === "foundations:getFoundationsBriefing") {
    return {
      evergreenRoomId: null,
      summary: { liveCount: 0, draftingCount: 0, totalCount: 9, essentialLiveCount: 0, essentialTotalCount: 6 },
      recommendations: [],
      feedsByStage: {},
    };
  }
  if (rpcKey === "growth_checklist:list" && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/checklist`, [])).map(toDoc);
  }
  if (rpcKey === "growth_checklist:getState") {
    const rows = wsId ? asArray(await safeGet<any>(`/workspaces/${wsId}/checklist`, [])).map(toDoc) : [];
    const done = rows.filter((r: any) => Boolean(r.completed || r.done)).length;
    return {
      items: rows,
      completedCount: done,
      totalCount: rows.length,
      progressPct: rows.length > 0 ? Math.round((done / rows.length) * 100) : 0,
    };
  }
  if (rpcKey === "marketing_briefs:list" && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/briefs`, [])).map(toDoc);
  }
  if (rpcKey === "marketing_briefs:getBrief") return null;
  if (rpcKey === "marketing_briefs:getLauncherData" && wsId) {
    const [briefs, templates] = await Promise.all([
      safeGet<any>(`/workspaces/${wsId}/briefs`, []),
      safeGet<any>(`/workspaces/${wsId}/brief-templates`, []),
    ]);
    const list = asArray(briefs).map(toDoc);
    return {
      customerType: "b2c",
      templates: asArray(templates).map(toDoc),
      recentBriefs: list,
      stats: { totalBriefs: list.length, readyCount: 0, draftCount: list.length },
      hasPlaybookContext: false,
    };
  }
  if (rpcKey === "campaign_funnels:listFunnelCampaigns" && wsId) {
    const raw = await safeGet<any>(`/workspaces/${wsId}/campaigns`, []);
    const campaigns = asArray(raw).map((c: any) => {
      const d = toDoc(c);
      return {
        roomId: d.roomId || d._id || makeId("room"),
        campaignId: d._id || null,
        name: d.name || "Untitled Campaign",
        slug: d.slug || "campaign",
        blueprintKey: d.funnelBlueprint || d.blueprintKey || "ig_wa_bridge",
        blueprintLabel: d.blueprintLabel || "IG to WhatsApp",
        status: d.status || "draft",
        readyCards: Number(d.readyCards ?? 0),
        totalCards: Number(d.totalCards ?? 4),
        briefSentCount: Number(d.briefSentCount ?? 0),
        metrics: d.metrics || { leads: 0, wonCount: 0, wonRevenue: 0, visits: 0, clicks: 0, conversionPct: 0 },
        updatedAt: d.updatedAt || d.createdAt || new Date().toISOString(),
      };
    });
    return {
      blueprints: CAMPAIGN_FUNNEL_BLUEPRINTS.map((bp) => ({
        key: bp.key,
        title: bp.title,
        summary: bp.summary,
        popular: Boolean(bp.popular),
        cardCount: bp.stages.reduce((acc, s) => acc + s.cards.length, 0),
      })),
      campaigns,
    };
  }
  if (rpcKey === "campaign_funnels:getAssetCampaignUsage") {
    return { count: 0, campaigns: [] };
  }
  if (rpcKey === "campaign_funnels:getFunnelWorkspace") return null;
  if (rpcKey === "campaign_funnels:listLinkableAssets") return [];
  if (rpcKey === "landing_pages:list" && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/landing-pages`, [])).map(toDoc);
  }
  if ((rpcKey === "landing_pages:getPublic" || rpcKey === "landing_pages:getPublicLandingPageBySlug") && args.slug) {
    const r = await safeGet<any>(`/public/landing/${encodeURIComponent(args.slug)}`, null);
    return r ? toDoc(r) : null;
  }
  if (rpcKey === "social:listPosts" && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/social/posts`, [])).map(toDoc);
  }
  if (rpcKey === "social:listSocialWorkspaceData" && wsId) {
    const [posts, plan, customTemplates, styleReferences] = await Promise.all([
      safeGet<any>(`/workspaces/${wsId}/social/posts`, []),
      safeGet<any>(`/workspaces/${wsId}/social/plan`, null),
      safeGet<any>(`/workspaces/${wsId}/social/custom-templates`, []),
      safeGet<any>(`/workspaces/${wsId}/social/style-references`, []),
    ]);
    return {
      posts: asArray(posts).map(toDoc),
      customTemplates: asArray(customTemplates).map(toDoc),
      styleReferences: asArray(styleReferences).map(toDoc),
      postingPlan: plan ? toDoc(plan) : null,
      workspaceTimezone: plan?.timezone || "Asia/Jakarta",
      reminderRecipientOptions: [],
    };
  }
  if ((rpcKey === "social_review:listLinks" || rpcKey === "social_review:listReviewLinks") && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/social/review-links`, [])).map(toDoc);
  }
  if ((rpcKey === "social_review:getPublicReview" || rpcKey === "social_review:getPublicReviewBoard") && args.token) {
    const r = await safeGet<any>(`/public/calendar-review/${encodeURIComponent(args.token)}`, null);
    return r ? toDoc(r) : null;
  }
  if (rpcKey === "documents:getBrandKit" && wsId) {
    const r = await safeGet<any>(`/workspaces/${wsId}/brand-kit`, null);
    return r ? toDoc(r) : null;
  }
  if ((rpcKey === "documents:listDocuments" || rpcKey === "documents:listBusinessDocuments") && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/documents`, [])).map(toDoc);
  }
  if ((rpcKey === "documents:listApprovals" || rpcKey === "documents:listApprovalQueue") && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/approvals`, [])).map(toDoc);
  }
  if (rpcKey === "action_inbox:getPendingCount" && wsId) {
    const rows = asArray(await safeGet<any>(`/workspaces/${wsId}/approvals`, []));
    const pending = rows.filter((a) => a.status === "pending").length;
    return {
      total: pending,
      salesOpsTotal: pending,
      backOfficeTotal: 0,
      approvals: pending,
      handoffs: 0,
      byKind: {
        human_handoff: 0,
        document_approval: pending,
        automation_proposal: 0,
        stage_suggestion: 0,
        trigger_proposal: 0,
        brain_promotion: 0,
      },
    };
  }
  if (rpcKey === "action_inbox:listPending" && wsId) {
    const rows = asArray(await safeGet<any>(`/workspaces/${wsId}/approvals`, []));
    const items = rows
      .filter((a) => a.status === "pending")
      .map((a) => {
        const d = toDoc(a);
        return {
          ...d,
          sourceKind: d.sourceKind || "document_approval",
          title: d.title || "Approval Request",
          summary: d.summary || "",
          createdAt: d.createdAt || new Date().toISOString(),
        };
      });
    return {
      items,
      counts: {
        total: items.length,
        byKind: {
          human_handoff: 0,
          document_approval: items.length,
          automation_proposal: 0,
          stage_suggestion: 0,
          trigger_proposal: 0,
          brain_promotion: 0,
        },
      },
      myRole: "owner",
    };
  }
  if (rpcKey === "action_inbox:listResolvedHistory" && wsId) {
    const rows = asArray(await safeGet<any>(`/workspaces/${wsId}/approvals`, []));
    const items = rows.filter((a) => a.status !== "pending").map(toDoc);
    return { items, myRole: "owner" };
  }
  if (rpcKey === "strategy_report:getReport") {
    const rep = wsId ? await safeGet<any>(`/workspaces/${wsId}/strategy-report`, null) : null;
    return {
      report: rep ? toDoc(rep) : null,
      foundationStats: { liveCount: 0, draftingCount: 0, totalCount: 9 },
    };
  }
  if (rpcKey === "strategy_sessions:list" && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/strategy-sessions`, [])).map(toDoc);
  }
  if (rpcKey === "strategy_sessions:getSession" || rpcKey === "strategy_sessions:getSessionActivationPreview") return null;
  if (rpcKey === "strategy_sessions:getLauncherData" && wsId) {
    const [sessions, campaigns, templates] = await Promise.all([
      safeGet<any>(`/workspaces/${wsId}/strategy-sessions`, []),
      safeGet<any>(`/workspaces/${wsId}/campaigns`, []),
      safeGet<any>(`/workspaces/${wsId}/strategy-templates`, []),
    ]);
    return {
      templates: asArray(templates).map(toDoc),
      campaigns: asArray(campaigns).map(toDoc),
      recentSessions: asArray(sessions).map(toDoc),
      scheduledDrafts: [],
      customerType: "b2c",
      playbookProgress: { doneCount: 0, totalCount: 9, progressPct: 0, coreDoneCount: 0, coreTotalCount: 6 },
      snapshotAlignment: { totalConflicts: 0, affectedSections: [], hasUnalignedSnapshot: false, sampleConflicts: [] },
    };
  }
  if (rpcKey === "strategy_references:listReferences") {
    if (!wsId) return [];
    return asArray(await safeGet<any>(`/workspaces/${wsId}/strategy-references`, [])).map(toDoc);
  }
  if (rpcKey === "marketing_advisor:listRecommendations" && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/recommendations`, [])).map(toDoc);
  }
  if (rpcKey === "business_scan:getBlueprint" && wsId) {
    const rows = asArray(await safeGet<any>(`/workspaces/${wsId}/blueprints`, []));
    return rows.length > 0 ? toDoc(rows[0]) : null;
  }

  // ---------------- Fase 3: CRM, Capture, Bookings, Chatbots, Tickets, Support ----------------
  if (rpcKey === "crm:listPipelines" && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/crm/pipelines`, [])).map(toDoc);
  }
  if (rpcKey === "crm:listContacts" && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/crm/contacts`, [])).map(toDoc);
  }
  if (rpcKey === "crm:getContact") return null;
  if (rpcKey === "crm:getConversation") {
    if (!args.conversationId) return null;
    const msgs = await safeGet<any>(`/crm/conversations/${args.conversationId}/messages`, []);
    return { _id: args.conversationId, messages: asArray(msgs).map(toDoc) };
  }
  if (rpcKey === "crm:getContact360") {
    if (!args.contactId) return null;
    const r = await safeGet<any>(`/crm/contacts/${args.contactId}/360`, null);
    return r ? toDoc(r) : null;
  }
  if (rpcKey === "crm:listConversations" && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/crm/conversations`, [])).map(toDoc);
  }
  if ((rpcKey === "crm:listQuickReplies" || rpcKey === "crm_inbox_plus:listQuickReplies") && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/crm/quick-replies`, [])).map(toDoc);
  }
  if (rpcKey === "crm_inbox_plus:getInboxAssets") {
    return { catalog: [], forms: [], bookingPages: [] };
  }
  if (rpcKey === "crm_inbox_plus:listStarredMessages") return [];
  if (rpcKey === "crm:listTasks" && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/crm/tasks`, [])).map(toDoc);
  }
  if (rpcKey === "crm:getSettings" && wsId) {
    const r = await safeGet<any>(`/workspaces/${wsId}/crm/settings`, {});
    return {
      defaultCurrency: "IDR",
      campaignCaptureEnabled: true,
      campaignTriggerKeywords: [],
      deviceAlertEnabled: false,
      deviceAlertNumbers: [],
      deviceAlertWaitSeconds: 120,
      deviceAlertCooldownMinutes: 15,
      whatsappReceivingEnabled: true,
      ...toDoc(r),
    };
  }
  // No WhatsApp gateway is connected, so there is nothing to switch on.
  if (rpcKey === "crm:getWhatsappReceivingStatus") return { enabled: false, connected: false };
  if (rpcKey === "crm:listBroadcasts" || rpcKey === "crm:listSequenceEnrollments" || rpcKey === "crm:listTemplates" || rpcKey === "crm:listWorkspaceTags" || rpcKey === "crm:listInteractivePresets") {
    return [];
  }
  if (rpcKey === "crm:previewBroadcastSend") {
    return { recipientCount: 0, estimatedDurationSeconds: 0, excludedOptOutCount: 0, missingPhoneCount: 0, recipients: [] };
  }
  if (rpcKey === "crm:listStageSuggestions" && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/crm/stage-suggestions`, [])).map(toDoc);
  }
  if ((rpcKey === "crm:listCatalog" || rpcKey === "crm:listCatalogItems") && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/crm/catalog`, [])).map(toDoc);
  }
  if ((rpcKey === "crm_companies:list" || rpcKey === "crm_companies:listCompanies") && wsId) {
    const companies = asArray(await safeGet<any>(`/workspaces/${wsId}/crm/companies`, [])).map(toDoc);
    return {
      companies,
      totalCount: companies.length,
      unlinkedCount: 0,
      duplicateGroups: [],
      currency: "IDR",
    };
  }
  if (rpcKey === "crm_companies:getCompany360") {
    if (!args.companyId) return null;
    const r = await safeGet<any>(`/crm/companies/${args.companyId}/360`, null);
    return r ? toDoc(r) : null;
  }
  if (rpcKey === "crm_intake:listRotatorLinks" && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/crm/rotators`, [])).map(toDoc);
  }
  if (rpcKey === "crm_intake:listLeadForms" && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/crm/forms`, [])).map(toDoc);
  }
  if (rpcKey === "crm_intake:listFormSessions") {
    if (!args.formId) return [];
    return asArray(await safeGet<any>(`/crm/forms/${args.formId}/sessions`, [])).map(toDoc);
  }
  if (rpcKey === "crm_intake:getPublicLeadFormsBySlugs") return [];
  if (rpcKey === "crm_intake:getPublicLeadForm" && args.slug) {
    const r = await safeGet<any>(`/public/forms/${encodeURIComponent(args.slug)}`, null);
    return r ? toDoc(r) : null;
  }
  if ((rpcKey === "crm_intake:getPublicRotator" || rpcKey === "crm_intake:getPublicRotatorLink") && args.slug) {
    const r = await safeGet<any>(`/public/rotator/${encodeURIComponent(args.slug)}`, null);
    return r ? toDoc(r) : null;
  }
  if (rpcKey === "crm_bookings:listBookingPages" && wsId) {
    const pages = asArray(await safeGet<any>(`/workspaces/${wsId}/crm/booking-pages`, []));
    return { pages: pages.map(toDoc), googleConnected: false };
  }
  if (rpcKey === "crm_bookings:listBookings" && wsId) {
    const bookings = asArray(await safeGet<any>(`/workspaces/${wsId}/crm/bookings`, []));
    return { bookings: bookings.map(toDoc), googleConnected: false };
  }
  if (rpcKey === "crm_bookings:listCalendarSlots" && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/crm/calendar-slots`, [])).map(toDoc);
  }
  if (rpcKey === "crm_bookings:getPublicBookingPage" && args.slug) {
    const r = await safeGet<any>(`/public/booking/${encodeURIComponent(args.slug)}`, null);
    return r ? toDoc(r) : null;
  }
  if (rpcKey === "chatbots:listChatbots" && wsId) {
    return asArray(await safeGet<any>(`/workspaces/${wsId}/crm/chatbots`, [])).map(toDoc);
  }
  if (rpcKey === "chatbots:listChatbotSessions") {
    if (!args.chatbotId) return [];
    return asArray(await safeGet<any>(`/crm/chatbots/${args.chatbotId}/sessions`, [])).map(toDoc);
  }
  if (rpcKey === "chatbots:getPublicChatbotSession") return null;
  if (rpcKey === "chatbots:getPublicChatbot" && args.slug) {
    const r = await safeGet<any>(`/public/chatbot/${encodeURIComponent(args.slug)}`, null);
    return r ? toDoc(r) : null;
  }
  if (rpcKey === "crm_tickets:listTickets" && wsId) {
    const r = await safeGet<any>(`/workspaces/${wsId}/crm/tickets`, { stages: [], tickets: [] });
    return asArray(r, "tickets").map(toDoc);
  }
  if (rpcKey === "crm_tickets:getOpenTicketsByContact") return [];
  if (rpcKey === "crm_tickets:getTicket") return null;
  if (rpcKey === "support_feedback:getDoc" || rpcKey === "support_feedback:get" || rpcKey === "support_feedback:getMyDocument") {
    const r = await safeGet<any>("/support/feedback", { doc: { content: "", entry_count: 0 }, archives: [] });
    const d = r?.doc ? toDoc(r.doc) : { content: "", entryCount: 0 };
    return { content: d.content || "", entryCount: d.entryCount || 0, attachments: [], updatedAt: Date.now(), isDefault: true, ...d };
  }
  if (rpcKey === "support_feedback:listArchives" || rpcKey === "support_feedback:listMyArchives") {
    const r = await safeGet<any>("/support/feedback", { archives: [] });
    return asArray(r, "archives").map(toDoc);
  }

  // ---------------- Fase 4 & 5 UI Parity Defaults (Reactive Local Store) ----------------
  if (rpcKey === "agents:list" || rpcKey === "agents:listByProjectRoom") {
    if (!wsId) return [];
    if (!isLocalToken(getToken())) {
      try {
        const rows = await fastapiFetch<any[]>(`/workspaces/${wsId}/agents`);
        if (Array.isArray(rows)) return rows.map((a) => normalizeAgent(a, wsId));
      } catch (err) {
        if (!isFallbackEligibleError(err)) throw err;
      }
    }
    return listWorkspaceAgents(wsId);
  }
  if (rpcKey === "agents:get") {
    if (args.agentId && !isLocalToken(getToken())) {
      try {
        const row = await fastapiFetch<any>(`/agents/${encodeURIComponent(String(args.agentId))}`);
        if (row) return normalizeAgent(row, row.workspaceId || wsId);
      } catch (err) {
        if (!isFallbackEligibleError(err)) throw err;
      }
    }
    if (args.agentId) {
      return findAgentById(String(args.agentId), wsId);
    }
    return wsId ? defaultGiaAgent(wsId) : defaultGiaAgent("workspace");
  }
  if (rpcKey === "agents:listVersions") return [];
  if (rpcKey === "handoffs:exportAgentBlueprint") {
    return { agentName: "GIA", bundleJson: "{}", markdownSummary: "" };
  }
  if (rpcKey === "agent_files:getAgentDoc") return null;
  if (rpcKey === "agents:getIntegrationAccessSummary") {
    return { grantedSlugs: [], totalAvailable: 0, connectedCount: 0 };
  }
  if (rpcKey === "agents:getJobDescriptionSummary") {
    return {
      triggers: [],
      connectedChannels: [],
      connectedChatbots: [],
      activeChannels: [],
      accessItems: [
        {
          kind: "knowledge_base",
          key: "knowledge_base",
          label: "Knowledge Base",
          access: "read",
          accessLabel: "Read only, 0 docs",
        },
      ],
      manager: null,
      workspaceMembers: [],
      companyRulesCount: 0,
      companyRulesPreview: [],
      agentDocsCount: 0,
      companyDocsCount: 0,
      docsPreview: [],
      health: {
        evalPassed: 0,
        evalTotal: 0,
        accuracyPercent: null,
        autoFixes7d: 0,
        pendingReviewCount: 0,
        latestImprovementAt: null,
      },
    };
  }
  if (rpcKey === "agent_analytics:getAnalytics") {
    return {
      agentId: args.agentId || `gia_${wsId}`,
      name: "GIA",
      model: "lite",
      maxRunsPerDay: 100,
      runsToday: 0,
      totalRuns14d: 0,
      totalRunsAllTime: 0,
      earliestDay: null,
      dailySeries: [],
      channels: { testChat: 0, suites: 0, whatsapp: 0 },
      capabilities: { integrationsCount: 0, channelsCount: 0, triggersCount: 0, activeTriggersCount: 0 },
      estimatedTotalTokens: 0,
      estimatedCostUsd: 0,
      successRate: 100,
      totalReplies: 0,
      totalErrors: 0,
      checks: { total: 0, passed: 0, failed: 0, accuracyRate: null },
      governance: { total: 0, allowed: 0, blocked: 0, toolBreakdown: [] },
    };
  }
  if (rpcKey === "agent_files:listFiles") {
    if (!wsId) return { workspaceId: "", canEdit: true, companyDocs: [], agentDocs: [], producedItems: [] };
    const [companyDocs, agentDocs] = await Promise.all([
      safeGet<any>(`/workspaces/${wsId}/knowledge/docs`, []),
      args.agentId ? safeGet<any>(`/workspaces/${wsId}/agents/${args.agentId}/docs`, []) : Promise.resolve([]),
    ]);
    return {
      workspaceId: wsId,
      canEdit: true,
      companyDocs: asArray(companyDocs).map(toDoc),
      agentDocs: asArray(agentDocs).map(toDoc),
      producedItems: [],
    };
  }
  if (rpcKey === "onboarding:getState") {
    return getLocalKv(`onboarding:${wsId}`, {
      completed: true,
      dismissed: true,
      currentStep: 0,
      steps: [],
      tourActive: false,
      tourCompleted: true,
      tourSeq: 0,
      hasCompletedOnboarding: true,
      phase: "done",
    });
  }
  if (rpcKey === "assistant:getSetupStatus") {
    return { completed: true, missingItems: [], step: "done" };
  }
  if (rpcKey === "billing:get") {
    return {
      plan: "pro",
      interval: "monthly",
      cancelAtPeriodEnd: false,
      source: "self",
      role: "owner",
      usage: {
        agents: wsId ? Math.max(0, listWorkspaceAgents(wsId).length - 1) : 0,
        members: 1,
        knowledgeDocs: 0,
        messagesPerMonth: 0,
      },
    };
  }
  if (rpcKey === "billing:getBillingProfile") {
    return { billingCompanyName: "", billingEmail: "", billingTaxId: "", billingAddress: "" };
  }
  if (rpcKey === "workforce_advisor:listBriefing") {
    return { totalOpen: 0, allHealthy: true, openItems: [], items: [], summary: "", generatedAt: Date.now() };
  }
  if (rpcKey === "rooms:list" || rpcKey === "projects:list") {
    if (!wsId) return [];
    if (!isLocalToken(getToken())) {
      try {
        const rows = await fastapiFetch<any[]>(`/workspaces/${wsId}/rooms`);
        if (Array.isArray(rows)) return rows;
      } catch (err) {
        if (!isFallbackEligibleError(err)) throw err;
      }
    }
    return getLocalList(`rooms:${wsId}`);
  }
  if (rpcKey === "rooms:get" && args.roomId) {
    if (!isLocalToken(getToken())) {
      try {
        const room = await fastapiFetch<any>(`/rooms/${encodeURIComponent(String(args.roomId))}`);
        if (room) return room;
      } catch (err) {
        if (!isFallbackEligibleError(err)) throw err;
      }
    }
    const found =
      getLocalList(`rooms:${wsId}`).find((r) => r._id === args.roomId) ||
      getLocalKv(`room_obj:${args.roomId}`, null);
    const base = found || defaultRoomObj(String(args.roomId), wsId || "ws", "Workspace Co-Pilot", "app");
    const roomWs = base.workspaceId || wsId || "ws";
    return {
      ...base,
      participants: listWorkspaceAgents(roomWs),
      participantUserIds: Array.isArray(base.participantUserIds) ? base.participantUserIds : [],
    };
  }
  if (rpcKey === "projects:listThreads") {
    if (args.roomId && !isLocalToken(getToken())) {
      try {
        const rows = await fastapiFetch<any[]>(`/rooms/${encodeURIComponent(String(args.roomId))}/threads`);
        if (Array.isArray(rows)) return rows;
      } catch (err) {
        if (!isFallbackEligibleError(err)) throw err;
      }
    }
    const key = `threads:${args.roomId || wsId}`;
    return getLocalList(key);
  }
  if (rpcKey === "projects:listCanvasItems" || rpcKey === "projects:listDocs" || rpcKey === "project_board:listBlocks" || rpcKey === "projects:listPromotionsByRoom") {
    return [];
  }
  if (rpcKey === "projects:getDoc" || rpcKey === "facilitator:getPhoneSession") {
    return null;
  }
  if (rpcKey === "room_brain:listRoomAuditMessages") return [];
  if (rpcKey === "telemetry:getWorkspaceBillingProtectionSummary") {
    return {
      month: new Date().toISOString().slice(0, 7),
      plan: "pro",
      creditWeights: { lite: 1, pro: 3, image: 5, voice: 2 },
      proRunsUsed: 0,
      proRunCap: 250,
      liteRunsUsed: 0,
      softCapFallbacks: 0,
      metaPassThrough: { freeMessages: 0, paidMessages: 0, metaCostCents: 0, markupCents: 0 },
    };
  }
  if (rpcKey === "plg:getReferralStatus") {
    return {
      wonDealsCount: 0,
      wonDealsTarget: 1,
      bookingsCount: 0,
      bookingsTarget: 1,
      unlocked: false,
      referralCode: String(wsId),
      bonusPerReferral: 500,
      referralsAwarded: 0,
      totalBonusCreditsEarned: 0,
    };
  }
  if (rpcKey === "facilitator:getDesktopLinkState") {
    return { facilitatorMode: false, token: null, hasUnread: false, latestBriefAt: null };
  }
  if (rpcKey === "test_chat:listSessions") {
    if (args.agentId && !isLocalToken(getToken())) {
      try {
        const rows = await fastapiFetch<any[]>(`/agents/${encodeURIComponent(String(args.agentId))}/test-sessions`);
        if (Array.isArray(rows)) return rows;
      } catch (err) {
        if (!isFallbackEligibleError(err)) throw err;
      }
    }
    return getLocalList(`test_sessions:${args.agentId || "gia"}`).map((s: any) => ({
      ...s,
      lastMessageAt: s.lastMessageAt || new Date(Number(s.updatedAt || s._creationTime || Date.now())).toISOString(),
      messageCount: Number(s.messageCount ?? 0),
    }));
  }
  if (rpcKey === "test_chat:listMessages") {
    if (args.sessionId && !isLocalToken(getToken())) {
      try {
        const rows = await fastapiFetch<any[]>(`/test-sessions/${encodeURIComponent(String(args.sessionId))}/messages`);
        if (Array.isArray(rows)) return rows;
      } catch (err) {
        if (!isFallbackEligibleError(err)) throw err;
      }
    }
    return args.sessionId ? getLocalList(`test_messages:${args.sessionId}`) : [];
  }
  if (rpcKey === "triggers:listByAgent" || rpcKey === "triggers:listRunsByTrigger" || rpcKey === "crm_automations:list" || rpcKey === "crm_automations:listRuns") {
    return [];
  }
  if (rpcKey === "whatsapp_insights:listChatReports" || rpcKey === "auto_improve:listImprovements" || rpcKey === "handoffs:listTargetWorkspaces") {
    return [];
  }
  if (rpcKey === "room_brain:getRoomBrain") {
    return {
      docCount: 0,
      docs: [],
      memories: [],
      supersededMemories: [],
      pendingRuleProposals: [],
      customFolders: [],
      roomKnowledgeMarkdown: "",
      roomBriefMarkdown: "",
      isolationMode: "shared",
      ownerType: "internal",
    };
  }
  if (rpcKey === "meeting:getState") {
    return { meeting: null, blocks: [], messages: [], threads: [], views: [], vault: [] };
  }
  if (rpcKey === "meeting:list" || rpcKey === "meeting:listMeetings") {
    return wsId ? getLocalList(`meetings:${wsId}`) : [];
  }
  if (rpcKey === "back_office:getBackOfficeOverview") {
    const contacts = wsId ? await safeGet<any[]>(`/workspaces/${wsId}/crm/contacts`, []) : [];
    const wonDeals = (contacts || [])
      .filter((c: any) => c.stage_id === "won" || c.won_at)
      .map((c: any) => ({
        _id: c.id,
        name: c.name,
        company: c.company || undefined,
        dealValue: Number(c.deal_value || 0),
        currency: c.currency || "IDR",
        alreadySynced: false,
      }));
    return {
      myRole: "owner",
      defaultCurrency: "IDR",
      connectors: [],
      wonDeals,
      syncLogs: [],
    };
  }
  if (rpcKey === "channels:listWorkspaceChannels") {
    if (wsId && !isLocalToken(getToken())) {
      try {
        const res = await fastapiFetch<any>(`/workspaces/${wsId}/channels`);
        if (res && Array.isArray(res.channels)) return res;
      } catch (err) {
        if (!isFallbackEligibleError(err)) throw err;
      }
    }
    const channels = wsId ? getLocalList(`channels:${wsId}`) : [];
    return {
      myRole: "owner",
      channels,
      agents: wsId ? listWorkspaceAgents(wsId) : [],
      maxChannels: 4,
      usedCount: channels.length,
    };
  }
  if (rpcKey === "channels:getAgentChannelsView") {
    return { myRole: "owner", workspaceChannels: [], chatbotWidgets: [], dedicatedChannel: null };
  }
  if (rpcKey === "channels:getChannel") return null;
  if (rpcKey === "channels:listChannelGroups") return [];
  if (rpcKey === "whatsapp_insights:previewChatReportRange") {
    return {
      startDate: args.startDate || "",
      endDate: args.endDate || "",
      conversationCount: 0,
      messageCount: 0,
      excludedCampaignCount: 0,
      truncated: false,
      excludedInternalChannel: false,
    };
  }
  if (rpcKey === "channels:getWhatsApp") {
    return { enabled: false, connected: false, status: "disconnected" };
  }
  if (rpcKey === "connections:list") return [];
  if (rpcKey === "triggers:list") return [];
  if (rpcKey === "demo_mode:getStatus" || rpcKey === "demo_mode:getWorkspaceDemoStatus") {
    return {
      active: false,
      hasDemoData: false,
      totalDemoRecords: 0,
      areas: {},
      details: { contacts: 0, conversations: 0, tickets: 0, bookings: 0, campaigns: 0, landingPages: 0, socialPosts: 0, documents: 0, projectRooms: 0, meetingRooms: 0, knowledgeDocs: 0, sops: 0, companyRules: 0 },
    };
  }
  if (rpcKey === "area_sample_data:getAreaSampleStatus") {
    const z = () => ({ total: 0, demo: 0 });
    const keys = ["inbox","contacts","pipeline","bookings","catalog","automations","campaigns","links","forms","chatbots","broadcasts","landing","social","calendar","documents","foundations","briefs","approvals","tickets"];
    const areas: Record<string, any> = {};
    for (const k of keys) areas[k] = z();
    return { areas, totalDemo: 0, hasSampleData: false };
  }
  if (rpcKey === "marketing_advisor:listBriefing") {
    return { openItems: [], items: [], allHealthy: true, needsInitialScan: false, lastCheckedAt: Date.now() };
  }
  if (rpcKey === "crm:getAttributionSummary" || rpcKey === "marketing:getAttributionSummary" || rpcKey === "crm:getRevenueAttributionSummary") {
    return { currency: "IDR", bySource: [], broadcastRoi: [], totalWonDeals: 0, totalWonValue: 0 };
  }
  if (rpcKey === "landing_pages:listLandingPageWorkspaceData") {
    if (!wsId) return null;
    const [pages, campaigns, forms, rotators, chatbots, bookingPages, brandKit, ws] = await Promise.all([
      safeGet<any[]>(`/workspaces/${wsId}/landing-pages`, []),
      safeGet<any[]>(`/workspaces/${wsId}/campaigns`, []),
      safeGet<any[]>(`/workspaces/${wsId}/crm/forms`, []),
      safeGet<any[]>(`/workspaces/${wsId}/crm/rotators`, []),
      safeGet<any[]>(`/workspaces/${wsId}/crm/chatbots`, []),
      safeGet<any[]>(`/workspaces/${wsId}/crm/booking-pages`, []),
      safeGet<any>(`/workspaces/${wsId}/brand-kit`, null),
      safeGet<any>(`/workspaces/${wsId}`, null),
    ]);
    const m = (x: any) => (Array.isArray(x) ? x.map(toDoc) : []);
    return {
      pages: m(pages),
      campaigns: m(campaigns),
      forms: m(forms),
      whatsappLinks: m(rotators),
      chatbots: m(chatbots),
      bookingPages: m(bookingPages),
      brandKit: brandKit ? toDoc(brandKit) : null,
      officialBusinessName: "",
      workspaceName: ws?.name || "",
      foundationSummary: "",
    };
  }
  if (rpcKey === "projects:listImportableCanvasHtmlDrafts") return [];
  if (rpcKey === "meeting:getWorkspaceDirectory") {
    return { members: [], humans: [], agents: wsId ? listWorkspaceAgents(wsId) : [], rooms: wsId ? getLocalList(`rooms:${wsId}`) : [] };
  }
  if (rpcKey === "rooms:listMessages") {
    if (args.roomId && !isLocalToken(getToken())) {
      try {
        const q = args.threadId ? `?thread_id=${encodeURIComponent(String(args.threadId))}` : "";
        const rows = await fastapiFetch<any[]>(`/rooms/${encodeURIComponent(String(args.roomId))}/messages${q}`);
        if (Array.isArray(rows)) return rows.map(normalizeRoomMessage);
      } catch (err) {
        if (!isFallbackEligibleError(err)) throw err;
      }
    }
    return getLocalList(`messages:${args.threadId || args.roomId}`).map(normalizeRoomMessage);
  }
  if (rpcKey === "auto_improve:getSettings") return { enabled: false, autoApprove: false };
  if (rpcKey === "auto_improve:getSignalSummary") return { totalSignals: 0, flagged: 0, resolved: 0 };
  if (rpcKey === "crm_inbox_plus:getSummary") return { unread: 0, open: 0, needsHuman: 0 };

  // ---------------- Universal Safe Fallback (never stuck undefined) ----------------
  const fnName = rpcKey.split(":")[1] || rpcKey;
  if (/^(list|search|getAll|fetch)/i.test(fnName)) return [];
  if (/count$/i.test(fnName)) return 0;
  if (/(settings|status|overview|summary|analytics|config|defaults|profile|state)$/i.test(fnName)) {
    return {};
  }
  return null;
}

export async function dispatchMutation(rpcKey: string, args: Record<string, any> = {}): Promise<any> {
  const wsId = args.workspaceId || "";

  const overridden = await dispatchOverride(rpcKey, args);
  if (overridden !== UNHANDLED) {
    notify();
    return overridden;
  }

  // ---------------- Platform Super Admin & Builder Gaps ----------------
  const adminMut = await dispatchSaasAdminMutation(rpcKey, args);
  if (adminMut !== UNHANDLED) {
    notify();
    return adminMut;
  }

  // ---------------- Local Fallback Mode (when backend lacks v2 API) ----------------
  if (isLocalToken(getToken())) {
    const localRes = dispatchLocalFallbackMutation(rpcKey, args);
    if (localRes !== UNHANDLED) {
      notify();
      return localRes;
    }
  } else {
    // ---------------- FastAPI Fase 1, 2, 3 Bridges ----------------
    try {
      const f1 = await dispatchFase1Mutation(rpcKey, args);
      if (f1 !== UNHANDLED) {
        notify();
        return f1;
      }
      const f2 = await dispatchFase2Mutation(rpcKey, args);
      if (f2 !== UNHANDLED) {
        notify();
        return f2;
      }
      const f3 = await dispatchFase3Mutation(rpcKey, args);
      if (f3 !== UNHANDLED) {
        notify();
        return f3;
      }
      const f4 = await dispatchFase4Mutation(rpcKey, args);
      if (f4 !== UNHANDLED) {
        notify();
        return f4;
      }
    } catch (err) {
      if (isFallbackEligibleError(err)) {
        const localRes = dispatchLocalFallbackMutation(rpcKey, args);
        if (localRes !== UNHANDLED) {
          notify();
          return localRes;
        }
      }
      throw err;
    }
  }

  // ---------------- Fase 4 & 5 Local Reactive Mutations ----------------
  if (rpcKey === "agents:saveDraft" && args.agentId) {
    const a = findAgentById(String(args.agentId), wsId);
    const targetWs = a.workspaceId || wsId;
    const list = listWorkspaceAgents(targetWs);
    const idx = list.findIndex((x) => x._id === args.agentId);
    const patch = args.config && typeof args.config === "object" ? args.config : args;
    const updated = normalizeAgent({ ...a, ...patch, updatedAt: new Date().toISOString() }, targetWs);
    if (idx >= 0) list[idx] = updated;
    else list.push(updated);
    setLocalList(`agents:${targetWs}`, list);
    notify();
    return true;
  }
  if (rpcKey === "agents:setEnabled" && args.agentId) {
    const a = findAgentById(String(args.agentId), wsId);
    const targetWs = a.workspaceId || wsId;
    const list = listWorkspaceAgents(targetWs);
    const idx = list.findIndex((x) => x._id === args.agentId);
    const updated = normalizeAgent({ ...a, enabled: Boolean(args.enabled), updatedAt: new Date().toISOString() }, targetWs);
    if (idx >= 0) list[idx] = updated;
    else list.push(updated);
    setLocalList(`agents:${targetWs}`, list);
    notify();
    return true;
  }
  if (rpcKey === "agents:rename" && args.agentId) {
    const a = findAgentById(String(args.agentId), wsId);
    const targetWs = a.workspaceId || wsId;
    const list = listWorkspaceAgents(targetWs);
    const idx = list.findIndex((x) => x._id === args.agentId);
    const updated = normalizeAgent({ ...a, name: String(args.name || a.name), updatedAt: new Date().toISOString() }, targetWs);
    if (idx >= 0) list[idx] = updated;
    else list.push(updated);
    setLocalList(`agents:${targetWs}`, list);
    notify();
    return true;
  }
  if (rpcKey === "agents:remove" && args.agentId) {
    const a = findAgentById(String(args.agentId), wsId);
    const targetWs = a.workspaceId || wsId;
    const list = listWorkspaceAgents(targetWs).filter((x) => x._id !== args.agentId);
    setLocalList(`agents:${targetWs}`, list);
    notify();
    return true;
  }
  if (rpcKey === "rooms:update" && args.roomId && wsId) {
    const list = getLocalList(`rooms:${wsId}`);
    const idx = list.findIndex((r) => r._id === args.roomId);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...(args.name ? { name: args.name } : {}), ...(args.description !== undefined ? { description: args.description } : {}), updatedAt: new Date().toISOString() };
      setLocalList(`rooms:${wsId}`, list);
      setLocalKv(`room_obj:${args.roomId}`, list[idx]);
    }
    notify();
    return true;
  }
  if (rpcKey === "rooms:setArchived" && args.roomId) {
    const existing = getLocalKv<any>(`room_obj:${args.roomId}`, null);
    const targetWs = existing?.workspaceId || wsId;
    if (targetWs) {
      const list = getLocalList(`rooms:${targetWs}`);
      const idx = list.findIndex((r) => r._id === args.roomId);
      const nextStatus = args.archived ? "archived" : "active";
      if (idx >= 0) {
        list[idx] = { ...list[idx], status: nextStatus };
        setLocalList(`rooms:${targetWs}`, list);
        setLocalKv(`room_obj:${args.roomId}`, list[idx]);
      }
    }
    notify();
    return true;
  }
  if (rpcKey === "rooms:remove" && args.roomId) {
    const existing = getLocalKv<any>(`room_obj:${args.roomId}`, null);
    const targetWs = existing?.workspaceId || wsId;
    if (targetWs) {
      setLocalList(`rooms:${targetWs}`, getLocalList(`rooms:${targetWs}`).filter((r) => r._id !== args.roomId));
    }
    notify();
    return true;
  }
  if (rpcKey === "rooms:clearMessages") {
    setLocalList(`messages:${args.threadId || args.roomId}`, []);
    notify();
    return true;
  }
  if (rpcKey === "projects:createThread" && args.roomId) {
    const key = `threads:${args.roomId}`;
    const list = getLocalList(key);
    const id = makeId("thr");
    list.unshift({
      _id: id,
      _creationTime: Date.now(),
      roomId: args.roomId,
      title: String(args.title || "New Thread"),
      areaKey: args.areaKey || "general",
      status: "active",
      createdAt: new Date().toISOString(),
    });
    setLocalList(key, list);
    notify();
    return id;
  }
  if (rpcKey === "projects:renameThread" && args.threadId) {
    const key = `threads:${args.roomId || wsId}`;
    const list = getLocalList(key);
    const idx = list.findIndex((t) => t._id === args.threadId);
    if (idx >= 0) {
      list[idx] = { ...list[idx], title: String(args.title || list[idx].title) };
      setLocalList(key, list);
    }
    notify();
    return true;
  }
  if (rpcKey === "projects:deleteThread" && args.threadId) {
    const key = `threads:${args.roomId || wsId}`;
    setLocalList(key, getLocalList(key).filter((t) => t._id !== args.threadId));
    notify();
    return true;
  }
  if (rpcKey === "channels:createWorkspaceWhatsAppChannel" && wsId) {
    const list = getLocalList(`channels:${wsId}`);
    const id = makeId("wa_ch");
    list.push({
      _id: id,
      _creationTime: Date.now(),
      workspaceId: wsId,
      scope: "workspace",
      label: String(args.label || "WhatsApp Line"),
      phoneNumber: args.phoneNumber || "",
      status: "disconnected",
      isPrimary: list.length === 0,
      channelRole: args.channelRole || "sales",
      routingMode: args.routingMode || "team",
      createdAt: new Date().toISOString(),
    });
    setLocalList(`channels:${wsId}`, list);
    notify();
    return id;
  }
  if (rpcKey === "channels:removeChannel" && args.channelId) {
    if (wsId) {
      setLocalList(`channels:${wsId}`, getLocalList(`channels:${wsId}`).filter((c) => c._id !== args.channelId));
    }
    notify();
    return true;
  }
  if (rpcKey === "test_chat:deleteSession" && args.sessionId) {
    const key = `test_sessions:${args.agentId || "gia"}`;
    setLocalList(key, getLocalList(key).filter((s) => s._id !== args.sessionId));
    setLocalList(`test_messages:${args.sessionId}`, []);
    notify();
    return true;
  }
  if (rpcKey === "test_chat:deleteSessions") {
    const key = `test_sessions:${args.agentId || "gia"}`;
    const ids = new Set(Array.isArray(args.sessionIds) ? args.sessionIds : []);
    setLocalList(key, getLocalList(key).filter((s) => !ids.has(s._id)));
    notify();
    return true;
  }
  if (rpcKey === "agents:ensureGia" && wsId) {
    return `gia_${wsId}`;
  }
  if (rpcKey === "agents:createFromBlueprint" && wsId) {
    const list = getLocalList(`agents:${wsId}`);
    const id = makeId("agent");
    list.push({
      _id: id,
      _creationTime: Date.now(),
      workspaceId: wsId,
      name: args.name || "Specialist Agent",
      role: args.role || "Assistant",
      roleTitle: args.roleTitle || args.role || "Assistant",
      description: args.description || "",
      systemRole: undefined,
      color: args.color || "blue",
      enabled: true,
      isGia: false,
      config: args.config || { instructions: args.instructions || "", model: "lite", skills: [], integrations: [], duties: [] },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    setLocalList(`agents:${wsId}`, list);
    notify();
    return id;
  }
  if (rpcKey === "rooms:ensureAppRoom" && wsId) {
    const id = `app_${wsId}_${args.areaKey || "office"}`;
    const room = defaultRoomObj(id, wsId, "Workspace Co-Pilot", "app", args.areaKey);
    setLocalKv(`room_obj:${id}`, room);
    return id;
  }
  if (rpcKey === "rooms:ensureMeetingRoom" && wsId) {
    const id = `meeting_${wsId}`;
    const room = defaultRoomObj(id, wsId, "Meeting Room", "meeting");
    setLocalKv(`room_obj:${id}`, room);
    return id;
  }
  if (rpcKey === "projects:ensureMajorAreaThread" && args.roomId) {
    const key = `threads:${args.roomId}`;
    const existing = getLocalList(key);
    const found = existing.find((t) => t.areaKey === args.areaKey);
    if (found) return found._id;
    const id = makeId("thr");
    existing.unshift({
      _id: id,
      _creationTime: Date.now(),
      roomId: args.roomId,
      title: args.title || "Main Thread",
      areaKey: args.areaKey || "general",
      createdAt: new Date().toISOString(),
    });
    setLocalList(key, existing);
    notify();
    return id;
  }
  if (rpcKey === "test_chat:send") {
    const agentId = String(args.agentId || "gia");
    const text = String(args.content ?? "");
    const now = Date.now();
    let sid = args.sessionId ? String(args.sessionId) : "";
    const sessions = getLocalList(`test_sessions:${agentId}`);
    if (!sid) {
      sid = makeId("tsess");
      sessions.unshift({
        _id: sid,
        _creationTime: now,
        agentId,
        title: text.slice(0, 48) || "Test chat",
        lastMessageAt: new Date(now).toISOString(),
        messageCount: 2,
        updatedAt: now,
      });
      setLocalList(`test_sessions:${agentId}`, sessions);
    } else {
      const idx = sessions.findIndex((s: any) => s._id === sid);
      if (idx >= 0) {
        sessions[idx] = {
          ...sessions[idx],
          lastMessageAt: new Date(now).toISOString(),
          messageCount: Number(sessions[idx].messageCount ?? 0) + 2,
          updatedAt: now,
        };
        setLocalList(`test_sessions:${agentId}`, sessions);
      }
    }
    const msgs = getLocalList(`test_messages:${sid}`);
    msgs.push({
      _id: makeId("tmsg"),
      _creationTime: now,
      sessionId: sid,
      role: "user",
      content: text,
      status: "done",
    });
    msgs.push({
      _id: makeId("tmsg"),
      _creationTime: now + 1,
      sessionId: sid,
      role: "assistant",
      content: "Noted. Backend logic for live AI replies is not connected yet in this build.",
      status: "done",
    });
    setLocalList(`test_messages:${sid}`, msgs);
    notify();
    return sid;
  }
  if (rpcKey === "rooms:send" || rpcKey === "rooms:sendMessage") {
    const key = `messages:${args.threadId || args.roomId}`;
    const list = getLocalList(key);
    const text = String(args.content ?? args.text ?? args.message ?? "");
    const now = Date.now();
    list.push({
      _id: makeId("msg"),
      _creationTime: now,
      roomId: args.roomId,
      threadId: args.threadId,
      senderType: "user",
      senderName: "You",
      senderUserId: "me",
      content: text,
      status: "done",
      createdAt: new Date(now).toISOString(),
    });
    list.push({
      _id: makeId("msg"),
      _creationTime: now + 1,
      roomId: args.roomId,
      threadId: args.threadId,
      senderType: "agent",
      senderName: "GIA",
      senderColor: "teal",
      content: "Noted. Backend logic for GIA replies is not connected yet in this build.",
      status: "done",
      createdAt: new Date(now + 1).toISOString(),
    });
    setLocalList(key, list);
    notify();
    return null;
  }
  if (rpcKey === "rooms:create" && wsId) {
    const list = getLocalList(`rooms:${wsId}`);
    const id = makeId("room");
    const room = {
      ...defaultRoomObj(id, wsId, args.name || "New Project", args.kind || "project"),
      description: args.description || "",
      ownerType: args.ownerType || "client",
      department: args.department || undefined,
      clientName: args.clientName || undefined,
      participantAgentIds: Array.isArray(args.participantAgentIds) ? args.participantAgentIds : [`gia_${wsId}`],
    };
    list.unshift(room);
    setLocalList(`rooms:${wsId}`, list);
    setLocalKv(`room_obj:${id}`, room);
    notify();
    return id;
  }
  if (rpcKey === "onboarding:complete" || rpcKey === "onboarding:dismiss" || rpcKey === "onboarding:skipTour") {
    setLocalKv(`onboarding:${wsId}`, {
      completed: true,
      dismissed: true,
      tourActive: false,
      tourCompleted: true,
      hasCompletedOnboarding: true,
      phase: "done",
    });
    notify();
    return true;
  }
  if (rpcKey === "meeting:heartbeat") {
    return { ok: true };
  }

  const serverRes = await dispatchServerMutation(rpcKey, args);
  if (serverRes !== UNHANDLED) return serverRes;
  if (!isLocalToken(getToken()) && !isBackgroundCall(rpcKey)) {
    throw new NotAvailableError();
  }
  notify();
  return null;
}

export async function dispatchAction(rpcKey: string, args: Record<string, any> = {}): Promise<any> {
  return dispatchMutation(rpcKey, args);
}
