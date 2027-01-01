/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  DEFAULT_ENABLED_MODULES,
  DEFAULT_ENABLED_TABS,
} from "../convex-shared/lib/workspace_settings.ts";
import { CAMPAIGN_FUNNEL_BLUEPRINTS } from "../convex-shared/lib/campaign_funnel.ts";
import {
  LOCAL_TOKEN_PREFIX,
  getLocalKv,
  getLocalList,
  getToken,
  makeId,
  setLocalKv,
  setLocalList,
} from "./store.ts";
import { UNHANDLED, toDoc } from "./rpc-helpers.ts";

const LOCAL_USERS_KEY = "local_auth_users";
const LOCAL_CURRENT_USER_KEY = "local_auth_current_user";
const LOCAL_WORKSPACES_KEY = "local_workspaces";

export interface LocalUser {
  id: string;
  _id?: string;
  name: string;
  display_name: string;
  email: string;
  password?: string;
  image?: string | null;
  created_at: string;
  email_verification_time: number;
}

function nowIso(): string {
  return new Date().toISOString();
}

function fbList(name: string, wsId: string): any[] {
  return getLocalList(`fb:${name}:${wsId}`);
}

function setFbList(name: string, wsId: string, items: any[]): void {
  setLocalList(`fb:${name}:${wsId}`, items);
}

function fbDoc(item: any): any {
  if (!item || typeof item !== "object") return item;
  const id = item._id ?? item.id ?? makeId("id");
  const createdAt = item.createdAt ?? item.created_at ?? nowIso();
  const ts = typeof item._creationTime === "number" ? item._creationTime : Date.parse(createdAt) || Date.now();
  return {
    ...item,
    _id: id,
    id,
    _creationTime: Number.isFinite(ts) ? ts : Date.now(),
    createdAt,
    updatedAt: item.updatedAt ?? createdAt,
  };
}

function upsertItem(name: string, wsId: string, idKey: string, payload: Record<string, any>): any {
  const list = fbList(name, wsId);
  const existingId = payload[idKey] || payload._id || payload.id;
  const ts = nowIso();
  if (existingId) {
    const idx = list.findIndex((x) => x._id === existingId || x.id === existingId);
    if (idx >= 0) {
      const updated = fbDoc({ ...list[idx], ...payload, _id: existingId, id: existingId, updatedAt: ts });
      list[idx] = updated;
      setFbList(name, wsId, list);
      return updated;
    }
  }
  const newId = existingId || makeId(name.slice(0, 4));
  const created = fbDoc({ ...payload, _id: newId, id: newId, workspaceId: wsId, createdAt: ts, updatedAt: ts });
  list.unshift(created);
  setFbList(name, wsId, list);
  return created;
}

function removeItem(name: string, wsId: string, id: string): boolean {
  if (!id) return false;
  const list = fbList(name, wsId);
  const next = list.filter((x) => x._id !== id && x.id !== id);
  if (next.length !== list.length) {
    setFbList(name, wsId, next);
    return true;
  }
  return false;
}

function findAcrossWorkspaces(name: string, id: string): { wsId: string; list: any[]; idx: number } | null {
  const workspaces = listLocalWorkspaces();
  for (const ws of workspaces) {
    const wsId = String(ws._id || ws.id);
    const list = fbList(name, wsId);
    const idx = list.findIndex((x) => x._id === id || x.id === id);
    if (idx >= 0) return { wsId, list, idx };
  }
  return null;
}

function mapLocalUser(u: LocalUser | null): any {
  if (!u) return null;
  return {
    _id: u.id,
    id: u.id,
    _creationTime: Date.parse(u.created_at) || Date.now(),
    name: u.name || u.display_name || u.email,
    displayName: u.display_name || u.name || u.email,
    display_name: u.display_name || u.name || u.email,
    email: u.email,
    image: u.image ?? undefined,
    emailVerificationTime: u.email_verification_time ?? Date.now(),
  };
}

export function getLocalCurrentUser(): LocalUser | null {
  const saved = getLocalKv<LocalUser | null>(LOCAL_CURRENT_USER_KEY, null);
  if (saved && saved.id) return saved;
  const tok = getToken();
  if (tok && tok.startsWith(LOCAL_TOKEN_PREFIX)) {
    const id = tok.slice(LOCAL_TOKEN_PREFIX.length) || "owner";
    return {
      id,
      name: "Owner",
      display_name: "Owner",
      email: "owner@flowkestra.app",
      created_at: nowIso(),
      email_verification_time: Date.now(),
    };
  }
  return null;
}

export function clearLocalAuth(): void {
  setLocalKv(LOCAL_CURRENT_USER_KEY, null);
}

export function ensureLocalWorkspace(user: LocalUser, preferredName?: string): any {
  const list = getLocalList(LOCAL_WORKSPACES_KEY);
  if (list.length > 0) return list[0];
  const id = makeId("ws");
  const ws = {
    _id: id,
    id,
    _creationTime: Date.now(),
    name: preferredName || "Flowkestra Workspace",
    ownerId: user.id,
    owner_id: user.id,
    industry: "E-Commerce & Retail",
    customerType: "b2c",
    customer_type: "b2c",
    role: "owner",
    tabLabels: {},
    tab_labels: {},
    createdAt: nowIso(),
    created_at: nowIso(),
    stats: {},
  };
  setLocalList(LOCAL_WORKSPACES_KEY, [ws]);
  return ws;
}

export function listLocalWorkspaces(): any[] {
  const list = getLocalList(LOCAL_WORKSPACES_KEY);
  if (list.length > 0) return list.map(fbDoc);
  const user = getLocalCurrentUser();
  if (user) {
    return [fbDoc(ensureLocalWorkspace(user))];
  }
  return [];
}

export function getLocalWorkspace(wsId: string): any | null {
  if (!wsId) return null;
  const list = listLocalWorkspaces();
  const found = list.find((w) => w._id === wsId || w.id === wsId);
  if (found) return found;
  const user = getLocalCurrentUser();
  if (!user) return null;
  const synth = fbDoc({
    _id: wsId,
    id: wsId,
    name: "Flowkestra Workspace",
    ownerId: user.id,
    owner_id: user.id,
    industry: "E-Commerce & Retail",
    customerType: "b2c",
    customer_type: "b2c",
    role: "owner",
    tabLabels: {},
    tab_labels: {},
    stats: {},
  });
  setLocalList(LOCAL_WORKSPACES_KEY, [synth, ...list]);
  return synth;
}

export function localSignUp(params: {
  name?: string;
  email?: string;
  password?: string;
  workspaceName?: string;
}): { token: string; user: LocalUser; workspace: any } {
  const email = String(params.email || "owner@flowkestra.app").trim().toLowerCase();
  const displayName = String(params.name || email.split("@")[0] || "Owner").trim();
  const users = getLocalList(LOCAL_USERS_KEY) as LocalUser[];
  const existingIdx = users.findIndex((u) => u.email.toLowerCase() === email);
  const ts = nowIso();
  const user: LocalUser =
    existingIdx >= 0
      ? {
          ...users[existingIdx],
          name: displayName || users[existingIdx].name,
          display_name: displayName || users[existingIdx].display_name,
          password: params.password || users[existingIdx].password,
        }
      : {
          id: makeId("usr"),
          name: displayName,
          display_name: displayName,
          email,
          password: params.password || "",
          image: null,
          created_at: ts,
          email_verification_time: Date.now(),
        };
  if (existingIdx >= 0) users[existingIdx] = user;
  else users.push(user);
  setLocalList(LOCAL_USERS_KEY, users);
  setLocalKv(LOCAL_CURRENT_USER_KEY, user);
  const workspace = ensureLocalWorkspace(user, params.workspaceName || `${displayName} Workspace`);
  const token = `${LOCAL_TOKEN_PREFIX}${user.id}`;
  return { token, user, workspace };
}

