import { formatPdfLoadError, loadPdfJs } from "./pdfjs-loader.ts";
import type { DocTemplateKind } from "./document-studio-engine.ts";

export const MAX_DOC_REF_IMAGE_BYTES = 15 * 1024 * 1024;
export const MAX_DOC_REF_PDF_BYTES = 20 * 1024 * 1024;
const MAX_PREVIEW_EDGE_PX = 1400;

const ALLOWED_IMAGE_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

export type ScannedDocumentReference = {
  imageDataUrl: string;
  sourceKind: "image" | "pdf";
  fileName: string;
  pageCount: number;
  width: number;
  height: number;
};

export function validateReferenceFile(file: {
  name: string;
  type: string;
  size: number;
}): { kind: "image" | "pdf" } {
  const mime = (file.type || "").toLowerCase().trim();
  const lowerName = (file.name || "").toLowerCase().trim();

  if (mime === "image/svg+xml" || lowerName.endsWith(".svg")) {
    throw new Error(
      "SVG files aren't supported here. Please upload a PNG, JPG, WebP image, or a PDF.",
    );
  }

  const isPdf = mime === "application/pdf" || lowerName.endsWith(".pdf");
  if (isPdf) {
    if (file.size <= 0) {
      throw new Error("That PDF file looks empty. Please choose another file.");
    }
    if (file.size > MAX_DOC_REF_PDF_BYTES) {
      throw new Error("Please choose a PDF smaller than 20 MB.");
    }
    return { kind: "pdf" };
  }

  const isImageByExt = /\.(png|jpe?g|webp)$/i.test(lowerName);
  if (ALLOWED_IMAGE_MIME.has(mime) || (!mime && isImageByExt)) {
    if (file.size <= 0) {
      throw new Error("That image file looks empty. Please choose another file.");
    }
    if (file.size > MAX_DOC_REF_IMAGE_BYTES) {
      throw new Error("Please choose an image smaller than 15 MB.");
    }
    return { kind: "image" };
  }

  throw new Error(
    "Please upload a PNG, JPG, WebP image, or a PDF document.",
  );
}

function fitCanvasSize(width: number, height: number): {
  width: number;
  height: number;
} {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const longest = Math.max(safeW, safeH);
  if (longest <= MAX_PREVIEW_EDGE_PX) {
    return { width: safeW, height: safeH };
  }
  const scale = MAX_PREVIEW_EDGE_PX / longest;
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
  };
}

function exportCanvasDataUrl(canvas: HTMLCanvasElement): string {
  const jpeg = canvas.toDataURL("image/jpeg", 0.88);
  if (jpeg.length <= 1_600_000) return jpeg;
  return canvas.toDataURL("image/jpeg", 0.72);
}

async function scanImageFile(file: File): Promise<ScannedDocumentReference> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(new Error(`Could not read "${file.name}". Please try another image.`));
      el.src = objectUrl;
    });
    const target = fitCanvasSize(img.naturalWidth || 1000, img.naturalHeight || 1414);
    const canvas = document.createElement("canvas");
    canvas.width = target.width;
    canvas.height = target.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Your browser could not prepare that image for scanning.");
    }
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, target.width, target.height);
    ctx.drawImage(img, 0, 0, target.width, target.height);

    return {
      imageDataUrl: exportCanvasDataUrl(canvas),
      sourceKind: "image",
      fileName: file.name,
      pageCount: 1,
      width: target.width,
      height: target.height,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function scanPdfFirstPage(file: File): Promise<ScannedDocumentReference> {
  let pdfDoc: { destroy?: () => Promise<void> | void; cleanup?: () => Promise<void> | void } | null = null;

  try {
    const pdfjsLib = await loadPdfJs();
    const bytes = new Uint8Array(await file.arrayBuffer());
    const loadingTask = pdfjsLib.getDocument({ data: bytes });
    const loadedDoc = await loadingTask.promise;
    pdfDoc = loadedDoc;
    const page = await loadedDoc.getPage(1);
    const baseViewport = page.getViewport({ scale: 1 });
    const longest = Math.max(baseViewport.width, baseViewport.height, 1);
    const targetScale = Math.min(2.2, Math.max(1.0, MAX_PREVIEW_EDGE_PX / longest));
    const viewport = page.getViewport({ scale: targetScale });

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Your browser could not render that PDF page.");
    }
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, canvas, viewport }).promise;

    return {
      imageDataUrl: exportCanvasDataUrl(canvas),
      sourceKind: "pdf",
      fileName: file.name,
      pageCount: loadedDoc.numPages || 1,
      width: canvas.width,
      height: canvas.height,
    };
  } catch (err) {
    throw formatPdfLoadError(err, file.name);
  } finally {
    if (pdfDoc?.destroy) {
      try {
        await pdfDoc.destroy();
      } catch {
        // Best-effort PDF cleanup.
      }
    }
  }
}

