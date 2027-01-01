export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8010"
).replace(/\/$/, "");

const TOKEN_STORAGE_KEY = "fk_v2_token";

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token) window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage quota or private mode failures
  }
}

async function request<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    auth?: boolean;
  } = {},
): Promise<T> {
  const { method = "GET", body, auth = true } = options;
  const headers: Record<string, string> = {};
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (auth) {
    const token = getStoredToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}/api/v1${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "Tidak bisa terhubung ke backend Flowkestra API. Pastikan server API berjalan.",
    );
  }

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!res.ok) {
    const detail = (data as { detail?: { code?: string; message?: string } | string } | null)?.detail;
    if (detail && typeof detail === "object") {
      throw new ApiError(
        res.status,
        detail.code || "API_ERROR",
        detail.message || `Permintaan gagal (${res.status})`,
      );
    }
    if (typeof detail === "string") {
      throw new ApiError(res.status, "API_ERROR", detail);
    }
    throw new ApiError(res.status, "API_ERROR", `Permintaan gagal (${res.status})`);
  }

  return data as T;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  image: string | null;
  email_verification_time: number | null;
  display_name: string;
  created_at: string;
}

export interface UserSettings {
  display_name: string;
  timezone: string;
  language: string;
  density: "comfortable" | "compact";
  avatar_color: string;
  notifications: Record<string, boolean>;
  adapt_to_personal_style: boolean;
  pending_email: string | null;
}

export interface WorkspaceStats {
  knowledge_docs: number;
  company_memories: number;
  company_rules: number;
  sops: number;
  members: number;
  campaigns?: number;
  briefs?: number;
  social_posts?: number;
  landing_pages?: number;
  business_documents?: number;
  pending_approvals?: number;
  contacts?: number;
  companies?: number;
  tickets?: number;
  escalated_tickets?: number;
  bookings?: number;
  lead_forms?: number;
  rotator_links?: number;
  chatbots?: number;
}

export interface WorkspaceSummary {
  id: string;
  name: string;
  owner_id: string;
  industry: string | null;
  customer_type: "b2c" | "b2b" | "both";
  role: "owner" | "admin" | "member" | "viewer";
  tab_labels: Record<string, string>;
  suspended_at: string | null;
  suspended_reason: string | null;
  created_at: string;
  stats?: WorkspaceStats;
}

export interface ModuleTabCatalogItem {
  key: string;
  label: string;
  hint: string;
}

export interface WorkspaceSettings {
  default_model: "lite" | "pro";
  default_max_runs_per_day: number;
  default_max_steps_per_run: number;
  billing_company_name: string | null;
  billing_email: string | null;
  billing_tax_id: string | null;
  billing_address: string | null;
  business_whatsapp: string | null;
  enabled_modules: Record<string, boolean>;
  enabled_tabs: Record<string, Record<string, boolean>>;
  dismissed_area_guides: string[];
  module_catalog: Record<string, ModuleTabCatalogItem[]>;
  active_presets: Record<string, boolean>;
}

export interface WorkspaceMember {
  membership_id: string;
  user_id: string;
  name: string;
  email: string;
  role: "owner" | "admin" | "member" | "viewer";
  phone_number: string | null;
}

export interface WorkspaceInvite {
  id: string;
  token: string;
  role: "admin" | "member" | "viewer";
  email: string | null;
  expires_at: string;
  expired: boolean;
}

export interface InvitePreview {
  workspace_id: string;
  workspace_name: string;
  role: "admin" | "member" | "viewer";
  expired: boolean;
  restricted_to_email: boolean;
}

export interface CompanyRule {
  id: string;
  workspace_id: string;
  title: string;
  text: string;
  enabled: boolean;
  is_demo: boolean;
  created_at: string;
}

export interface SopItem {
  id: string;
  workspace_id: string;
  title: string;
  department: string | null;
  status: "draft" | "active";
  visibility: "internal" | "external";
  body: string;
  is_demo: boolean;
  created_at: string;
}

export interface SopLookupResult {
  id: string;
  title: string;
  department: string | null;
  visibility: string;
  score: number;
  excerpt: string;
}

export interface KnowledgeDoc {
  id: string;
  workspace_id: string;
  title: string;
  summary: string;
  file_name: string | null;
  mime_type: string | null;
  visibility: "internal" | "external";
  access_scope: "org" | "team" | "restricted";
  department: string | null;
  char_count: number;
  chunk_count: number;
  source_kind: string;
  is_favorite: boolean;
  updated_at: string;
}

export interface KnowledgeSearchResponse {
  query: string;
  passages: { title: string; text: string; doc_id: string; score: number }[];
  formatted: string;
}

export interface CompanyMemory {
  id: string;
  workspace_id: string;
  text: string;
  kind: string;
  status: string;
  effective_status: "active" | "proposed" | "superseded" | "retracted" | "expired";
  due_for_recheck: boolean;
  rationale: string | null;
  alternatives: { option?: string; reason?: string }[];
  valid_from: string | null;
  valid_until: string | null;
  review_after: string | null;
  confidence: number | null;
  access_scope: "org" | "team" | "restricted";
  department: string | null;
  decided_by_name: string | null;
  superseded_by: string | null;
  superseded_at: string | null;
  retracted_reason: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
  superseded_ids?: string[];
}

export interface CompanyMemoryList {
  items: CompanyMemory[];
  counts: {
    active: number;
    proposed: number;
    due_recheck: number;
    superseded: number;
    retracted: number;
  };
}

export interface PersonalMemory {
  id: string;
  text: string;
  kind: string;
  status: string;
  valid_until: string | null;
  updated_at: string;
}

export interface DecisionLineageEntry {
  id: string;
  workspace_id: string;
  actor_name: string;
  agent_id: string | null;
  agent_name: string | null;
  action: string;
  summary: string;
  outcome: string;
  result_note: string | null;
  created_at: string;
}

export interface CompetencyCheck {
  id: string;
  workspace_id: string;
  agent_id: string;
  question: string;
  expected_keywords: string[];
  should_abstain: boolean;
  last_status: string | null;
  last_answer: string | null;
  last_reason: string | null;
  last_checked_at: string | null;
}

export interface PrivacyExportPack {
  regulation: string;
  effective_date: string;
  generated_at_iso: string;
  ropa_records: Record<string, unknown>[];
  ropa_csv: string;
  dpia_markdown: string;
}

export interface NotificationItem {
  id: string;
  workspace_id: string;
  kind: string;
  title: string;
  summary: string;
  route: string;
  read_at: number | null;
  created_at: number;
}

