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
import { formatDocMoney } from "@/lib/doc-format.ts";

export { toWinAnsiSafeText, triggerPdfDownload };
import type {
  BrandKitData,
  BusinessDocPreviewData,
} from "@/components/business-document-preview.tsx";

export const A4_WIDTH_PT = 595.28;
export const A4_HEIGHT_PT = 841.89;

const MARGIN_X = 44;
const TOP_MARGIN = 46;
const BOTTOM_MARGIN = 48;
const CONTENT_WIDTH = A4_WIDTH_PT - MARGIN_X * 2;

const COLOR_DARK = rgb(0.06, 0.09, 0.16);
const COLOR_BODY = rgb(0.2, 0.25, 0.33);
const COLOR_MUTED = rgb(0.39, 0.45, 0.55);
const COLOR_LIGHT_MUTED = rgb(0.58, 0.64, 0.72);
const COLOR_BORDER = rgb(0.88, 0.9, 0.94);
const COLOR_SURFACE = rgb(0.97, 0.98, 0.99);
const COLOR_TABLE_HEADER = rgb(0.95, 0.96, 0.98);
const COLOR_DISCOUNT = rgb(0.02, 0.52, 0.35);
const COLOR_DEFAULT_ACCENT = rgb(0.15, 0.39, 0.92);
const COLOR_WHITE = rgb(1, 1, 1);

/** Sanitizes a raw document title into a safe `.pdf` download filename. */
export function sanitizePdfFilename(rawTitle?: string): string {
  return sharedSanitizePdfFilename(rawTitle, "document");
}

function hexToRgb(hex?: string, fallback: RGB = COLOR_DEFAULT_ACCENT): RGB {
  return sharedHexToRgb(hex, fallback);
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
  const width = font.widthOfTextAtSize(safe, size);
  page.drawText(safe, {
    x: rightX - width,
    y,
    size,
    font,
    color,
  });
}

function getDocumentHeading(doc: BusinessDocPreviewData): string {
  if (doc.headerTitle?.trim()) return doc.headerTitle.trim().toUpperCase();
  switch (doc.kind) {
    case "invoice":
      return "INVOICE";
    case "letter":
      return "OFFICIAL LETTER";
    case "proposal":
      return "PROPOSAL";
    default:
      return "OFFICIAL QUOTATION";
  }
}

/**
 * Generates an A4 PDF for a structured business document (quotation, invoice, letter, proposal).
 */
