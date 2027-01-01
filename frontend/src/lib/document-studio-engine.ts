import { CORPORATE_STARTER_PRESETS } from "./document-studio-starters.ts";
import {
  BUILTIN_SLOT_KEYS,
  DOCUMENT_SMART_SLOTS,
  DOC_CSS_MAX_CHARS,
  DOC_HTML_MAX_CHARS,
  DOC_MAX_CUSTOM_MERGE_VALUES,
  DOC_MAX_MERGE_KEY_LEN,
  DOC_MAX_MERGE_VALUE_LEN,
  buildBankBlockHtml,
  buildSafeItemsTableHtml,
  buildSignatureBlockHtml,
  escapeHtml,
  escapeHtmlWithBreaks,
  extractAndSanitizeDocumentHtmlAndCss,
  extractCustomMergeKeys,
  formatDocMoneyPure,
  renderDocumentHtml,
  sanitizeDocumentAccentColor,
  sanitizeDocumentCss,
  sanitizeDocumentGoogleFonts,
  sanitizeDocumentHtml,
  sanitizeDocumentImageUrl,
  sanitizeLayoutPreset,
  sanitizeSampleMergeValues,
  type DocLayoutPresetId,
  type DocSampleMergeEntry,
  type DocSmartSlotDef,
  type DocumentRenderBrandKit,
  type DocumentRenderData,
} from "@/convex/lib/document_studio_sanitize.ts";
import {
  A4_SHEET_HEIGHT_PX,
  A4_SHEET_WIDTH_PX,
} from "@/lib/document-preview-zoom.ts";

export {
  BUILTIN_SLOT_KEYS,
  DOCUMENT_SMART_SLOTS,
  DOC_CSS_MAX_CHARS,
  DOC_HTML_MAX_CHARS,
  DOC_MAX_CUSTOM_MERGE_VALUES,
  DOC_MAX_MERGE_KEY_LEN,
  DOC_MAX_MERGE_VALUE_LEN,
  buildBankBlockHtml,
  buildSafeItemsTableHtml,
  buildSignatureBlockHtml,
  escapeHtml,
  escapeHtmlWithBreaks,
  extractAndSanitizeDocumentHtmlAndCss,
  extractCustomMergeKeys,
  formatDocMoneyPure,
  renderDocumentHtml,
  sanitizeDocumentAccentColor,
  sanitizeDocumentCss,
  sanitizeDocumentGoogleFonts,
  sanitizeDocumentHtml,
  sanitizeDocumentImageUrl,
  sanitizeLayoutPreset,
  sanitizeSampleMergeValues,
  type DocLayoutPresetId,
  type DocSampleMergeEntry,
  type DocSmartSlotDef,
  type DocumentRenderBrandKit,
  type DocumentRenderData,
};

export type DocTemplateKind = "quotation" | "invoice" | "letter" | "proposal";

export type DocFontPairPreset = {
  id: string;
  label: string;
  description: string;
  headingFont: string;
  bodyFont: string;
  googleFonts: string[];
};

export const DOCUMENT_FONT_PAIRS: readonly DocFontPairPreset[] = [
  {
    id: "modern_sans",
    label: "Plus Jakarta Sans + Inter",
    description: "Clean, sharp modern business look",
    headingFont: "Plus Jakarta Sans",
    bodyFont: "Inter",
    googleFonts: ["Plus Jakarta Sans", "Inter"],
  },
  {
    id: "editorial_serif",
    label: "Playfair Display + Inter",
    description: "Classic executive serif headings",
    headingFont: "Playfair Display",
    bodyFont: "Inter",
    googleFonts: ["Playfair Display", "Inter"],
  },
  {
    id: "geometric_bold",
    label: "Space Grotesk + Inter",
    description: "Contemporary studio aesthetic",
    headingFont: "Space Grotesk",
    bodyFont: "Inter",
    googleFonts: ["Space Grotesk", "Inter"],
  },
];

export type DocSpacingMode = "compact" | "comfortable" | "spacious";

export const DOCUMENT_SPACING_MODES: ReadonlyArray<{
  id: DocSpacingMode;
  label: string;
  padY: string;
  padX: string;
}> = [
  { id: "compact", label: "Compact", padY: "36px", padX: "40px" },
  { id: "comfortable", label: "Comfortable", padY: "48px", padX: "52px" },
  { id: "spacious", label: "Spacious", padY: "60px", padX: "60px" },
];

export type DocStarterPreset = {
  id: Exclude<DocLayoutPresetId, "custom">;
  kind: DocTemplateKind;
  title: string;
  subtitle: string;
  defaultName: string;
  defaultPrefix: string;
  defaultHeaderTitle: string;
  defaultIntroText: string;
  defaultTermsText: string;
  defaultFooterNote: string;
  defaultCoverMessage: string;
  googleFonts: string[];
  html: string;
  css: string;
  sampleMergeValues: DocSampleMergeEntry[];
};

export const DOCUMENT_STARTER_PRESETS: readonly DocStarterPreset[] = CORPORATE_STARTER_PRESETS;

export function getDocumentStarterPreset(
  id?: string | null,
): DocStarterPreset | undefined {
  if (!id) return undefined;
  return DOCUMENT_STARTER_PRESETS.find((preset) => preset.id === id);
}

/** Returns the app's configured Convex storage origin (e.g. `http://127.0.0.1:3210` in dev) if set. */
export function getDocumentStorageOrigin(explicitOrigin?: string): string {
  if (explicitOrigin?.trim()) {
    return explicitOrigin.trim().replace(/\/+$/, "");
  }
  const convexUrl = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8010";
  if (convexUrl) {
    try {
      return new URL(convexUrl).origin;
    } catch {
      // Ignore malformed VITE_CONVEX_URL.
    }
  }
  return typeof window !== "undefined" ? window.location.origin : "";
}

/** Normalizes same-deployment Convex storage URLs back to relative `/api/storage/<id>` before sanitization. */
export function normalizeDocumentStoragePath(
  raw?: string | null,
  storageOrigin?: string,
): string | undefined {
  if (!raw || typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    const knownOrigin = storageOrigin?.replace(/\/+$/, "");
    const isKnownLocalStorage =
      (parsed.hostname === "127.0.0.1" ||
        parsed.hostname === "localhost" ||
        (knownOrigin && parsed.origin === knownOrigin)) &&
      /^\/api\/storage\/[A-Za-z0-9._-]+$/.test(parsed.pathname);
    if (isKnownLocalStorage) {
      return parsed.pathname;
    }
  } catch {
    // Keep relative paths as-is.
  }
  return trimmed;
}