export const api = {
  auth: {
    register: (payload: {
      name: string;
      email: string;
      password: string;
      workspace_name?: string;
    }) =>
      request<{ token: string; user: UserProfile; default_workspace: { id: string; name: string; role: string } | null }>(
        "/auth/register",
        { method: "POST", body: payload, auth: false },
      ),
    login: (payload: { email: string; password: string }) =>
      request<{ token: string; user: UserProfile }>("/auth/login", {
        method: "POST",
        body: payload,
        auth: false,
      }),
    logout: () => request<{ ok: boolean }>("/auth/logout", { method: "POST" }),
    me: () => request<UserProfile>("/users/me"),
    getSettings: () => request<UserSettings>("/users/me/settings"),
    updateSettings: (payload: Partial<Pick<UserSettings, "display_name" | "timezone" | "language" | "density" | "adapt_to_personal_style">>) =>
      request<UserSettings>("/users/me/settings", { method: "PATCH", body: payload }),
  },
  workspaces: {
    list: () => request<WorkspaceSummary[]>("/workspaces"),
    get: (workspaceId: string) => request<WorkspaceSummary>(`/workspaces/${workspaceId}`),
    create: (payload: { name: string; industry?: string; customer_type?: "b2c" | "b2b" | "both" }) =>
      request<WorkspaceSummary>("/workspaces", { method: "POST", body: payload }),
    update: (workspaceId: string, payload: { name?: string; industry?: string; customer_type?: "b2c" | "b2b" | "both" }) =>
      request<WorkspaceSummary>(`/workspaces/${workspaceId}`, { method: "PATCH", body: payload }),
    getSettings: (workspaceId: string) =>
      request<WorkspaceSettings>(`/workspaces/${workspaceId}/settings`),
    updateSettings: (
      workspaceId: string,
      payload: Partial<{
        default_model: "lite" | "pro";
        default_max_runs_per_day: number;
        default_max_steps_per_run: number;
        billing_company_name: string;
        billing_email: string;
        business_whatsapp: string;
      }>,
    ) =>
      request<WorkspaceSettings>(`/workspaces/${workspaceId}/settings`, {
        method: "PATCH",
        body: payload,
      }),
    toggleModule: (workspaceId: string, module_key: string, enabled: boolean) =>
      request<WorkspaceSettings>(`/workspaces/${workspaceId}/modules/toggle`, {
        method: "POST",
        body: { module_key, enabled },
      }),
    toggleTab: (workspaceId: string, module_key: string, tab_key: string, enabled: boolean) =>
      request<WorkspaceSettings>(`/workspaces/${workspaceId}/tabs/toggle`, {
        method: "POST",
        body: { module_key, tab_key, enabled },
      }),
    applyPreset: (workspaceId: string, preset_key: "strategy_content" | "all") =>
      request<WorkspaceSettings>(`/workspaces/${workspaceId}/modules/preset`, {
        method: "POST",
        body: { preset_key },
      }),
  },
  members: {
    list: (workspaceId: string) =>
      request<{ members: WorkspaceMember[]; my_role: string; my_user_id: string }>(
        `/workspaces/${workspaceId}/members`,
      ),
    listInvites: (workspaceId: string) =>
      request<WorkspaceInvite[]>(`/workspaces/${workspaceId}/invites`),
    createInvite: (workspaceId: string, payload: { role: "admin" | "member" | "viewer"; email?: string }) =>
      request<WorkspaceInvite>(`/workspaces/${workspaceId}/invites`, { method: "POST", body: payload }),
    addByEmail: (workspaceId: string, payload: { email: string; role: "admin" | "member" | "viewer" }) =>
      request<{ status: string; name?: string; email: string; token?: string }>(
        `/workspaces/${workspaceId}/members/add-by-email`,
        { method: "POST", body: payload },
      ),
    revokeInvite: (inviteId: string) =>
      request<{ ok: boolean }>(`/invites/${inviteId}`, { method: "DELETE" }),
    previewInvite: (token: string) =>
      request<InvitePreview>(`/invites/${token}/preview`, { auth: false }),
    acceptInvite: (token: string) =>
      request<{ workspace_id: string; workspace_name: string }>(`/invites/${token}/accept`, {
        method: "POST",
      }),
    updateRole: (workspaceId: string, memberUserId: string, role: "admin" | "member" | "viewer") =>
      request<{ ok: boolean; role: string }>(
        `/workspaces/${workspaceId}/members/${memberUserId}/role`,
        { method: "PATCH", body: { role } },
      ),
    remove: (workspaceId: string, memberUserId: string) =>
      request<{ ok: boolean }>(`/workspaces/${workspaceId}/members/${memberUserId}`, {
        method: "DELETE",
      }),
  },
  rules: {
    list: (workspaceId: string) => request<CompanyRule[]>(`/workspaces/${workspaceId}/rules`),
    create: (workspaceId: string, payload: { title: string; text: string; enabled?: boolean }) =>
      request<CompanyRule>(`/workspaces/${workspaceId}/rules`, { method: "POST", body: payload }),
    toggle: (ruleId: string, enabled: boolean) =>
      request<CompanyRule>(`/rules/${ruleId}/enabled`, { method: "PATCH", body: { enabled } }),
    remove: (ruleId: string) => request<{ ok: boolean }>(`/rules/${ruleId}`, { method: "DELETE" }),
  },
  sops: {
    list: (workspaceId: string) => request<SopItem[]>(`/workspaces/${workspaceId}/sops`),
    create: (
      workspaceId: string,
      payload: {
        title: string;
        department?: string;
        status: "draft" | "active";
        visibility: "internal" | "external";
        body: string;
      },
    ) => request<SopItem>(`/workspaces/${workspaceId}/sops`, { method: "POST", body: payload }),
    update: (
      sopId: string,
      payload: {
        title: string;
        department?: string;
        status: "draft" | "active";
        visibility: "internal" | "external";
        body: string;
      },
    ) => request<SopItem>(`/sops/${sopId}`, { method: "PATCH", body: payload }),
    remove: (sopId: string) => request<{ ok: boolean }>(`/sops/${sopId}`, { method: "DELETE" }),
    lookup: (workspaceId: string, query: string, audience: "internal" | "external") =>
      request<{ query: string; audience: string; results: SopLookupResult[] }>(
        `/workspaces/${workspaceId}/sops/lookup`,
        { method: "POST", body: { query, audience } },
      ),
  },
  knowledge: {
    listDocs: (workspaceId: string) =>
      request<KnowledgeDoc[]>(`/workspaces/${workspaceId}/knowledge/docs`),
    addDoc: (
      workspaceId: string,
      payload: {
        title: string;
        content: string;
        visibility: "internal" | "external";
        access_scope: "org" | "team" | "restricted";
        department?: string;
      },
    ) =>
      request<KnowledgeDoc>(`/workspaces/${workspaceId}/knowledge/docs`, {
        method: "POST",
        body: payload,
      }),
    removeDoc: (docId: string) =>
      request<{ ok: boolean }>(`/knowledge/docs/${docId}`, { method: "DELETE" }),
    search: (workspaceId: string, query: string, visibility?: "internal" | "external") =>
      request<KnowledgeSearchResponse>(`/workspaces/${workspaceId}/knowledge/search`, {
        method: "POST",
        body: { query, visibility: visibility || undefined },
      }),
    listCompanyMemories: (workspaceId: string) =>
      request<CompanyMemoryList>(`/workspaces/${workspaceId}/memories/company`),
    addCompanyMemory: (
      workspaceId: string,
      payload: {
        text: string;
        kind: string;
        confidence: number;
        access_scope: "org" | "team" | "restricted";
        rationale?: string;
      },
    ) =>
      request<CompanyMemory>(`/workspaces/${workspaceId}/memories/company`, {
        method: "POST",
        body: payload,
      }),
    recheckMemory: (memoryId: string) =>
      request<CompanyMemory>(`/memories/company/${memoryId}/recheck`, { method: "POST" }),
    retractMemory: (memoryId: string, reason: string) =>
      request<CompanyMemory>(`/memories/company/${memoryId}/retract`, {
        method: "POST",
        body: { reason },
      }),
    deleteMemory: (memoryId: string) =>
      request<{ ok: boolean }>(`/memories/company/${memoryId}`, { method: "DELETE" }),
    listPersonalMemories: (workspaceId: string) =>
      request<PersonalMemory[]>(`/workspaces/${workspaceId}/memories/personal`),
    addPersonalMemory: (workspaceId: string, payload: { text: string; kind: string }) =>
      request<PersonalMemory>(`/workspaces/${workspaceId}/memories/personal`, {
        method: "POST",
        body: payload,
      }),
    removePersonalMemory: (memoryId: string) =>
      request<{ ok: boolean }>(`/memories/personal/${memoryId}`, { method: "DELETE" }),
  },
  governance: {
    listLineage: (workspaceId: string) =>
      request<DecisionLineageEntry[]>(`/workspaces/${workspaceId}/governance/lineage`),
    listChecks: (workspaceId: string) =>
      request<CompetencyCheck[]>(`/workspaces/${workspaceId}/governance/checks`),
    createCheck: (
      workspaceId: string,
      payload: { question: string; expected_keywords: string[]; should_abstain: boolean },
    ) =>
      request<CompetencyCheck>(`/workspaces/${workspaceId}/governance/checks`, {
        method: "POST",
        body: payload,
      }),
    evaluateCheck: (checkId: string, candidate_answer: string) =>
      request<CompetencyCheck>(`/governance/checks/${checkId}/evaluate`, {
        method: "POST",
        body: { candidate_answer },
      }),
    deleteCheck: (checkId: string) =>
      request<{ ok: boolean }>(`/governance/checks/${checkId}`, { method: "DELETE" }),
    privacyExport: (workspaceId: string) =>
      request<PrivacyExportPack>(`/workspaces/${workspaceId}/governance/privacy-export`),
  },
  notifications: {
    list: (workspaceId: string) =>
      request<NotificationItem[]>(`/workspaces/${workspaceId}/notifications`),
    unreadCount: (workspaceId: string) =>
      request<{ count: number }>(`/workspaces/${workspaceId}/notifications/unread-count`),
    markRead: (notificationId: string) =>
      request<{ ok: boolean }>(`/notifications/${notificationId}/read`, { method: "POST" }),
    markAllRead: (workspaceId: string) =>
      request<{ updated: number }>(`/workspaces/${workspaceId}/notifications/read-all`, {
        method: "POST",
      }),
  },
  marketing: {
    catalog: (workspaceId: string) =>
      request<MarketingCatalog>(`/workspaces/${workspaceId}/marketing/catalog`),
    listCampaigns: (workspaceId: string) =>
      request<MarketingCampaign[]>(`/workspaces/${workspaceId}/campaigns`),
    createCampaign: (
      workspaceId: string,
      payload: {
        name: string;
        goal?: string;
        offer_summary?: string;
        funnel_blueprint: string;
        template_slug?: string;
      },
    ) =>
      request<MarketingCampaign>(`/workspaces/${workspaceId}/campaigns`, {
        method: "POST",
        body: payload,
      }),
    updateCampaignStatus: (campaignId: string, status: "draft" | "active" | "completed") =>
      request<MarketingCampaign>(`/campaigns/${campaignId}`, {
        method: "PATCH",
        body: { status },
      }),
    updateFunnelCard: (
      campaignId: string,
      payload: { stage_id: string; card_id: string; status: string },
    ) =>
      request<MarketingCampaign>(`/campaigns/${campaignId}/funnel-card`, {
        method: "PATCH",
        body: payload,
      }),
    deleteCampaign: (campaignId: string) =>
      request<{ ok: boolean }>(`/campaigns/${campaignId}`, { method: "DELETE" }),
    listFoundations: (workspaceId: string) =>
      request<FoundationCardRow[]>(`/workspaces/${workspaceId}/foundations`),
    saveFoundation: (
      workspaceId: string,
      payload: { stage_id: string; card_key: string; content: string; status: "draft" | "synced" },
    ) =>
      request<FoundationCardRow>(`/workspaces/${workspaceId}/foundations`, {
        method: "PUT",
        body: payload,
      }),
    syncFoundationPlaybook: (workspaceId: string, stageId: string) =>
      request<{ stage_id: string; synced_cards: number }>(
        `/workspaces/${workspaceId}/foundations/${stageId}/sync-playbook`,
        { method: "POST" },
      ),
    listStrategySessions: (workspaceId: string) =>
      request<StrategySessionRow[]>(`/workspaces/${workspaceId}/strategy-sessions`),
    createStrategySession: (
      workspaceId: string,
      payload: { template_slug?: string; title?: string; cycle_stage?: string },
    ) =>
      request<StrategySessionRow>(`/workspaces/${workspaceId}/strategy-sessions`, {
        method: "POST",
        body: payload,
      }),
    updateStrategySession: (
      sessionId: string,
      payload: { status?: "draft" | "synced" | "archived"; groups?: StrategySessionRow["groups"] },
    ) =>
      request<StrategySessionRow>(`/strategy-sessions/${sessionId}`, {
        method: "PATCH",
        body: payload,
      }),
    deleteStrategySession: (sessionId: string) =>
      request<{ ok: boolean }>(`/strategy-sessions/${sessionId}`, { method: "DELETE" }),
    listBriefs: (workspaceId: string) =>
      request<MarketingBriefRow[]>(`/workspaces/${workspaceId}/briefs`),
    createBrief: (
      workspaceId: string,
      payload: { brief_type: string; title: string; goal_prompt?: string; target_audience?: string },
    ) =>
      request<MarketingBriefRow>(`/workspaces/${workspaceId}/briefs`, {
        method: "POST",
        body: payload,
      }),
    updateBriefStatus: (briefId: string, status: "draft" | "ready_for_creative" | "sent") =>
      request<MarketingBriefRow>(`/briefs/${briefId}`, {
        method: "PATCH",
        body: { status },
      }),
    deleteBrief: (briefId: string) =>
      request<{ ok: boolean }>(`/briefs/${briefId}`, { method: "DELETE" }),
    listRecommendations: (workspaceId: string) =>
      request<MarketingRecommendationRow[]>(`/workspaces/${workspaceId}/recommendations`),
    scanRecommendations: (workspaceId: string) =>
      request<MarketingRecommendationRow[]>(`/workspaces/${workspaceId}/recommendations/scan`, {
        method: "POST",
      }),
    patchRecommendation: (recId: string, status: "open" | "accepted" | "dismissed") =>
      request<MarketingRecommendationRow>(`/recommendations/${recId}`, {
        method: "PATCH",
        body: { status },
      }),
    listDiscoverySessions: (workspaceId: string) =>
      request<DiscoverySessionRow[]>(`/workspaces/${workspaceId}/discovery-sessions`),
    createDiscovery: (
      workspaceId: string,
      payload: { mode: "company" | "client"; subject_name: string; seed_url?: string; seed_notes?: string },
    ) =>
      request<DiscoverySessionRow>(`/workspaces/${workspaceId}/discovery-sessions`, {
        method: "POST",
        body: payload,
      }),
    addDiscoveryMessage: (sessionId: string, content: string) =>
      request<DiscoverySessionRow>(`/discovery-sessions/${sessionId}/messages`, {
        method: "POST",
        body: { content },
      }),
    synthesizeDiscovery: (sessionId: string) =>
      request<DiscoverySessionRow>(`/discovery-sessions/${sessionId}/synthesize`, {
        method: "POST",
      }),
    saveDiscoveryToVault: (sessionId: string) =>
      request<{ session: DiscoverySessionRow; knowledge_doc_id: string }>(
        `/discovery-sessions/${sessionId}/save-to-vault`,
        { method: "POST" },
      ),
  },
  creative: {
    listLandingPages: (workspaceId: string) =>
      request<LandingPageRow[]>(`/workspaces/${workspaceId}/landing-pages`),
    createLandingPage: (
      workspaceId: string,
      payload: {
        title: string;
        slug?: string;
        html_content: string;
        css_content: string;
        seo_description?: string;
      },
    ) =>
      request<LandingPageRow>(`/workspaces/${workspaceId}/landing-pages`, {
        method: "POST",
        body: payload,
      }),
    publishLandingPage: (pageId: string) =>
      request<LandingPageRow>(`/landing-pages/${pageId}/publish`, { method: "POST" }),
    deleteLandingPage: (pageId: string) =>
      request<{ ok: boolean }>(`/landing-pages/${pageId}`, { method: "DELETE" }),
    listSocialPosts: (workspaceId: string) =>
      request<SocialPostRow[]>(`/workspaces/${workspaceId}/social/posts`),
    createSocialPost: (
      workspaceId: string,
      payload: {
        title: string;
        platform: string;
        format: string;
        status: string;
        scheduled_at?: string;
        caption: string;
        content_pillar?: string;
      },
    ) =>
      request<SocialPostRow>(`/workspaces/${workspaceId}/social/posts`, {
        method: "POST",
        body: payload,
      }),
    updateSocialPostStatus: (postId: string, status: string) =>
      request<SocialPostRow>(`/social/posts/${postId}`, {
        method: "PATCH",
        body: { status },
      }),
    deleteSocialPost: (postId: string) =>
      request<{ ok: boolean }>(`/social/posts/${postId}`, { method: "DELETE" }),
    listReviewLinks: (workspaceId: string) =>
      request<SocialReviewLinkRow[]>(`/workspaces/${workspaceId}/social/review-links`),
    createReviewLink: (
      workspaceId: string,
      payload: { title: string; include_ideas: boolean; expiry_days: number },
    ) =>
      request<SocialReviewLinkCreated>(`/workspaces/${workspaceId}/social/review-links`, {
        method: "POST",
        body: payload,
      }),
    revokeReviewLink: (linkId: string) =>
      request<{ ok: boolean }>(`/social/review-links/${linkId}/revoke`, { method: "POST" }),
    getBrandKit: (workspaceId: string) =>
      request<BrandKitRow>(`/workspaces/${workspaceId}/brand-kit`),
    saveBrandKit: (workspaceId: string, payload: Partial<BrandKitRow> & { company_name: string }) =>
      request<BrandKitRow>(`/workspaces/${workspaceId}/brand-kit`, {
        method: "PUT",
        body: payload,
      }),
    listDocuments: (workspaceId: string) =>
      request<BusinessDocumentRow[]>(`/workspaces/${workspaceId}/documents`),
    createDocument: (
      workspaceId: string,
      payload: {
        kind: "quotation" | "invoice" | "letter" | "proposal";
        customer_name: string;
        title: string;
        items: { name: string; qty: number; unit_price: number }[];
        discount: number;
        tax_rate: number;
        currency?: string;
      },
    ) =>
      request<BusinessDocumentRow>(`/workspaces/${workspaceId}/documents`, {
        method: "POST",
        body: payload,
      }),
    submitDocumentApproval: (docId: string) =>
      request<ApprovalQueueRow>(`/documents/${docId}/submit-approval`, { method: "POST" }),
    deleteDocument: (docId: string) =>
      request<{ ok: boolean }>(`/documents/${docId}`, { method: "DELETE" }),
    listApprovals: (workspaceId: string) =>
      request<ApprovalQueueRow[]>(`/workspaces/${workspaceId}/approvals`),
    decideApproval: (
      approvalId: string,
      payload: { decision: "approve" | "reject"; rejection_reason?: string },
    ) =>
      request<ApprovalQueueRow>(`/approvals/${approvalId}/decide`, {
        method: "POST",
        body: payload,
      }),
  },
  publicViews: {
    getLanding: (slug: string) =>
      request<PublicLandingView>(`/public/landing/${encodeURIComponent(slug)}`, { auth: false }),
    getCalendarReview: (token: string) =>
      request<PublicCalendarReview>(`/public/calendar-review/${encodeURIComponent(token)}`, {
        auth: false,
      }),
    submitPostReview: (
      token: string,
      postId: string,
      payload: { reviewer_name: string; decision: "approve" | "request_changes"; note?: string },
    ) =>
      request<SocialPostRow>(
        `/public/calendar-review/${encodeURIComponent(token)}/posts/${encodeURIComponent(postId)}/review`,
        { method: "POST", body: payload, auth: false },
      ),
    getRotator: (slug: string) =>
      request<PublicRotatorView>(`/public/rotator/${encodeURIComponent(slug)}`, { auth: false }),
    clickRotator: (
      slug: string,
      payload: { utm_source?: string; utm_medium?: string; utm_campaign?: string },
    ) =>
      request<PublicRotatorClickResult>(`/public/rotator/${encodeURIComponent(slug)}/click`, {
        method: "POST",
        body: payload,
        auth: false,
      }),
    getLeadForm: (slug: string) =>
      request<PublicLeadFormView>(`/public/forms/${encodeURIComponent(slug)}`, { auth: false }),
    previewFormQuote: (slug: string, values: Record<string, unknown>) =>
      request<QuoteCalculation>(`/public/forms/${encodeURIComponent(slug)}/quote`, {
        method: "POST",
        body: { values },
        auth: false,
      }),
    submitLeadForm: (
      slug: string,
      payload: {
        values: Record<string, unknown>;
        service_accepted?: boolean;
        marketing_accepted?: boolean;
        cross_border_accepted?: boolean;
        utm_source?: string;
      },
    ) =>
      request<PublicLeadFormSubmitResult>(`/public/forms/${encodeURIComponent(slug)}/submit`, {
        method: "POST",
        body: payload,
        auth: false,
      }),
    getBookingPage: (slug: string, date?: string) =>
      request<PublicBookingView>(
        `/public/booking/${encodeURIComponent(slug)}${date ? `?date=${encodeURIComponent(date)}` : ""}`,
        { auth: false },
      ),
    submitBooking: (
      slug: string,
      payload: {
        customer_name: string;
        customer_phone?: string;
        customer_email?: string;
        start_at: string;
        end_at?: string;
        calendar_slot_id?: string | null;
        notes?: string;
      },
    ) =>
      request<CrmBookingRow>(`/public/booking/${encodeURIComponent(slug)}/book`, {
        method: "POST",
        body: payload,
        auth: false,
      }),
    getChatbot: (slug: string) =>
      request<PublicChatbotView>(`/public/chatbot/${encodeURIComponent(slug)}`, { auth: false }),
    sendChatbotMessage: (
      slug: string,
      payload: {
        session_token: string;
        message: string;
        visitor_name?: string;
        visitor_phone?: string;
        visitor_email?: string;
      },
    ) =>
      request<PublicChatbotReply>(`/public/chatbot/${encodeURIComponent(slug)}/message`, {
        method: "POST",
        body: payload,
        auth: false,
      }),
    captureChatbotLead: (
      slug: string,
      payload: {
        session_token: string;
        name: string;
        email?: string;
        phone?: string;
        notes?: string;
      },
    ) =>
      request<{ captured: boolean; contact_id: string }>(
        `/public/chatbot/${encodeURIComponent(slug)}/lead`,
        { method: "POST", body: payload, auth: false },
      ),
  },
  crm: {
    overview: (workspaceId: string) =>
      request<CrmOverview>(`/workspaces/${workspaceId}/crm/overview`),
    listPipelines: (workspaceId: string) =>
      request<CrmPipelineRow[]>(`/workspaces/${workspaceId}/crm/pipelines`),
    listCompanies: (workspaceId: string) =>
      request<CrmCompanyRow[]>(`/workspaces/${workspaceId}/crm/companies`),
    createCompany: (
      workspaceId: string,
      payload: { name: string; domain?: string; industry?: string; website?: string; phone?: string; notes?: string },
    ) =>
      request<CrmCompanyRow>(`/workspaces/${workspaceId}/crm/companies`, { method: "POST", body: payload }),
    deleteCompany: (companyId: string) =>
      request<{ ok: boolean }>(`/crm/companies/${companyId}`, { method: "DELETE" }),
    getCompany360: (companyId: string) =>
      request<{ company: CrmCompanyRow; contacts: CrmContactRow[] }>(`/crm/companies/${companyId}/360`),
    listContacts: (workspaceId: string, search?: string) =>
      request<CrmContactRow[]>(
        `/workspaces/${workspaceId}/crm/contacts${search ? `?search=${encodeURIComponent(search)}` : ""}`,
      ),
    createContact: (
      workspaceId: string,
      payload: {
        name: string;
        phone?: string;
        email?: string;
        company?: string;
        pipeline_id?: string;
        stage_id?: string;
        deal_value?: number;
        tags?: string[];
        notes?: string;
      },
    ) =>
      request<CrmContactRow>(`/workspaces/${workspaceId}/crm/contacts`, { method: "POST", body: payload }),
    updateContact: (
      contactId: string,
      payload: { stage_id?: string; deal_value?: number; notes?: string; tags?: string[]; opted_out?: boolean },
    ) =>
      request<CrmContactRow>(`/crm/contacts/${contactId}`, { method: "PATCH", body: payload }),
    deleteContact: (contactId: string) =>
      request<{ ok: boolean }>(`/crm/contacts/${contactId}`, { method: "DELETE" }),
    getContact360: (contactId: string) =>
      request<CrmContact360>(`/crm/contacts/${contactId}/360`),
    listTasks: (workspaceId: string, contactId?: string) =>
      request<CrmTaskRow[]>(
        `/workspaces/${workspaceId}/crm/tasks${contactId ? `?contact_id=${encodeURIComponent(contactId)}` : ""}`,
      ),
    createTask: (
      workspaceId: string,
      payload: { title: string; contact_id?: string; description?: string; due_at?: string },
    ) =>
      request<CrmTaskRow>(`/workspaces/${workspaceId}/crm/tasks`, { method: "POST", body: payload }),
    toggleTask: (taskId: string, completed: boolean) =>
      request<CrmTaskRow>(`/crm/tasks/${taskId}`, { method: "PATCH", body: { completed } }),
    deleteTask: (taskId: string) =>
      request<{ ok: boolean }>(`/crm/tasks/${taskId}`, { method: "DELETE" }),
    listQuickReplies: (workspaceId: string) =>
      request<CrmQuickReplyRow[]>(`/workspaces/${workspaceId}/crm/quick-replies`),
    createQuickReply: (
      workspaceId: string,
      payload: { shortcut: string; title: string; body: string },
    ) =>
      request<CrmQuickReplyRow>(`/workspaces/${workspaceId}/crm/quick-replies`, { method: "POST", body: payload }),
    getSettings: (workspaceId: string) =>
      request<CrmSettingsRow>(`/workspaces/${workspaceId}/crm/settings`),
    updateSettings: (
      workspaceId: string,
      payload: { escalation_keywords?: string[]; default_currency?: string },
    ) =>
      request<CrmSettingsRow>(`/workspaces/${workspaceId}/crm/settings`, { method: "PATCH", body: payload }),
    listStageSuggestions: (workspaceId: string, status?: string) =>
      request<CrmStageSuggestionRow[]>(
        `/workspaces/${workspaceId}/crm/stage-suggestions${status ? `?status=${encodeURIComponent(status)}` : ""}`,
      ),
    resolveStageSuggestion: (suggestionId: string, action: "approve" | "dismiss") =>
      request<CrmStageSuggestionRow>(`/crm/stage-suggestions/${suggestionId}/resolve`, {
        method: "POST",
        body: { action },
      }),
    listRotators: (workspaceId: string) =>
      request<CrmRotatorRow[]>(`/workspaces/${workspaceId}/crm/rotators`),
    createRotator: (
      workspaceId: string,
      payload: {
        name: string;
        slug: string;
        mode: "round_robin" | "random" | "sequential";
        operators: { name: string; phone: string; active?: boolean }[];
        message_template?: string;
      },
    ) =>
      request<CrmRotatorRow>(`/workspaces/${workspaceId}/crm/rotators`, { method: "POST", body: payload }),
    deleteRotator: (rotatorId: string) =>
      request<{ ok: boolean }>(`/crm/rotators/${rotatorId}`, { method: "DELETE" }),
    listRotatorClicks: (rotatorId: string) =>
      request<CrmRotatorClickRow[]>(`/crm/rotators/${rotatorId}/clicks`),
    listForms: (workspaceId: string) =>
      request<CrmLeadFormRow[]>(`/workspaces/${workspaceId}/crm/forms`),
    createForm: (
      workspaceId: string,
      payload: {
        name: string;
        slug: string;
        title?: string;
        description?: string;
        pipeline_id?: string;
        stage_id?: string;
        fields: CrmLeadFormField[];
        design?: Record<string, unknown>;
        after_submit_action?: "message" | "redirect" | "whatsapp";
        success_message?: string;
        whatsapp_number?: string;
        unbundled_consent?: Record<string, unknown>;
      },
    ) =>
      request<CrmLeadFormRow>(`/workspaces/${workspaceId}/crm/forms`, { method: "POST", body: payload }),
    deleteForm: (formId: string) =>
      request<{ ok: boolean }>(`/crm/forms/${formId}`, { method: "DELETE" }),
    listFormSessions: (formId: string) =>
      request<CrmFormSessionRow[]>(`/crm/forms/${formId}/sessions`),
    listCatalog: (workspaceId: string) =>
      request<CrmCatalogItemRow[]>(`/workspaces/${workspaceId}/crm/catalog`),
    createCatalogItem: (
      workspaceId: string,
      payload: { name: string; category?: string; price: number; currency?: string; description?: string },
    ) =>
      request<CrmCatalogItemRow>(`/workspaces/${workspaceId}/crm/catalog`, { method: "POST", body: payload }),
    deleteCatalogItem: (itemId: string) =>
      request<{ ok: boolean }>(`/crm/catalog/${itemId}`, { method: "DELETE" }),
    listBookingPages: (workspaceId: string) =>
      request<CrmBookingPageRow[]>(`/workspaces/${workspaceId}/crm/booking-pages`),
    createBookingPage: (
      workspaceId: string,
      payload: {
        name: string;
        slug: string;
        description?: string;
        duration_minutes: number;
        start_time: string;
        end_time: string;
        working_days?: number[];
        location_type: "in_person" | "google_meet" | "whatsapp_call";
        location_label?: string;
      },
    ) =>
      request<CrmBookingPageRow>(`/workspaces/${workspaceId}/crm/booking-pages`, { method: "POST", body: payload }),
    deleteBookingPage: (pageId: string) =>
      request<{ ok: boolean }>(`/crm/booking-pages/${pageId}`, { method: "DELETE" }),
    listCalendarSlots: (workspaceId: string) =>
      request<CrmCalendarSlotRow[]>(`/workspaces/${workspaceId}/crm/calendar-slots`),
    createCalendarSlot: (
      workspaceId: string,
      payload: {
        kind: "open_slot" | "class_program" | "blocked";
        title: string;
        recurrence: "single" | "weekly";
        date?: string;
        start_time: string;
        end_time: string;
        capacity?: number;
        price?: number;
        booking_page_id?: string;
      },
    ) =>
      request<CrmCalendarSlotRow>(`/workspaces/${workspaceId}/crm/calendar-slots`, { method: "POST", body: payload }),
    listBookings: (workspaceId: string) =>
      request<CrmBookingRow[]>(`/workspaces/${workspaceId}/crm/bookings`),
    updateBooking: (
      bookingId: string,
      payload: { status?: "confirmed" | "completed" | "cancelled"; checked_in?: boolean },
    ) =>
      request<CrmBookingRow>(`/crm/bookings/${bookingId}`, { method: "PATCH", body: payload }),
    listChatbots: (workspaceId: string) =>
      request<CrmChatbotRow[]>(`/workspaces/${workspaceId}/crm/chatbots`),
    createChatbot: (
      workspaceId: string,
      payload: {
        name: string;
        slug: string;
        welcome_message: string;
        starter_prompts?: string[];
        whatsapp_handoff_phone?: string;
        lead_capture_enabled?: boolean;
      },
    ) =>
      request<CrmChatbotRow>(`/workspaces/${workspaceId}/crm/chatbots`, { method: "POST", body: payload }),
    deleteChatbot: (botId: string) =>
      request<{ ok: boolean }>(`/crm/chatbots/${botId}`, { method: "DELETE" }),
    listChatbotSessions: (botId: string) =>
      request<CrmChatbotSessionRow[]>(`/crm/chatbots/${botId}/sessions`),
    listTickets: (workspaceId: string) =>
      request<{ stages: CrmTicketStage[]; tickets: CrmTicketRow[] }>(`/workspaces/${workspaceId}/crm/tickets`),
    createTicket: (
      workspaceId: string,
      payload: {
        contact_id: string;
        title: string;
        description?: string;
        priority: "urgent" | "high" | "medium" | "low";
        category: "billing_refund" | "delivery" | "technical" | "complaint" | "general";
      },
    ) =>
      request<CrmTicketRow>(`/workspaces/${workspaceId}/crm/tickets`, { method: "POST", body: payload }),
    classifyTicket: (workspaceId: string, text: string) =>
      request<TicketClassification>(`/workspaces/${workspaceId}/crm/tickets/classify`, {
        method: "POST",
        body: { text },
      }),
    updateTicket: (
      ticketId: string,
      payload: { stage?: string; priority?: string; resolution_summary?: string; mark_reviewed?: boolean },
    ) =>
      request<CrmTicketRow>(`/crm/tickets/${ticketId}`, { method: "PATCH", body: payload }),
    deleteTicket: (ticketId: string) =>
      request<{ ok: boolean }>(`/crm/tickets/${ticketId}`, { method: "DELETE" }),
  },
  supportFeedback: {
    get: () => request<{ doc: SupportDocRow; archives: SupportArchiveRow[] }>("/support/feedback"),
    append: (payload: {
      kind: "bug" | "request";
      title: string;
      summary: string;
      steps_or_context?: string;
      severity?: "low" | "medium" | "high";
      page_path?: string;
      workspace_name?: string;
    }) => request<SupportDocRow>("/support/feedback/append", { method: "POST", body: payload }),
    archive: (title?: string) =>
      request<SupportArchiveRow>("/support/feedback/archive", { method: "POST", body: { title } }),
  },
};

