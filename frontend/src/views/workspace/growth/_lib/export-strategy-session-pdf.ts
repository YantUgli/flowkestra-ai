import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
  type RGB,
} from "pdf-lib";
import {
  computeSessionProgress,
  type MarketingCycleStage,
  type StrategySessionCard,
  type StrategySessionGroup,
  type StrategySessionSchedule,
  type StrategySessionScope,
} from "@/convex/lib/strategy_sessions.ts";
import {
  hexToRgb,
  sanitizePdfFilename,
  toWinAnsiSafeText,
  triggerPdfDownload,
  wrapTextLines,
} from "@/lib/pdf/pdf-shared.ts";

// Portrait A4 dimensions in PDF points
export const PORTRAIT_A4_WIDTH = 595.28;
export const PORTRAIT_A4_HEIGHT = 841.89;

const MARGIN_X = 48;
const CONTENT_W = PORTRAIT_A4_WIDTH - MARGIN_X * 2;
const FIRST_PAGE_TOP_Y = PORTRAIT_A4_HEIGHT - 38;
const CONT_PAGE_TOP_Y = PORTRAIT_A4_HEIGHT - 64;
const BOTTOM_SAFE_Y = 58;

const COLOR_WHITE = rgb(1, 1, 1);
const COLOR_DARK = rgb(0.06, 0.09, 0.16);
const COLOR_BODY = rgb(0.2, 0.25, 0.34);
const COLOR_MUTED = rgb(0.42, 0.48, 0.56);
const COLOR_LIGHT_MUTED = rgb(0.56, 0.62, 0.7);
const COLOR_BORDER = rgb(0.87, 0.89, 0.93);
const COLOR_SURFACE = rgb(0.972, 0.978, 0.988);
const COLOR_DEFAULT_ACCENT = rgb(0.11, 0.31, 0.85);
const COLOR_EMERALD = rgb(0.03, 0.48, 0.34);
const COLOR_EMERALD_BG = rgb(0.92, 0.98, 0.95);
const COLOR_AMBER = rgb(0.68, 0.4, 0.04);
const COLOR_AMBER_BG = rgb(0.996, 0.96, 0.89);

type FontSet = { regular: PDFFont; bold: PDFFont; italic: PDFFont };

export type StrategyExecutiveBrandKit = {
  companyName: string;
  tagline?: string;
  logoUrl?: string;
  accentColor?: string;
  website?: string;
  customerType?: "b2b" | "b2c" | "both";
};

export type StrategyExecutiveSummaryData = {
  overview: string;
  highlights: { label: string; value: string }[];
  nextActions: { title: string; detail: string }[];
};

export type StrategyPdfExportOptions = {
  includeExecutiveSummary?: boolean;
  groupEmptyCards?: boolean;
  confidentialFooter?: boolean;
  executiveSummary?: StrategyExecutiveSummaryData | null;
  documentKindLabel?: string;
  activeStatusLabel?: string;
  draftStatusLabel?: string;
  summaryHeading?: string;
  filenameSuffix?: string;
  emptySectionPlaceholder?: string;
  openSectionsHeading?: string;
};

export const DEFAULT_STRATEGY_PDF_LABELS = {
  documentKindLabel: "Executive Strategy Brief",
  activeStatusLabel: "Active",
  draftStatusLabel: "Working Draft",
  summaryHeading: "Executive Summary",
  emptySectionPlaceholder: "To be defined in upcoming working session.",
  openSectionsHeading: "Open Sections — Scheduled for Next Working Session",
} as const;

type ResolvedPdfLabels = {
  documentKindLabel: string;
  activeStatusLabel: string;
  draftStatusLabel: string;
  summaryHeading: string;
  emptySectionPlaceholder: string;
  openSectionsHeading: string;
};

function resolvePdfLabels(options?: StrategyPdfExportOptions): ResolvedPdfLabels {
  return {
    documentKindLabel:
      options?.documentKindLabel?.trim() ||
      DEFAULT_STRATEGY_PDF_LABELS.documentKindLabel,
    activeStatusLabel:
      options?.activeStatusLabel?.trim() ||
      DEFAULT_STRATEGY_PDF_LABELS.activeStatusLabel,
    draftStatusLabel:
      options?.draftStatusLabel?.trim() ||
      DEFAULT_STRATEGY_PDF_LABELS.draftStatusLabel,
    summaryHeading:
      options?.summaryHeading?.trim() ||
      DEFAULT_STRATEGY_PDF_LABELS.summaryHeading,
    emptySectionPlaceholder:
      options?.emptySectionPlaceholder?.trim() ||
      DEFAULT_STRATEGY_PDF_LABELS.emptySectionPlaceholder,
    openSectionsHeading:
      options?.openSectionsHeading?.trim() ||
      DEFAULT_STRATEGY_PDF_LABELS.openSectionsHeading,
  };
}

export type StrategySessionPdfInput = {
  title: string;
  summary: string;
  reportSubtitle?: string;
  rationale?: string;
  cycleStage: MarketingCycleStage;
  scope: StrategySessionScope;
  schedule?: StrategySessionSchedule;
  status?: "draft" | "synced" | "archived";
  updatedAt?: string;
  createdAt?: string;
  groups: readonly StrategySessionGroup[];
};

export type InlineTextSegment = {
  text: string;
  bold: boolean;
};

export type ExecutiveBodyBlock =
  | { kind: "bullet"; segments: InlineTextSegment[] }
  | { kind: "numbered"; prefix: string; segments: InlineTextSegment[] }
  | { kind: "paragraph"; segments: InlineTextSegment[] };

export type ResolvedExecutiveSection = {
  indexLabel: string;
  heading: string;
  subtitle?: string;
  mergedSingleCard: boolean;
  cards: StrategySessionCard[];
};

export type OpenExecutiveItem = {
  indexLabel: string;
  title: string;
  purpose?: string;
};

