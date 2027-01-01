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
};
