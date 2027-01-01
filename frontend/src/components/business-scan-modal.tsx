import { useEffect, useId, useMemo, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  FolderSearch,
  Globe,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import type {
  BlueprintCustomerType,
  WorkspaceBlueprint,
} from "@/convex/lib/workspace_blueprint.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import {
  ACCEPTED_DOCUMENT_EXTENSIONS,
  formatFileSize,
  parseDocumentFile,
} from "@/lib/document-parser.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";

type UploadedScanDoc = {
  id: string;
  title: string;
  text: string;
  fileName: string;
  fileSize: number;
};

type ApplySections = {
  applySettings: boolean;
  applyPipelineAndCatalog: boolean;
  applyQuoteWidgetAndBooking: boolean;
  applyKnowledgeAndRules: boolean;
  applyStarterAgent: boolean;
  applyTailoredDemoData: boolean;
};

const DEFAULT_SECTIONS: ApplySections = {
  applySettings: true,
  applyPipelineAndCatalog: true,
  applyQuoteWidgetAndBooking: true,
  applyKnowledgeAndRules: true,
  applyStarterAgent: true,
  applyTailoredDemoData: true,
};

const CUSTOMER_FOCUS_OPTIONS: Array<{ value: BlueprintCustomerType; label: string }> = [
  { value: "b2c", label: "B2C (Consumers)" },
  { value: "b2b", label: "B2B (Businesses)" },
  { value: "both", label: "Both" },
];

const SCAN_STATUS_STEPS = [
  "Reading your website and uploaded documents...",
  "Extracting products, pricing, and brand tone...",
  "Drafting your sales pipeline, quote calculator, and AI teammate...",
  "Finalizing your tailored workspace blueprint...",
];

const MAX_UPLOAD_FILES = 5;

