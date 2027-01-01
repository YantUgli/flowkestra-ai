/* eslint-disable @typescript-eslint/no-explicit-any */
import { PLANS, PLAN_IDS } from "../convex-shared/lib/plans.ts";
import { getLocalCurrentUser, listLocalWorkspaces } from "./local-fallback.ts";
import { UNHANDLED, safeGet } from "./rpc-helpers.ts";
import {
  fastapiFetch,
  getLocalKv,
  getLocalList,
  getToken,
  isFallbackEligibleError,
  isLocalToken,
  makeId,
  setLocalKv,
  setLocalList,
} from "./store.ts";

const ADMIN_OWNER_KEY = "saas_admin_owner_email";
const LAST_USER_EMAIL_KEY = "saas_last_user_email";

let aiModelsCache: { ts: number; data: any } | null = null;
const AI_MODELS_TTL_MS = 60_000;
function invalidateAiModelsCache() {
  aiModelsCache = null;
}
const SETTINGS_KEY = "saas_platform_settings";
const SECRETS_KEY = "saas_platform_secrets";
const PLANS_KEY = "saas_plans";
const PACKS_KEY = "saas_credit_packs";
const ORDERS_KEY = "saas_orders";
const AUDIT_KEY = "saas_audit_logs";
const BIZ_OVERRIDES_KEY = "saas_business_overrides";
const EXTRA_BIZ_KEY = "saas_extra_businesses";
const BUILDER_GAPS_KEY = "saas_builder_gaps";

export const SAAS_SECRET_CATALOG = [
  {
    key: "OPENAI_API_KEY",
    label: "AI Gateway Key (OpenAI / Compatible)",
    category: "AI",
    placeholder: "sk-...",
  },
  {
    key: "GEMINI_API_KEY",
    label: "Google Gemini API Key",
    category: "AI",
    placeholder: "AIza...",
  },
  {
    key: "PAYMENT_SECRET_KEY",
    label: "Payment Gateway Secret Key (Stripe / Midtrans / Sandbox)",
    category: "Payments",
    placeholder: "sandbox_test_1234, sk_test_..., or SB-Mid-server-...",
  },
  {
    key: "PAYMENT_WEBHOOK_SECRET",
    label: "Payment Webhook Signing Secret",
    category: "Payments",
    placeholder: "whsec_...",
  },
  {
    key: "SMTP_PASSWORD",
    label: "SMTP Password",
    category: "Email",
    placeholder: "16-char Gmail App Password or SMTP password",
  },
  {
    key: "GOOGLE_CLIENT_ID",
    label: "Google Workspace OAuth Client ID",
    category: "Integrations",
    placeholder: "...apps.googleusercontent.com",
  },
  {
    key: "GOOGLE_CLIENT_SECRET",
    label: "Google Workspace OAuth Client Secret",
    category: "Integrations",
    placeholder: "GOCSPX-...",
  },
] as const;

const DEFAULT_SETTINGS = {
  brandName: "Flowkestra",
  currency: "USD",
  currencySymbol: "$",
  currencyPosition: "prefix" as "prefix" | "suffix",
  taxPct: 0,
  publicSignupsEnabled: true,
  defaultTrialDays: 14,
  gracePeriodDays: 3,
  bankAccounts: [] as Array<{ bankName: string; accountNumber: string; accountHolder: string }>,
  supportEmail: "support@flowkestra.app",
  supportWhatsapp: "",
  defaultFastModel: "gemini-3.5-flash-lite",
  defaultReasoningModel: "gemini-3.8-flash",
  smtpHost: "",
  smtpPort: 587,
  smtpEncryption: "tls" as "tls" | "ssl" | "none",
  smtpUsername: "",
  smtpFrom: "",
  smtpFromName: "Flowkestra",
  notifyOnNewSignup: true,
  notifyOnOrderPending: true,
};

function nowIso(): string {
  return new Date().toISOString();
}

function maskSecret(raw: string): string {
  const trimmed = String(raw || "").trim();
  if (trimmed.length <= 4) return "••••";
  return `••••${trimmed.slice(-4)}`;
}

async function resolveCurrentUserEmail(): Promise<{ signedIn: boolean; email: string | null; name: string | null }> {
  const tok = getToken();
  if (!tok) return { signedIn: false, email: null, name: null };
  if (isLocalToken(tok)) {
    const u = getLocalCurrentUser();
    const email = u?.email || getLocalKv<string | null>(LAST_USER_EMAIL_KEY, null);
    if (email) setLocalKv(LAST_USER_EMAIL_KEY, email);
    return {
      signedIn: Boolean(u || email),
      email: email || "owner@flowkestra.app",
      name: u?.display_name || u?.name || "Owner",
    };
  }
  const me = await safeGet<any>("/users/me", null);
  if (me?.email) {
    setLocalKv(LAST_USER_EMAIL_KEY, me.email);
    return { signedIn: true, email: String(me.email), name: me.name || me.display_name || me.email };
  }
  const cached = getLocalKv<string | null>(LAST_USER_EMAIL_KEY, null);
  if (cached) return { signedIn: true, email: cached, name: cached.split("@")[0] };
  return { signedIn: false, email: null, name: null };
}

function getPlatformSettings() {
  const saved = getLocalKv<Record<string, any>>(SETTINGS_KEY, {});
  return {
    ...DEFAULT_SETTINGS,
    ...(saved && typeof saved === "object" ? saved : {}),
    bankAccounts: Array.isArray(saved?.bankAccounts) ? saved.bankAccounts : DEFAULT_SETTINGS.bankAccounts,
  };
}