export interface MarketingCatalog {
  pillars: { id: string; letter: string; title: string; tagline: string }[];
  checklist_sections: { id: string; pillar: string; title: string; phase: string }[];
  foundation_card_defs: { cardKey: string; stageId: string; title: string; hint: string; segment: string }[];
  funnel_blueprints: { key: string; title: string; summary: string; popular?: boolean }[];
  campaign_templates: { slug: string; title: string; summary: string }[];
  brief_templates: { slug: string; briefType: string; title: string; summary: string }[];
  strategy_templates: { slug: string; title: string; summary: string; shelf: string; cycleStage: string }[];
}

export interface FunnelCardItem {
  id: string;
  code: string;
  title: string;
  assetKind: string;
  toolLabel: string;
  status: string;
  goal: string;
  hook: string;
  cta: string;
  owner: string;
}

export interface MarketingCampaign {
  id: string;
  name: string;
  slug: string;
  goal: string | null;
  offer_summary: string | null;
  status: "draft" | "active" | "completed";
  funnel_blueprint: string | null;
  funnel_steps: { id: string; label: string; cards: FunnelCardItem[] }[];
  proposed_deliverables: { id: string; title: string; folder: string; description: string; status: string }[];
  updated_at: string;
}

export interface FoundationCardRow {
  id: string;
  stage_id: string;
  card_key: string;
  content: string;
  status: "draft" | "synced";
  updated_at: string;
}

