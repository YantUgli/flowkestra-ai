import { useId, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileText,
  Globe,
  RefreshCw,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import {
  ACCEPTED_DOCUMENT_EXTENSIONS,
  formatFileSize,
  parseDocumentFile,
} from "@/lib/document-parser.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import {
  formatShortRelativeTime,
  type StrategyCustomerType,
  type StrategyScanDefaults,
} from "./strategy-types.ts";

const MAX_UPLOAD_DOCS = 3;
const MAX_UPLOAD_TEXT_CHARS = 8_000;

const CUSTOMER_TYPE_OPTIONS: ReadonlyArray<{
  value: StrategyCustomerType;
  label: string;
  hint: string;
}> = [
  { value: "b2b", label: "B2B", hint: "Selling to companies" },
  { value: "b2c", label: "B2C", hint: "Selling to consumers" },
  { value: "both", label: "Both", hint: "Companies & consumers" },
];

const FIRST_CHANNEL_OPTIONS = [
  "Instagram / TikTok → WhatsApp",
  "Paid Ads → Landing Page",
  "LinkedIn / Outbound",
  "SEO / Free Guide",
  "Email / Broadcasts",
] as const;

type UploadedQuickDoc = {
  id: string;
  title: string;
  fileName: string;
  fileSize: number;
  text: string;
};

function guessInitialChannel(channelHint?: string): string {
  const lower = (channelHint ?? "").toLowerCase();
  if (!lower) return FIRST_CHANNEL_OPTIONS[0];
  if (lower.includes("linkedin") || lower.includes("outbound") || lower.includes("cold")) {
    return "LinkedIn / Outbound";
  }
  if (lower.includes("seo") || lower.includes("search") || lower.includes("blog") || lower.includes("guide")) {
    return "SEO / Free Guide";
  }
  if (lower.includes("email") || lower.includes("newsletter") || lower.includes("broadcast")) {
    return "Email / Broadcasts";
  }
  if (lower.includes("paid") || lower.includes("google ads") || lower.includes("meta ads") || lower.includes("landing")) {
    return "Paid Ads → Landing Page";
  }
  return FIRST_CHANNEL_OPTIONS[0];
}

