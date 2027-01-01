import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  FileDown,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  Mail,
  Presentation,
  ScanLine,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import {
  A4_SHEET_HEIGHT_PX,
  A4_SHEET_WIDTH_PX,
  computeFitWidthScale,
} from "@/lib/document-preview-zoom.ts";
import {
  DOCUMENT_STARTER_PRESETS,
  buildDocumentIframeSrcDoc,
  buildSampleDocPreviewData,
  sanitizeDocumentAccentColor,
  type DocStarterPreset,
  type DocTemplateKind,
  type DocumentRenderBrandKit,
} from "@/lib/document-studio-engine.ts";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { cn } from "@/lib/utils.ts";
import {
  DOC_KIND_LABELS,
  getDocDesignStatus,
  hasUnpublishedDocChanges,
  type DocHomeFilter,
  type DocStudioTemplateRow,
  type StoredDocSessionDraft,
} from "./doc-studio-types.ts";

const FILTER_OPTIONS: ReadonlyArray<{ id: DocHomeFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "published", label: "Published" },
  { id: "draft", label: "Draft" },
  { id: "classic", label: "Classic" },
];

function getKindIcon(kind: DocTemplateKind) {
  if (kind === "invoice") return FileSpreadsheet;
  if (kind === "letter") return Mail;
  if (kind === "proposal") return Presentation;
  return FileText;
}