export async function generateBusinessDocumentPdf(
  doc: BusinessDocPreviewData,
  brandKit: BrandKitData,
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const accent = hexToRgb(brandKit.accentColor);

  let page = pdf.addPage([A4_WIDTH_PT, A4_HEIGHT_PT]);
  let cursorY = A4_HEIGHT_PT - TOP_MARGIN;

  const drawTopAccentBar = (targetPage: PDFPage) => {
    targetPage.drawRectangle({
      x: 0,
      y: A4_HEIGHT_PT - 6,
      width: A4_WIDTH_PT,
      height: 6,
      color: accent,
    });
  };

  drawTopAccentBar(page);

  const ensureSpace = (neededHeight: number): boolean => {
    if (cursorY - neededHeight >= BOTTOM_MARGIN) return false;
    page = pdf.addPage([A4_WIDTH_PT, A4_HEIGHT_PT]);
    drawTopAccentBar(page);
    cursorY = A4_HEIGHT_PT - TOP_MARGIN;
    return true;
  };

  // --- Letterhead ---
  const letterheadTopY = cursorY;
  const monogramSize = 38;
  const paperLogoUrl = brandKit.logoLightUrl || brandKit.logoUrl || brandKit.logoDarkUrl;
  let embeddedLogo = false;
  if (paperLogoUrl && /^https?:\/\//i.test(paperLogoUrl)) {
    try {
      const resp = await fetch(paperLogoUrl);
      if (resp.ok) {
        const contentType = (resp.headers.get("content-type") ?? "").toLowerCase();
        const bytes = new Uint8Array(await resp.arrayBuffer());
        const img = contentType.includes("png")
          ? await pdf.embedPng(bytes)
          : contentType.includes("jpeg") || contentType.includes("jpg")
            ? await pdf.embedJpg(bytes)
            : null;
        if (img) {
          page.drawImage(img, {
            x: MARGIN_X,
            y: letterheadTopY - monogramSize,
            width: monogramSize,
            height: monogramSize,
          });
          embeddedLogo = true;
        }
      }
    } catch {
      // Fall back to monogram box if logo cannot be fetched/embedded.
    }
  }

  if (!embeddedLogo) {
    page.drawRectangle({
      x: MARGIN_X,
      y: letterheadTopY - monogramSize,
      width: monogramSize,
      height: monogramSize,
      color: accent,
    });

    const initial = toWinAnsiSafeText(
      (brandKit.companyName || "C").trim().slice(0, 1).toUpperCase() || "C",
    );
    const initialW = bold.widthOfTextAtSize(initial, 16);
    page.drawText(initial, {
      x: MARGIN_X + (monogramSize - initialW) / 2,
      y: letterheadTopY - monogramSize / 2 - 5,
      size: 16,
      font: bold,
      color: COLOR_WHITE,
    });
  }

  const companyX = MARGIN_X + monogramSize + 12;
  const companyMaxW = 270;
  let leftY = letterheadTopY - 12;

  const companyLines = wrapTextLines(
    brandKit.companyName || "Company",
    bold,
    14,
    companyMaxW,
  );
  for (const line of companyLines) {
    if (line) {
      page.drawText(line, {
        x: companyX,
        y: leftY,
        size: 14,
        font: bold,
        color: COLOR_DARK,
      });
    }
    leftY -= 16;
  }

  if (brandKit.tagline?.trim()) {
    const tagLines = wrapTextLines(brandKit.tagline, regular, 8.5, companyMaxW);
    for (const line of tagLines) {
      if (line) {
        page.drawText(line, {
          x: companyX,
          y: leftY,
          size: 8.5,
          font: regular,
          color: COLOR_MUTED,
        });
      }
      leftY -= 11;
    }
  }

  leftY -= 2;
  const metaParts: string[] = [];
  if (brandKit.address?.trim()) metaParts.push(brandKit.address.trim());
  const contactLine = [brandKit.phone, brandKit.email, brandKit.website]
    .filter((v): v is string => Boolean(v?.trim()))
    .join(" · ");
  if (contactLine) metaParts.push(contactLine);
  if (brandKit.taxId?.trim()) metaParts.push(`Tax ID / NPWP: ${brandKit.taxId.trim()}`);

  for (const rawMeta of metaParts) {
    const metaLines = wrapTextLines(rawMeta, regular, 8, companyMaxW);
    for (const line of metaLines) {
      if (line) {
        page.drawText(line, {
          x: companyX,
          y: leftY,
          size: 8,
          font: regular,
          color: COLOR_MUTED,
        });
      }
      leftY -= 10.5;
    }
  }

  // Right letterhead block
  const rightX = A4_WIDTH_PT - MARGIN_X;
  let rightY = letterheadTopY - 11;
  const heading = getDocumentHeading(doc);
  drawRightAlignedText(page, heading, rightX, rightY, bold, 10.5, accent);
  rightY -= 15;

  drawRightAlignedText(page, doc.docNumber || "-", rightX, rightY, bold, 10.5, COLOR_DARK);
  rightY -= 13;

  const dateText = doc.createdAt ? doc.createdAt.slice(0, 10) : "";
  if (dateText) {
    drawRightAlignedText(page, `Date: ${dateText}`, rightX, rightY, regular, 8.5, COLOR_MUTED);
    rightY -= 11.5;
  }
  if (doc.validUntil?.trim() && doc.kind !== "letter") {
    drawRightAlignedText(
      page,
      `Valid Until: ${doc.validUntil.trim()}`,
      rightX,
      rightY,
      regular,
      8.5,
      COLOR_MUTED,
    );
    rightY -= 11.5;
  }

  const dividerY = Math.min(leftY, rightY, letterheadTopY - monogramSize) - 10;
  page.drawLine({
    start: { x: MARGIN_X, y: dividerY },
    end: { x: rightX, y: dividerY },
    thickness: 1.5,
    color: accent,
  });

  cursorY = dividerY - 18;

  // --- Prepared For & Subject Box ---
  const boxHalfW = (CONTENT_WIDTH - 24) / 2;
  const recipientLines = [
    ...wrapTextLines(doc.customerName || "-", bold, 10, boxHalfW),
    ...(doc.customerCompany?.trim()
      ? wrapTextLines(doc.customerCompany, regular, 8.5, boxHalfW)
      : []),
    ...(doc.customerPhone?.trim()
      ? wrapTextLines(doc.customerPhone, regular, 8.5, boxHalfW)
      : []),
    ...(doc.customerEmail?.trim()
      ? wrapTextLines(doc.customerEmail, regular, 8.5, boxHalfW)
      : []),
  ].filter((l) => l.length > 0);

  const subjectLines = wrapTextLines(doc.title || "-", bold, 10, boxHalfW).filter(
    (l) => l.length > 0,
  );

  const leftBoxHeight = 14 + recipientLines.length * 12;
  const rightBoxHeight = 14 + subjectLines.length * 13;
  const infoBoxHeight = Math.max(54, Math.max(leftBoxHeight, rightBoxHeight) + 20);

  ensureSpace(infoBoxHeight + 12);

  page.drawRectangle({
    x: MARGIN_X,
    y: cursorY - infoBoxHeight,
    width: CONTENT_WIDTH,
    height: infoBoxHeight,
    color: COLOR_SURFACE,
    borderColor: COLOR_BORDER,
    borderWidth: 0.75,
  });

  let infoLeftY = cursorY - 16;
  page.drawText("PREPARED FOR", {
    x: MARGIN_X + 14,
    y: infoLeftY,
    size: 7.5,
    font: bold,
    color: COLOR_MUTED,
  });
  infoLeftY -= 13;
  recipientLines.forEach((line, idx) => {
    page.drawText(line, {
      x: MARGIN_X + 14,
      y: infoLeftY,
      size: idx === 0 ? 10 : 8.5,
      font: idx === 0 ? bold : regular,
      color: idx === 0 ? COLOR_DARK : COLOR_BODY,
    });
    infoLeftY -= idx === 0 ? 13 : 11.5;
  });

  let infoRightY = cursorY - 16;
  drawRightAlignedText(page, "SUBJECT", rightX - 14, infoRightY, bold, 7.5, COLOR_MUTED);
  infoRightY -= 13;
  for (const line of subjectLines) {
    drawRightAlignedText(page, line, rightX - 14, infoRightY, bold, 9.5, COLOR_DARK);
    infoRightY -= 13;
  }

  cursorY -= infoBoxHeight + 18;

  // --- Intro Text & Body Text ---
  const renderParagraphBlock = (text: string, color: RGB) => {
    const lines = wrapTextLines(text, regular, 9.5, CONTENT_WIDTH);
    const lineHeight = 13.5;
    for (const line of lines) {
      ensureSpace(lineHeight);
      if (line) {
        page.drawText(line, {
          x: MARGIN_X,
          y: cursorY,
          size: 9.5,
          font: regular,
          color,
        });
      }
      cursorY -= lineHeight;
    }
    cursorY -= 8;
  };

  if (doc.introText?.trim()) {
    renderParagraphBlock(doc.introText, COLOR_BODY);
  }
  if (doc.bodyText?.trim()) {
    renderParagraphBlock(doc.bodyText, COLOR_DARK);
  }

  // --- Line Items Table & Totals ---
  if (doc.items.length > 0 && doc.kind !== "letter") {
    const colItemX = MARGIN_X + 10;
    const colItemW = 240;
    const colQtyRightX = MARGIN_X + 318;
    const colUnitRightX = MARGIN_X + 414;
    const colAmountRightX = rightX - 10;
    const headerHeight = 24;

    const drawTableHeader = () => {
      ensureSpace(headerHeight + 22);
      page.drawRectangle({
        x: MARGIN_X,
        y: cursorY - headerHeight,
        width: CONTENT_WIDTH,
        height: headerHeight,
        color: COLOR_TABLE_HEADER,
        borderColor: COLOR_BORDER,
        borderWidth: 0.75,
      });
      const labelY = cursorY - 15.5;
      page.drawText("ITEM / DESCRIPTION", {
        x: colItemX,
        y: labelY,
        size: 8,
        font: bold,
        color: COLOR_MUTED,
      });
      drawRightAlignedText(page, "QTY", colQtyRightX, labelY, bold, 8, COLOR_MUTED);
      drawRightAlignedText(page, "UNIT PRICE", colUnitRightX, labelY, bold, 8, COLOR_MUTED);
      drawRightAlignedText(page, "AMOUNT", colAmountRightX, labelY, bold, 8, COLOR_MUTED);
      cursorY -= headerHeight;
    };

    drawTableHeader();

    for (const item of doc.items) {
      const nameLines = wrapTextLines(item.name || "-", bold, 9, colItemW).filter(
        (l) => l.length > 0,
      );
      const safeNameLines = nameLines.length > 0 ? nameLines : ["-"];
      const rowHeight = Math.max(24, safeNameLines.length * 12 + 12);

      if (ensureSpace(rowHeight)) {
        drawTableHeader();
      }

      page.drawRectangle({
        x: MARGIN_X,
        y: cursorY - rowHeight,
        width: CONTENT_WIDTH,
        height: rowHeight,
        color: COLOR_WHITE,
        borderColor: COLOR_BORDER,
        borderWidth: 0.5,
      });

      let textY = cursorY - 15;
      for (const nameLine of safeNameLines) {
        page.drawText(nameLine, {
          x: colItemX,
          y: textY,
          size: 9,
          font: bold,
          color: COLOR_DARK,
        });
        textY -= 12;
      }

      const numY = cursorY - 15;
      const qtyLabel = `${item.qty}${item.unit ? ` ${item.unit}` : ""}`;
      drawRightAlignedText(page, qtyLabel, colQtyRightX, numY, regular, 9, COLOR_BODY);
      drawRightAlignedText(
        page,
        formatDocMoney(item.unitPrice, doc.currency),
        colUnitRightX,
        numY,
        regular,
        9,
        COLOR_BODY,
      );
      drawRightAlignedText(
        page,
        formatDocMoney(item.total, doc.currency),
        colAmountRightX,
        numY,
        bold,
        9,
        COLOR_DARK,
      );

      cursorY -= rowHeight;
    }

    // Totals summary box
    const summaryRows: {
      label: string;
      value: string;
      color: RGB;
      isTotal?: boolean;
    }[] = [
      {
        label: "Subtotal",
        value: formatDocMoney(doc.subtotal, doc.currency),
        color: COLOR_BODY,
      },
    ];
    if (doc.discount > 0) {
      summaryRows.push({
        label: "Discount",
        value: `-${formatDocMoney(doc.discount, doc.currency)}`,
        color: COLOR_DISCOUNT,
      });
    }
    summaryRows.push({
      label: `Tax (${doc.taxRate}%)`,
      value: formatDocMoney(doc.taxAmount, doc.currency),
      color: COLOR_BODY,
    });
    summaryRows.push({
      label: "Total",
      value: formatDocMoney(doc.total, doc.currency),
      color: accent,
      isTotal: true,
    });

    const totalsBoxHeight = summaryRows.length * 16 + 18;
    ensureSpace(totalsBoxHeight + 12);

    page.drawRectangle({
      x: MARGIN_X,
      y: cursorY - totalsBoxHeight,
      width: CONTENT_WIDTH,
      height: totalsBoxHeight,
      color: COLOR_SURFACE,
      borderColor: COLOR_BORDER,
      borderWidth: 0.75,
    });

    const totalsLabelX = rightX - 210;
    let sumY = cursorY - 15;
    for (const row of summaryRows) {
      if (row.isTotal) {
        page.drawLine({
          start: { x: totalsLabelX, y: sumY + 11 },
          end: { x: colAmountRightX, y: sumY + 11 },
          thickness: 0.75,
          color: COLOR_BORDER,
        });
        sumY -= 3;
      }
      const font = row.isTotal ? bold : regular;
      const size = row.isTotal ? 10.5 : 9;
      page.drawText(toWinAnsiSafeText(row.label), {
        x: totalsLabelX,
        y: sumY,
        size,
        font,
        color: row.color,
      });
      drawRightAlignedText(page, row.value, colAmountRightX, sumY, font, size, row.color);
      sumY -= 16;
    }

    cursorY -= totalsBoxHeight + 20;
  }

  // --- Terms, Bank Details & Signature ---
  const leftColW = CONTENT_WIDTH * 0.56;
  const termsLines = doc.termsText?.trim()
    ? wrapTextLines(doc.termsText, regular, 8.5, leftColW)
    : [];
  const bankLines = brandKit.bankDetails?.trim()
    ? wrapTextLines(brandKit.bankDetails, regular, 8.5, leftColW)
    : [];

  const leftFooterHeight =
    (termsLines.length > 0 ? 14 + termsLines.length * 11.5 + 10 : 0) +
    (bankLines.length > 0 ? 14 + bankLines.length * 11.5 : 0);
  const sigHeight = 70;
  const bottomBlockHeight = Math.max(sigHeight, leftFooterHeight) + 28;

  ensureSpace(bottomBlockHeight);

  page.drawLine({
    start: { x: MARGIN_X, y: cursorY },
    end: { x: rightX, y: cursorY },
    thickness: 0.75,
    color: COLOR_BORDER,
  });
  cursorY -= 16;

  const blockStartY = cursorY;
  let termsY = blockStartY;

  if (termsLines.length > 0) {
    page.drawText("Terms & Conditions", {
      x: MARGIN_X,
      y: termsY,
      size: 8.5,
      font: bold,
      color: COLOR_DARK,
    });
    termsY -= 12;
    for (const line of termsLines) {
      if (line) {
        page.drawText(line, {
          x: MARGIN_X,
          y: termsY,
          size: 8.5,
          font: regular,
          color: COLOR_MUTED,
        });
      }
      termsY -= 11.5;
    }
    termsY -= 8;
  }

  if (bankLines.length > 0) {
    page.drawText("Payment / Bank Details", {
      x: MARGIN_X,
      y: termsY,
      size: 8.5,
      font: bold,
      color: COLOR_DARK,
    });
    termsY -= 12;
    for (const line of bankLines) {
      if (line) {
        page.drawText(line, {
          x: MARGIN_X,
          y: termsY,
          size: 8.5,
          font: regular,
          color: COLOR_MUTED,
        });
      }
      termsY -= 11.5;
    }
  }

  // Signature block on right
  const sigLineY = blockStartY - 42;
  const sigLineLeftX = rightX - 150;
  page.drawLine({
    start: { x: sigLineLeftX, y: sigLineY },
    end: { x: rightX, y: sigLineY },
    thickness: 0.75,
    color: COLOR_MUTED,
  });

  const sigName = brandKit.signatureName?.trim() || brandKit.companyName || "Authorized";
  drawRightAlignedText(page, sigName, rightX, sigLineY - 13, bold, 9, COLOR_DARK);
  if (brandKit.signatureTitle?.trim()) {
    drawRightAlignedText(
      page,
      brandKit.signatureTitle.trim(),
      rightX,
      sigLineY - 24,
      regular,
      8,
      COLOR_MUTED,
    );
  }

  // Footer note
  if (doc.footerNote?.trim()) {
    const footerLines = wrapTextLines(doc.footerNote.trim(), regular, 8, CONTENT_WIDTH).filter(
      (l) => l.length > 0,
    );
    let footerY = Math.max(24, Math.min(termsY, sigLineY - 40) - 16);
    if (footerY < 24) {
      page = pdf.addPage([A4_WIDTH_PT, A4_HEIGHT_PT]);
      drawTopAccentBar(page);
      footerY = A4_HEIGHT_PT - TOP_MARGIN;
    }
    page.drawLine({
      start: { x: MARGIN_X, y: footerY + 12 },
      end: { x: rightX, y: footerY + 12 },
      thickness: 0.5,
      color: COLOR_BORDER,
    });
    for (const line of footerLines) {
      const w = regular.widthOfTextAtSize(line, 8);
      page.drawText(line, {
        x: MARGIN_X + (CONTENT_WIDTH - w) / 2,
        y: footerY,
        size: 8,
        font: regular,
        color: COLOR_LIGHT_MUTED,
      });
      footerY -= 10.5;
    }
  }

  return await pdf.save();
}