export interface StrategySessionRow {
  id: string;
  template_slug: string | null;
  title: string;
  summary: string;
  cycle_stage: string;
  status: "draft" | "synced" | "archived";
  groups: {
    heading: string;
    hint: string;
    cards: { cardId: string; title: string; hint: string; content: string; status: string }[];
  }[];
  updated_at: string;
}

export interface MarketingBriefRow {
  id: string;
  brief_type: string;
  template_slug: string | null;
  title: string;
  summary: string | null;
  goal_prompt: string;
  status: "draft" | "ready_for_creative" | "sent";
  used_strategy_report: boolean;
  context_sources: string[];
  groups: {
    heading: string;
    hint: string;
    cards: { cardId: string; title: string; content: string; prefilledFromFoundation?: boolean }[];
  }[];
  updated_at: string;
}

export interface MarketingRecommendationRow {
  id: string;
  dedup_key: string;
  kind: string;
  severity: "high" | "medium" | "low";
  title: string;
  summary: string;
  evidence: string;
  target_tab: string | null;
  action_label: string;
  status: "open" | "accepted" | "dismissed";
}

export interface DiscoverySessionRow {
  id: string;
  mode: "company" | "client";
  subject_name: string;
  seed_url: string | null;
  messages: { id: string; role: string; content: string; createdAt: string }[];
  status: string;
  draft_title: string | null;
  draft_summary: string | null;
  draft_markdown: string | null;
  saved_doc_id: string | null;
  updated_at: string;
}

