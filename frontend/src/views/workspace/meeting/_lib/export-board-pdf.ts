import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
  type RGB,
} from "pdf-lib";
import {
  hexToRgb as sharedHexToRgb,
  sanitizePdfFilename as sharedSanitizePdfFilename,
  toWinAnsiSafeText,
  triggerPdfDownload,
  wrapTextLines,
} from "@/lib/pdf/pdf-shared.ts";
import { markdownToDocBlocks, type DocBlock } from "@/lib/doc-blocks.ts";
import type { BoardAnnotation, GenericBoardBlock } from "../_components/board-block.tsx";
import { loadPdfJs } from "./pdfjs-loader.ts";

export const SLIDE_WIDTH = 960;
export const SLIDE_HEIGHT = 540;
export const HIDPI_SCALE = 2;

const MARGIN_X = 48;
const CONTENT_WIDTH = SLIDE_WIDTH - MARGIN_X * 2;
const CONTENT_TOP_Y = SLIDE_HEIGHT - 84;
const CONTENT_BOTTOM_Y = 48;

const HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const DATA_IMAGE_RE = /^data:image\/[a-z0-9.+-]+(?:;[^,]*)?,/i;
const DATA_PDF_RE = /^data:application\/pdf(?:;[^,]*)?,/i;

const COLOR_BG = rgb(0.985, 0.987, 0.992);
const COLOR_CARD = rgb(1, 1, 1);
const COLOR_BORDER = rgb(0.86, 0.88, 0.91);
const COLOR_TEXT = rgb(0.11, 0.13, 0.17);
const COLOR_MUTED = rgb(0.42, 0.46, 0.53);
const COLOR_PRIMARY = rgb(0.15, 0.39, 0.92);
const COLOR_CALLOUT_BG = rgb(0.93, 0.96, 1);
const COLOR_TABLE_HEADER = rgb(0.94, 0.95, 0.97);
const COLOR_TABLE_STRIPE = rgb(0.98, 0.985, 0.99);

function isUnitCoord(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
}

function isValidStrokeWidth(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 1 && value <= 24;
}

function isValidHexColor(value: unknown): value is string {
  return typeof value === "string" && HEX_COLOR_RE.test(value.trim());
}

/**
 * Sanitizes a raw board/meeting title into a safe `.pdf` download filename.
 */
export function sanitizePdfFilename(rawTitle?: string): string {
  return sharedSanitizePdfFilename(rawTitle, "presentation");
}

/**
 * Parses and validates serialized board annotations (bounded 0..1 coordinates, hex colors, 1..24 strokeWidth).
 */
export function parseBoardAnnotations(annotationsJson?: string): BoardAnnotation[] {
  if (!annotationsJson?.trim()) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(annotationsJson);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const valid: BoardAnnotation[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    if (typeof record.id !== "string" || !record.id.trim()) continue;

    if (record.type === "stamp") {
      if (
        isUnitCoord(record.x) &&
        isUnitCoord(record.y) &&
        typeof record.emoji === "string" &&
        record.emoji.trim().length > 0 &&
        record.emoji.length <= 16
      ) {
        valid.push({
          id: record.id,
          type: "stamp",
          x: record.x,
          y: record.y,
          emoji: record.emoji,
        });
      }
      continue;
    }

    if (
      record.type === "rect" ||
      record.type === "circle" ||
      record.type === "line" ||
      record.type === "arrow"
    ) {
      if (
        isUnitCoord(record.x1) &&
        isUnitCoord(record.y1) &&
        isUnitCoord(record.x2) &&
        isUnitCoord(record.y2) &&
        isValidHexColor(record.strokeColor) &&
        (record.fillColor === null ||
          record.fillColor === undefined ||
          isValidHexColor(record.fillColor)) &&
        isValidStrokeWidth(record.strokeWidth)
      ) {
        valid.push({
          id: record.id,
          type: record.type,
          x1: record.x1,
          y1: record.y1,
          x2: record.x2,
          y2: record.y2,
          strokeColor: record.strokeColor.trim(),
          fillColor:
            typeof record.fillColor === "string" ? record.fillColor.trim() : null,
          strokeWidth: record.strokeWidth,
        });
      }
      continue;
    }

    if (
      record.type === undefined &&
      isValidHexColor(record.color) &&
      isValidStrokeWidth(record.width) &&
      Array.isArray(record.points) &&
      record.points.length > 0
    ) {
      const points: { x: number; y: number }[] = [];
      let allPointsValid = true;
      for (const pt of record.points) {
        if (
          pt &&
          typeof pt === "object" &&
          isUnitCoord((pt as { x?: unknown }).x) &&
          isUnitCoord((pt as { y?: unknown }).y)
        ) {
          points.push({ x: (pt as { x: number }).x, y: (pt as { y: number }).y });
        } else {
          allPointsValid = false;
          break;
        }
      }
      if (allPointsValid) {
        valid.push({
          id: record.id,
          type: undefined,
          color: record.color.trim(),
          width: record.width,
          mode: record.mode === "highlighter" ? "highlighter" : "pen",
          points,
        });
      }
    }
  }

  return valid;
}

/**
 * Returns true when a board block represents a PDF slide deck.
 */
export function isPdfBoardBlock(block: GenericBoardBlock): boolean {
  if (block.kind !== "image") return false;
  const fileSrc = (block.resolvedFileUrl || block.imageDataUrl || "").trim();
  return (
    block.fileMimeType === "application/pdf" ||
    DATA_PDF_RE.test(fileSrc) ||
    block.title.toLowerCase().endsWith(".pdf")
  );
}

/**
 * Extracts a normalized Google Slides deck URL when present.
 */
