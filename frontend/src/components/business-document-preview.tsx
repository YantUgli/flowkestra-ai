import { useMemo, useState } from "react";
import { useAction } from "convex/react";
import { Printer } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Button } from "@/components/ui/button.tsx";
import { formatDocMoney } from "@/lib/doc-format.ts";
import { Badge } from "@/components/ui/badge.tsx";
import {
  A4_SHEET_HEIGHT_PX,
  A4_SHEET_WIDTH_PX,
} from "@/lib/document-preview-zoom.ts";
import {
  buildDocumentIframeSrcDoc,
  printDocumentHtmlAsPdf,
  type DocSampleMergeEntry,
} from "@/lib/document-studio-engine.ts";
import { UnifiedDocumentPreviewModal } from "@/components/unified-document-preview.tsx";

export type BrandKitData = {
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

export type BusinessDocPreviewData = {
  docNumber: string;
  kind: "quotation" | "invoice" | "letter" | "proposal";
  title: string;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  customerCompany?: string;
  items: { name: string; qty: number; unitPrice: number; total: number; unit?: string }[];
  bodyText?: string;
  currency: string;
  subtotal: number;
  discount: number;
  taxRate: number;
  taxAmount: number;
  total: number;
  validUntil?: string;
  status: string;
  createdAt: string;
  introText?: string;
  termsText?: string;
  footerNote?: string;
  headerTitle?: string;
  publishedHtml?: string;
  publishedCss?: string;
  publishedGoogleFonts?: string[];
  /** Optional preview-only custom merge values (used in Studio / Vault sample preview) */
  sampleMergeValues?: DocSampleMergeEntry[];
  /** Optional override for Studio draft preview without modifying real doc rendering */
  forceClassic?: boolean;
};

function decodeBase64ToBytes(base64: string): Uint8Array {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function VisualDocumentPreviewDialog({
  open,
  onOpenChange,
  brandKit,
  doc,
  workspaceId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  brandKit: BrandKitData;
  doc: BusinessDocPreviewData;
  workspaceId?: Id<"workspaces">;
}) {
  const [downloading, setDownloading] = useState(false);
  const [printingHtml, setPrintingHtml] = useState(false);
  const exportVisualPdf = useAction(api.browser_actions.exportVisualDocumentPdf);

  const publishedHtml = doc.publishedHtml ?? "";

  const visualSrcDoc = useMemo(
    () =>
      buildDocumentIframeSrcDoc({
        title: `${doc.docNumber} — ${doc.title}`,
        html: publishedHtml,
        css: doc.publishedCss ?? "",
        googleFonts: doc.publishedGoogleFonts,
        doc,
        brandKit,
        customValues: doc.sampleMergeValues,
        mode: "preview",
        showMissingPlaceholders: false,
      }),
    [doc, publishedHtml, brandKit],
  );

  const printSrcDoc = useMemo(
    () =>
      buildDocumentIframeSrcDoc({
        title: `${doc.docNumber} — ${doc.title}`,
        html: publishedHtml,
        css: doc.publishedCss ?? "",
        googleFonts: doc.publishedGoogleFonts,
        doc,
        brandKit,
        customValues: doc.sampleMergeValues,
        mode: "print",
        showMissingPlaceholders: false,
      }),
    [doc, publishedHtml, brandKit],
  );

  const openPrintFallback = async (reason?: string) => {
    await printDocumentHtmlAsPdf({
      title: `${doc.docNumber} — ${doc.title}`,
      html: publishedHtml,
      css: doc.publishedCss ?? "",
      googleFonts: doc.publishedGoogleFonts,
      doc,
      brandKit,
      customValues: doc.sampleMergeValues,
    });
    toast.info(
      reason
        ? `${reason} Opened print preview — choose 'Save as PDF' (Margins: None, Background graphics: On).`
        : "Print window opened — choose 'Save as PDF' (Margins: None, Background graphics: On).",
    );
  };

  const handleDownloadExactPdf = async () => {
    setDownloading(true);
    try {
      const { sanitizePdfFilename, triggerPdfDownload } = await import(
        "@/lib/export-business-doc-pdf.ts"
      );
      if (workspaceId) {
        const res = await exportVisualPdf({
          workspaceId,
          title: `${doc.docNumber} — ${doc.title}`,
          fullHtml: printSrcDoc,
        });
        if (res.ok) {
          const bytes = decodeBase64ToBytes(res.pdfBase64);
          const filename = sanitizePdfFilename(`${doc.docNumber}-${doc.title}`);
          triggerPdfDownload(bytes, filename);
          toast.success(`Downloaded ${filename}`);
          return;
        }
        await openPrintFallback("Direct PDF renderer isn't available right now.");
        return;
      }
      await openPrintFallback();
    } catch (err) {
      try {
        await openPrintFallback("Direct PDF download hit an issue.");
      } catch {
        toast.error(err instanceof Error ? err.message : "Failed to export PDF");
      }
    } finally {
      setDownloading(false);
    }
  };

  const handlePrintExactHtml = async () => {
    setPrintingHtml(true);
    try {
      await openPrintFallback();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not open print preview");
    } finally {
      setPrintingHtml(false);
    }
  };

  return (
    <UnifiedDocumentPreviewModal
      open={open}
      onOpenChange={onOpenChange}
      title={`${doc.docNumber} — ${doc.title}`}
      resetKey={`${doc.docNumber}-${doc.createdAt}-visual`}
      badges={
        <Badge variant="outline" className="capitalize">
          {doc.status.replace(/_/g, " ")}
        </Badge>
      }
      banner={
        <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/30 px-5 py-2 text-[11px] text-muted-foreground">
          <span>
            <strong className="font-medium text-foreground">Download PDF</strong>{" "}
            saves the exact A4 preview shown below as a print-ready PDF.
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={printingHtml}
            onClick={() => void handlePrintExactHtml()}
            className="h-6 cursor-pointer gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
          >
            <Printer className="size-3" />
            <span>{printingHtml ? "Opening…" : "Print HTML layout"}</span>
          </Button>
        </div>
      }
      onDownloadPdf={handleDownloadExactPdf}
      downloading={downloading}
      contentWidthPx={A4_SHEET_WIDTH_PX}
      contentHeightPx={A4_SHEET_HEIGHT_PX}
      unscaled
    >
      <iframe
        sandbox=""
        title={`${doc.docNumber} — ${doc.title}`}
        srcDoc={visualSrcDoc}
        className="mx-auto block h-full min-h-[600px] w-full max-w-[794px] border-0 bg-white shadow-2xl ring-1 ring-black/10"
      />
    </UnifiedDocumentPreviewModal>
  );
}

export function BusinessDocumentPreviewDialog({
  open,
  onOpenChange,
  brandKit,
  doc,
  workspaceId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  brandKit: BrandKitData;
  doc: BusinessDocPreviewData | null;
  workspaceId?: Id<"workspaces">;
}) {
  const [downloading, setDownloading] = useState(false);

  const hasVisualDesign = Boolean(
    doc && !doc.forceClassic && doc.publishedHtml?.trim(),
  );

  if (!doc) return null;

  if (open && hasVisualDesign) {
    return (
      <VisualDocumentPreviewDialog
        open={open}
        onOpenChange={onOpenChange}
        brandKit={brandKit}
        doc={doc}
        workspaceId={workspaceId}
      />
    );
  }

  const accent = brandKit.accentColor || "#2563eb";
  const heading =
    doc.headerTitle ||
    (doc.kind === "invoice"
      ? "INVOICE"
      : doc.kind === "letter"
        ? "OFFICIAL LETTER"
        : doc.kind === "proposal"
          ? "PROPOSAL"
          : "OFFICIAL QUOTATION");

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      const {
        generateBusinessDocumentPdf,
        sanitizePdfFilename,
        triggerPdfDownload,
      } = await import("@/lib/export-business-doc-pdf.ts");
      const bytes = await generateBusinessDocumentPdf(doc, brandKit);
      const filename = sanitizePdfFilename(`${doc.docNumber}-${doc.title}`);
      triggerPdfDownload(bytes, filename);
      toast.success(`Downloaded ${filename}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate PDF");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <UnifiedDocumentPreviewModal
      open={open}
      onOpenChange={onOpenChange}
      title={`${doc.docNumber} — ${doc.title}`}
      resetKey={`${doc.docNumber}-${doc.createdAt}`}
      badges={
        <Badge variant="outline" className="capitalize">
          {doc.status.replace(/_/g, " ")}
        </Badge>
      }
      onDownloadPdf={handleDownloadPdf}
      downloading={downloading}
      contentWidthPx={A4_SHEET_WIDTH_PX}
      contentHeightPx={A4_SHEET_HEIGHT_PX}
    >
      {/* True A4 Sheet (210mm x 297mm = 794px x 1123px at 96 DPI) */}
      <div
        className="flex flex-col justify-between bg-white text-slate-900 shadow-2xl ring-1 ring-black/10"
        style={{
          width: `${A4_SHEET_WIDTH_PX}px`,
          minHeight: `${A4_SHEET_HEIGHT_PX}px`,
          padding: "56px 52px",
        }}
      >
        <div>
          {/* Letterhead */}
          <div
            className="flex items-start justify-between gap-6 border-b-2 pb-6"
            style={{ borderColor: accent }}
          >
            <div className="flex items-start gap-3.5">
              {brandKit.logoLightUrl || brandKit.logoUrl || brandKit.logoDarkUrl ? (
                <img
                  src={brandKit.logoLightUrl || brandKit.logoUrl || brandKit.logoDarkUrl}
                  alt={brandKit.companyName}
                  className="h-14 w-14 rounded-md object-contain"
                />
              ) : (
                <div
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md text-xl font-bold text-white"
                  style={{ backgroundColor: accent }}
                >
                  {(brandKit.companyName || "C").slice(0, 1).toUpperCase()}
                </div>
              )}
              <div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900">
                  {brandKit.companyName}
                </h2>
                {brandKit.tagline && (
                  <p className="text-xs text-slate-500">{brandKit.tagline}</p>
                )}
                <div className="mt-1.5 space-y-0.5 text-[11px] text-slate-600">
                  {brandKit.address && <p>{brandKit.address}</p>}
                  <p>
                    {[brandKit.phone, brandKit.email, brandKit.website]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {brandKit.taxId && <p>Tax ID / NPWP: {brandKit.taxId}</p>}
                </div>
              </div>
            </div>

            <div className="shrink-0 text-right">
              <p
                className="text-sm font-bold tracking-wider uppercase"
                style={{ color: accent }}
              >
                {heading}
              </p>
              <p className="mt-1 font-mono text-sm font-semibold text-slate-900">
                {doc.docNumber}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Date: {doc.createdAt.slice(0, 10)}
              </p>
              {doc.validUntil && doc.kind !== "letter" && (
                <p className="text-xs text-slate-500">
                  Valid Until: {doc.validUntil}
                </p>
              )}
            </div>
          </div>

          {/* Recipient */}
          <div className="mt-6 flex justify-between gap-6 rounded-lg bg-slate-50 p-4 text-xs">
            <div>
              <p className="font-semibold uppercase tracking-wide text-slate-500">
                Prepared For
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {doc.customerName}
              </p>
              {doc.customerCompany && (
                <p className="text-slate-700">{doc.customerCompany}</p>
              )}
              {doc.customerPhone && (
                <p className="text-slate-600">{doc.customerPhone}</p>
              )}
              {doc.customerEmail && (
                <p className="text-slate-600">{doc.customerEmail}</p>
              )}
            </div>
            <div className="max-w-xs text-right">
              <p className="font-semibold uppercase tracking-wide text-slate-500">
                Subject
              </p>
              <p className="mt-1 text-sm font-medium text-slate-900">
                {doc.title}
              </p>
            </div>
          </div>

          {/* Intro */}
          {doc.introText && (
            <p className="mt-6 whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
              {doc.introText}
            </p>
          )}

          {/* Body text for letters or notes */}
          {doc.bodyText && (
            <div className="mt-5 whitespace-pre-wrap text-xs leading-relaxed text-slate-800">
              {doc.bodyText}
            </div>
          )}

          {/* Line items */}
          {doc.items.length > 0 && doc.kind !== "letter" && (
            <div className="mt-6 overflow-hidden rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-[11px] font-semibold uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Item / Description</th>
                    <th className="px-4 py-2.5 text-right">Qty</th>
                    <th className="px-4 py-2.5 text-right">Unit Price</th>
                    <th className="px-4 py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {doc.items.map((item, idx) => (
                    <tr key={`${item.name}-${idx}`}>
                      <td className="px-4 py-2.5 font-medium text-slate-800">
                        {item.name}
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-600">
                        {item.qty} {item.unit || ""}
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-600">
                        {formatDocMoney(item.unitPrice, doc.currency)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-medium text-slate-900">
                        {formatDocMoney(item.total, doc.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="border-t border-slate-200 bg-slate-50 px-5 py-3.5 text-xs">
                <div className="ml-auto max-w-xs space-y-1.5">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal</span>
                    <span>{formatDocMoney(doc.subtotal, doc.currency)}</span>
                  </div>
                  {doc.discount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Discount</span>
                      <span>-{formatDocMoney(doc.discount, doc.currency)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-600">
                    <span>Tax ({doc.taxRate}%)</span>
                    <span>{formatDocMoney(doc.taxAmount, doc.currency)}</span>
                  </div>
                  <div
                    className="flex justify-between border-t border-slate-300 pt-2 text-sm font-bold"
                    style={{ color: accent }}
                  >
                    <span>Total</span>
                    <span>{formatDocMoney(doc.total, doc.currency)}</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* A4 Sheet Bottom: Terms, Bank Details & Signature */}
        <div className="mt-10">
          <div className="grid grid-cols-2 gap-6 border-t border-slate-200 pt-5 text-[11px] text-slate-600">
            <div>
              {doc.termsText && (
                <>
                  <p className="font-semibold text-slate-800">Terms &amp; Conditions</p>
                  <p className="mt-1 whitespace-pre-wrap leading-relaxed">
                    {doc.termsText}
                  </p>
                </>
              )}
              {brandKit.bankDetails && (
                <div className="mt-3">
                  <p className="font-semibold text-slate-800">Payment / Bank Details</p>
                  <p className="mt-0.5 whitespace-pre-wrap">{brandKit.bankDetails}</p>
                </div>
              )}
            </div>
            <div className="flex flex-col items-end justify-end text-right">
              <div className="mt-8 w-48 border-t border-slate-400 pt-2">
                <p className="font-semibold text-slate-900">
                  {brandKit.signatureName || brandKit.companyName}
                </p>
                {brandKit.signatureTitle && (
                  <p className="text-[10px] text-slate-500">{brandKit.signatureTitle}</p>
                )}
              </div>
            </div>
          </div>

          {doc.footerNote && (
            <p className="mt-5 border-t border-slate-100 pt-2.5 text-center text-[10px] text-slate-400">
              {doc.footerNote}
            </p>
          )}
        </div>
      </div>
    </UnifiedDocumentPreviewModal>
  );
}
