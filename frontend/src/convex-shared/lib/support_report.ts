import type { Id } from "../_generated/dataModel";
import type {
  SupportReportDraft,
  SupportReportKind,
  SupportReportSeverity,
} from "../schema/support";

export const DEVELOPER_SUPPORT_EMAIL = "omnicozy@gmail.com";

export const SUPPORT_DOC_MAX_CHARS = 200_000;

export const DEFAULT_SUPPORT_DOC_HEADER = `# Flowkestra Support & Feedback Report

_Log bugs and feature requests while testing across any workspace. Ask any AI agent anywhere in Flowkestra to draft a short report for your approval, then copy for Antigravity, download \`.md\`, or email to ${DEVELOPER_SUPPORT_EMAIL}._`;

const MAILTO_RAW_BODY_LIMIT = 1700;

function formatUtcTimestamp(ms: number): string {
  const iso = new Date(ms).toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}

export function sanitizePagePath(rawUrl?: string): string | undefined {
  if (!rawUrl) return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      const parsed = new URL(trimmed);
      return parsed.pathname.slice(0, 300) || "/";
    }
  } catch {
    // Fall back to stripping query/hash manually
  }
  const withoutQuery = trimmed.split(/[?#]/)[0]?.trim() ?? "";
  return withoutQuery.slice(0, 300) || undefined;
}

export function sanitizeSafeImageUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim().slice(0, 1200);
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function formatSupportReportEntry(input: {
  kind: SupportReportKind;
  title: string;
  summary: string;
  stepsOrContext?: string;
  pagePath?: string;
  pageTitle?: string;
  workspaceName?: string;
  severity?: SupportReportSeverity;
  screenshotUrl?: string;
  screenshotAlt?: string;
  agentName?: string;
  createdAt?: number;
}): string {
  const tag = input.kind === "request" ? "REQUEST" : "BUG";
  const ts = formatUtcTimestamp(input.createdAt ?? Date.now());
  const screenParts = [
    input.pageTitle?.trim(),
    input.pagePath?.trim() ? `\`${input.pagePath.trim()}\`` : undefined,
    input.workspaceName?.trim() ? `Workspace: ${input.workspaceName.trim()}` : undefined,
  ].filter(Boolean);

  const lines: string[] = [
    "---",
    `### [${tag}] ${input.title.trim()}`,
    `- **Logged:** ${ts}`,
  ];
  if (input.severity) {
    lines.push(`- **Severity:** ${input.severity}`);
  }
  lines.push(`- **Via:** ${input.agentName?.trim() || "Manual"}`);
  if (screenParts.length > 0) {
    lines.push(`- **Screen:** ${screenParts.join(" — ")}`);
  }
  lines.push("", `**Summary:** ${input.summary.trim()}`);
  if (input.stepsOrContext?.trim()) {
    lines.push("", `**Details / Steps:** ${input.stepsOrContext.trim()}`);
  }
  const safeScreenshotUrl = sanitizeSafeImageUrl(input.screenshotUrl);
  if (safeScreenshotUrl) {
    const alt =
      (input.screenshotAlt ?? "Screenshot")
        .replace(/[\r\n[\]]+/g, " ")
        .trim()
        .slice(0, 80) || "Screenshot";
    lines.push("", `![${alt}](${safeScreenshotUrl})`);
  }
  return lines.join("\n");
}

export function sanitizeSupportReportDraftInput(
  rawArguments: string,
  defaults: {
    pagePath?: string;
    pageTitle?: string;
    workspaceName?: string;
    screenshotUrl?: string;
    screenshotStorageId?: Id<"_storage">;
    agentId?: Id<"agents">;
    agentName?: string;
    nowMs?: number;
  } = {},
): { ok: true; draft: SupportReportDraft } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawArguments);
  } catch {
    return { ok: false, error: "Tool arguments must be valid JSON." };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "Tool arguments must be a JSON object." };
  }
  const obj = parsed as Record<string, unknown>;

  const rawKind = typeof obj.kind === "string" ? obj.kind.trim().toLowerCase() : "bug";
  const kind: SupportReportKind =
    rawKind === "request" || rawKind === "feature" || rawKind === "feature_request"
      ? "request"
      : "bug";

  const title =
    typeof obj.title === "string"
      ? obj.title.replace(/[\r\n]+/g, " ").trim().slice(0, 140)
      : "";
  if (title.length < 2) {
    return { ok: false, error: "Please include a short title (at least 2 characters)." };
  }

  const summary =
    typeof obj.summary === "string" ? obj.summary.trim().slice(0, 1500) : "";
  if (summary.length < 3) {
    return { ok: false, error: "Please include a clear summary (at least 3 characters)." };
  }

  const rawSeverity =
    typeof obj.severity === "string" ? obj.severity.trim().toLowerCase() : "";
  const severity: SupportReportSeverity | undefined =
    rawSeverity === "low" || rawSeverity === "medium" || rawSeverity === "high"
      ? rawSeverity
      : undefined;

  const stepsOrContext =
    typeof obj.stepsOrContext === "string" && obj.stepsOrContext.trim()
      ? obj.stepsOrContext.trim().slice(0, 2000)
      : undefined;

  const explicitPath =
    typeof obj.pagePath === "string" ? sanitizePagePath(obj.pagePath) : undefined;
  const pagePath = explicitPath ?? sanitizePagePath(defaults.pagePath);

  const explicitTitle =
    typeof obj.pageTitle === "string" && obj.pageTitle.trim()
      ? obj.pageTitle.replace(/[\r\n]+/g, " ").trim().slice(0, 160)
      : undefined;
  const pageTitle = explicitTitle ?? defaults.pageTitle?.trim().slice(0, 160) ?? undefined;

  const explicitShot =
    typeof obj.screenshotUrl === "string"
      ? sanitizeSafeImageUrl(obj.screenshotUrl)
      : undefined;
  const defaultShot = sanitizeSafeImageUrl(defaults.screenshotUrl);
  const screenshotUrl = explicitShot ?? defaultShot;
  const screenshotStorageId =
    !explicitShot || explicitShot === defaultShot ? defaults.screenshotStorageId : undefined;

  const workspaceName = defaults.workspaceName?.trim().slice(0, 120) || undefined;
  const nowMs = defaults.nowMs ?? Date.now();
  const id = `sr_${nowMs}_${Math.random().toString(36).slice(2, 8)}`;

  const markdownBlock = formatSupportReportEntry({
    kind,
    title,
    summary,
    stepsOrContext,
    pagePath,
    pageTitle,
    workspaceName,
    severity,
    screenshotUrl,
    screenshotAlt: title,
    agentName: defaults.agentName,
    createdAt: nowMs,
  });

  return {
    ok: true,
    draft: {
      id,
      kind,
      title,
      summary,
      ...(stepsOrContext ? { stepsOrContext } : {}),
      ...(pagePath ? { pagePath } : {}),
      ...(pageTitle ? { pageTitle } : {}),
      ...(workspaceName ? { workspaceName } : {}),
      ...(severity ? { severity } : {}),
      ...(screenshotUrl ? { screenshotUrl } : {}),
      ...(screenshotStorageId ? { screenshotStorageId } : {}),
      markdownBlock,
      ...(defaults.agentId ? { agentId: defaults.agentId } : {}),
      ...(defaults.agentName ? { agentName: defaults.agentName.slice(0, 80) } : {}),
      status: "pending",
      createdAt: nowMs,
    },
  };
}