/**
 * Generates an A4 PDF for text, markdown, or extracted document content.
 */
export async function generateTextDocumentPdf(doc: {
  title: string;
  subtitle?: string;
  summary?: string;
  body: string;
}): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const marginX = 48;
  const topY = A4_HEIGHT_PT - 50;
  const bottomY = 48;
  const maxWidth = A4_WIDTH_PT - marginX * 2;

  let page = pdf.addPage([A4_WIDTH_PT, A4_HEIGHT_PT]);
  let cursorY = topY;

  const ensureSpace = (neededHeight: number) => {
    if (cursorY - neededHeight < bottomY) {
      page = pdf.addPage([A4_WIDTH_PT, A4_HEIGHT_PT]);
      cursorY = topY;
    }
  };

  // Title
  const titleLines = wrapTextLines(doc.title || "Document", bold, 16, maxWidth).filter(
    (l) => l.length > 0,
  );
  for (const line of titleLines) {
    ensureSpace(22);
    page.drawText(line, {
      x: marginX,
      y: cursorY,
      size: 16,
      font: bold,
      color: COLOR_DARK,
    });
    cursorY -= 21;
  }

  // Subtitle
  if (doc.subtitle?.trim()) {
    const subLines = wrapTextLines(doc.subtitle.trim(), regular, 9.5, maxWidth).filter(
      (l) => l.length > 0,
    );
    cursorY -= 2;
    for (const line of subLines) {
      ensureSpace(14);
      page.drawText(line, {
        x: marginX,
        y: cursorY,
        size: 9.5,
        font: regular,
        color: COLOR_MUTED,
      });
      cursorY -= 13;
    }
  }

  cursorY -= 6;
  page.drawLine({
    start: { x: marginX, y: cursorY },
    end: { x: A4_WIDTH_PT - marginX, y: cursorY },
    thickness: 1,
    color: COLOR_BORDER,
  });
  cursorY -= 18;

  // Optional Summary Box
  if (doc.summary?.trim()) {
    const summaryLines = wrapTextLines(doc.summary.trim(), regular, 9.5, maxWidth - 28);
    const boxLineHeight = 13.5;
    const boxHeight = Math.max(42, 26 + summaryLines.length * boxLineHeight);
    if (boxHeight < A4_HEIGHT_PT - topY - bottomY + 300) {
      ensureSpace(boxHeight + 12);
      page.drawRectangle({
        x: marginX,
        y: cursorY - boxHeight,
        width: maxWidth,
        height: boxHeight,
        color: COLOR_SURFACE,
        borderColor: COLOR_BORDER,
        borderWidth: 0.75,
      });
      page.drawRectangle({
        x: marginX,
        y: cursorY - boxHeight,
        width: 3,
        height: boxHeight,
        color: COLOR_DEFAULT_ACCENT,
      });
      page.drawText("Summary", {
        x: marginX + 14,
        y: cursorY - 15,
        size: 9,
        font: bold,
        color: COLOR_DARK,
      });
      let sumY = cursorY - 30;
      for (const line of summaryLines) {
        if (line) {
          page.drawText(line, {
            x: marginX + 14,
            y: sumY,
            size: 9.5,
            font: regular,
            color: COLOR_BODY,
          });
        }
        sumY -= boxLineHeight;
      }
      cursorY -= boxHeight + 18;
    }
  }

  // Body Text
  const bodyLines = wrapTextLines(doc.body || "", regular, 10, maxWidth);
  const bodyLineHeight = 14.5;
  for (const line of bodyLines) {
    ensureSpace(bodyLineHeight);
    if (line) {
      page.drawText(line, {
        x: marginX,
        y: cursorY,
        size: 10,
        font: regular,
        color: COLOR_DARK,
      });
    }
    cursorY -= bodyLineHeight;
  }

  return await pdf.save();
}