export interface LandingPageRow {
  id: string;
  title: string;
  slug: string;
  status: "draft" | "published";
  html_content: string;
  css_content: string;
  accent_color: string;
  seo_description: string | null;
  views_count: number;
  version_count: number;
  published_at: string | null;
  updated_at: string;
}

export interface SocialPostRow {
  id: string;
  title: string;
  platform: string;
  format: string;
  status: string;
  scheduled_at: string | null;
  caption: string;
  content_pillar: string | null;
  review_note: string | null;
  reviewed_by_name: string | null;
  review_bucket: "waiting" | "approved" | "changes_requested";
  updated_at: string;
}

export interface SocialReviewLinkRow {
  id: string;
  title: string;
  token_prefix: string;
  include_ideas: boolean;
  expires_at: string;
  revoked_at: string | null;
}

export interface SocialReviewLinkCreated {
  id: string;
  title: string;
  token: string;
  token_prefix: string;
  expires_at: string;
  public_path: string;
}

export interface BrandKitRow {
  workspace_id: string;
  company_name: string;
  tagline: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  bank_details: string | null;
  signature_name: string | null;
  signature_title: string | null;
  accent_color: string | null;
  brand_voice_tone: string | null;
}

export interface BusinessDocumentRow {
  id: string;
  doc_number: string;
  kind: "quotation" | "invoice" | "letter" | "proposal";
  customer_name: string;
  title: string;
  items: { name: string; qty: number; unit_price: number; total: number }[];
  currency: string;
  subtotal: number;
  discount: number;
  tax_rate: number;
  tax_amount: number;
  total: number;
  total_formatted: string;
  valid_until: string | null;
  status: string;
  created_at: string;
}

