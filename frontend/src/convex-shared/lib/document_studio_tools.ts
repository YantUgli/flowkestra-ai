import type { ToolDefinition } from "./gateway";
import {
  extractAndSanitizeDocumentHtmlAndCss,
  sanitizeDocumentCss,
  sanitizeDocumentGoogleFonts,
  sanitizeLayoutPreset,
  sanitizeSampleMergeValues,
  type DocLayoutPresetId,
  type DocSampleMergeEntry,
} from "./document_studio_sanitize";

export type DocumentTemplateKind = "quotation" | "invoice" | "letter" | "proposal";

export type DocumentTextReplacementOp = {
  find: string;
  replace: string;
};

export type DocumentTemplatePatchPayload = {
  summary?: string;
  name?: string;
  kind?: DocumentTemplateKind;
  layoutPreset?: DocLayoutPresetId;
  headerTitle?: string;
  introText?: string;
  termsText?: string;
  footerNote?: string;
  prefix?: string;
  currency?: string;
  taxRate?: number;
  validityDays?: number;
  coverMessageTemplate?: string;
  isDefault?: boolean;
  designHtml?: string;
  designCss?: string;
  cssAppend?: string;
  findReplaceHtml?: DocumentTextReplacementOp[];
  findReplaceCss?: DocumentTextReplacementOp[];
  googleFonts?: string[];
  sampleMergeValues?: DocSampleMergeEntry[];
  applyBrandColors?: boolean;
};

const MAX_REPLACE_OPS = 12;
const MAX_REPLACE_FIND_CHARS = 8_000;
const MAX_REPLACE_VALUE_CHARS = 12_000;

function sanitizeFindReplaceOps(raw: unknown): DocumentTextReplacementOp[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const ops: DocumentTextReplacementOp[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const entry = item as { find?: unknown; replace?: unknown };
    if (typeof entry.find !== "string" || typeof entry.replace !== "string") continue;
    const find = entry.find.slice(0, MAX_REPLACE_FIND_CHARS);
    const replace = entry.replace.slice(0, MAX_REPLACE_VALUE_CHARS);
    if (!find.trim()) continue;
    ops.push({ find, replace });
    if (ops.length >= MAX_REPLACE_OPS) break;
  }
  return ops.length > 0 ? ops : undefined;
}

const VALID_DOC_KINDS = new Set<DocumentTemplateKind>([
  "quotation",
  "invoice",
  "letter",
  "proposal",
]);

function strOrUndef(val: unknown, maxLen: number): string | undefined {
  if (typeof val !== "string") return undefined;
  return val.trim().slice(0, maxLen);
}

function nonEmptyStr(val: unknown, maxLen: number): string | undefined {
  const s = strOrUndef(val, maxLen);
  return s && s.length > 0 ? s : undefined;
}

/**
 * Validates and sanitizes raw `design_document_template` tool arguments.
 * Safety invariant: never accepts `saveDraft` or `publish` auto-commit flags.
 */