function appendAuditLog(action: string, summary: string, targetId?: string, adminEmail?: string) {
  const logs = getLocalList(AUDIT_KEY);
  const email = adminEmail || getLocalKv<string | null>(ADMIN_OWNER_KEY, null) || getLocalKv<string | null>(LAST_USER_EMAIL_KEY, null) || "admin@flowkestra.app";
  logs.unshift({
    _id: makeId("aud"),
    action,
    adminEmail: email,
    summary,
    targetId: targetId || "platform",
    createdAt: nowIso(),
  });
  setLocalList(AUDIT_KEY, logs.slice(0, 300));
}

function getSeededCatalog(): { plans: any[]; creditPacks: any[] } {
  let plans = getLocalList(PLANS_KEY);
  if (plans.length === 0) {
    plans = PLAN_IDS.map((slug, idx) => ({
      _id: `plan_${slug}`,
      slug,
      name: PLANS[slug].name,
      tagline: PLANS[slug].tagline,
      monthlyCents: PLANS[slug].monthlyCents,
      yearlyMonthlyCents: PLANS[slug].yearlyMonthlyCents,
      trialDays: slug === "free" ? 0 : 14,
      includedCredits: slug === "free" ? 100 : slug === "pro" ? 2000 : slug === "team" ? 15000 : 50000,
      limits: { ...PLANS[slug].limits },
      features: [...PLANS[slug].features],
      isActive: true,
      isPublic: true,
      highlight: slug === "pro",
      sortOrder: idx + 1,
      updatedAt: nowIso(),
    }));
    setLocalList(PLANS_KEY, plans);
  }
  let creditPacks = getLocalList(PACKS_KEY);
  if (creditPacks.length === 0) {
    creditPacks = [
      { _id: "pack_starter", name: "Starter Pack", credits: 2500, priceCents: 1900, isActive: true, isPublic: true, sortOrder: 1 },
      { _id: "pack_growth", name: "Growth Pack", credits: 10000, priceCents: 5900, isActive: true, isPublic: true, sortOrder: 2 },
      { _id: "pack_scale", name: "Scale Pack", credits: 50000, priceCents: 22900, isActive: true, isPublic: true, sortOrder: 3 },
    ];
    setLocalList(PACKS_KEY, creditPacks);
  }
  return { plans, creditPacks };
}

function getSecretStatuses() {
  const saved = getLocalKv<Record<string, { maskedHint: string; updatedAt: string }>>(SECRETS_KEY, {});
  return SAAS_SECRET_CATALOG.map((item) => {
    const entry = saved && saved[item.key];
    if (entry?.maskedHint) {
      return {
        ...item,
        configured: true,
        source: "vault" as const,
        maskedHint: entry.maskedHint,
        updatedAt: entry.updatedAt || nowIso(),
      };
    }
    return {
      ...item,
      configured: false,
      source: "none" as const,
      maskedHint: null as string | null,
      updatedAt: null as string | null,
    };
  });
}

async function listAdminBusinesses(): Promise<any[]> {
  const overrides = getLocalKv<Record<string, any>>(BIZ_OVERRIDES_KEY, {});
  const extra = getLocalList(EXTRA_BIZ_KEY);
  const currentUser = await resolveCurrentUserEmail();

  let baseWorkspaces: any[] = [];
  if (isLocalToken(getToken())) {
    baseWorkspaces = listLocalWorkspaces();
  } else if (getToken()) {
    const rows = await safeGet<any[]>("/workspaces", []);
    if (Array.isArray(rows) && rows.length > 0) {
      baseWorkspaces = rows.map((r) => ({
        _id: r.id,
        id: r.id,
        name: r.name,
        createdAt: r.created_at || nowIso(),
        ownerName: currentUser.name || "Owner",
        ownerEmail: currentUser.email || "owner@flowkestra.app",
      }));
    }
  }

  const all = [...baseWorkspaces, ...extra];
  const seen = new Set<string>();
  const rows: any[] = [];

  for (const w of all) {
    const wsId = String(w._id || w.workspaceId || w.id || "");
    if (!wsId || seen.has(wsId)) continue;
    seen.add(wsId);
    const ov = overrides[wsId] || {};
    rows.push({
      _id: wsId,
      workspaceId: wsId,
      name: ov.name || w.name || "Workspace",
      planSlug: ov.planSlug || w.planSlug || "pro",
      status: ov.suspendedAt ? "suspended" : ov.status || w.status || "active",
      ownerName: ov.ownerName || w.ownerName || currentUser.name || "Workspace Owner",
      ownerEmail: ov.ownerEmail || w.ownerEmail || currentUser.email || "owner@flowkestra.app",
      ownerPhone: ov.ownerPhone || w.ownerPhone || "",
      creditBalance: Number(ov.creditBalance ?? w.creditBalance ?? 10000),
      lifetimeSpent: Number(ov.lifetimeSpent ?? w.lifetimeSpent ?? 0),
      monthlyAllowance: Number(ov.monthlyAllowance ?? w.monthlyAllowance ?? 10000),
      agentCount: Number(ov.agentCount ?? w.agentCount ?? 1),
      memberCount: Number(ov.memberCount ?? w.memberCount ?? 1),
      channelCount: Number(ov.channelCount ?? w.channelCount ?? 0),
      broadcastCount: Number(ov.broadcastCount ?? w.broadcastCount ?? 0),
      monthlyMessages: Number(ov.monthlyMessages ?? w.monthlyMessages ?? 0),
      daysRemaining: ov.daysRemaining !== undefined ? ov.daysRemaining : 30,
      endsAt: ov.endsAt || null,
      createdAt: w.createdAt || nowIso(),
      deletedAt: ov.deletedAt || null,
      suspendedAt: ov.suspendedAt || null,
      retentionUntil: ov.retentionUntil || null,
    });
  }
  return rows;
}