export interface ApprovalQueueRow {
  id: string;
  kind: string;
  status: "pending" | "approved" | "rejected";
  title: string;
  summary: string;
  document_id: string | null;
  customer_name: string;
  draft_message: string;
  requested_by: string;
  reviewed_by: string | null;
  rejection_reason: string | null;
  created_at: string;
}

export interface PublicLandingView {
  title: string;
  slug: string;
  html_content: string;
  css_content: string;
  accent_color: string;
  seo_title: string;
  seo_description: string | null;
  published_at: string | null;
  views_count: number;
}

export interface PublicCalendarReview {
  title: string;
  workspace_name: string;
  expires_at: string;
  counts: { total: number; waiting: number; approved: number; changes_requested: number };
  posts: SocialPostRow[];
}

export interface CrmPipelineStage {
  id: string;
  name: string;
  color: string;
  order: number;
}

export interface CrmPipelineRow {
  id: string;
  workspace_id: string;
  name: string;
  stages: CrmPipelineStage[];
  is_default: boolean;
}

export interface CrmOverview {
  contacts: number;
  companies: number;
  open_pipeline_value: number;
  won_revenue: number;
  open_tickets: number;
  escalated_tickets: number;
  upcoming_bookings: number;
  active_forms: number;
  active_rotators: number;
  active_chatbots: number;
}

