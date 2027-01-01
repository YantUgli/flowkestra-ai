import type { ActionCtx } from "../_generated/server";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import type { ToolDefinition } from "./gateway";
import { getProviderForSlug, PROVIDER_LABELS } from "./integrations";
import { EXTRA_TOOL_DEFS, runExtraIntegrationTool } from "./integration_tools_extra";

type WorkspaceConn = {
  _id: Id<"workspaceConnections">;
  agentId?: Id<"agents">;
  provider: string;
  accountLabel: string;
  baseUrl?: string;
  accessToken: string;
  refreshToken?: string;
  secondarySecret?: string;
  expiresAt?: number;
};

const TOOL_NAME_TO_SLUG: Record<string, string> = {
  notion_action: "notion",
  trello_action: "trello",
  github_action: "github",
  google_docs_action: "google-docs",
  google_drive_action: "google-drive",
  google_sheets_action: "google-sheets",
  gmail_action: "gmail",
  google_calendar_action: "google-calendar",
  google_analytics_action: "google-analytics",
  canva_action: "canva",
  figma_action: "figma",
  linkedin_action: "linkedin",
  outlook_action: "outlook",
  cloudflare_action: "cloudflare",
  paypal_action: "paypal",
  microsoft_teams_action: "microsoft-teams",
  discord_action: "discord",
  slack_action: "slack",
  linear_action: "linear",
  jira_action: "jira",
  hubspot_action: "hubspot",
  salesforce_action: "salesforce",
  stripe_action: "stripe",
  zendesk_action: "zendesk",
  asana_action: "asana",
};

/** Allowlist of strictly read-only actions per integration tool (fail-closed for all others). */
export const READ_ONLY_ACTIONS_BY_TOOL: Record<string, ReadonlySet<string>> = {
  notion_action: new Set(["search", "read_page"]),
  trello_action: new Set(["list_boards", "list_lists", "list_cards"]),
  github_action: new Set(["search_repos", "list_issues"]),
  google_drive_action: new Set(["search_files", "list_files", "read_file"]),
  google_docs_action: new Set(["read_doc"]),
  google_sheets_action: new Set(["read_range"]),
  gmail_action: new Set(["search_messages", "read_message"]),
  google_calendar_action: new Set(["list_events"]),
  google_analytics_action: new Set(["list_properties", "run_report"]),
  canva_action: new Set(["list_designs", "get_design"]),
  figma_action: new Set(["get_file", "list_comments"]),
  slack_action: new Set(["list_channels", "read_history"]),
  discord_action: new Set(["read_messages"]),
  linkedin_action: new Set(["get_profile"]),
  outlook_action: new Set(["search_messages", "read_message"]),
  microsoft_teams_action: new Set(["list_teams", "list_channels", "read_messages"]),
  cloudflare_action: new Set(["list_zones", "list_dns_records", "list_workers"]),
  paypal_action: new Set(["list_invoices", "get_order", "list_transactions"]),
  linear_action: new Set(["list_teams", "search_issues"]),
  jira_action: new Set(["search_issues"]),
  hubspot_action: new Set(["search_contacts", "search_deals"]),
  salesforce_action: new Set(["query_soql"]),
  stripe_action: new Set(["list_customers", "list_charges", "list_invoices", "list_subscriptions"]),
  zendesk_action: new Set(["search_tickets", "get_ticket"]),
  asana_action: new Set(["list_projects", "list_tasks"]),
};

export type IntegrationToolsetOptions = {
  readOnlyOnly?: boolean;
  allowedSlugs?: readonly string[];
};

const READ_ONLY_SUFFIX = " (Read-only mode: lookup actions only.)";

function cloneReadOnlyToolDef(base: ToolDefinition): ToolDefinition | null {
  const allowedActions = READ_ONLY_ACTIONS_BY_TOOL[base.function.name];
  if (!allowedActions || allowedActions.size === 0) return null;

  const params = base.function.parameters as {
    properties?: Record<string, Record<string, unknown>>;
    [key: string]: unknown;
  };
  const properties = params.properties;
  const actionProp = properties?.action;
  const rawEnum = Array.isArray(actionProp?.enum) ? actionProp.enum : [];
  const filteredEnum = rawEnum.filter(
    (item): item is string => typeof item === "string" && allowedActions.has(item),
  );
  if (filteredEnum.length === 0) return null;

  return {
    ...base,
    function: {
      ...base.function,
      description: `${base.function.description}${READ_ONLY_SUFFIX}`,
      parameters: {
        ...params,
        properties: {
          ...properties,
          action: {
            ...actionProp,
            enum: filteredEnum,
          },
        },
      },
    },
  };
}

export function isReadOnlyIntegrationActionAllowed(toolName: string, action: string): boolean {
  const allowed = READ_ONLY_ACTIONS_BY_TOOL[toolName];
  return Boolean(allowed && allowed.has(action));
}

