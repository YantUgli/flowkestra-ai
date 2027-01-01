/**
 * Strict, deterministic sanitizer for AI-generated & visual-edited Landing Page HTML & CSS.
 * Strips executable vectors (<script>, event handlers, javascript: URLs, @import, expressions)
 * while preserving modern CSS layout, gradients, SVG graphics, and data-omni-* motion hooks.
 */

const STYLE_BLOCK_RE = /<\s*style\b[^>]*>([\s\S]*?)<\s*\/\s*style\s*>/gi;

const DOCUMENT_BODY_RE = /<\s*body\b[^>]*>([\s\S]*?)<\s*\/\s*body\s*>/i;

const DOCUMENT_SHELL_TAGS_RE =
  /<!doctype\b[^>]*>|<\s*head\b[^>]*>[\s\S]*?<\s*\/\s*head\s*>|<\s*\/?\s*(?:html|body|head)\b[^>]*>/gi;

const BLOCKED_HTML_TAGS_RE =
  /<\s*(script|iframe|object|embed|applet|link|meta|base|style|noscript)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>|<\s*(script|iframe|object|embed|applet|link|meta|base|style|noscript)\b[^>]*\/?>/gi;

const EVENT_HANDLER_ATTR_RE =
  /\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;

const SRCDOC_ATTR_RE = /\s+srcdoc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;

const DANGEROUS_URI_ATTR_RE =
  /(href|src|xlink:href|action|formaction|poster|data)\s*=\s*(?:"\s*(?:javascript|vbscript|data:text\/html)[^"]*"|'\s*(?:javascript|vbscript|data:text\/html)[^']*'|[^\s>]*(?:javascript|vbscript):[^\s>]*)/gi;

const STYLE_ATTR_RE = /\s+style\s*=\s*("([^"]*)"|'([^']*)')/gi;

const CSS_DANGEROUS_EXPRS_RE =
  /(?:expression\s*\([^;"}]*|(?<![a-z0-9-])behavior\s*:[^;"}]*|url\s*\(\s*['"]?\s*(?:javascript|vbscript|data:text\/html)[^;"}]*|(?:javascript|vbscript)\s*:[^;"}]*|data:text\/html[^;"}]*|@import\b[^;]*;?)/gi;

const GOOGLE_FONT_RE = /^[a-zA-Z0-9\s-]{2,40}$/;

const PRIVATE_HOST_RE = /^(localhost|.*\.(local|internal|localdomain))$/i;

function isPrivateIpv4(host: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224
  );
}

/** Allows only public https:// URLs (rejects localhost, private IPs, and non-https schemes). */
export function sanitizeSafePublicUrl(
  raw: string | undefined | null,
): string | undefined {
  if (!raw || typeof raw !== "string") return undefined;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return undefined;
  }
  if (url.protocol !== "https:" || url.username || url.password) {
    return undefined;
  }
  const host = url.hostname.toLowerCase();
  if (!host.includes(".") || PRIVATE_HOST_RE.test(host)) return undefined;
  if (host.startsWith("[") || isPrivateIpv4(host)) return undefined;
  return url.toString().slice(0, 500);
}

export function sanitizeLandingHtml(raw?: string | null): string {
  if (!raw || typeof raw !== "string") return "";
  return raw
    .slice(0, 180_000)
    .replace(BLOCKED_HTML_TAGS_RE, "")
    .replace(SRCDOC_ATTR_RE, "")
    .replace(EVENT_HANDLER_ATTR_RE, "")
    .replace(DANGEROUS_URI_ATTR_RE, '$1="#"')
    .replace(STYLE_ATTR_RE, (_full, _quoted, dq: string | undefined, sq: string | undefined) => {
      const val = (dq ?? sq ?? "").replace(CSS_DANGEROUS_EXPRS_RE, "").trim();
      return val ? ` style="${val.replace(/"/g, "'")}"` : "";
    })
    .trim();
}

export function sanitizeLandingCss(raw?: string | null): string {
  if (!raw || typeof raw !== "string") return "";
  return raw
    .slice(0, 80_000)
    .replace(/<\s*script\b[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, "")
    .replace(/<\s*\/?\s*(?:style|script)\b[^>]*>?/gi, "")
    .replace(CSS_DANGEROUS_EXPRS_RE, "")
    .trim();
}

/**
 * Safely extracts inline `<style>...</style>` blocks from HTML before tag stripping,
 * running every extracted stylesheet through `sanitizeLandingCss`.
 */
export function extractInlineStyleBlocks(raw?: string | null): {
  htmlWithoutStyles: string;
  extractedCss: string;
} {
  if (!raw || typeof raw !== "string") {
    return { htmlWithoutStyles: "", extractedCss: "" };
  }
  const bounded = raw.slice(0, 180_000);
  const styleChunks: string[] = [];
  const htmlWithoutStyles = bounded.replace(
    STYLE_BLOCK_RE,
    (_full, css: string) => {
      const cleanChunk = sanitizeLandingCss(css);
      if (cleanChunk) styleChunks.push(cleanChunk);
      return "";
    },
  );
  return {
    htmlWithoutStyles,
    extractedCss: sanitizeLandingCss(styleChunks.join("\n\n")),
  };
}

/**
 * Extracts inline `<style>` rules and full-document `<body>` content if present,
 * returning sanitized HTML plus merged sanitized CSS (`extractedCss` followed by `rawCss`).
 */
export function extractAndSanitizeLandingHtmlAndCss(
  rawHtml?: string | null,
  rawCss?: string | null,
): { html: string; css: string } {
  const { htmlWithoutStyles, extractedCss } = extractInlineStyleBlocks(rawHtml);
  const bodyMatch = DOCUMENT_BODY_RE.exec(htmlWithoutStyles);
  const unwrappedHtml = bodyMatch
    ? bodyMatch[1]
    : htmlWithoutStyles.replace(DOCUMENT_SHELL_TAGS_RE, "");
  const html = sanitizeLandingHtml(unwrappedHtml);
  const explicitCss = sanitizeLandingCss(rawCss);
  const css = [extractedCss, explicitCss].filter(Boolean).join("\n\n");
  return { html, css };
}

export function sanitizeGoogleFonts(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const clean: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim().replace(/\s+/g, " ");
    if (!GOOGLE_FONT_RE.test(trimmed)) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(trimmed);
    if (clean.length >= 4) break;
  }
  return clean;
}