export async function scanDocumentReferenceFile(
  file: File,
): Promise<ScannedDocumentReference> {
  const { kind } = validateReferenceFile(file);
  if (kind === "pdf") {
    return scanPdfFirstPage(file);
  }
  return scanImageFile(file);
}

export function buildMatchDocumentStylePrompt(opts: {
  templateName: string;
  kind: DocTemplateKind;
  sourceKind: "image" | "pdf";
  fileName: string;
  extraNotes?: string;
  isNewDraft?: boolean;
}): string {
  const kindLabel =
    opts.kind === "invoice"
      ? "invoice"
      : opts.kind === "proposal"
        ? "proposal"
        : opts.kind === "letter"
          ? "official letter"
          : "quotation";
  const sourceLabel = opts.sourceKind === "pdf" ? "PDF page" : "reference image";
  const noteText = opts.extraNotes?.trim();

  const lines = [
    `Match the exact visual design of this uploaded ${sourceLabel} ("${opts.fileName}") inside my ${opts.isNewDraft ? "new" : "open"} A4 ${kindLabel} template "${opts.templateName}".`,
    `COPY ALL SOURCE VISUALS & GRAPHIC ELEMENTS (OVERRIDE MY BRAND KIT COLORS):
- Faithfully recreate EVERY graphic page element in the reference: curved or angled header/footer banners, SVG waves, diagonal stripes, full-height colored sidebars, rounded pill badges, contact icons, subtle background watermarks, borders, dividers, shadows, card framing, table header/row styling, margins, and alignment — using clean CSS + safe inline \`<svg>\` (never scripts, external URLs, or \`foreignObject\`).
- Copy the source document's exact color palette — backgrounds, headers, banners, waves, stripes, pills/badges, table headers, borders, and text colors — overriding my Brand Kit colors! Set \`:root { --doc-accent: <exact primary hex from source>; }\` and pass \`applyBrandColors: false\`.
- Copy the source document's font family style (include matching Google Fonts in \`googleFonts\`, e.g. serif vs sans-serif vs display), font sizes, weights, line heights, and letter spacing as closely as possible.`,
    `FLEXIBLE ITEMS TABLE & SEPARATE TOTALS (NO DUPLICATE TOTALS!):
- Build the line-items table with \`{{#items}}<tr>...</tr>{{/items}}\` matching the reference's EXACT column order, pill/rounded headers, alternating rounded rows, zebra stripes, or minimalist hairlines.
- Use item-row slots inside \`{{#items}}...{{/items}}\`: \`{{itemNumber}}\`, \`{{itemIndex}}\`, \`{{itemName}}\`, \`{{itemUnit}}\`, \`{{itemQty}}\`, \`{{itemUnitPrice}}\`, \`{{itemTotal}}\`.
- Render separate styled Totals below the table using \`{{subtotal}}\`, \`{{discount}}\`, \`{{taxRate}}\`, \`{{taxAmount}}\`, and \`{{total}}\` (matching the reference's pill/bar/card styling).
- STRICTLY NEVER mix \`{{itemsTable}}\` with separate totals — pick \`{{#items}}...{{/items}}\` + separate totals so items and totals are never duplicated!`,
    `DO NOT COPY THE SOURCE TEXT OR IDENTITY:
- Do NOT reuse the source company's name, logo, tagline, address, phone, email, tax ID, bank account, customer details, line items, prices, or sample wording.
- Replace ALL text and data positions with our Smart Fill-In Slots: \`{{companyLogo}}\`, \`{{companyName}}\`, \`{{companyTagline}}\`, \`{{companyAddress}}\`, \`{{companyPhone}}\`, \`{{companyEmail}}\`, \`{{companyWebsite}}\`, \`{{companyTaxId}}\`, \`{{docHeading}}\`, \`{{docNumber}}\`, \`{{issueDate}}\`, \`{{validUntil}}\`, \`{{customerName}}\`, \`{{customerCompany}}\`, \`{{customerPhone}}\`, \`{{customerEmail}}\`, \`{{introText}}\`, \`{{bodyText}}\`, \`{{bankBlock}}\`, \`{{termsText}}\`, \`{{signatureBlock}}\`, \`{{footerNote}}\`.`,
    `Push the complete print-safe A4 HTML & CSS (\`@page { size: A4 portrait; margin: 0; }\`, \`print-color-adjust: exact\`, \`@media print\`, \`break-inside: avoid\`) straight to the live draft via \`design_document_template\`. Keep it as an unsaved draft so I can review before publishing to Company Vault.`,
  ];

  if (noteText) {
    lines.push(`Additional direction from me: ${noteText}`);
  }

  return lines.join("\n\n");
}
