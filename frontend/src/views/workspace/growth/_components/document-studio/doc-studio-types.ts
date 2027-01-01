import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  escapeHtml,
  extractAndSanitizeDocumentHtmlAndCss,
  extractCustomMergeKeys,
  getDocumentStarterPreset,
  sanitizeDocumentAccentColor,
  sanitizeDocumentGoogleFonts,
  sanitizeDocumentImageUrl,
  sanitizeLayoutPreset,
  sanitizeSampleMergeValues,
  type DocLayoutPresetId,
  type DocSampleMergeEntry,
  type DocStarterPreset,
  type DocTemplateKind,
  type DocumentRenderBrandKit,
} from "@/lib/document-studio-engine.ts";

export type DocStudioViewMode = "home" | "studio";
export type DocCanvasMode = "preview" | "edit";
export type DocInspectorTab = "design" | "slots" | "settings";
export type DocHomeFilter = "all" | "published" | "draft" | "classic";
export type DocDesignStatus = "classic" | "draft" | "published";

export const DOC_KIND_LABELS: Record<DocTemplateKind, string> = {
  quotation: "Quotation",
  invoice: "Invoice",
  proposal: "Proposal",
  letter: "Official Letter",
};

export const DOC_INSPECTOR_TABS: ReadonlyArray<{
  id: DocInspectorTab;
  label: string;
}> = [
  { id: "design", label: "Design & Brand" },
  { id: "slots", label: "Smart Slots" },
  { id: "settings", label: "Settings" },
];

export type DocStudioTemplateRow = {
  _id: Id<"companyDocTemplates">;
  kind: DocTemplateKind;
  name: string;
  prefix: string;
  currency: string;
  taxRate: number;
  validityDays: number;
  headerTitle: string;
  introText: string;
  termsText: string;
  footerNote: string;
  coverMessageTemplate: string;
  isDefault: boolean;
  updatedAt: string;
  designHtml?: string;
  designCss?: string;
  designGoogleFonts?: string[];
  layoutPreset?: string;
  designStatus?: DocDesignStatus;
  publishedHtml?: string;
  publishedCss?: string;
  publishedGoogleFonts?: string[];
  sampleMergeValues?: DocSampleMergeEntry[];
  draftUpdatedAt?: string;
  publishedAt?: string;
  publishedBy?: string;
};

export type DocStudioDraft = {
  templateId?: Id<"companyDocTemplates">;
  kind: DocTemplateKind;
  name: string;
  prefix: string;
  currency: string;
  taxRate: number;
  validityDays: number;
  headerTitle: string;
  introText: string;
  termsText: string;
  footerNote: string;
  coverMessageTemplate: string;
  isDefault: boolean;
  designHtml: string;
  designCss: string;
  designGoogleFonts: string[];
  layoutPreset: DocLayoutPresetId;
  sampleMergeValues: DocSampleMergeEntry[];
  designStatus: DocDesignStatus;
  publishedHtml?: string;
  publishedAt?: string;
  publishedBy?: string;
  draftUpdatedAt?: string;
};

export type DocTextReplaceOp = {
  find: string;
  replace: string;
};

export type DocStudioPatchPayload = {
  summary?: string;
  name?: string;
  kind?: DocTemplateKind;
  layoutPreset?: string;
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
  findReplaceHtml?: DocTextReplaceOp[];
  findReplaceCss?: DocTextReplaceOp[];
  generatedImage?: {
    storageId?: string;
    url: string;
    title?: string;
    purpose?: string;
  };
  googleFonts?: string[];
  sampleMergeValues?: DocSampleMergeEntry[];
  applyBrandColors?: boolean;
};

export type DocStudioPatchDiagnostics = {
  draft: DocStudioDraft;
  changed: boolean;
  appliedOps: number;
  missedOps: string[];
  cssWarnings: string[];
  brandColorReset: boolean;
};

export function getDocDesignStatus(tpl: {
  designStatus?: DocDesignStatus;
  publishedHtml?: string;
  designHtml?: string;
}): DocDesignStatus {
  if (tpl.publishedHtml?.trim()) return "published";
  if (tpl.designStatus === "published") return "published";
  if (tpl.designStatus === "draft" || tpl.designHtml?.trim()) return "draft";
  return "classic";
}