export function sanitizeDesignDocumentTemplateArgs(
  raw: Record<string, unknown>,
): DocumentTemplatePatchPayload | null {
  const patch: DocumentTemplatePatchPayload = {};

  const summary = nonEmptyStr(raw.summary, 180);
  if (summary) patch.summary = summary;

  const name = nonEmptyStr(raw.name, 100);
  if (name) patch.name = name;

  const rawKind = nonEmptyStr(raw.kind, 24) as DocumentTemplateKind | undefined;
  if (rawKind && VALID_DOC_KINDS.has(rawKind)) patch.kind = rawKind;

  if (typeof raw.layoutPreset === "string" && raw.layoutPreset.trim()) {
    patch.layoutPreset = sanitizeLayoutPreset(raw.layoutPreset);
  }

  const headerTitle = nonEmptyStr(raw.headerTitle, 100);
  if (headerTitle) patch.headerTitle = headerTitle;

  const introText = strOrUndef(raw.introText, 1200);
  if (introText !== undefined) patch.introText = introText;

  const termsText = strOrUndef(raw.termsText, 2000);
  if (termsText !== undefined) patch.termsText = termsText;

  const footerNote = strOrUndef(raw.footerNote, 400);
  if (footerNote !== undefined) patch.footerNote = footerNote;

  const prefix = nonEmptyStr(raw.prefix, 8);
  if (prefix) patch.prefix = prefix.toUpperCase();

  const currency = nonEmptyStr(raw.currency, 8);
  if (currency) patch.currency = currency.toUpperCase();

  if (typeof raw.taxRate === "number" && Number.isFinite(raw.taxRate)) {
    patch.taxRate = Math.max(0, Math.min(100, raw.taxRate));
  }

  if (typeof raw.validityDays === "number" && Number.isFinite(raw.validityDays)) {
    patch.validityDays = Math.max(1, Math.min(365, Math.round(raw.validityDays)));
  }

  const coverMessageTemplate = strOrUndef(raw.coverMessageTemplate, 1500);
  if (coverMessageTemplate !== undefined) {
    patch.coverMessageTemplate = coverMessageTemplate;
  }

  if (typeof raw.isDefault === "boolean") {
    patch.isDefault = raw.isDefault;
  }

  const hasRawHtml = typeof raw.designHtml === "string";
  const hasRawCss = typeof raw.designCss === "string";
  if (hasRawHtml || hasRawCss) {
    const { html, css } = extractAndSanitizeDocumentHtmlAndCss(
      hasRawHtml ? (raw.designHtml as string) : undefined,
      hasRawCss ? (raw.designCss as string) : undefined,
    );
    if (hasRawHtml && html) patch.designHtml = html;
    if ((hasRawCss || (hasRawHtml && css)) && css) patch.designCss = css;
  }

  if (typeof raw.cssAppend === "string" && raw.cssAppend.trim()) {
    const cleanAppend = sanitizeDocumentCss(raw.cssAppend.slice(0, 12_000));
    if (cleanAppend) patch.cssAppend = cleanAppend;
  }

  const findReplaceHtml = sanitizeFindReplaceOps(raw.findReplaceHtml);
  if (findReplaceHtml) {
    patch.findReplaceHtml = findReplaceHtml.map((op) => ({
      find: op.find,
      replace: sanitizeDocumentHtmlFragment(op.replace),
    }));
  }

  const findReplaceCss = sanitizeFindReplaceOps(raw.findReplaceCss);
  if (findReplaceCss) {
    patch.findReplaceCss = findReplaceCss.map((op) => ({
      find: op.find,
      replace: sanitizeDocumentCss(op.replace),
    }));
  }

  if (raw.googleFonts !== undefined) {
    const cleanFonts = sanitizeDocumentGoogleFonts(raw.googleFonts);
    if (cleanFonts.length > 0) patch.googleFonts = cleanFonts;
  }

  if (raw.sampleMergeValues !== undefined) {
    const cleanMerge = sanitizeSampleMergeValues(raw.sampleMergeValues);
    if (cleanMerge.length > 0) patch.sampleMergeValues = cleanMerge;
  }

  if (typeof raw.applyBrandColors === "boolean") {
    patch.applyBrandColors = raw.applyBrandColors;
  }

  const meaningfulKeys = Object.keys(patch).filter((k) => k !== "summary");
  return meaningfulKeys.length > 0 ? patch : null;
}

function sanitizeDocumentHtmlFragment(raw: string): string {
  if (!raw) return "";
  // Preserve leading/trailing spaces inside tiny inline snippets while removing unsafe markup.
  const { html } = extractAndSanitizeDocumentHtmlAndCss(raw, undefined);
  return html;
}