const COACHING_HINT_PATTERNS = [
  /label unconfirmed/i,
  /unconfirmed assumption/i,
  /treat (these|this) as hypothes/i,
  /supported by evidence/i,
  /avoid claims/i,
  /mark what still needs/i,
  /clearly label anything/i,
  /focus strictly on/i,
  /keep b2b and b2c/i,
  /paired with (marketing )?(playbook|foundations)/i,
  /auto-synced/i,
  /save_session_card/i,
];

const HIGHLIGHT_CALLOUT_PATTERN =
  /\b(usp|unique selling|unique value proposition|value proposition|why customers choose|why we exist|positioning|core promise|standout)\b/i;

const HIGHLIGHT_CARD_KEYS = new Set([
  "usp",
  "uvp",
  "gc_why",
  "gc_how",
  "lean_uvp",
  "gw_value_proposition",
  "gw_positioning",
]);

export function buildCompanyInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return "CO";
  const words = cleaned
    .replace(/[^a-zA-Z0-9\s]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return `${words[0]![0] ?? ""}${words[1]![0] ?? ""}`.toUpperCase();
  }
  return cleaned.replace(/[^a-zA-Z0-9]/g, "").slice(0, 2).toUpperCase() || "CO";
}

export function formatExecutiveDateLabel(iso?: string): string {
  const parsedMs = iso ? Date.parse(iso) : Number.NaN;
  const date = Number.isNaN(parsedMs) ? new Date() : new Date(parsedMs);
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function formatSegmentLabel(customerType?: "b2b" | "b2c" | "both"): string {
  if (customerType === "b2b") return "B2B";
  if (customerType === "b2c") return "B2C";
  return "B2B & B2C";
}

export function cleanExecutiveHeading(raw: string): string {
  return raw
    .trim()
    .replace(/^(?:part\s+)?\d+\s*(?:[·•.\-—:]+)\s*/i, "")
    .trim() || raw.trim();
}

export function sanitizeExecutiveSubtitle(raw?: string): string | undefined {
  const clean = raw?.trim();
  if (!clean) return undefined;
  const sentences = clean
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !COACHING_HINT_PATTERNS.some((rx) => rx.test(s)));
  if (sentences.length === 0) return undefined;
  return sentences.join(" ").replace(/\.$/, "");
}

function normalizeForMatch(value: string): string {
  return cleanExecutiveHeading(value)
    .toLowerCase()
    .replace(/[—–-].*$/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function isSingleCardDuplicateGroup(group: StrategySessionGroup): boolean {
  if (group.cards.length !== 1) return false;
  const card = group.cards[0]!;
  const groupNorm = normalizeForMatch(group.heading);
  const cardNorm = normalizeForMatch(card.title);
  if (!groupNorm || !cardNorm) return false;
  return (
    groupNorm === cardNorm ||
    cardNorm.startsWith(groupNorm) ||
    groupNorm.startsWith(cardNorm)
  );
}

export function isHighlightCalloutCard(
  card: StrategySessionCard,
  groupHeading: string,
): boolean {
  if (
    HIGHLIGHT_CARD_KEYS.has(card.cardId.toLowerCase()) ||
    (card.foundationCardKey && HIGHLIGHT_CARD_KEYS.has(card.foundationCardKey.toLowerCase()))
  ) {
    return true;
  }
  return (
    HIGHLIGHT_CALLOUT_PATTERN.test(card.title) ||
    HIGHLIGHT_CALLOUT_PATTERN.test(groupHeading)
  );
}

export function parseInlineBoldSegments(raw: string): InlineTextSegment[] {
  const segments: InlineTextSegment[] = [];
  const tokenRx = /\*\*([^*]+)\*\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let foundExplicitBold = false;

  while ((match = tokenRx.exec(raw)) !== null) {
    foundExplicitBold = true;
    if (match.index > lastIndex) {
      segments.push({ text: raw.slice(lastIndex, match.index), bold: false });
    }
    segments.push({ text: match[1]!, bold: true });
    lastIndex = tokenRx.lastIndex;
  }
  if (lastIndex < raw.length) {
    segments.push({ text: raw.slice(lastIndex), bold: false });
  }

  // If no explicit markdown bold was written, auto-bold short executive lead-in phrases ("Likely buyers: ...")
  if (!foundExplicitBold && segments.length === 1) {
    const colonMatch = /^([A-Za-z0-9][^:]{1,42}:)(\s+.+)$/.exec(raw);
    if (colonMatch) {
      return [
        { text: colonMatch[1]!, bold: true },
        { text: colonMatch[2]!, bold: false },
      ];
    }
  }

  return segments.filter((s) => s.text.length > 0);
}

export function parseExecutiveBodyBlocks(content: string): ExecutiveBodyBlock[] {
  const normalized = content.replace(/\r\n?/g, "\n").trim();
  if (!normalized) return [];

  const blocks: ExecutiveBodyBlock[] = [];
  const lines = normalized.split("\n");
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const bulletMatch = /^[-*•]\s+(.+)$/.exec(line);
    if (bulletMatch) {
      blocks.push({
        kind: "bullet",
        segments: parseInlineBoldSegments(bulletMatch[1]!.trim()),
      });
      continue;
    }

    const numberedMatch = /^(\d+[.)])\s+(.+)$/.exec(line);
    if (numberedMatch) {
      blocks.push({
        kind: "numbered",
        prefix: numberedMatch[1]!,
        segments: parseInlineBoldSegments(numberedMatch[2]!.trim()),
      });
      continue;
    }

    blocks.push({
      kind: "paragraph",
      segments: parseInlineBoldSegments(line),
    });
  }

  return blocks;
}