export function hasUnpublishedDocChanges(tpl: {
  designHtml?: string;
  publishedHtml?: string;
  draftUpdatedAt?: string;
  publishedAt?: string;
}): boolean {
  if (!tpl.publishedHtml?.trim()) return false;
  if (!tpl.draftUpdatedAt) return false;
  if (!tpl.publishedAt) return true;
  return Date.parse(tpl.draftUpdatedAt) > Date.parse(tpl.publishedAt);
}

export function buildDocStudioDraftFromStarter(
  preset: DocStarterPreset,
  brandKit?: DocumentRenderBrandKit | null,
): DocStudioDraft {
  const accent = sanitizeDocumentAccentColor(brandKit?.accentColor);
  const cssWithBrand = replaceCssAccentVar(preset.css, accent);
  return {
    kind: preset.kind,
    name: preset.defaultName,
    prefix: preset.defaultPrefix,
    currency: "IDR",
    taxRate: 11,
    validityDays: 14,
    headerTitle: preset.defaultHeaderTitle,
    introText: preset.defaultIntroText,
    termsText: preset.defaultTermsText,
    footerNote: preset.defaultFooterNote,
    coverMessageTemplate: preset.defaultCoverMessage,
    isDefault: false,
    designHtml: preset.html,
    designCss: cssWithBrand,
    designGoogleFonts: [...preset.googleFonts],
    layoutPreset: preset.id,
    sampleMergeValues: [...preset.sampleMergeValues],
    designStatus: "draft",
  };
}

export function buildBlankDocStudioDraft(
  brandKit?: DocumentRenderBrandKit | null,
): DocStudioDraft {
  const accent = sanitizeDocumentAccentColor(brandKit?.accentColor);
  return {
    kind: "quotation",
    name: "Untitled Document",
    prefix: "DOC",
    currency: "IDR",
    taxRate: 11,
    validityDays: 14,
    headerTitle: "OFFICIAL DOCUMENT",
    introText: "Thank you for reaching out. Please review the details below.",
    termsText: "Payment and delivery terms apply as agreed.",
    footerNote: "Questions about this document? Reply directly to our team.",
    coverMessageTemplate:
      "Hi {{customerName}}, here is document {{docNumber}} ({{total}}).",
    isDefault: false,
    designHtml: "",
    designCss: `:root {\n  --doc-accent: ${accent};\n}\n`,
    designGoogleFonts: ["Plus Jakarta Sans", "Inter"],
    layoutPreset: "custom",
    sampleMergeValues: [],
    designStatus: "draft",
  };
}

export function buildDocStudioDraftFromTemplate(
  tpl: DocStudioTemplateRow,
  brandKit?: DocumentRenderBrandKit | null,
): DocStudioDraft {
  const existingHtml = tpl.designHtml?.trim() || tpl.publishedHtml?.trim() || "";
  if (existingHtml) {
    return {
      templateId: tpl._id,
      kind: tpl.kind,
      name: tpl.name,
      prefix: tpl.prefix,
      currency: tpl.currency,
      taxRate: tpl.taxRate,
      validityDays: tpl.validityDays,
      headerTitle: tpl.headerTitle,
      introText: tpl.introText,
      termsText: tpl.termsText,
      footerNote: tpl.footerNote,
      coverMessageTemplate: tpl.coverMessageTemplate,
      isDefault: tpl.isDefault,
      designHtml: existingHtml,
      designCss: tpl.designCss ?? tpl.publishedCss ?? "",
      designGoogleFonts: tpl.designGoogleFonts ?? tpl.publishedGoogleFonts ?? ["Plus Jakarta Sans", "Inter"],
      layoutPreset: sanitizeLayoutPreset(tpl.layoutPreset),
      sampleMergeValues: tpl.sampleMergeValues ?? [],
      designStatus: getDocDesignStatus(tpl),
      publishedHtml: tpl.publishedHtml,
      publishedAt: tpl.publishedAt,
      publishedBy: tpl.publishedBy,
      draftUpdatedAt: tpl.draftUpdatedAt,
    };
  }

  // Upgrade path for classic template: start from the best matching A4 preset while keeping all classic text!
  const starterId =
    tpl.kind === "invoice"
      ? "clean_invoice"
      : tpl.kind === "proposal"
        ? "executive_proposal"
        : tpl.kind === "letter"
          ? "official_letterhead"
          : "modern_quotation";
  const preset = getDocumentStarterPreset(starterId)!;
  const accent = sanitizeDocumentAccentColor(brandKit?.accentColor);

  return {
    templateId: tpl._id,
    kind: tpl.kind,
    name: tpl.name,
    prefix: tpl.prefix,
    currency: tpl.currency,
    taxRate: tpl.taxRate,
    validityDays: tpl.validityDays,
    headerTitle: tpl.headerTitle,
    introText: tpl.introText,
    termsText: tpl.termsText,
    footerNote: tpl.footerNote,
    coverMessageTemplate: tpl.coverMessageTemplate,
    isDefault: tpl.isDefault,
    designHtml: preset.html,
    designCss: replaceCssAccentVar(preset.css, accent),
    designGoogleFonts: [...preset.googleFonts],
    layoutPreset: preset.id,
    sampleMergeValues: [...preset.sampleMergeValues],
    designStatus: getDocDesignStatus(tpl),
    publishedHtml: tpl.publishedHtml,
    publishedAt: tpl.publishedAt,
    publishedBy: tpl.publishedBy,
    draftUpdatedAt: tpl.draftUpdatedAt,
  };
}