export function appendEntryToSupportDoc(existingContent: string, markdownBlock: string): string {
  const base = existingContent.trim() ? existingContent.trimEnd() : DEFAULT_SUPPORT_DOC_HEADER;
  const block = markdownBlock.trim();
  if (!block) return base;
  const combined = `${base}\n\n${block}`;
  if (combined.length <= SUPPORT_DOC_MAX_CHARS) return combined;
  return combined.slice(combined.length - SUPPORT_DOC_MAX_CHARS);
}

export function countSupportEntries(content: string): number {
  const matches = content.match(/^### \[(BUG|REQUEST)\]/gim);
  return matches ? matches.length : 0;
}

export function buildSupportMailtoHref(
  content: string,
  subject?: string,
): { href: string; truncated: boolean } {
  const dateStr = new Date().toISOString().slice(0, 10);
  const finalSubject = subject?.trim() || `Flowkestra Support & Feedback Report (${dateStr})`;
  const normalized = content.trim();
  let body = normalized;
  let truncated = false;
  if (body.length > MAILTO_RAW_BODY_LIMIT) {
    truncated = true;
    const notice =
      "\n\n[Truncated for email URL length — the full Markdown report was copied to your clipboard. Paste here or attach the downloaded .md file.]";
    body = `${body.slice(0, MAILTO_RAW_BODY_LIMIT - notice.length)}${notice}`;
  }
  const href = `mailto:${DEVELOPER_SUPPORT_EMAIL}?subject=${encodeURIComponent(
    finalSubject,
  )}&body=${encodeURIComponent(body)}`;
  return { href, truncated };
}