export function prepareExecutiveDocumentSections(
  groups: readonly StrategySessionGroup[],
  groupEmptyCards: boolean,
): {
  sections: ResolvedExecutiveSection[];
  openItems: OpenExecutiveItem[];
} {
  const sections: ResolvedExecutiveSection[] = [];
  const openItems: OpenExecutiveItem[] = [];

  groups.forEach((group, groupIdx) => {
    const indexLabel = String(groupIdx + 1).padStart(2, "0");
    const mergedSingleCard = isSingleCardDuplicateGroup(group);
    const cleanedGroupHeading = cleanExecutiveHeading(group.heading);
    const cleanGroupSubtitle = sanitizeExecutiveSubtitle(group.hint);

    if (!groupEmptyCards) {
      const singleCard = mergedSingleCard ? group.cards[0] : undefined;
      sections.push({
        indexLabel,
        heading:
          singleCard && singleCard.title.length > cleanedGroupHeading.length
            ? cleanExecutiveHeading(singleCard.title)
            : cleanedGroupHeading,
        subtitle: cleanGroupSubtitle,
        mergedSingleCard,
        cards: [...group.cards],
      });
      return;
    }

    const filledCards = group.cards.filter((c) => c.content.trim().length > 0);
    const emptyCards = group.cards.filter((c) => c.content.trim().length === 0);

    if (filledCards.length > 0) {
      const singleCard =
        mergedSingleCard && filledCards.length === 1 ? filledCards[0] : undefined;
      sections.push({
        indexLabel,
        heading:
          singleCard && singleCard.title.length > cleanedGroupHeading.length
            ? cleanExecutiveHeading(singleCard.title)
            : cleanedGroupHeading,
        subtitle: cleanGroupSubtitle,
        mergedSingleCard: mergedSingleCard && filledCards.length === 1,
        cards: filledCards,
      });
    }

    for (const emptyCard of emptyCards) {
      const cardTitle = mergedSingleCard
        ? cleanedGroupHeading
        : cleanExecutiveHeading(emptyCard.title);
      openItems.push({
        indexLabel,
        title: cardTitle,
        purpose:
          sanitizeExecutiveSubtitle(emptyCard.hint) ?? cleanGroupSubtitle,
      });
    }
  });

  return { sections, openItems };
}

function blendRgbWithWhite(color: RGB, ratio: number): RGB {
  const r = "red" in color ? color.red : 0.11;
  const g = "green" in color ? color.green : 0.31;
  const b = "blue" in color ? color.blue : 0.85;
  return rgb(
    1 - (1 - r) * ratio,
    1 - (1 - g) * ratio,
    1 - (1 - b) * ratio,
  );
}

type StyledWordToken = {
  text: string;
  bold: boolean;
  isSpace: boolean;
};

type WrappedRichLine = StyledWordToken[];

function wrapRichSegments(
  segments: readonly InlineTextSegment[],
  fonts: FontSet,
  fontSize: number,
  maxWidth: number,
): WrappedRichLine[] {
  const tokens: StyledWordToken[] = [];
  for (const seg of segments) {
    const safe = toWinAnsiSafeText(seg.text);
    const parts = safe.split(/(\s+)/);
    for (const part of parts) {
      if (!part) continue;
      tokens.push({
        text: part,
        bold: seg.bold,
        isSpace: /^\s+$/.test(part),
      });
    }
  }

  const lines: WrappedRichLine[] = [];
  let currentLine: StyledWordToken[] = [];
  let currentWidth = 0;

  const measureToken = (tok: StyledWordToken) => {
    const font = tok.bold ? fonts.bold : fonts.regular;
    return font.widthOfTextAtSize(tok.text, fontSize);
  };

  for (const tok of tokens) {
    if (tok.isSpace && currentLine.length === 0) continue;
    const tokW = measureToken(tok);

    if (currentLine.length > 0 && currentWidth + tokW > maxWidth) {
      while (currentLine.length > 0 && currentLine[currentLine.length - 1]!.isSpace) {
        currentLine.pop();
      }
      if (currentLine.length > 0) lines.push(currentLine);
      currentLine = [];
      currentWidth = 0;
      if (tok.isSpace) continue;
    }

    if (tokW > maxWidth && !tok.isSpace) {
      const font = tok.bold ? fonts.bold : fonts.regular;
      let chunk = "";
      for (const ch of tok.text) {
        if (font.widthOfTextAtSize(chunk + ch, fontSize) > maxWidth && chunk) {
          lines.push([{ text: chunk, bold: tok.bold, isSpace: false }]);
          chunk = ch;
        } else {
          chunk += ch;
        }
      }
      if (chunk) {
        currentLine = [{ text: chunk, bold: tok.bold, isSpace: false }];
        currentWidth = font.widthOfTextAtSize(chunk, fontSize);
      }
      continue;
    }

    currentLine.push(tok);
    currentWidth += tokW;
  }

  while (currentLine.length > 0 && currentLine[currentLine.length - 1]!.isSpace) {
    currentLine.pop();
  }
  if (currentLine.length > 0) {
    lines.push(currentLine);
  }
  return lines;
}

function drawRichLine(
  page: PDFPage,
  line: WrappedRichLine,
  x: number,
  y: number,
  fonts: FontSet,
  fontSize: number,
  regularColor: RGB,
  boldColor: RGB = COLOR_DARK,
): void {
  let cursorX = x;
  for (const tok of line) {
    const font = tok.bold ? fonts.bold : fonts.regular;
    page.drawText(tok.text, {
      x: cursorX,
      y,
      size: fontSize,
      font,
      color: tok.bold ? boldColor : regularColor,
    });
    cursorX += font.widthOfTextAtSize(tok.text, fontSize);
  }
}

function drawRightAlignedText(
  page: PDFPage,
  text: string,
  rightX: number,
  y: number,
  font: PDFFont,
  size: number,
  color: RGB,
): void {
  const safe = toWinAnsiSafeText(text);
  if (!safe) return;
  const w = font.widthOfTextAtSize(safe, size);
  page.drawText(safe, {
    x: rightX - w,
    y,
    size,
    font,
    color,
  });
}