export default function BusinessScanModal({
  open,
  onOpenChange,
  workspaceId,
  blueprintId: initialBlueprintId,
  sourceMessageId,
  defaultTransitionToTour = false,
  initialWebsiteUrl,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: Id<"workspaces">;
  blueprintId?: Id<"workspaceBlueprints">;
  sourceMessageId?: Id<"roomMessages">;
  defaultTransitionToTour?: boolean;
  initialWebsiteUrl?: string;
}) {
  const baseId = useId();
  const websiteId = `${baseId}-website`;
  const fileInputId = `${baseId}-files`;
  const notesId = `${baseId}-notes`;
  const industryId = `${baseId}-industry`;
  const progressId = `${baseId}-scan-progress`;
  const bizNameId = `${baseId}-biz-name`;
  const currencyId = `${baseId}-currency`;
  const summaryId = `${baseId}-summary`;
  const agentNameId = `${baseId}-agent-name`;

  const workspace = useQuery(api.workspaces.get, open ? { workspaceId } : "skip");
  const membership = useQuery(api.members.getMyMembership, open ? { workspaceId } : "skip");
  const loadedBlueprint = useQuery(
    api.business_scan.getBlueprint,
    open && initialBlueprintId ? { blueprintId: initialBlueprintId } : "skip",
  );

  const scanBusiness = useAction(api.business_scan.scanBusiness);
  const applyWorkspaceBlueprint = useMutation(api.business_scan.applyWorkspaceBlueprint);

  const isAdmin = membership?.role === "owner" || membership?.role === "admin";

  // Scan Input states
  const [websiteUrl, setWebsiteUrl] = useState(initialWebsiteUrl ?? "");
  const [uploadedDocs, setUploadedDocs] = useState<UploadedScanDoc[]>([]);
  const [parsingFiles, setParsingFiles] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [ownerPrompt, setOwnerPrompt] = useState("");
  const [businessTypeInput, setBusinessTypeInput] = useState<string | null>(null);
  const [customerTypeOverride, setCustomerTypeOverride] = useState<BlueprintCustomerType | null>(null);

  // Scanning progress state
  const [scanning, setScanning] = useState(false);
  const [scanTick, setScanTick] = useState(0);

  // Scan result & preview editing state
  const [freshScanResult, setFreshScanResult] = useState<{
    blueprintId: Id<"workspaceBlueprints">;
    blueprint: WorkspaceBlueprint;
  } | null>(null);
  const [showInputsOverride, setShowInputsOverride] = useState(false);
  const [editedDraft, setEditedDraft] = useState<{
    key: string;
    blueprint: WorkspaceBlueprint;
  } | null>(null);
  const [includeSampleData, setIncludeSampleData] = useState(true);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    if (!scanning) return;
    const timer = window.setInterval(() => {
      setScanTick((prev) => prev + 1);
    }, 1800);
    return () => window.clearInterval(timer);
  }, [scanning]);

  const effectiveBusinessType =
    businessTypeInput ??
    (workspace?.industry && workspace.industry.toLowerCase() !== "blank"
      ? workspace.industry
      : "");
  const effectiveCustomerType: BlueprintCustomerType =
    customerTypeOverride ?? (workspace?.customerType as BlueprintCustomerType | undefined) ?? "both";

  const sourceBlueprintResult = useMemo(() => {
    if (initialBlueprintId) {
      if (!loadedBlueprint) return null;
      return {
        key: `loaded:${loadedBlueprint._id}`,
        blueprintId: loadedBlueprint._id,
        blueprint: loadedBlueprint.blueprint,
      };
    }
    if (freshScanResult && !showInputsOverride) {
      return {
        key: `fresh:${freshScanResult.blueprintId}`,
        blueprintId: freshScanResult.blueprintId,
        blueprint: freshScanResult.blueprint,
      };
    }
    return null;
  }, [initialBlueprintId, loadedBlueprint, freshScanResult, showInputsOverride]);

  const activeBlueprint = sourceBlueprintResult
    ? editedDraft?.key === sourceBlueprintResult.key
      ? editedDraft.blueprint
      : sourceBlueprintResult.blueprint
    : null;

  const isPreviewMode = Boolean(initialBlueprintId || (freshScanResult && !showInputsOverride));
  const scanProgressValue = Math.min(92, 18 + scanTick * 18);
  const scanStatusMessage =
    SCAN_STATUS_STEPS[Math.min(SCAN_STATUS_STEPS.length - 1, scanTick)] ?? SCAN_STATUS_STEPS[0];

  const updateDraftBlueprint = (updater: (prev: WorkspaceBlueprint) => WorkspaceBlueprint) => {
    if (!sourceBlueprintResult || !activeBlueprint) return;
    setEditedDraft({
      key: sourceBlueprintResult.key,
      blueprint: updater(activeBlueprint),
    });
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const remainingSlots = MAX_UPLOAD_FILES - uploadedDocs.length;
    if (remainingSlots <= 0) {
      toast.info(`You can attach up to ${MAX_UPLOAD_FILES} files per scan.`);
      return;
    }
    const files = Array.from(fileList).slice(0, remainingSlots);
    setParsingFiles(true);
    try {
      const parsed: UploadedScanDoc[] = [];
      for (const file of files) {
        try {
          const doc = await parseDocumentFile(file);
          parsed.push({
            id: `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title: doc.title,
            text: doc.body,
            fileName: doc.fileName,
            fileSize: doc.fileSize,
          });
        } catch (err) {
          toast.error(getErrorMessage(err, `Could not read ${file.name}`));
        }
      }
      if (parsed.length > 0) {
        setUploadedDocs((prev) => [...prev, ...parsed].slice(0, MAX_UPLOAD_FILES));
        toast.success(`Added ${parsed.length} ${parsed.length === 1 ? "document" : "documents"}`);
      }
    } finally {
      setParsingFiles(false);
    }
  };

  const hasAnyScanInput = Boolean(
    websiteUrl.trim() || uploadedDocs.length > 0 || ownerPrompt.trim(),
  );

  const handleRunScan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (scanning || !isAdmin) return;
    if (!hasAnyScanInput) {
      toast.error("Add a website URL, document, or short description to scan.");
      return;
    }
    setScanning(true);
    setScanTick(0);
    setShowInputsOverride(false);
    try {
      const res = await scanBusiness({
        workspaceId,
        websiteUrl: websiteUrl.trim() || undefined,
        documents:
          uploadedDocs.length > 0
            ? uploadedDocs.map((d) => ({
                title: d.title,
                text: d.text,
                fileName: d.fileName,
              }))
            : undefined,
        ownerPrompt: ownerPrompt.trim() || undefined,
        businessTypeLabel: effectiveBusinessType.trim() || undefined,
        customerTypeOverride: effectiveCustomerType,
      });
      setFreshScanResult({
        blueprintId: res.blueprintId,
        blueprint: res.blueprint,
      });
      setEditedDraft(null);
      toast.success("Business blueprint ready to review!");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not scan your business right now"));
    } finally {
      setScanning(false);
    }
  };

  const handleApplyBlueprint = async () => {
    if (!activeBlueprint || !sourceBlueprintResult || applying || !isAdmin) return;
    setApplying(true);
    try {
      const res = await applyWorkspaceBlueprint({
        workspaceId,
        blueprintId: sourceBlueprintResult.blueprintId,
        blueprint: activeBlueprint,
        sections: {
          ...DEFAULT_SECTIONS,
          applyTailoredDemoData: includeSampleData,
        },
        businessTypeLabel: effectiveBusinessType.trim() || undefined,
        sourceMessageId,
        transitionToTour: defaultTransitionToTour,
      });
      const reportNote = res.strategyReportQueued
        ? " Your Marketing Executive Report is drafting in the background!"
        : "";
      if (res.skippedAgentReason) {
        const trimmedReason = res.skippedAgentReason.trim();
        const sep = /[.!?]$/.test(trimmedReason) ? "" : ".";
        toast.info(
          `Applied setup, but skipped Starter Agent: ${trimmedReason}${reportNote ? `${sep}${reportNote}` : ""}`,
        );
      } else {
        toast.success(
          `${
            defaultTransitionToTour
              ? "Workspace configured! Starting your guided tour..."
              : "Workspace blueprint and tailored sample data applied!"
          }${reportNote}`,
        );
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not apply workspace blueprint"));
    } finally {
      setApplying(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "max-h-[88vh] overflow-y-auto p-5",
          isPreviewMode ? "sm:max-w-2xl" : "sm:max-w-lg",
        )}
      >
        <DialogHeader className="space-y-1">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Sparkles className="size-4 text-primary" />
            <span>{isPreviewMode ? "Review & Apply Your Business Blueprint" : "Scan My Business"}</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            {isPreviewMode
              ? "Review the tailored workspace setup below, edit key details, and choose what to apply."
              : "Share your website, brochures, or a quick note — we'll draft your workspace setup in seconds."}
          </DialogDescription>
        </DialogHeader>

        {!isAdmin && membership !== undefined && (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
            Only Workspace Owners and Admins can scan or apply business-wide blueprints.
          </div>
        )}

        {isPreviewMode ? (
          activeBlueprint === null ? (
            <div className="space-y-3 py-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-32 w-full" />
              <Skeleton className="h-36 w-full" />
            </div>
          ) : (
            <div className="space-y-5">
              {/* Industry & Sources Bar */}
              <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs">
                <Badge variant="secondary" className="capitalize">
                  {activeBlueprint.detectedIndustry === "realestate"
                    ? "Real Estate"
                    : activeBlueprint.detectedIndustry}
                </Badge>
                <Badge variant="outline" className="uppercase">
                  {activeBlueprint.customerType}
                </Badge>
                {activeBlueprint.sourcesUsed.map((src, i) => (
                  <span
                    key={`${src.kind}-${src.label}-${i}`}
                    className="rounded-full bg-background px-2 py-0.5 text-[11px] text-muted-foreground border"
                  >
                    {src.label}
                  </span>
                ))}
              </div>

              {activeBlueprint.warnings.length > 0 && (
                <div className="space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
                  <div className="flex items-center gap-1.5 font-medium">
                    <AlertTriangle className="size-3.5 shrink-0" />
                    <span>Notes from your scan</span>
                  </div>
                  <ul className="list-disc space-y-0.5 pl-4 text-[11px]">
                    {activeBlueprint.warnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Editable Core Details */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor={bizNameId} className="text-xs">
                    Business Name
                  </Label>
                  <Input
                    id={bizNameId}
                    maxLength={60}
                    disabled={!isAdmin || applying}
                    value={activeBlueprint.settings.businessName}
                    onChange={(e) =>
                      updateDraftBlueprint((prev) => ({
                        ...prev,
                        settings: { ...prev.settings, businessName: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={currencyId} className="text-xs">
                    Default Currency
                  </Label>
                  <Input
                    id={currencyId}
                    maxLength={10}
                    disabled={!isAdmin || applying}
                    value={activeBlueprint.settings.defaultCurrency}
                    onChange={(e) =>
                      updateDraftBlueprint((prev) => ({
                        ...prev,
                        settings: {
                          ...prev.settings,
                          defaultCurrency: e.target.value.toUpperCase(),
                        },
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={agentNameId} className="text-xs">
                    Starter Teammate Name
                  </Label>
                  <Input
                    id={agentNameId}
                    maxLength={60}
                    disabled={!isAdmin || applying}
                    value={activeBlueprint.starterAgent.name}
                    onChange={(e) =>
                      updateDraftBlueprint((prev) => ({
                        ...prev,
                        starterAgent: { ...prev.starterAgent, name: e.target.value },
                      }))
                    }
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor={summaryId} className="text-xs">
                  Business Summary
                </Label>
                <Textarea
                  id={summaryId}
                  rows={2}
                  disabled={!isAdmin || applying}
                  value={activeBlueprint.summary}
                  onChange={(e) =>
                    updateDraftBlueprint((prev) => ({
                      ...prev,
                      summary: e.target.value,
                    }))
                  }
                />
              </div>

              {/* Clean Sample Data Choice Card (no noisy preview tabs) */}
              <div className="space-y-3 rounded-xl border border-border/80 bg-muted/20 p-3.5">
                <div className="space-y-1">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Sparkles className="size-3.5 text-primary" />
                    <span>Tailored Sample Data Ready</span>
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    We&apos;ve prepared sample data tailored for{" "}
                    <strong className="text-foreground">
                      {activeBlueprint.settings.businessName.trim() || "your company"}
                    </strong>{" "}
                    across Inbox, Pipeline, Contacts, Booking Calendar, Catalog, and starter
                    Marketing so your screens aren&apos;t blank when you log in.
                  </p>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={!isAdmin || applying}
                    onClick={() => setIncludeSampleData(true)}
                    className={cn(
                      "flex cursor-pointer flex-col items-start gap-0.5 rounded-lg border px-3 py-2.5 text-left transition",
                      includeSampleData
                        ? "border-primary/60 bg-primary/10 text-foreground"
                        : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground",
                    )}
                  >
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <span>Use tailored sample data</span>
                      <span className="rounded bg-primary/20 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                        Recommended
                      </span>
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      Pre-fill screens so you can explore right away.
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={!isAdmin || applying}
                    onClick={() => setIncludeSampleData(false)}
                    className={cn(
                      "flex cursor-pointer flex-col items-start gap-0.5 rounded-lg border px-3 py-2.5 text-left transition",
                      !includeSampleData
                        ? "border-primary/60 bg-primary/10 text-foreground"
                        : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground",
                    )}
                  >
                    <span className="text-xs font-semibold text-foreground">
                      Start with empty screens
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      Skip sample data and add your real records.
                    </span>
                  </button>
                </div>

                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  {includeSampleData ? (
                    <>
                      <strong className="text-foreground">How to remove later:</strong> Open{" "}
                      <strong className="text-foreground">
                        Settings → Company Defaults → Sample Data
                      </strong>{" "}
                      and click <strong className="text-foreground">Clear All Sample Data</strong>{" "}
                      (or use the top bar on any tab). Your real records are always kept safe.
                    </>
                  ) : (
                    <>
                      Your company details, Knowledge Vault, and starter AI teammate will still be
                      set up. You can ask GIA for sample data anytime later.
                    </>
                  )}
                </p>
              </div>

              <DialogFooter className="gap-2 sm:justify-between">
                <div>
                  {!initialBlueprintId && (
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={applying}
                      onClick={() => setShowInputsOverride(true)}
                    >
                      Back to Inputs
                    </Button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={applying}
                    onClick={() => onOpenChange(false)}
                  >
                    Close
                  </Button>
                  {isAdmin && (
                    <Button
                      type="button"
                      disabled={applying}
                      onClick={() => void handleApplyBlueprint()}
                      className="gap-1.5"
                    >
                      {applying ? (
                        <Spinner className="size-3.5" />
                      ) : (
                        <CheckCircle2 className="size-3.5" />
                      )}
                      <span>
                        {applying
                          ? "Applying..."
                          : defaultTransitionToTour
                            ? "Apply Blueprint & Start Tour"
                            : "Apply to Workspace"}
                      </span>
                    </Button>
                  )}
                </div>
              </DialogFooter>
            </div>
          )
        ) : (
          <form onSubmit={(e) => void handleRunScan(e)} className="space-y-3">
            {scanning && (
              <div className="space-y-1.5 rounded-lg border border-primary/30 bg-primary/5 p-3">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor={progressId} className="text-xs font-semibold text-primary">
                    Scanning your business sources
                  </label>
                  <span className="text-[11px] font-medium text-primary tabular-nums">
                    {scanProgressValue}%
                  </span>
                </div>
                <progress
                  id={progressId}
                  max={100}
                  value={scanProgressValue}
                  className="scan-progress h-2 w-full"
                />
                <p role="status" aria-live="polite" className="text-xs text-muted-foreground">
                  {scanStatusMessage}
                </p>
              </div>
            )}

            {/* Website URL */}
            <div className="space-y-1">
              <Label htmlFor={websiteId} className="flex items-center gap-1.5 text-xs">
                <Globe className="size-3.5 text-primary" />
                <span>Company Website URL</span>
              </Label>
              <Input
                id={websiteId}
                type="url"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                disabled={scanning || !isAdmin}
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://yourcompany.com"
                className="h-9 text-xs"
              />
            </div>

            {/* File Upload Dropzone */}
            <div className="space-y-1.5">
              <Label htmlFor={fileInputId} className="flex items-center gap-1.5 text-xs">
                <FileText className="size-3.5 text-primary" />
                <span>Brochures, Price Lists, or Decks (up to {MAX_UPLOAD_FILES} files)</span>
              </Label>
              <label
                htmlFor={fileInputId}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!scanning && isAdmin) setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  if (!scanning && isAdmin) {
                    void handleFilesSelected(e.dataTransfer.files);
                  }
                }}
                className={cn(
                  "flex cursor-pointer items-center gap-2.5 rounded-lg border border-dashed px-3 py-2.5 transition focus-within:ring-2 focus-within:ring-ring",
                  dragOver
                    ? "border-primary bg-primary/10"
                    : "border-border bg-muted/20 hover:border-primary/50 hover:bg-muted/40",
                  (scanning || !isAdmin) && "pointer-events-none opacity-60",
                )}
              >
                <input
                  id={fileInputId}
                  type="file"
                  multiple
                  accept={ACCEPTED_DOCUMENT_EXTENSIONS}
                  disabled={scanning || parsingFiles || !isAdmin}
                  onChange={(e) => {
                    void handleFilesSelected(e.target.files);
                    e.target.value = "";
                  }}
                  className="sr-only"
                />
                {parsingFiles ? (
                  <Spinner className="size-4 shrink-0 text-primary" />
                ) : (
                  <UploadCloud className="size-4 shrink-0 text-muted-foreground" />
                )}
                <div className="min-w-0 flex-1 text-left">
                  <p className="truncate text-xs font-medium text-foreground">
                    {parsingFiles
                      ? "Reading your documents..."
                      : "Drop PDF, DOCX, XLSX, CSV, TXT, or MD — or click to browse"}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Parsed securely in your browser
                  </p>
                </div>
              </label>

              {uploadedDocs.length > 0 && (
                <div className="space-y-1">
                  {uploadedDocs.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-2 rounded-md border bg-background px-2.5 py-1 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <FileSpreadsheet className="size-3.5 shrink-0 text-primary" />
                        <span className="truncate font-medium">{doc.fileName}</span>
                        <span className="shrink-0 text-[11px] text-muted-foreground">
                          {formatFileSize(doc.fileSize)}
                        </span>
                      </div>
                      <ConfirmDeleteButton
                        itemName={doc.fileName}
                        itemType="document"
                        title="Remove uploaded document?"
                        description={`Remove "${doc.fileName}" from this business scan? You can upload it again anytime.`}
                        confirmLabel="Remove"
                        ariaLabel={`Remove ${doc.fileName}`}
                        disabled={scanning}
                        className="size-6 cursor-pointer text-muted-foreground hover:bg-muted hover:text-destructive"
                        onConfirm={() =>
                          setUploadedDocs((prev) => prev.filter((d) => d.id !== doc.id))
                        }
                      >
                        <Trash2 className="size-3.5" />
                      </ConfirmDeleteButton>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Owner Notes */}
            <div className="space-y-1">
              <Label htmlFor={notesId} className="flex items-center gap-1.5 text-xs">
                <Bot className="size-3.5 text-primary" />
                <span>Quick Notes (Optional)</span>
              </Label>
              <Textarea
                id={notesId}
                rows={2}
                disabled={scanning || !isAdmin}
                value={ownerPrompt}
                onChange={(e) => setOwnerPrompt(e.target.value)}
                placeholder="e.g. Aesthetic clinic in Jakarta with 3 locations focused on laser packages..."
                className="min-h-0 resize-none text-xs"
              />
            </div>

            {/* Business Type & Customer Focus */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor={industryId} className="text-xs">
                  Business Type / Industry (Optional)
                </Label>
                <Input
                  id={industryId}
                  value={effectiveBusinessType}
                  disabled={scanning || !isAdmin}
                  onChange={(e) => setBusinessTypeInput(e.target.value)}
                  placeholder="e.g. Corporate Training & Consulting"
                  className="h-9 text-xs"
                />
              </div>

              <fieldset className="space-y-1.5">
                <legend className="text-xs font-medium leading-none">Customer Focus</legend>
                <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                  {CUSTOMER_FOCUS_OPTIONS.map((opt) => {
                    const radioId = `${baseId}-cust-${opt.value}`;
                    const checked = effectiveCustomerType === opt.value;
                    return (
                      <div key={opt.value}>
                        <input
                          id={radioId}
                          type="radio"
                          name={`${baseId}-customer-type`}
                          value={opt.value}
                          checked={checked}
                          disabled={scanning || !isAdmin}
                          onChange={() => setCustomerTypeOverride(opt.value)}
                          className="sr-only"
                        />
                        <label
                          htmlFor={radioId}
                          className={cn(
                            "flex h-9 cursor-pointer items-center justify-center rounded-md border px-2 text-center text-[11px] font-medium transition-colors",
                            checked
                              ? "border-primary bg-primary/10 text-primary"
                              : "bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground",
                          )}
                        >
                          {opt.label}
                        </label>
                      </div>
                    );
                  })}
                </div>
              </fieldset>
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={scanning}
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              {isAdmin && (
                <Button
                  type="submit"
                  disabled={scanning || parsingFiles}
                  className="gap-1.5"
                >
                  {scanning ? (
                    <Spinner className="size-3.5" />
                  ) : (
                    <FolderSearch className="size-3.5" />
                  )}
                  <span>{scanning ? "Scanning..." : "Scan & Draft Blueprint"}</span>
                </Button>
              )}
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