function StarterMiniThumbnail({
  preset,
  accentColor,
}: {
  preset: DocStarterPreset;
  accentColor: string;
}) {
  const accent = sanitizeDocumentAccentColor(accentColor);

  if (preset.id === "executive_proposal") {
    return (
      <div className="flex aspect-[210/297] w-full flex-col overflow-hidden rounded-[3px] bg-white text-left shadow-sm ring-1 ring-black/10">
        <div className="h-1 w-full" style={{ backgroundColor: accent }} />
        <div className="flex flex-1 flex-col p-3">
          <div className="flex items-center justify-between border-b border-slate-900/80 pb-1.5">
            <div className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: accent }} />
              <span className="h-1.5 w-9 rounded-full bg-slate-800" />
            </div>
            <span className="h-1 w-7 rounded-full" style={{ backgroundColor: accent }} />
          </div>
          <div className="mt-2 h-2 w-4/5 rounded-sm bg-slate-900" />
          <div className="mt-1.5 grid grid-cols-3 gap-1 rounded border border-slate-200 bg-slate-50 p-1">
            <span className="h-1 rounded-full bg-slate-400" />
            <span className="h-1 rounded-full bg-slate-300" />
            <span className="h-1 rounded-full bg-slate-300" />
          </div>
          <div className="mt-2 space-y-1">
            <div className="h-1 w-full rounded-full bg-slate-200" />
            <div className="h-1 w-5/6 rounded-full bg-slate-200" />
          </div>
          <div className="mt-2 space-y-1 border-y border-slate-800/70 py-1.5">
            <div className="h-1.5 w-full rounded-sm bg-slate-100" />
            <div className="h-1 w-4/5 rounded-full bg-slate-200" />
            <div className="h-1 w-3/5 rounded-full bg-slate-200" />
          </div>
          <div className="mt-auto flex items-end justify-between border-t border-slate-200 pt-2">
            <div className="h-1 w-10 rounded-full bg-slate-300" />
            <div className="h-px w-8 bg-slate-500" />
          </div>
        </div>
      </div>
    );
  }

  if (preset.id === "clean_invoice") {
    return (
      <div className="flex aspect-[210/297] w-full flex-col overflow-hidden rounded-[3px] bg-white p-3 text-left shadow-sm ring-1 ring-black/10">
        <div className="flex items-start justify-between border-b-2 border-slate-900 pb-2">
          <div>
            <div className="h-2.5 w-12 rounded-sm bg-slate-900" />
            <div className="mt-1 h-1 w-8 rounded-full bg-slate-300" />
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-slate-200" />
            <span className="h-1 w-9 rounded-full bg-slate-300" />
          </div>
        </div>
        <div className="mt-2 grid min-w-0 grid-cols-2 gap-1.5">
          <div className="min-w-0 space-y-1 py-1">
            <div className="h-1 w-full max-w-[32px] rounded-full bg-slate-400" />
            <div className="h-1.5 w-full max-w-[44px] rounded-full bg-slate-700" />
          </div>
          <div
            className="min-w-0 overflow-hidden rounded border border-slate-200 bg-slate-50 p-1.5"
            style={{ borderLeftWidth: 2, borderLeftColor: accent }}
          >
            <div
              className="h-1 w-full max-w-[28px] rounded-full"
              style={{ backgroundColor: accent }}
            />
            <div className="mt-1 h-2 w-full max-w-[40px] rounded-sm bg-slate-900" />
          </div>
        </div>
        <div className="mt-2.5 space-y-1 rounded border border-slate-200 p-1.5">
          <div className="h-1.5 w-full rounded-sm bg-slate-100" />
          <div className="h-1 w-full rounded-full bg-slate-200" />
          <div className="h-1 w-4/5 rounded-full bg-slate-100" />
          <div className="h-1 w-5/6 rounded-full bg-slate-200" />
        </div>
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <div className="h-4 flex-1 rounded bg-slate-100" />
          <div className="h-px w-8 bg-slate-400" />
        </div>
      </div>
    );
  }

  if (preset.id === "official_letterhead") {
    return (
      <div className="flex aspect-[210/297] w-full flex-col overflow-hidden rounded-[3px] bg-white p-3 text-left shadow-sm ring-1 ring-black/10">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span
              className="h-3 w-3 rounded-sm"
              style={{ backgroundColor: accent }}
            />
            <span className="h-1.5 w-10 rounded-full bg-slate-800" />
          </div>
          <div className="space-y-0.5 text-right">
            <div className="ml-auto h-1 w-8 rounded-full bg-slate-300" />
            <div className="ml-auto h-1 w-6 rounded-full bg-slate-200" />
          </div>
        </div>
        <div className="my-2 flex h-[2px] w-full bg-slate-200">
          <div className="h-full w-1/3" style={{ backgroundColor: accent }} />
        </div>
        <div className="mt-1 flex justify-between">
          <span className="h-1 w-10 rounded-full bg-slate-400" />
          <span className="h-1 w-6 rounded-full bg-slate-300" />
        </div>
        <div className="mt-2.5 space-y-1.5 border-l-2 border-slate-200 pl-1.5">
          <div className="h-1 w-11 rounded-full bg-slate-700" />
          <div className="h-1 w-8 rounded-full bg-slate-300" />
        </div>
        <div className="mt-3 space-y-1.5">
          <div className="h-1 w-full rounded-full bg-slate-200" />
          <div className="h-1 w-full rounded-full bg-slate-200" />
          <div className="h-1 w-5/6 rounded-full bg-slate-200" />
          <div className="h-1 w-4/6 rounded-full bg-slate-200" />
        </div>
        <div className="mt-auto space-y-1.5 pt-2">
          <div className="h-px w-10 bg-slate-400" />
          <div className="h-1 w-8 rounded-full bg-slate-500" />
          <div className="mt-1 border-t border-slate-100 pt-1">
            <div className="mx-auto h-1 w-14 rounded-full bg-slate-200" />
          </div>
        </div>
      </div>
    );
  }

  // Modern Quotation
  return (
    <div className="flex aspect-[210/297] w-full flex-col overflow-hidden rounded-[3px] bg-white text-left shadow-sm ring-1 ring-black/10">
      <div className="h-1.5 w-full" style={{ backgroundColor: accent }} />
      <div className="flex flex-1 flex-col p-3">
        <div className="flex items-start justify-between border-b border-slate-100 pb-2">
          <div className="flex items-center gap-1.5">
            <span
              className="h-3.5 w-3.5 rounded-sm"
              style={{ backgroundColor: accent }}
            />
            <div className="space-y-1">
              <div className="h-1.5 w-10 rounded-full bg-slate-900" />
              <div className="h-1 w-7 rounded-full bg-slate-300" />
            </div>
          </div>
          <div className="space-y-1 text-right">
            <div
              className="ml-auto h-1 w-8 rounded-full"
              style={{ backgroundColor: accent }}
            />
            <div className="ml-auto h-1.5 w-9 rounded-full bg-slate-800" />
          </div>
        </div>
        <div className="mt-2 rounded border border-slate-100 bg-slate-50 p-1.5">
          <div className="h-1 w-9 rounded-full bg-slate-600" />
          <div className="mt-1 h-1 w-14 rounded-full bg-slate-300" />
        </div>
        <div className="mt-2 space-y-1 rounded border border-slate-200 p-1.5">
          <div className="h-1.5 w-full rounded-sm bg-slate-100" />
          <div className="h-1 w-full rounded-full bg-slate-200" />
          <div className="h-1 w-3/4 rounded-full bg-slate-200" />
        </div>
        <div className="ml-auto mt-1.5 w-12 rounded bg-slate-50 p-1 ring-1 ring-slate-200">
          <div className="h-1 w-full rounded-full bg-slate-300" />
          <div
            className="mt-1 h-1.5 w-full rounded-full"
            style={{ backgroundColor: accent }}
          />
        </div>
        <div className="mt-auto flex items-end justify-between border-t border-slate-100 pt-2">
          <div className="h-1 w-10 rounded-full bg-slate-300" />
          <div className="h-px w-8 bg-slate-400" />
        </div>
      </div>
    </div>
  );
}