async function tryEmbedLogo(
  pdf: PDFDocument,
  logoUrl?: string,
): Promise<PDFImage | null> {
  if (!logoUrl || !/^https?:\/\//i.test(logoUrl)) return null;
  try {
    const resp = await fetch(logoUrl);
    if (!resp.ok) return null;
    const contentType = (resp.headers.get("content-type") ?? "").toLowerCase();
    const bytes = new Uint8Array(await resp.arrayBuffer());
    if (contentType.includes("png")) return await pdf.embedPng(bytes);
    if (contentType.includes("jpeg") || contentType.includes("jpg")) {
      return await pdf.embedJpg(bytes);
    }
    return null;
  } catch {
    return null;
  }
}

class ModernConsultingPdfWriter {
  readonly pdf: PDFDocument;
  readonly fonts: FontSet;
  readonly brand: StrategyExecutiveBrandKit;
  readonly accent: RGB;
  readonly accentTint: RGB;
  readonly sessionTitle: string;
  readonly statusLabel: string;
  readonly labels: ResolvedPdfLabels;
  readonly confidentialFooter: boolean;
  readonly pages: PDFPage[] = [];
  page!: PDFPage;
  cursorY = FIRST_PAGE_TOP_Y;

  constructor(opts: {
    pdf: PDFDocument;
    fonts: FontSet;
    brand: StrategyExecutiveBrandKit;
    sessionTitle: string;
    statusLabel: string;
    labels: ResolvedPdfLabels;
    confidentialFooter: boolean;
  }) {
    this.pdf = opts.pdf;
    this.fonts = opts.fonts;
    this.brand = opts.brand;
    this.accent = hexToRgb(opts.brand.accentColor, COLOR_DEFAULT_ACCENT);
    this.accentTint = blendRgbWithWhite(this.accent, 0.075);
    this.sessionTitle = opts.sessionTitle;
    this.statusLabel = opts.statusLabel;
    this.labels = opts.labels;
    this.confidentialFooter = opts.confidentialFooter;
    this.addPage(true);
  }

  addPage(isFirst = false): void {
    const page = this.pdf.addPage([PORTRAIT_A4_WIDTH, PORTRAIT_A4_HEIGHT]);
    this.pages.push(page);
    this.page = page;

    page.drawRectangle({
      x: 0,
      y: 0,
      width: PORTRAIT_A4_WIDTH,
      height: PORTRAIT_A4_HEIGHT,
      color: COLOR_WHITE,
    });
    page.drawRectangle({
      x: 0,
      y: PORTRAIT_A4_HEIGHT - 5,
      width: PORTRAIT_A4_WIDTH,
      height: 5,
      color: this.accent,
    });

    if (!isFirst) {
      page.drawText(
        toWinAnsiSafeText(`${this.brand.companyName}  ·  ${this.sessionTitle}`),
        {
          x: MARGIN_X,
          y: PORTRAIT_A4_HEIGHT - 32,
          size: 8.2,
          font: this.fonts.regular,
          color: COLOR_MUTED,
        },
      );
      drawRightAlignedText(
        page,
        this.statusLabel,
        PORTRAIT_A4_WIDTH - MARGIN_X,
        PORTRAIT_A4_HEIGHT - 32,
        this.fonts.bold,
        8,
        COLOR_LIGHT_MUTED,
      );
      page.drawLine({
        start: { x: MARGIN_X, y: PORTRAIT_A4_HEIGHT - 42 },
        end: { x: PORTRAIT_A4_WIDTH - MARGIN_X, y: PORTRAIT_A4_HEIGHT - 42 },
        thickness: 0.5,
        color: COLOR_BORDER,
      });
      this.cursorY = CONT_PAGE_TOP_Y;
    } else {
      this.cursorY = FIRST_PAGE_TOP_Y;
    }
  }

  ensureSpace(neededHeight: number): void {
    if (this.cursorY - neededHeight < BOTTOM_SAFE_Y) {
      this.addPage(false);
    }
  }

  drawModernHeader(
    session: StrategySessionPdfInput,
    isDocSynced: boolean,
    logoImage: PDFImage | null,
  ): void {
    const topY = this.cursorY;
    const dateLabel = formatExecutiveDateLabel(session.updatedAt ?? session.createdAt);
    const segmentLabel = formatSegmentLabel(this.brand.customerType);
    const eyebrowText = toWinAnsiSafeText(
      `${this.brand.companyName.toUpperCase()}  ·  ${this.labels.documentKindLabel.toUpperCase()}`,
    );

    // Left brand mark (Logo or Brand Monogram)
    const badgeSize = 20;
    let eyebrowX: number;
    if (logoImage) {
      const scaled = logoImage.scaleToFit(54, badgeSize);
      this.page.drawImage(logoImage, {
        x: MARGIN_X,
        y: topY - badgeSize + (badgeSize - scaled.height) / 2,
        width: scaled.width,
        height: scaled.height,
      });
      eyebrowX = MARGIN_X + scaled.width + 9;
    } else {
      this.page.drawRectangle({
        x: MARGIN_X,
        y: topY - badgeSize,
        width: badgeSize,
        height: badgeSize,
        color: this.accent,
      });
      const initials = toWinAnsiSafeText(buildCompanyInitials(this.brand.companyName));
      const initW = this.fonts.bold.widthOfTextAtSize(initials, 8.5);
      this.page.drawText(initials, {
        x: MARGIN_X + (badgeSize - initW) / 2,
        y: topY - badgeSize + 6.5,
        size: 8.5,
        font: this.fonts.bold,
        color: COLOR_WHITE,
      });
      eyebrowX = MARGIN_X + badgeSize + 8;
    }

    this.page.drawText(eyebrowText, {
      x: eyebrowX,
      y: topY - 13.5,
      size: 8.2,
      font: this.fonts.bold,
      color: this.accent,
    });

    // Right metadata block (Date + Segment + Status pill)
    const rightEdge = PORTRAIT_A4_WIDTH - MARGIN_X;
    drawRightAlignedText(
      this.page,
      dateLabel,
      rightEdge,
      topY - 12,
      this.fonts.bold,
      8.6,
      COLOR_DARK,
    );

    const statusBadgeText = toWinAnsiSafeText(
      isDocSynced ? this.labels.activeStatusLabel : this.labels.draftStatusLabel,
    );
    const statusW = this.fonts.bold.widthOfTextAtSize(statusBadgeText, 7.6) + 12;
    const statusX = rightEdge - statusW;
    this.page.drawRectangle({
      x: statusX,
      y: topY - 30,
      width: statusW,
      height: 14,
      color: isDocSynced ? COLOR_EMERALD_BG : COLOR_AMBER_BG,
    });
    this.page.drawText(statusBadgeText, {
      x: statusX + 6,
      y: topY - 25.5,
      size: 7.6,
      font: this.fonts.bold,
      color: isDocSynced ? COLOR_EMERALD : COLOR_AMBER,
    });

    drawRightAlignedText(
      this.page,
      `Segment: ${segmentLabel}`,
      statusX - 8,
      topY - 25.5,
      this.fonts.regular,
      8,
      COLOR_MUTED,
    );

    // Bold 21pt Title — full page width below the top metadata row
    const titleLines = wrapTextLines(
      session.title.trim() || this.labels.documentKindLabel,
      this.fonts.bold,
      21,
      CONTENT_W,
    );
    let y = topY - 52;
    for (const line of titleLines) {
      this.page.drawText(line, {
        x: MARGIN_X,
        y,
        size: 21,
        font: this.fonts.bold,
        color: COLOR_DARK,
      });
      y -= 25;
    }

    // Optional reader-facing report subtitle (never falls back to editor-only template instructions)
    const cleanSubtitle = session.reportSubtitle?.trim() || "";
    if (cleanSubtitle) {
      y -= 1;
      const summaryLines = wrapTextLines(cleanSubtitle, this.fonts.regular, 9.6, CONTENT_W);
      for (const line of summaryLines) {
        if (line) {
          this.page.drawText(line, {
            x: MARGIN_X,
            y,
            size: 9.6,
            font: this.fonts.regular,
            color: COLOR_MUTED,
          });
        }
        y -= 13.5;
      }
    }

    // Signature Modern Consulting 2pt dark rule
    const ruleY = y - 6;
    this.page.drawLine({
      start: { x: MARGIN_X, y: ruleY },
      end: { x: PORTRAIT_A4_WIDTH - MARGIN_X, y: ruleY },
      thickness: 1.8,
      color: COLOR_DARK,
    });

    this.cursorY = ruleY - 18;
  }

  drawExecutiveSummary(summary: StrategyExecutiveSummaryData): void {
    const overview = summary.overview.trim();
    if (!overview) return;

    const padX = 16;
    const padY = 13;
    const innerW = CONTENT_W - padX * 2;
    const overviewLines = wrapRichSegments(
      parseInlineBoldSegments(overview),
      this.fonts,
      9.6,
      innerW,
    );

    const highlights = summary.highlights
      .filter((h) => h.label.trim() && h.value.trim())
      .slice(0, 3);
    const highlightCols = Math.max(1, highlights.length);
    const colW = (innerW - (highlightCols - 1) * 14) / highlightCols;
    const highlightHeights = highlights.map((h) => {
      const valLines = wrapTextLines(h.value.trim(), this.fonts.bold, 9, colW);
      return 12 + valLines.length * 12;
    });
    const highlightBlockH =
      highlights.length > 0 ? 14 + Math.max(...highlightHeights) : 0;

    const totalH =
      padY + 14 + overviewLines.length * 14.2 + highlightBlockH + padY;

    this.ensureSpace(totalH + 12);
    const boxTop = this.cursorY;
    const boxBottom = boxTop - totalH;

    this.page.drawRectangle({
      x: MARGIN_X,
      y: boxBottom,
      width: CONTENT_W,
      height: totalH,
      color: this.accentTint,
    });
    this.page.drawRectangle({
      x: MARGIN_X,
      y: boxBottom,
      width: 3.5,
      height: totalH,
      color: this.accent,
    });

    let y = boxTop - padY - 5;
    this.page.drawText(toWinAnsiSafeText(this.labels.summaryHeading.toUpperCase()), {
      x: MARGIN_X + padX,
      y,
      size: 7.8,
      font: this.fonts.bold,
      color: this.accent,
    });
    y -= 16;

    for (const line of overviewLines) {
      drawRichLine(
        this.page,
        line,
        MARGIN_X + padX,
        y,
        this.fonts,
        9.6,
        COLOR_DARK,
        COLOR_DARK,
      );
      y -= 14.2;
    }

    if (highlights.length > 0) {
      y -= 3;
      this.page.drawLine({
        start: { x: MARGIN_X + padX, y },
        end: { x: PORTRAIT_A4_WIDTH - MARGIN_X - padX, y },
        thickness: 0.5,
        color: COLOR_BORDER,
      });
      y -= 13;

      highlights.forEach((item, idx) => {
        const colX = MARGIN_X + padX + idx * (colW + 14);
        this.page.drawText(toWinAnsiSafeText(item.label.trim().toUpperCase()), {
          x: colX,
          y,
          size: 7,
          font: this.fonts.regular,
          color: COLOR_MUTED,
        });
        const valLines = wrapTextLines(item.value.trim(), this.fonts.bold, 9, colW);
        let vy = y - 12;
        for (const vLine of valLines) {
          this.page.drawText(vLine, {
            x: colX,
            y: vy,
            size: 9,
            font: this.fonts.bold,
            color: COLOR_DARK,
          });
          vy -= 12;
        }
      });
    }

    this.cursorY = boxBottom - 18;
  }

  drawSection(section: ResolvedExecutiveSection, isFirstSection: boolean): void {
    const titleX = MARGIN_X + 24;
    const titleMaxW = CONTENT_W - 24;
    const headingLines = wrapTextLines(section.heading, this.fonts.bold, 13.2, titleMaxW);
    const subtitleLines = section.subtitle
      ? wrapTextLines(section.subtitle, this.fonts.regular, 8.6, titleMaxW)
      : [];

    const headerH =
      (isFirstSection ? 0 : 12) +
      headingLines.length * 16.5 +
      subtitleLines.length * 12 +
      10;

    // Keep section heading paired with at least the start of its content
    this.ensureSpace(headerH + 54);

    if (!isFirstSection) {
      this.page.drawLine({
        start: { x: MARGIN_X, y: this.cursorY },
        end: { x: PORTRAIT_A4_WIDTH - MARGIN_X, y: this.cursorY },
        thickness: 0.6,
        color: COLOR_BORDER,
      });
      this.cursorY -= 18;
    }

    // Section index number (01, 02, 03)
    this.page.drawText(section.indexLabel, {
      x: MARGIN_X,
      y: this.cursorY,
      size: 9.5,
      font: this.fonts.bold,
      color: this.accent,
    });

    for (const line of headingLines) {
      this.page.drawText(line, {
        x: titleX,
        y: this.cursorY,
        size: 13.2,
        font: this.fonts.bold,
        color: COLOR_DARK,
      });
      this.cursorY -= 16.5;
    }

    for (const line of subtitleLines) {
      if (line) {
        this.page.drawText(line, {
          x: titleX,
          y: this.cursorY,
          size: 8.6,
          font: this.fonts.regular,
          color: COLOR_MUTED,
        });
      }
      this.cursorY -= 12;
    }

    this.cursorY -= 4;

    for (let cardIdx = 0; cardIdx < section.cards.length; cardIdx += 1) {
      const card = section.cards[cardIdx]!;
      const showSubTitle = !section.mergedSingleCard;
      const isCallout =
        card.content.trim().length > 0 &&
        isHighlightCalloutCard(card, section.heading);

      if (showSubTitle) {
        this.ensureSpace(44);
        const subLines = wrapTextLines(
          cleanExecutiveHeading(card.title),
          this.fonts.bold,
          10.2,
          titleMaxW,
        );
        for (const sLine of subLines) {
          this.page.drawText(sLine, {
            x: titleX,
            y: this.cursorY,
            size: 10.2,
            font: this.fonts.bold,
            color: COLOR_DARK,
          });
          this.cursorY -= 13.5;
        }
      }

      if (!card.content.trim()) {
        this.ensureSpace(18);
        this.page.drawText(toWinAnsiSafeText(this.labels.emptySectionPlaceholder), {
          x: titleX,
          y: this.cursorY,
          size: 9,
          font: this.fonts.italic,
          color: COLOR_LIGHT_MUTED,
        });
        this.cursorY -= 18;
        continue;
      }

      if (isCallout) {
        this.drawHighlightCallout(card.content, titleX, titleMaxW);
      } else {
        this.drawRichBodyBlocks(card.content, titleX, titleMaxW);
      }

      if (cardIdx < section.cards.length - 1) {
        this.cursorY -= 8;
      }
    }

    this.cursorY -= 12;
  }

  private drawHighlightCallout(content: string, x: number, width: number): void {
    const blocks = parseExecutiveBodyBlocks(content);
    const padX = 14;
    const padY = 12;
    const innerW = width - padX * 2;
    const wrappedBlocks = blocks.map((b, idx) => ({
      block: b,
      fontSize: idx === 0 ? 10.2 : 9.4,
      lineHeight: idx === 0 ? 15.2 : 13.8,
      lines: wrapRichSegments(b.segments, this.fonts, idx === 0 ? 10.2 : 9.4, innerW),
    }));

    const contentH = wrappedBlocks.reduce(
      (sum, wb, idx) =>
        sum + wb.lines.length * wb.lineHeight + (idx > 0 ? 5 : 0),
      0,
    );
    const boxH = padY * 2 + contentH;
    const maxSinglePageH = CONT_PAGE_TOP_Y - BOTTOM_SAFE_Y - 24;

    if (boxH > maxSinglePageH) {
      this.drawRichBodyBlocks(content, x, width);
      return;
    }

    this.ensureSpace(boxH + 8);
    const boxTop = this.cursorY;
    const boxBottom = boxTop - boxH;

    this.page.drawRectangle({
      x,
      y: boxBottom,
      width,
      height: boxH,
      color: COLOR_SURFACE,
    });
    this.page.drawRectangle({
      x,
      y: boxBottom,
      width: 3,
      height: boxH,
      color: this.accent,
    });

    let y = boxTop - padY - 7;
    wrappedBlocks.forEach((wb, idx) => {
      if (idx > 0) y -= 5;
      for (const line of wb.lines) {
        drawRichLine(
          this.page,
          line,
          x + padX,
          y,
          this.fonts,
          wb.fontSize,
          idx === 0 ? COLOR_DARK : COLOR_BODY,
          COLOR_DARK,
        );
        y -= wb.lineHeight;
      }
    });

    this.cursorY = boxBottom - 6;
  }

  private drawRichBodyBlocks(content: string, x: number, width: number): void {
    const blocks = parseExecutiveBodyBlocks(content);
    const fontSize = 9.6;
    const lineHeight = 14.4;

    blocks.forEach((block, blockIdx) => {
      if (block.kind === "bullet") {
        const textX = x + 13;
        const lines = wrapRichSegments(
          block.segments,
          this.fonts,
          fontSize,
          width - 13,
        );
        lines.forEach((line, lineIdx) => {
          this.ensureSpace(lineHeight + 2);
          if (lineIdx === 0) {
            this.page.drawCircle({
              x: x + 3.5,
              y: this.cursorY + 3.2,
              size: 2.1,
              color: this.accent,
            });
          }
          drawRichLine(this.page, line, textX, this.cursorY, this.fonts, fontSize, COLOR_BODY);
          this.cursorY -= lineHeight;
        });
      } else if (block.kind === "numbered") {
        const prefixW = Math.max(
          16,
          this.fonts.bold.widthOfTextAtSize(block.prefix, fontSize) + 5,
        );
        const textX = x + prefixW;
        const lines = wrapRichSegments(
          block.segments,
          this.fonts,
          fontSize,
          width - prefixW,
        );
        lines.forEach((line, lineIdx) => {
          this.ensureSpace(lineHeight + 2);
          if (lineIdx === 0) {
            this.page.drawText(toWinAnsiSafeText(block.prefix), {
              x,
              y: this.cursorY,
              size: fontSize,
              font: this.fonts.bold,
              color: this.accent,
            });
          }
          drawRichLine(this.page, line, textX, this.cursorY, this.fonts, fontSize, COLOR_BODY);
          this.cursorY -= lineHeight;
        });
      } else {
        const lines = wrapRichSegments(block.segments, this.fonts, fontSize, width);
        for (const line of lines) {
          this.ensureSpace(lineHeight + 2);
          drawRichLine(this.page, line, x, this.cursorY, this.fonts, fontSize, COLOR_BODY);
          this.cursorY -= lineHeight;
        }
      }

      if (blockIdx < blocks.length - 1) {
        this.cursorY -= 4;
      }
    });
  }

  drawOpenItemsBox(openItems: readonly OpenExecutiveItem[]): void {
    if (openItems.length === 0) return;

    const padX = 14;
    const padY = 12;
    const innerW = CONTENT_W - padX * 2;
    const cols = openItems.length === 1 ? 1 : 2;
    const colGap = 16;
    const colW = (innerW - (cols - 1) * colGap) / cols;

    // Pair items into rows
    const rows: OpenExecutiveItem[][] = [];
    for (let i = 0; i < openItems.length; i += cols) {
      rows.push(openItems.slice(i, i + cols));
    }

    const rowWrapped = rows.map((row) =>
      row.map((item) => {
        const label = `${item.indexLabel} · ${item.title}${item.purpose ? ":" : ""}`;
        const full = item.purpose ? `${label} ${item.purpose}` : label;
        const segs: InlineTextSegment[] = item.purpose
          ? [
              { text: label, bold: true },
              { text: ` ${item.purpose}`, bold: false },
            ]
          : [{ text: label, bold: true }];
        return {
          full,
          lines: wrapRichSegments(segs, this.fonts, 8.6, colW),
        };
      }),
    );

    const rowsH = rowWrapped.reduce(
      (sum, row) =>
        sum + Math.max(...row.map((cell) => cell.lines.length * 12.2)) + 6,
      0,
    );
    const boxH = padY + 18 + rowsH + padY - 4;

    this.ensureSpace(boxH + 16);
    this.page.drawLine({
      start: { x: MARGIN_X, y: this.cursorY },
      end: { x: PORTRAIT_A4_WIDTH - MARGIN_X, y: this.cursorY },
      thickness: 0.6,
      color: COLOR_BORDER,
    });
    this.cursorY -= 14;

    const boxTop = this.cursorY;
    const boxBottom = boxTop - boxH;
    this.page.drawRectangle({
      x: MARGIN_X,
      y: boxBottom,
      width: CONTENT_W,
      height: boxH,
      color: COLOR_SURFACE,
      borderColor: COLOR_BORDER,
      borderWidth: 0.7,
    });

    let y = boxTop - padY - 5;
    this.page.drawText(toWinAnsiSafeText(this.labels.openSectionsHeading.toUpperCase()), {
      x: MARGIN_X + padX,
      y,
      size: 7.4,
      font: this.fonts.bold,
      color: COLOR_MUTED,
    });
    drawRightAlignedText(
      this.page,
      `${openItems.length} ${openItems.length === 1 ? "section" : "sections"} pending`,
      PORTRAIT_A4_WIDTH - MARGIN_X - padX,
      y,
      this.fonts.regular,
      7.6,
      COLOR_LIGHT_MUTED,
    );
    y -= 16;

    for (const row of rowWrapped) {
      const rowH = Math.max(...row.map((cell) => cell.lines.length * 12.2));
      row.forEach((cell, colIdx) => {
        const colX = MARGIN_X + padX + colIdx * (colW + colGap);
        let cy = y;
        for (const line of cell.lines) {
          drawRichLine(this.page, line, colX, cy, this.fonts, 8.6, COLOR_BODY, COLOR_DARK);
          cy -= 12.2;
        }
      });
      y -= rowH + 6;
    }

    this.cursorY = boxBottom - 16;
  }

  drawNextActions(nextActions: readonly { title: string; detail: string }[]): void {
    const clean = nextActions
      .filter((a) => a.title.trim() && a.detail.trim())
      .slice(0, 3);
    if (clean.length === 0) return;

    const cols = clean.length;
    const gap = 10;
    const cardW = (CONTENT_W - (cols - 1) * gap) / cols;
    const padX = 10;
    const padY = 10;
    const innerW = cardW - padX * 2;

    const measured = clean.map((action, idx) => {
      const titleLines = wrapTextLines(
        `${idx + 1}. ${action.title.trim()}`,
        this.fonts.bold,
        8.8,
        innerW,
      );
      const detailLines = wrapTextLines(
        action.detail.trim(),
        this.fonts.regular,
        8.2,
        innerW,
      );
      const h = padY * 2 + titleLines.length * 11.8 + 4 + detailLines.length * 11.5;
      return { titleLines, detailLines, h };
    });

    const rowH = Math.max(...measured.map((m) => m.h));
    const totalH = 26 + rowH;

    this.ensureSpace(totalH + 14);
    this.page.drawLine({
      start: { x: MARGIN_X, y: this.cursorY },
      end: { x: PORTRAIT_A4_WIDTH - MARGIN_X, y: this.cursorY },
      thickness: 0.6,
      color: COLOR_BORDER,
    });
    this.cursorY -= 16;

    this.page.drawText("RECOMMENDED NEXT ACTIONS", {
      x: MARGIN_X,
      y: this.cursorY,
      size: 7.8,
      font: this.fonts.bold,
      color: this.accent,
    });
    this.cursorY -= 10;

    const cardsTop = this.cursorY;
    const cardsBottom = cardsTop - rowH;

    measured.forEach((m, idx) => {
      const cx = MARGIN_X + idx * (cardW + gap);
      this.page.drawRectangle({
        x: cx,
        y: cardsBottom,
        width: cardW,
        height: rowH,
        color: COLOR_WHITE,
        borderColor: COLOR_BORDER,
        borderWidth: 0.7,
      });

      let cy = cardsTop - padY - 6;
      for (const tLine of m.titleLines) {
        this.page.drawText(tLine, {
          x: cx + padX,
          y: cy,
          size: 8.8,
          font: this.fonts.bold,
          color: COLOR_DARK,
        });
        cy -= 11.8;
      }
      cy -= 3;
      for (const dLine of m.detailLines) {
        this.page.drawText(dLine, {
          x: cx + padX,
          y: cy,
          size: 8.2,
          font: this.fonts.regular,
          color: COLOR_MUTED,
        });
        cy -= 11.5;
      }
    });

    this.cursorY = cardsBottom - 12;
  }

  drawFooters(): void {
    const total = this.pages.length;
    for (let i = 0; i < total; i += 1) {
      const page = this.pages[i]!;
      page.drawLine({
        start: { x: MARGIN_X, y: 38 },
        end: { x: PORTRAIT_A4_WIDTH - MARGIN_X, y: 38 },
        thickness: 0.5,
        color: COLOR_BORDER,
      });

      const leftFooter = [this.brand.companyName, this.sessionTitle]
        .filter(Boolean)
        .join("  ·  ");
      page.drawText(toWinAnsiSafeText(leftFooter), {
        x: MARGIN_X,
        y: 23,
        size: 8,
        font: this.fonts.regular,
        color: COLOR_LIGHT_MUTED,
      });

      const rightFooter = this.confidentialFooter
        ? `Confidential  ·  Page ${i + 1} of ${total}`
        : `Page ${i + 1} of ${total}`;
      drawRightAlignedText(
        page,
        rightFooter,
        PORTRAIT_A4_WIDTH - MARGIN_X,
        23,
        this.fonts.regular,
        8,
        COLOR_LIGHT_MUTED,
      );
    }
  }
}

export async function generateStrategySessionPdfBytes({
  workspaceName,
  session,
  brandKit,
  options,
}: {
  workspaceName: string;
  session: StrategySessionPdfInput;
  brandKit?: Partial<StrategyExecutiveBrandKit>;
  options?: StrategyPdfExportOptions;
}): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const effectiveBrand: StrategyExecutiveBrandKit = {
    companyName: brandKit?.companyName?.trim() || workspaceName.trim() || "Company",
    tagline: brandKit?.tagline,
    logoUrl: brandKit?.logoUrl,
    accentColor: brandKit?.accentColor,
    website: brandKit?.website,
    customerType: brandKit?.customerType,
  };

  const labels = resolvePdfLabels(options);

  pdf.setTitle(toWinAnsiSafeText(`${effectiveBrand.companyName} - ${session.title}`));
  pdf.setAuthor(toWinAnsiSafeText(effectiveBrand.companyName));
  pdf.setCreator(
    options?.documentKindLabel?.trim()
      ? toWinAnsiSafeText(`Growth Agent ${labels.documentKindLabel}`)
      : "Growth Agent Executive Brief",
  );

  const fonts: FontSet = {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
    italic: await pdf.embedFont(StandardFonts.HelveticaOblique),
  };

  const progress = computeSessionProgress(session.groups);
  const isDocSynced =
    session.status !== undefined
      ? session.status === "synced"
      : progress.total > 0 && progress.synced === progress.total;

  const groupEmptyCards = options?.groupEmptyCards !== false;
  const confidentialFooter = options?.confidentialFooter !== false;
  const includeSummary = Boolean(
    options?.includeExecutiveSummary && options?.executiveSummary?.overview?.trim(),
  );

  const logoImage = await tryEmbedLogo(pdf, effectiveBrand.logoUrl);

  const writer = new ModernConsultingPdfWriter({
    pdf,
    fonts,
    brand: effectiveBrand,
    sessionTitle: session.title,
    statusLabel: isDocSynced ? labels.activeStatusLabel : labels.draftStatusLabel,
    labels,
    confidentialFooter,
  });

  writer.drawModernHeader(session, isDocSynced, logoImage);

  if (includeSummary && options?.executiveSummary) {
    writer.drawExecutiveSummary(options.executiveSummary);
  }

  const { sections, openItems } = prepareExecutiveDocumentSections(
    session.groups,
    groupEmptyCards,
  );

  sections.forEach((section, idx) => {
    writer.drawSection(section, idx === 0);
  });

  if (groupEmptyCards && openItems.length > 0) {
    writer.drawOpenItemsBox(openItems);
  }

  if (includeSummary && options?.executiveSummary?.nextActions?.length) {
    writer.drawNextActions(options.executiveSummary.nextActions);
  }

  writer.drawFooters();
  return pdf.save();
}

export async function exportStrategySessionPdf({
  workspaceName,
  session,
  brandKit,
  options,
}: {
  workspaceName: string;
  session: StrategySessionPdfInput;
  brandKit?: Partial<StrategyExecutiveBrandKit>;
  options?: StrategyPdfExportOptions;
}): Promise<void> {
  const bytes = await generateStrategySessionPdfBytes({
    workspaceName,
    session,
    brandKit,
    options,
  });
  const rawFilenameBase = `${brandKit?.companyName || workspaceName}-${session.title}`;
  const customSuffix = options?.filenameSuffix?.trim();
  const cleanSuffix = customSuffix
    ? sanitizePdfFilename(customSuffix, "").replace(/\.pdf$/i, "")
    : "";
  const filename = cleanSuffix
    ? sanitizePdfFilename(`${rawFilenameBase}-${cleanSuffix}`, cleanSuffix)
    : sanitizePdfFilename(rawFilenameBase, "executive-strategy-brief");
  triggerPdfDownload(bytes, filename);
}