function getBuilderGapsState(filter?: { status?: string; module?: string; severity?: string }) {
  const all = getLocalList(BUILDER_GAPS_KEY);
  const counts = {
    open: 0,
    planned: 0,
    built: 0,
    verified: 0,
    dismissed: 0,
    standing: 0,
  };
  for (const t of all) {
    if (t.status === "open") counts.open += 1;
    else if (t.status === "planned") counts.planned += 1;
    else if (t.status === "built") counts.built += 1;
    else if (t.status === "verified") counts.verified += 1;
    else if (t.status === "dismissed") counts.dismissed += 1;
    if (t.isStanding) counts.standing += 1;
  }
  const standingItems = all.filter((t) => Boolean(t.isStanding));
  const items = all.filter((t) => {
    if (filter?.status && filter.status !== "all" && t.status !== filter.status) return false;
    if (filter?.module && filter.module !== "all" && t.module !== filter.module) return false;
    if (filter?.severity && filter.severity !== "all" && t.severity !== filter.severity) return false;
    return true;
  });
  return {
    items,
    counts,
    standingItems,
    standingCount: standingItems.length,
  };
}

async function tryRemoteSaasQuery(
  rpcKey: string,
  args: Record<string, any>,
): Promise<any> {
  if (rpcKey === "saas/admin:getPublicAuthConfig") {
    return fastapiFetch("/saas/public-auth-config", { auth: false });
  }
  if (rpcKey === "saas/admin:getSupportAccess") return null;
  if (rpcKey === "saas/admin:getAdminAccess") {
    if (!getToken()) {
      return { signedIn: false, isAdmin: false, canClaimInitialAdmin: false, email: null };
    }
    return fastapiFetch("/saas/admin/access");
  }
  if (rpcKey === "saas/admin:isAdmin" || rpcKey === "saas/admin:getMe") {
    if (!getToken()) return { isAdmin: false, email: null };
    const acc = await fastapiFetch("/saas/admin/access");
    return { isAdmin: Boolean(acc?.isAdmin), email: acc?.email ?? null };
  }
  if (rpcKey === "ai:listModels") {
    if (aiModelsCache && Date.now() - aiModelsCache.ts < AI_MODELS_TTL_MS) {
      return aiModelsCache.data;
    }
    const data = await fastapiFetch("/ai/models");
    aiModelsCache = { ts: Date.now(), data };
    return data;
  }
  if (rpcKey === "saas/admin:getSettings") return fastapiFetch("/saas/admin/settings");
  if (rpcKey === "saas/secrets:getSecretStatuses") return fastapiFetch("/saas/admin/secrets");
  if (rpcKey === "saas/admin:listCatalog") return fastapiFetch("/saas/admin/catalog");
  if (rpcKey === "saas/admin:listPublicPlans") {
    const cat = await fastapiFetch("/saas/admin/catalog");
    return Array.isArray(cat?.plans) ? cat.plans.filter((p: any) => p.isActive && p.isPublic) : [];
  }
  if (rpcKey === "saas/admin:listBusinesses") return fastapiFetch("/saas/admin/businesses");
  if (rpcKey === "saas/admin:getBusinessHealth" && args.workspaceId) {
    return fastapiFetch(`/saas/admin/businesses/${args.workspaceId}/health`);
  }
  if (rpcKey === "saas/admin:listOrders") return fastapiFetch("/saas/admin/orders");
  if (rpcKey === "saas/admin:listAuditLogs") {
    const q = new URLSearchParams();
    if (args.action) q.set("action", String(args.action));
    if (args.search) q.set("search", String(args.search));
    if (args.limit) q.set("limit", String(args.limit));
    return fastapiFetch(`/saas/admin/audit-logs?${q.toString()}`);
  }
  if (rpcKey === "saas/admin:getDashboard") return fastapiFetch("/saas/admin/dashboard");
  if (rpcKey === "saas/admin:getGrowthCharts") return fastapiFetch("/saas/admin/growth-charts");
  if (rpcKey === "saas/admin:getTelemetryOverview") return fastapiFetch("/saas/admin/telemetry");
  if (rpcKey === "saas/orders:getCustomerOverview" && args.workspaceId) {
    return fastapiFetch(`/workspaces/${args.workspaceId}/billing/overview`);
  }
  if (rpcKey === "builder_gaps:getOpenCount") {
    if (!getToken()) return { openCount: 0 };
    return fastapiFetch("/saas/admin/builder-gaps/open-count");
  }
  if (rpcKey === "builder_gaps:list") {
    const q = new URLSearchParams();
    if (args.status) q.set("status", String(args.status));
    if (args.module) q.set("module", String(args.module));
    if (args.severity) q.set("severity", String(args.severity));
    return fastapiFetch(`/saas/admin/builder-gaps?${q.toString()}`);
  }
  return UNHANDLED;
}