export interface CrmCompanyRow {
  id: string;
  name: string;
  domain: string | null;
  industry: string | null;
  size: string | null;
  website: string | null;
  phone: string | null;
  notes: string | null;
  tags: string[];
  contact_count?: number;
  open_pipeline_value?: number;
  won_revenue?: number;
}

export interface CrmContactRow {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  company: string | null;
  company_id: string | null;
  pipeline_id: string;
  stage_id: string;
  deal_value: number | null;
  currency: string;
  tags: string[];
  notes: string | null;
  source: string;
  won_at: string | null;
  opted_out: boolean;
  created_at: string;
}

export interface CrmTaskRow {
  id: string;
  contact_id: string | null;
  title: string;
  description: string | null;
  due_at: string | null;
  completed: boolean;
}

export interface CrmQuickReplyRow {
  id: string;
  shortcut: string;
  title: string;
  body: string;
}

export interface CrmSettingsRow {
  escalation_keywords: string[];
  default_currency: string;
  tag_definitions: { name: string; color: string }[];
  contact_field_definitions: { key: string; label: string; type: string; options?: string[]; required?: boolean }[];
}

export interface CrmStageSuggestionRow {
  id: string;
  contact_id: string;
  from_stage_id: string;
  to_stage_id: string;
  reason: string;
  status: "pending" | "approved" | "dismissed";
}