export function replaceCssAccentVar(css: string, accentColor: string): string {
  const safeHex = sanitizeDocumentAccentColor(accentColor);
  if (/--doc-accent\s*:/.test(css)) {
    return css.replace(/--doc-accent\s*:\s*[^;}\n]+/g, `--doc-accent: ${safeHex}`);
  }
  return `:root { --doc-accent: ${safeHex}; }\n${css}`;
}

export function replaceCssFontPair(
  css: string,
  headingFont: string,
  bodyFont: string,
): string {
  let next = css;
  const headingVal = `'${headingFont}', system-ui, sans-serif`;
  const bodyVal = `'${bodyFont}', system-ui, -apple-system, sans-serif`;
  if (/--doc-heading-font\s*:/.test(next)) {
    next = next.replace(/--doc-heading-font\s*:\s*[^;}\n]+/, `--doc-heading-font: ${headingVal}`);
  } else {
    next = `:root { --doc-heading-font: ${headingVal}; }\n${next}`;
  }
  if (/--doc-body-font\s*:/.test(next)) {
    next = next.replace(/--doc-body-font\s*:\s*[^;}\n]+/, `--doc-body-font: ${bodyVal}`);
  } else {
    next = `:root { --doc-body-font: ${bodyVal}; }\n${next}`;
  }
  return next;
}

export function replaceCssPaddingVars(
  css: string,
  padY: string,
  padX: string,
): string {
  let next = css;
  if (/--doc-pad-y\s*:/.test(next)) {
    next = next.replace(/--doc-pad-y\s*:\s*[^;}\n]+/, `--doc-pad-y: ${padY}`);
  }
  if (/--doc-pad-x\s*:/.test(next)) {
    next = next.replace(/--doc-pad-x\s*:\s*[^;}\n]+/, `--doc-pad-x: ${padX}`);
  }
  if (!/--doc-pad-y\s*:/.test(css) && !/--doc-pad-x\s*:/.test(css)) {
    next = `${next}\n.doc-sheet > div, .doc-sheet .ep-body-wrap { padding: ${padY} ${padX}; }`;
  }
  return next;
}