function normalizeWebsiteForSubmit(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export type StrategyQuickSetupProps = {
  workspaceId?: Id<"workspaces">;
  canEdit: boolean;
  defaultCustomerType?: StrategyCustomerType;
  scanDefaults?: StrategyScanDefaults | null;
  onQuickSetupComplete?: (roadmapSessionId: Id<"strategySessions">) => void;
  onOpenCampaigns?: () => void;
  onOpenPlanningShelf?: () => void;
};

export function StrategyQuickSetup({
  workspaceId,
  canEdit,
  defaultCustomerType = "both",
  scanDefaults,
  onQuickSetupComplete,
  onOpenCampaigns,
  onOpenPlanningShelf,
}: StrategyQuickSetupProps) {
  const websiteId = useId();
  const socialId = useId();
  const fileInputId = useId();
  const mainOfferId = useId();
  const claimsId = useId();
  const goal90dId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const reportData = useQuery(
    api.strategy_report.getReport,
    workspaceId ? { workspaceId } : "skip",
  );
  const startReportScan = useMutation(api.strategy_report.startReportScan);
  const applyQuickSetupAnswers = useMutation(
    api.strategy_sessions.applyQuickSetupAnswers,
  );

  const report = reportData?.report ?? null;
  const reportStatus = report?.status ?? scanDefaults?.status ?? "empty";

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [websiteUrlDraft, setWebsiteUrlDraft] = useState<string | null>(null);
  const [socialHandleDraft, setSocialHandleDraft] = useState<string | null>(
    null,
  );
  const [uploadedDocs, setUploadedDocs] = useState<UploadedQuickDoc[]>([]);
  const [readingFileName, setReadingFileName] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [startingScan, setStartingScan] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const [mainOfferDraft, setMainOfferDraft] = useState<string | null>(null);
  const [customerTypeDraft, setCustomerTypeDraft] =
    useState<StrategyCustomerType | null>(null);
  const [claimsToAvoid, setClaimsToAvoid] = useState("");
  const [firstChannelDraft, setFirstChannelDraft] = useState<string | null>(
    null,
  );
  const [goal90d, setGoal90d] = useState("");
  const [confirming, setConfirming] = useState(false);

  const websiteUrl =
    websiteUrlDraft ??
    report?.sourceWebsiteUrl ??
    scanDefaults?.sourceWebsiteUrl ??
    "";
  const socialHandle =
    socialHandleDraft ??
    report?.sourceSocialHandle ??
    scanDefaults?.sourceSocialHandle ??
    "";
  const mainOffer =
    mainOfferDraft ??
    (report?.businessSummary?.coreOffer ||
      report?.quickAnswers?.whatYouSell ||
      "");
  const customerType = customerTypeDraft ?? defaultCustomerType;
  const firstChannel =
    firstChannelDraft ??
    guessInitialChannel(report?.channelsQuickWins?.topChannels?.[0]?.channel);

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || !canEdit || readingFileName) {
      return;
    }
    const remainingSlots = MAX_UPLOAD_DOCS - uploadedDocs.length;
    if (remainingSlots <= 0) {
      toast.error(`You can attach up to ${MAX_UPLOAD_DOCS} files here.`);
      return;
    }
    const files = Array.from(fileList).slice(0, remainingSlots);
    const nextDocs: UploadedQuickDoc[] = [];

    for (const file of files) {
      setReadingFileName(file.name);
      try {
        const parsed = await parseDocumentFile(file);
        const text = parsed.body.trim().slice(0, MAX_UPLOAD_TEXT_CHARS);
        if (!text) {
          toast.error(`"${file.name}" didn't contain any readable text.`);
          continue;
        }
        nextDocs.push({
          id: `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: parsed.title,
          fileName: parsed.fileName,
          fileSize: parsed.fileSize,
          text,
        });
      } catch (err) {
        toast.error(
          getErrorMessage(
            err,
            `Could not read "${file.name}". Please try a PDF, DOCX, TXT, or MD file.`,
          ),
        );
      }
    }

    setReadingFileName(null);
    if (nextDocs.length > 0) {
      setUploadedDocs((prev) =>
        [...prev, ...nextDocs].slice(0, MAX_UPLOAD_DOCS),
      );
      setLocalError(null);
    }
  };

  const handleStartScan = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!workspaceId || !canEdit || startingScan) return;

    const normalizedUrl = normalizeWebsiteForSubmit(websiteUrl);
    const cleanSocial = socialHandle.trim() || undefined;
    const hasDocs = uploadedDocs.length > 0;
    const hasExistingSources = Boolean(
      report?.sourceWebsiteUrl ||
        report?.sourceSocialHandle ||
        report?.sourceVaultDocIds?.length,
    );

    if (!normalizedUrl && !cleanSocial && !hasDocs && !hasExistingSources) {
      setLocalError(
        "Add your website URL, a social handle, or upload 1–3 docs so GIA knows where to start.",
      );
      return;
    }

    setLocalError(null);
    setStartingScan(true);
    try {
      await startReportScan({
        workspaceId,
        ...(normalizedUrl !== undefined ? { websiteUrl: normalizedUrl } : {}),
        ...(cleanSocial !== undefined ? { socialHandle: cleanSocial } : {}),
        ...(hasDocs
          ? {
              uploadedDocs: uploadedDocs.map((d) => ({
                title: d.title,
                text: d.text,
              })),
            }
          : {}),
      });
      setMainOfferDraft(null);
      setCustomerTypeDraft(null);
      setFirstChannelDraft(null);
      setIsRefreshing(false);
      toast.success("GIA started researching your business.");
    } catch (err) {
      const message = getErrorMessage(
        err,
        "Could not start research. Please check your website URL and try again.",
      );
      setLocalError(message);
      toast.error(message);
    } finally {
      setStartingScan(false);
    }
  };

  const handleConfirmSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || !canEdit || confirming) return;

    const cleanOffer = mainOffer.trim();
    const cleanGoal = goal90d.trim();
    if (!cleanOffer) {
      setLocalError("Please confirm your main offer in one line.");
      return;
    }
    if (!cleanGoal) {
      setLocalError("Please share your 90-day goal so GIA can focus your plan.");
      return;
    }

    setLocalError(null);
    setConfirming(true);
    try {
      const res = await applyQuickSetupAnswers({
        workspaceId,
        customerType,
        mainOffer: cleanOffer,
        ...(claimsToAvoid.trim() ? { claimsToAvoid: claimsToAvoid.trim() } : {}),
        firstChannel,
        goal90d: cleanGoal,
      });
      toast.success("Brand Memory updated and your 90-Day Plan is ready.");
      onQuickSetupComplete?.(res.createdSessionIds.roadmapId);
    } catch (err) {
      const message = getErrorMessage(
        err,
        "Could not create your strategy yet. Please try again.",
      );
      setLocalError(message);
      toast.error(message);
    } finally {
      setConfirming(false);
    }
  };

  const scanError =
    localError ?? report?.lastScanError ?? scanDefaults?.lastScanError ?? null;
  const lastUpdatedLabel = formatShortRelativeTime(
    report?.reportUpdatedAt ??
      report?.lastScannedAt ??
      scanDefaults?.reportUpdatedAt ??
      report?.updatedAt,
  );

  const errorBanner = scanError ? (
    <div
      role="alert"
      className="flex flex-wrap items-start justify-between gap-2.5 rounded-xl border border-border/70 bg-card/60 px-3.5 py-2.5 text-xs shadow-[inset_2.5px_0_0_#f59e0b]"
    >
      <div className="flex min-w-0 flex-1 items-start gap-2">
        <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-500" />
        <p className="min-w-0 leading-snug text-foreground/90">{scanError}</p>
      </div>
      {canEdit && workspaceId && reportStatus !== "scanning" && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={startingScan}
          onClick={() => void handleStartScan()}
          className="h-7 shrink-0 cursor-pointer gap-1 border-border/80 bg-background/80 px-2.5 text-[11px] text-foreground hover:bg-accent"
        >
          <RefreshCw className="size-3" />
          <span>Retry</span>
        </Button>
      )}
    </div>
  ) : null;

  // Loading state while fetching report initially
  if (workspaceId && reportData === undefined && !scanDefaults) {
    return (
      <section className="flex items-center gap-2.5 rounded-2xl border border-border/60 bg-card/40 p-5 text-xs text-muted-foreground">
        <Spinner className="size-4 text-primary" />
        <span>Checking your Brand Memory status…</span>
      </section>
    );
  }

  // Step 2 — Scanning
  if (reportStatus === "scanning") {
    return (
      <section
        aria-live="polite"
        className="space-y-3 rounded-2xl border border-primary/40 bg-card/50 p-5 shadow-[inset_2.5px_0_0_var(--primary)] ring-1 ring-primary/15"
      >
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80">
            <Spinner className="size-4 text-primary" />
          </div>
          <div className="min-w-0 space-y-1">
            <h2 className="text-sm font-semibold text-foreground">
              GIA is researching your business…
            </h2>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {report?.scanProgressLabel ??
                scanDefaults?.scanProgressLabel ??
                "Reading your website, checking real competitors online, and drafting your starting plan."}
            </p>
          </div>
        </div>
        <p className="pl-11 text-[11px] text-muted-foreground">
          Feel free to browse other tabs while GIA works — your draft will be
          waiting right here in about 2 minutes.
        </p>
      </section>
    );
  }

  // Ready state — Approved (unless user clicked Refresh)
  if (reportStatus === "approved" && !isRefreshing) {
    const summaryText =
      report?.businessSummary?.oneLiner ||
      report?.businessSummary?.coreOffer ||
      "Your business details, rivals, ideal buyer, and top channel are saved for your AI team.";

    return (
      <section className="space-y-3.5 rounded-2xl border border-border/60 bg-card/40 p-5">
        {errorBanner}

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="size-4" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-foreground">
                  Brand Memory ready
                </h2>
                {lastUpdatedLabel && (
                  <span className="text-[11px] text-muted-foreground">
                    · Updated {lastUpdatedLabel}
                  </span>
                )}
              </div>
              <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                {summaryText}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {canEdit && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setLocalError(null);
                setIsRefreshing(true);
              }}
              className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/70 px-3 text-xs font-medium text-foreground hover:bg-accent"
            >
              <RefreshCw className="size-3.5 text-muted-foreground" />
              <span>Refresh from Website / Docs</span>
            </Button>
          )}
          {(onOpenCampaigns || onOpenPlanningShelf) && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                if (onOpenCampaigns) {
                  onOpenCampaigns();
                } else {
                  onOpenPlanningShelf?.();
                }
              }}
              className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/70 px-3 text-xs font-medium text-foreground hover:bg-accent"
            >
              <span>Start a Campaign</span>
              <ArrowRight className="size-3.5" />
            </Button>
          )}
        </div>
      </section>
    );
  }

  // Step 3 — Guided Confirmation (draft ready, unless user opened Refresh)
  if (reportStatus === "draft" && !isRefreshing && report) {
    const rivalNames =
      report.marketCompetitors?.competitors
        ?.map((c) => c.name)
        .filter(Boolean)
        .slice(0, 3) ?? [];
    const topChannel = report.channelsQuickWins?.topChannels?.[0];

    const previewCards = [
      {
        label: "What you sell",
        body:
          report.businessSummary?.oneLiner ||
          report.businessSummary?.coreOffer ||
          report.businessSummary?.headline ||
          "Draft not captured yet — confirm below.",
        needsConfirm: Boolean(report.businessSummary?.needsConfirm),
      },
      {
        label: "Competitors spotted",
        body:
          rivalNames.length > 0
            ? rivalNames.join(", ")
            : report.marketCompetitors?.biggestOpportunity ||
              "No rivals listed yet — you can refine later in Research.",
        needsConfirm: Boolean(report.marketCompetitors?.needsConfirm),
      },
      {
        label: "Ideal buyer",
        body:
          report.icpOffer?.primaryBuyer ||
          report.icpOffer?.roleOrProfile ||
          "Draft buyer profile ready to confirm.",
        needsConfirm: Boolean(report.icpOffer?.needsConfirm),
      },
      {
        label: "Top channel",
        body: topChannel
          ? `${topChannel.channel} — ${topChannel.whyItFits}`
          : "Pick your first focus channel below.",
        needsConfirm: Boolean(report.channelsQuickWins?.needsConfirm),
      },
    ];

    return (
      <section className="space-y-5 rounded-2xl border border-border/60 bg-card/40 p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-primary" />
              <h2 className="text-sm font-semibold text-foreground">
                Quick check before we create your strategy
              </h2>
            </div>
            <p className="text-xs text-muted-foreground">
              Here&apos;s what GIA spotted. Answer 5 quick lines and we&apos;ll
              save your Brand Memory and build your 90-Day Plan.
            </p>
          </div>
          {canEdit && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setLocalError(null);
                setIsRefreshing(true);
              }}
              className="h-7 shrink-0 cursor-pointer gap-1.5 border-border/80 bg-background/80 px-2.5 text-xs font-medium text-foreground hover:bg-accent"
            >
              <RefreshCw className="size-3 text-primary" />
              <span>Re-scan sources</span>
            </Button>
          )}
        </div>

        {errorBanner}

        {/* 4-Card AI Draft Preview */}
        <div className="@container">
          <div className="grid grid-cols-1 gap-2.5 @[480px]:grid-cols-2">
            {previewCards.map((card) => (
              <div
                key={card.label}
                className="space-y-1.5 rounded-xl border border-border/50 bg-background/60 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-foreground">
                    {card.label}
                  </span>
                  {card.needsConfirm && (
                    <span className="shrink-0 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                      Needs confirm
                    </span>
                  )}
                </div>
                <p className="line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
                  {card.body}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* 5 Guided Confirmation Questions */}
        <form
          onSubmit={(e) => void handleConfirmSetup(e)}
          className="space-y-4 border-t border-border/60 pt-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor={mainOfferId} className="text-xs font-medium">
              1. Main offer
            </Label>
            <Input
              id={mainOfferId}
              disabled={!canEdit || confirming}
              value={mainOffer}
              onChange={(e) => setMainOfferDraft(e.target.value)}
              placeholder="What's the main product or service you want to grow?"
              className="h-9 rounded-xl border-border/70 bg-background text-xs focus-visible:border-primary/60"
            />
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-foreground">
              2. Customer focus
            </span>
            <div className="flex flex-wrap gap-1.5">
              {CUSTOMER_TYPE_OPTIONS.map((opt) => {
                const active = customerType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={!canEdit || confirming}
                    onClick={() => setCustomerTypeDraft(opt.value)}
                    title={opt.hint}
                    className={cn(
                      "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                      active
                        ? "border-primary/50 bg-primary/10 font-semibold text-foreground shadow-[inset_2.5px_0_0_var(--primary)] ring-1 ring-primary/15"
                        : "border-border/50 bg-background/60 text-muted-foreground hover:bg-accent/50 hover:text-foreground",
                    )}
                  >
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={claimsId} className="text-xs font-medium">
              3. Claims or words to avoid{" "}
              <span className="font-normal text-muted-foreground">
                (optional)
              </span>
            </Label>
            <Input
              id={claimsId}
              disabled={!canEdit || confirming}
              value={claimsToAvoid}
              onChange={(e) => setClaimsToAvoid(e.target.value)}
              placeholder='e.g., No "guaranteed results", skip stiff corporate jargon'
              className="h-9 rounded-xl border-border/70 bg-background text-xs focus-visible:border-primary/60"
            />
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-foreground">
              4. First channel to focus on
            </span>
            <div className="flex flex-wrap gap-1.5">
              {FIRST_CHANNEL_OPTIONS.map((channel) => {
                const active = firstChannel === channel;
                return (
                  <button
                    key={channel}
                    type="button"
                    disabled={!canEdit || confirming}
                    onClick={() => setFirstChannelDraft(channel)}
                    className={cn(
                      "inline-flex h-8 cursor-pointer items-center rounded-lg border px-2.5 text-[11px] transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                      active
                        ? "border-primary/50 bg-primary/10 font-semibold text-foreground shadow-[inset_2.5px_0_0_var(--primary)] ring-1 ring-primary/15"
                        : "border-border/50 bg-background/60 text-muted-foreground hover:bg-accent/50 hover:text-foreground",
                    )}
                  >
                    {channel}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={goal90dId} className="text-xs font-medium">
              5. 90-day goal
            </Label>
            <Input
              id={goal90dId}
              disabled={!canEdit || confirming}
              value={goal90d}
              onChange={(e) => setGoal90d(e.target.value)}
              placeholder="e.g., 30 qualified leads/month"
              className="h-9 rounded-xl border-border/70 bg-background text-xs focus-visible:border-primary/60"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Button
              type="submit"
              size="sm"
              variant="outline"
              disabled={!canEdit || !workspaceId || confirming}
              className="h-9 cursor-pointer gap-1.5 rounded-xl border-border/80 bg-card/80 px-4 text-xs font-medium text-foreground hover:bg-accent"
            >
              {confirming ? (
                <>
                  <Spinner className="size-3.5" />
                  <span>Creating your strategy…</span>
                </>
              ) : (
                <>
                  <Sparkles className="size-3.5 text-primary" />
                  <span>Confirm &amp; Create My Strategy</span>
                </>
              )}
            </Button>
          </div>
        </form>
      </section>
    );
  }

  // Step 1 — Input (empty / refreshing)
  return (
    <section className="space-y-4 rounded-2xl border border-border/60 bg-card/40 p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground">
              {isRefreshing
                ? "Refresh Brand Memory from Website / Docs"
                : "15-Minute Quick Setup"}
            </h2>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            GIA reads your site, checks real competitors online, and drafts your
            Research &amp; 90-Day Plan in ~2 minutes.
          </p>
        </div>
        {isRefreshing && (
          <button
            type="button"
            onClick={() => {
              setLocalError(null);
              setIsRefreshing(false);
            }}
            className="shrink-0 cursor-pointer text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Cancel
          </button>
        )}
      </div>

      {errorBanner}

      <form onSubmit={(e) => void handleStartScan(e)} className="space-y-3.5">
        <div className="@container">
          <div className="grid grid-cols-1 gap-3 @[480px]:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={websiteId} className="text-xs font-medium">
                Website URL
              </Label>
              <div className="relative">
                <Globe className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id={websiteId}
                  type="text"
                  inputMode="url"
                  autoComplete="url"
                  disabled={!canEdit || startingScan}
                  placeholder="https://yourbusiness.com"
                  value={websiteUrl}
                  onChange={(e) => {
                    setWebsiteUrlDraft(e.target.value);
                    if (localError) setLocalError(null);
                  }}
                  className="h-9 rounded-xl border-border/70 bg-background pl-8 text-xs focus-visible:border-primary/60"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={socialId} className="text-xs font-medium">
                Social handle{" "}
                <span className="font-normal text-muted-foreground">
                  (optional)
                </span>
              </Label>
              <Input
                id={socialId}
                type="text"
                disabled={!canEdit || startingScan}
                placeholder="@yourbrand"
                value={socialHandle}
                onChange={(e) => setSocialHandleDraft(e.target.value)}
                className="h-9 rounded-xl border-border/70 bg-background text-xs focus-visible:border-primary/60"
              />
            </div>
          </div>
        </div>

        {/* Upload 1–3 docs dropzone */}
        <div
          onDragOver={(e) => {
            if (!canEdit || readingFileName || startingScan) return;
            if (e.dataTransfer?.types?.includes("Files")) {
              e.preventDefault();
              setDragOver(true);
            }
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            setDragOver(false);
            if (!canEdit || readingFileName || startingScan) return;
            const files = e.dataTransfer?.files;
            if (files && files.length > 0) {
              e.preventDefault();
              void handleFilesSelected(files);
            }
          }}
          className={cn(
            "space-y-2.5 rounded-xl border border-dashed px-3.5 py-3 transition-colors",
            dragOver
              ? "border-primary/70 bg-primary/10"
              : "border-border/70 bg-background/50",
          )}
        >
          <input
            ref={fileInputRef}
            id={fileInputId}
            type="file"
            multiple
            accept={ACCEPTED_DOCUMENT_EXTENSIONS}
            className="hidden"
            onChange={(e) => {
              void handleFilesSelected(e.target.files);
              e.target.value = "";
            }}
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 space-y-0.5">
              <p className="text-xs font-medium text-foreground">
                Add 1–3 company docs{" "}
                <span className="font-normal text-muted-foreground">
                  (optional)
                </span>
              </p>
              <p className="text-[11px] text-muted-foreground">
                {readingFileName
                  ? `Reading ${readingFileName}…`
                  : "Drop or pick PDF, DOCX, TXT, or MD files (pitch deck, brochure, notes)."}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={
                !canEdit ||
                Boolean(readingFileName) ||
                startingScan ||
                uploadedDocs.length >= MAX_UPLOAD_DOCS
              }
              onClick={() => fileInputRef.current?.click()}
              className="h-8 shrink-0 cursor-pointer gap-1.5 rounded-lg border-border/80 bg-card/70 px-3 text-xs text-foreground hover:bg-accent"
            >
              {readingFileName ? (
                <Spinner className="size-3.5" />
              ) : (
                <Upload className="size-3.5" />
              )}
              <span>
                {readingFileName
                  ? "Reading…"
                  : `Upload (${uploadedDocs.length}/${MAX_UPLOAD_DOCS})`}
              </span>
            </Button>
          </div>

          {uploadedDocs.length > 0 && (
            <ul className="space-y-1.5 border-t border-border/50 pt-2">
              {uploadedDocs.map((doc) => (
                <li
                  key={doc.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border/50 bg-card/60 px-2.5 py-1.5 text-[11px]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <FileText className="size-3.5 shrink-0 text-primary/80" />
                    <span className="truncate font-medium text-foreground">
                      {doc.fileName}
                    </span>
                    <span className="shrink-0 text-muted-foreground tabular-nums">
                      {formatFileSize(doc.fileSize)}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${doc.fileName}`}
                    onClick={() =>
                      setUploadedDocs((prev) =>
                        prev.filter((item) => item.id !== doc.id),
                      )
                    }
                    className="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  >
                    <X className="size-3" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="submit"
            size="sm"
            variant="outline"
            disabled={!canEdit || !workspaceId || startingScan || Boolean(readingFileName)}
            className="h-9 cursor-pointer gap-1.5 rounded-xl border-border/80 bg-card/80 px-4 text-xs font-medium text-foreground hover:bg-accent"
          >
            {startingScan ? (
              <>
                <Spinner className="size-3.5" />
                <span>Starting research…</span>
              </>
            ) : (
              <>
                <Sparkles className="size-3.5 text-primary" />
                <span>Scan &amp; Research with GIA</span>
              </>
            )}
          </Button>
        </div>
      </form>
    </section>
  );
}