export function localSignIn(params: {
  email?: string;
  password?: string;
}): { token: string; user: LocalUser; workspace: any } {
  const email = String(params.email || "owner@flowkestra.app").trim().toLowerCase();
  const users = getLocalList(LOCAL_USERS_KEY) as LocalUser[];
  let user = users.find((u) => u.email.toLowerCase() === email);
  if (!user) {
    const displayName = email.split("@")[0] || "Owner";
    user = {
      id: makeId("usr"),
      name: displayName,
      display_name: displayName,
      email,
      password: params.password || "",
      image: null,
      created_at: nowIso(),
      email_verification_time: Date.now(),
    };
    users.push(user);
    setLocalList(LOCAL_USERS_KEY, users);
  }
  setLocalKv(LOCAL_CURRENT_USER_KEY, user);
  const workspace = ensureLocalWorkspace(user);
  const token = `${LOCAL_TOKEN_PREFIX}${user.id}`;
  return { token, user, workspace };
}

export function getLocalDefaults(wsId: string): any {
  const base = {
    workspaceId: wsId,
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
  if (!wsId) return base;
  const saved = getLocalKv<any>(`fb:ws_settings:${wsId}`, null);
  if (!saved) return base;
  return {
    ...base,
    ...saved,
    enabledModules: { ...base.enabledModules, ...(saved.enabledModules || {}) },
    enabledTabs: {
      marketing: { ...base.enabledTabs.marketing, ...(saved.enabledTabs?.marketing || {}) },
      creativeSocial: { ...base.enabledTabs.creativeSocial, ...(saved.enabledTabs?.creativeSocial || {}) },
      salesOps: { ...base.enabledTabs.salesOps, ...(saved.enabledTabs?.salesOps || {}) },
    },
  };
}

export function getLocalBusinessIdentity(wsId: string): any {
  const ws = wsId ? getLocalWorkspace(wsId) : null;
  const saved = wsId ? getLocalKv<any>(`fb:biz_identity:${wsId}`, {}) : {};
  const defaults = wsId ? getLocalDefaults(wsId) : {};
  const crmSettings = wsId ? getLocalKv<any>(`fb:crm_settings:${wsId}`, {}) : {};
  const businessName = saved.businessName || ws?.name || "Flowkestra Workspace";
  return {
    businessName,
    name: businessName,
    industry: saved.industry ?? ws?.industry ?? "",
    customerType: saved.customerType ?? ws?.customerType ?? "b2c",
    defaultCurrency: saved.defaultCurrency ?? crmSettings?.defaultCurrency ?? "IDR",
    tagline: saved.tagline ?? "",
    logoLightStorageId: null,
    logoLightUrl: saved.logoLightUrl ?? "",
    logoDarkStorageId: null,
    logoDarkUrl: saved.logoDarkUrl ?? "",
    accentColor: saved.accentColor ?? "#2563eb",
    businessEmail: saved.businessEmail ?? "",
    businessWhatsapp: saved.businessWhatsapp ?? defaults?.businessWhatsapp ?? "",
    billingEmail: saved.billingEmail ?? defaults?.billingEmail ?? "",
    website: saved.website ?? "",
    address: saved.address ?? "",
    taxId: saved.taxId ?? "",
    bankDetails: saved.bankDetails ?? "",
    signatureName: saved.signatureName ?? "",
    signatureTitle: saved.signatureTitle ?? "Sales & Operations",
  };
}

function getLocalMembers(wsId: string): any {
  const saved = fbList("members", wsId);
  const current = getLocalCurrentUser();
  const baseMember = {
    membershipId: `mem_${current?.id || "owner"}`,
    userId: current?.id || "owner",
    name: current?.display_name || current?.name || "Workspace Owner",
    email: current?.email || "owner@flowkestra.app",
    role: "owner",
    phoneNumber: getLocalKv<string>(`fb:member_phone:${wsId}`, "") || null,
  };
  const members = saved.length > 0 ? saved : [baseMember];
  return {
    members,
    myRole: members[0]?.role || "owner",
    myUserId: current?.id || "owner",
  };
}

function getLocalAgentsLite(wsId: string): any[] {
  const saved = getLocalList(`agents:${wsId}`);
  const hasGia = saved.some((a) => a?.isGia || a?._id === `gia_${wsId}`);
  if (hasGia) return saved;
  return [
    {
      _id: `gia_${wsId}`,
      workspaceId: wsId,
      name: "GIA",
      color: "teal",
      enabled: true,
      isGia: true,
    },
    ...saved,
  ];
}

export function dispatchLocalFallbackQuery(
  rpcKey: string,
  args: Record<string, any> = {},
): any {
  const wsId = String(args.workspaceId || "");

  // Users
  if (rpcKey === "users:getCurrentUser") {
    return mapLocalUser(getLocalCurrentUser());
  }
  if (rpcKey === "users:getSettings") {
    return getLocalKv("fb:user_settings", {
      displayName: getLocalCurrentUser()?.display_name || "",
      timezone: "Asia/Jakarta",
      language: "en",
      density: "comfortable",
      notifications: {},
      adaptToPersonalStyle: true,
    });
  }

  // Workspaces
  if (rpcKey === "workspaces:listMine") return listLocalWorkspaces();
  if (rpcKey === "workspaces:get") return wsId ? getLocalWorkspace(wsId) : null;
  if (rpcKey === "workspaces:getDefaults") return getLocalDefaults(wsId);
  if (rpcKey === "workspaces:getBusinessIdentity") return getLocalBusinessIdentity(wsId);

  // Overviews
  if (rpcKey === "overview:getBusinessOverview" && wsId) {
    const ws = getLocalWorkspace(wsId);
    const approvals = fbList("approvals", wsId);
    const pendingApps = approvals.filter((a) => a.status === "pending");
    const tickets = fbList("tickets", wsId);
    const openTickets = tickets.filter((t) => t.stage !== "resolved");
    const escalated = openTickets.filter((t) => t.stage === "escalated_human" || t.requiresHumanReview);
    const bookings = fbList("bookings", wsId);
    const confirmedBookings = bookings.filter((b) => b.status === "confirmed");
    const docs = fbList("documents", wsId);
    const unpaidDocs = docs.filter((d) => d.status === "sent" || d.status === "accepted");
    const paidDocs = docs.filter((d) => d.status === "paid");
    const waitingDocs = docs.filter((d) => d.status === "waiting_approval");
    const contacts = fbList("contacts", wsId);
    const wonContacts = contacts.filter((c) => c.stageId === "won" || c.wonAt);
    const openContacts = contacts.filter((c) => c.stageId !== "won" && c.stageId !== "lost");
    const companies = fbList("companies", wsId);
    const campaigns = fbList("campaigns", wsId);
    const socialPosts = fbList("social_posts", wsId);
    const landingPages = fbList("landing_pages", wsId);
    const briefs = fbList("briefs", wsId);
    const kDocs = fbList("knowledge_docs", wsId);
    const rooms = getLocalList(`rooms:${wsId}`);
    const agents = getLocalAgentsLite(wsId);
    const mem = getLocalMembers(wsId);
    const ownersAdmins = mem.members.filter((m: any) => m.role === "owner" || m.role === "admin").length;
    const defaults = getLocalDefaults(wsId);

    return {
      workspaceId: wsId,
      workspaceName: ws?.name || "Flowkestra Workspace",
      myRole: ws?.role || "owner",
      enabledModules: defaults.enabledModules,
      agents: {
        total: agents.length,
        enabled: agents.filter((a) => a.enabled !== false).length,
        disabled: agents.filter((a) => a.enabled === false).length,
        projectAgentsCount: 0,
        runsToday: 0,
        topAgents: agents.slice(0, 6).map((a) => ({
          _id: a._id,
          name: a.name || "GIA",
          color: a.color || "teal",
          enabled: a.enabled !== false,
          runsToday: 0,
        })),
      },
      team: {
        total: mem.members.length || 1,
        ownersAdmins: ownersAdmins || 1,
        membersViewers: Math.max(0, mem.members.length - ownersAdmins),
        whatsappCleared: 0,
        activeInvitesCount: fbList("invites", wsId).length,
      },
      office: {
        activeProjectSuitesCount: rooms.length,
        knowledgeDocsCount: kDocs.length,
      },
      pendingPromotions: { count: 0, items: [] },
      governanceAlerts: { flaggedCount: 0, failedChecksCount: 0, accuracyRatePct: null, recentFlagged: [] },
      credits: {
        balance: 10000,
        monthlyAllowance: 10000,
        planSlug: "pro",
        status: "active",
        messagesThisMonth: 0,
        proRunsThisMonth: 0,
        liteRunsThisMonth: 0,
      },
      salesOps: {
        wonDealsCount: wonContacts.length,
        wonValue: wonContacts.reduce((s, c) => s + Number(c.dealValue || 0), 0),
        openDealsCount: openContacts.length,
        openPipelineValue: openContacts.reduce((s, c) => s + Number(c.dealValue || 0), 0),
        totalContacts: contacts.length,
        currency: "IDR",
        stageCounts: [],
        unreadConversationsCount: 0,
        needsHumanCount: 0,
        recentConversations: [],
        openTicketsCount: openTickets.length,
        overdueTicketsCount: 0,
        humanReviewTicketsCount: escalated.length,
        urgentTickets: escalated.slice(0, 5),
        upcomingBookingsCount: confirmedBookings.length,
        upcomingBookings: confirmedBookings.slice(0, 5),
        pendingApprovalsCount: pendingApps.length,
        recentApprovals: pendingApps.slice(0, 5),
        pendingStageSuggestionsCount: 0,
        waitingAutomationRunsCount: 0,
      },
      marketing: {
        activeCampaignsCount: campaigns.filter((c) => c.status === "active").length,
        totalCampaignsCount: campaigns.length,
        formSubmissionsCount: contacts.filter((c) => c.source === "form").length,
        socialPostsCount: socialPosts.length,
        landingPagesCount: landingPages.length,
        scheduledPostsCount: socialPosts.filter((p) => p.status === "scheduled").length,
        briefsCount: briefs.length,
      },
      backOffice: {
        totalDocsCount: docs.length,
        waitingApprovalDocsCount: waitingDocs.length,
        sentOrUnpaidDocsCount: unpaidDocs.length,
        unpaidTotalValue: unpaidDocs.reduce((s, d) => s + Number(d.total || 0), 0),
        paidTotalValue: paidDocs.reduce((s, d) => s + Number(d.total || 0), 0),
        currency: "IDR",
        syncedLogsCount: 0,
        unsyncedWonDealsCount: wonContacts.length,
        recentDocs: docs.slice(0, 5),
      },
      attentionSummary: {
        totalAttentionCount: pendingApps.length + escalated.length,
        pendingPromotionsCount: 0,
        governanceFlaggedCount: 0,
        failedChecksCount: 0,
        pendingApprovalsCount: pendingApps.length,
        needsHumanCount: 0,
        urgentTicketsCount: escalated.length,
        pendingStageSuggestionsCount: 0,
        waitingAutomationRunsCount: 0,
      },
      companiesCount: companies.length,
    };
  }
  if (rpcKey === "overview:getSalesOpsOverview" && wsId) {
    const ws = getLocalWorkspace(wsId);
    const tickets = fbList("tickets", wsId);
    const openTickets = tickets.filter((t) => t.stage !== "resolved");
    const escalated = openTickets.filter((t) => t.stage === "escalated_human" || t.requiresHumanReview);
    const bookings = fbList("bookings", wsId);
    const confirmedBookings = bookings.filter((b) => b.status === "confirmed");
    const contacts = fbList("contacts", wsId);
    const wonContacts = contacts.filter((c) => c.stageId === "won" || c.wonAt);
    const openContacts = contacts.filter((c) => c.stageId !== "won" && c.stageId !== "lost");
    const pendingApps = fbList("approvals", wsId).filter((a) => a.status === "pending");
    const catalog = fbList("catalog", wsId);
    return {
      workspaceId: wsId,
      workspaceName: ws?.name || "",
      myRole: ws?.role || "owner",
      restrictedToAssigned: false,
      serverNowIso: nowIso(),
      currency: "IDR",
      totalAttentionCount: pendingApps.length + escalated.length,
      inbox: { openConversationsCount: 0, unreadConversationsCount: 0, needsHumanCount: 0, recentConversations: [] },
      pipeline: {
        wonDealsCount: wonContacts.length,
        wonValue: wonContacts.reduce((s, c) => s + Number(c.dealValue || 0), 0),
        openDealsCount: openContacts.length,
        openPipelineValue: openContacts.reduce((s, c) => s + Number(c.dealValue || 0), 0),
        stageCounts: [],
        totalContacts: contacts.length,
        pendingStageSuggestionsCount: 0,
      },
      tickets: {
        openTicketsCount: openTickets.length,
        overdueTicketsCount: 0,
        humanReviewTicketsCount: escalated.length,
        urgentTicketsAttentionCount: escalated.length,
        urgentTickets: escalated.slice(0, 5),
      },
      bookings: {
        upcomingBookingsCount: confirmedBookings.length,
        activeBookingPagesCount: fbList("booking_pages", wsId).length,
        googleCalendarConnected: false,
        upcomingBookings: confirmedBookings.slice(0, 5),
      },
      approvals: { pendingApprovalsCount: pendingApps.length, recentApprovals: pendingApps.slice(0, 5) },
      automations: { activeCount: 0, totalCount: 0, waitingRunsCount: 0 },
      tasks: { openCount: fbList("tasks", wsId).filter((t) => !t.completed).length, overdueCount: 0 },
      catalog: { activeCount: catalog.length, totalCount: catalog.length },
      channels: { whatsappReceivingEnabled: true, googleCalendarConnected: false },
    };
  }
  if (rpcKey === "marketing:getOverview" && wsId) {
    const ws = getLocalWorkspace(wsId);
    const campaigns = fbList("campaigns", wsId);
    const contacts = fbList("contacts", wsId);
    const wonDeals = contacts.filter((c) => c.stageId === "won" || c.wonAt);
    return {
      industry: ws?.industry || "b2c",
      customerType: ws?.customerType || "b2c",
      evergreenRoomId: null,
      foundationsSummary: {
        doneCount: fbList("foundations", wsId).filter((f) => f.status === "live").length,
        inProgressCount: fbList("foundations", wsId).filter((f) => f.status === "draft").length,
        totalCount: 9,
        progressPct: 0,
        nextStageTitle: "Positioning",
        coreDoneCount: 0,
        coreTotalCount: 6,
      },
      coreFoundations: [],
      pillars: [],
      foundationCount: fbList("foundations", wsId).length,
      campaignsCount: campaigns.length,
      activeCampaignsCount: campaigns.filter((c) => c.status === "active").length,
      knowledgeDocsCount: fbList("knowledge_docs", wsId).length,
      metrics: {
        leads: contacts.length,
        wonCount: wonDeals.length,
        conversionPct: contacts.length > 0 ? Math.round((wonDeals.length / contacts.length) * 100) : 0,
        wonRevenue: wonDeals.reduce((s, c) => s + Number(c.dealValue || 0), 0),
        demoLeadsCount: 0,
        formsCount: fbList("forms", wsId).length,
        linksCount: fbList("rotators", wsId).length,
        broadcastsCount: 0,
      },
      recentCampaigns: campaigns.slice(0, 6),
    };
  }

  // Members, Invites, Knowledge, Rules, SOPs, Governance, Notifications
  if (rpcKey === "members:list" && wsId) return getLocalMembers(wsId);
  if (rpcKey === "members:getMyMembership") return { role: "owner", phoneNumber: getLocalKv(`fb:member_phone:${wsId}`, "") };
  if (rpcKey === "members:listInvites" && wsId) return fbList("invites", wsId);
  if (rpcKey === "knowledge:listDocs" && wsId) return fbList("knowledge_docs", wsId);
  if (rpcKey === "knowledge:getDoc" && args.docId) {
    const f = findAcrossWorkspaces("knowledge_docs", String(args.docId));
    return f ? f.list[f.idx] : null;
  }
  if (rpcKey === "knowledge:listCompanyMemoryOverview" && wsId) {
    const all = fbList("company_memories", wsId);
    const active = all.filter((m) => !m.status || m.status === "active");
    const proposed = all.filter((m) => m.status === "proposed");
    const needsRecheck = all.filter((m) => m.dueForRecheck || m.status === "needs_recheck");
    return { memories: all, active, proposed, needsRecheck, pendingCount: proposed.length, staleCount: needsRecheck.length };
  }
  if ((rpcKey === "knowledge:listCompanyMemories" || rpcKey === "knowledge:listMemories") && wsId) return fbList("company_memories", wsId);
  if (rpcKey === "knowledge:listUserMemories" && wsId) return fbList("user_memories", wsId);
  if (rpcKey === "knowledge:getSettings" && wsId) return getLocalKv(`fb:knowledge_settings:${wsId}`, {});
  if (rpcKey === "rules:list" && wsId) return fbList("rules", wsId);
  if (rpcKey === "sops:list" && wsId) return fbList("sops", wsId);
  if (rpcKey === "governance:listLineage" && wsId) return fbList("governance_lineage", wsId);
  if ((rpcKey === "governance:listCompetencyChecks" || rpcKey === "governance:listChecks") && wsId) {
    return fbList("governance_checks", wsId).map((c) => ({
      ...c,
      agentName: c.agentName || "GIA",
      agentColor: c.agentColor || "teal",
      expectedKeywords: Array.isArray(c.expectedKeywords) ? c.expectedKeywords : [],
      shouldAbstain: Boolean(c.shouldAbstain),
    }));
  }
  if ((rpcKey === "notifications:list" || rpcKey === "notifications:listMine") && wsId) return fbList("notifications", wsId);
  if (rpcKey === "notifications:getUnreadCount" && wsId) {
    const unread = fbList("notifications", wsId).filter((n) => !n.readAt && !n.read).length;
    return { count: unread };
  }

  // Marketing, Creative, Social, Landing Pages, Docs, Approvals
  if (rpcKey === "marketing:listCampaigns" && wsId) return fbList("campaigns", wsId);
  if (rpcKey === "marketing:listMarketingProjects" && wsId) return { evergreen: null, campaigns: fbList("campaigns", wsId) };
  if (rpcKey === "marketing:listDocs" && wsId) return fbList("marketing_docs", wsId);
  if (rpcKey === "foundations:list" && wsId) return fbList("foundations", wsId);
  if (rpcKey === "growth_checklist:list" && wsId) return fbList("checklist", wsId);
  if (rpcKey === "growth_checklist:getState") {
    const rows = wsId ? fbList("checklist", wsId) : [];
    const done = rows.filter((r) => Boolean(r.completed || r.done)).length;
    return { items: rows, completedCount: done, totalCount: rows.length, progressPct: rows.length > 0 ? Math.round((done / rows.length) * 100) : 0 };
  }
  if (rpcKey === "marketing_briefs:list" && wsId) return fbList("briefs", wsId);
  if (rpcKey === "marketing_briefs:getLauncherData" && wsId) {
    const list = fbList("briefs", wsId);
    return { customerType: "b2c", templates: fbList("brief_templates", wsId), recentBriefs: list, stats: { totalBriefs: list.length, readyCount: 0, draftCount: list.length }, hasPlaybookContext: false };
  }
  if (rpcKey === "campaign_funnels:listFunnelCampaigns" && wsId) {
    return {
      blueprints: CAMPAIGN_FUNNEL_BLUEPRINTS.map((bp) => ({
        key: bp.key,
        title: bp.title,
        summary: bp.summary,
        popular: Boolean(bp.popular),
        cardCount: bp.stages.reduce((acc, s) => acc + s.cards.length, 0),
      })),
      campaigns: fbList("campaigns", wsId),
    };
  }
  if (rpcKey === "landing_pages:list" && wsId) return fbList("landing_pages", wsId);
  if (rpcKey === "landing_pages:listLandingPageWorkspaceData" && wsId) {
    const ws = getLocalWorkspace(wsId);
    return {
      pages: fbList("landing_pages", wsId),
      campaigns: fbList("campaigns", wsId),
      forms: fbList("forms", wsId),
      whatsappLinks: fbList("rotators", wsId),
      chatbots: fbList("chatbots", wsId),
      bookingPages: fbList("booking_pages", wsId),
      brandKit: getLocalKv(`fb:brand_kit:${wsId}`, null),
      officialBusinessName: "",
      workspaceName: ws?.name || "",
      foundationSummary: "",
    };
  }
  if (rpcKey === "social:listPosts" && wsId) return fbList("social_posts", wsId);
  if (rpcKey === "social:listSocialWorkspaceData" && wsId) {
    return {
      posts: fbList("social_posts", wsId),
      customTemplates: fbList("social_templates", wsId),
      styleReferences: fbList("social_styles", wsId),
      postingPlan: getLocalKv(`fb:social_plan:${wsId}`, null),
      workspaceTimezone: "Asia/Jakarta",
      reminderRecipientOptions: [],
    };
  }
  if ((rpcKey === "social_review:listLinks" || rpcKey === "social_review:listReviewLinks") && wsId) return fbList("social_review_links", wsId);
  if (rpcKey === "documents:getBrandKit" && wsId) return getLocalKv(`fb:brand_kit:${wsId}`, null);
  if (rpcKey === "documents:getBrandAndTemplates" && wsId) {
    return { brandKit: getLocalKv(`fb:brand_kit:${wsId}`, null), templates: fbList("doc_templates", wsId) };
  }
  if ((rpcKey === "documents:listDocuments" || rpcKey === "documents:listBusinessDocuments") && wsId) return fbList("documents", wsId);
  if ((rpcKey === "documents:listApprovals" || rpcKey === "documents:listApprovalQueue") && wsId) return fbList("approvals", wsId);
  if (rpcKey === "action_inbox:getPendingCount" && wsId) {
    const pending = fbList("approvals", wsId).filter((a) => a.status === "pending").length;
    return {
      total: pending,
      salesOpsTotal: pending,
      backOfficeTotal: 0,
      approvals: pending,
      handoffs: 0,
      byKind: { human_handoff: 0, document_approval: pending, automation_proposal: 0, stage_suggestion: 0, trigger_proposal: 0, brain_promotion: 0 },
    };
  }
  if (rpcKey === "action_inbox:listPending" && wsId) {
    const items = fbList("approvals", wsId).filter((a) => a.status === "pending");
    return {
      items,
      counts: { total: items.length, byKind: { human_handoff: 0, document_approval: items.length, automation_proposal: 0, stage_suggestion: 0, trigger_proposal: 0, brain_promotion: 0 } },
      myRole: "owner",
    };
  }
  if (rpcKey === "action_inbox:listResolvedHistory" && wsId) {
    return { items: fbList("approvals", wsId).filter((a) => a.status !== "pending"), myRole: "owner" };
  }
  if (rpcKey === "strategy_report:getReport" && wsId) {
    return { report: getLocalKv(`fb:strategy_report:${wsId}`, null), foundationStats: { liveCount: 0, draftingCount: 0, totalCount: 9 } };
  }
  if (rpcKey === "strategy_sessions:list" && wsId) return fbList("strategy_sessions", wsId);
  if (rpcKey === "strategy_sessions:getLauncherData" && wsId) {
    return {
      templates: fbList("strategy_templates", wsId),
      campaigns: fbList("campaigns", wsId),
      recentSessions: fbList("strategy_sessions", wsId),
      scheduledDrafts: [],
      customerType: "b2c",
      playbookProgress: { doneCount: 0, totalCount: 9, progressPct: 0, coreDoneCount: 0, coreTotalCount: 6 },
      snapshotAlignment: { totalConflicts: 0, affectedSections: [], hasUnalignedSnapshot: false, sampleConflicts: [] },
    };
  }
  if (rpcKey === "strategy_references:listReferences" && wsId) return fbList("strategy_refs", wsId);
  if (rpcKey === "marketing_advisor:listRecommendations" && wsId) return fbList("recommendations", wsId);
  if (rpcKey === "business_scan:getBlueprint" && wsId) return getLocalKv(`fb:blueprint:${wsId}`, null);

  // CRM, Intake, Bookings, Chatbots, Tickets, Support
  if (rpcKey === "crm:listPipelines" && wsId) return fbList("pipelines", wsId);
  if (rpcKey === "crm:listContacts" && wsId) return fbList("contacts", wsId);
  if (rpcKey === "crm:listConversations" && wsId) return fbList("conversations", wsId);
  if ((rpcKey === "crm:listQuickReplies" || rpcKey === "crm_inbox_plus:listQuickReplies") && wsId) return fbList("quick_replies", wsId);
  if (rpcKey === "crm:listTasks" && wsId) return fbList("tasks", wsId);
  if (rpcKey === "crm:getSettings" && wsId) {
    return {
      defaultCurrency: "IDR",
      campaignCaptureEnabled: true,
      campaignTriggerKeywords: [],
      deviceAlertEnabled: false,
      deviceAlertNumbers: [],
      deviceAlertWaitSeconds: 120,
      deviceAlertCooldownMinutes: 15,
      whatsappReceivingEnabled: true,
      ...getLocalKv<any>(`fb:crm_settings:${wsId}`, {}),
    };
  }
  if (rpcKey === "crm:listStageSuggestions" && wsId) return fbList("stage_suggestions", wsId);
  if ((rpcKey === "crm:listCatalog" || rpcKey === "crm:listCatalogItems") && wsId) return fbList("catalog", wsId);
  if ((rpcKey === "crm_companies:list" || rpcKey === "crm_companies:listCompanies") && wsId) {
    const companies = fbList("companies", wsId);
    return { companies, totalCount: companies.length, unlinkedCount: 0, duplicateGroups: [], currency: "IDR" };
  }
  if (rpcKey === "crm_intake:listRotatorLinks" && wsId) return fbList("rotators", wsId);
  if (rpcKey === "crm_intake:listLeadForms" && wsId) return fbList("forms", wsId);
  if (rpcKey === "crm_bookings:listBookingPages" && wsId) return { pages: fbList("booking_pages", wsId), googleConnected: false };
  if (rpcKey === "crm_bookings:listBookings" && wsId) return { bookings: fbList("bookings", wsId), googleConnected: false };
  if (rpcKey === "crm_bookings:listCalendarSlots" && wsId) return fbList("calendar_slots", wsId);
  if (rpcKey === "chatbots:listChatbots" && wsId) return fbList("chatbots", wsId);
  if (rpcKey === "crm_tickets:listTickets" && wsId) return fbList("tickets", wsId);
  if (rpcKey === "crm_tickets:getTicketSummary" && wsId) {
    const open = fbList("tickets", wsId).filter((t) => t.stage !== "resolved");
    return {
      openCount: open.length,
      needsReviewCount: open.filter((t) => t.requiresHumanReview || t.stage === "escalated_human").length,
      overdueCount: 0,
    };
  }
  if (rpcKey === "support_feedback:getDoc" || rpcKey === "support_feedback:get" || rpcKey === "support_feedback:getMyDocument") {
    return getLocalKv("fb:support_feedback", { content: "", entryCount: 0, attachments: [], updatedAt: Date.now(), isDefault: true });
  }
  if (rpcKey === "support_feedback:listArchives" || rpcKey === "support_feedback:listMyArchives") {
    return getLocalList("fb:support_feedback_archives");
  }
  if (rpcKey === "back_office:getBackOfficeOverview" && wsId) {
    const wonDeals = fbList("contacts", wsId)
      .filter((c) => c.stageId === "won" || c.wonAt)
      .map((c) => ({ _id: c._id, name: c.name, company: c.company, dealValue: Number(c.dealValue || 0), currency: c.currency || "IDR", alreadySynced: false }));
    return { myRole: "owner", defaultCurrency: "IDR", connectors: [], wonDeals, syncLogs: [] };
  }
  if (rpcKey === "agent_files:listFiles" && wsId) {
    return { workspaceId: wsId, canEdit: true, companyDocs: fbList("knowledge_docs", wsId), agentDocs: [], producedItems: [] };
  }

  return UNHANDLED;
}

export function dispatchLocalFallbackMutation(
  rpcKey: string,
  args: Record<string, any> = {},
): any {
  const wsId = String(args.workspaceId || "");

  // Users
  if (rpcKey === "users:setDisplayName") {
    const u = getLocalCurrentUser();
    if (u) {
      const next = { ...u, name: String(args.name || u.name), display_name: String(args.name || u.display_name) };
      setLocalKv(LOCAL_CURRENT_USER_KEY, next);
      return mapLocalUser(next);
    }
    return null;
  }
  if (rpcKey === "users:updateSettings" || rpcKey === "knowledge:setAdaptToPersonalStyle") {
    const prev = getLocalKv("fb:user_settings", {});
    const next = { ...prev, ...args };
    setLocalKv("fb:user_settings", next);
    return toDoc(next);
  }
  if (rpcKey === "users:requestEmailChange" || rpcKey === "users:confirmEmailChange") {
    return { ok: true };
  }

  // Workspaces
  if (rpcKey === "workspaces:create") {
    const u = getLocalCurrentUser();
    const id = makeId("ws");
    const ws = fbDoc({
      _id: id,
      id,
      name: String(args.name || "New Workspace"),
      ownerId: u?.id || "owner",
      owner_id: u?.id || "owner",
      industry: args.industry ?? null,
      customerType: args.customerType || "b2c",
      customer_type: args.customerType || "b2c",
      role: "owner",
      tabLabels: {},
      stats: {},
    });
    const list = getLocalList(LOCAL_WORKSPACES_KEY);
    list.unshift(ws);
    setLocalList(LOCAL_WORKSPACES_KEY, list);
    return id;
  }
  if ((rpcKey === "workspaces:update" || rpcKey === "workspaces:updateProfile") && wsId) {
    const list = listLocalWorkspaces();
    const idx = list.findIndex((w) => w._id === wsId || w.id === wsId);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...(args.name ? { name: args.name } : {}), ...(args.industry !== undefined ? { industry: args.industry } : {}), ...(args.customerType ? { customerType: args.customerType } : {}), ...(args.tabLabels ? { tabLabels: args.tabLabels } : {}) };
      setLocalList(LOCAL_WORKSPACES_KEY, list);
      return list[idx];
    }
    return null;
  }
  if (rpcKey === "workspaces:remove" && wsId) {
    setLocalList(LOCAL_WORKSPACES_KEY, listLocalWorkspaces().filter((w) => w._id !== wsId && w.id !== wsId));
    return true;
  }
  if ((rpcKey === "workspaces:saveDefaults" || rpcKey === "billing:updateBillingProfile") && wsId) {
    const prev = getLocalDefaults(wsId);
    setLocalKv(`fb:ws_settings:${wsId}`, { ...prev, ...args });
    return true;
  }
  if (rpcKey === "workspaces:updateBusinessIdentity" && wsId) {
    const prev = getLocalBusinessIdentity(wsId);
    const bizName = String(args.businessName || args.name || prev.businessName || "Flowkestra Workspace");
    setLocalKv(`fb:biz_identity:${wsId}`, { ...prev, ...args, businessName: bizName, name: bizName });
    const list = listLocalWorkspaces();
    const idx = list.findIndex((w) => w._id === wsId || w.id === wsId);
    if (idx >= 0) {
      list[idx] = { ...list[idx], name: bizName, industry: args.industry ?? list[idx].industry, customerType: args.customerType ?? list[idx].customerType };
      setLocalList(LOCAL_WORKSPACES_KEY, list);
    }
    return true;
  }
  if (rpcKey === "workspaces:setModuleEnabled" && wsId) {
    const prev = getLocalDefaults(wsId);
    setLocalKv(`fb:ws_settings:${wsId}`, { ...prev, enabledModules: { ...prev.enabledModules, [args.moduleKey]: Boolean(args.enabled) } });
    return true;
  }
  if (rpcKey === "workspaces:setTabEnabled" && wsId) {
    const prev = getLocalDefaults(wsId);
    const mod = args.moduleKey;
    setLocalKv(`fb:ws_settings:${wsId}`, {
      ...prev,
      enabledTabs: { ...prev.enabledTabs, [mod]: { ...(prev.enabledTabs[mod] || {}), [args.tabKey]: Boolean(args.enabled) } },
    });
    return true;
  }
  if ((rpcKey === "workspaces:applyModulePreset" || rpcKey === "workspaces:dismissAreaGuide" || rpcKey === "workspaces:markAreaGuideDismissed") && wsId) {
    const prev = getLocalDefaults(wsId);
    if (args.areaKey) {
      const dismissed = Array.from(new Set([...(prev.dismissedAreaGuides || []), args.areaKey]));
      setLocalKv(`fb:ws_settings:${wsId}`, { ...prev, dismissedAreaGuides: dismissed });
    }
    return true;
  }

  // Generic local collection CRUD mapper for Fase 1-3 entities
  if (rpcKey === "members:createInvite" && wsId) return upsertItem("invites", wsId, "inviteId", { ...args, token: makeId("inv"), status: "pending" });
  if (rpcKey === "members:revokeInvite" && args.inviteId) {
    const f = findAcrossWorkspaces("invites", String(args.inviteId));
    if (f) { f.list.splice(f.idx, 1); setFbList("invites", f.wsId, f.list); }
    return true;
  }
  if (rpcKey === "members:updatePhoneNumber" && wsId) {
    setLocalKv(`fb:member_phone:${wsId}`, String(args.phoneNumber || ""));
    return true;
  }
  if (rpcKey === "knowledge:addDoc" && wsId) return upsertItem("knowledge_docs", wsId, "docId", args)._id;
  if (rpcKey === "knowledge:removeDoc" && args.docId) {
    const f = findAcrossWorkspaces("knowledge_docs", String(args.docId));
    if (f) { f.list.splice(f.idx, 1); setFbList("knowledge_docs", f.wsId, f.list); }
    return true;
  }
  if (rpcKey === "knowledge:addCompanyMemory" && wsId) return upsertItem("company_memories", wsId, "memoryId", { ...args, status: "active" })._id;
  if (rpcKey === "knowledge:removeCompanyMemory" && args.memoryId) {
    const f = findAcrossWorkspaces("company_memories", String(args.memoryId));
    if (f) { f.list.splice(f.idx, 1); setFbList("company_memories", f.wsId, f.list); }
    return true;
  }
  if (rpcKey === "knowledge:addUserMemory" && wsId) return upsertItem("user_memories", wsId, "memoryId", args)._id;
  if (rpcKey === "knowledge:removeUserMemory" && args.memoryId) {
    const f = findAcrossWorkspaces("user_memories", String(args.memoryId));
    if (f) { f.list.splice(f.idx, 1); setFbList("user_memories", f.wsId, f.list); }
    return true;
  }
  if (rpcKey === "rules:create" && wsId) return upsertItem("rules", wsId, "ruleId", { ...args, enabled: true })._id;
  if ((rpcKey === "rules:update" || rpcKey === "rules:setEnabled") && args.ruleId) {
    const f = findAcrossWorkspaces("rules", String(args.ruleId));
    if (f) { f.list[f.idx] = { ...f.list[f.idx], ...args, updatedAt: nowIso() }; setFbList("rules", f.wsId, f.list); return f.list[f.idx]; }
    return true;
  }
  if (rpcKey === "rules:remove" && args.ruleId) {
    const f = findAcrossWorkspaces("rules", String(args.ruleId));
    if (f) { f.list.splice(f.idx, 1); setFbList("rules", f.wsId, f.list); }
    return true;
  }
  if (rpcKey === "sops:create" && wsId) return upsertItem("sops", wsId, "sopId", args)._id;
  if ((rpcKey === "sops:update" || rpcKey === "sops:setVisibility") && args.sopId) {
    const f = findAcrossWorkspaces("sops", String(args.sopId));
    if (f) { f.list[f.idx] = { ...f.list[f.idx], ...args, updatedAt: nowIso() }; setFbList("sops", f.wsId, f.list); return f.list[f.idx]; }
    return true;
  }
  if (rpcKey === "sops:remove" && args.sopId) {
    const f = findAcrossWorkspaces("sops", String(args.sopId));
    if (f) { f.list.splice(f.idx, 1); setFbList("sops", f.wsId, f.list); }
    return true;
  }
  if (rpcKey === "governance:createCheck" && wsId) return upsertItem("governance_checks", wsId, "checkId", { ...args, lastStatus: "pending" })._id;
  if (rpcKey === "governance:runCheck" && args.checkId) {
    const f = findAcrossWorkspaces("governance_checks", String(args.checkId));
    if (f) { f.list[f.idx] = { ...f.list[f.idx], lastStatus: "pass", lastRunAt: nowIso() }; setFbList("governance_checks", f.wsId, f.list); return f.list[f.idx]; }
    return { status: "pass" };
  }
  if (rpcKey === "governance:removeCheck" && args.checkId) {
    const f = findAcrossWorkspaces("governance_checks", String(args.checkId));
    if (f) { f.list.splice(f.idx, 1); setFbList("governance_checks", f.wsId, f.list); }
    return true;
  }
  if (rpcKey === "notifications:markRead" && args.notificationId) {
    const f = findAcrossWorkspaces("notifications", String(args.notificationId));
    if (f) { f.list[f.idx] = { ...f.list[f.idx], read: true, readAt: nowIso() }; setFbList("notifications", f.wsId, f.list); }
    return true;
  }
  if (rpcKey === "notifications:markAllRead" && wsId) {
    setFbList("notifications", wsId, fbList("notifications", wsId).map((n) => ({ ...n, read: true, readAt: nowIso() })));
    return true;
  }

  // CRM
  if (rpcKey === "crm:createContact" && wsId) return upsertItem("contacts", wsId, "contactId", args)._id;
  if ((rpcKey === "crm:updateContact" || rpcKey === "crm:moveContactStage" || rpcKey === "crm:setContactOptOut") && args.contactId) {
    const f = findAcrossWorkspaces("contacts", String(args.contactId));
    if (f) { f.list[f.idx] = { ...f.list[f.idx], ...args, updatedAt: nowIso() }; setFbList("contacts", f.wsId, f.list); return f.list[f.idx]; }
    return true;
  }
  if (rpcKey === "crm:deleteContact" && args.contactId) {
    const f = findAcrossWorkspaces("contacts", String(args.contactId));
    if (f) { f.list.splice(f.idx, 1); setFbList("contacts", f.wsId, f.list); }
    return true;
  }
  if (rpcKey === "crm_companies:createCompany" && wsId) return upsertItem("companies", wsId, "companyId", args)._id;
  if (rpcKey === "crm_companies:updateCompany" && args.companyId) {
    const f = findAcrossWorkspaces("companies", String(args.companyId));
    if (f) { f.list[f.idx] = { ...f.list[f.idx], ...args, updatedAt: nowIso() }; setFbList("companies", f.wsId, f.list); return f.list[f.idx]; }
    return true;
  }
  if (rpcKey === "crm_companies:deleteCompany" && args.companyId) {
    const f = findAcrossWorkspaces("companies", String(args.companyId));
    if (f) { f.list.splice(f.idx, 1); setFbList("companies", f.wsId, f.list); }
    return true;
  }
  if (rpcKey === "crm:createTask" && wsId) return upsertItem("tasks", wsId, "taskId", { ...args, completed: false })._id;
  if (rpcKey === "crm:toggleTask" && args.taskId) {
    const f = findAcrossWorkspaces("tasks", String(args.taskId));
    if (f) { f.list[f.idx] = { ...f.list[f.idx], completed: !f.list[f.idx].completed }; setFbList("tasks", f.wsId, f.list); }
    return true;
  }
  if (rpcKey === "crm:deleteTask" && args.taskId) {
    const f = findAcrossWorkspaces("tasks", String(args.taskId));
    if (f) { f.list.splice(f.idx, 1); setFbList("tasks", f.wsId, f.list); }
    return true;
  }
  if ((rpcKey === "crm:updateSettings" || rpcKey === "crm:updateTrackingSettings" || rpcKey === "crm:saveContactFieldDefinitions" || rpcKey === "crm:setWhatsappReceivingEnabled") && wsId) {
    setLocalKv(`fb:crm_settings:${wsId}`, { ...getLocalKv(`fb:crm_settings:${wsId}`, {}), ...args });
    return true;
  }
  if (rpcKey === "crm:saveCatalogItem" && wsId) return upsertItem("catalog", wsId, "itemId", args)._id;
  if (rpcKey === "crm:deleteCatalogItem" && args.itemId) return removeItem("catalog", wsId, String(args.itemId));
  if (rpcKey === "crm_intake:upsertLeadForm" && wsId) return upsertItem("forms", wsId, "formId", args)._id;
  if (rpcKey === "crm_intake:deleteLeadForm" && args.formId) return removeItem("forms", wsId, String(args.formId));
  if (rpcKey === "crm_intake:upsertRotatorLink" && wsId) return upsertItem("rotators", wsId, "linkId", args)._id;
  if (rpcKey === "crm_intake:deleteRotatorLink" && args.linkId) return removeItem("rotators", wsId, String(args.linkId));
  if (rpcKey === "crm_bookings:saveBookingPage" && wsId) return upsertItem("booking_pages", wsId, "pageId", args)._id;
  if (rpcKey === "crm_bookings:createManualBooking" && wsId) return upsertItem("bookings", wsId, "bookingId", { ...args, status: "confirmed" })._id;
  if (rpcKey === "chatbots:upsertChatbot" && wsId) return upsertItem("chatbots", wsId, "chatbotId", args)._id;
  if (rpcKey === "crm_tickets:createTicket" && wsId) return upsertItem("tickets", wsId, "ticketId", { ...args, stage: args.stage || "new", ticketNumber: `TK-${Date.now().toString().slice(-4)}` })._id;
  if ((rpcKey === "crm_tickets:updateTicket" || rpcKey === "crm_tickets:moveTicketStage" || rpcKey === "crm_tickets:approveHumanReview") && args.ticketId) {
    const f = findAcrossWorkspaces("tickets", String(args.ticketId));
    if (f) { f.list[f.idx] = { ...f.list[f.idx], ...args, updatedAt: nowIso() }; setFbList("tickets", f.wsId, f.list); return f.list[f.idx]; }
    return true;
  }
  if (rpcKey === "crm_tickets:deleteTicket" && args.ticketId) {
    const f = findAcrossWorkspaces("tickets", String(args.ticketId));
    if (f) { f.list.splice(f.idx, 1); setFbList("tickets", f.wsId, f.list); }
    return true;
  }

  // Marketing, Social, Landing Pages, Docs, Support
  if (rpcKey === "campaign_funnels:launchFunnelCampaign" && wsId) return upsertItem("campaigns", wsId, "campaignId", { ...args, status: "active" })._id;
  if (rpcKey === "social:upsertSocialPost" && wsId) return upsertItem("social_posts", wsId, "postId", args)._id;
  if (rpcKey === "social:deleteSocialPost" && args.postId) {
    const f = findAcrossWorkspaces("social_posts", String(args.postId));
    if (f) { f.list.splice(f.idx, 1); setFbList("social_posts", f.wsId, f.list); }
    return true;
  }
  if (rpcKey === "landing_pages:upsertLandingPage" && wsId) return upsertItem("landing_pages", wsId, "pageId", args)._id;
  if (rpcKey === "landing_pages:deleteLandingPage" && args.pageId) {
    const f = findAcrossWorkspaces("landing_pages", String(args.pageId));
    if (f) { f.list.splice(f.idx, 1); setFbList("landing_pages", f.wsId, f.list); }
    return true;
  }
  if (rpcKey === "documents:createBusinessDocument" && wsId) return upsertItem("documents", wsId, "docId", { ...args, status: args.status || "draft" })._id;
  if (rpcKey === "documents:saveBrandVoice" && wsId) {
    setLocalKv(`fb:brand_kit:${wsId}`, { ...getLocalKv(`fb:brand_kit:${wsId}`, {}), ...args });
    return true;
  }
  if (rpcKey === "growth_checklist:updateItem" && wsId) {
    return upsertItem("checklist", wsId, "itemId", args)._id;
  }
  if (rpcKey === "support_feedback:appendEntry" || rpcKey === "support_feedback:saveMyDocument") {
    const prev = getLocalKv("fb:support_feedback", { content: "", entryCount: 0 });
    const next = { ...prev, content: args.content ?? `${prev.content}\n${args.entry || ""}`.trim(), entryCount: Number(prev.entryCount || 0) + 1, updatedAt: Date.now() };
    setLocalKv("fb:support_feedback", next);
    return next;
  }

  // Guided Workspace Setup Interview, Blueprint Draft & Workspace Clone (offline fallback)
  if (rpcKey === "guided_popup:interviewStep") {
    const profile = { ...(args.profile || {}) };
    const latest = String(args.latestMessage || "").trim();
    const urlMatch = latest.match(/https?:\/\/[^\s<>"']+/i)?.[0];
    if (urlMatch) profile.websiteUrl = urlMatch;
    if (!profile.companyName && latest) {
      profile.companyName = urlMatch
        ? urlMatch.replace(/^https?:\/\/(?:www\.)?/i, "").split(/[/.]/)[0] || "My Company"
        : latest.slice(0, 50);
    }
    if (!profile.businessDescription && latest && !urlMatch) {
      profile.businessDescription = latest.slice(0, 180);
    }
    return {
      reply: `Mode offline: saya mencatat informasi untuk **${profile.companyName || "perusahaan Anda"}**. Klik **Review Blueprint** untuk melanjutkan.`,
      quickReplies: [],
      profile,
      readyForBlueprint: Boolean(profile.companyName),
    };
  }
  if (rpcKey === "guided_popup:draftSetupBlueprint") {
    const p = args.profile || {};
    const name = String(p.companyName || "My Company");
    const desc = String(p.businessDescription || "Growth Business");
    const ct = p.customerType === "b2b" || p.customerType === "b2c" ? p.customerType : "both";
    const cur = String(p.currency || "IDR").toUpperCase();
    return {
      businessTypeLabel: desc,
      blueprint: {
        version: 1,
        detectedIndustry: "general",
        customerType: ct,
        summary: `${name} focuses on ${desc}.`,
        settings: {
          businessName: name,
          tagline: desc,
          website: p.websiteUrl || undefined,
          defaultCurrency: cur,
          accentColor: "#2563eb",
          tabLabels: {},
          enabledModules: ["marketing", "creativeSocial", "salesOps", "backOffice"],
        },
        pipeline: {
          name: `${name} Pipeline`,
          stages: [
            { id: "new", name: "New Lead", color: "blue", order: 0 },
            { id: "qualified", name: "Qualified", color: "indigo", order: 1 },
            { id: "won", name: "Won", color: "emerald", order: 2 },
          ],
        },
        catalogItems: [{ name: `${name} Core Offer`, category: "Core", price: cur === "IDR" ? 150000 : 99, currency: cur, description: desc }],
        quoteWidget: { name: `${name} Form`, title: `Ask ${name}`, description: desc, basePrice: cur === "IDR" ? 150000 : 99, currency: cur, submitButtonText: "Send", whatsappMessageTemplate: `Halo ${name}`, fields: [] },
        bookingPage: { name: `Chat with ${name}`, title: `Book with ${name}`, description: desc, durationMinutes: 30, locationType: "whatsapp_call", workingDays: [1, 2, 3, 4, 5], startTime: "09:00", endTime: "17:00" },
        knowledgeAndRules: { companyOverviewTitle: `${name} Overview`, companyOverviewMarkdown: `# ${name}\n\n${desc}`, sops: [], rules: [], memories: [] },
        starterAgent: { name: `${name.split(" ")[0]} Specialist`, color: "blue", description: desc, instructions: `Support ${name}.`, starterPrompts: [], tags: ["onboarding"] },
        tailoredDemoData: { contacts: [], campaign: { name: `${name} Campaign`, goal: "Growth", offerSummary: desc }, landingHeadline: name, landingSubheadline: desc, socialCaption: name },
        sourcesUsed: [{ kind: "prompt", label: "Setup interview" }],
        warnings: [],
      },
    };
  }
  if (rpcKey === "business_scan:applyWorkspaceBlueprint") {
    return { ok: true, applied: true, strategyReportQueued: false };
  }
  if (rpcKey === "cartridges:cloneWorkspaceSnapshot") {
    const id = makeId("ws");
    const list = getLocalList(LOCAL_WORKSPACES_KEY);
    list.unshift(fbDoc({ _id: id, id, name: String(args.newWorkspaceName || "Cloned Workspace"), role: "owner", customerType: "b2c", tabLabels: {}, stats: {} }));
    setLocalList(LOCAL_WORKSPACES_KEY, list);
    return id;
  }

  return UNHANDLED;
}