export function extractCurrentAccentFromCss(
  css: string,
  fallback?: string,
): string {
  const matches = css.matchAll(/--doc-accent\s*:\s*(#[0-9a-fA-F]{3,8})/g);
  let last: string | undefined;
  for (const m of matches) {
    if (m[1]) last = m[1];
  }
  return sanitizeDocumentAccentColor(last ?? fallback);
}

const BUILTIN_BLOCK_CLASSES: ReadonlyArray<{ slot: string; classes: string[] }> = [
  {
    slot: "itemsTable",
    classes: [
      "doc-items-wrap",
      "doc-items-table",
      "doc-col-item",
      "doc-col-qty",
      "doc-col-num",
      "doc-col-total",
      "doc-item-unit",
      "doc-totals-wrap",
      "doc-totals-card",
      "doc-total-row",
      "doc-total-grand",
      "doc-keep-together",
    ],
  },
  {
    slot: "bankBlock",
    classes: ["doc-bank-block", "doc-bank-label", "doc-bank-value", "doc-keep-together"],
  },
  {
    slot: "signatureBlock",
    classes: [
      "doc-signature-block",
      "doc-signature-line",
      "doc-signature-name",
      "doc-signature-title",
      "doc-keep-together",
    ],
  },
  {
    slot: "companyLogo",
    classes: ["doc-logo", "doc-logo-fallback"],
  },
];

export function extractHtmlClassNames(html: string): string[] {
  if (!html) return [];
  const seen = new Set<string>();
  for (const m of html.matchAll(/\bclass\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const raw = (m[1] ?? m[2] ?? "").trim();
    for (const token of raw.split(/\s+/)) {
      if (token && /^[A-Za-z_-][A-Za-z0-9_-]*$/.test(token)) {
        seen.add(token);
      }
    }
  }
  return Array.from(seen);
}

function collectKnownSelectors(html: string): { classes: Set<string>; ids: Set<string> } {
  const classes = new Set<string>(extractHtmlClassNames(html));
  const ids = new Set<string>();
  for (const m of html.matchAll(/\bid\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const id = (m[1] ?? m[2] ?? "").trim();
    if (id) ids.add(id);
  }
  for (const entry of BUILTIN_BLOCK_CLASSES) {
    if (new RegExp(`\\{\\{\\s*${entry.slot}\\s*\\}\\}`).test(html)) {
      for (const cls of entry.classes) classes.add(cls);
    }
  }
  return { classes, ids };
}

function checkCssAppendSelectors(cssAppend: string, html: string): string[] {
  const stripped = cssAppend
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/@page[^{]*\{[^{}]*\}/gi, "")
    .replace(/@media[^{]*\{/gi, "");
  const headers: string[] = [];
  for (const m of stripped.matchAll(/([^{}]+)\{/g)) {
    const hdr = (m[1] ?? "").trim();
    if (!hdr || hdr.startsWith("@") || hdr === ":root" || hdr === "html" || hdr === "body") {
      continue;
    }
    headers.push(hdr);
  }
  const referencedClasses = new Set<string>();
  const referencedIds = new Set<string>();
  let hasNonClassSelector = false;
  for (const hdr of headers) {
    const parts = hdr.split(",");
    for (const rawPart of parts) {
      const part = rawPart.trim();
      if (!part) continue;
      if (
        part === ":root" ||
        part === "html" ||
        part === "body" ||
        part === "*" ||
        part.includes("[class*=")
      ) {
        hasNonClassSelector = true;
        continue;
      }
      const clsMatches = Array.from(part.matchAll(/\.([A-Za-z_-][A-Za-z0-9_-]*)/g));
      const idMatches = Array.from(part.matchAll(/#([A-Za-z_-][A-Za-z0-9_-]*)/g));
      if (clsMatches.length === 0 && idMatches.length === 0) {
        hasNonClassSelector = true;
        continue;
      }
      for (const c of clsMatches) if (c[1]) referencedClasses.add(c[1]);
      for (const idm of idMatches) if (idm[1]) referencedIds.add(idm[1]);
    }
  }
  if (referencedClasses.size === 0 && referencedIds.size === 0) return [];
  const { classes, ids } = collectKnownSelectors(html);
  const matchedAny =
    hasNonClassSelector ||
    Array.from(referencedClasses).some((c) => classes.has(c)) ||
    Array.from(referencedIds).some((i) => ids.has(i));
  if (matchedAny) return [];
  const missingList = [
    ...Array.from(referencedClasses).map((c) => `.${c}`),
    ...Array.from(referencedIds).map((i) => `#${i}`),
  ].slice(0, 4);
  return [`CSS tweak did not match any element in the open draft (${missingList.join(", ")}).`];
}

export function applyDocStudioPatchWithDiagnostics(
  current: DocStudioDraft,
  patch: DocStudioPatchPayload,
  brandKit?: DocumentRenderBrandKit | null,
): DocStudioPatchDiagnostics {
  const next: DocStudioDraft = { ...current };
  const prevAccent = extractCurrentAccentFromCss(current.designCss, brandKit?.accentColor);
  let appliedOps = 0;
  const missedOps: string[] = [];
  const cssWarnings: string[] = [];
  let brandColorReset = false;

  if (typeof patch.name === "string" && patch.name.trim()) {
    next.name = patch.name.trim().slice(0, 120);
  }
  if (
    patch.kind === "quotation" ||
    patch.kind === "invoice" ||
    patch.kind === "proposal" ||
    patch.kind === "letter"
  ) {
    next.kind = patch.kind;
  }
  if (typeof patch.layoutPreset === "string") {
    next.layoutPreset = sanitizeLayoutPreset(patch.layoutPreset);
  }
  if (typeof patch.headerTitle === "string") next.headerTitle = patch.headerTitle.slice(0, 120);
  if (typeof patch.introText === "string") next.introText = patch.introText.slice(0, 2000);
  if (typeof patch.termsText === "string") next.termsText = patch.termsText.slice(0, 3000);
  if (typeof patch.footerNote === "string") next.footerNote = patch.footerNote.slice(0, 500);
  if (typeof patch.prefix === "string" && patch.prefix.trim()) {
    next.prefix = patch.prefix.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8) || next.prefix;
  }
  if (typeof patch.currency === "string" && patch.currency.trim()) {
    next.currency = patch.currency.trim().toUpperCase().slice(0, 6);
  }
  if (typeof patch.taxRate === "number" && Number.isFinite(patch.taxRate)) {
    next.taxRate = Math.max(0, Math.min(100, patch.taxRate));
  }
  if (typeof patch.validityDays === "number" && Number.isFinite(patch.validityDays)) {
    next.validityDays = Math.max(1, Math.min(365, Math.round(patch.validityDays)));
  }
  if (typeof patch.coverMessageTemplate === "string") {
    next.coverMessageTemplate = patch.coverMessageTemplate.slice(0, 1200);
  }
  if (typeof patch.isDefault === "boolean") {
    next.isDefault = patch.isDefault;
  }

  if (typeof patch.designHtml === "string" || typeof patch.designCss === "string") {
    const sanitized = extractAndSanitizeDocumentHtmlAndCss(
      typeof patch.designHtml === "string" ? patch.designHtml : next.designHtml,
      typeof patch.designCss === "string" ? patch.designCss : next.designCss,
    );
    if (sanitized.html) next.designHtml = sanitized.html;
    if (typeof patch.designCss === "string" || sanitized.css !== next.designCss) {
      // Preserve the user's chosen accent when a full CSS rebuild omits `--doc-accent`
      // unless GIA explicitly passed `applyBrandColors: true`.
      const hasExplicitAccent = /--doc-accent\s*:/.test(sanitized.css);
      next.designCss =
        !hasExplicitAccent && !patch.applyBrandColors && /--doc-accent\s*:/.test(current.designCss)
          ? replaceCssAccentVar(sanitized.css, prevAccent)
          : sanitized.css;
    }
  }

  if (Array.isArray(patch.findReplaceHtml) && patch.findReplaceHtml.length > 0) {
    let workingHtml = next.designHtml;
    for (const op of patch.findReplaceHtml) {
      if (!op?.find || typeof op.replace !== "string") continue;
      if (!workingHtml.includes(op.find)) {
        missedOps.push(`HTML snippet not found: "${op.find.replace(/\s+/g, " ").trim().slice(0, 48)}"`);
        continue;
      }
      workingHtml = workingHtml.split(op.find).join(op.replace);
      appliedOps += 1;
    }
    const sanitizedHtml = extractAndSanitizeDocumentHtmlAndCss(workingHtml, "").html;
    next.designHtml = sanitizedHtml;
  }

  if (Array.isArray(patch.findReplaceCss) && patch.findReplaceCss.length > 0) {
    let workingCss = next.designCss;
    for (const op of patch.findReplaceCss) {
      if (!op?.find || typeof op.replace !== "string") continue;
      if (!workingCss.includes(op.find)) {
        missedOps.push(`CSS snippet not found: "${op.find.replace(/\s+/g, " ").trim().slice(0, 48)}"`);
        continue;
      }
      workingCss = workingCss.split(op.find).join(op.replace);
      appliedOps += 1;
    }
    next.designCss = extractAndSanitizeDocumentHtmlAndCss("", workingCss).css;
  }

  if (typeof patch.cssAppend === "string" && patch.cssAppend.trim()) {
    const cleanAppend = extractAndSanitizeDocumentHtmlAndCss("", patch.cssAppend).css;
    if (cleanAppend) {
      const warnings = checkCssAppendSelectors(cleanAppend, next.designHtml);
      cssWarnings.push(...warnings);
      const appendAccentMatch = Array.from(
        cleanAppend.matchAll(/--doc-accent\s*:\s*(#[0-9a-fA-F]{3,8})/g),
      ).at(-1)?.[1];
      if (appendAccentMatch) {
        // Collapse duplicate `--doc-accent` declarations so Inspector swatches keep working cleanly.
        const withoutAccentOnlyRoot = cleanAppend
          .replace(/:root\s*\{\s*--doc-accent\s*:\s*[^;}]+\s*;?\s*\}/g, "")
          .trim();
        next.designCss = replaceCssAccentVar(
          withoutAccentOnlyRoot
            ? `${next.designCss.trim()}\n\n${withoutAccentOnlyRoot}`.trim()
            : next.designCss,
          appendAccentMatch,
        );
      } else {
        next.designCss = `${next.designCss.trim()}\n\n${cleanAppend}`.trim();
      }
    }
  }

  if (patch.generatedImage?.url) {
    const safeUrl = sanitizeDocumentImageUrl(patch.generatedImage.url);
    if (safeUrl && !next.designHtml.includes(safeUrl)) {
      const safeTitle = escapeHtml(
        (patch.generatedImage.title ?? "Document artwork").trim().slice(0, 80) || "Document artwork",
      );
      const purpose = patch.generatedImage.purpose ?? "illustration";
      let snippetHtml: string;
      let snippetCss: string;
      if (purpose === "watermark") {
        snippetHtml = `<div class="doc-ai-watermark" aria-hidden="true"><img src="${escapeHtml(safeUrl)}" alt="" /></div>`;
        snippetCss = `.doc-ai-watermark { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none; z-index: 0; opacity: 0.08; }\n.doc-ai-watermark img { max-width: 65%; max-height: 65%; object-fit: contain; }`;
      } else if (purpose === "background") {
        snippetHtml = `<div class="doc-ai-banner"><img src="${escapeHtml(safeUrl)}" alt="${safeTitle}" /></div>`;
        snippetCss = `.doc-ai-banner { width: 100%; height: 34mm; overflow: hidden; margin-bottom: 10px; break-inside: avoid; }\n.doc-ai-banner img { width: 100%; height: 100%; object-fit: cover; display: block; }`;
      } else {
        snippetHtml = `<div class="doc-ai-artwork"><img src="${escapeHtml(safeUrl)}" alt="${safeTitle}" /></div>`;
        snippetCss = `.doc-ai-artwork { margin: 12px 0; text-align: center; break-inside: avoid; }\n.doc-ai-artwork img { max-width: 100%; max-height: 55mm; border-radius: 8px; object-fit: contain; }`;
      }
      if (next.designHtml.trim()) {
        if (purpose === "background" || purpose === "watermark") {
          const openTag = next.designHtml.match(/^(\s*<div\b[^>]*>)/i);
          next.designHtml = openTag
            ? `${openTag[1]}\n${snippetHtml}${next.designHtml.slice(openTag[0].length)}`
            : `${snippetHtml}\n${next.designHtml}`;
        } else {
          const closeIdx = next.designHtml.lastIndexOf("</div>");
          next.designHtml =
            closeIdx >= 0
              ? `${next.designHtml.slice(0, closeIdx)}${snippetHtml}\n${next.designHtml.slice(closeIdx)}`
              : `${next.designHtml}\n${snippetHtml}`;
        }
      } else {
        next.designHtml = `<div class="doc-sheet">\n${snippetHtml}\n</div>`;
      }
      if (!next.designCss.includes(purpose === "watermark" ? ".doc-ai-watermark" : purpose === "background" ? ".doc-ai-banner" : ".doc-ai-artwork")) {
        next.designCss = `${next.designCss.trim()}\n\n${snippetCss}`.trim();
      }
      appliedOps += 1;
    }
  }

  if (Array.isArray(patch.googleFonts)) {
    const cleanFonts = sanitizeDocumentGoogleFonts(patch.googleFonts);
    if (cleanFonts.length > 0) next.designGoogleFonts = cleanFonts;
  }

  if (Array.isArray(patch.sampleMergeValues)) {
    next.sampleMergeValues = sanitizeSampleMergeValues(patch.sampleMergeValues);
  }

  if (patch.applyBrandColors) {
    const brandHex = sanitizeDocumentAccentColor(brandKit?.accentColor);
    next.designCss = replaceCssAccentVar(next.designCss, brandHex);
    if (prevAccent.toLowerCase() !== brandHex.toLowerCase()) {
      brandColorReset = true;
    }
  }

  const changed =
    next.designHtml !== current.designHtml ||
    next.designCss !== current.designCss ||
    next.name !== current.name ||
    next.kind !== current.kind ||
    next.headerTitle !== current.headerTitle ||
    next.introText !== current.introText ||
    next.termsText !== current.termsText ||
    next.footerNote !== current.footerNote ||
    next.prefix !== current.prefix ||
    next.currency !== current.currency ||
    next.taxRate !== current.taxRate ||
    next.validityDays !== current.validityDays ||
    next.coverMessageTemplate !== current.coverMessageTemplate ||
    next.isDefault !== current.isDefault ||
    next.layoutPreset !== current.layoutPreset ||
    next.designGoogleFonts.join("|") !== current.designGoogleFonts.join("|") ||
    JSON.stringify(next.sampleMergeValues) !== JSON.stringify(current.sampleMergeValues);

  return {
    draft: next,
    changed,
    appliedOps,
    missedOps,
    cssWarnings,
    brandColorReset,
  };
}

export function applyDocStudioPatch(
  current: DocStudioDraft,
  patch: DocStudioPatchPayload,
  brandKit?: DocumentRenderBrandKit | null,
): DocStudioDraft {
  return applyDocStudioPatchWithDiagnostics(current, patch, brandKit).draft;
}

// --- Session Storage Unsaved Draft Persistence ---

export type StoredDocSessionDraft = {
  draft: DocStudioDraft;
  savedAt: number;
};

const DOC_SESSION_PREFIX = "omni_doc_studio_draft_v1";

function buildSessionKey(workspaceId: string, templateId?: string): string {
  return `${DOC_SESSION_PREFIX}:${workspaceId}:${templateId || "new"}`;
}

export function saveDocSessionDraft(
  workspaceId: string,
  draft: DocStudioDraft,
): void {
  if (typeof window === "undefined") return;
  try {
    const key = buildSessionKey(workspaceId, draft.templateId);
    const payload: StoredDocSessionDraft = { draft, savedAt: Date.now() };
    window.sessionStorage.setItem(key, JSON.stringify(payload));
  } catch {
    // Storage full or disabled — ignore gracefully.
  }
}

export function loadDocSessionDraft(
  workspaceId: string,
  templateId?: string,
): StoredDocSessionDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(buildSessionKey(workspaceId, templateId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredDocSessionDraft;
    if (!parsed?.draft || typeof parsed.draft.designHtml !== "string") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearDocSessionDraft(
  workspaceId: string,
  templateId?: string,
): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(buildSessionKey(workspaceId, templateId));
  } catch {
    // Ignore storage errors.
  }
}

export function listDocSessionNewDraft(
  workspaceId: string,
): StoredDocSessionDraft | null {
  return loadDocSessionDraft(workspaceId, undefined);
}

// --- GIA Live Context Summaries ---

export function buildDocumentsHubContextSummary(
  templates: DocStudioTemplateRow[],
  brandKit?: DocumentRenderBrandKit | null,
): string {
  const published = templates.filter((t) => getDocDesignStatus(t) === "published").length;
  const draft = templates.filter((t) => getDocDesignStatus(t) === "draft").length;
  const classic = templates.length - published - draft;
  const preview = templates
    .slice(0, 8)
    .map((t) => `${t.name} (${DOC_KIND_LABELS[t.kind]}, ${getDocDesignStatus(t)})`)
    .join("; ");
  return [
    `Active Screen: Creative & Social Media -> Documents Studio Home (${templates.length} templates: ${published} published, ${draft} draft, ${classic} classic).`,
    `Templates: ${preview || "none yet"}.`,
    `Brand Kit: ${brandKit?.companyName || "Unnamed Company"}, accent ${sanitizeDocumentAccentColor(brandKit?.accentColor)}.`,
    "When designing a template, keep it true A4 white paper, use {{smartSlots}}, push unsaved drafts with design_document_template, and never publish or delete unless explicitly asked.",
  ].join("\n");
}

const LIVE_HTML_CONTEXT_MAX_CHARS = 5_000;
const LIVE_CSS_CONTEXT_MAX_CHARS = 4_000;

export function buildActiveDocStudioContextSummary(
  draft: DocStudioDraft,
  brandKit?: DocumentRenderBrandKit | null,
  dirty = false,
): string {
  const customKeys = extractCustomMergeKeys(draft.designHtml);
  const accent = extractCurrentAccentFromCss(draft.designCss, brandKit?.accentColor);
  const classNames = extractHtmlClassNames(draft.designHtml).slice(0, 50);
  const rawHtml = draft.designHtml.trim();
  const rawCss = draft.designCss.trim();
  const htmlBlock = !rawHtml
    ? "Live Draft HTML: (empty)"
    : rawHtml.length > LIVE_HTML_CONTEXT_MAX_CHARS
      ? `Live Draft HTML (truncated to ${LIVE_HTML_CONTEXT_MAX_CHARS}/${rawHtml.length} chars):\n${rawHtml.slice(0, LIVE_HTML_CONTEXT_MAX_CHARS)}\n...[truncated]`
      : `Live Draft HTML:\n${rawHtml}`;
  const cssBlock = !rawCss
    ? "Live Draft CSS: (empty)"
    : rawCss.length > LIVE_CSS_CONTEXT_MAX_CHARS
      ? `Live Draft CSS (truncated to ${LIVE_CSS_CONTEXT_MAX_CHARS}/${rawCss.length} chars):\n${rawCss.slice(0, LIVE_CSS_CONTEXT_MAX_CHARS)}\n...[truncated]`
      : `Live Draft CSS:\n${rawCss}`;

  return [
    `Active Screen: Creative & Social Media -> Documents Studio Editor.`,
    `Template: "${draft.name}" (${DOC_KIND_LABELS[draft.kind]}, ID: ${draft.templateId ?? "unsaved new template"}, status: ${draft.designStatus}${dirty ? ", unsaved changes" : ""}).`,
    `Prefix: ${draft.prefix} | Currency: ${draft.currency} | Tax: ${draft.taxRate}% | Valid: ${draft.validityDays}d | Preset: ${draft.layoutPreset}.`,
    `Colors & Fonts: active accent ${accent}, fonts ${draft.designGoogleFonts.join(", ") || "Inter"}.`,
    `Custom Mail-Merge Slots Detected: ${customKeys.length > 0 ? customKeys.map((k) => `{{${k}}}`).join(", ") : "none"}.`,
    `Detected CSS Classes: ${classNames.length > 0 ? classNames.map((c) => `.${c}`).join(", ") : "none"}.`,
    `Brand Kit: ${brandKit?.companyName || "Unnamed Company"}, brand accent ${sanitizeDocumentAccentColor(brandKit?.accentColor)}.`,
    "Rules: For small tweaks use findReplaceHtml/findReplaceCss/cssAppend with exact snippets from below (do NOT rewrite full HTML/CSS). Use var(--doc-accent) for recolorable brand accents. Do NOT pass applyBrandColors: true unless asked to reset to Brand Kit color. Never publish unless asked.",
    htmlBlock,
    cssBlock,
  ].join("\n");
}
