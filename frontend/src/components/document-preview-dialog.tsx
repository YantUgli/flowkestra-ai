import { useState, type ReactNode } from "react";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import {
  A4_SHEET_HEIGHT_PX,
  A4_SHEET_WIDTH_PX,
} from "@/lib/document-preview-zoom.ts";
import MarkdownContent from "@/components/markdown-content.tsx";
import { UnifiedDocumentPreviewModal } from "@/components/unified-document-preview.tsx";
import { formatFileSize } from "@/lib/document-parser.ts";

export type PreviewableDocument = {
  title: string;
  body: string;
  summary?: string;
  fileName?: string;
  mimeType?: string;
  fileSize?: number;
  charCount: number;
  chunkCount: number;
  fileUrl?: string | null;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  loading?: boolean;
  doc: PreviewableDocument | null | undefined;
  subtitle?: string;
  badges?: ReactNode;
  banner?: ReactNode;
};

export default function DocumentPreviewDialog({
  open,
  onOpenChange,
  loading,
  doc,
  subtitle,
  badges,
  banner,
}: Props) {
  const [downloading, setDownloading] = useState(false);

  const isPdf = Boolean(
    doc?.fileUrl &&
      (doc.mimeType?.toLowerCase().includes("pdf") ||
        doc.fileName?.toLowerCase().endsWith(".pdf")),
  );

  const ext = doc?.fileName?.split(".").pop()?.toUpperCase();
  const sizeLabel = formatFileSize(doc?.fileSize);

  const handleDownloadPdf = async () => {
    if (!doc) return;
    setDownloading(true);
    const {
      generateTextDocumentPdf,
      sanitizePdfFilename,
      triggerPdfDownload,
    } = await import("@/lib/export-business-doc-pdf.ts");
    const filename = sanitizePdfFilename(doc.title || doc.fileName);

    try {
      if (isPdf && doc.fileUrl) {
        try {
          const response = await fetch(doc.fileUrl);
          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }
          const buffer = await response.arrayBuffer();
          triggerPdfDownload(new Uint8Array(buffer), filename);
          toast.success(`Downloaded ${filename}`);
          return;
        } catch {
          // Fallback to direct anchor download if cross-origin fetch is blocked
          const anchor = document.createElement("a");
          anchor.href = doc.fileUrl;
          anchor.download = filename;
          anchor.target = "_blank";
          anchor.rel = "noreferrer";
          anchor.style.display = "none";
          document.body.appendChild(anchor);
          anchor.click();
          anchor.remove();
          return;
        }
      }

      const bytes = await generateTextDocumentPdf({
        title: doc.title,
        subtitle: subtitle ?? doc.fileName,
        summary: doc.summary,
        body: doc.body,
      });
      triggerPdfDownload(bytes, filename);
      toast.success(`Downloaded ${filename}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to download PDF");
    } finally {
      setDownloading(false);
    }
  };

  const metadataLine = doc
    ? [
        subtitle ?? "Ready for AI to search",
        sizeLabel,
        `${doc.charCount.toLocaleString()} chars`,
        `${doc.chunkCount} searchable passages`,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

  return (
    <UnifiedDocumentPreviewModal
      open={open}
      onOpenChange={onOpenChange}
      title={doc?.title ?? (loading ? "Loading..." : "Document")}
      resetKey={`${doc?.title ?? ""}-${doc?.fileName ?? ""}`}
      badges={
        doc || badges ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {badges}
            {ext && <Badge variant="secondary">{ext}</Badge>}
            {sizeLabel && <Badge variant="outline">{sizeLabel}</Badge>}
          </div>
        ) : undefined
      }
      banner={banner}
      onDownloadPdf={handleDownloadPdf}
      downloading={downloading || loading || !doc}
      contentWidthPx={A4_SHEET_WIDTH_PX}
      contentHeightPx={A4_SHEET_HEIGHT_PX}
      unscaled={isPdf}
    >
      {loading || doc === undefined ? (
        <div
          className="space-y-4 bg-white p-12 text-slate-900 shadow-2xl ring-1 ring-black/10"
          style={{
            width: `${A4_SHEET_WIDTH_PX}px`,
            minHeight: `${A4_SHEET_HEIGHT_PX}px`,
          }}
        >
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="mt-6 h-24 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : doc === null ? (
        <div
          className="flex items-center justify-center bg-white p-12 text-sm text-slate-500 shadow-2xl ring-1 ring-black/10"
          style={{
            width: `${A4_SHEET_WIDTH_PX}px`,
            minHeight: `${A4_SHEET_HEIGHT_PX}px`,
          }}
        >
          Document not found.
        </div>
      ) : isPdf && doc.fileUrl ? (
        <iframe
          src={doc.fileUrl}
          title={doc.title}
          className="h-full min-h-[76vh] w-full rounded-md border bg-white shadow-lg"
        />
      ) : (
        <article
          className="bg-white text-slate-900 shadow-2xl ring-1 ring-black/10"
          style={{
            width: `${A4_SHEET_WIDTH_PX}px`,
            minHeight: `${A4_SHEET_HEIGHT_PX}px`,
            padding: "56px 52px",
          }}
        >
          <header className="border-b border-slate-200 pb-5">
            <h1 className="font-serif text-2xl font-bold tracking-tight text-slate-900">
              {doc.title}
            </h1>
            {metadataLine && (
              <p className="mt-1.5 text-xs text-slate-500">{metadataLine}</p>
            )}
          </header>

          {doc.summary && (
            <section className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-700">
              <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-slate-900">
                <Sparkles className="size-3.5 text-blue-600" />
                <span>Summary</span>
              </div>
              <MarkdownContent
                text={doc.summary}
                compact
                className="text-slate-700 [&_strong]:text-slate-900 [&_h3]:text-slate-900 [&_code]:bg-slate-200/70 [&_code]:text-slate-900 [&_a]:text-blue-700 [&_blockquote]:border-blue-600/40 [&_blockquote]:text-slate-600"
              />
            </section>
          )}

          <div className="mt-6 font-sans text-[13px] leading-relaxed text-slate-800">
            <MarkdownContent
              text={doc.body}
              className="text-[13px] text-slate-800 [&_strong]:text-slate-950 [&_h3]:text-slate-950 [&_code]:bg-slate-100 [&_code]:text-slate-900 [&_a]:text-blue-700 [&_blockquote]:border-blue-600/40 [&_blockquote]:text-slate-600 [&_table]:border-slate-200 [&_th]:border-slate-200 [&_th]:bg-slate-50 [&_th]:text-slate-900 [&_td]:border-slate-200 [&_td]:text-slate-800"
            />
          </div>
        </article>
      )}
    </UnifiedDocumentPreviewModal>
  );
}
