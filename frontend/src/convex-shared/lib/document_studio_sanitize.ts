/**
 * Shared pure-TypeScript sanitizer, HTML escaper, smart-slot renderer, and merge-key
 * extractor for Visual Document Studio (Phase 1).
 *
 * Zero Node or DOM dependencies — safe in both Convex isolates and browser bundles.
 * Frontend `src/lib/document-studio-engine.ts` re-exports from this module.
 */

import { sanitizeGoogleFonts, sanitizeSafePublicUrl } from "./landing_html_sanitize";

export const DOC_HTML_MAX_CHARS = 120_000;
export const DOC_CSS_MAX_CHARS = 60_000;
export const DOC_MAX_CUSTOM_MERGE_VALUES = 40;
export const DOC_MAX_MERGE_KEY_LEN = 40;
export const DOC_MAX_MERGE_VALUE_LEN = 400;
export const DOC_MAX_ITEM_LOOP_BLOCKS = 5;
export const DOC_MAX_ITEM_LOOP_ROWS = 500;

export type DocLayoutPresetId =
  | "modern_quotation"
  | "clean_invoice"
  | "executive_proposal"
  | "official_letterhead"
  | "custom";

export type DocSampleMergeEntry = { key: string; value: string };

export type DocSmartSlotDef = {
  key: string;
  label: string;
  group: "Company" | "Document" | "Customer" | "Content" | "Item Row" | "Totals & Blocks";
  isHtmlBlock?: boolean;
  example: string;
};

export type DocumentRenderBrandKit = {
  companyName: string;
  tagline?: string;
  logoUrl?: string;
  logoLightUrl?: string;
  logoDarkUrl?: string;
  address?: string;
  phone?: string;
  email?: string;
  website?: string;
  taxId?: string;
  bankDetails?: string;
  signatureName?: string;
  signatureTitle?: string;
  accentColor?: string;
};

export type DocumentRenderData = {
  docNumber: string;
  kind: "quotation" | "invoice" | "letter" | "proposal";
  title: string;
  status: string;
  createdAt: string;
  validUntil?: string;
  customerName: string;
  customerCompany?: string;
  customerPhone?: string;
  customerEmail?: string;
  introText?: string;
  bodyText?: string;
  termsText?: string;
  footerNote?: string;
  headerTitle?: string;
  currency: string;
  items: Array<{
    name: string;
    qty: number;
    unitPrice: number;
    total: number;
    unit?: string;
  }>;
  subtotal: number;
  discount: number;
  taxRate: number;
  taxAmount: number;
  total: number;
};

const VALID_LAYOUT_PRESETS = new Set<DocLayoutPresetId>([
  "modern_quotation",
  "clean_invoice",
  "executive_proposal",
  "official_letterhead",
  "custom",
]);