async function tryRemoteSaasMutation(
  rpcKey: string,
  args: Record<string, any>,
): Promise<any> {
  if (rpcKey === "saas/admin:claimInitialAdmin") {
    return fastapiFetch("/saas/admin/claim", { method: "POST", body: {} });
  }
  if (rpcKey === "saas/admin:ensureCatalogSeeded") {
    return fastapiFetch("/saas/admin/catalog/seed", { method: "POST", body: {} });
  }
  if (rpcKey === "saas/admin:updateSettings") {
    invalidateAiModelsCache();
    return fastapiFetch("/saas/admin/settings", { method: "PATCH", body: args });
  }
  if (rpcKey === "saas/secrets:setPlatformSecret" && args.key) {
    invalidateAiModelsCache();
    return fastapiFetch(`/saas/admin/secrets/${encodeURIComponent(String(args.key))}`, {
      method: "PUT",
      body: { value: String(args.value || "") },
    });
  }
  if (rpcKey === "saas/secrets:removePlatformSecret" && args.key) {
    invalidateAiModelsCache();
    return fastapiFetch(`/saas/admin/secrets/${encodeURIComponent(String(args.key))}`, {
      method: "DELETE",
    });
  }
  if (rpcKey === "mail:sendTestEmail") {
    return fastapiFetch("/saas/admin/mail/test", { method: "POST", body: args });
  }
  if (rpcKey === "saas/admin:upsertPlan") {
    return fastapiFetch("/saas/admin/plans", { method: "PUT", body: args });
  }
  if (rpcKey === "saas/admin:deletePlan" && args.planId) {
    return fastapiFetch(`/saas/admin/plans/${encodeURIComponent(String(args.planId))}`, { method: "DELETE" });
  }
  if (rpcKey === "saas/admin:upsertCreditPack") {
    return fastapiFetch("/saas/admin/credit-packs", { method: "PUT", body: args });
  }
  if (rpcKey === "saas/admin:deleteCreditPack" && args.packId) {
    return fastapiFetch(`/saas/admin/credit-packs/${encodeURIComponent(String(args.packId))}`, { method: "DELETE" });
  }
  if (rpcKey === "saas/admin:reviewOrder" && args.orderId) {
    return fastapiFetch(`/saas/admin/orders/${encodeURIComponent(String(args.orderId))}/review`, {
      method: "POST",
      body: args,
    });
  }
  if (rpcKey === "saas/admin:adminCreateBusiness") {
    return fastapiFetch("/saas/admin/businesses", { method: "POST", body: args });
  }
  const bizActions: Record<string, string> = {
    "saas/admin:overrideBusinessSubscription": "override_subscription",
    "saas/admin:adjustBusinessCredits": "adjust_credits",
    "saas/admin:toggleBusinessSuspended": "toggle_suspended",
    "saas/admin:softDeleteBusiness": "soft_delete",
    "saas/admin:restoreDeletedBusiness": "restore",
    "saas/admin:updateBusinessOwner": "update_owner",
    "saas/admin:overrideBusinessExpiry": "override_expiry",
  };
  if (bizActions[rpcKey] && args.workspaceId) {
    return fastapiFetch(`/saas/admin/businesses/${encodeURIComponent(String(args.workspaceId))}`, {
      method: "PATCH",
      body: { ...args, action: bizActions[rpcKey] },
    });
  }
  if (rpcKey === "builder_gaps:createManual") {
    return fastapiFetch("/saas/admin/builder-gaps", { method: "POST", body: args });
  }
  if (rpcKey === "builder_gaps:updateTicket" && args.ticketId) {
    return fastapiFetch(`/saas/admin/builder-gaps/${encodeURIComponent(String(args.ticketId))}`, {
      method: "PATCH",
      body: args,
    });
  }
  if (rpcKey === "builder_gaps:bulkUpdateStatus") {
    return fastapiFetch("/saas/admin/builder-gaps/bulk-status", { method: "POST", body: args });
  }
  if (rpcKey === "builder_gaps:remove" && args.ticketId) {
    return fastapiFetch(`/saas/admin/builder-gaps/${encodeURIComponent(String(args.ticketId))}`, {
      method: "DELETE",
    });
  }
  return UNHANDLED;
}

