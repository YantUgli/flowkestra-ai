import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAction } from "convex/react";
import {
  ArrowLeft,
  BookmarkPlus,
  Check,
  Copy,
  FileDown,
  Link2,
  Pencil,
  Presentation,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  BRIEF_FORMAT_LABELS,
  formatBriefGroupsAsPlainText,
  type BriefCard,
  type BriefGroup,
} from "@/convex/lib/brief_templates.ts";
import { FormattedCardText } from "@/components/formatted-card-text.tsx";
import { PresentationOverlayShell } from "@/components/presentation-chrome.tsx";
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
import { Spinner } from "@/components/ui/spinner.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import {
  ExecutiveDocumentExportDialog,
  type ExecutiveDocumentExportInput,
  type ExecutiveDocumentExportLabels,
} from "../strategy-room/strategy-session-export-dialog.tsx";
import {
  EditableDocumentHeader,
  type DocumentMetadataPatch,
} from "../shared/editable-document-header.tsx";
import type { BriefDoc, StrategyCustomerType } from "./brief-types.ts";

const CLIENT_BRIEF_EXPORT_LABELS: ExecutiveDocumentExportLabels = {
  dialogTitle: "Client Brief PDF Preview",
  documentKindLabel: "Client Brief",
  activeStatusLabel: "Ready for Creative",
  draftStatusLabel: "Draft",
  summaryHeading: "Creative Summary",
  summaryToggleLabel: "Creative Summary & Next Steps",
  summaryPlaceholderText: "Grounded in completed brief sections",
  emptySectionPlaceholder: "Pending input before creative handoff.",
  openSectionsHeading: "Open Sections — Complete Before Creative Handoff",
  filenameSuffix: "client-brief",
  downloadSuccessText: "Client Brief PDF downloaded",
  summaryErrorText:
    "Could not generate Creative Summary. You can still download the brief.",
};