function SelectedTemplatePreview({
  template,
  brandKit,
  isViewer,
  printing,
  onOpenStudio,
  onPrintPdf,
}: {
  template: DocStudioTemplateRow;
  brandKit: DocumentRenderBrandKit;
  isViewer: boolean;
  printing: boolean;
  onOpenStudio: () => void;
  onPrintPdf: () => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.65);

  const status = getDocDesignStatus(template);
  const unpublished = hasUnpublishedDocChanges(template);
  const htmlToRender = template.designHtml?.trim() || template.publishedHtml?.trim() || "";

  useEffect(() => {
    const el = stageRef.current;
    if (!el || !htmlToRender) return;
    const update = () => {
      const avail = Math.max(240, el.clientWidth - 48);
      setScale(computeFitWidthScale(avail, A4_SHEET_WIDTH_PX));
    };
    const raf = window.requestAnimationFrame(update);
    if (typeof ResizeObserver === "undefined") {
      return () => window.cancelAnimationFrame(raf);
    }
    const obs = new ResizeObserver(update);
    obs.observe(el);
    return () => {
      window.cancelAnimationFrame(raf);
      obs.disconnect();
    };
  }, [htmlToRender]);

  const srcDoc = useMemo(() => {
    if (!htmlToRender) return "";
    const cssToRender = template.designHtml?.trim()
      ? (template.designCss ?? "")
      : (template.publishedCss ?? "");
    const fontsToRender = template.designHtml?.trim()
      ? (template.designGoogleFonts ?? [])
      : (template.publishedGoogleFonts ?? []);
    const doc = buildSampleDocPreviewData(template);
    return buildDocumentIframeSrcDoc({
      title: template.name,
      html: htmlToRender,
      css: cssToRender,
      googleFonts: fontsToRender,
      doc,
      brandKit,
      customValues: template.sampleMergeValues,
      mode: "preview",
      showMissingPlaceholders: true,
    });
  }, [template, htmlToRender, brandKit]);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 bg-background px-5 py-3">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-sm font-semibold text-foreground">
              {template.name}
            </h2>
            <Badge
              variant="outline"
              className={cn(
                "text-[10px]",
                status === "published"
                  ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : status === "draft"
                    ? "border-amber-500/50 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                    : "text-muted-foreground",
              )}
            >
              {status === "published"
                ? "Published"
                : status === "draft"
                  ? "Draft"
                  : "Classic"}
            </Badge>
            {unpublished && (
              <span className="inline-flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400">
                <span className="size-1.5 rounded-full bg-amber-500" />
                Unpublished changes
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {DOC_KIND_LABELS[template.kind]} · Prefix {template.prefix} ·{" "}
            {template.currency} · Tax {template.taxRate}%
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {htmlToRender && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={printing}
              onClick={onPrintPdf}
              className="h-7 cursor-pointer gap-1.5 rounded-lg text-xs"
            >
              {printing ? (
                <Spinner className="size-3" />
              ) : (
                <FileDown className="size-3.5 text-primary" />
              )}
              <span>Export PDF</span>
            </Button>
          )}
          <button
            type="button"
            onClick={onOpenStudio}
            className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-primary/50 bg-primary/10 px-3 text-xs font-medium text-primary transition-colors hover:bg-primary/15"
          >
            <span>{isViewer ? "Inspect" : "Design"}</span>
            <ArrowUpRight className="size-3.5" />
          </button>
        </div>
      </div>

      <div
        ref={stageRef}
        className="flex min-h-0 flex-1 overflow-auto bg-muted/50 px-4 py-6 sm:px-6"
      >
        {htmlToRender ? (
          <div
            className="mx-auto shrink-0"
            style={{
              width: `${Math.round(A4_SHEET_WIDTH_PX * scale)}px`,
              minHeight: `${Math.round(A4_SHEET_HEIGHT_PX * scale)}px`,
            }}
          >
            <div
              className="overflow-hidden rounded-[3px] bg-white shadow-2xl ring-1 ring-black/10"
              style={{
                width: `${A4_SHEET_WIDTH_PX}px`,
                height: `${A4_SHEET_HEIGHT_PX}px`,
                transform: `scale(${scale})`,
                transformOrigin: "top left",
              }}
            >
              <iframe
                sandbox=""
                title={`Preview: ${template.name}`}
                srcDoc={srcDoc}
                className="block size-full border-0 bg-white"
              />
            </div>
          </div>
        ) : (
          <div className="mx-auto my-auto max-w-md rounded-2xl border border-border/70 bg-card p-6 text-center shadow-sm">
            <div className="mx-auto flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <FileText className="size-5" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-foreground">
              Classic standard layout
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              This template still uses the default classic PDF format. Open it
              in Visual Document Studio to upgrade it with a true A4 design —
              all your tax, intro, and terms stay intact.
            </p>
            <button
              type="button"
              onClick={onOpenStudio}
              className="mt-4 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-primary/50 bg-primary/10 px-4 text-xs font-medium text-primary transition-colors hover:bg-primary/15"
            >
              <span>Upgrade in Studio</span>
              <ArrowUpRight className="size-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export type DocStudioHomeProps = {
  workspaceId: Id<"workspaces">;
  templates: DocStudioTemplateRow[];
  brandKit: DocumentRenderBrandKit;
  loading: boolean;
  isViewer: boolean;
  printingId: string | null;
  unsavedNewDraft: StoredDocSessionDraft | null;
  onOpenTemplate: (template: DocStudioTemplateRow) => void;
  onStartFromStarter: (preset: DocStarterPreset) => void;
  onCreateBlank: () => void;
  onOpenMatchStyle?: () => void;
  onResumeUnsavedNew: () => void;
  onDiscardUnsavedNew: () => void;
  onPrintTemplate: (template: DocStudioTemplateRow) => void;
  onDeleteTemplate: (templateId: Id<"companyDocTemplates">) => Promise<void>;
  onAskGia?: (prompt: string) => void;
};

export function DocStudioHome({
  workspaceId,
  templates,
  brandKit,
  loading,
  isViewer,
  printingId,
  unsavedNewDraft,
  onOpenTemplate,
  onStartFromStarter,
  onCreateBlank,
  onOpenMatchStyle,
  onResumeUnsavedNew,
  onDiscardUnsavedNew,
  onPrintTemplate,
  onDeleteTemplate,
  onAskGia,
}: DocStudioHomeProps) {
  const [selectedId, setSelectedId] = useState<Id<"companyDocTemplates"> | null>(
    null,
  );
  const [statusFilter, setStatusFilter] = useState<DocHomeFilter>("all");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  const accentHex = sanitizeDocumentAccentColor(brandKit.accentColor);

  const selectedTemplate = useMemo(
    () => (selectedId ? (templates.find((t) => t._id === selectedId) ?? null) : null),
    [templates, selectedId],
  );

  const stats = useMemo(() => {
    let published = 0;
    let draft = 0;
    let classic = 0;
    for (const t of templates) {
      const s = getDocDesignStatus(t);
      if (s === "published") published += 1;
      else if (s === "draft") draft += 1;
      else classic += 1;
    }
    return { all: templates.length, published, draft, classic };
  }, [templates]);

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return templates.filter((t) => {
      const status = getDocDesignStatus(t);
      if (statusFilter !== "all" && status !== statusFilter) return false;
      if (!q) return true;
      return `${t.name} ${t.kind} ${t.prefix}`.toLowerCase().includes(q);
    });
  }, [templates, statusFilter, searchQuery]);

  const handleToggleSearch = () => {
    if (searchOpen) {
      setSearchQuery("");
      setSearchOpen(false);
    } else {
      setSearchOpen(true);
      window.requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  };

  return (
    <div className="@container flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden @[480px]:flex-row">
        {/* LEFT RAIL — Calm Shaded Navigation & Saved Templates */}
        <aside
          aria-label="Documents Studio navigation"
          className="flex max-h-72 shrink-0 flex-col gap-3 overflow-y-auto border-b border-border/70 bg-muted/25 p-3 @[480px]:max-h-none @[480px]:w-[308px] @[480px]:border-r @[480px]:border-b-0 @[680px]:w-[336px] @[880px]:w-[352px]"
        >
          {/* Card #1: Documents Overview */}
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className={cn(
                "flex w-full min-w-0 cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                !selectedTemplate
                  ? "border-border/80 bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                  : "border-border/40 bg-card/50 text-foreground/90 hover:bg-foreground/5",
              )}
            >
              <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-primary">
                <FileText className="size-3.5" />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="truncate text-xs font-semibold text-foreground">
                  Documents Overview
                </div>
                <p className="truncate text-[11px] text-muted-foreground">
                  A4 starters &amp; saved templates
                </p>
              </div>
            </button>
          </div>

          {/* Divider right below Card #1 */}
          <div className="space-y-1.5 border-t border-border/60 pt-2.5">
            <Link
              to={`/w/${workspaceId}/settings?tab=brand`}
              className="flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border border-border/40 bg-card/50 p-2.5 text-left transition-colors hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80">
                <span
                  aria-hidden="true"
                  className="size-3.5 rounded-full border border-black/10 dark:border-white/20"
                  style={{ backgroundColor: accentHex }}
                />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="truncate text-xs font-semibold text-foreground">
                  Brand Look
                </div>
                <p className="truncate text-[11px] text-muted-foreground">
                  Logo, color &amp; bank details
                </p>
              </div>
            </Link>
          </div>

          {/* Your Templates List */}
          <div className="space-y-2 border-t border-border/60 pt-2.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-[11px] font-semibold text-muted-foreground">
                  Your Templates
                </span>
                {!loading && (
                  <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground tabular-nums">
                    {stats.all}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleToggleSearch}
                aria-label={searchOpen ? "Close search" : "Search templates"}
                className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
              >
                {searchOpen ? (
                  <X className="size-3.5" />
                ) : (
                  <Search className="size-3.5" />
                )}
              </button>
            </div>

            {searchOpen && (
              <Input
                ref={searchInputRef}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Find template…"
                aria-label="Search templates"
                className="h-7 rounded-lg bg-background text-xs"
              />
            )}

            <div
              role="tablist"
              aria-label="Filter templates"
              className="flex flex-wrap items-center gap-1 px-0.5"
            >
              {FILTER_OPTIONS.map((opt) => {
                const active = statusFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setStatusFilter(opt.id)}
                    className={cn(
                      "h-6 cursor-pointer rounded-md px-1.5 text-[11px] whitespace-nowrap transition-colors",
                      active
                        ? "bg-card font-semibold text-foreground shadow-[inset_0_0_0_1px_var(--border)]"
                        : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {unsavedNewDraft && !isViewer && (
              <div
                role="button"
                tabIndex={0}
                onClick={onResumeUnsavedNew}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onResumeUnsavedNew();
                  }
                }}
                className="group flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/[0.07] p-2.5 text-left transition-colors hover:bg-amber-500/[0.12]"
              >
                <span className="size-2 shrink-0 rounded-full bg-amber-500" />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="truncate text-xs font-semibold text-foreground">
                    {unsavedNewDraft.draft.name || "Untitled Template"}
                  </div>
                  <p className="truncate text-[11px] text-amber-700 dark:text-amber-300">
                    Unsaved · Click to resume
                  </p>
                </div>
                <div
                  className="shrink-0 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
                  onClick={(e) => e.stopPropagation()}
                >
                  <ConfirmDeleteButton
                    itemName={unsavedNewDraft.draft.name || "Untitled Template"}
                    itemType="unsaved draft"
                    title="Discard unsaved document draft?"
                    description="This removes your unsaved new template draft from this session."
                    size="icon"
                    variant="ghost"
                    className="size-6 cursor-pointer text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    onConfirm={onDiscardUnsavedNew}
                  >
                    <Trash2 className="size-3" />
                  </ConfirmDeleteButton>
                </div>
              </div>
            )}

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-6 text-[11px] text-muted-foreground">
                <Spinner className="size-3.5" />
                <span>Loading templates…</span>
              </div>
            ) : filteredTemplates.length === 0 ? (
              <p className="px-2 py-4 text-center text-[11px] text-muted-foreground">
                {templates.length === 0
                  ? "No templates yet — pick a starter on the right."
                  : "No templates match."}
              </p>
            ) : (
              <div className="space-y-1.5">
                {filteredTemplates.map((tpl) => {
                  const status = getDocDesignStatus(tpl);
                  const unpublished = hasUnpublishedDocChanges(tpl);
                  const isSelected = selectedTemplate?._id === tpl._id;
                  const Icon = getKindIcon(tpl.kind);
                  const hasVisual = Boolean(
                    tpl.designHtml?.trim() || tpl.publishedHtml?.trim(),
                  );

                  return (
                    <div
                      key={tpl._id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedId(tpl._id)}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedId(tpl._id);
                        }
                      }}
                      className={cn(
                        "group flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                        isSelected
                          ? "border-border/80 bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                          : "border-border/40 bg-card/50 hover:bg-foreground/5",
                      )}
                    >
                      <div className="relative flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-muted-foreground">
                        <Icon className="size-3.5" />
                        <span
                          title={
                            status === "published"
                              ? unpublished
                                ? "Published (with unpublished draft edits)"
                                : "Published"
                              : status === "draft"
                                ? "Draft only"
                                : "Classic layout"
                          }
                          className={cn(
                            "absolute -top-0.5 -right-0.5 size-2 rounded-full ring-2 ring-background",
                            status === "published"
                              ? unpublished
                                ? "bg-amber-500"
                                : "bg-emerald-500"
                              : status === "draft"
                                ? "bg-amber-500"
                                : "bg-muted-foreground/50",
                          )}
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="truncate text-xs font-semibold text-foreground">
                          {tpl.name}
                        </div>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {status === "published"
                            ? unpublished
                              ? "Published · Unpublished edits"
                              : "Published"
                            : status === "draft"
                              ? "Draft"
                              : "Classic"}{" "}
                          · {DOC_KIND_LABELS[tpl.kind]}
                        </p>
                      </div>

                      <div
                        className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {hasVisual && (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            disabled={printingId === tpl._id}
                            aria-label={`Export PDF for ${tpl.name}`}
                            title="Export PDF"
                            onClick={() => onPrintTemplate(tpl)}
                            className="size-6 cursor-pointer text-muted-foreground hover:text-foreground"
                          >
                            {printingId === tpl._id ? (
                              <Spinner className="size-3" />
                            ) : (
                              <FileDown className="size-3" />
                            )}
                          </Button>
                        )}
                        {!isViewer && (
                          <ConfirmDeleteButton
                            itemName={tpl.name}
                            itemType="document template"
                            title={`Delete "${tpl.name}"?`}
                            description="This permanently removes this template. Existing generated documents will not be affected."
                            size="icon"
                            variant="ghost"
                            className="size-6 cursor-pointer text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                            onConfirm={async () => {
                              await onDeleteTemplate(tpl._id);
                              setSelectedId((prev) =>
                                prev === tpl._id ? null : prev,
                              );
                            }}
                          >
                            <Trash2 className="size-3" />
                          </ConfirmDeleteButton>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* RIGHT STAGE — Overview with 4 True-A4 Starters OR Selected Template Preview */}
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {selectedTemplate ? (
            <SelectedTemplatePreview
              template={selectedTemplate}
              brandKit={brandKit}
              isViewer={isViewer}
              printing={printingId === selectedTemplate._id}
              onOpenStudio={() => onOpenTemplate(selectedTemplate)}
              onPrintPdf={() => onPrintTemplate(selectedTemplate)}
            />
          ) : (
            <div className="@container flex-1 overflow-y-auto px-5 py-6 sm:px-7">
              <div className="mx-auto max-w-4xl space-y-6">
                {/* Calm Hero Header */}
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="space-y-1">
                    <h1 className="text-lg font-semibold tracking-tight text-foreground">
                      Visual Document Studio
                    </h1>
                    <p className="max-w-xl text-xs leading-relaxed text-muted-foreground">
                      Design crisp, print-ready A4 quotations, invoices,
                      proposals, and letters. Your Brand Kit, customer info, and
                      totals fill in automatically — and nothing affects live
                      documents until you click Publish to Vault.
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {isViewer && (
                      <Badge variant="outline" className="text-[11px]">
                        View-only
                      </Badge>
                    )}
                    {onOpenMatchStyle && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isViewer}
                        onClick={onOpenMatchStyle}
                        className="h-8 cursor-pointer gap-1.5 rounded-lg text-xs"
                      >
                        <ScanLine className="size-3.5 text-primary" />
                        <span>Match a Style</span>
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      disabled={isViewer}
                      onClick={onCreateBlank}
                      className="h-8 cursor-pointer gap-1.5 rounded-lg text-xs"
                    >
                      <FilePlus2 className="size-3.5" />
                      <span>Blank Design</span>
                    </Button>
                  </div>
                </div>

                {/* Quiet Stats Row */}
                <div className="grid grid-cols-2 gap-2.5 @[520px]:grid-cols-4">
                  {[
                    { label: "Templates", value: stats.all },
                    { label: "Published", value: stats.published },
                    { label: "Drafts", value: stats.draft },
                    { label: "Classic", value: stats.classic },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-border/60 bg-card/70 px-3.5 py-2.5"
                    >
                      <p className="text-[11px] text-muted-foreground">
                        {item.label}
                      </p>
                      <p className="mt-0.5 text-base font-semibold text-foreground tabular-nums">
                        {item.value}
                      </p>
                    </div>
                  ))}
                </div>

                {/* 4 True-A4 Starter Designs */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold text-foreground">
                        Start from an A4 Layout
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Pre-tuned with your Brand Kit accent color and print-safe
                        margins.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3.5 @[300px]:grid-cols-2 @[720px]:grid-cols-4">
                    {DOCUMENT_STARTER_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={isViewer}
                        onClick={() => onStartFromStarter(preset)}
                        className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-border/70 bg-card/70 p-3 text-left transition-colors hover:border-primary/40 hover:bg-card focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <div className="rounded-xl bg-muted/60 p-3 transition-transform duration-150 group-hover:scale-[1.02]">
                          <StarterMiniThumbnail
                            preset={preset}
                            accentColor={accentHex}
                          />
                        </div>
                        <div className="mt-3 space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate text-xs font-semibold text-foreground">
                              {preset.title}
                            </span>
                            <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" />
                          </div>
                          <p className="line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                            {preset.subtitle}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>

                {/* Quiet GIA Co-Pilot Hint */}
                {onAskGia && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/60 bg-muted/30 px-4 py-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <Sparkles className="size-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground">
                          Prefer describing your look in plain English?
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Open any template or starter, then ask GIA to adjust
                          spacing, tone, colors, or sections.
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        onAskGia(
                          "Help me design a crisp, executive A4 quotation template using my Brand Kit colors and smart fill-in slots.",
                        )
                      }
                      className="h-7 shrink-0 cursor-pointer gap-1.5 rounded-lg text-xs"
                    >
                      <Sparkles className="size-3 text-primary" />
                      <span>Ask GIA</span>
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