const TOOL_DEFS: Record<string, ToolDefinition> = {
  ...EXTRA_TOOL_DEFS,
  notion: {
    type: "function",
    function: {
      name: "notion_action",
      description: "Search Notion pages/databases, read page content, create pages, or append text.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["search", "read_page", "create_page", "append_text"] },
          query: { type: "string" },
          pageId: { type: "string" },
          parentId: { type: "string", description: "Parent page or database ID for create_page" },
          title: { type: "string" },
          text: { type: "string" },
        },
        required: ["action"],
      },
    },
  },
  trello: {
    type: "function",
    function: {
      name: "trello_action",
      description: "List Trello boards, lists, and cards, create cards, or move cards across lists.",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["list_boards", "list_lists", "list_cards", "create_card", "move_card"],
          },
          boardId: { type: "string" },
          listId: { type: "string" },
          cardId: { type: "string" },
          name: { type: "string" },
          desc: { type: "string" },
        },
        required: ["action"],
      },
    },
  },
  github: {
    type: "function",
    function: {
      name: "github_action",
      description: "Search GitHub repositories, list issues, create issues, or add comments.",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["search_repos", "list_issues", "create_issue", "comment_issue"],
          },
          query: { type: "string" },
          owner: { type: "string" },
          repo: { type: "string" },
          issueNumber: { type: "number" },
          title: { type: "string" },
          body: { type: "string" },
        },
        required: ["action"],
      },
    },
  },
  "google-drive": {
    type: "function",
    function: {
      name: "google_drive_action",
      description:
        "Search Google Drive files by name or content, list recent/folder files, read Docs/Sheets/Slides/text file contents, or duplicate a file.",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["search_files", "list_files", "read_file", "copy_file"],
          },
          query: { type: "string", description: "Keywords to match file name or content" },
          folderId: { type: "string", description: "Optional Drive folder ID for list_files" },
          fileId: { type: "string", description: "Google Drive file ID for read_file or copy_file" },
          newTitle: { type: "string" },
          limit: { type: "number", description: "Max files to return (1-50, default 15)" },
        },
        required: ["action"],
      },
    },
  },
  "google-docs": {
    type: "function",
    function: {
      name: "google_docs_action",
      description: "Read, create, replace placeholders in, or append text to a Google Doc.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["read_doc", "create_doc", "replace_text", "append_text"] },
          documentId: { type: "string" },
          title: { type: "string" },
          text: { type: "string" },
          replacements: {
            type: "array",
            items: {
              type: "object",
              properties: {
                find: { type: "string" },
                replace: { type: "string" },
              },
              required: ["find", "replace"],
            },
          },
        },
        required: ["action"],
      },
    },
  },
  "google-sheets": {
    type: "function",
    function: {
      name: "google_sheets_action",
      description: "Read ranges, append rows, or update cells in Google Sheets.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["read_range", "append_row", "update_range"] },
          spreadsheetId: { type: "string" },
          range: { type: "string", description: "A1 range like Sheet1!A1:D10" },
          values: {
            type: "array",
            items: { type: "array", items: { type: "string" } },
          },
        },
        required: ["action", "spreadsheetId", "range"],
      },
    },
  },
  gmail: {
    type: "function",
    function: {
      name: "gmail_action",
      description: "Search, read, draft, or send emails via Gmail.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["search_messages", "read_message", "create_draft", "send_email"] },
          query: { type: "string" },
          messageId: { type: "string" },
          to: { type: "string" },
          subject: { type: "string" },
          body: { type: "string" },
        },
        required: ["action"],
      },
    },
  },
  "google-calendar": {
    type: "function",
    function: {
      name: "google_calendar_action",
      description: "List upcoming Google Calendar events or create a new event.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["list_events", "create_event"] },
          timeMin: { type: "string", description: "ISO datetime" },
          timeMax: { type: "string", description: "ISO datetime" },
          summary: { type: "string" },
          description: { type: "string" },
          startTime: { type: "string", description: "ISO datetime" },
          endTime: { type: "string", description: "ISO datetime" },
        },
        required: ["action"],
      },
    },
  },
};

function parseArgs(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

async function safeFetchJson(url: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: unknown }> {
  const resp = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });
  const text = await resp.text().catch(() => "");
  let data: unknown = text;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    // Keep text fallback
  }
  return { ok: resp.ok, status: resp.status, data };
}

async function safeFetchText(url: string, init?: RequestInit): Promise<{ ok: boolean; status: number; text: string }> {
  const resp = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });
  const text = await resp.text().catch(() => "");
  return { ok: resp.ok, status: resp.status, text };
}

const DRIVE_FILLER_TOKENS = new Set([
  "file",
  "files",
  "doc",
  "docs",
  "document",
  "documents",
  "sheet",
  "sheets",
  "spreadsheet",
  "spreadsheets",
  "slide",
  "slides",
  "presentation",
  "pdf",
  "folder",
  "folders",
  "google",
  "drive",
]);

