import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAction, useQuery } from "convex/react";
import { Check, FileDown, RefreshCw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { computeSessionProgress } from "@/convex/lib/strategy_sessions.ts";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import {
  DEFAULT_STRATEGY_PDF_LABELS,
  buildCompanyInitials,
  cleanExecutiveHeading,
  exportStrategySessionPdf,
  formatExecutiveDateLabel,
  formatSegmentLabel,
  isHighlightCalloutCard,
  parseExecutiveBodyBlocks,
  parseInlineBoldSegments,
  prepareExecutiveDocumentSections,
  type InlineTextSegment,
  type StrategyExecutiveBrandKit,
  type StrategyExecutiveSummaryData,
  type StrategySessionPdfInput,
} from "../../_lib/export-strategy-session-pdf.ts";
import type { StrategyCustomerType, StrategySessionDoc } from "./strategy-types.ts";

function RichSegments({ segments }: { segments: readonly InlineTextSegment[] }) {
  return (
    <>
      {segments.map((seg, idx) =>
        seg.bold ? (
          <strong key={idx} className="font-semibold text-slate-900">
            {seg.text}
          </strong>
        ) : (
          <span key={idx}>{seg.text}</span>
        ),
      )}
    </>
  );
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.trim().replace(/^#/, "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.slice(0, 6);
  if (!/^[0-9a-f]{6}$/i.test(full)) return `rgba(29, 78, 216, ${alpha})`;
  const n = Number.parseInt(full, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export type ExecutiveDocumentExportInput = StrategySessionPdfInput & {
  id: string;
  updatedAt?: string;
};

export type ExecutiveDocumentExportLabels = {
  dialogTitle?: string;
  documentKindLabel?: string;
  activeStatusLabel?: string;
  draftStatusLabel?: string;
  summaryHeading?: string;
  summaryToggleLabel?: string;
  summaryPlaceholderText?: string;
  emptySectionPlaceholder?: string;
  openSectionsHeading?: string;
  filenameSuffix?: string;
  downloadSuccessText?: string;
  summaryErrorText?: string;
};

export type ExecutiveDocumentExportDialogProps = {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  workspaceId: Id<"workspaces">;
  workspaceName: string;
  customerType: StrategyCustomerType;
  document: ExecutiveDocumentExportInput;
  labels?: ExecutiveDocumentExportLabels;
  onGenerateSummary?: () => Promise<StrategyExecutiveSummaryData>;
  onUpdateMetadata?: (patch: {
    title?: string;
    reportSubtitle?: string;
  }) => Promise<void>;
  canEdit?: boolean;
  isDocSynced?: boolean;
};

export function ExecutiveDocumentExportDialog({
  open,
  onOpenChange,
  workspaceId,
  workspaceName,
  customerType,
  document: doc,
  labels,
  onGenerateSummary,
  onUpdateMetadata,
  canEdit = false,
  isDocSynced,
}: ExecutiveDocumentExportDialogProps) {
  const identity = useQuery(
    api.workspaces.getBusinessIdentity,
    open ? { workspaceId } : "skip",
  );

  const dialogTitle = labels?.dialogTitle ?? "Executive PDF Preview";
  const documentKindLabel =
    labels?.documentKindLabel ?? DEFAULT_STRATEGY_PDF_LABELS.documentKindLabel;
  const activeStatusLabel =
    labels?.activeStatusLabel ?? DEFAULT_STRATEGY_PDF_LABELS.activeStatusLabel;
  const draftStatusLabel =
    labels?.draftStatusLabel ?? DEFAULT_STRATEGY_PDF_LABELS.draftStatusLabel;
  const summaryHeading =
    labels?.summaryHeading ?? DEFAULT_STRATEGY_PDF_LABELS.summaryHeading;
  const summaryToggleLabel =
    labels?.summaryToggleLabel ?? "Executive Summary & Next Steps";
  const summaryPlaceholderText =
    labels?.summaryPlaceholderText ?? "Synthesizing from completed sections…";
  const emptySectionPlaceholder =
    labels?.emptySectionPlaceholder ??
    DEFAULT_STRATEGY_PDF_LABELS.emptySectionPlaceholder;
  const openSectionsHeading =
    labels?.openSectionsHeading ??
    DEFAULT_STRATEGY_PDF_LABELS.openSectionsHeading;
  const filenameSuffix = labels?.filenameSuffix;
  const downloadSuccessText =
    labels?.downloadSuccessText ?? "Executive PDF downloaded";
  const summaryErrorText =
    labels?.summaryErrorText ??
    "Could not generate Executive Summary. You can still download the brief.";

  const progress = useMemo(
    () => computeSessionProgress(doc.groups),
    [doc.groups],
  );
  const hasFilledCards = progress.filled > 0;
  const canGenerateSummary = Boolean(onGenerateSummary) && hasFilledCards;
  const resolvedIsDocSynced = isDocSynced ?? doc.status === "synced";

  const [includeSummary, setIncludeSummary] = useState(true);
  const [groupEmptyCards, setGroupEmptyCards] = useState(true);
  const [confidentialFooter, setConfidentialFooter] = useState(true);
  const [summaryData, setSummaryData] =
    useState<StrategyExecutiveSummaryData | null>(null);
  const [summaryCacheKey, setSummaryCacheKey] = useState<string | null>(null);
  const [failedVersionKey, setFailedVersionKey] = useState<string | null>(null);
  const [refreshingSummary, setRefreshingSummary] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const baseHeadingKey = `${doc.id}:${open ? "1" : "0"}:${doc.title}:${doc.reportSubtitle ?? ""}`;
  const [headingOverride, setHeadingOverride] = useState<{
    key: string;
    title?: string;
    subtitle?: string;
  } | null>(null);
  const [savingHeading, setSavingHeading] = useState(false);
  const [savedHeading, setSavedHeading] = useState(false);
  const requestIdRef = useRef(0);
  const savedHeadingTimerRef = useRef<number | null>(null);
  const onGenerateSummaryRef = useRef(onGenerateSummary);

  useEffect(() => {
    return () => {
      if (savedHeadingTimerRef.current !== null) {
        window.clearTimeout(savedHeadingTimerRef.current);
      }
    };
  }, []);

  const titleDraft =
    headingOverride?.key === baseHeadingKey && headingOverride.title !== undefined
      ? headingOverride.title
      : doc.title;
  const subtitleDraft =
    headingOverride?.key === baseHeadingKey &&
    headingOverride.subtitle !== undefined
      ? headingOverride.subtitle
      : (doc.reportSubtitle ?? "");

  const setTitleDraft = (next: string) => {
    setHeadingOverride((prev) => ({
      key: baseHeadingKey,
      title: next,
      subtitle: prev?.key === baseHeadingKey ? prev.subtitle : undefined,
    }));
  };

  const setSubtitleDraft = (next: string) => {
    setHeadingOverride((prev) => ({
      key: baseHeadingKey,
      title: prev?.key === baseHeadingKey ? prev.title : undefined,
      subtitle: next,
    }));
  };

  const effectiveTitle = titleDraft.trim() || doc.title;
  const effectiveSubtitle = subtitleDraft.trim();
  const canPersistHeading = Boolean(canEdit && onUpdateMetadata);

  const persistHeadingPatch = useCallback(
    async (patch: { title?: string; reportSubtitle?: string }) => {
      if (!onUpdateMetadata || !canEdit) return;
      setSavingHeading(true);
      try {
        await onUpdateMetadata(patch);
        setHeadingOverride(null);
        setSavedHeading(true);
        if (savedHeadingTimerRef.current !== null) {
          window.clearTimeout(savedHeadingTimerRef.current);
        }
        savedHeadingTimerRef.current = window.setTimeout(() => {
          setSavedHeading(false);
          savedHeadingTimerRef.current = null;
        }, 1600);
      } catch (error) {
        toast.error(getErrorMessage(error, "Could not save report heading."));
      } finally {
        setSavingHeading(false);
      }
    },
    [canEdit, onUpdateMetadata],
  );

  const handleTitleBlur = () => {
    const next = titleDraft.trim().slice(0, 120);
    if (!next) {
      setTitleDraft(doc.title);
      return;
    }
    if (next !== doc.title.trim()) {
      void persistHeadingPatch({ title: next });
    }
  };

  const handleSubtitleBlur = () => {
    const next = subtitleDraft.trim().slice(0, 320);
    const current = doc.reportSubtitle?.trim() ?? "";
    if (next !== current) {
      void persistHeadingPatch({ reportSubtitle: next });
    }
  };

  useEffect(() => {
    onGenerateSummaryRef.current = onGenerateSummary;
  }, [onGenerateSummary]);

  const currentVersionKey = `${doc.id}:${doc.updatedAt ?? doc.createdAt ?? ""}`;

  const brandKit = useMemo<StrategyExecutiveBrandKit>(() => {
    const companyName =
      identity?.businessName?.trim() || workspaceName.trim() || "Your Company";
    return {
      companyName,
      tagline: identity?.tagline || undefined,
      logoUrl: identity?.logoLightUrl || undefined,
      accentColor: identity?.accentColor || "#1d4ed8",
      website: identity?.website || undefined,
      customerType: identity?.customerType ?? customerType,
    };
  }, [customerType, identity, workspaceName]);

  const accent = brandKit.accentColor || "#1d4ed8";
  const accentSoftBg = useMemo(() => hexToRgba(accent, 0.065), [accent]);

  const handleRefreshSummary = useCallback(async () => {
    const generator = onGenerateSummaryRef.current;
    if (!generator || !hasFilledCards) return;
    const reqId = requestIdRef.current + 1;
    requestIdRef.current = reqId;
    setRefreshingSummary(true);
    setFailedVersionKey(null);
    try {
      const res = await generator();
      if (requestIdRef.current !== reqId) return;
      setSummaryData(res);
      setSummaryCacheKey(currentVersionKey);
    } catch (error) {
      if (requestIdRef.current !== reqId) return;
      setFailedVersionKey(currentVersionKey);
      toast.error(getErrorMessage(error, summaryErrorText));
    } finally {
      if (requestIdRef.current === reqId) {
        setRefreshingSummary(false);
      }
    }
  }, [currentVersionKey, hasFilledCards, summaryErrorText]);

  const needsInitialSummary =
    open &&
    includeSummary &&
    canGenerateSummary &&
    summaryCacheKey !== currentVersionKey &&
    failedVersionKey !== currentVersionKey;

  const loadingSummary = refreshingSummary || needsInitialSummary;

  // Auto-generate grounded summary when opened with toggle ON and cards filled
  useEffect(() => {
    const generator = onGenerateSummaryRef.current;
    if (!needsInitialSummary || !generator) return;
    const reqId = requestIdRef.current + 1;
    requestIdRef.current = reqId;
    void generator()
      .then((res) => {
        if (requestIdRef.current !== reqId) return;
        setSummaryData(res);
        setSummaryCacheKey(currentVersionKey);
      })
      .catch((error: unknown) => {
        if (requestIdRef.current !== reqId) return;
        setFailedVersionKey(currentVersionKey);
        toast.error(getErrorMessage(error, summaryErrorText));
      });
  }, [currentVersionKey, needsInitialSummary, summaryErrorText]);

  const effectiveSummary =
    includeSummary &&
    canGenerateSummary &&
    summaryData &&
    summaryCacheKey === currentVersionKey
      ? summaryData
      : null;

  const { sections, openItems } = useMemo(
    () => prepareExecutiveDocumentSections(doc.groups, groupEmptyCards),
    [doc.groups, groupEmptyCards],
  );

  const dateLabel = formatExecutiveDateLabel(doc.updatedAt ?? doc.createdAt);
  const segmentLabel = formatSegmentLabel(brandKit.customerType);

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      let summaryForPdf = effectiveSummary;
      const generator = onGenerateSummaryRef.current;
      if (includeSummary && canGenerateSummary && !summaryForPdf && generator) {
        try {
          summaryForPdf = await generator();
          setSummaryData(summaryForPdf);
          setSummaryCacheKey(currentVersionKey);
        } catch {
          summaryForPdf = null;
        }
      }
      const basePdfDoc: StrategySessionPdfInput = {
        ...doc,
        title: effectiveTitle,
        reportSubtitle: effectiveSubtitle || undefined,
      };
      const sessionForPdf: StrategySessionPdfInput =
        isDocSynced !== undefined
          ? { ...basePdfDoc, status: isDocSynced ? "synced" : "draft" }
          : basePdfDoc;
      await exportStrategySessionPdf({
        workspaceName: brandKit.companyName,
        session: sessionForPdf,
        brandKit,
        options: {
          includeExecutiveSummary: Boolean(
            canGenerateSummary && includeSummary && summaryForPdf,
          ),
          executiveSummary: summaryForPdf,
          groupEmptyCards,
          confidentialFooter,
          documentKindLabel,
          activeStatusLabel,
          draftStatusLabel,
          summaryHeading,
          emptySectionPlaceholder,
          openSectionsHeading,
          filenameSuffix,
        },
      });
      toast.success(downloadSuccessText);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not export PDF. Please try again."));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] w-[96vw] sm:max-w-3xl flex-col gap-0 overflow-hidden p-0">
        {/* Calm Single-Row Modal Header */}
        <DialogHeader className="flex-row flex-wrap items-center justify-between gap-3 border-b border-border/80 px-5 py-3.5 pr-12 text-left">
          <div className="min-w-0 space-y-0.5">
            <DialogTitle className="text-sm font-semibold tracking-tight">
              {dialogTitle}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Modern Consulting · Portrait A4 · Branded with {brandKit.companyName}
            </DialogDescription>
          </div>

          <Button
            type="button"
            size="sm"
            disabled={downloading}
            onClick={() => void handleDownload()}
            className="h-8 shrink-0 cursor-pointer gap-1.5 rounded-lg px-3.5 text-xs"
          >
            {downloading ? (
              <Spinner className="size-3.5" />
            ) : (
              <FileDown className="size-3.5" />
            )}
            <span>Download PDF</span>
          </Button>
        </DialogHeader>

        {/* Calm Export Options Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 bg-muted/20 px-5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {onGenerateSummary && (
              <>
                <label className="inline-flex cursor-pointer items-center gap-2 select-none">
                  <Switch
                    size="sm"
                    checked={includeSummary && hasFilledCards}
                    disabled={!hasFilledCards}
                    onCheckedChange={(checked) => setIncludeSummary(checked)}
                    aria-label={`Include AI ${summaryToggleLabel}`}
                    className="cursor-pointer"
                  />
                  <span className="inline-flex items-center gap-1 font-medium text-foreground">
                    <Sparkles className="size-3 text-primary" />
                    <span>{summaryToggleLabel}</span>
                  </span>
                </label>

                {includeSummary && hasFilledCards && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={loadingSummary}
                    onClick={() => void handleRefreshSummary()}
                    className="-ml-3 h-6 cursor-pointer gap-1 rounded-md px-2 text-[11px] text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
                  >
                    <RefreshCw
                      className={loadingSummary ? "size-3 animate-spin" : "size-3"}
                    />
                    <span>Refresh</span>
                  </Button>
                )}
              </>
            )}

            <label className="inline-flex cursor-pointer items-center gap-2 select-none">
              <Switch
                size="sm"
                checked={groupEmptyCards}
                onCheckedChange={(checked) => setGroupEmptyCards(checked)}
                aria-label="Group empty cards into Open Items"
                className="cursor-pointer"
              />
              <span className="font-medium text-foreground">
                Group empty cards into Open Items
              </span>
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2 select-none">
              <Switch
                size="sm"
                checked={confidentialFooter}
                onCheckedChange={(checked) => setConfidentialFooter(checked)}
                aria-label="Include Confidential footer"
                className="cursor-pointer"
              />
              <span className="font-medium text-foreground">
                Confidential footer
              </span>
            </label>
          </div>
        </div>

        {/* Editable Report Title & Subtitle Strip (updates live preview & PDF) */}
        <div className="flex flex-wrap items-end gap-3 border-b border-border/70 bg-background px-5 py-2.5">
          <div className="min-w-[200px] flex-1 space-y-1">
            <Label
              htmlFor="export-report-title"
              className="text-[11px] font-medium text-muted-foreground"
            >
              Report title
            </Label>
            <Input
              id="export-report-title"
              value={titleDraft}
              maxLength={120}
              disabled={!canPersistHeading && !onUpdateMetadata ? false : savingHeading}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={handleTitleBlur}
              placeholder={doc.title}
              className="h-8 rounded-lg border-border/80 bg-background text-xs font-medium"
            />
          </div>
          <div className="min-w-[220px] flex-[1.3] space-y-1">
            <div className="flex items-center justify-between gap-2">
              <Label
                htmlFor="export-report-subtitle"
                className="text-[11px] font-medium text-muted-foreground"
              >
                Report subtitle (optional)
              </Label>
              {savingHeading && (
                <span className="inline-flex items-center gap-1 text-[10.5px] text-muted-foreground">
                  <Spinner className="size-2.5" />
                  <span>Saving…</span>
                </span>
              )}
              {!savingHeading && savedHeading && (
                <span className="inline-flex items-center gap-0.5 text-[10.5px] text-muted-foreground">
                  <Check className="size-2.5 text-emerald-500" />
                  <span>Saved</span>
                </span>
              )}
            </div>
            <Input
              id="export-report-subtitle"
              value={subtitleDraft}
              maxLength={320}
              disabled={savingHeading}
              onChange={(e) => setSubtitleDraft(e.target.value)}
              onBlur={handleSubtitleBlur}
              placeholder="Leave blank or add a short summary for readers"
              className="h-8 rounded-lg border-border/80 bg-background text-xs"
            />
          </div>
        </div>

        {/* Live Modern Consulting A4 Preview Stage */}
        <div className="min-h-0 flex-1 overflow-y-auto bg-muted/35 p-4 sm:p-7">
          <article className="mx-auto flex min-h-[920px] w-full max-w-[760px] flex-col justify-between overflow-hidden rounded-sm bg-white text-slate-900 shadow-xl ring-1 ring-black/10">
            <div>
              {/* 5px Brand Accent Bar */}
              <div className="h-1.5 w-full" style={{ backgroundColor: accent }} />

              <div className="space-y-6 px-8 pt-8 pb-8 sm:px-12">
                {/* Modern Consulting Header — full-width title below brand/metadata row */}
                <header className="space-y-3 border-b-2 border-slate-900 pb-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex min-w-0 items-center gap-2">
                      {brandKit.logoUrl ? (
                        <img
                          src={brandKit.logoUrl}
                          alt={brandKit.companyName}
                          className="h-6 max-w-[80px] object-contain"
                        />
                      ) : (
                        <span
                          className="inline-flex size-6 shrink-0 items-center justify-center rounded text-[10px] font-bold text-white"
                          style={{ backgroundColor: accent }}
                        >
                          {buildCompanyInitials(brandKit.companyName)}
                        </span>
                      )}
                      <span
                        className="text-[11px] font-bold tracking-[0.14em] uppercase"
                        style={{ color: accent }}
                      >
                        {brandKit.companyName} · {documentKindLabel}
                      </span>
                    </div>

                    <div className="shrink-0 space-y-1 text-right text-[11px] text-slate-500">
                      <div className="font-semibold text-slate-900">{dateLabel}</div>
                      <div className="flex items-center justify-end gap-1.5">
                        <span>Segment: {segmentLabel}</span>
                        <span
                          className={
                            resolvedIsDocSynced
                              ? "rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700"
                              : "rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800"
                          }
                        >
                          {resolvedIsDocSynced ? activeStatusLabel : draftStatusLabel}
                        </span>
                      </div>
                    </div>
                  </div>

                  <h2 className="text-2xl leading-tight font-bold tracking-tight text-slate-950">
                    {effectiveTitle}
                  </h2>

                  {effectiveSubtitle && (
                    <p className="text-[13px] leading-relaxed text-slate-600">
                      {effectiveSubtitle}
                    </p>
                  )}
                </header>

                {/* Optional Grounded AI Summary */}
                {includeSummary && canGenerateSummary && (
                  <section
                    className="space-y-3 rounded-r-md px-5 py-4"
                    style={{
                      backgroundColor: accentSoftBg,
                      borderLeft: `3.5px solid ${accent}`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-[10.5px] font-bold tracking-[0.14em] uppercase"
                        style={{ color: accent }}
                      >
                        {summaryHeading}
                      </span>
                      <span className="text-[10.5px] text-slate-500">
                        {loadingSummary
                          ? summaryPlaceholderText
                          : "Grounded in completed sections"}
                      </span>
                    </div>

                    {loadingSummary && !effectiveSummary ? (
                      <div className="space-y-2 py-1">
                        <Skeleton className="h-3.5 w-full bg-slate-200/80" />
                        <Skeleton className="h-3.5 w-5/6 bg-slate-200/80" />
                        <div className="grid grid-cols-3 gap-3 pt-2">
                          <Skeleton className="h-8 w-full bg-slate-200/80" />
                          <Skeleton className="h-8 w-full bg-slate-200/80" />
                          <Skeleton className="h-8 w-full bg-slate-200/80" />
                        </div>
                      </div>
                    ) : effectiveSummary ? (
                      <>
                        <p className="text-[13px] leading-[1.62] text-slate-800">
                          <RichSegments
                            segments={parseInlineBoldSegments(
                              effectiveSummary.overview,
                            )}
                          />
                        </p>
                        {effectiveSummary.highlights.length > 0 && (
                          <div className="grid grid-cols-1 gap-3 border-t border-slate-200/80 pt-2.5 text-xs sm:grid-cols-3">
                            {effectiveSummary.highlights.map((item, idx) => (
                              <div key={idx}>
                                <div className="text-[10px] tracking-wider text-slate-500 uppercase">
                                  {item.label}
                                </div>
                                <div className="mt-0.5 font-semibold text-slate-900">
                                  {item.value}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    ) : null}
                  </section>
                )}

                {/* Executive Sections */}
                {sections.map((section, sectionIdx) => (
                  <section
                    key={`${section.indexLabel}-${section.heading}`}
                    className={
                      sectionIdx === 0
                        ? "space-y-3 pt-1"
                        : "space-y-3 border-t border-slate-200 pt-5"
                    }
                  >
                    <div className="flex items-baseline gap-3">
                      <span
                        className="text-xs font-bold tracking-widest tabular-nums"
                        style={{ color: accent }}
                      >
                        {section.indexLabel}
                      </span>
                      <div>
                        <h3 className="text-[16px] font-bold tracking-tight text-slate-950">
                          {section.heading}
                        </h3>
                        {section.subtitle && (
                          <p className="text-[11.5px] text-slate-500">
                            {section.subtitle}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-4 pl-6">
                      {section.cards.map((card) => {
                        const trimmed = card.content.trim();
                        const blocks = parseExecutiveBodyBlocks(trimmed);
                        const isCallout =
                          trimmed.length > 0 &&
                          isHighlightCalloutCard(card, section.heading);

                        return (
                          <div key={card.cardId} className="space-y-2">
                            {!section.mergedSingleCard && (
                              <h4 className="text-[13px] font-bold text-slate-900">
                                {cleanExecutiveHeading(card.title)}
                              </h4>
                            )}

                            {!trimmed ? (
                              <p className="text-xs text-slate-400 italic">
                                {emptySectionPlaceholder}
                              </p>
                            ) : isCallout ? (
                              <div
                                className="space-y-2 rounded-r-md bg-slate-50 px-4 py-3.5"
                                style={{ borderLeft: `3px solid ${accent}` }}
                              >
                                {blocks.map((block, bIdx) => (
                                  <p
                                    key={bIdx}
                                    className={
                                      bIdx === 0
                                        ? "text-[13.5px] leading-[1.62] font-medium text-slate-900"
                                        : "text-[12.5px] leading-[1.58] text-slate-600"
                                    }
                                  >
                                    <RichSegments segments={block.segments} />
                                  </p>
                                ))}
                              </div>
                            ) : (
                              <div className="space-y-2 text-[13px] leading-[1.62] text-slate-700">
                                {blocks.map((block, bIdx) =>
                                  block.kind === "bullet" ? (
                                    <div
                                      key={bIdx}
                                      className="flex items-start gap-2.5"
                                    >
                                      <span
                                        className="mt-[8px] size-[5px] shrink-0 rounded-full"
                                        style={{ backgroundColor: accent }}
                                      />
                                      <p className="min-w-0 flex-1">
                                        <RichSegments segments={block.segments} />
                                      </p>
                                    </div>
                                  ) : block.kind === "numbered" ? (
                                    <div
                                      key={bIdx}
                                      className="flex items-start gap-2"
                                    >
                                      <span
                                        className="shrink-0 font-bold tabular-nums"
                                        style={{ color: accent }}
                                      >
                                        {block.prefix}
                                      </span>
                                      <p className="min-w-0 flex-1">
                                        <RichSegments segments={block.segments} />
                                      </p>
                                    </div>
                                  ) : (
                                    <p key={bIdx}>
                                      <RichSegments segments={block.segments} />
                                    </p>
                                  ),
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))}

                {/* Grouped Open Sections Box */}
                {groupEmptyCards && openItems.length > 0 && (
                  <section className="border-t border-slate-200 pt-5">
                    <div className="rounded-md border border-slate-200 bg-slate-50/80 px-4 py-3.5">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[10.5px] font-bold tracking-[0.12em] text-slate-500 uppercase">
                          {openSectionsHeading}
                        </span>
                        <span className="text-[10.5px] text-slate-400">
                          {openItems.length}{" "}
                          {openItems.length === 1 ? "section" : "sections"} pending
                        </span>
                      </div>
                      <div className="grid grid-cols-1 gap-2.5 text-xs text-slate-600 sm:grid-cols-2">
                        {openItems.map((item, idx) => (
                          <div key={`${item.indexLabel}-${item.title}-${idx}`}>
                            <strong className="font-semibold text-slate-800">
                              {item.indexLabel} · {item.title}
                              {item.purpose ? ":" : ""}
                            </strong>{" "}
                            {item.purpose}
                          </div>
                        ))}
                      </div>
                    </div>
                  </section>
                )}

                {/* Recommended Next Actions */}
                {effectiveSummary && effectiveSummary.nextActions.length > 0 && (
                  <section className="space-y-2.5 border-t border-slate-200 pt-5">
                    <div
                      className="text-[10.5px] font-bold tracking-[0.14em] uppercase"
                      style={{ color: accent }}
                    >
                      Recommended Next Actions
                    </div>
                    <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
                      {effectiveSummary.nextActions.map((action, idx) => (
                        <div
                          key={idx}
                          className="rounded border border-slate-200 bg-white px-3.5 py-2.5"
                        >
                          <div className="font-semibold text-slate-900">
                            {idx + 1}. {action.title}
                          </div>
                          <p className="mt-1 leading-relaxed text-slate-600">
                            {action.detail}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            </div>

            {/* Clean Executive Footer */}
            <footer className="px-8 pt-4 pb-6 sm:px-12">
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-[11px] text-slate-400">
                <span>
                  {brandKit.companyName} · {effectiveTitle}
                </span>
                <span>
                  {confidentialFooter ? "Confidential · " : ""}Page 1 of 1
                </span>
              </div>
            </footer>
          </article>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function StrategySessionExportDialog({
  open,
  onOpenChange,
  workspaceId,
  workspaceName,
  customerType,
  session,
  canEdit,
  onUpdateMetadata,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  workspaceId: Id<"workspaces">;
  workspaceName: string;
  customerType: StrategyCustomerType;
  session: StrategySessionDoc;
  canEdit?: boolean;
  onUpdateMetadata?: (patch: {
    title?: string;
    reportSubtitle?: string;
  }) => Promise<void>;
}) {
  const generateExecutiveSummary = useAction(
    api.strategy_session_export.generateExecutiveSummary,
  );
  const onGenerateSummary = useCallback(
    () =>
      generateExecutiveSummary({
        workspaceId,
        sessionId: session._id,
      }),
    [generateExecutiveSummary, session._id, workspaceId],
  );
  const documentInput = useMemo<ExecutiveDocumentExportInput>(
    () => ({
      ...session,
      id: session._id,
    }),
    [session],
  );

  return (
    <ExecutiveDocumentExportDialog
      open={open}
      onOpenChange={onOpenChange}
      workspaceId={workspaceId}
      workspaceName={workspaceName}
      customerType={customerType}
      document={documentInput}
      onGenerateSummary={onGenerateSummary}
      onUpdateMetadata={onUpdateMetadata}
      canEdit={canEdit}
    />
  );
}