function BriefCardItem({
  card,
  isReady,
  canEdit,
  onSaveCard,
  onAskCardAi,
}: {
  card: BriefCard;
  isReady: boolean;
  canEdit: boolean;
  onSaveCard: (cardId: string, content: string) => Promise<void>;
  onAskCardAi: (card: BriefCard) => void;
}) {
  const serverContent = card.content ?? "";
  const hasContent = serverContent.trim().length > 0;

  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState(serverContent);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const draftRef = useRef(serverContent);
  const lastSavedRef = useRef(serverContent);
  const prevServerContentRef = useRef(serverContent);
  const inFlightSaveRef = useRef<Promise<boolean> | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const cancellingRef = useRef(false);

  useEffect(() => {
    if (serverContent !== prevServerContentRef.current) {
      prevServerContentRef.current = serverContent;
      if (!editing && !inFlightSaveRef.current) {
        draftRef.current = serverContent;
        lastSavedRef.current = serverContent;
      }
    }
  }, [serverContent, editing]);

  useEffect(() => {
    if (editing && textareaRef.current) {
      const el = textareaRef.current;
      el.focus();
      const len = el.value.length;
      el.setSelectionRange(len, len);
    }
  }, [editing]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const flashSaved = useCallback(() => {
    setSavedNotice(true);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setSavedNotice(false);
      noticeTimerRef.current = null;
    }, 1800);
  }, []);

  const persistText = useCallback(
    async (textToSave: string): Promise<boolean> => {
      if (!canEdit) return true;
      if (inFlightSaveRef.current) {
        await inFlightSaveRef.current;
      }
      if (textToSave === lastSavedRef.current) {
        return true;
      }
      setSaving(true);
      const promise = (async () => {
        try {
          await onSaveCard(card.cardId, textToSave);
          lastSavedRef.current = textToSave;
          flashSaved();
          return true;
        } catch (error) {
          toast.error(getErrorMessage(error, `Could not save "${card.title}"`));
          return false;
        } finally {
          setSaving(false);
          inFlightSaveRef.current = null;
        }
      })();
      inFlightSaveRef.current = promise;
      return promise;
    },
    [canEdit, card.cardId, card.title, flashSaved, onSaveCard],
  );

  const enterEdit = useCallback(() => {
    if (!canEdit) return;
    cancellingRef.current = false;
    setDraftText(serverContent);
    draftRef.current = serverContent;
    lastSavedRef.current = serverContent;
    setEditing(true);
  }, [canEdit, serverContent]);

  const finishEdit = useCallback(async () => {
    if (cancellingRef.current) {
      cancellingRef.current = false;
      return;
    }
    const ok = await persistText(draftRef.current);
    if (ok) {
      setEditing(false);
    }
  }, [persistText]);

  const cancelEdit = useCallback(() => {
    cancellingRef.current = true;
    draftRef.current = lastSavedRef.current;
    setDraftText(lastSavedRef.current);
    setEditing(false);
  }, []);

  const handleAskAiClick = useCallback(async () => {
    const latestContent =
      editing || draftRef.current !== lastSavedRef.current
        ? draftRef.current
        : serverContent;
    if (editing || draftRef.current !== lastSavedRef.current) {
      await finishEdit();
    }
    onAskCardAi({ ...card, content: latestContent });
  }, [card, editing, finishEdit, onAskCardAi, serverContent]);

  const placeholderText =
    card.placeholder || "Click to write here, or click Ask AI to draft this card...";

  return (
    <article
      className={cn(
        "rounded-xl border border-border/80 bg-card p-4 transition-colors",
        isReady && hasContent && "shadow-[inset_2.5px_0_0_#10b981]",
      )}
    >
      {/* Card Header */}
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1 space-y-0.5">
          <h4 className="text-sm font-semibold tracking-tight text-foreground">
            {card.title}
          </h4>
          <p className="text-xs leading-snug text-muted-foreground">
            {card.hint}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {saving && (
            <span className="inline-flex items-center gap-1 pr-1 text-[11px] text-muted-foreground">
              <Spinner className="size-3" />
              <span>Saving…</span>
            </span>
          )}
          {!saving && savedNotice && (
            <span className="inline-flex items-center gap-0.5 pr-1 text-[11px] text-muted-foreground">
              <Check className="size-3 text-emerald-500" />
              <span>Saved</span>
            </span>
          )}

          {canEdit && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={saving}
              onMouseDown={editing ? (e) => e.preventDefault() : undefined}
              onClick={() => (editing ? void finishEdit() : enterEdit())}
              className="h-7 cursor-pointer gap-1 rounded-lg px-2 text-xs text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
            >
              {editing ? (
                <>
                  <Check className="size-3" />
                  <span>Done</span>
                </>
              ) : (
                <>
                  <Pencil className="size-3" />
                  <span>Edit</span>
                </>
              )}
            </Button>
          )}

          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={!canEdit || saving}
            onMouseDown={editing ? (e) => e.preventDefault() : undefined}
            onClick={() => void handleAskAiClick()}
            className="h-7 cursor-pointer gap-1 rounded-lg px-2 text-xs text-primary hover:bg-primary/10 hover:text-primary"
          >
            <Sparkles className="size-3" />
            <span>Ask AI</span>
          </Button>
        </div>
      </div>

      {/* Card Body: Inline edit or calm read surface */}
      {editing ? (
        <div className="space-y-1.5">
          <Textarea
            ref={textareaRef}
            value={draftText}
            disabled={!canEdit}
            placeholder={placeholderText}
            aria-label={card.title}
            onChange={(e) => {
              const next = e.target.value;
              draftRef.current = next;
              setDraftText(next);
            }}
            onBlur={() => void finishEdit()}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                cancelEdit();
              }
            }}
            className="min-h-[96px] resize-y rounded-lg border-border/80 bg-background text-sm leading-relaxed focus-visible:border-primary/60 focus-visible:ring-primary/20"
          />
          <p className="text-[11px] text-muted-foreground/80">
            Saves automatically when you click away · Press Esc to cancel changes
          </p>
        </div>
      ) : hasContent ? (
        <FormattedCardText
          text={serverContent}
          onEdit={enterEdit}
          disabled={!canEdit}
        />
      ) : (
        <button
          type="button"
          disabled={!canEdit}
          onClick={enterEdit}
          className={cn(
            "w-full rounded-lg border border-dashed border-border/80 bg-background/60 px-3 py-3 text-left text-xs leading-relaxed text-muted-foreground transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
            !canEdit
              ? "cursor-default"
              : "cursor-text hover:border-border hover:bg-foreground/5 hover:text-foreground/80",
          )}
        >
          {placeholderText}
        </button>
      )}

      {/* Whisper-Quiet Pre-fill Source Note */}
      {card.prefilledFromFoundation && (
        <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-muted-foreground/85">
          <Link2 className="size-3 shrink-0 text-muted-foreground/70" />
          <span className="truncate">Pre-filled from Marketing Playbook</span>
        </div>
      )}
    </article>
  );
}