export async function dispatchSaasAdminQuery(
  rpcKey: string,
  args: Record<string, any> = {},
): Promise<any> {
  if (!isLocalToken(getToken())) {
    try {
      const remote = await tryRemoteSaasQuery(rpcKey, args);
      if (remote !== UNHANDLED) return remote;
    } catch (err) {
      if (!isFallbackEligibleError(err)) throw err;
    }
  }
  const wsId = String(args.workspaceId || "");
  if (rpcKey === "saas/admin:getPublicAuthConfig") {
    const s = getPlatformSettings();
    return {
      brandName: s.brandName || "Flowkestra",
      defaultTrialDays: Number(s.defaultTrialDays ?? 14),
      googleAuthEnabled: false,
      passwordAuthEnabled: true,
      allowSignups: s.publicSignupsEnabled !== false,
      waitlistMode: false,
      requireTerms: true,
    };
  }
  if (rpcKey === "saas/admin:getSupportAccess") return null;

  if (rpcKey === "saas/admin:getAdminAccess") {
    const user = await resolveCurrentUserEmail();
    if (!user.signedIn || !user.email) {
      return {
        signedIn: false,
        isAdmin: false,
        canClaimInitialAdmin: false,
        email: null,
      };
    }
    const claimed = getLocalKv<string | null>(ADMIN_OWNER_KEY, null);
    if (!claimed) {
      return {
        signedIn: true,
        isAdmin: false,
        canClaimInitialAdmin: true,
        email: user.email,
      };
    }
    const isAdmin = claimed.trim().toLowerCase() === user.email.trim().toLowerCase();
    return {
      signedIn: true,
      isAdmin,
      canClaimInitialAdmin: false,
      email: user.email,
    };
  }
  if (rpcKey === "saas/admin:isAdmin" || rpcKey === "saas/admin:getMe") {
    const access = await dispatchSaasAdminQuery("saas/admin:getAdminAccess", {});
    return { isAdmin: Boolean(access.isAdmin), email: access.email };
  }

  if (rpcKey === "ai:listModels") {
    const s = getPlatformSettings();
    return {
      models: [
        { id: "gemini-3.1-flash-lite", provider: "Gemini", label: "Gemini 3.1 Flash-Lite", tier: "fast", speedHint: "Fastest response", bestFor: "Everyday chat & workflows", estCostLabel: "Lowest cost" },
        { id: "gemini-3.5-flash-lite", provider: "Gemini", label: "Gemini 3.5 Flash-Lite", tier: "fast", speedHint: "Very fast", bestFor: "Balanced chat & copywriting", estCostLabel: "Lowest cost" },
        { id: "gemini-3-flash-preview", provider: "Gemini", label: "Gemini 3 Flash Preview", tier: "fast", speedHint: "Fast preview", bestFor: "Campaign ideation & CRM", estCostLabel: "Low cost" },
        { id: "gemini-3.5-flash", provider: "Gemini", label: "Gemini 3.5 Flash", tier: "fast", speedHint: "Balanced", bestFor: "Copywriting & planning", estCostLabel: "Low cost" },
        { id: "gemini-3.8-flash", provider: "Gemini", label: "Gemini 3.8 Flash", tier: "reasoning", speedHint: "Smart reasoning", bestFor: "Strategy & analysis", estCostLabel: "Moderate cost" },
        { id: "gemma-4-26b-a4b-it", provider: "Gemini", label: "Gemma 4 26B IT", tier: "fast", speedHint: "Fast open model", bestFor: "General drafting", estCostLabel: "Low cost" },
        { id: "gpt-4o-mini", provider: "OpenAI", label: "GPT-4o Mini", tier: "fast", speedHint: "Fastest OpenAI", bestFor: "Everyday chat & quick drafting", estCostLabel: "Low cost" },
        { id: "gpt-4o", provider: "OpenAI", label: "GPT-4o", tier: "reasoning", speedHint: "Smart & versatile", bestFor: "Strategy, copy & analysis", estCostLabel: "Moderate-high cost" },
      ],
      defaultFastModel: s.defaultFastModel || "gemini-3.1-flash-lite",
      defaultReasoningModel: s.defaultReasoningModel || "gemini-3.5-flash-lite",
      geminiConfigured: false,
      openaiConfigured: false,
    };
  }
  if (rpcKey === "saas/admin:getSettings") {
    return getPlatformSettings();
  }
  if (rpcKey === "saas/secrets:getSecretStatuses") {
    return getSecretStatuses();
  }
  if (rpcKey === "saas/admin:listCatalog") {
    return getSeededCatalog();
  }
  if (rpcKey === "saas/admin:listPublicPlans") {
    return getSeededCatalog().plans.filter((p) => p.isActive && p.isPublic);
  }
  if (rpcKey === "saas/admin:listBusinesses") {
    return listAdminBusinesses();
  }
  if (rpcKey === "saas/admin:getBusinessHealth") {
    return {
      tickets: { open: 0, pending: 0, resolved: 0 },
      conversationsThisMonth: 0,
      dailyCreditBurn: [],
      totalCredits30d: 0,
      totalRuns30d: 0,
    };
  }
  if (rpcKey === "saas/admin:listOrders") {
    return getLocalList(ORDERS_KEY);
  }
  if (rpcKey === "saas/admin:listAuditLogs") {
    const all = getLocalList(AUDIT_KEY);
    const actions = Array.from(new Set(all.map((l) => String(l.action || "")).filter(Boolean)));
    const actionFilter = args.action && args.action !== "all" ? String(args.action) : "";
    const q = String(args.search || "").trim().toLowerCase();
    const limit = Number(args.limit || 200);
    const filtered = all.filter((l) => {
      if (actionFilter && l.action !== actionFilter) return false;
      if (!q) return true;
      return (
        String(l.adminEmail || "").toLowerCase().includes(q) ||
        String(l.summary || "").toLowerCase().includes(q) ||
        String(l.targetId || "").toLowerCase().includes(q)
      );
    });
    return {
      logs: filtered.slice(0, limit),
      actions,
      total: filtered.length,
    };
  }
  if (rpcKey === "saas/admin:getDashboard") {
    const settings = getPlatformSettings();
    const { plans } = getSeededCatalog();
    const businesses = await listAdminBusinesses();
    const activeBiz = businesses.filter((b) => !b.deletedAt);
    const orders = getLocalList(ORDERS_KEY);
    const pendingOrders = orders.filter((o) => o.status === "pending_review");
    const approvedOrders = orders.filter((o) => o.status === "approved");
    const planPriceMap = new Map(plans.map((p: any) => [p.slug, Number(p.monthlyCents || 0)]));
    const mrrCents = activeBiz
      .filter((b) => b.status === "active" && b.planSlug !== "free")
      .reduce((sum, b) => sum + (planPriceMap.get(b.planSlug) || 0), 0);
    const paidBiz = activeBiz.filter((b) => b.status === "active" && b.planSlug !== "free").length;
    const trialBiz = activeBiz.filter((b) => b.status === "trialing").length;
    const logs = getLocalList(AUDIT_KEY);

    return {
      settings,
      kpis: {
        mrrCents,
        arrCents: mrrCents * 12,
        totalBusinesses: activeBiz.length,
        activePaidBusinesses: paidBiz,
        trialingBusinesses: trialBiz,
        pendingApprovals: pendingOrders.length,
        totalCreditsBalance: activeBiz.reduce((s, b) => s + Number(b.creditBalance || 0), 0),
        totalCreditsSpent: activeBiz.reduce((s, b) => s + Number(b.lifetimeSpent || 0), 0),
      },
      revenueBreakdown: {
        planMrrCents: mrrCents,
        planApprovedCents: approvedOrders
          .filter((o) => o.kind === "plan")
          .reduce((s, o) => s + Number(o.amountCents || 0), 0),
        topupApprovedCents: approvedOrders
          .filter((o) => o.kind === "credit_pack")
          .reduce((s, o) => s + Number(o.amountCents || 0), 0),
      },
      funnel: {
        registeredUsers: Math.max(1, activeBiz.length),
        withBusiness: activeBiz.length,
        trialing: trialBiz,
        paid: paidBiz,
      },
      pendingOrders,
      expiringSoon: [],
      noPlanBusinesses: activeBiz
        .filter((b) => b.planSlug === "free" || b.status === "expired")
        .map((b) => ({
          workspaceId: b.workspaceId,
          workspaceName: b.name,
          planSlug: b.planSlug,
          status: b.status,
        })),
      newSignups: activeBiz.slice(0, 5).map((b) => ({
        workspaceId: b.workspaceId,
        workspaceName: b.name,
        planSlug: b.planSlug,
        createdAt: b.createdAt,
      })),
      topBusinesses: activeBiz.slice(0, 5).map((b) => ({
        workspaceId: b.workspaceId,
        workspaceName: b.name,
        planSlug: b.planSlug,
        creditsSpent: b.lifetimeSpent,
        creditBalance: b.creditBalance,
      })),
      recentAuditLogs: logs.slice(0, 10),
    };
  }
  if (rpcKey === "saas/admin:getGrowthCharts") {
    return {
      dailyRevenue: [],
      customerGrowth: [],
      dailyCreditBurn: [],
      monthMetrics: {
        revenueThisMonthCents: 0,
        revenueLastMonthCents: 0,
        revenueDeltaPct: 0,
        avgRevenuePerBusinessCents: 0,
        churnRatePct: 0,
        churnedThisMonth: 0,
      },
    };
  }
  if (rpcKey === "saas/admin:getTelemetryOverview") {
    const businesses = (await listAdminBusinesses()).filter((b) => !b.deletedAt);
    return {
      month: new Date().toISOString().slice(0, 7),
      activeWorkspaces: businesses.length,
      totalRuns: 0,
      p50Credits: 0,
      p90Credits: 0,
      p50Tokens: 0,
      p90Tokens: 0,
      proSpendCents: 0,
      liteSpendCents: 0,
      proRuns: 0,
      liteRuns: 0,
      imageRuns: 0,
      totalRetries: 0,
      retryRatePct: 0,
      softCapFallbacks: 0,
      metaPassThroughCents: 0,
      metaPassThroughMessages: 0,
      metaPassThroughMarkupCents: 0,
    };
  }
  if (rpcKey === "saas/orders:getCustomerOverview") {
    const { plans, creditPacks } = getSeededCatalog();
    const settings = getPlatformSettings();
    const orders = getLocalList(ORDERS_KEY);
    return {
      planSlug: "pro",
      subscription: null,
      wallet: {
        balance: 10000,
        monthlyAllowance: 10000,
        lifetimePurchased: 0,
        lifetimeSpent: 0,
      },
      ledger: [],
      plans,
      creditPacks,
      orders,
      gatewayMode: "manual",
      settings: {
        brandName: settings.brandName,
        currency: settings.currency,
        currencySymbol: settings.currencySymbol,
        bankAccounts: settings.bankAccounts,
        supportEmail: settings.supportEmail,
        supportWhatsapp: settings.supportWhatsapp,
      },
    };
  }

  // Builder Gaps
  if (rpcKey === "builder_gaps:getOpenCount") {
    const st = getBuilderGapsState();
    return { openCount: st.counts.open };
  }
  if (rpcKey === "builder_gaps:list") {
    return getBuilderGapsState({
      status: args.status,
      module: args.module,
      severity: args.severity,
    });
  }

  return UNHANDLED;
}