export const DESIGN_DOCUMENT_TEMPLATE_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "design_document_template",
    description:
      "Push a live UNSAVED draft update directly to the open Documents Studio A4 preview (with 1-click Undo). SPEED RULE: When modifying an existing open draft, ALWAYS inspect the Live Draft HTML & CSS in the screen context first and use surgical `findReplaceHtml`, `findReplaceCss`, or `cssAppend` — do NOT rewrite the entire document for small tweaks (moving columns, resizing signature space, recoloring, text tweaks). Reserve full `designHtml`/`designCss` strictly for blank drafts, first designs, Match a Style, or complete layout overhauls. COLOR RULE: Use `var(--doc-accent)` (with opacity/tint) for accent-colored waves, headers, bars, and highlights so the Accent Color swatch works everywhere; keep `applyBrandColors: false` (or omit it) unless the user explicitly asks to reset to Brand Kit colors. TABLE RULE: Prefer `{{#items}}<tr>...</tr>{{/items}}` paired with separate totals slots ({{subtotal}}, {{discount}}, {{taxRate}}, {{taxAmount}}, {{total}}), and NEVER mix `{{itemsTable}}` with separate totals slots. Does NOT save or publish automatically.",
    parameters: {
      type: "object",
      properties: {
        summary: {
          type: "string",
          description: "Short plain-English description of this change (max 180 chars).",
        },
        name: { type: "string", description: "Template name." },
        kind: {
          type: "string",
          enum: ["quotation", "invoice", "letter", "proposal"],
        },
        layoutPreset: {
          type: "string",
          enum: [
            "modern_quotation",
            "clean_invoice",
            "executive_proposal",
            "official_letterhead",
            "custom",
          ],
        },
        headerTitle: { type: "string" },
        introText: { type: "string" },
        termsText: { type: "string" },
        footerNote: { type: "string" },
        prefix: { type: "string" },
        currency: { type: "string" },
        taxRate: { type: "number" },
        validityDays: { type: "number" },
        coverMessageTemplate: { type: "string" },
        isDefault: { type: "boolean" },
        findReplaceHtml: {
          type: "array",
          description:
            "PREFERRED for targeted HTML edits (reordering table columns, changing signature markup, swapping hardcoded SVG hex fills to var(--doc-accent), editing labels). Replaces all exact occurrences of `find` with `replace` inside the open draft HTML. Always copy `find` verbatim from Live Draft HTML in screen context.",
          items: {
            type: "object",
            properties: {
              find: { type: "string", description: "Exact substring from Live Draft HTML." },
              replace: { type: "string", description: "Safe replacement HTML fragment." },
            },
            required: ["find", "replace"],
            additionalProperties: false,
          },
        },
        findReplaceCss: {
          type: "array",
          description:
            "PREFERRED for targeted CSS edits (adjusting spacing, heights, font sizes, replacing hardcoded hex colors with var(--doc-accent)). Replaces all exact occurrences of `find` with `replace` inside the open draft CSS. Always copy `find` verbatim from Live Draft CSS in screen context.",
          items: {
            type: "object",
            properties: {
              find: { type: "string", description: "Exact substring from Live Draft CSS." },
              replace: { type: "string", description: "Safe replacement CSS fragment." },
            },
            required: ["find", "replace"],
            additionalProperties: false,
          },
        },
        designHtml: {
          type: "string",
          description:
            "Full A4 portrait HTML (use ONLY for blank canvases, new templates, Match a Style, or full redesigns). Use {{smartSlots}}, repeatable {{#items}}<tr>...</tr>{{/items}} rows ({{itemIndex}}, {{itemNumber}}, {{itemName}}, {{itemUnit}}, {{itemQty}}, {{itemUnitPrice}}, {{itemTotal}}), separate totals slots ({{subtotal}}, {{discount}}, {{taxRate}}, {{taxAmount}}, {{total}}), decorative banners / safe inline <svg> (<path>, <linearGradient>, <radialGradient>, <clipPath>, <defs>), and var(--doc-accent). WARNING: NEVER combine {{itemsTable}} with separate totals slots (causes duplicate totals!).",
        },
        designCss: {
          type: "string",
          description:
            "Full A4 CSS (use ONLY with full redesigns/new drafts). Define `:root { --doc-accent: <hex>; }` and reference `var(--doc-accent)` for brand accents, with @page / @media print / break-inside: avoid rules.",
        },
        cssAppend: {
          type: "string",
          description:
            "Surgical CSS tweak appended onto the current draft CSS (max 12,000 chars). ONLY target exact class/ID selectors verified in Live Draft HTML / Detected CSS Classes!",
        },
        googleFonts: {
          type: "array",
          items: { type: "string" },
          description: "Up to 4 allowlisted Google Font names.",
        },
        sampleMergeValues: {
          type: "array",
          items: {
            type: "object",
            properties: {
              key: { type: "string" },
              value: { type: "string" },
            },
            required: ["key", "value"],
          },
          description: "Preview-only custom mail-merge sample values.",
        },
        applyBrandColors: {
          type: "boolean",
          description:
            "Leave false/omitted to keep the user's chosen document Accent Color. ONLY set true when the user explicitly asks to reset back to the workspace Brand Kit color.",
        },
      },
      additionalProperties: false,
    },
  },
};

export const MANAGE_DOCUMENT_STUDIO_TOOL_NAME = "manage_document_studio" as const;

export const MANAGE_DOCUMENT_STUDIO_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: MANAGE_DOCUMENT_STUDIO_TOOL_NAME,
    description:
      "Read workspace document templates ('list_templates', 'get_template_design') or publish a template's saved visual draft to Company Vault ('publish_template'). ONLY call 'publish_template' when the user explicitly asks to publish it. Permanent deletes stay human-only in the UI.",
    parameters: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["list_templates", "get_template_design", "publish_template"],
        },
        templateId: {
          type: "string",
          description:
            "Exact companyDocTemplates ID (required for get_template_design and publish_template).",
        },
      },
      required: ["action"],
      additionalProperties: false,
    },
  },
};