export function extractGoogleSlidesUrl(content: string): string | null {
  const match = content
    .trim()
    .match(/^https?:\/\/docs\.google\.com\/presentation\/d\/([a-zA-Z0-9_-]+)/i);
  if (!match) return null;
  return `https://docs.google.com/presentation/d/${match[1]}`;
}

/**
 * Validates that a media URL uses an allowed scheme (`https:`, `http:`, `blob:`, `data:image/`, or `data:application/pdf`).
 */
export function isAllowedMediaUrl(
  rawUrl: string,
  expectedKind: "image" | "pdf" | "any" = "any",
): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (/^data:/i.test(trimmed)) {
    if (expectedKind === "image") return DATA_IMAGE_RE.test(trimmed);
    if (expectedKind === "pdf") return DATA_PDF_RE.test(trimmed);
    return DATA_IMAGE_RE.test(trimmed) || DATA_PDF_RE.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:" || parsed.protocol === "blob:";
  } catch {
    return false;
  }
}

function hexToRgb(hex: string): RGB {
  return sharedHexToRgb(hex, COLOR_TEXT);
}

/**
 * Draws board shape annotations and emoji stamps onto a 2D canvas.
 */
export function drawAnnotationsOnCanvas(
  ctx: CanvasRenderingContext2D,
  annotations: BoardAnnotation[],
  width: number,
  height: number,
): void {
  const scaleFactor = Math.max(1, width / SLIDE_WIDTH);

  for (const item of annotations) {
    ctx.save();
    if (item.type === "stamp") {
      const x = Math.min(0.94, Math.max(0.02, item.x)) * width;
      const y = Math.min(0.9, Math.max(0.04, item.y)) * height;
      const fontSize = Math.round(28 * scaleFactor);
      ctx.font = `${fontSize}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0,0,0,0.28)";
      ctx.shadowBlur = 4 * scaleFactor;
      ctx.shadowOffsetY = 2 * scaleFactor;
      ctx.fillText(item.emoji, x, y);
      ctx.restore();
      continue;
    }

    if (item.type === "rect") {
      const x = Math.min(item.x1, item.x2) * width;
      const y = Math.min(item.y1, item.y2) * height;
      const w = Math.abs(item.x2 - item.x1) * width;
      const h = Math.abs(item.y2 - item.y1) * height;
      const radius = Math.min(8 * scaleFactor, w / 2, h / 2);
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") {
        ctx.roundRect(x, y, w, h, radius);
      } else {
        ctx.rect(x, y, w, h);
      }
      if (item.fillColor) {
        ctx.fillStyle = item.fillColor;
        ctx.fill();
      }
      ctx.strokeStyle = item.strokeColor;
      ctx.lineWidth = item.strokeWidth * scaleFactor;
      ctx.stroke();
      ctx.restore();
      continue;
    }

    if (item.type === "circle") {
      const cx = ((item.x1 + item.x2) / 2) * width;
      const cy = ((item.y1 + item.y2) / 2) * height;
      const rx = (Math.abs(item.x2 - item.x1) / 2) * width;
      const ry = (Math.abs(item.y2 - item.y1) / 2) * height;
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
      if (item.fillColor) {
        ctx.fillStyle = item.fillColor;
        ctx.fill();
      }
      ctx.strokeStyle = item.strokeColor;
      ctx.lineWidth = item.strokeWidth * scaleFactor;
      ctx.stroke();
      ctx.restore();
      continue;
    }

    if (item.type === "line" || item.type === "arrow") {
      const x1 = item.x1 * width;
      const y1 = item.y1 * height;
      const x2 = item.x2 * width;
      const y2 = item.y2 * height;
      ctx.strokeStyle = item.strokeColor;
      ctx.lineWidth = item.strokeWidth * scaleFactor;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      if (item.type === "arrow") {
        const angle = Math.atan2(y2 - y1, x2 - x1);
        const headLen = 18 * scaleFactor;
        const a1 = angle - Math.PI / 6;
        const a2 = angle + Math.PI / 6;
        ctx.beginPath();
        ctx.moveTo(x2 - headLen * Math.cos(a1), y2 - headLen * Math.sin(a1));
        ctx.lineTo(x2, y2);
        ctx.lineTo(x2 - headLen * Math.cos(a2), y2 - headLen * Math.sin(a2));
        ctx.stroke();
      }
      ctx.restore();
      continue;
    }

    if ("points" in item && Array.isArray(item.points) && item.points.length > 0) {
      ctx.strokeStyle = item.color;
      ctx.lineWidth = item.width * scaleFactor;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      if (item.mode === "highlighter") {
        ctx.globalAlpha = 0.45;
      }
      ctx.beginPath();
      item.points.forEach((pt, index) => {
        const px = pt.x * width;
        const py = pt.y * height;
        if (index === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }
    ctx.restore();
  }
}

async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array | null> {
  if (typeof canvas.toBlob === "function") {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/png"),
    );
    if (blob) {
      return new Uint8Array(await blob.arrayBuffer());
    }
  }
  if (typeof canvas.toDataURL === "function") {
    const dataUrl = canvas.toDataURL("image/png");
    if (dataUrl.startsWith("data:image/png")) {
      return decodeDataUrlBytes(dataUrl);
    }
  }
  return null;
}

function decodeDataUrlBytes(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) return new Uint8Array();
  const meta = dataUrl.slice(0, commaIdx);
  const payload = dataUrl.slice(commaIdx + 1);
  if (/;base64/i.test(meta)) {
    const bin = atob(payload);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  }
  return new TextEncoder().encode(decodeURIComponent(payload));
}

async function renderAnnotationsOverlayPng(
  annotations: BoardAnnotation[],
): Promise<Uint8Array | null> {
  if (annotations.length === 0 || typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = SLIDE_WIDTH * HIDPI_SCALE;
  canvas.height = SLIDE_HEIGHT * HIDPI_SCALE;
  const ctx = canvas.getContext?.("2d");
  if (!ctx) return null;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawAnnotationsOnCanvas(ctx, annotations, canvas.width, canvas.height);
  return await canvasToPngBytes(canvas);
}

function drawAnnotationsVectorFallback(
  page: PDFPage,
  annotations: BoardAnnotation[],
): void {
  const w = page.getWidth();
  const h = page.getHeight();
  for (const item of annotations) {
    if (item.type === "stamp") {
      const cx = Math.min(0.94, Math.max(0.02, item.x)) * w;
      const cy = h - Math.min(0.9, Math.max(0.04, item.y)) * h;
      page.drawCircle({
        x: cx,
        y: cy,
        size: 11,
        color: rgb(0.99, 0.94, 0.72),
        borderColor: rgb(0.85, 0.65, 0.13),
        borderWidth: 1.5,
      });
      continue;
    }

    if (item.type === "rect") {
      const x = Math.min(item.x1, item.x2) * w;
      const width = Math.abs(item.x2 - item.x1) * w;
      const top = Math.min(item.y1, item.y2) * h;
      const height = Math.abs(item.y2 - item.y1) * h;
      page.drawRectangle({
        x,
        y: h - top - height,
        width,
        height,
        borderColor: hexToRgb(item.strokeColor),
        borderWidth: item.strokeWidth,
        ...(item.fillColor ? { color: hexToRgb(item.fillColor) } : {}),
      });
      continue;
    }

    if (item.type === "circle") {
      const cx = ((item.x1 + item.x2) / 2) * w;
      const cy = h - ((item.y1 + item.y2) / 2) * h;
      const rx = Math.max(1, (Math.abs(item.x2 - item.x1) / 2) * w);
      const ry = Math.max(1, (Math.abs(item.y2 - item.y1) / 2) * h);
      page.drawEllipse({
        x: cx,
        y: cy,
        xScale: rx,
        yScale: ry,
        borderColor: hexToRgb(item.strokeColor),
        borderWidth: item.strokeWidth,
        ...(item.fillColor ? { color: hexToRgb(item.fillColor) } : {}),
      });
      continue;
    }

    if (item.type === "line" || item.type === "arrow") {
      const x1 = item.x1 * w;
      const y1 = h - item.y1 * h;
      const x2 = item.x2 * w;
      const y2 = h - item.y2 * h;
      const color = hexToRgb(item.strokeColor);
      page.drawLine({
        start: { x: x1, y: y1 },
        end: { x: x2, y: y2 },
        thickness: item.strokeWidth,
        color,
      });
      if (item.type === "arrow") {
        const angle = Math.atan2(y2 - y1, x2 - x1);
        const headLen = 14;
        page.drawLine({
          start: { x: x2 - headLen * Math.cos(angle - Math.PI / 6), y: y2 - headLen * Math.sin(angle - Math.PI / 6) },
          end: { x: x2, y: y2 },
          thickness: item.strokeWidth,
          color,
        });
        page.drawLine({
          start: { x: x2 - headLen * Math.cos(angle + Math.PI / 6), y: y2 - headLen * Math.sin(angle + Math.PI / 6) },
          end: { x: x2, y: y2 },
          thickness: item.strokeWidth,
          color,
        });
      }
      continue;
    }

    if ("points" in item && Array.isArray(item.points) && item.points.length > 1) {
      const color = hexToRgb(item.color);
      for (let i = 1; i < item.points.length; i += 1) {
        const p1 = item.points[i - 1]!;
        const p2 = item.points[i]!;
        page.drawLine({
          start: { x: p1.x * w, y: h - p1.y * h },
          end: { x: p2.x * w, y: h - p2.y * h },
          thickness: item.width,
          color,
        });
      }
    }
  }
}

async function applyAnnotationsToPage(
  outPdf: PDFDocument,
  page: PDFPage,
  annotations: BoardAnnotation[],
): Promise<void> {
  if (annotations.length === 0) return;
  const pngBytes = await renderAnnotationsOverlayPng(annotations);
  if (pngBytes && pngBytes.byteLength > 0) {
    try {
      const overlay = await outPdf.embedPng(pngBytes);
      page.drawImage(overlay, {
        x: 0,
        y: 0,
        width: page.getWidth(),
        height: page.getHeight(),
      });
      return;
    } catch {
      // Fallback to vector annotations if PNG embed fails.
    }
  }
  drawAnnotationsVectorFallback(page, annotations);
}

type SlideFonts = {
  regular: PDFFont;
  bold: PDFFont;
};

function createSlidePage(
  outPdf: PDFDocument,
  fonts: SlideFonts,
  headerTitle: string,
  presenterName: string,
  continuation: boolean,
): PDFPage {
  const page = outPdf.addPage([SLIDE_WIDTH, SLIDE_HEIGHT]);
  page.drawRectangle({
    x: 0,
    y: 0,
    width: SLIDE_WIDTH,
    height: SLIDE_HEIGHT,
    color: COLOR_BG,
  });

  // Main slide card container
  page.drawRectangle({
    x: 24,
    y: 28,
    width: SLIDE_WIDTH - 48,
    height: SLIDE_HEIGHT - 52,
    color: COLOR_CARD,
    borderColor: COLOR_BORDER,
    borderWidth: 1,
  });

  // Header strip
  page.drawRectangle({
    x: 24,
    y: SLIDE_HEIGHT - 64,
    width: SLIDE_WIDTH - 48,
    height: 40,
    color: COLOR_TABLE_HEADER,
    borderColor: COLOR_BORDER,
    borderWidth: 1,
  });

  const safePresenter = toWinAnsiSafeText(presenterName || "Presenter").slice(0, 24);
  const badgeW = Math.max(54, fonts.bold.widthOfTextAtSize(safePresenter, 9.5) + 18);
  page.drawRectangle({
    x: 40,
    y: SLIDE_HEIGHT - 53,
    width: badgeW,
    height: 18,
    color: rgb(0.91, 0.94, 0.99),
    borderColor: rgb(0.76, 0.84, 0.98),
    borderWidth: 0.8,
  });
  page.drawText(safePresenter, {
    x: 49,
    y: SLIDE_HEIGHT - 47,
    size: 9.5,
    font: fonts.bold,
    color: COLOR_PRIMARY,
  });

  const titleLabel = toWinAnsiSafeText(
    continuation ? `${headerTitle || "Slide"} (cont.)` : headerTitle || "Slide",
  ).slice(0, 76);
  page.drawText(titleLabel, {
    x: 40 + badgeW + 12,
    y: SLIDE_HEIGHT - 48,
    size: 12,
    font: fonts.bold,
    color: COLOR_TEXT,
  });

  return page;
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)");
}

async function renderDocBlocksToSlides(params: {
  outPdf: PDFDocument;
  fonts: SlideFonts;
  docBlocks: DocBlock[];
  blockTitle: string;
  presenterName: string;
  annotations: BoardAnnotation[];
}): Promise<PDFPage[]> {
  const { outPdf, fonts, docBlocks, blockTitle, presenterName, annotations } = params;
  const pages: PDFPage[] = [];

  let page = createSlidePage(outPdf, fonts, blockTitle, presenterName, false);
  pages.push(page);
  let cursorY = CONTENT_TOP_Y;

  const ensureSpace = (neededHeight: number) => {
    if (cursorY - neededHeight < CONTENT_BOTTOM_Y) {
      page = createSlidePage(outPdf, fonts, blockTitle, presenterName, true);
      pages.push(page);
      cursorY = CONTENT_TOP_Y;
    }
  };

  for (const docBlock of docBlocks) {
    if (docBlock.type === "h1" || docBlock.type === "h2" || docBlock.type === "h3") {
      const size = docBlock.type === "h1" ? 20 : docBlock.type === "h2" ? 16 : 13.5;
      const lineHeight = size * 1.35;
      const lines = wrapTextLines(stripInlineMarkdown(docBlock.text), fonts.bold, size, CONTENT_WIDTH);
      ensureSpace(lines.length * lineHeight + 10);
      for (const line of lines) {
        ensureSpace(lineHeight);
        if (line) {
          page.drawText(line, {
            x: MARGIN_X,
            y: cursorY,
            size,
            font: fonts.bold,
            color: COLOR_TEXT,
          });
        }
        cursorY -= lineHeight;
      }
      cursorY -= 6;
      continue;
    }

    if (docBlock.type === "paragraph") {
      const size = 12;
      const lineHeight = 17;
      const lines = wrapTextLines(stripInlineMarkdown(docBlock.text), fonts.regular, size, CONTENT_WIDTH);
      for (const line of lines) {
        ensureSpace(lineHeight);
        if (line) {
          page.drawText(line, {
            x: MARGIN_X,
            y: cursorY,
            size,
            font: fonts.regular,
            color: COLOR_TEXT,
          });
        }
        cursorY -= lineHeight;
      }
      cursorY -= 8;
      continue;
    }

    if (docBlock.type === "bullet_list" || docBlock.type === "numbered_list") {
      const size = 12;
      const lineHeight = 17;
      for (let idx = 0; idx < docBlock.items.length; idx += 1) {
        const prefix = docBlock.type === "bullet_list" ? "- " : `${idx + 1}. `;
        const lines = wrapTextLines(
          stripInlineMarkdown(docBlock.items[idx] ?? ""),
          fonts.regular,
          size,
          CONTENT_WIDTH - 24,
        );
        ensureSpace(Math.max(1, lines.length) * lineHeight);
        lines.forEach((line, lineIdx) => {
          ensureSpace(lineHeight);
          if (lineIdx === 0) {
            page.drawText(prefix, {
              x: MARGIN_X + 4,
              y: cursorY,
              size,
              font: fonts.bold,
              color: COLOR_PRIMARY,
            });
          }
          page.drawText(line, {
            x: MARGIN_X + 24,
            y: cursorY,
            size,
            font: fonts.regular,
            color: COLOR_TEXT,
          });
          cursorY -= lineHeight;
        });
      }
      cursorY -= 8;
      continue;
    }

    if (docBlock.type === "quote" || docBlock.type === "callout") {
      const isCallout = docBlock.type === "callout";
      const size = 11.5;
      const lineHeight = 16;
      const lines = wrapTextLines(
        stripInlineMarkdown(docBlock.text),
        fonts.regular,
        size,
        CONTENT_WIDTH - 32,
      );
      const boxHeight = Math.max(28, lines.length * lineHeight + 16);
      ensureSpace(boxHeight + 8);
      page.drawRectangle({
        x: MARGIN_X,
        y: cursorY - boxHeight + lineHeight,
        width: CONTENT_WIDTH,
        height: boxHeight,
        color: isCallout ? COLOR_CALLOUT_BG : COLOR_TABLE_STRIPE,
        borderColor: COLOR_BORDER,
        borderWidth: 0.8,
      });
      page.drawRectangle({
        x: MARGIN_X,
        y: cursorY - boxHeight + lineHeight,
        width: 4,
        height: boxHeight,
        color: isCallout ? COLOR_PRIMARY : COLOR_MUTED,
      });
      let textY = cursorY - 2;
      for (const line of lines) {
        if (line) {
          page.drawText(line, {
            x: MARGIN_X + 16,
            y: textY,
            size,
            font: fonts.regular,
            color: COLOR_TEXT,
          });
        }
        textY -= lineHeight;
      }
      cursorY -= boxHeight + 10;
      continue;
    }

    if (docBlock.type === "table") {
      const rows = docBlock.rows;
      if (rows.length === 0) continue;
      const colCount = Math.max(1, rows[0]?.length ?? 1);
      const colWidth = CONTENT_WIDTH / colCount;
      const fontSize = 10.5;
      const cellLineHeight = 13.5;

      const drawTableRow = (row: string[], isHeader: boolean, rowIndex: number) => {
        const wrappedCells = row.map((cell) =>
          wrapTextLines(stripInlineMarkdown(cell), isHeader ? fonts.bold : fonts.regular, fontSize, colWidth - 14),
        );
        const maxLines = Math.max(1, ...wrappedCells.map((c) => c.length));
        const rowHeight = Math.max(24, maxLines * cellLineHeight + 10);

        if (cursorY - rowHeight < CONTENT_BOTTOM_Y) {
          page = createSlidePage(outPdf, fonts, blockTitle, presenterName, true);
          pages.push(page);
          cursorY = CONTENT_TOP_Y;
          if (!isHeader && rows[0]) {
            drawTableRow(rows[0], true, 0);
          }
        }

        const topY = cursorY + 12;
        const bottomY = topY - rowHeight;
        page.drawRectangle({
          x: MARGIN_X,
          y: bottomY,
          width: CONTENT_WIDTH,
          height: rowHeight,
          color: isHeader
            ? COLOR_TABLE_HEADER
            : rowIndex % 2 === 1
              ? COLOR_TABLE_STRIPE
              : COLOR_CARD,
          borderColor: COLOR_BORDER,
          borderWidth: 0.75,
        });

        for (let c = 0; c < colCount; c += 1) {
          const cellX = MARGIN_X + c * colWidth;
          if (c > 0) {
            page.drawLine({
              start: { x: cellX, y: bottomY },
              end: { x: cellX, y: topY },
              thickness: 0.75,
              color: COLOR_BORDER,
            });
          }
          const cellLines = wrappedCells[c] ?? [];
          let lineY = topY - 15;
          for (const line of cellLines) {
            if (line) {
              page.drawText(line, {
                x: cellX + 7,
                y: lineY,
                size: fontSize,
                font: isHeader ? fonts.bold : fonts.regular,
                color: COLOR_TEXT,
              });
            }
            lineY -= cellLineHeight;
          }
        }
        cursorY = bottomY - 12;
      };

      rows.forEach((row, idx) => drawTableRow(row, idx === 0, idx));
      cursorY -= 8;
      continue;
    }

    if (docBlock.type === "image") {
      const label = toWinAnsiSafeText(`[Image: ${docBlock.alt || docBlock.src}]`);
      ensureSpace(26);
      page.drawText(label.slice(0, 96), {
        x: MARGIN_X,
        y: cursorY,
        size: 11,
        font: fonts.regular,
        color: COLOR_MUTED,
      });
      cursorY -= 24;
    }
  }

  for (const p of pages) {
    await applyAnnotationsToPage(outPdf, p, annotations);
  }
  return pages;
}

function htmlToDocBlocks(html: string): { title: string; blocks: DocBlock[] } {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");
  const blocks: DocBlock[] = [];
  const ignoredTags = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "IFRAME", "SVG"]);
  let seq = 1;
  const nextId = () => `html_blk_${seq++}`;

  const walk = (node: Node) => {
    if (node.nodeType !== 1) return;
    const el = node as Element;
    const tag = el.tagName.toUpperCase();
    if (ignoredTags.has(tag)) return;

    if (tag === "H1" || tag === "H2" || tag === "H3" || tag === "H4") {
      const text = (el.textContent ?? "").trim();
      if (text) {
        const type = tag === "H1" ? "h1" : tag === "H2" ? "h2" : "h3";
        blocks.push({ id: nextId(), type, text });
      }
      return;
    }

    if (tag === "P" || tag === "PRE") {
      const text = (el.textContent ?? "").trim();
      if (text) blocks.push({ id: nextId(), type: "paragraph", text });
      return;
    }

    if (tag === "BLOCKQUOTE") {
      const text = (el.textContent ?? "").trim();
      if (text) blocks.push({ id: nextId(), type: "quote", text });
      return;
    }

    if (tag === "UL" || tag === "OL") {
      const items = Array.from(el.children)
        .filter((child) => child.tagName.toUpperCase() === "LI")
        .map((li) => (li.textContent ?? "").trim())
        .filter(Boolean);
      if (items.length > 0) {
        blocks.push({
          id: nextId(),
          type: tag === "UL" ? "bullet_list" : "numbered_list",
          items,
        });
      }
      return;
    }

    if (tag === "TABLE") {
      const rows = Array.from(el.querySelectorAll("tr")).map((tr) =>
        Array.from(tr.querySelectorAll("th, td")).map((cell) => (cell.textContent ?? "").trim()),
      );
      const nonEmptyRows = rows.filter((r) => r.length > 0);
      if (nonEmptyRows.length > 0) {
        blocks.push({ id: nextId(), type: "table", rows: nonEmptyRows });
      }
      return;
    }

    if (el.children.length === 0) {
      const text = (el.textContent ?? "").trim();
      if (text) blocks.push({ id: nextId(), type: "paragraph", text });
      return;
    }

    for (const child of Array.from(el.children)) {
      walk(child);
    }
  };

  if (doc.body) {
    for (const child of Array.from(doc.body.children)) {
      walk(child);
    }
    if (blocks.length === 0) {
      const fallbackText = (doc.body.textContent ?? "").trim();
      if (fallbackText) {
        blocks.push({ id: nextId(), type: "paragraph", text: fallbackText });
      }
    }
  }

  return {
    title: doc.title?.trim() || "",
    blocks: blocks.length > 0 ? blocks : [{ id: nextId(), type: "paragraph", text: "(Empty HTML Card)" }],
  };
}

async function fetchAllowedBytes(url: string, kind: "image" | "pdf"): Promise<Uint8Array | null> {
  if (!isAllowedMediaUrl(url, kind)) return null;
  if (/^data:/i.test(url.trim())) {
    return decodeDataUrlBytes(url.trim());
  }
  const response = await fetch(url);
  if (!response.ok) return null;
  return new Uint8Array(await response.arrayBuffer());
}

async function rasterizeImageSlide(
  bytes: Uint8Array,
  mimeHint: string,
  title: string,
  annotations: BoardAnnotation[],
): Promise<Uint8Array | null> {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = SLIDE_WIDTH * HIDPI_SCALE;
  canvas.height = SLIDE_HEIGHT * HIDPI_SCALE;
  const ctx = canvas.getContext?.("2d");
  if (!ctx) return null;

  const blob = new Blob([new Uint8Array(bytes)], { type: mimeHint || "image/png" });
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Image decode failed"));
      img.src = objectUrl;
    });

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const padX = 64 * HIDPI_SCALE;
    const padTop = 76 * HIDPI_SCALE;
    const padBottom = 40 * HIDPI_SCALE;
    const availW = canvas.width - padX * 2;
    const availH = canvas.height - padTop - padBottom;
    const ratio = Math.min(availW / Math.max(1, img.width), availH / Math.max(1, img.height));
    const drawW = img.width * ratio;
    const drawH = img.height * ratio;
    const drawX = (canvas.width - drawW) / 2;
    const drawY = padTop + (availH - drawH) / 2;

    ctx.fillStyle = "#111827";
    ctx.font = `bold ${14 * HIDPI_SCALE}px system-ui, sans-serif`;
    ctx.fillText(title.slice(0, 80), 48 * HIDPI_SCALE, 46 * HIDPI_SCALE);
    ctx.drawImage(img, drawX, drawY, drawW, drawH);

    if (annotations.length > 0) {
      drawAnnotationsOnCanvas(ctx, annotations, canvas.width, canvas.height);
    }

    return await canvasToPngBytes(canvas);
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function renderPdfViaPdfJsToSlides(params: {
  outPdf: PDFDocument;
  fonts: SlideFonts;
  pdfBytes: Uint8Array;
  blockTitle: string;
  presenterName: string;
  annotations: BoardAnnotation[];
}): Promise<boolean> {
  const { outPdf, fonts, pdfBytes, blockTitle, presenterName, annotations } = params;
  if (typeof document === "undefined") return false;
  const probeCanvas = document.createElement("canvas");
  if (!probeCanvas.getContext?.("2d")) return false;

  try {
    const pdfjsLib = await loadPdfJs();
    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(pdfBytes) }).promise;
    for (let pageNum = 1; pageNum <= doc.numPages; pageNum += 1) {
      const pdfPage = await doc.getPage(pageNum);
      const baseViewport = pdfPage.getViewport({ scale: 1 });
      const targetW = SLIDE_WIDTH * HIDPI_SCALE;
      const targetH = SLIDE_HEIGHT * HIDPI_SCALE;
      const fitScale = Math.min(targetW / baseViewport.width, targetH / baseViewport.height);
      const viewport = pdfPage.getViewport({ scale: fitScale });

      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (!ctx) return false;

      ctx.fillStyle = "#0a0a0c";
      ctx.fillRect(0, 0, targetW, targetH);

      const pageCanvas = document.createElement("canvas");
      pageCanvas.width = Math.max(1, Math.round(viewport.width));
      pageCanvas.height = Math.max(1, Math.round(viewport.height));
      const pageCtx = pageCanvas.getContext("2d");
      if (!pageCtx) return false;
      await pdfPage.render({ canvas: pageCanvas, canvasContext: pageCtx, viewport }).promise;

      const offsetX = Math.round((targetW - pageCanvas.width) / 2);
      const offsetY = Math.round((targetH - pageCanvas.height) / 2);
      ctx.drawImage(pageCanvas, offsetX, offsetY);

      if (annotations.length > 0) {
        drawAnnotationsOnCanvas(ctx, annotations, targetW, targetH);
      }

      const pngBytes = await canvasToPngBytes(canvas);
      if (!pngBytes) return false;
      const embedded = await outPdf.embedPng(pngBytes);
      const slide = outPdf.addPage([SLIDE_WIDTH, SLIDE_HEIGHT]);
      slide.drawImage(embedded, {
        x: 0,
        y: 0,
        width: SLIDE_WIDTH,
        height: SLIDE_HEIGHT,
      });
    }
    return doc.numPages > 0;
  } catch {
    const fallbackSlide = createSlidePage(outPdf, fonts, blockTitle, presenterName, false);
    fallbackSlide.drawText("PDF deck could not be rasterized in this environment.", {
      x: MARGIN_X,
      y: SLIDE_HEIGHT / 2,
      size: 13,
      font: fonts.regular,
      color: COLOR_MUTED,
    });
    return false;
  }
}

async function renderPdfBlock(params: {
  outPdf: PDFDocument;
  fonts: SlideFonts;
  block: GenericBoardBlock;
  annotations: BoardAnnotation[];
}): Promise<void> {
  const { outPdf, fonts, block, annotations } = params;
  const fileSrc = (block.resolvedFileUrl || block.imageDataUrl || "").trim();

  if (!isAllowedMediaUrl(fileSrc, "pdf")) {
    const slide = createSlidePage(outPdf, fonts, block.title || "PDF Deck", block.presenter.name, false);
    slide.drawText("Skipped PDF attachment: invalid or unsupported URL scheme.", {
      x: MARGIN_X,
      y: SLIDE_HEIGHT / 2,
      size: 13,
      font: fonts.regular,
      color: COLOR_MUTED,
    });
    return;
  }

  let pdfBytes: Uint8Array | null;
  try {
    pdfBytes = await fetchAllowedBytes(fileSrc, "pdf");
  } catch {
    pdfBytes = null;
  }

  if (!pdfBytes || pdfBytes.byteLength === 0) {
    const slide = createSlidePage(outPdf, fonts, block.title || "PDF Deck", block.presenter.name, false);
    slide.drawText("Could not load PDF attachment.", {
      x: MARGIN_X,
      y: SLIDE_HEIGHT / 2,
      size: 13,
      font: fonts.regular,
      color: COLOR_MUTED,
    });
    return;
  }

  if (annotations.length > 0) {
    const rendered = await renderPdfViaPdfJsToSlides({
      outPdf,
      fonts,
      pdfBytes,
      blockTitle: block.title || "PDF Deck",
      presenterName: block.presenter.name,
      annotations,
    });
    if (rendered) return;
  }

  try {
    const srcDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
    const copiedPages = await outPdf.copyPages(srcDoc, srcDoc.getPageIndices());
    for (const copied of copiedPages) {
      outPdf.addPage(copied);
      if (annotations.length > 0) {
        await applyAnnotationsToPage(outPdf, copied, annotations);
      }
    }
    return;
  } catch {
    await renderPdfViaPdfJsToSlides({
      outPdf,
      fonts,
      pdfBytes,
      blockTitle: block.title || "PDF Deck",
      presenterName: block.presenter.name,
      annotations,
    });
  }
}

async function renderImageBlock(params: {
  outPdf: PDFDocument;
  fonts: SlideFonts;
  block: GenericBoardBlock;
  annotations: BoardAnnotation[];
}): Promise<void> {
  const { outPdf, fonts, block, annotations } = params;
  const fileSrc = (block.resolvedFileUrl || block.imageDataUrl || "").trim();
  const title = block.title || "Image";

  if (!isAllowedMediaUrl(fileSrc, "image")) {
    const slide = createSlidePage(outPdf, fonts, title, block.presenter.name, false);
    slide.drawText("Skipped image: unsupported or missing URL.", {
      x: MARGIN_X,
      y: SLIDE_HEIGHT / 2,
      size: 13,
      font: fonts.regular,
      color: COLOR_MUTED,
    });
    await applyAnnotationsToPage(outPdf, slide, annotations);
    return;
  }

  let bytes: Uint8Array | null;
  try {
    bytes = await fetchAllowedBytes(fileSrc, "image");
  } catch {
    bytes = null;
  }

  if (!bytes || bytes.byteLength === 0) {
    const slide = createSlidePage(outPdf, fonts, title, block.presenter.name, false);
    slide.drawText("Image could not be loaded for export.", {
      x: MARGIN_X,
      y: SLIDE_HEIGHT / 2,
      size: 13,
      font: fonts.regular,
      color: COLOR_MUTED,
    });
    await applyAnnotationsToPage(outPdf, slide, annotations);
    return;
  }

  const mime = block.fileMimeType || (fileSrc.startsWith("data:") ? fileSrc.slice(5, fileSrc.indexOf(";")) : "image/png");
  const rasterized = await rasterizeImageSlide(bytes, mime, title, annotations);
  if (rasterized) {
    try {
      const embedded = await outPdf.embedPng(rasterized);
      const slide = outPdf.addPage([SLIDE_WIDTH, SLIDE_HEIGHT]);
      slide.drawImage(embedded, { x: 0, y: 0, width: SLIDE_WIDTH, height: SLIDE_HEIGHT });
      return;
    } catch {
      // Fallback to direct embed below.
    }
  }

  const slide = createSlidePage(outPdf, fonts, title, block.presenter.name, false);
  let embeddedImage: Awaited<ReturnType<PDFDocument["embedPng"]>> | null;
  try {
    if (mime.includes("jpeg") || mime.includes("jpg") || fileSrc.toLowerCase().endsWith(".jpg") || fileSrc.toLowerCase().endsWith(".jpeg")) {
      embeddedImage = await outPdf.embedJpg(bytes);
    } else {
      embeddedImage = await outPdf.embedPng(bytes);
    }
  } catch {
    try {
      embeddedImage = await outPdf.embedJpg(bytes);
    } catch {
      embeddedImage = null;
    }
  }

  if (embeddedImage) {
    const maxW = CONTENT_WIDTH;
    const maxH = CONTENT_TOP_Y - CONTENT_BOTTOM_Y - (block.content ? 48 : 8);
    const scale = Math.min(maxW / embeddedImage.width, maxH / embeddedImage.height, 1);
    const drawW = embeddedImage.width * scale;
    const drawH = embeddedImage.height * scale;
    slide.drawImage(embeddedImage, {
      x: MARGIN_X + (CONTENT_WIDTH - drawW) / 2,
      y: CONTENT_BOTTOM_Y + (block.content ? 44 : 8) + (maxH - drawH) / 2,
      width: drawW,
      height: drawH,
    });
    if (block.content.trim()) {
      slide.drawText(toWinAnsiSafeText(block.content.trim()).slice(0, 110), {
        x: MARGIN_X,
        y: CONTENT_BOTTOM_Y + 10,
        size: 10.5,
        font: fonts.regular,
        color: COLOR_MUTED,
      });
    }
  } else {
    slide.drawText(toWinAnsiSafeText(`[Image: ${title}]`), {
      x: MARGIN_X,
      y: SLIDE_HEIGHT / 2,
      size: 13,
      font: fonts.regular,
      color: COLOR_MUTED,
    });
  }

  await applyAnnotationsToPage(outPdf, slide, annotations);
}

async function renderGoogleSlidesLinkBlock(params: {
  outPdf: PDFDocument;
  fonts: SlideFonts;
  block: GenericBoardBlock;
  slidesUrl: string;
  annotations: BoardAnnotation[];
}): Promise<void> {
  const { outPdf, fonts, block, slidesUrl, annotations } = params;
  const slide = createSlidePage(
    outPdf,
    fonts,
    block.title || "Google Slides",
    block.presenter.name,
    false,
  );

  slide.drawRectangle({
    x: MARGIN_X + 48,
    y: 150,
    width: CONTENT_WIDTH - 96,
    height: 220,
    color: COLOR_CALLOUT_BG,
    borderColor: rgb(0.75, 0.84, 0.98),
    borderWidth: 1.2,
  });

  slide.drawText("Google Slides Presentation", {
    x: MARGIN_X + 80,
    y: 315,
    size: 20,
    font: fonts.bold,
    color: COLOR_TEXT,
  });

  slide.drawText(toWinAnsiSafeText(block.title || "Linked Slide Deck").slice(0, 72), {
    x: MARGIN_X + 80,
    y: 280,
    size: 14,
    font: fonts.regular,
    color: COLOR_MUTED,
  });

  const wrappedUrl = wrapTextLines(slidesUrl, fonts.regular, 12, CONTENT_WIDTH - 160);
  let urlY = 235;
  for (const line of wrappedUrl) {
    slide.drawText(line, {
      x: MARGIN_X + 80,
      y: urlY,
      size: 12,
      font: fonts.bold,
      color: COLOR_PRIMARY,
    });
    urlY -= 18;
  }

  slide.drawText("External embedded Google Slides deck linked from Interactive Screen.", {
    x: MARGIN_X + 80,
    y: 175,
    size: 10.5,
    font: fonts.regular,
    color: COLOR_MUTED,
  });

  await applyAnnotationsToPage(outPdf, slide, annotations);
}

/**
 * Renders all Interactive Screen blocks into a 16:9 presentation PDF byte buffer.
 */
export async function generateBoardPdfBytes({
  title,
  blocks,
}: {
  title?: string;
  blocks: GenericBoardBlock[];
}): Promise<{ bytes: Uint8Array; filename: string; pageCount: number }> {
  const outPdf = await PDFDocument.create();
  const regular = await outPdf.embedFont(StandardFonts.Helvetica);
  const bold = await outPdf.embedFont(StandardFonts.HelveticaBold);
  const fonts: SlideFonts = { regular, bold };
  const filename = sanitizePdfFilename(title);

  if (blocks.length === 0) {
    const emptySlide = createSlidePage(
      outPdf,
      fonts,
      title || "Interactive Screen",
      "Board",
      false,
    );
    emptySlide.drawText("No blocks on board yet.", {
      x: MARGIN_X,
      y: SLIDE_HEIGHT / 2,
      size: 14,
      font: regular,
      color: COLOR_MUTED,
    });
  } else {
    for (const block of blocks) {
      const annotations = parseBoardAnnotations(block.annotationsJson);
      if (isPdfBoardBlock(block)) {
        await renderPdfBlock({ outPdf, fonts, block, annotations });
        continue;
      }

      if (block.kind === "image") {
        await renderImageBlock({ outPdf, fonts, block, annotations });
        continue;
      }

      if (block.kind === "html") {
        const slidesUrl = extractGoogleSlidesUrl(block.content);
        if (slidesUrl) {
          await renderGoogleSlidesLinkBlock({
            outPdf,
            fonts,
            block,
            slidesUrl,
            annotations,
          });
          continue;
        }

        const parsedHtml = htmlToDocBlocks(block.content);
        await renderDocBlocksToSlides({
          outPdf,
          fonts,
          docBlocks: parsedHtml.blocks,
          blockTitle: block.title || parsedHtml.title || "HTML Card",
          presenterName: block.presenter.name,
          annotations,
        });
        continue;
      }

      const docBlocks = markdownToDocBlocks(block.content);
      await renderDocBlocksToSlides({
        outPdf,
        fonts,
        docBlocks,
        blockTitle: block.title || "Presented Idea",
        presenterName: block.presenter.name,
        annotations,
      });
    }
  }

  const pageCount = outPdf.getPageCount();
  const bytes = await outPdf.save();

  return { bytes, filename, pageCount };
}

/**
 * Exports all Interactive Screen blocks into a 16:9 presentation PDF and triggers a browser download.
 */
export async function exportBoardToPdf({
  title,
  blocks,
}: {
  title?: string;
  blocks: GenericBoardBlock[];
}): Promise<{ filename: string; pageCount: number }> {
  const { bytes, filename, pageCount } = await generateBoardPdfBytes({
    title,
    blocks,
  });
  triggerPdfDownload(bytes, filename);

  return { filename, pageCount };
}