export async function dispatchSaasAdminMutation(
  rpcKey: string,
  args: Record<string, any> = {},
): Promise<any> {
  if (!isLocalToken(getToken())) {
    try {
      const remote = await tryRemoteSaasMutation(rpcKey, args);
      if (remote !== UNHANDLED) return remote;
    } catch (err) {
      if (!isFallbackEligibleError(err)) throw err;
    }
  }
  if (rpcKey === "saas/admin:claimInitialAdmin") {
    const user = await resolveCurrentUserEmail();
    const email = user.email || "admin@flowkestra.app";
    setLocalKv(ADMIN_OWNER_KEY, email);
    appendAuditLog("claim_initial_admin", `Claimed Platform Super Admin for ${email}`, email, email);
    return { ok: true, email };
  }
  if (rpcKey === "saas/admin:ensureCatalogSeeded") {
    getSeededCatalog();
    return { ok: true };
  }
  if (rpcKey === "saas/admin:updateSettings") {
    const prev = getPlatformSettings();
    const next = { ...prev, ...args };
    setLocalKv(SETTINGS_KEY, next);
    appendAuditLog("update_platform_settings", "Updated platform configuration", "settings");
    return { ok: true };
  }
  if (rpcKey === "saas/secrets:setPlatformSecret" && args.key) {
    const key = String(args.key);
    const val = String(args.value || "").trim();
    if (!val) throw new Error("Secret value cannot be empty.");
    const saved = getLocalKv<Record<string, any>>(SECRETS_KEY, {});
    saved[key] = {
      maskedHint: maskSecret(val),
      updatedAt: nowIso(),
    };
    setLocalKv(SECRETS_KEY, saved);
    appendAuditLog("set_platform_secret", `Configured secret ${key} (${saved[key].maskedHint})`, key);
    return { ok: true };
  }
  if (rpcKey === "saas/secrets:removePlatformSecret" && args.key) {
    const key = String(args.key);
    const saved = getLocalKv<Record<string, any>>(SECRETS_KEY, {});
    delete saved[key];
    setLocalKv(SECRETS_KEY, saved);
    appendAuditLog("remove_platform_secret", `Removed secret ${key}`, key);
    return { ok: true };
  }
  if (rpcKey === "mail:sendTestEmail") {
    const settings = getPlatformSettings();
    const to = String(args.to || settings.supportEmail || "admin@flowkestra.app");
    appendAuditLog("send_test_email", `Sent test email preview to ${to}`, to);
    return { ok: true, to };
  }

  // Catalog CRUD
  if (rpcKey === "saas/admin:upsertPlan") {
    const { plans } = getSeededCatalog();
    const id = args.planId || args._id || makeId("plan");
    const idx = plans.findIndex((p) => p._id === id || (args.slug && p.slug === args.slug));
    const record = {
      ...(idx >= 0 ? plans[idx] : {}),
      ...args,
      _id: idx >= 0 ? plans[idx]._id : id,
      updatedAt: nowIso(),
    };
    if (idx >= 0) plans[idx] = record;
    else plans.push(record);
    setLocalList(PLANS_KEY, plans);
    appendAuditLog("upsert_plan", `Saved plan ${record.name || record.slug}`, record._id);
    return record._id;
  }
  if (rpcKey === "saas/admin:deletePlan" && args.planId) {
    const { plans } = getSeededCatalog();
    setLocalList(PLANS_KEY, plans.filter((p) => p._id !== args.planId));
    appendAuditLog("delete_plan", `Deleted plan ${args.planId}`, String(args.planId));
    return true;
  }
  if (rpcKey === "saas/admin:upsertCreditPack") {
    const { creditPacks } = getSeededCatalog();
    const id = args.packId || args._id || makeId("pack");
    const idx = creditPacks.findIndex((p) => p._id === id);
    const record = { ...(idx >= 0 ? creditPacks[idx] : {}), ...args, _id: id };
    if (idx >= 0) creditPacks[idx] = record;
    else creditPacks.push(record);
    setLocalList(PACKS_KEY, creditPacks);
    appendAuditLog("upsert_credit_pack", `Saved credit pack ${record.name}`, id);
    return id;
  }
  if (rpcKey === "saas/admin:deleteCreditPack" && args.packId) {
    const { creditPacks } = getSeededCatalog();
    setLocalList(PACKS_KEY, creditPacks.filter((p) => p._id !== args.packId));
    appendAuditLog("delete_credit_pack", `Deleted credit pack ${args.packId}`, String(args.packId));
    return true;
  }

  // Orders
  if (rpcKey === "saas/admin:reviewOrder" && args.orderId) {
    const orders = getLocalList(ORDERS_KEY);
    const idx = orders.findIndex((o) => o._id === args.orderId);
    if (idx >= 0) {
      orders[idx] = {
        ...orders[idx],
        status: args.decision === "approved" ? "approved" : "rejected",
        rejectionReason: args.reason || undefined,
        reviewedAt: nowIso(),
      };
      setLocalList(ORDERS_KEY, orders);
    }
    appendAuditLog(
      args.decision === "approved" ? "approve_order" : "reject_order",
      `${args.decision === "approved" ? "Approved" : "Rejected"} order ${args.orderId}`,
      String(args.orderId),
    );
    return { ok: true };
  }

  // Businesses management
  if (rpcKey === "saas/admin:adminCreateBusiness") {
    const id = makeId("ws");
    const extra = getLocalList(EXTRA_BIZ_KEY);
    extra.unshift({
      _id: id,
      workspaceId: id,
      name: args.businessName || "New Business",
      ownerName: args.ownerName || "Owner",
      ownerEmail: args.ownerEmail || "",
      ownerPhone: args.ownerPhone || "",
      planSlug: args.planSlug || "free",
      creditBalance: Number(args.startingCredits || 500),
      status: "active",
      createdAt: nowIso(),
    });
    setLocalList(EXTRA_BIZ_KEY, extra);
    appendAuditLog("create_business", `Created business ${args.businessName || id}`, id);
    return { workspaceId: id };
  }
  if (
    (rpcKey === "saas/admin:overrideBusinessSubscription" ||
      rpcKey === "saas/admin:adjustBusinessCredits" ||
      rpcKey === "saas/admin:toggleBusinessSuspended" ||
      rpcKey === "saas/admin:softDeleteBusiness" ||
      rpcKey === "saas/admin:restoreDeletedBusiness" ||
      rpcKey === "saas/admin:updateBusinessOwner" ||
      rpcKey === "saas/admin:extendBusinessRetention" ||
      rpcKey === "saas/admin:overrideBusinessExpiry") &&
    args.workspaceId
  ) {
    const wsId = String(args.workspaceId);
    const overrides = getLocalKv<Record<string, any>>(BIZ_OVERRIDES_KEY, {});
    const cur = overrides[wsId] || {};
    if (rpcKey === "saas/admin:overrideBusinessSubscription") {
      cur.planSlug = args.planSlug || cur.planSlug || "pro";
      cur.status = args.status || "active";
      appendAuditLog("update_subscription", `Updated subscription to ${cur.planSlug} (${cur.status})`, wsId);
    } else if (rpcKey === "saas/admin:adjustBusinessCredits") {
      const delta = Number(args.delta ?? args.amount ?? 0);
      cur.creditBalance = Math.max(0, Number(cur.creditBalance ?? 10000) + delta);
      appendAuditLog("adjust_credits", `Adjusted credits by ${delta >= 0 ? "+" : ""}${delta}`, wsId);
    } else if (rpcKey === "saas/admin:toggleBusinessSuspended") {
      cur.suspendedAt = args.suspended ? nowIso() : null;
      cur.status = args.suspended ? "suspended" : "active";
      appendAuditLog("toggle_suspended", `${args.suspended ? "Suspended" : "Reactivated"} business`, wsId);
    } else if (rpcKey === "saas/admin:softDeleteBusiness") {
      cur.deletedAt = nowIso();
      appendAuditLog("soft_delete_workspace", `Soft deleted business`, wsId);
    } else if (rpcKey === "saas/admin:restoreDeletedBusiness") {
      cur.deletedAt = null;
      appendAuditLog("restore_workspace", `Restored business`, wsId);
    } else if (rpcKey === "saas/admin:updateBusinessOwner") {
      if (args.ownerName !== undefined) cur.ownerName = args.ownerName;
      if (args.ownerEmail !== undefined) cur.ownerEmail = args.ownerEmail;
      if (args.ownerPhone !== undefined) cur.ownerPhone = args.ownerPhone;
      appendAuditLog("update_owner", `Updated business owner details`, wsId);
    } else if (rpcKey === "saas/admin:extendBusinessRetention") {
      cur.retentionUntil = new Date(Date.now() + Number(args.days || 30) * 86_400_000).toISOString();
      appendAuditLog("extend_retention", `Extended retention`, wsId);
    } else if (rpcKey === "saas/admin:overrideBusinessExpiry") {
      cur.endsAt = args.endsAt || null;
      appendAuditLog("override_expiry", `Updated subscription expiry`, wsId);
    }
    overrides[wsId] = cur;
    setLocalKv(BIZ_OVERRIDES_KEY, overrides);
    return { ok: true };
  }
  if (rpcKey === "saas/admin:startSupportView" && args.workspaceId) {
    appendAuditLog("support_view", `Opened workspace as support`, String(args.workspaceId));
    return { ok: true, workspaceId: args.workspaceId };
  }
  if (rpcKey === "saas/admin_actions:setOwnerPassword") {
    appendAuditLog("reset_owner_password", `Reset owner password`, String(args.workspaceId || ""));
    return { ok: true };
  }

  // Builder Gaps CRUD
  if (rpcKey === "builder_gaps:createManual") {
    const list = getLocalList(BUILDER_GAPS_KEY);
    const id = makeId("gap");
    list.unshift({
      _id: id,
      _creationTime: Date.now(),
      status: "open",
      reportedByAgentName: "Super Admin",
      createdAt: nowIso(),
      updatedAt: nowIso(),
      ...args,
    });
    setLocalList(BUILDER_GAPS_KEY, list);
    appendAuditLog("create_builder_gap", `Logged builder gap: ${args.title || id}`, id);
    return id;
  }
  if (rpcKey === "builder_gaps:updateTicket" && args.ticketId) {
    const list = getLocalList(BUILDER_GAPS_KEY);
    const idx = list.findIndex((t) => t._id === args.ticketId);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...args, updatedAt: nowIso() };
      setLocalList(BUILDER_GAPS_KEY, list);
    }
    return { ok: true };
  }
  if (rpcKey === "builder_gaps:bulkUpdateStatus" && Array.isArray(args.ticketIds)) {
    const ids = new Set(args.ticketIds.map(String));
    const list = getLocalList(BUILDER_GAPS_KEY).map((t) =>
      ids.has(String(t._id)) ? { ...t, status: args.status, updatedAt: nowIso() } : t,
    );
    setLocalList(BUILDER_GAPS_KEY, list);
    return { ok: true };
  }
  if (rpcKey === "builder_gaps:remove" && args.ticketId) {
    setLocalList(
      BUILDER_GAPS_KEY,
      getLocalList(BUILDER_GAPS_KEY).filter((t) => t._id !== args.ticketId),
    );
    return { ok: true };
  }

  return UNHANDLED;
}