export interface CrmContact360 {
  contact: CrmContactRow;
  company: CrmCompanyRow | null;
  tasks: CrmTaskRow[];
  bookings: { id: string; booking_page_name: string | null; start_at: string; end_at: string; status: string }[];
  tickets: { id: string; ticket_number: string; title: string; stage: string; priority: string; requires_human_review: boolean }[];
  conversations: { id: string; mode: string; status: string; last_message_preview: string | null }[];
  stage_suggestions: CrmStageSuggestionRow[];
}

export interface CrmRotatorRow {
  id: string;
  name: string;
  slug: string;
  mode: "round_robin" | "random" | "sequential";
  status: "active" | "paused";
  operators: { id?: string; name: string; phone: string; active?: boolean }[];
  message_template: string | null;
  clicks: number;
}

export interface CrmRotatorClickRow {
  id: string;
  operator_name: string;
  operator_phone: string;
  utm_source: string | null;
  created_at: string;
}

export interface CrmLeadFormField {
  id: string;
  label: string;
  type: string;
  required: boolean;
  mapTo?: string;
  options?: string[];
  pricingMode?: "none" | "fixed_option" | "per_unit" | "multiplier";
  unitPrice?: number;
  unitLabel?: string;
  optionPrices?: Record<string, number>;
}

export interface CrmLeadFormRow {
  id: string;
  name: string;
  slug: string;
  title: string | null;
  description: string | null;
  status: "active" | "paused";
  fields: CrmLeadFormField[];
  design: Record<string, unknown>;
  after_submit_action: string;
  submissions_count: number;
}

export interface CrmFormSessionRow {
  id: string;
  status: string;
  lead_name: string | null;
  lead_phone: string | null;
  lead_email: string | null;
  contact_id: string | null;
  submitted_at: string | null;
}

export interface CrmCatalogItemRow {
  id: string;
  name: string;
  category: string | null;
  price: number;
  currency: string;
  description: string | null;
  active: boolean;
}

export interface CrmBookingPageRow {
  id: string;
  name: string;
  slug: string;
  title: string;
  description: string | null;
  duration_minutes: number;
  working_days: number[];
  start_time: string;
  end_time: string;
  location_type: string;
  location_label: string | null;
  status: string;
  bookings_count: number;
}

export interface CrmCalendarSlotRow {
  id: string;
  kind: string;
  title: string;
  recurrence: string;
  date: string | null;
  start_time: string;
  end_time: string;
  capacity: number | null;
  price: number | null;
}

export interface CrmBookingRow {
  id: string;
  booking_page_name: string | null;
  customer_name: string;
  customer_phone: string | null;
  customer_email: string | null;
  start_at: string;
  end_at: string;
  status: "confirmed" | "completed" | "cancelled";
  checked_in: boolean;
  contact_id: string | null;
}

export interface CrmChatbotRow {
  id: string;
  name: string;
  slug: string;
  status: string;
  welcome_message: string;
  starter_prompts: string[];
  lead_capture_enabled: boolean;
  whatsapp_handoff_phone: string | null;
  session_count: number;
  message_count: number;
  lead_count: number;
}

export interface CrmChatbotSessionRow {
  id: string;
  visitor_name: string | null;
  visitor_phone: string | null;
  visitor_message_count: number;
  last_message_at: string;
  messages: { id: string; role: string; content: string; createdAt: string }[];
}

export interface CrmTicketStage {
  id: string;
  name: string;
  color: string;
  order: number;
}

export interface CrmTicketRow {
  id: string;
  ticket_number: string;
  contact_id: string;
  contact_name: string | null;
  title: string;
  description: string | null;
  stage: string;
  priority: "urgent" | "high" | "medium" | "low";
  category: string;
  source: string;
  created_by_ai: boolean;
  requires_human_review: boolean;
  review_reason: string | null;
  resolution_summary: string | null;
  sla_due_at: string;
  resolved_at: string | null;
}

export interface TicketClassification {
  is_support_issue: boolean;
  category: string;
  priority: string;
  requires_human_review: boolean;
  review_reason: string | null;
  suggested_stage: string;
  suggested_title: string;
}

export interface SupportDocRow {
  id: string;
  content: string;
  entry_count: number;
  updated_at: number;
}

export interface SupportArchiveRow {
  id: string;
  title: string;
  entry_count: number;
  archived_at: number;
}

export interface QuoteCalculation {
  enabled: boolean;
  currency: string;
  total: number;
  minTotal: number;
  maxTotal: number;
  formatted?: string;
  breakdown: { label: string; amount: number; detail?: string }[];
}

export interface PublicRotatorView {
  name: string;
  slug: string;
  mode: string;
  active_operator_count: number;
  clicks: number;
}

export interface PublicRotatorClickResult {
  click_id: string;
  operator_name: string;
  operator_phone: string;
  message: string;
  wa_url: string;
}

export interface PublicLeadFormView {
  name: string;
  slug: string;
  title: string;
  description: string | null;
  fields: CrmLeadFormField[];
  design: Record<string, unknown>;
  submit_button_text: string;
  after_submit_action: string;
  unbundled_consent?: {
    enabled?: boolean;
    requireServiceConsent?: boolean;
    serviceConsentLabel?: string;
    marketingConsentEnabled?: boolean;
    marketingConsentLabel?: string;
  } | null;
}

export interface PublicLeadFormSubmitResult {
  contact_id: string;
  session_id: string;
  quote: QuoteCalculation;
  after_submit_action: string;
  success_message: string;
  redirect_url: string | null;
  wa_url: string | null;
}

export interface PublicBookingSlot {
  start_at: string;
  end_at: string;
  label: string;
  available: boolean;
  remaining_seats: number;
  calendar_slot_id: string | null;
  kind: string;
}

export interface PublicBookingView {
  page: {
    name: string;
    slug: string;
    title: string;
    description: string | null;
    duration_minutes: number;
    location_type: string;
    location_label: string | null;
    whatsapp_number: string | null;
  };
  date: string;
  slots: PublicBookingSlot[];
}

export interface PublicChatbotView {
  name: string;
  slug: string;
  welcome_message: string;
  starter_prompts: string[];
  lead_capture_enabled: boolean;
  whatsapp_handoff_phone: string | null;
}

export interface PublicChatbotReply {
  reply: string;
  session_token: string;
  visitor_message_count: number;
  ticket_created: boolean;
  ticket_number: string | null;
  escalated_to_human: boolean;
  messages: { id: string; role: string; content: string; createdAt: string }[];
}