/** Resolves relative Convex `/api/storage/...` paths to absolute URLs for opaque `srcdoc` iframes. */
export function resolveDocumentStorageUrl(
  raw?: string | null,
  explicitOrigin?: string,
): string | undefined {
  if (!raw || typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const origin = getDocumentStorageOrigin(explicitOrigin);
  if (
    origin &&
    /^\/api\/storage\/[A-Za-z0-9._-]+(?:\?.*)?$/.test(trimmed)
  ) {
    return `${origin}${trimmed}`;
  }
  return trimmed;
}

function collapseStorageOriginsInCode(code: string, storageOrigin: string): string {
  if (!code) return code;
  let out = code.replace(
    /https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?(\/api\/storage\/[A-Za-z0-9._-]+)/gi,
    "$1",
  );
  if (storageOrigin) {
    const escaped = storageOrigin.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(
      new RegExp(`${escaped}(\\/api\\/storage\\/[A-Za-z0-9._-]+)`, "gi"),
      "$1",
    );
  }
  return out;
}

function rewriteRelativeStoragePathsInCode(
  code: string,
  origin: string,
): string {
  if (!origin || !code) return code;
  const base = origin.replace(/\/+$/, "");
  return code.replace(
    /(\/(?:api\/storage)\/[A-Za-z0-9._-]+)/g,
    (match, _p, offset: number, full: string) => {
      const prevChar = offset > 0 ? full[offset - 1] : "";
      if (prevChar && /[A-Za-z0-9:._-]/.test(prevChar)) return match;
      return `${base}${match}`;
    },
  );
}

export function buildDocumentBaseCss(accentColor: string): string {
  const safeHex = sanitizeDocumentAccentColor(accentColor);
  return `:root {
  --doc-accent: ${safeHex};
}
*, *::before, *::after {
  box-sizing: border-box;
  -webkit-print-color-adjust: exact !important;
  print-color-adjust: exact !important;
}
@page {
  size: A4 portrait;
  margin: 0;
}
html, body {
  margin: 0;
  padding: 0;
  background: #ffffff;
  color: #0f172a;
  font-family: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  -webkit-font-smoothing: antialiased;
}
.doc-sheet {
  width: ${A4_SHEET_WIDTH_PX}px;
  min-height: ${A4_SHEET_HEIGHT_PX}px;
  background: #ffffff;
  color: #0f172a;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  position: relative;
}
.doc-logo {
  display: block;
  max-height: 52px;
  max-width: 140px;
  object-fit: contain;
  border-radius: 6px;
}
.doc-logo-fallback {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  border-radius: 10px;
  background: var(--doc-accent);
  color: #ffffff;
  font-size: 20px;
  font-weight: 800;
  letter-spacing: -0.02em;
}
:where(.doc-items-wrap) {
  width: 100%;
}
:where(.doc-items-table) {
  width: 100%;
  border-collapse: collapse;
  font-size: 11.5px;
  color: #0f172a;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  overflow: hidden;
}
:where(.doc-items-table thead) {
  display: table-header-group;
  background: #f8fafc;
}
:where(.doc-items-table th) {
  padding: 10px 14px;
  text-align: left;
  font-size: 9.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #475569;
  border-bottom: 1.5px solid #cbd5e1;
}
:where(.doc-items-table th.doc-col-qty, .doc-items-table td.doc-col-qty) {
  text-align: center;
  width: 64px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
:where(.doc-items-table th.num, .doc-items-table td.num, .doc-items-table th.doc-col-num, .doc-items-table td.doc-col-num, .doc-items-table td.doc-col-total) {
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
:where(.doc-items-table td.doc-col-total) {
  font-weight: 600;
  color: #0f172a;
}
:where(.doc-item-unit) {
  font-size: 10px;
  color: #64748b;
  font-weight: 400;
}
:where(.doc-items-table td) {
  padding: 11px 14px;
  border-bottom: 1px solid #e2e8f0;
  vertical-align: top;
}
:where(.doc-items-table tbody tr:nth-child(even) td) {
  background: #fcfdff;
}
:where(.doc-items-table tbody tr:last-child td) {
  border-bottom: 0;
}
.doc-totals-wrap {
  margin-top: 14px;
  margin-left: auto;
  width: 292px;
  max-width: 100%;
  break-inside: avoid;
  page-break-inside: avoid;
}
.doc-totals-card {
  padding: 12px 16px;
  border-radius: 10px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
}
.doc-total-row,
.doc-totals-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 20px;
  font-size: 11.5px;
  line-height: 1.5;
  color: #475569;
  padding: 4px 0;
  font-variant-numeric: tabular-nums;
}
.doc-total-row > span:last-child,
.doc-totals-row > span:last-child {
  text-align: right;
  white-space: nowrap;
  font-weight: 600;
  color: #0f172a;
}
.doc-total-grand,
.doc-totals-grand {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 20px;
  margin-top: 8px;
  padding-top: 9px;
  border-top: 2px solid var(--doc-accent);
  font-size: 13.5px;
  font-weight: 800;
  color: var(--doc-accent);
  font-variant-numeric: tabular-nums;
}
.doc-total-grand > span:last-child,
.doc-totals-grand > span:last-child {
  color: var(--doc-accent);
  font-weight: 800;
  white-space: nowrap;
}
.doc-bank-block {
  margin-top: 12px;
  padding: 11px 14px;
  border-radius: 8px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-left: 3px solid var(--doc-accent);
  font-size: 10.5px;
  line-height: 1.55;
  color: #334155;
  break-inside: avoid;
  page-break-inside: avoid;
}
.doc-bank-block strong,
.doc-bank-label {
  display: block;
  margin-bottom: 4px;
  font-size: 9.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #0f172a;
}
.doc-bank-value {
  white-space: pre-line;
  color: #334155;
}
.doc-signature-block {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  text-align: right;
  break-inside: avoid;
  page-break-inside: avoid;
}
.doc-signature-line {
  width: 170px;
  margin-top: 44px;
  padding-top: 7px;
  border-top: 1px solid #64748b;
}
.doc-signature-name {
  font-size: 11.5px;
  font-weight: 700;
  color: #0f172a;
}
.doc-signature-title {
  font-size: 10px;
  color: #64748b;
  margin-top: 1px;
}
.doc-slot-missing {
  display: inline-block;
  padding: 0 5px;
  border-radius: 4px;
  border: 1px dashed #d97706;
  background: #fef3c7;
  color: #92400e;
  font-size: 0.9em;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.doc-meta-line:empty {
  display: none;
}
.doc-meta-item:empty,
.doc-tax-line span:empty {
  display: none;
}
.doc-meta-item:not(:empty) ~ .doc-meta-item:not(:empty)::before {
  content: " \u00B7 ";
  opacity: 0.65;
}
.doc-tax-line span:not(:empty)::before {
  content: "Tax ID: ";
  font-weight: 600;
}
tr, .doc-keep-together {
  break-inside: avoid;
  page-break-inside: avoid;
}
.doc-page-break {
  break-before: page;
  page-break-before: always;
}
@media print {
  html, body {
    width: 210mm;
    background: #ffffff !important;
  }
  .doc-sheet {
    width: 100% !important;
    min-height: 297mm !important;
    box-shadow: none !important;
    margin: 0 !important;
  }
}`;
}

export type BuildDocumentSrcDocInput = {
  title: string;
  html: string;
  css: string;
  googleFonts?: string[];
  doc: DocumentRenderData;
  brandKit: DocumentRenderBrandKit;
  customValues?: Record<string, string> | DocSampleMergeEntry[];
  mode: "preview" | "print";
  showMissingPlaceholders?: boolean;
  origin?: string;
};

export function buildDocumentIframeSrcDoc(
  input: BuildDocumentSrcDocInput,
): string {
  const storageOrigin = getDocumentStorageOrigin(input.origin);
  const pageOrigin =
    input.origin?.replace(/\/+$/, "") ||
    (typeof window !== "undefined" ? window.location.origin : "");

  // Normalize local storage URLs to relative `/api/storage/<id>` BEFORE sanitization
  // so SSRF guards remain strict while trusted deployment storage renders in dev & prod.
  const normalizedBrandKit: DocumentRenderBrandKit = {
    ...input.brandKit,
    logoUrl: normalizeDocumentStoragePath(input.brandKit.logoUrl, storageOrigin),
    logoLightUrl: normalizeDocumentStoragePath(input.brandKit.logoLightUrl, storageOrigin),
    logoDarkUrl: normalizeDocumentStoragePath(input.brandKit.logoDarkUrl, storageOrigin),
  };

  const rendered = renderDocumentHtml({
    html: collapseStorageOriginsInCode(input.html, storageOrigin),
    css: collapseStorageOriginsInCode(input.css, storageOrigin),
    doc: input.doc,
    brandKit: normalizedBrandKit,
    customValues: input.customValues,
    showMissingPlaceholders:
      input.showMissingPlaceholders ?? input.mode === "preview",
  });

  const finalHtml = rewriteRelativeStoragePathsInCode(rendered.html, storageOrigin);
  const finalCss = rewriteRelativeStoragePathsInCode(rendered.css, storageOrigin);

  const safeFonts = sanitizeDocumentGoogleFonts(input.googleFonts);
  const fontQuery = safeFonts
    .map((f) => `family=${encodeURIComponent(f).replace(/%20/g, "+")}:wght@400;500;600;700;800`)
    .join("&");
  const fontLink = fontQuery
    ? `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${fontQuery}&display=swap" />`
    : "";

  const imgSrcSet = new Set<string>(["https:", "data:"]);
  if (pageOrigin && /^https?:\/\//i.test(pageOrigin)) imgSrcSet.add(pageOrigin);
  if (storageOrigin && /^https?:\/\//i.test(storageOrigin)) imgSrcSet.add(storageOrigin);
  const csp = `default-src 'none'; script-src 'none'; img-src ${Array.from(imgSrcSet).join(" ")}; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com data:;`;

  const baseCss = buildDocumentBaseCss(rendered.accentColor);
  const safeTitle = escapeHtml(input.title || input.doc.docNumber || "Document");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta http-equiv="Content-Security-Policy" content="${csp}" />
<title>${safeTitle}</title>
${fontLink}
<style>
${baseCss}
${finalCss}
</style>
</head>
<body data-doc-mode="${input.mode}">
${finalHtml}
</body>
</html>`;
}

export type DocSelectedElementInfo = {
  nodeId: string;
  tag: string;
  isSmartBlock: boolean;
  isGraphic: boolean;
  blockName?: string;
  canMoveUp: boolean;
  canMoveDown: boolean;
  styles: {
    fontFamily: string;
    fontSize: number;
    fontWeight: string;
    fontStyle: string;
    textDecoration: string;
    textAlign: string;
    color: string;
    backgroundColor: string;
    fill: string;
    opacity: number;
  };
};

const EDIT_SMART_BLOCK_KEYS = new Set([
  "itemsTable",
  "bankBlock",
  "signatureBlock",
  "companyLogo",
]);

const ITEMS_LOOP_RE = /\{\{#items\}\}([\s\S]*?)\{\{\/items\}\}/g;
const ITEMS_ROW_TOKEN_RE = /\{\{\s*(itemIndex|itemNumber|itemName|itemUnit|itemQty|itemUnitPrice|itemTotal)\s*\}\}/g;

function renderItemsLoopEditPreview(
  rawRowTemplate: string,
  doc: DocumentRenderData,
): string {
  const isTableLoop = /<\s*tr\b/i.test(rawRowTemplate);
  const currency = doc.currency || "IDR";
  const rows =
    Array.isArray(doc.items) && doc.items.length > 0
      ? doc.items
      : [
          {
            name: "Brand Strategy & Discovery Workshop",
            qty: 1,
            unitPrice: 3_500_000,
            total: 3_500_000,
            unit: "pkg",
          },
          {
            name: "Visual Identity & Launch Collateral",
            qty: 2,
            unitPrice: 1_250_000,
            total: 2_500_000,
            unit: "set",
          },
        ];

  const encodedTpl = escapeHtml(encodeURIComponent(rawRowTemplate));
  const renderedRows = rows
    .map((item, idx) => {
      const rowValues: Record<string, string> = {
        itemIndex: String(idx),
        itemNumber: String(idx + 1),
        itemName: escapeHtml(item.name),
        itemUnit: escapeHtml(item.unit ?? ""),
        itemQty: escapeHtml(Number.isFinite(item.qty) ? String(item.qty) : "0"),
        itemUnitPrice: escapeHtml(formatDocMoneyPure(item.unitPrice, currency)),
        itemTotal: escapeHtml(formatDocMoneyPure(item.total, currency)),
      };
      const filled = rawRowTemplate.replace(
        ITEMS_ROW_TOKEN_RE,
        (_m, key: string) => rowValues[key] ?? "",
      );
      if (isTableLoop) {
        return filled.replace(
          /<\s*tr(\b[^>]*)?>/i,
          (_m, attrs?: string) =>
            `<tr${attrs ?? ""} data-omni-items-sample="1" contenteditable="false">`,
        );
      }
      return `<span class="doc-items-loop-sample" data-omni-items-sample="1" contenteditable="false">${filled}</span>`;
    })
    .join("");

  if (isTableLoop) {
    return `<tr class="doc-items-loop-anchor" data-omni-items-start="1" data-omni-items-tpl="${encodedTpl}" style="display:none"></tr>${renderedRows}<tr class="doc-items-loop-anchor" data-omni-items-end="1" style="display:none"></tr>`;
  }
  return `<span class="doc-items-loop-anchor" data-omni-items-start="1" data-omni-items-tpl="${encodedTpl}" style="display:none"></span>${renderedRows}<span class="doc-items-loop-anchor" data-omni-items-end="1" style="display:none"></span>`;
}

function buildEditableSlotValueMap(
  doc: DocumentRenderData,
  brandKit: DocumentRenderBrandKit,
  customValues?: Record<string, string> | DocSampleMergeEntry[],
): Record<string, string> {
  const currency = doc.currency || "IDR";
  const issueDate = (doc.createdAt || "2026-12-28").slice(0, 10);
  const heading =
    doc.headerTitle?.trim() ||
    (doc.kind === "invoice"
      ? "INVOICE"
      : doc.kind === "proposal"
        ? "PROPOSAL"
        : doc.kind === "letter"
          ? "OFFICIAL LETTER"
          : "OFFICIAL QUOTATION");
  const base: Record<string, string> = {
    companyName: brandKit.companyName || "Your Company",
    companyTagline: brandKit.tagline || "",
    companyAddress: brandKit.address || "",
    companyPhone: brandKit.phone || "",
    companyEmail: brandKit.email || "",
    companyWebsite: brandKit.website || "",
    companyTaxId: brandKit.taxId || "",
    companyBankDetails: brandKit.bankDetails || "",
    signatureName: brandKit.signatureName || brandKit.companyName || "Authorized Signatory",
    signatureTitle: brandKit.signatureTitle || "",
    accentColor: sanitizeDocumentAccentColor(brandKit.accentColor),
    docNumber: doc.docNumber || "QT-2026-0001",
    docTitle: doc.title || "Sample Document",
    docHeading: heading,
    issueDate,
    validUntil: doc.validUntil || "",
    status: (doc.status || "draft").replace(/_/g, " "),
    currency,
    customerName: doc.customerName || "Customer Name",
    customerCompany: doc.customerCompany || "",
    customerPhone: doc.customerPhone || "",
    customerEmail: doc.customerEmail || "",
    introText: doc.introText || "",
    bodyText: doc.bodyText || "",
    termsText: doc.termsText || "",
    footerNote: doc.footerNote || "",
    subtotal: formatDocMoneyPure(doc.subtotal, currency),
    discount: formatDocMoneyPure(doc.discount, currency),
    taxRate: `${Number.isFinite(doc.taxRate) ? doc.taxRate : 0}%`,
    taxAmount: formatDocMoneyPure(doc.taxAmount, currency),
    total: formatDocMoneyPure(doc.total, currency),
  };
  if (Array.isArray(customValues)) {
    for (const entry of customValues) {
      if (entry.key) base[entry.key] = entry.value;
    }
  } else if (customValues) {
    for (const [k, v] of Object.entries(customValues)) {
      base[k] = v;
    }
  }
  return base;
}

/**
 * Builds a live click-to-edit A4 iframe (`sandbox="allow-scripts"`, NO `allow-same-origin`).
 * Keeps every `{{smartSlot}}` protected as a non-editable magnet chip displaying realistic
 * sample text so editing headings/paragraphs never overwrites real dynamic placeholders.
 */
export function buildDocumentEditIframeSrcDoc(
  input: Omit<BuildDocumentSrcDocInput, "mode"> & { editorNonce: string },
): string {
  const storageOrigin = getDocumentStorageOrigin(input.origin);
  const origin =
    input.origin?.replace(/\/+$/, "") ||
    (typeof window !== "undefined" ? window.location.origin : "");

  const resolvedBrandKit: DocumentRenderBrandKit = {
    ...input.brandKit,
    logoUrl: normalizeDocumentStoragePath(input.brandKit.logoUrl, storageOrigin),
    logoLightUrl: normalizeDocumentStoragePath(input.brandKit.logoLightUrl, storageOrigin),
    logoDarkUrl: normalizeDocumentStoragePath(input.brandKit.logoDarkUrl, storageOrigin),
  };

  const accent = sanitizeDocumentAccentColor(resolvedBrandKit.accentColor);
  const safeHtml = rewriteRelativeStoragePathsInCode(
    sanitizeDocumentHtml(collapseStorageOriginsInCode(input.html, storageOrigin)),
    storageOrigin,
  );
  const safeCss = rewriteRelativeStoragePathsInCode(
    sanitizeDocumentCss(collapseStorageOriginsInCode(input.css, storageOrigin)),
    storageOrigin,
  );
  const scalarMap = buildEditableSlotValueMap(
    input.doc,
    resolvedBrandKit,
    input.customValues,
  );

  const sanitizedLogoPath = sanitizeDocumentImageUrl(
    resolvedBrandKit.logoLightUrl ||
      resolvedBrandKit.logoUrl ||
      resolvedBrandKit.logoDarkUrl ||
      "",
  );
  const logoUrl = resolveDocumentStorageUrl(sanitizedLogoPath, storageOrigin);
  const initialLetter = escapeHtml(
    (resolvedBrandKit.companyName || "C").trim().charAt(0).toUpperCase() || "C",
  );
  const logoMarkup = logoUrl
    ? `<img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(resolvedBrandKit.companyName)}" class="doc-logo" />`
    : `<span class="doc-logo-fallback" aria-hidden="true">${initialLetter}</span>`;

  const blocks: Record<string, string> = {
    companyLogo: logoMarkup,
    itemsTable: buildSafeItemsTableHtml(input.doc),
    bankBlock: buildBankBlockHtml(resolvedBrandKit),
    signatureBlock: buildSignatureBlockHtml(resolvedBrandKit),
  };

  // Protect every `{{#items}}...{{/items}}` repeatable loop BEFORE scalar slot replacement
  // so raw row markup & row tokens (`{{itemName}}`, etc.) round-trip cleanly untouched.
  const loopStashes: string[] = [];
  const htmlWithLoopStashes = safeHtml.replace(
    ITEMS_LOOP_RE,
    (_full, rawRowTemplate: string) => {
      const idx = loopStashes.length;
      loopStashes.push(renderItemsLoopEditPreview(rawRowTemplate, input.doc));
      return `__OMNI_ITEMS_LOOP_EDIT_${idx}__`;
    },
  );

  const editableWithSlots = htmlWithLoopStashes.replace(
    /\{\{\s*([a-zA-Z][a-zA-Z0-9_]{0,39})\s*\}\}/g,
    (_full, key: string) => {
      if (EDIT_SMART_BLOCK_KEYS.has(key)) {
        const inner = blocks[key] ?? "";
        const tag = key === "companyLogo" ? "span" : "div";
        return `<${tag} class="doc-slot-block" contenteditable="false" data-omni-block="${escapeHtml(key)}" title="Smart block: ${escapeHtml(key)}">${inner || `<span class="doc-slot-empty">[${escapeHtml(key)}]</span>`}</${tag}>`;
      }
      if (key === "companyLogoUrl") {
        return escapeHtml(logoUrl ?? "");
      }
      if (key === "accentColor") {
        return accent;
      }
      const val = scalarMap[key];
      const hasVal = typeof val === "string" && val.length > 0;
      const isEmptyHiddenMeta =
        !hasVal &&
        (key === "companyPhone" ||
          key === "companyEmail" ||
          key === "companyWebsite" ||
          key === "companyTaxId" ||
          key === "companyAddress" ||
          key === "customerPhone" ||
          key === "customerEmail" ||
          key === "customerCompany");
      if (isEmptyHiddenMeta) {
        return `<span class="doc-slot-chip doc-slot-empty-meta" contenteditable="false" data-omni-slot="${escapeHtml(key)}" title="Auto-fills: ${escapeHtml(key)}"></span>`;
      }
      const display = hasVal ? escapeHtmlWithBreaks(val) : `[${escapeHtml(key)}]`;
      return `<span class="doc-slot-chip${hasVal ? "" : " doc-slot-chip-missing"}" contenteditable="false" data-omni-slot="${escapeHtml(key)}" title="Auto-fills: ${escapeHtml(key)}">${display}</span>`;
    },
  );

  const editableHtml = editableWithSlots.replace(
    /__OMNI_ITEMS_LOOP_EDIT_(\d+)__/g,
    (_m, rawIdx: string) => loopStashes[Number(rawIdx)] ?? "",
  );

  const safeFonts = sanitizeDocumentGoogleFonts(input.googleFonts);
  const fontQuery = safeFonts
    .map(
      (f) =>
        `family=${encodeURIComponent(f).replace(/%20/g, "+")}:wght@400;500;600;700;800`,
    )
    .join("&");
  const fontLink = fontQuery
    ? `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${fontQuery}&display=swap" />`
    : "";

  const imgSrcSet = new Set<string>(["https:", "data:"]);
  if (origin && /^https?:\/\//i.test(origin)) imgSrcSet.add(origin);
  if (storageOrigin && /^https?:\/\//i.test(storageOrigin)) imgSrcSet.add(storageOrigin);
  const csp = `default-src 'none'; script-src 'unsafe-inline'; img-src ${Array.from(imgSrcSet).join(" ")}; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com data:;`;
  const baseCss = buildDocumentBaseCss(accent);
  const safeTitle = escapeHtml(input.title || input.doc.docNumber || "Document Editor");
  const safeNonce = JSON.stringify(input.editorNonce);
  const safeBankJson = JSON.stringify(blocks.bankBlock);
  const safeSigJson = JSON.stringify(blocks.signatureBlock);
  const safeAccentJson = JSON.stringify(accent);

  const editorCss = `
body[data-doc-mode="edit"] { cursor: default; user-select: none; }
body[data-doc-mode="edit"] [contenteditable="true"] { user-select: text; cursor: text; }
.doc-slot-block { position: relative; display: block; border-radius: 6px; transition: outline-color 120ms ease; }
span.doc-slot-block { display: inline-block; }
.doc-slot-chip { border-radius: 3px; transition: background-color 120ms ease; cursor: pointer; }
.doc-slot-chip:hover { background: rgba(37, 99, 235, 0.08); }
.doc-slot-chip-missing { padding: 0 4px; border: 1px dashed #d97706; background: #fef3c7; color: #92400e; font-size: 0.9em; }
.doc-slot-empty-meta:empty { display: none; }
.doc-meta-item:has(.doc-slot-empty-meta:empty),
.doc-tax-line span:has(.doc-slot-empty-meta:empty) { display: none; }
.doc-meta-item:has(.doc-slot-chip:not(:empty)) ~ .doc-meta-item:has(.doc-slot-chip:not(:empty))::before { content: " \u00B7 "; opacity: 0.65; }
.doc-slot-empty { display: inline-block; padding: 6px 10px; border: 1px dashed #94a3b8; border-radius: 6px; color: #64748b; font-size: 11px; }
[data-doc-hover="1"] { outline: 1.5px dashed rgba(37, 99, 235, 0.55) !important; outline-offset: 2px; }
[data-doc-selected="1"] { outline: 2px solid #2563eb !important; outline-offset: 2px; cursor: grab !important; }
[data-doc-dragging="1"] { outline: 2px solid #2563eb !important; outline-offset: 2px; cursor: grabbing !important; }
[data-doc-editing="1"] { outline: 2px solid #2563eb !important; outline-offset: 3px; background-color: rgba(37, 99, 235, 0.03); cursor: text !important; }
`;

  const editorScript = `<script>
(function() {
  var NONCE = ${safeNonce};
  var DEFAULT_ACCENT = ${safeAccentJson};
  var BLOCK_TEMPLATES = {
    bankBlock: ${safeBankJson},
    signatureBlock: ${safeSigJson}
  };
  var nodeSeq = 0;
  var selectedEl = null;
  var hoveredEl = null;
  var editingEl = null;
  var changeTimer = null;
  var dragState = null;
  var suppressNextClick = false;

  var SELECTABLE_TAGS = { H1:1, H2:1, H3:1, H4:1, P:1, DIV:1, SPAN:1, LI:1, DT:1, DD:1, STRONG:1, EM:1, FOOTER:1, HEADER:1, SECTION:1, TABLE:1, SVG:1, HR:1, ASIDE:1 };
  var GRAPHIC_TAGS = { SVG:1, HR:1, HEADER:1, FOOTER:1, SECTION:1, ASIDE:1 };
  var CONTAINER_CLASSES = ['doc-sheet', 'mq-inner', 'ci-main', 'ci-layout', 'ep-body-wrap', 'ol-inner'];

  function isRootContainer(el) {
    if (!el || el === document.body || el === document.documentElement) return true;
    for (var i = 0; i < CONTAINER_CLASSES.length; i += 1) {
      if (el.classList && el.classList.contains(CONTAINER_CLASSES[i])) return true;
    }
    return false;
  }

  function hasItemsLoop(el) {
    if (!el) return false;
    return !!(el.hasAttribute && (el.hasAttribute('data-omni-items-sample') || el.hasAttribute('data-omni-items-start') || (el.querySelector && el.querySelector('[data-omni-items-start]'))));
  }

  function ensureId(el) {
    if (!el.getAttribute('data-doc-node')) {
      nodeSeq += 1;
      el.setAttribute('data-doc-node', 'dn-' + nodeSeq);
    }
    return el.getAttribute('data-doc-node');
  }

  function rgbToHex(val, fallback) {
    var fb = fallback || '#0f172a';
    if (!val) return fb;
    var s = String(val).trim();
    if (s.charAt(0) === '#') return s.length === 4 ? '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3] : s;
    var m = s.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?/i);
    if (!m) return fb;
    if (typeof m[4] !== 'undefined' && parseFloat(m[4]) === 0) return fb;
    var r = Number(m[1]).toString(16).padStart(2, '0');
    var g = Number(m[2]).toString(16).padStart(2, '0');
    var b = Number(m[3]).toString(16).padStart(2, '0');
    return '#' + r + g + b;
  }

  function parseTranslate(el) {
    var t = el.style && el.style.transform ? el.style.transform : '';
    var m = t.match(/translate\\(\\s*(-?[\\d.]+)px\\s*,\\s*(-?[\\d.]+)px\\s*\\)/i);
    if (!m) return { x: 0, y: 0 };
    return { x: parseFloat(m[1]) || 0, y: parseFloat(m[2]) || 0 };
  }

  function prevMovableSibling(el) {
    var s = el ? el.previousElementSibling : null;
    while (s && (s.tagName === 'SCRIPT' || s.hasAttribute('data-omni-items-start') || s.hasAttribute('data-omni-items-end'))) {
      s = s.previousElementSibling;
    }
    return s;
  }

  function nextMovableSibling(el) {
    var s = el ? el.nextElementSibling : null;
    while (s && (s.tagName === 'SCRIPT' || s.hasAttribute('data-omni-items-start') || s.hasAttribute('data-omni-items-end'))) {
      s = s.nextElementSibling;
    }
    return s;
  }

  function resolveSvgFill(el) {
    var explicit = el.getAttribute('data-doc-fill');
    if (explicit) return explicit;
    var shapes = el.tagName.toLowerCase() === 'svg'
      ? el.querySelectorAll('path,rect,circle,polygon,ellipse')
      : [el];
    for (var i = 0; i < shapes.length; i += 1) {
      var f = (shapes[i].getAttribute('fill') || '').trim();
      if (!f || f === 'none' || f === '#fff' || f === '#ffffff' || f === 'white') continue;
      if (f.indexOf('var(') !== -1) {
        return rgbToHex(window.getComputedStyle(shapes[i]).fill, DEFAULT_ACCENT);
      }
      return rgbToHex(f, DEFAULT_ACCENT);
    }
    var cs = window.getComputedStyle(el);
    return rgbToHex(cs.backgroundColor, DEFAULT_ACCENT);
  }

  function pickTarget(raw) {
    if (!raw || raw.nodeType !== 1) return null;
    var svgOwner = raw.closest ? raw.closest('svg') : null;
    if (svgOwner && !isRootContainer(svgOwner)) return svgOwner;
    var itemsSample = raw.closest ? raw.closest('[data-omni-items-sample]') : null;
    if (itemsSample) {
      var enclosingTable = itemsSample.closest('table');
      return enclosingTable || itemsSample;
    }
    var block = raw.closest ? raw.closest('[data-omni-block]') : null;
    if (block) return block;
    var slot = raw.closest ? raw.closest('[data-omni-slot]') : null;
    if (slot) return slot;
    var cur = raw;
    while (cur && cur !== document.body) {
      var tagUpper = (cur.tagName || '').toUpperCase();
      if ((SELECTABLE_TAGS[tagUpper] || (cur.classList && cur.classList.contains('doc-banner')) || (cur.hasAttribute && cur.hasAttribute('data-doc-block'))) && !isRootContainer(cur)) {
        return cur;
      }
      cur = cur.parentElement;
    }
    return null;
  }

  function isGraphicElement(el, isSmartBlock) {
    if (!el || isSmartBlock) return false;
    var tagUpper = (el.tagName || '').toUpperCase();
    if (GRAPHIC_TAGS[tagUpper] === 1) return true;
    if (el.hasAttribute && el.hasAttribute('data-doc-block')) return true;
    if (el.classList) {
      if (
        el.classList.contains('doc-banner') ||
        el.classList.contains('mq-top-banner') ||
        el.classList.contains('mq-footer-wrap') ||
        el.classList.contains('ep-cover') ||
        el.classList.contains('ep-footer-band') ||
        el.classList.contains('ci-sidebar') ||
        el.classList.contains('ol-top-bar') ||
        el.classList.contains('ol-bottom-bar')
      ) {
        return true;
      }
    }
    return false;
  }

  function describe(el) {
    var cs = window.getComputedStyle(el);
    var isBlock = el.hasAttribute('data-omni-block');
    var isSlot = el.hasAttribute('data-omni-slot');
    var isItems = hasItemsLoop(el);
    var isSmartBlock = isBlock || isSlot || isItems;
    var fam = (cs.fontFamily || 'Inter').split(',')[0].replace(/['"]/g, '').trim();
    var opVal = parseFloat(el.style.opacity || cs.opacity);
    var opacity = Number.isFinite(opVal) ? Math.max(0.05, Math.min(1, opVal)) : 1;
    var bgHex = rgbToHex(cs.backgroundColor, DEFAULT_ACCENT);
    return {
      nodeId: ensureId(el),
      tag: isItems ? 'items' : el.tagName.toLowerCase(),
      isSmartBlock: isSmartBlock,
      isGraphic: isGraphicElement(el, isSmartBlock),
      blockName: isItems
        ? 'items'
        : isBlock
          ? el.getAttribute('data-omni-block')
          : isSlot
            ? el.getAttribute('data-omni-slot')
            : undefined,
      canMoveUp: !!prevMovableSibling(el),
      canMoveDown: !!nextMovableSibling(el),
      styles: {
        fontFamily: fam,
        fontSize: Math.round(parseFloat(cs.fontSize) || 12),
        fontWeight: cs.fontWeight || '400',
        fontStyle: cs.fontStyle || 'normal',
        textDecoration: (cs.textDecorationLine || cs.textDecoration || 'none').indexOf('underline') !== -1 ? 'underline' : 'none',
        textAlign: cs.textAlign || 'left',
        color: rgbToHex(cs.color, '#0f172a'),
        backgroundColor: bgHex,
        fill: el.tagName.toLowerCase() === 'svg' ? resolveSvgFill(el) : (el.getAttribute('data-doc-fill') || bgHex),
        opacity: Math.round(opacity * 100) / 100
      }
    };
  }

  function emitChange() {
    window.clearTimeout(changeTimer);
    changeTimer = window.setTimeout(function() {
      var clone = document.body.cloneNode(true);
      clone.querySelectorAll('script').forEach(function(s) { s.remove(); });
      clone.querySelectorAll('*').forEach(function(n) {
        n.removeAttribute('contenteditable');
        n.removeAttribute('data-doc-node');
        n.removeAttribute('data-doc-selected');
        n.removeAttribute('data-doc-hover');
        n.removeAttribute('data-doc-editing');
        n.removeAttribute('data-doc-dragging');
        n.removeAttribute('spellcheck');
      });
      window.parent.postMessage({
        source: 'omni-doc-editor',
        nonce: NONCE,
        type: 'htmlChange',
        bodyHtml: clone.innerHTML
      }, '*');
    }, 180);
  }

  function notifySelect(el) {
    window.parent.postMessage({
      source: 'omni-doc-editor',
      nonce: NONCE,
      type: 'select',
      info: el ? describe(el) : null
    }, '*');
  }

  function clearSelection() {
    if (selectedEl) {
      selectedEl.removeAttribute('data-doc-selected');
      selectedEl.removeAttribute('data-doc-dragging');
      selectedEl = null;
    }
    if (editingEl) {
      editingEl.removeAttribute('contenteditable');
      editingEl.removeAttribute('data-doc-editing');
      editingEl = null;
    }
  }

  function selectEl(el) {
    if (selectedEl === el) return;
    if (editingEl && editingEl !== el) {
      editingEl.removeAttribute('contenteditable');
      editingEl.removeAttribute('data-doc-editing');
      editingEl = null;
      emitChange();
    }
    if (selectedEl) {
      selectedEl.removeAttribute('data-doc-selected');
      selectedEl.removeAttribute('data-doc-dragging');
    }
    selectedEl = el;
    if (hoveredEl === el) {
      hoveredEl.removeAttribute('data-doc-hover');
      hoveredEl = null;
    }
    if (el) {
      el.setAttribute('data-doc-selected', '1');
      notifySelect(el);
    } else {
      notifySelect(null);
    }
  }

  function resolveInsertionParent() {
    var candidates = ['.mq-inner', '.ci-main', '.ep-body-wrap', '.ol-inner', '.doc-sheet'];
    for (var i = 0; i < candidates.length; i += 1) {
      var found = document.querySelector(candidates[i]);
      if (found) return found;
    }
    return document.body;
  }

  document.addEventListener('mouseover', function(e) {
    if (dragState) return;
    var t = pickTarget(e.target);
    if (hoveredEl && hoveredEl !== t) {
      hoveredEl.removeAttribute('data-doc-hover');
      hoveredEl = null;
    }
    if (t && t !== selectedEl && t !== editingEl) {
      hoveredEl = t;
      t.setAttribute('data-doc-hover', '1');
    }
  });

  document.addEventListener('mouseout', function(e) {
    if (hoveredEl && (!e.relatedTarget || !hoveredEl.contains(e.relatedTarget))) {
      hoveredEl.removeAttribute('data-doc-hover');
      hoveredEl = null;
    }
  });

  document.addEventListener('pointerdown', function(e) {
    if (e.button !== 0 || editingEl) return;
    var t = pickTarget(e.target);
    if (!t || t !== selectedEl) return;
    var origin = parseTranslate(t);
    dragState = {
      el: t,
      startX: e.clientX,
      startY: e.clientY,
      originX: origin.x,
      originY: origin.y,
      moved: false
    };
  });

  document.addEventListener('pointermove', function(e) {
    if (!dragState) return;
    var dx = Math.round(e.clientX - dragState.startX);
    var dy = Math.round(e.clientY - dragState.startY);
    if (!dragState.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
    dragState.moved = true;
    dragState.el.setAttribute('data-doc-dragging', '1');
    dragState.el.style.transform = 'translate(' + (dragState.originX + dx) + 'px, ' + (dragState.originY + dy) + 'px)';
  });

  function finishDrag() {
    if (!dragState) return;
    var st = dragState;
    dragState = null;
    st.el.removeAttribute('data-doc-dragging');
    if (st.moved) {
      suppressNextClick = true;
      window.setTimeout(function() { suppressNextClick = false; }, 120);
      emitChange();
    }
  }

  document.addEventListener('pointerup', finishDrag);
  document.addEventListener('pointercancel', finishDrag);

  document.addEventListener('click', function(e) {
    if (suppressNextClick) {
      suppressNextClick = false;
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (editingEl && editingEl.contains(e.target)) return;
    var t = pickTarget(e.target);
    if (t) {
      e.preventDefault();
      e.stopPropagation();
      selectEl(t);
    } else {
      clearSelection();
      notifySelect(null);
    }
  }, true);

  document.addEventListener('dblclick', function(e) {
    var t = pickTarget(e.target);
    if (!t) return;
    var tagUpper = (t.tagName || '').toUpperCase();
    if (tagUpper === 'SVG' || tagUpper === 'HR' || tagUpper === 'TABLE') return;
    if (t.hasAttribute('data-omni-block') || t.hasAttribute('data-omni-slot') || hasItemsLoop(t)) return;
    if (t.querySelector('[data-omni-block]') || t.querySelector('[data-omni-items-start]')) return;
    e.preventDefault();
    e.stopPropagation();
    selectEl(t);
    editingEl = t;
    t.setAttribute('contenteditable', 'true');
    t.setAttribute('data-doc-editing', '1');
    t.setAttribute('spellcheck', 'false');
    t.focus();
  }, true);

  document.addEventListener('input', function(e) {
    if (editingEl && editingEl.contains(e.target)) {
      emitChange();
    }
  });

  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') {
      if (editingEl) {
        editingEl.blur();
      } else {
        clearSelection();
        notifySelect(null);
      }
    }
  });

  document.addEventListener('focusout', function(e) {
    if (editingEl && e.target === editingEl) {
      editingEl.removeAttribute('contenteditable');
      editingEl.removeAttribute('data-doc-editing');
      editingEl.removeAttribute('spellcheck');
      editingEl = null;
      emitChange();
    }
  });

  function findById(nodeId) {
    if (!nodeId) return null;
    return document.querySelector('[data-doc-node="' + String(nodeId).replace(/[^a-zA-Z0-9_-]/g, '') + '"]');
  }

  window.addEventListener('message', function(e) {
    var data = e.data;
    if (!data || data.target !== 'omni-doc-frame' || data.nonce !== NONCE) return;

    if (data.cmd === 'clearSelection') {
      clearSelection();
      return;
    }

    if (data.cmd === 'updateStyle' && data.nodeId && data.patch) {
      var el = findById(data.nodeId);
      if (!el || el.hasAttribute('data-omni-block') || el.hasAttribute('data-omni-slot') || hasItemsLoop(el)) return;
      var p = data.patch;
      if (typeof p.fontFamily === 'string') el.style.fontFamily = "'" + p.fontFamily.replace(/['"]/g, '') + "', sans-serif";
      if (typeof p.fontSize === 'number') el.style.fontSize = Math.max(8, Math.min(72, p.fontSize)) + 'px';
      if (typeof p.fontWeight === 'string') el.style.fontWeight = p.fontWeight;
      if (typeof p.fontStyle === 'string') el.style.fontStyle = p.fontStyle;
      if (typeof p.textDecoration === 'string') el.style.textDecoration = p.textDecoration;
      if (typeof p.textAlign === 'string') el.style.textAlign = p.textAlign;
      if (typeof p.color === 'string') el.style.color = p.color;
      if (typeof p.backgroundColor === 'string') {
        el.style.backgroundColor = p.backgroundColor;
        if (el.tagName.toLowerCase() === 'hr') {
          el.style.borderColor = p.backgroundColor;
        }
        el.setAttribute('data-doc-fill', p.backgroundColor);
      }
      if (typeof p.opacity === 'number' && Number.isFinite(p.opacity)) {
        el.style.opacity = String(Math.max(0.05, Math.min(1, p.opacity)));
      }
      if (typeof p.padding === 'string' && /^[0-9px% .]{1,40}$/.test(p.padding.trim())) {
        el.style.padding = p.padding.trim();
      }
      if (typeof p.borderRadius === 'string' && /^[0-9px% .]{1,40}$/.test(p.borderRadius.trim())) {
        el.style.borderRadius = p.borderRadius.trim();
      }
      if (typeof p.fill === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(p.fill)) {
        el.setAttribute('data-doc-fill', p.fill);
        if (el.tagName.toLowerCase() === 'svg') {
          var shapes = el.querySelectorAll('path,rect,circle,polygon,ellipse');
          var updatedAny = false;
          shapes.forEach(function(sh) {
            var cur = (sh.getAttribute('fill') || '').toLowerCase();
            if (cur && cur !== 'none' && cur !== '#fff' && cur !== '#ffffff' && cur !== 'white') {
              sh.setAttribute('fill', p.fill);
              sh.style.fill = p.fill;
              updatedAny = true;
            }
          });
          if (!updatedAny && shapes.length > 0) {
            shapes[0].setAttribute('stroke', p.fill);
            shapes[0].style.stroke = p.fill;
          }
        } else if (el.tagName.toLowerCase() === 'hr') {
          el.style.backgroundColor = p.fill;
          el.style.borderColor = p.fill;
        } else {
          el.style.backgroundColor = p.fill;
        }
      }
      notifySelect(el);
      emitChange();
      return;
    }

    if (data.cmd === 'moveOrder' && data.nodeId) {
      var target = findById(data.nodeId);
      if (!target || isRootContainer(target) || !target.parentElement) return;
      var parent = target.parentElement;
      if (data.direction === 'up') {
        var prev = prevMovableSibling(target);
        if (prev) parent.insertBefore(target, prev);
      } else if (data.direction === 'down') {
        var next = nextMovableSibling(target);
        if (next) parent.insertBefore(next, target);
      }
      notifySelect(target);
      emitChange();
      return;
    }

    if (data.cmd === 'duplicateSelected' && data.nodeId) {
      var src = findById(data.nodeId);
      if (!src || isRootContainer(src) || !src.parentElement) return;
      if (src.hasAttribute('data-omni-block') || src.hasAttribute('data-omni-slot') || hasItemsLoop(src)) return;
      var copy = src.cloneNode(true);
      copy.removeAttribute('data-doc-node');
      copy.removeAttribute('data-doc-selected');
      copy.removeAttribute('data-doc-hover');
      copy.querySelectorAll('[data-doc-node]').forEach(function(n) { n.removeAttribute('data-doc-node'); });
      src.parentElement.insertBefore(copy, src.nextSibling);
      selectEl(copy);
      emitChange();
      return;
    }

    if (data.cmd === 'deleteSelected' && data.nodeId) {
      var victim = findById(data.nodeId);
      if (!victim || isRootContainer(victim)) return;
      if (victim.hasAttribute('data-omni-block') || victim.hasAttribute('data-omni-slot') || hasItemsLoop(victim)) return;
      clearSelection();
      victim.remove();
      notifySelect(null);
      emitChange();
      return;
    }

    if (data.cmd === 'insertBlock' && typeof data.blockType === 'string') {
      var created = null;
      var bt = data.blockType;
      if (bt === 'heading') {
        created = document.createElement('h2');
        created.className = 'doc-added-heading';
        created.style.cssText = 'margin:16px 0 8px;font-size:18px;font-weight:700;color:#0f172a;';
        created.textContent = 'New Section Heading';
      } else if (bt === 'text') {
        created = document.createElement('p');
        created.className = 'doc-added-text';
        created.style.cssText = 'margin:8px 0;font-size:12px;line-height:1.65;color:#334155;';
        created.textContent = 'Write your message or project details here.';
      } else if (bt === 'divider') {
        created = document.createElement('hr');
        created.className = 'doc-added-divider';
        created.setAttribute('data-doc-block', 'divider');
        created.style.cssText = 'border:0;height:2px;background:#cbd5e1;margin:16px 0;border-radius:999px;';
      } else if (bt === 'banner') {
        created = document.createElement('div');
        created.className = 'doc-banner';
        created.setAttribute('data-doc-block', 'banner');
        created.style.cssText = 'background:var(--doc-accent);color:#ffffff;padding:16px 22px;border-radius:12px;margin:14px 0;font-size:14px;font-weight:700;letter-spacing:-0.01em;';
        created.textContent = 'Highlighted Banner Title';
      } else if (bt === 'wave') {
        var holder = document.createElement('div');
        holder.innerHTML = '<svg class="doc-banner doc-wave-graphic" data-doc-block="wave" viewBox="0 0 680 64" preserveAspectRatio="none" style="display:block;width:100%;height:52px;margin:12px 0;"><path d="M0,32 C160,68 340,-4 520,32 C600,48 648,38 680,22 L680,64 L0,64 Z" fill="var(--doc-accent)" opacity="0.9"></path><path d="M0,44 C180,14 380,68 680,30 L680,64 L0,64 Z" fill="var(--doc-accent)" opacity="0.32"></path></svg>';
        created = holder.firstElementChild;
      } else if (bt === 'slot' && typeof data.slotToken === 'string' && /^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(data.slotToken)) {
        var key = data.slotToken;
        if (BLOCK_TEMPLATES[key]) {
          created = document.createElement('div');
          created.className = 'doc-slot-block';
          created.setAttribute('contenteditable', 'false');
          created.setAttribute('data-omni-block', key);
          created.innerHTML = BLOCK_TEMPLATES[key];
        } else {
          created = document.createElement('span');
          created.className = 'doc-slot-chip doc-slot-chip-missing';
          created.setAttribute('contenteditable', 'false');
          created.setAttribute('data-omni-slot', key);
          created.textContent = '[' + key + ']';
        }
      }
      if (!created) return;

      var anchorParent = resolveInsertionParent();
      if (selectedEl && !isRootContainer(selectedEl) && selectedEl.parentElement && !selectedEl.closest('[data-omni-items-sample]')) {
        selectedEl.parentElement.insertBefore(created, selectedEl.nextSibling);
      } else {
        anchorParent.appendChild(created);
      }
      if (created.scrollIntoView) created.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      selectEl(created);
      emitChange();
    }
  });
})();
</script>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta http-equiv="Content-Security-Policy" content="${csp}" />
<title>${safeTitle}</title>
${fontLink}
<style>
${baseCss}
${safeCss}
${editorCss}
</style>
</head>
<body data-doc-mode="edit">
${editableHtml}
${editorScript}
</body>
</html>`;
}

/**
 * Restores every protected Smart Block & inline Smart Slot chip back into `{{slotKey}}`
 * syntax, strips temporary editor attributes, and sanitizes the resulting template HTML.
 */
export function restoreSlotsFromEditedHtml(bodyHtml: string): string {
  if (typeof DOMParser === "undefined") {
    return sanitizeDocumentHtml(bodyHtml);
  }
  const parser = new DOMParser();
  const parsed = parser.parseFromString(`<div id="omni-doc-root">${bodyHtml}</div>`, "text/html");
  const root = parsed.getElementById("omni-doc-root");
  if (!root) return sanitizeDocumentHtml(bodyHtml);

  root.querySelectorAll("script").forEach((el) => el.remove());

  // Remove sample repeatable rows and restore exact raw `{{#items}}...{{/items}}` blocks
  // via placeholder tokens so innerHTML does NOT escape `<tr>`/`<td>` tags.
  const loopTokens = new Map<string, string>();
  let loopSeq = 0;

  root.querySelectorAll("[data-omni-items-sample]").forEach((el) => el.remove());
  root.querySelectorAll("[data-omni-items-end]").forEach((el) => el.remove());
  root.querySelectorAll("[data-omni-items-start]").forEach((el) => {
    const encoded = el.getAttribute("data-omni-items-tpl") ?? "";
    let decoded: string;
    try {
      decoded = decodeURIComponent(encoded);
    } catch {
      decoded = "";
    }
    const token = `__OMNI_ITEMS_RESTORE_${loopSeq}__`;
    loopSeq += 1;
    loopTokens.set(token, `{{#items}}${sanitizeDocumentHtml(decoded)}{{/items}}`);
    el.replaceWith(parsed.createTextNode(token));
  });

  root.querySelectorAll("[data-omni-block]").forEach((el) => {
    const key = el.getAttribute("data-omni-block") ?? "";
    if (/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(key)) {
      el.replaceWith(parsed.createTextNode(`{{${key}}}`));
    }
  });

  root.querySelectorAll("[data-omni-slot]").forEach((el) => {
    const key = el.getAttribute("data-omni-slot") ?? "";
    if (/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(key)) {
      el.replaceWith(parsed.createTextNode(`{{${key}}}`));
    }
  });

  const stripAttrs = [
    "contenteditable",
    "data-doc-node",
    "data-doc-selected",
    "data-doc-hover",
    "data-doc-editing",
    "data-doc-dragging",
    "data-doc-fill",
    "data-omni-items-start",
    "data-omni-items-end",
    "data-omni-items-sample",
    "data-omni-items-tpl",
    "spellcheck",
  ];
  root.querySelectorAll("*").forEach((el) => {
    for (const attr of stripAttrs) {
      el.removeAttribute(attr);
    }
  });

  let restored = sanitizeDocumentHtml(
    collapseStorageOriginsInCode(root.innerHTML, getDocumentStorageOrigin()),
  );
  for (const [token, loopMarkup] of loopTokens.entries()) {
    restored = restored.replace(token, () => loopMarkup);
  }
  return restored;
}

export async function printDocumentHtmlAsPdf(
  input: Omit<BuildDocumentSrcDocInput, "mode">,
): Promise<void> {
  if (typeof document === "undefined" || !document.body) {
    throw new Error("Print preview is only available in a browser window.");
  }

  const srcDoc = buildDocumentIframeSrcDoc({
    ...input,
    mode: "print",
    showMissingPlaceholders: false,
  });

  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.setAttribute("sandbox", "allow-same-origin allow-modals");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.style.visibility = "hidden";

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    iframe.remove();
  };

  const safetyTimer = window.setTimeout(cleanup, 60_000);

  const loaded = new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    iframe.addEventListener("load", finish, { once: true });
    window.setTimeout(finish, 5_000);
  });

  iframe.srcdoc = srcDoc;
  document.body.appendChild(iframe);

  await loaded;

  const win = iframe.contentWindow;
  const doc = iframe.contentDocument;
  if (!win || !doc) {
    window.clearTimeout(safetyTimer);
    cleanup();
    throw new Error("Could not open the print view. Please try again.");
  }

  // Wait briefly for Google Fonts and logos to finish loading before printing.
  try {
    if ("fonts" in doc && doc.fonts?.ready) {
      await Promise.race([
        doc.fonts.ready,
        new Promise<void>((resolve) => window.setTimeout(resolve, 2_000)),
      ]);
    }
  } catch {
    // Continue even if font readiness rejects.
  }

  try {
    const imgs = Array.from(doc.querySelectorAll("img"));
    if (imgs.length > 0) {
      await Promise.race([
        Promise.all(
          imgs.map(
            (img) =>
              img.complete
                ? Promise.resolve()
                : new Promise<void>((resolve) => {
                    img.addEventListener("load", () => resolve(), { once: true });
                    img.addEventListener("error", () => resolve(), { once: true });
                  }),
          ),
        ),
        new Promise<void>((resolve) => window.setTimeout(resolve, 3_000)),
      ]);
    }
  } catch {
    // Continue even if image waiting fails.
  }

  win.addEventListener(
    "afterprint",
    () => {
      window.clearTimeout(safetyTimer);
      cleanup();
    },
    { once: true },
  );

  win.focus();
  win.print();
}

export function buildSampleDocPreviewData(
  tpl: {
    kind: DocTemplateKind;
    name: string;
    prefix: string;
    currency: string;
    taxRate: number;
    validityDays: number;
    headerTitle?: string;
    introText?: string;
    termsText?: string;
    footerNote?: string;
    updatedAt?: string;
  },
  overrides?: Partial<DocumentRenderData>,
): DocumentRenderData {
  const isLetter = tpl.kind === "letter";
  const items = isLetter
    ? []
    : [
        {
          name: "Brand Strategy & Discovery Workshop",
          qty: 1,
          unitPrice: 3_500_000,
          total: 3_500_000,
          unit: "pkg",
        },
        {
          name: "Visual Identity & Launch Collateral",
          qty: 2,
          unitPrice: 1_250_000,
          total: 2_500_000,
          unit: "set",
        },
      ];
  const subtotal = items.reduce((sum, item) => sum + item.total, 0);
  const discount = 0;
  const taxRate = Number.isFinite(tpl.taxRate) ? tpl.taxRate : 11;
  const taxAmount = Math.round((subtotal - discount) * (taxRate / 100));
  const createdAt = tpl.updatedAt || "2026-12-28T00:00:00.000Z";
  const baseMs = Date.parse(createdAt) || 1_798_416_000_000;
  const validDays = Number.isFinite(tpl.validityDays) ? tpl.validityDays : 14;
  const cleanPrefix = (tpl.prefix || "DOC").toUpperCase();

  return {
    docNumber: `${cleanPrefix}-2026-0001`,
    kind: tpl.kind,
    title:
      overrides?.title ||
      (tpl.kind === "letter"
        ? `Confirmation Notice — ${tpl.name}`
        : `Sample ${tpl.name}`),
    status: "draft",
    createdAt,
    validUntil: new Date(baseMs + validDays * 86_400_000).toISOString().slice(0, 10),
    customerName: "Budi Santoso",
    customerCompany: "PT Maju Bersama",
    customerPhone: "+62 812-3456-7890",
    customerEmail: "budi@majubersama.example",
    headerTitle: tpl.headerTitle || undefined,
    introText: tpl.introText || undefined,
    bodyText:
      tpl.kind === "letter"
        ? "We are pleased to confirm our updated partnership terms and look forward to continuing our work together over the coming quarter."
        : tpl.kind === "proposal"
          ? "Our goal is to deliver practical, measurable results with clear milestones, open communication, and zero surprise costs."
          : undefined,
    termsText: tpl.termsText || undefined,
    footerNote: tpl.footerNote || undefined,
    currency: tpl.currency || "IDR",
    items,
    subtotal,
    discount,
    taxRate,
    taxAmount,
    total: subtotal - discount + taxAmount,
    ...overrides,
  };
}