const MERGE_KEY_RE = /^[a-zA-Z][a-zA-Z0-9_]{0,39}$/;
const SLOT_TOKEN_RE = /\{\{\s*([a-zA-Z][a-zA-Z0-9_]{0,39})\s*\}\}/g;
const ITEMS_LOOP_BLOCK_RE = /\{\{\s*#items\s*\}\}([\s\S]*?)\{\{\s*\/items\s*\}\}/g;
const ITEMS_LOOP_MARKER_RE = /\{\{\s*[#/]items\s*\}\}/g;
const ITEM_ROW_TOKEN_RE =
  /\{\{\s*(itemIndex|itemNumber|itemName|itemUnit|itemQty|itemUnitPrice|itemTotal)\s*\}\}/g;
const LOGO_URL_PLACEHOLDER_RE = /^\{\{\s*companyLogoUrl\s*\}\}$/;
const ACCENT_HEX_RE = /^#[0-9a-fA-F]{3,8}$/;
const RELATIVE_STORAGE_URL_RE = /^\/api\/storage\/[A-Za-z0-9._-]+$/;
const SAFE_LOCAL_FRAGMENT_RE = /^#[A-Za-z][A-Za-z0-9_-]{0,63}$/;
const SAFE_RASTER_DATA_URI_RE =
  /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i;
const MAX_DATA_URI_CHARS = 200_000;

const STYLE_BLOCK_RE = /<\s*style\b[^>]*>([\s\S]*?)<\s*\/\s*style\s*>/gi;
const DOCUMENT_BODY_RE = /<\s*body\b[^>]*>([\s\S]*?)<\s*\/\s*body\s*>/i;
const DOCUMENT_SHELL_TAGS_RE =
  /<!doctype\b[^>]*>|<\s*head\b[^>]*>[\s\S]*?<\s*\/\s*head\s*>|<\s*\/?\s*(?:html|body|head)\b[^>]*>/gi;

const BLOCKED_PAIRED_TAGS_RE =
  /<\s*(script|iframe|object|embed|applet|link|meta|base|style|noscript|foreignObject|animate|animateTransform|animateMotion|set)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi;
const BLOCKED_SINGLE_TAGS_RE =
  /<\s*\/?\s*(script|iframe|object|embed|applet|link|meta|base|style|noscript|foreignObject|animate|animateTransform|animateMotion|set)\b[^>]*\/?>/gi;

const EVENT_HANDLER_ATTR_RE =
  /[\s/]+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const SRCDOC_ATTR_RE = /[\s/]+srcdoc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;

const URI_ATTR_RE =
  /([\s/]+(?:href|src|xlink:href|action|formaction|poster|data)\s*=\s*)("([^"]*)"|'([^']*)'|([^\s>]+))/gi;
const IMG_TAG_RE = /<\s*img\b[^>]*>/gi;
const USE_TAG_RE = /<\s*use\b[^>]*>/gi;
const STYLE_ATTR_RE = /([\s/]+style\s*=\s*)("([^"]*)"|'([^']*)')/gi;

const CSS_SCRIPT_BLOCK_RE = /<\s*script\b[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi;
const CSS_TAG_RE = /<\s*\/?\s*(?:style|script)\b[^>]*>?/gi;
const CSS_URL_FN_RE = /url\s*\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/gi;
const CSS_DANGEROUS_EXPRS_RE =
  /(?:expression\s*\([^;"}]*|(?<![a-z0-9-])behavior\s*:[^;"}]*|@import\b[^;]*;?|(?<![a-z0-9-])(?:javascript|vbscript)\s*:[^;"}]*|data\s*:\s*text\/html[^;"}]*|data\s*:\s*image\/svg\+xml[^;"}]*)/gi;

export const DOCUMENT_SMART_SLOTS: readonly DocSmartSlotDef[] = [
  // Company
  { key: "companyName", label: "Company Name", group: "Company", example: "Acme Studio" },
  { key: "companyTagline", label: "Tagline", group: "Company", example: "Design & Advisory" },
  {
    key: "companyLogo",
    label: "Company Logo",
    group: "Company",
    isHtmlBlock: true,
    example: "<img src='...' />",
  },
  {
    key: "companyLogoUrl",
    label: "Logo URL",
    group: "Company",
    example: "https://example.com/logo.png",
  },
  {
    key: "companyAddress",
    label: "Address",
    group: "Company",
    example: "Jl. Sudirman No. 1, Jakarta",
  },
  { key: "companyPhone", label: "Phone", group: "Company", example: "+62 812-3456-7890" },
  { key: "companyEmail", label: "Email", group: "Company", example: "hello@acmestudio.com" },
  { key: "companyWebsite", label: "Website", group: "Company", example: "https://acmestudio.com" },
  { key: "companyTaxId", label: "Tax ID / NPWP", group: "Company", example: "01.234.567.8-901.000" },
  {
    key: "companyBankDetails",
    label: "Bank Details",
    group: "Company",
    example: "BCA 123-456-7890 a/n Acme Studio",
  },
  { key: "signatureName", label: "Signer Name", group: "Company", example: "Rina Pratama" },
  { key: "signatureTitle", label: "Signer Title", group: "Company", example: "Sales Director" },
  { key: "accentColor", label: "Brand Accent Color", group: "Company", example: "#2563eb" },

  // Document
  { key: "docNumber", label: "Document Number", group: "Document", example: "QT-2026-0001" },
  { key: "docTitle", label: "Document Title", group: "Document", example: "Website Redesign Package" },
  { key: "docHeading", label: "Document Heading", group: "Document", example: "OFFICIAL QUOTATION" },
  { key: "issueDate", label: "Issue Date", group: "Document", example: "2026-12-28" },
  { key: "validUntil", label: "Valid / Due Date", group: "Document", example: "2027-01-11" },
  { key: "status", label: "Status", group: "Document", example: "Draft" },
  { key: "currency", label: "Currency", group: "Document", example: "IDR" },

  // Customer
  { key: "customerName", label: "Customer Name", group: "Customer", example: "Budi Santoso" },
  { key: "customerCompany", label: "Customer Company", group: "Customer", example: "PT Nusantara" },
  { key: "customerPhone", label: "Customer Phone", group: "Customer", example: "+62 811-2222-3333" },
  { key: "customerEmail", label: "Customer Email", group: "Customer", example: "budi@nusantara.co.id" },

  // Content
  {
    key: "introText",
    label: "Intro Text",
    group: "Content",
    example: "Thank you for your inquiry. Please find our official quotation below:",
  },
  {
    key: "bodyText",
    label: "Main Body / Notes",
    group: "Content",
    example: "Scope includes discovery, UI design, and launch support.",
  },
  {
    key: "termsText",
    label: "Terms & Conditions",
    group: "Content",
    example: "50% down payment upon confirmation, 50% upon delivery.",
  },
  {
    key: "footerNote",
    label: "Footer Note",
    group: "Content",
    example: "Questions? Reply directly to our team on WhatsApp or email.",
  },

  // Item Row (used inside {{#items}}...{{/items}} repeatable blocks)
  { key: "itemIndex", label: "Row # (1, 2, 3)", group: "Item Row", example: "1" },
  { key: "itemNumber", label: "Row # (01, 02, 03)", group: "Item Row", example: "01" },
  { key: "itemName", label: "Item Name", group: "Item Row", example: "UX Discovery" },
  { key: "itemUnit", label: "Item Unit", group: "Item Row", example: "pkg" },
  { key: "itemQty", label: "Item Qty", group: "Item Row", example: "2" },
  { key: "itemUnitPrice", label: "Item Unit Price", group: "Item Row", example: "Rp 1.500.000" },
  { key: "itemTotal", label: "Item Line Total", group: "Item Row", example: "Rp 3.000.000" },

  // Totals & Blocks
  { key: "subtotal", label: "Subtotal", group: "Totals & Blocks", example: "Rp 5.000.000" },
  { key: "discount", label: "Discount", group: "Totals & Blocks", example: "Rp 250.000" },
  { key: "taxRate", label: "Tax Rate (%)", group: "Totals & Blocks", example: "11%" },
  { key: "taxAmount", label: "Tax Amount", group: "Totals & Blocks", example: "Rp 522.500" },
  { key: "total", label: "Grand Total", group: "Totals & Blocks", example: "Rp 5.272.500" },
  {
    key: "itemsTable",
    label: "Items & Totals Table",
    group: "Totals & Blocks",
    isHtmlBlock: true,
    example: "<table>...</table>",
  },
  {
    key: "bankBlock",
    label: "Bank Details Block",
    group: "Totals & Blocks",
    isHtmlBlock: true,
    example: "<div class='doc-bank-block'>...</div>",
  },
  {
    key: "signatureBlock",
    label: "Signature Block",
    group: "Totals & Blocks",
    isHtmlBlock: true,
    example: "<div class='doc-signature-block'>...</div>",
  },
] as const;

export const ITEM_ROW_SLOT_KEYS: ReadonlySet<string> = new Set([
  "itemIndex",
  "itemNumber",
  "itemName",
  "itemUnit",
  "itemQty",
  "itemUnitPrice",
  "itemTotal",
]);

export const BUILTIN_SLOT_KEYS: ReadonlySet<string> = new Set(
  DOCUMENT_SMART_SLOTS.map((slot) => slot.key),
);

function decodeBasicHtmlEntities(raw: string): string {
  return raw
    .replace(/&#x([0-9a-f]+);?/gi, (_m, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : "";
    })
    .replace(/&#(\d+);?/g, (_m, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : "";
    })
    .replace(/&colon;/gi, ":")
    .replace(/&tab;|&newline;/gi, "");
}

function isDangerousUriValue(raw: string): boolean {
  const normalized = decodeBasicHtmlEntities(raw)
    .replace(/[\u0000-\u0020]+/g, "")
    .toLowerCase();
  return (
    normalized.startsWith("javascript:") ||
    normalized.startsWith("vbscript:") ||
    normalized.startsWith("data:text/html") ||
    normalized.startsWith("data:image/svg+xml") ||
    normalized.startsWith("data:application/xhtml")
  );
}

export function escapeHtml(raw: string): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function escapeHtmlWithBreaks(raw: string): string {
  return escapeHtml(raw).replace(/\r?\n/g, "<br />");
}

export function sanitizeDocumentAccentColor(raw?: string | null): string {
  if (!raw || typeof raw !== "string") return "#2563eb";
  const trimmed = raw.trim();
  return ACCENT_HEX_RE.test(trimmed) ? trimmed : "#2563eb";
}

/**
 * Allows only:
 * - public https:// URLs (via `sanitizeSafePublicUrl`, blocking localhost/private IPs/creds)
 * - relative `/api/storage/<id>` paths (no `..` traversal)
 * - safe raster base64 data URIs (`png`, `jpeg`, `jpg`, `webp`, `gif`)
 *
 * Explicitly blocks `data:image/svg+xml`, `data:text/html`, `javascript:`, `vbscript:`, and `blob:`.
 */
export function sanitizeDocumentImageUrl(
  raw?: string | null,
): string | undefined {
  if (!raw || typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed || /[\u0000-\u001f"'<>\\]/.test(trimmed)) return undefined;

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("vbscript:") ||
    lower.startsWith("blob:") ||
    lower.startsWith("data:image/svg") ||
    lower.startsWith("data:text/")
  ) {
    return undefined;
  }

  if (trimmed.startsWith("/api/storage/")) {
    if (trimmed.includes("..") || !RELATIVE_STORAGE_URL_RE.test(trimmed)) {
      return undefined;
    }
    return trimmed.slice(0, 500);
  }

  if (lower.startsWith("data:image/")) {
    if (trimmed.length > MAX_DATA_URI_CHARS) return undefined;
    const compact = trimmed.replace(/\s+/g, "");
    if (!SAFE_RASTER_DATA_URI_RE.test(compact)) return undefined;
    return compact;
  }

  return sanitizeSafePublicUrl(trimmed);
}

export function sanitizeDocumentCss(raw?: string | null): string {
  if (!raw || typeof raw !== "string") return "";
  let out = raw.slice(0, DOC_CSS_MAX_CHARS);
  let prev = "";
  while (out !== prev) {
    prev = out;
    out = out.replace(CSS_SCRIPT_BLOCK_RE, "").replace(CSS_TAG_RE, "");
  }
  out = out.replace(
    CSS_URL_FN_RE,
    (_full, dq: string | undefined, sq: string | undefined, bare: string | undefined) => {
      const target = (dq ?? sq ?? bare ?? "").trim();
      if (SAFE_LOCAL_FRAGMENT_RE.test(target)) {
        return `url("${target}")`;
      }
      const safe = sanitizeDocumentImageUrl(target);
      if (!safe) return "none";
      return `url("${safe}")`;
    },
  );
  prev = "";
  while (out !== prev) {
    prev = out;
    out = out.replace(CSS_DANGEROUS_EXPRS_RE, "");
  }
  return out.trim();
}

function scrubImgSrcAttributes(html: string, allowLogoPlaceholder: boolean): string {
  return html.replace(IMG_TAG_RE, (imgTag) =>
    imgTag.replace(
      /([\s/]+src\s*=\s*)("([^"]*)"|'([^']*)'|([^\s>]+))/gi,
      (_full, prefix: string, _quoted: string, dq?: string, sq?: string, bare?: string) => {
        const rawVal = (dq ?? sq ?? bare ?? "").trim();
        if (allowLogoPlaceholder && LOGO_URL_PLACEHOLDER_RE.test(rawVal)) {
          return `${prefix}"{{companyLogoUrl}}"`;
        }
        const safe = sanitizeDocumentImageUrl(rawVal);
        if (!safe) return "";
        return `${prefix}"${escapeHtml(safe)}"`;
      },
    ),
  );
}

function scrubUseTagHrefAttributes(html: string): string {
  return html.replace(USE_TAG_RE, (useTag) =>
    useTag.replace(
      /([\s/]+(?:href|xlink:href)\s*=\s*)("([^"]*)"|'([^']*)'|([^\s>]+))/gi,
      (_full, prefix: string, _quoted: string, dq?: string, sq?: string, bare?: string) => {
        const rawVal = (dq ?? sq ?? bare ?? "").trim();
        if (rawVal.startsWith("#") && !isDangerousUriValue(rawVal)) {
          return `${prefix}"${escapeHtml(rawVal)}"`;
        }
        return "";
      },
    ),
  );
}

function sanitizeDocumentHtmlInternal(
  raw: string | null | undefined,
  allowLogoPlaceholder: boolean,
): string {
  if (!raw || typeof raw !== "string") return "";
  let out = raw.slice(0, DOC_HTML_MAX_CHARS);

  // Iteratively strip dangerous paired and single tags to prevent nested bypasses.
  let prev = "";
  while (out !== prev) {
    prev = out;
    out = out.replace(BLOCKED_PAIRED_TAGS_RE, "").replace(BLOCKED_SINGLE_TAGS_RE, "");
  }

  out = out.replace(SRCDOC_ATTR_RE, "").replace(EVENT_HANDLER_ATTR_RE, "");

  out = out.replace(
    URI_ATTR_RE,
    (full, prefix: string, _quoted: string, dq?: string, sq?: string, bare?: string) => {
      const rawVal = dq ?? sq ?? bare ?? "";
      if (isDangerousUriValue(rawVal)) {
        return `${prefix}"#"`;
      }
      return full;
    },
  );

  out = scrubUseTagHrefAttributes(out);
  out = scrubImgSrcAttributes(out, allowLogoPlaceholder);

  out = out.replace(
    STYLE_ATTR_RE,
    (_full, prefix: string, _quoted: string, dq?: string, sq?: string) => {
      const cleaned = sanitizeDocumentCss(dq ?? sq ?? "").replace(/"/g, "'").trim();
      return cleaned ? `${prefix}"${cleaned}"` : "";
    },
  );

  return out.trim();
}

export function sanitizeDocumentHtml(raw?: string | null): string {
  return sanitizeDocumentHtmlInternal(raw, true);
}

/**
 * Extracts inline `<style>...</style>` blocks and unwraps `<body>...</body>` if a full HTML
 * document is supplied, then sanitizes both HTML and merged CSS.
 */
export function extractAndSanitizeDocumentHtmlAndCss(
  rawHtml?: string | null,
  rawCss?: string | null,
): { html: string; css: string } {
  let htmlWithoutStyles = "";
  const styleChunks: string[] = [];

  if (rawHtml && typeof rawHtml === "string") {
    const bounded = rawHtml.slice(0, DOC_HTML_MAX_CHARS);
    htmlWithoutStyles = bounded.replace(STYLE_BLOCK_RE, (_full, css: string) => {
      const cleanChunk = sanitizeDocumentCss(css);
      if (cleanChunk) styleChunks.push(cleanChunk);
      return "";
    });
  }

  const bodyMatch = DOCUMENT_BODY_RE.exec(htmlWithoutStyles);
  const unwrappedHtml = bodyMatch
    ? bodyMatch[1]
    : htmlWithoutStyles.replace(DOCUMENT_SHELL_TAGS_RE, "");

  const html = sanitizeDocumentHtml(unwrappedHtml);
  const extractedCss = sanitizeDocumentCss(styleChunks.join("\n\n"));
  const explicitCss = sanitizeDocumentCss(rawCss);
  const css = [extractedCss, explicitCss]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, DOC_CSS_MAX_CHARS);

  return { html, css };
}

export function sanitizeDocumentGoogleFonts(raw: unknown): string[] {
  return sanitizeGoogleFonts(raw);
}

export function sanitizeLayoutPreset(raw?: string | null): DocLayoutPresetId {
  if (!raw || typeof raw !== "string") return "custom";
  const trimmed = raw.trim() as DocLayoutPresetId;
  return VALID_LAYOUT_PRESETS.has(trimmed) ? trimmed : "custom";
}

export function sanitizeSampleMergeValues(raw: unknown): DocSampleMergeEntry[] {
  if (!Array.isArray(raw)) return [];
  const orderedKeys: string[] = [];
  const valuesByKey = new Map<string, string>();

  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const entry = item as { key?: unknown; value?: unknown };
    if (typeof entry.key !== "string") continue;
    const key = entry.key.trim().slice(0, DOC_MAX_MERGE_KEY_LEN);
    if (!MERGE_KEY_RE.test(key)) continue;
    const value =
      typeof entry.value === "string"
        ? entry.value.slice(0, DOC_MAX_MERGE_VALUE_LEN)
        : "";
    if (!valuesByKey.has(key)) {
      if (orderedKeys.length >= DOC_MAX_CUSTOM_MERGE_VALUES) continue;
      orderedKeys.push(key);
    }
    valuesByKey.set(key, value);
  }

  return orderedKeys.map((key) => ({
    key,
    value: valuesByKey.get(key) ?? "",
  }));
}

export function formatDocMoneyPure(amount: number, currency: string): string {
  const safeCurrency = (currency || "IDR").toUpperCase();
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  if (safeCurrency === "IDR") {
    return `Rp ${Math.round(safeAmount).toLocaleString("id-ID")}`;
  }
  return `${safeCurrency} ${safeAmount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function extractCustomMergeKeys(html: string): string[] {
  if (!html || typeof html !== "string") return [];
  const stripped = html.replace(ITEMS_LOOP_MARKER_RE, "");
  const out: string[] = [];
  const seen = new Set<string>();
  const re = new RegExp(SLOT_TOKEN_RE.source, "g");
  let match: RegExpExecArray | null;
  while ((match = re.exec(stripped)) !== null) {
    const key = match[1];
    if (!key || !MERGE_KEY_RE.test(key)) continue;
    if (BUILTIN_SLOT_KEYS.has(key) || ITEM_ROW_SLOT_KEYS.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
    if (out.length >= DOC_MAX_CUSTOM_MERGE_VALUES) break;
  }
  return out;
}

/**
 * Deterministic items & totals table builder. Uses backend totals verbatim
 * (`doc.subtotal`, `doc.discount`, `doc.taxRate`, `doc.taxAmount`, `doc.total`)
 * — never recomputes financial math from strings.
 */
export function buildSafeItemsTableHtml(doc: DocumentRenderData): string {
  if (doc.kind === "letter" || !Array.isArray(doc.items) || doc.items.length === 0) {
    return "";
  }
  const currency = doc.currency || "IDR";
  const rowsHtml = doc.items
    .map((item) => {
      const safeName = escapeHtml(item.name);
      const safeUnit = item.unit ? ` <span class="doc-item-unit">(${escapeHtml(item.unit)})</span>` : "";
      const safeQty = Number.isFinite(item.qty) ? String(item.qty) : "0";
      return [
        "<tr>",
        `  <td class="doc-col-item">${safeName}${safeUnit}</td>`,
        `  <td class="doc-col-qty">${escapeHtml(safeQty)}</td>`,
        `  <td class="doc-col-num">${escapeHtml(formatDocMoneyPure(item.unitPrice, currency))}</td>`,
        `  <td class="doc-col-num doc-col-total">${escapeHtml(formatDocMoneyPure(item.total, currency))}</td>`,
        "</tr>",
      ].join("\n");
    })
    .join("\n");

  const discountRow =
    doc.discount > 0
      ? `<div class="doc-total-row"><span>Discount</span><span>-${escapeHtml(formatDocMoneyPure(doc.discount, currency))}</span></div>`
      : "";
  const taxRateLabel = Number.isFinite(doc.taxRate) ? String(doc.taxRate) : "0";

  return [
    `<div class="doc-items-wrap">`,
    `  <table class="doc-items-table">`,
    `    <thead>`,
    `      <tr>`,
    `        <th class="doc-col-item">Description</th>`,
    `        <th class="doc-col-qty">Qty</th>`,
    `        <th class="doc-col-num">Unit Price</th>`,
    `        <th class="doc-col-num">Amount</th>`,
    `      </tr>`,
    `    </thead>`,
    `    <tbody>`,
    rowsHtml,
    `    </tbody>`,
    `  </table>`,
    `  <div class="doc-totals-wrap doc-keep-together">`,
    `    <div class="doc-totals-card">`,
    `      <div class="doc-total-row"><span>Subtotal</span><span>${escapeHtml(formatDocMoneyPure(doc.subtotal, currency))}</span></div>`,
    discountRow,
    `      <div class="doc-total-row"><span>Tax (${escapeHtml(taxRateLabel)}%)</span><span>${escapeHtml(formatDocMoneyPure(doc.taxAmount, currency))}</span></div>`,
    `      <div class="doc-total-row doc-total-grand"><span>Total</span><span>${escapeHtml(formatDocMoneyPure(doc.total, currency))}</span></div>`,
    `    </div>`,
    `  </div>`,
    `</div>`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function buildBankBlockHtml(brandKit: DocumentRenderBrandKit): string {
  const raw = brandKit.bankDetails?.trim();
  if (!raw) return "";
  return [
    `<div class="doc-bank-block doc-keep-together">`,
    `  <div class="doc-bank-label">Payment Details</div>`,
    `  <div class="doc-bank-value">${escapeHtmlWithBreaks(raw)}</div>`,
    `</div>`,
  ].join("\n");
}

export function buildSignatureBlockHtml(brandKit: DocumentRenderBrandKit): string {
  const signerName = (brandKit.signatureName?.trim() || brandKit.companyName || "Authorized Signatory").trim();
  const signerTitle = brandKit.signatureTitle?.trim() || "";
  return [
    `<div class="doc-signature-block doc-keep-together">`,
    `  <div class="doc-signature-line"></div>`,
    `  <div class="doc-signature-name">${escapeHtml(signerName)}</div>`,
    signerTitle ? `  <div class="doc-signature-title">${escapeHtml(signerTitle)}</div>` : "",
    `</div>`,
  ]
    .filter(Boolean)
    .join("\n");
}

function defaultDocHeading(kind: DocumentRenderData["kind"]): string {
  switch (kind) {
    case "invoice":
      return "INVOICE";
    case "proposal":
      return "PROPOSAL";
    case "letter":
      return "OFFICIAL LETTER";
    default:
      return "OFFICIAL QUOTATION";
  }
}

function formatStatusLabel(status: string): string {
  return String(status || "draft")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function normalizeCustomValues(
  customValues?: Record<string, string> | DocSampleMergeEntry[],
): Map<string, string> {
  const map = new Map<string, string>();
  if (!customValues) return map;
  if (Array.isArray(customValues)) {
    for (const entry of sanitizeSampleMergeValues(customValues)) {
      map.set(entry.key, entry.value);
    }
    return map;
  }
  for (const [rawKey, rawVal] of Object.entries(customValues)) {
    const key = rawKey.trim().slice(0, DOC_MAX_MERGE_KEY_LEN);
    if (!MERGE_KEY_RE.test(key) || typeof rawVal !== "string") continue;
    map.set(key, rawVal.slice(0, DOC_MAX_MERGE_VALUE_LEN));
    if (map.size >= DOC_MAX_CUSTOM_MERGE_VALUES) break;
  }
  return map;
}

function expandItemsLoopBlock(
  rowTemplate: string,
  doc: DocumentRenderData,
  currency: string,
): string {
  if (doc.kind === "letter" || !Array.isArray(doc.items) || doc.items.length === 0) {
    return "";
  }
  const cappedItems = doc.items.slice(0, DOC_MAX_ITEM_LOOP_ROWS);
  return cappedItems
    .map((item, idx) => {
      const rowValues: Record<string, string> = {
        itemIndex: escapeHtml(String(idx + 1)),
        itemNumber: escapeHtml(String(idx + 1).padStart(2, "0")),
        itemName: escapeHtml(item.name ?? ""),
        itemUnit: escapeHtml(item.unit ?? ""),
        itemQty: escapeHtml(Number.isFinite(item.qty) ? String(item.qty) : "0"),
        itemUnitPrice: escapeHtml(formatDocMoneyPure(item.unitPrice, currency)),
        itemTotal: escapeHtml(formatDocMoneyPure(item.total, currency)),
      };
      return rowTemplate.replace(ITEM_ROW_TOKEN_RE, (_full, key: string) =>
        Object.prototype.hasOwnProperty.call(rowValues, key) ? rowValues[key] : "",
      );
    })
    .join("\n");
}

export function renderDocumentHtml(input: {
  html: string;
  css: string;
  doc: DocumentRenderData;
  brandKit: DocumentRenderBrandKit;
  customValues?: Record<string, string> | DocSampleMergeEntry[];
  showMissingPlaceholders?: boolean;
}): { html: string; css: string; accentColor: string; missingCustomKeys: string[] } {
  const { html: cleanTemplateHtml, css: cleanCss } = extractAndSanitizeDocumentHtmlAndCss(
    input.html,
    input.css,
  );
  const accentColor = sanitizeDocumentAccentColor(input.brandKit.accentColor);
  const companyName = input.brandKit.companyName?.trim() || "Your Company";
  const safeLogoUrl = sanitizeDocumentImageUrl(
    input.brandKit.logoLightUrl || input.brandKit.logoUrl || input.brandKit.logoDarkUrl,
  );
  const companyInitial = companyName.slice(0, 1).toUpperCase() || "C";
  const currency = (input.doc.currency || "IDR").toUpperCase();
  const issueDate = (input.doc.createdAt || "").slice(0, 10);

  const slotValues: Record<string, string> = {
    // Company
    companyName: escapeHtml(companyName),
    companyTagline: escapeHtml(input.brandKit.tagline ?? ""),
    companyLogo: safeLogoUrl
      ? `<img class="doc-logo" src="${escapeHtml(safeLogoUrl)}" alt="${escapeHtml(companyName)}" />`
      : `<div class="doc-logo-fallback">${escapeHtml(companyInitial)}</div>`,
    companyLogoUrl: safeLogoUrl ? escapeHtml(safeLogoUrl) : "",
    companyAddress: escapeHtmlWithBreaks(input.brandKit.address ?? ""),
    companyPhone: escapeHtml(input.brandKit.phone ?? ""),
    companyEmail: escapeHtml(input.brandKit.email ?? ""),
    companyWebsite: escapeHtml(input.brandKit.website ?? ""),
    companyTaxId: escapeHtml(input.brandKit.taxId ?? ""),
    companyBankDetails: escapeHtmlWithBreaks(input.brandKit.bankDetails ?? ""),
    signatureName: escapeHtml(input.brandKit.signatureName ?? ""),
    signatureTitle: escapeHtml(input.brandKit.signatureTitle ?? ""),
    accentColor: escapeHtml(accentColor),

    // Document
    docNumber: escapeHtml(input.doc.docNumber ?? ""),
    docTitle: escapeHtml(input.doc.title ?? ""),
    docHeading: escapeHtml(input.doc.headerTitle?.trim() || defaultDocHeading(input.doc.kind)),
    issueDate: escapeHtml(issueDate),
    validUntil: escapeHtml(input.doc.validUntil ?? ""),
    status: escapeHtml(formatStatusLabel(input.doc.status)),
    currency: escapeHtml(currency),

    // Customer
    customerName: escapeHtml(input.doc.customerName ?? ""),
    customerCompany: escapeHtml(input.doc.customerCompany ?? ""),
    customerPhone: escapeHtml(input.doc.customerPhone ?? ""),
    customerEmail: escapeHtml(input.doc.customerEmail ?? ""),

    // Content
    introText: escapeHtmlWithBreaks(input.doc.introText ?? ""),
    bodyText: escapeHtmlWithBreaks(input.doc.bodyText ?? ""),
    termsText: escapeHtmlWithBreaks(input.doc.termsText ?? ""),
    footerNote: escapeHtmlWithBreaks(input.doc.footerNote ?? ""),

    // Totals & Blocks
    subtotal: escapeHtml(formatDocMoneyPure(input.doc.subtotal, currency)),
    discount: escapeHtml(formatDocMoneyPure(input.doc.discount, currency)),
    taxRate: escapeHtml(`${Number.isFinite(input.doc.taxRate) ? input.doc.taxRate : 0}%`),
    taxAmount: escapeHtml(formatDocMoneyPure(input.doc.taxAmount, currency)),
    total: escapeHtml(formatDocMoneyPure(input.doc.total, currency)),
    itemsTable: buildSafeItemsTableHtml(input.doc),
    bankBlock: buildBankBlockHtml(input.brandKit),
    signatureBlock: buildSignatureBlockHtml(input.brandKit),
  };

  const customMap = normalizeCustomValues(input.customValues);
  const missingCustomKeys: string[] = [];
  const missingSeen = new Set<string>();

  const interpolateOuterSlots = (segment: string): string =>
    segment.replace(SLOT_TOKEN_RE, (_full, key: string) => {
      if (Object.prototype.hasOwnProperty.call(slotValues, key)) {
        return slotValues[key];
      }
      if (customMap.has(key)) {
        const val = customMap.get(key) ?? "";
        if (val.length > 0) return escapeHtml(val);
      }
      if (!missingSeen.has(key)) {
        missingSeen.add(key);
        missingCustomKeys.push(key);
      }
      return input.showMissingPlaceholders
        ? `<span class="doc-slot-missing">[${escapeHtml(key)}]</span>`
        : "";
    });

  // Segment-split non-nested `{{#items}}...{{/items}}` blocks so row outputs are NEVER
  // re-scanned by outer scalar interpolation (zero collision / zero double-substitution risk).
  const loopRe = new RegExp(ITEMS_LOOP_BLOCK_RE.source, "g");
  const segments: string[] = [];
  let lastIndex = 0;
  let loopCount = 0;
  let loopMatch: RegExpExecArray | null;
  while ((loopMatch = loopRe.exec(cleanTemplateHtml)) !== null) {
    if (loopMatch.index > lastIndex) {
      segments.push(interpolateOuterSlots(cleanTemplateHtml.slice(lastIndex, loopMatch.index)));
    }
    if (loopCount < DOC_MAX_ITEM_LOOP_BLOCKS) {
      segments.push(expandItemsLoopBlock(loopMatch[1] ?? "", input.doc, currency));
      loopCount += 1;
    }
    lastIndex = loopMatch.index + loopMatch[0].length;
  }
  if (lastIndex < cleanTemplateHtml.length) {
    segments.push(interpolateOuterSlots(cleanTemplateHtml.slice(lastIndex)));
  }
  const interpolated = segments.join("");

  // Defense-in-depth re-check on every `<img src="...">` after slot interpolation.
  const finalHtml = scrubImgSrcAttributes(interpolated, false);

  return {
    html: finalHtml,
    css: cleanCss,
    accentColor,
    missingCustomKeys,
  };
}