function BriefCanvasBody({
  brief,
  canEdit,
  onSaveCard,
  onAskCardAi,
}: {
  brief: BriefDoc;
  canEdit: boolean;
  onSaveCard: (cardId: string, content: string) => Promise<void>;
  onAskCardAi: (card: BriefCard) => void;
}) {
  const isReady = brief.status === "ready_for_creative";

  return (
    <div className="space-y-5">
      {brief.rationale?.trim() && (
        <div className="rounded-xl border border-border/80 bg-card px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground shadow-[inset_2.5px_0_0_var(--primary)]">
          {brief.rationale.trim()}
        </div>
      )}

      <div className="space-y-6">
        {brief.groups.map((group: BriefGroup, idx: number) => (
          <section key={`${group.heading}-${idx}`} className="space-y-3">
            <div className="space-y-0.5">
              <h3 className="text-sm font-semibold tracking-tight text-foreground">
                {group.heading}
              </h3>
              {group.hint && (
                <p className="text-xs text-muted-foreground">{group.hint}</p>
              )}
            </div>

            <div className="space-y-3">
              {group.cards.map((card) => (
                <BriefCardItem
                  key={card.cardId}
                  card={card}
                  isReady={isReady}
                  canEdit={canEdit}
                  onSaveCard={onSaveCard}
                  onAskCardAi={onAskCardAi}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function BriefStatusSwitch({
  isReady,
  disabled,
  toggling,
  onToggle,
}: {
  isReady: boolean;
  disabled: boolean;
  toggling: boolean;
  onToggle: (nextReady: boolean) => void;
}) {
  return (
    <label
      className={cn(
        "inline-flex h-8 items-center gap-2 rounded-lg border px-2.5 text-xs font-medium transition-colors select-none",
        disabled || toggling
          ? "cursor-not-allowed opacity-65"
          : "cursor-pointer",
        isReady
          ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          : "border-border/80 bg-card text-muted-foreground hover:text-foreground",
      )}
      title={
        isReady
          ? "Ready for your designer, writer, or page builder. Stays inside Briefs (does not write to Company Vault). Turn off to return to Draft."
          : "Mark Ready for Creative to signal this brief is ready to hand off. Stays inside Briefs and does not write to Company Vault."
      }
    >
      <Switch
        size="sm"
        checked={isReady}
        disabled={disabled || toggling}
        onCheckedChange={onToggle}
        aria-label="Toggle brief Ready for Creative status"
        className="cursor-pointer data-[state=checked]:bg-emerald-500"
      />
      <span>
        {toggling ? "Updating…" : isReady ? "Ready for Creative" : "Draft"}
      </span>
    </label>
  );
}

function BriefExportDialog({
  open,
  onOpenChange,
  workspaceId,
  workspaceName,
  customerType,
  brief,
  canEdit,
  onUpdateMetadata,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  workspaceId: Id<"workspaces">;
  workspaceName: string;
  customerType: StrategyCustomerType;
  brief: BriefDoc;
  canEdit?: boolean;
  onUpdateMetadata?: (patch: DocumentMetadataPatch) => Promise<void>;
}) {
  const generateBriefSummary = useAction(
    api.marketing_briefs.generateBriefSummary,
  );
  const onGenerateSummary = useCallback(
    () =>
      generateBriefSummary({
        workspaceId,
        briefId: brief._id,
      }),
    [brief._id, generateBriefSummary, workspaceId],
  );

  const isReady = brief.status === "ready_for_creative";
  const documentInput = useMemo<ExecutiveDocumentExportInput>(
    () => ({
      id: brief._id,
      title: brief.title,
      summary: brief.summary ?? brief.goalPrompt,
      reportSubtitle: brief.reportSubtitle,
      rationale: brief.rationale,
      cycleStage: "creation",
      scope: "campaign",
      status: isReady ? "synced" : "draft",
      createdAt: brief.createdAt,
      updatedAt: brief.updatedAt,
      groups: brief.groups.map((group) => ({
        heading: group.heading,
        hint: group.hint,
        cards: group.cards.map((card) => ({
          cardId: card.cardId,
          title: card.title,
          hint: card.hint,
          placeholder: card.placeholder,
          foundationCardKey: card.foundationCardKey,
          segment: card.segment,
          content: card.content,
          status: isReady ? "synced" : "draft",
          prefilledFromFoundation: card.prefilledFromFoundation,
        })),
      })),
    }),
    [brief, isReady],
  );

  return (
    <ExecutiveDocumentExportDialog
      open={open}
      onOpenChange={onOpenChange}
      workspaceId={workspaceId}
      workspaceName={workspaceName}
      customerType={customerType}
      document={documentInput}
      labels={CLIENT_BRIEF_EXPORT_LABELS}
      onGenerateSummary={onGenerateSummary}
      onUpdateMetadata={onUpdateMetadata}
      canEdit={canEdit}
      isDocSynced={isReady}
    />
  );
}

export type BriefCanvasProps = {
  workspaceId: Id<"workspaces">;
  workspaceName: string;
  customerType: StrategyCustomerType;
  brief: BriefDoc;
  canEdit: boolean;
  onBackToLauncher: () => void;
  onSaveCard: (cardId: string, content: string) => Promise<void>;
  onUpdateMetadata?: (patch: DocumentMetadataPatch) => Promise<void>;
  onSetBriefStatus: (status: "draft" | "ready_for_creative") => Promise<void>;
  onSaveAsTemplate: (title?: string, summary?: string) => Promise<void>;
  onAskCardAi: (card: BriefCard) => void;
  presenting: boolean;
  onPresentingChange: (next: boolean) => void;
  presentationChatPanel?: React.ReactNode;
};

export function BriefCanvas({
  workspaceId,
  workspaceName,
  customerType,
  brief,
  canEdit,
  onBackToLauncher,
  onSaveCard,
  onUpdateMetadata,
  onSetBriefStatus,
  onSaveAsTemplate,
  onAskCardAi,
  presenting,
  onPresentingChange,
  presentationChatPanel,
}: BriefCanvasProps) {
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [copied, setCopied] = useState(false);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [templateTitle, setTemplateTitle] = useState(brief.title);
  const [templateSummary, setTemplateSummary] = useState(
    brief.summary ?? brief.goalPrompt ?? "",
  );
  const [savingTemplate, setSavingTemplate] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const isReady = brief.status === "ready_for_creative";
  const isSent = brief.status === "sent";
  const hasFilledCards = brief.progress.filled > 0;
  const formatLabel = BRIEF_FORMAT_LABELS[brief.briefType];
  const summaryText = brief.summary?.trim() || "";

  const progressDotClass = isReady
    ? "bg-emerald-500"
    : isSent
      ? "bg-primary"
      : hasFilledCards
        ? "bg-amber-500"
        : "border-[1.5px] border-muted-foreground/45 bg-transparent";
  const statusPillLabel = isReady
    ? "Ready for Creative"
    : isSent
      ? "Sent"
      : "Draft";

  const handleToggleStatus = useCallback(
    async (nextReady: boolean) => {
      if (!canEdit || togglingStatus) return;
      setTogglingStatus(true);
      try {
        await onSetBriefStatus(nextReady ? "ready_for_creative" : "draft");
      } catch (error) {
        toast.error(getErrorMessage(error, "Could not update brief status."));
      } finally {
        setTogglingStatus(false);
      }
    },
    [canEdit, onSetBriefStatus, togglingStatus],
  );

  const handleCopyBrief = useCallback(async () => {
    const plainText = formatBriefGroupsAsPlainText({
      title: brief.title,
      briefType: brief.briefType,
      status: brief.status,
      summary: brief.summary,
      contextSources: brief.contextSources,
      groups: brief.groups,
    });
    if (!plainText.trim()) {
      toast.info("Write at least one section before copying.");
      return;
    }
    try {
      await navigator.clipboard.writeText(plainText);
      setCopied(true);
      toast.success("Brief copied to clipboard");
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 1800);
    } catch {
      toast.error("Could not copy to clipboard. Please copy manually.");
    }
  }, [brief]);

  const handleOpenSaveDialog = () => {
    setTemplateTitle(brief.title);
    setTemplateSummary(brief.summary ?? brief.goalPrompt ?? "");
    setSaveDialogOpen(true);
  };

  const handleConfirmSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || savingTemplate) return;
    setSavingTemplate(true);
    try {
      const cleanTitle = templateTitle.trim() || brief.title;
      const cleanSummary = templateSummary.trim() || undefined;
      await onSaveAsTemplate(cleanTitle, cleanSummary);
      toast.success(`Saved "${cleanTitle}" as a reusable brief format`);
      setSaveDialogOpen(false);
    } catch (error) {
      toast.error(
        getErrorMessage(error, "Could not save this brief as a template."),
      );
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleOpenExportDialog = useCallback(() => {
    setExportDialogOpen(true);
  }, []);

  return (
    <div className="flex h-full flex-col overflow-hidden bg-background">
      {/* Main scrollable brief stage */}
      <div className="flex-1 overflow-auto p-4 md:p-6">
        <div className="mx-auto max-w-4xl space-y-5">
          {/* Calm 2-Row Canvas Header */}
          <header className="space-y-3 border-b border-border/70 pb-4">
            {/* Row 1: Back + Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={onBackToLauncher}
                className="h-7 shrink-0 cursor-pointer gap-1 rounded-lg px-2 text-xs text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
              >
                <ArrowLeft className="size-3.5" />
                <span>Briefs</span>
              </Button>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <BriefStatusSwitch
                  isReady={isReady}
                  disabled={!canEdit}
                  toggling={togglingStatus}
                  onToggle={(checked) => void handleToggleStatus(checked)}
                />

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleCopyBrief()}
                  className="h-8 cursor-pointer gap-1.5 rounded-lg text-xs"
                >
                  {copied ? (
                    <Check className="size-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="size-3.5" />
                  )}
                  <span>{copied ? "Copied" : "Copy Brief"}</span>
                </Button>

                {canEdit && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleOpenSaveDialog}
                    className="h-8 cursor-pointer gap-1.5 rounded-lg text-xs"
                  >
                    <BookmarkPlus className="size-3.5" />
                    <span>Save as Template</span>
                  </Button>
                )}

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleOpenExportDialog}
                  className="h-8 cursor-pointer gap-1.5 rounded-lg text-xs"
                >
                  <FileDown className="size-3.5" />
                  <span>Export PDF</span>
                </Button>

                <Button
                  type="button"
                  size="sm"
                  onClick={() => onPresentingChange(true)}
                  className="h-8 cursor-pointer gap-1.5 rounded-lg text-xs"
                >
                  <Presentation className="size-3.5" />
                  <span>Present</span>
                </Button>
              </div>
            </div>

            {/* Row 2: Format Pill, Status Pill, Serif Title & Summary */}
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-border/70 bg-card px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-muted-foreground">
                  {formatLabel}
                </span>

                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap tabular-nums",
                    isReady
                      ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                      : isSent
                        ? "bg-primary/10 text-primary"
                        : hasFilledCards
                          ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                          : "bg-muted text-muted-foreground",
                  )}
                >
                  <span className={cn("size-1.5 rounded-full", progressDotClass)} />
                  <span>
                    {statusPillLabel} · {brief.progress.filled}/
                    {brief.progress.total} filled
                  </span>
                </span>
              </div>

              <EditableDocumentHeader
                title={brief.title}
                reportSubtitle={brief.reportSubtitle}
                workingTip={summaryText}
                canEdit={canEdit}
                onUpdateMetadata={onUpdateMetadata}
                addSubtitleLabel="Add brief description"
              />
            </div>
          </header>

          {/* Rationale + Grouped Inline-Editable Cards */}
          <BriefCanvasBody
            brief={brief}
            canEdit={canEdit}
            onSaveCard={onSaveCard}
            onAskCardAi={onAskCardAi}
          />
        </div>
      </div>

      {/* Save as Template Dialog */}
      <Dialog open={saveDialogOpen} onOpenChange={setSaveDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Save as Brief Template</DialogTitle>
            <DialogDescription>
              Pin this card layout to Briefs Home so your team can start a fresh
              copy brief with the same structure in one click.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => void handleConfirmSaveTemplate(e)}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="save-brief-template-title">Template name</Label>
              <Input
                id="save-brief-template-title"
                value={templateTitle}
                maxLength={140}
                onChange={(e) => setTemplateTitle(e.target.value)}
                placeholder="e.g., Monthly Promo Carousel"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="save-brief-template-summary">Short summary</Label>
              <Textarea
                id="save-brief-template-summary"
                rows={3}
                value={templateSummary}
                maxLength={500}
                onChange={(e) => setTemplateSummary(e.target.value)}
                placeholder="Briefly describe when to use this brief format..."
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                disabled={savingTemplate}
                onClick={() => setSaveDialogOpen(false)}
                className="cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={savingTemplate}
                className="cursor-pointer gap-1.5"
              >
                {savingTemplate && <Spinner className="size-3.5" />}
                <span>Save Template</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Client Brief PDF Export Preview Dialog */}
      <BriefExportDialog
        open={exportDialogOpen}
        onOpenChange={setExportDialogOpen}
        workspaceId={workspaceId}
        workspaceName={workspaceName}
        customerType={customerType}
        brief={brief}
        canEdit={canEdit}
        onUpdateMetadata={onUpdateMetadata}
      />

      {/* Full-Screen Present Mode — Single Centered Stack + Slide-In Meeting Chat */}
      <PresentationOverlayShell
        open={presenting}
        onExit={() => onPresentingChange(false)}
        chatPanel={presentationChatPanel}
        defaultChatOpen={Boolean(presentationChatPanel)}
        defaultZoom={130}
        onExportPdf={() => {
          onPresentingChange(false);
          setExportDialogOpen(true);
        }}
      >
        <div className="w-full space-y-5 px-6 py-10 md:px-10">
          <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border/70 pb-4">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-border/70 bg-card px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                  {formatLabel}
                </span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums",
                    isReady
                      ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                      : isSent
                        ? "bg-primary/10 text-primary"
                        : hasFilledCards
                          ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                          : "bg-muted text-muted-foreground",
                  )}
                >
                  <span className={cn("size-1.5 rounded-full", progressDotClass)} />
                  <span>
                    {statusPillLabel} · {brief.progress.filled}/
                    {brief.progress.total} filled
                  </span>
                </span>
              </div>
              <EditableDocumentHeader
                title={brief.title}
                reportSubtitle={brief.reportSubtitle}
                workingTip={summaryText}
                canEdit={canEdit}
                onUpdateMetadata={onUpdateMetadata}
                size="present"
                addSubtitleLabel="Add brief description"
              />
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              <BriefStatusSwitch
                isReady={isReady}
                disabled={!canEdit}
                toggling={togglingStatus}
                onToggle={(checked) => void handleToggleStatus(checked)}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void handleCopyBrief()}
                className="h-8 cursor-pointer gap-1.5 rounded-lg text-xs"
              >
                {copied ? (
                  <Check className="size-3.5 text-emerald-500" />
                ) : (
                  <Copy className="size-3.5" />
                )}
                <span>{copied ? "Copied" : "Copy Brief"}</span>
              </Button>
            </div>
          </header>

          <BriefCanvasBody
            key={`present:${brief._id}`}
            brief={brief}
            canEdit={canEdit}
            onSaveCard={onSaveCard}
            onAskCardAi={onAskCardAi}
          />
        </div>
      </PresentationOverlayShell>
    </div>
  );
}