export function escapeDriveQueryTerm(raw: string): string {
  return raw.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

export function extractDriveTokens(
  rawQuery: string,
  stripFillerWords = false,
): string[] {
  const rawTokens = rawQuery
    .trim()
    .split(/\s+/)
    .map((t) => t.replace(/^["']+|["']+$/g, "").trim())
    .filter((t) => t.length > 0)
    .slice(0, 6);
  if (!stripFillerWords || rawTokens.length <= 1) return rawTokens;
  const core = rawTokens.filter((t) => !DRIVE_FILLER_TOKENS.has(t.toLowerCase()));
  return core.length > 0 ? core : rawTokens;
}

export function buildDriveSearchFilter(
  rawQuery: string,
  opts: { stripFillerWords?: boolean; joinWith?: "and" | "or" } = {},
): string {
  const tokens = extractDriveTokens(rawQuery, opts.stripFillerWords ?? false);
  if (tokens.length === 0) return "trashed = false";
  const joiner = opts.joinWith === "or" ? " or " : " and ";
  const clauses = tokens.map((token) => {
    const escaped = escapeDriveQueryTerm(token);
    return `(name contains '${escaped}' or fullText contains '${escaped}')`;
  });
  return `(${clauses.join(joiner)}) and trashed = false`;
}

function formatGoogleApiError(
  service: string,
  status: number,
  data: unknown,
  slug?: string,
  isProjectAgent = false,
): string {
  const errObj =
    typeof data === "object" && data !== null && "error" in data
      ? (data as { error?: { message?: string; status?: string } }).error
      : undefined;
  const detail = errObj?.message || (typeof data === "string" ? data : "");
  const hint =
    status === 401
      ? "Google authorization expired or was revoked. Reconnect Google in Settings -> Integrations."
      : status === 403
        ? "Permission denied or API disabled in Google Cloud Console. Ensure Google Drive / Docs API is enabled and reconnect Google if needed."
        : undefined;
  const providerLabel = PROVIDER_LABELS.google ?? "Google Workspace";
  return JSON.stringify({
    ...(status === 401
      ? {
          ok: false,
          errorCode: "INTEGRATION_RECONNECT_REQUIRED",
          provider: "google",
          providerLabel,
          ...(slug ? { slug } : {}),
          isProjectAgent,
          message: `${providerLabel} authorization expired or was revoked.`,
        }
      : {}),
    error: `${service} API returned HTTP ${status}${detail ? `: ${detail}` : ""}`,
    ...(hint ? { hint } : {}),
  }).slice(0, 4000);
}

type GoogleDocElement = {
  paragraph?: {
    paragraphStyle?: { namedStyleType?: string };
    bullet?: unknown;
    elements?: Array<{ textRun?: { content?: string } }>;
  };
  table?: {
    tableRows?: Array<{
      tableCells?: Array<{
        content?: GoogleDocElement[];
      }>;
    }>;
  };
};

export function extractGoogleDocMarkdown(data: unknown): {
  title: string;
  content: string;
} {
  const doc =
    typeof data === "object" && data !== null
      ? (data as {
          title?: string;
          body?: { content?: GoogleDocElement[] };
        })
      : {};
  const title = typeof doc.title === "string" ? doc.title : "Untitled Document";
  const blocks: string[] = [];

  const renderParagraph = (p: NonNullable<GoogleDocElement["paragraph"]>) => {
    const raw = (p.elements ?? [])
      .map((el) => el.textRun?.content ?? "")
      .join("")
      .replace(/\n+$/, "");
    if (!raw.trim()) return "";
    const style = p.paragraphStyle?.namedStyleType ?? "";
    const headingMatch = /^HEADING_([1-6])$/.exec(style);
    if (headingMatch) {
      return `${"#".repeat(Number(headingMatch[1]))} ${raw.trim()}`;
    }
    if (style === "TITLE") return `# ${raw.trim()}`;
    if (style === "SUBTITLE") return `*${raw.trim()}*`;
    if (p.bullet) return `- ${raw.trim()}`;
    return raw;
  };

  for (const item of doc.body?.content ?? []) {
    if (item.paragraph) {
      const line = renderParagraph(item.paragraph);
      if (line) blocks.push(line);
    } else if (item.table?.tableRows) {
      const rows = item.table.tableRows.map((row) =>
        (row.tableCells ?? [])
          .map((cell) =>
            (cell.content ?? [])
              .map((el) => (el.paragraph ? renderParagraph(el.paragraph) : ""))
              .filter(Boolean)
              .join(" ")
              .replace(/\|/g, "\\|")
              .replace(/\n+/g, " "),
          )
          .join(" | "),
      );
      if (rows.length > 0) {
        const colCount = Math.max(1, (item.table.tableRows[0]?.tableCells ?? []).length);
        blocks.push(`| ${rows[0]} |`);
        blocks.push(`| ${Array.from({ length: colCount }, () => "---").join(" | ")} |`);
        for (const r of rows.slice(1)) blocks.push(`| ${r} |`);
      }
    }
  }

  return { title, content: blocks.join("\n\n").trim() };
}

async function readDriveFileById(
  rawFileId: string,
  headers: Record<string, string>,
  token: string,
  slug = "google-drive",
  isProjectAgent = false,
): Promise<string> {
  if (!rawFileId || !/^[a-zA-Z0-9_-]+$/.test(rawFileId)) {
    return JSON.stringify({ error: "Valid Google Drive fileId is required." });
  }
  const fid = encodeURIComponent(rawFileId);
  const metaRes = await safeFetchJson(
    `https://www.googleapis.com/drive/v3/files/${fid}?supportsAllDrives=true&fields=id,name,mimeType,webViewLink,size`,
    { headers },
  );
  if (!metaRes.ok) {
    return formatGoogleApiError("Google Drive", metaRes.status, metaRes.data, slug, isProjectAgent);
  }

  const meta = metaRes.data as {
    id?: string;
    name?: string;
    mimeType?: string;
    webViewLink?: string;
  };
  const mime = meta.mimeType ?? "";
  const exportMime =
    mime === "application/vnd.google-apps.document"
      ? "text/plain"
      : mime === "application/vnd.google-apps.spreadsheet"
        ? "text/csv"
        : mime === "application/vnd.google-apps.presentation"
          ? "text/plain"
          : null;

  if (exportMime) {
    const exp = await safeFetchText(
      `https://www.googleapis.com/drive/v3/files/${fid}/export?mimeType=${encodeURIComponent(exportMime)}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (!exp.ok) {
      return formatGoogleApiError("Google Drive export", exp.status, exp.text, slug, isProjectAgent);
    }
    return JSON.stringify({
      file: meta,
      content: exp.text.slice(0, 12000),
      truncated: exp.text.length > 12000,
    });
  }

  if (
    mime.startsWith("text/") ||
    mime === "application/json" ||
    mime === "application/csv"
  ) {
    const media = await safeFetchText(
      `https://www.googleapis.com/drive/v3/files/${fid}?alt=media&supportsAllDrives=true`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (!media.ok) {
      return formatGoogleApiError("Google Drive download", media.status, media.text, slug, isProjectAgent);
    }
    return JSON.stringify({
      file: meta,
      content: media.text.slice(0, 12000),
      truncated: media.text.length > 12000,
    });
  }

  return JSON.stringify({
    file: meta,
    note: "This file format is binary (e.g. PDF/image) and cannot be read as plain text directly. Use its webViewLink or open it in Google Docs.",
  });
}

export async function ensureFreshGoogleToken(ctx: ActionCtx, conn: WorkspaceConn): Promise<string> {
  const needsRefresh =
    conn.expiresAt !== undefined && conn.expiresAt - Date.now() < 120_000 && Boolean(conn.refreshToken);
  if (!needsRefresh) return conn.accessToken;

  const [clientId, clientSecret] = await Promise.all([
    ctx.runQuery(internal.saas.secrets.getResolvedSecret, { key: "GOOGLE_CLIENT_ID" }),
    ctx.runQuery(internal.saas.secrets.getResolvedSecret, { key: "GOOGLE_CLIENT_SECRET" }),
  ]);
  if (!clientId || !clientSecret || !conn.refreshToken) return conn.accessToken;

  const resp = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: conn.refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!resp.ok) return conn.accessToken;
  const tokens = (await resp.json()) as { access_token?: string; expires_in?: number };
  if (!tokens.access_token) return conn.accessToken;

  const nextExpiry = Date.now() + (tokens.expires_in ?? 3600) * 1000;
  await ctx.runMutation(internal.connections.updateAccessTokenInternal, {
    connectionId: conn._id,
    accessToken: tokens.access_token,
    expiresAt: nextExpiry,
  });
  conn.accessToken = tokens.access_token;
  conn.expiresAt = nextExpiry;
  return tokens.access_token;
}

function encodeMimeEmail(to: string, subject: string, body: string): string {
  const raw = [`To: ${to}`, `Subject: ${subject}`, "Content-Type: text/plain; charset=utf-8", "", body].join(
    "\r\n",
  );
  const bytes = new TextEncoder().encode(raw);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function notConnectedMsg(
  fallbackLabel: string,
  opts: { slug: string; provider?: string; isProjectAgent?: boolean },
): string {
  const provider = opts.provider ?? getProviderForSlug(opts.slug) ?? opts.slug;
  const providerLabel = PROVIDER_LABELS[provider] ?? fallbackLabel;
  const isProjectAgent = Boolean(opts.isProjectAgent);
  const message = isProjectAgent
    ? `${providerLabel} is not connected for this project agent yet.`
    : `${providerLabel} is not connected yet.`;
  return JSON.stringify({
    ok: false,
    errorCode: "INTEGRATION_NOT_CONNECTED",
    provider,
    providerLabel,
    slug: opts.slug,
    isProjectAgent,
    message,
    error: `${providerLabel} is not connected for this workspace yet. Ask a Workspace Admin to connect ${providerLabel} in Settings -> Connections.`,
  });
}

/** Builds executable integration tools for an agent run, preferring per-agent connection overrides. */
export async function buildIntegrationToolset(
  ctx: ActionCtx,
  workspaceId: Id<"workspaces">,
  enabledSlugs: string[] | undefined,
  agentId?: Id<"agents">,
  isProjectAgent = false,
  options?: IntegrationToolsetOptions,
): Promise<{
  definitions: ToolDefinition[];
  run: (name: string, rawArguments: string) => Promise<string>;
} | undefined> {
  const readOnlyOnly = options?.readOnlyOnly === true;
  const allowedSlugSet =
    options?.allowedSlugs !== undefined ? new Set(options.allowedSlugs) : undefined;
  const slugs = [...new Set(enabledSlugs ?? [])].filter(
    (s) => s in TOOL_DEFS && (!allowedSlugSet || allowedSlugSet.has(s)),
  );
  if (slugs.length === 0) return undefined;

  const definitions: ToolDefinition[] = [];
  for (const s of slugs) {
    const base = TOOL_DEFS[s];
    if (!base) continue;
    if (readOnlyOnly) {
      const cloned = cloneReadOnlyToolDef(base);
      if (cloned) definitions.push(cloned);
    } else {
      definitions.push(base);
    }
  }
  if (definitions.length === 0) return undefined;

  const exposedSlugSet = new Set(slugs);
  const connections = (await ctx.runQuery(internal.connections.getAllForWorkspaceInternal, {
    workspaceId,
    agentId,
  })) as WorkspaceConn[];
  const byProvider = new Map<string, WorkspaceConn>();
  for (const c of connections) {
    if (!c.agentId) byProvider.set(c.provider, c);
  }
  if (agentId) {
    for (const c of connections) {
      if (c.agentId === agentId) byProvider.set(c.provider, c);
    }
  }

  const run = async (name: string, rawArguments: string): Promise<string> => {
    const args = parseArgs(rawArguments);
    const action = String(args.action ?? "");
    const resolvedSlug = TOOL_NAME_TO_SLUG[name] ?? name;

    if (!exposedSlugSet.has(resolvedSlug)) {
      return JSON.stringify({
        ok: false,
        errorCode: "INTEGRATION_NOT_ALLOWED",
        error: "This integration tool is not enabled for this run.",
      });
    }

    if (readOnlyOnly && !isReadOnlyIntegrationActionAllowed(name, action)) {
      return JSON.stringify({
        ok: false,
        errorCode: "READ_ONLY_BLOCKED",
        error: "Write action is disabled in read-only mode.",
      });
    }

    try {
      const extraResult = await runExtraIntegrationTool({
        name,
        action,
        args,
        byProvider,
        safeFetchJson,
        getGoogleToken: (c) => ensureFreshGoogleToken(ctx, c as WorkspaceConn),
        isProjectAgent,
      });
      if (extraResult !== null) return extraResult;

      if (name === "notion_action") {
        const conn = byProvider.get("notion");
        if (!conn) return notConnectedMsg("Notion", { slug: "notion", provider: "notion", isProjectAgent });
        const headers = {
          Authorization: `Bearer ${conn.accessToken}`,
          "Notion-Version": "2022-06-28",
          "Content-Type": "application/json",
        };
        if (action === "search") {
          const res = await safeFetchJson("https://api.notion.com/v1/search", {
            method: "POST",
            headers,
            body: JSON.stringify({ query: String(args.query ?? ""), page_size: 10 }),
          });
          return JSON.stringify(res.data).slice(0, 8000);
        }
        if (action === "read_page") {
          const pid = encodeURIComponent(String(args.pageId ?? ""));
          const res = await safeFetchJson(`https://api.notion.com/v1/blocks/${pid}/children?page_size=50`, {
            headers,
          });
          return JSON.stringify(res.data).slice(0, 8000);
        }
        if (action === "create_page") {
          const res = await safeFetchJson("https://api.notion.com/v1/pages", {
            method: "POST",
            headers,
            body: JSON.stringify({
              parent: { page_id: String(args.parentId ?? "") },
              properties: { title: [{ text: { content: String(args.title ?? "Untitled") } }] },
              children: args.text
                ? [
                    {
                      object: "block",
                      type: "paragraph",
                      paragraph: { rich_text: [{ text: { content: String(args.text) } }] },
                    },
                  ]
                : [],
            }),
          });
          return JSON.stringify(res.data).slice(0, 4000);
        }
        if (action === "append_text") {
          const pid = encodeURIComponent(String(args.pageId ?? ""));
          const res = await safeFetchJson(`https://api.notion.com/v1/blocks/${pid}/children`, {
            method: "PATCH",
            headers,
            body: JSON.stringify({
              children: [
                {
                  object: "block",
                  type: "paragraph",
                  paragraph: { rich_text: [{ text: { content: String(args.text ?? "") } }] },
                },
              ],
            }),
          });
          return JSON.stringify(res.data).slice(0, 4000);
        }
      }

      if (name === "trello_action") {
        const conn = byProvider.get("trello");
        if (!conn || !conn.secondarySecret) {
          return notConnectedMsg("Trello", { slug: "trello", provider: "trello", isProjectAgent });
        }
        const auth = `key=${encodeURIComponent(conn.accessToken)}&token=${encodeURIComponent(conn.secondarySecret)}`;
        if (action === "list_boards") {
          const res = await safeFetchJson(`https://api.trello.com/1/members/me/boards?fields=name,url&${auth}`);
          return JSON.stringify(res.data).slice(0, 8000);
        }
        if (action === "list_lists") {
          const bid = encodeURIComponent(String(args.boardId ?? ""));
          const res = await safeFetchJson(`https://api.trello.com/1/boards/${bid}/lists?${auth}`);
          return JSON.stringify(res.data).slice(0, 8000);
        }
        if (action === "list_cards") {
          const lid = encodeURIComponent(String(args.listId ?? ""));
          const res = await safeFetchJson(`https://api.trello.com/1/lists/${lid}/cards?${auth}`);
          return JSON.stringify(res.data).slice(0, 8000);
        }
        if (action === "create_card") {
          const params = new URLSearchParams({
            idList: String(args.listId ?? ""),
            name: String(args.name ?? "New card"),
            desc: String(args.desc ?? ""),
          });
          const res = await safeFetchJson(`https://api.trello.com/1/cards?${auth}&${params.toString()}`, {
            method: "POST",
          });
          return JSON.stringify(res.data).slice(0, 4000);
        }
        if (action === "move_card") {
          const cid = encodeURIComponent(String(args.cardId ?? ""));
          const params = new URLSearchParams({ idList: String(args.listId ?? "") });
          const res = await safeFetchJson(`https://api.trello.com/1/cards/${cid}?${auth}&${params.toString()}`, {
            method: "PUT",
          });
          return JSON.stringify(res.data).slice(0, 4000);
        }
      }

      if (name === "github_action") {
        const conn = byProvider.get("github");
        if (!conn) return notConnectedMsg("GitHub", { slug: "github", provider: "github", isProjectAgent });
        const headers = {
          Authorization: `Bearer ${conn.accessToken}`,
          Accept: "application/vnd.github+json",
          "User-Agent": "GROWTH AGENT",
          "Content-Type": "application/json",
        };
        if (action === "search_repos") {
          const q = encodeURIComponent(String(args.query ?? ""));
          const res = await safeFetchJson(`https://api.github.com/search/repositories?q=${q}&per_page=10`, {
            headers,
          });
          return JSON.stringify(res.data).slice(0, 8000);
        }
        if (action === "list_issues") {
          const o = encodeURIComponent(String(args.owner ?? ""));
          const r = encodeURIComponent(String(args.repo ?? ""));
          const res = await safeFetchJson(`https://api.github.com/repos/${o}/${r}/issues?per_page=15`, {
            headers,
          });
          return JSON.stringify(res.data).slice(0, 8000);
        }
        if (action === "create_issue") {
          const o = encodeURIComponent(String(args.owner ?? ""));
          const r = encodeURIComponent(String(args.repo ?? ""));
          const res = await safeFetchJson(`https://api.github.com/repos/${o}/${r}/issues`, {
            method: "POST",
            headers,
            body: JSON.stringify({ title: args.title, body: args.body }),
          });
          return JSON.stringify(res.data).slice(0, 4000);
        }
        if (action === "comment_issue") {
          const o = encodeURIComponent(String(args.owner ?? ""));
          const r = encodeURIComponent(String(args.repo ?? ""));
          const n = encodeURIComponent(String(args.issueNumber ?? ""));
          const res = await safeFetchJson(`https://api.github.com/repos/${o}/${r}/issues/${n}/comments`, {
            method: "POST",
            headers,
            body: JSON.stringify({ body: args.body }),
          });
          return JSON.stringify(res.data).slice(0, 4000);
        }
      }

      if (name.startsWith("google_") || name === "gmail_action") {
        const conn = byProvider.get("google");
        if (!conn) {
          return notConnectedMsg("Google Workspace", {
            slug: resolvedSlug,
            provider: "google",
            isProjectAgent,
          });
        }
        const token = await ensureFreshGoogleToken(ctx, conn);
        const headers = {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        };

        if (name === "google_drive_action") {
          const rawLimit = Number(args.limit ?? 15);
          const pageSize = Number.isFinite(rawLimit)
            ? Math.min(50, Math.max(1, Math.round(rawLimit)))
            : 15;

          const runDriveList = async (filter: string) => {
            const q = encodeURIComponent(filter);
            return await safeFetchJson(
              `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime desc&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=files(id,name,mimeType,webViewLink,modifiedTime)&pageSize=${pageSize}`,
              { headers },
            );
          };

          if (action === "search_files") {
            const rawQ = String(args.query ?? "").trim();
            const primaryFilter = buildDriveSearchFilter(rawQ);
            let res = await runDriveList(primaryFilter);
            if (!res.ok) return formatGoogleApiError("Google Drive", res.status, res.data, "google-drive", isProjectAgent);

            const extractFiles = (payload: unknown) =>
              typeof payload === "object" &&
              payload !== null &&
              Array.isArray((payload as { files?: unknown[] }).files)
                ? (payload as { files: unknown[] }).files
                : [];

            let files = extractFiles(res.data);
            if (files.length === 0 && rawQ) {
              const strippedFilter = buildDriveSearchFilter(rawQ, { stripFillerWords: true });
              if (strippedFilter !== primaryFilter) {
                res = await runDriveList(strippedFilter);
                if (!res.ok) return formatGoogleApiError("Google Drive", res.status, res.data, "google-drive", isProjectAgent);
                files = extractFiles(res.data);
              }
              if (files.length === 0 && extractDriveTokens(rawQ, true).length > 1) {
                const orFilter = buildDriveSearchFilter(rawQ, {
                  stripFillerWords: true,
                  joinWith: "or",
                });
                res = await runDriveList(orFilter);
                if (!res.ok) return formatGoogleApiError("Google Drive", res.status, res.data, "google-drive", isProjectAgent);
                files = extractFiles(res.data);
              }
            }
            return JSON.stringify({ files, count: files.length }).slice(0, 8000);
          }

          if (action === "list_files") {
            const folderId = String(args.folderId ?? "").trim();
            if (folderId && !/^[a-zA-Z0-9_-]+$/.test(folderId)) {
              return JSON.stringify({ error: "Invalid folderId format." });
            }
            const filter = folderId
              ? `'${folderId}' in parents and trashed = false`
              : "trashed = false";
            const res = await runDriveList(filter);
            if (!res.ok) return formatGoogleApiError("Google Drive", res.status, res.data, "google-drive", isProjectAgent);
            return JSON.stringify(res.data).slice(0, 8000);
          }

          if (action === "read_file") {
            return await readDriveFileById(String(args.fileId ?? "").trim(), headers, token, "google-drive", isProjectAgent);
          }

          if (action === "copy_file") {
            const fid = encodeURIComponent(String(args.fileId ?? ""));
            const res = await safeFetchJson(
              `https://www.googleapis.com/drive/v3/files/${fid}/copy?supportsAllDrives=true&fields=id,name,webViewLink`,
              {
                method: "POST",
                headers,
                body: JSON.stringify({ name: String(args.newTitle ?? "Copy") }),
              },
            );
            if (!res.ok) return formatGoogleApiError("Google Drive", res.status, res.data, "google-drive", isProjectAgent);
            return JSON.stringify(res.data).slice(0, 4000);
          }
        }

        if (name === "google_docs_action") {
          if (action === "read_doc") {
            const rawDocId = String(args.documentId ?? "").trim();
            if (!rawDocId || !/^[a-zA-Z0-9_-]+$/.test(rawDocId)) {
              return JSON.stringify({ error: "Valid Google Docs documentId is required." });
            }
            const did = encodeURIComponent(rawDocId);
            const res = await safeFetchJson(`https://docs.googleapis.com/v1/documents/${did}`, { headers });
            if (res.ok) {
              const parsed = extractGoogleDocMarkdown(res.data);
              return JSON.stringify({
                documentId: rawDocId,
                title: parsed.title,
                webViewLink: `https://docs.google.com/document/d/${rawDocId}/edit`,
                content: parsed.content.slice(0, 12000),
                truncated: parsed.content.length > 12000,
              });
            }
            // Fall back to Drive export if Google Docs API isn't enabled separately or file is Drive-hosted
            return await readDriveFileById(rawDocId, headers, token, "google-docs", isProjectAgent);
          }
          if (action === "create_doc") {
            const res = await safeFetchJson("https://docs.googleapis.com/v1/documents", {
              method: "POST",
              headers,
              body: JSON.stringify({ title: String(args.title ?? "Untitled Document") }),
            });
            if (!res.ok) return formatGoogleApiError("Google Docs", res.status, res.data, "google-docs", isProjectAgent);
            return JSON.stringify(res.data).slice(0, 4000);
          }
          if (action === "replace_text") {
            const did = encodeURIComponent(String(args.documentId ?? ""));
            const reps = Array.isArray(args.replacements) ? args.replacements : [];
            const requests = reps.map((r: { find?: string; replace?: string }) => ({
              replaceAllText: {
                containsText: { text: String(r.find ?? ""), matchCase: false },
                replaceText: String(r.replace ?? ""),
              },
            }));
            const res = await safeFetchJson(`https://docs.googleapis.com/v1/documents/${did}:batchUpdate`, {
              method: "POST",
              headers,
              body: JSON.stringify({ requests }),
            });
            if (!res.ok) return formatGoogleApiError("Google Docs", res.status, res.data, "google-docs", isProjectAgent);
            return JSON.stringify(res.data).slice(0, 4000);
          }
          if (action === "append_text") {
            const did = encodeURIComponent(String(args.documentId ?? ""));
            const res = await safeFetchJson(`https://docs.googleapis.com/v1/documents/${did}:batchUpdate`, {
              method: "POST",
              headers,
              body: JSON.stringify({
                requests: [{ insertText: { endOfSegmentLocation: {}, text: `\n${String(args.text ?? "")}` } }],
              }),
            });
            if (!res.ok) return formatGoogleApiError("Google Docs", res.status, res.data, "google-docs", isProjectAgent);
            return JSON.stringify(res.data).slice(0, 4000);
          }
        }

        if (name === "google_sheets_action") {
          const sid = encodeURIComponent(String(args.spreadsheetId ?? ""));
          const range = encodeURIComponent(String(args.range ?? "Sheet1!A1:Z50"));
          if (action === "read_range") {
            const res = await safeFetchJson(`https://sheets.googleapis.com/v4/spreadsheets/${sid}/values/${range}`, {
              headers,
            });
            if (res.status === 401) return formatGoogleApiError("Google Sheets", res.status, res.data, "google-sheets", isProjectAgent);
            return JSON.stringify(res.data).slice(0, 8000);
          }
          if (action === "append_row") {
            const res = await safeFetchJson(
              `https://sheets.googleapis.com/v4/spreadsheets/${sid}/values/${range}:append?valueInputOption=USER_ENTERED`,
              {
                method: "POST",
                headers,
                body: JSON.stringify({ values: Array.isArray(args.values) ? args.values : [] }),
              },
            );
            if (res.status === 401) return formatGoogleApiError("Google Sheets", res.status, res.data, "google-sheets", isProjectAgent);
            return JSON.stringify(res.data).slice(0, 4000);
          }
          if (action === "update_range") {
            const res = await safeFetchJson(
              `https://sheets.googleapis.com/v4/spreadsheets/${sid}/values/${range}?valueInputOption=USER_ENTERED`,
              {
                method: "PUT",
                headers,
                body: JSON.stringify({ values: Array.isArray(args.values) ? args.values : [] }),
              },
            );
            if (res.status === 401) return formatGoogleApiError("Google Sheets", res.status, res.data, "google-sheets", isProjectAgent);
            return JSON.stringify(res.data).slice(0, 4000);
          }
        }

        if (name === "gmail_action") {
          if (action === "search_messages") {
            const q = encodeURIComponent(String(args.query ?? ""));
            const res = await safeFetchJson(
              `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${q}&maxResults=10`,
              { headers },
            );
            if (res.status === 401) return formatGoogleApiError("Gmail", res.status, res.data, "gmail", isProjectAgent);
            return JSON.stringify(res.data).slice(0, 8000);
          }
          if (action === "read_message") {
            const mid = encodeURIComponent(String(args.messageId ?? ""));
            const res = await safeFetchJson(
              `https://gmail.googleapis.com/gmail/v1/users/me/messages/${mid}?format=full`,
              { headers },
            );
            if (res.status === 401) return formatGoogleApiError("Gmail", res.status, res.data, "gmail", isProjectAgent);
            return JSON.stringify(res.data).slice(0, 8000);
          }
          if (action === "create_draft") {
            const raw = encodeMimeEmail(String(args.to ?? ""), String(args.subject ?? ""), String(args.body ?? ""));
            const res = await safeFetchJson("https://gmail.googleapis.com/gmail/v1/users/me/drafts", {
              method: "POST",
              headers,
              body: JSON.stringify({ message: { raw } }),
            });
            if (res.status === 401) return formatGoogleApiError("Gmail", res.status, res.data, "gmail", isProjectAgent);
            return JSON.stringify(res.data).slice(0, 4000);
          }
          if (action === "send_email") {
            const raw = encodeMimeEmail(String(args.to ?? ""), String(args.subject ?? ""), String(args.body ?? ""));
            const res = await safeFetchJson("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
              method: "POST",
              headers,
              body: JSON.stringify({ raw }),
            });
            if (res.status === 401) return formatGoogleApiError("Gmail", res.status, res.data, "gmail", isProjectAgent);
            return JSON.stringify(res.data).slice(0, 4000);
          }
        }

        if (name === "google_calendar_action") {
          if (action === "list_events") {
            const params = new URLSearchParams({
              singleEvents: "true",
              orderBy: "startTime",
              maxResults: "15",
              timeMin: String(args.timeMin ?? new Date().toISOString()),
            });
            if (args.timeMax) params.set("timeMax", String(args.timeMax));
            const res = await safeFetchJson(
              `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
              { headers },
            );
            if (res.status === 401) return formatGoogleApiError("Google Calendar", res.status, res.data, "google-calendar", isProjectAgent);
            return JSON.stringify(res.data).slice(0, 8000);
          }
          if (action === "create_event") {
            const res = await safeFetchJson("https://www.googleapis.com/calendar/v3/calendars/primary/events", {
              method: "POST",
              headers,
              body: JSON.stringify({
                summary: String(args.summary ?? "Meeting"),
                description: args.description ? String(args.description) : undefined,
                start: { dateTime: String(args.startTime ?? "") },
                end: { dateTime: String(args.endTime ?? "") },
              }),
            });
            if (res.status === 401) return formatGoogleApiError("Google Calendar", res.status, res.data, "google-calendar", isProjectAgent);
            return JSON.stringify(res.data).slice(0, 4000);
          }
        }
      }

      return JSON.stringify({ error: `Unsupported integration call: ${name}.${action}` });
    } catch (err) {
      return JSON.stringify({
        error: err instanceof Error ? err.message : "Integration request failed.",
      });
    }
  };

  return { definitions, run };
}

export function requiredProviderForSlug(slug: string): string | undefined {
  return getProviderForSlug(slug);
}
