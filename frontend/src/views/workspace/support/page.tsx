import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link, useParams } from "react-router-dom";
import {
  Archive,
  Bug,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FilePenLine,
  ImagePlus,
  Lightbulb,
  Mail,
  Maximize2,
  MessageSquarePlus,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  DEFAULT_SUPPORT_DOC_HEADER,
  DEVELOPER_SUPPORT_EMAIL,
  appendEntryToSupportDoc,
  buildSupportMailtoHref,
  countSupportEntries,
  formatSupportReportEntry,
} from "@/convex/lib/support_report.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import MarkdownContent from "@/components/markdown-content.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import TopBar from "../_components/top-bar.tsx";
import { useRightPane } from "../_lib/use-right-pane.ts";

function downloadMarkdown(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function formatShortDate(ms: number): string {
  if (!ms) return "Not saved yet";
  return new Date(ms).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function SupportFeedbackPage() {
  const { workspaceId } = useParams();
  const wsId = workspaceId as Id<"workspaces"> | undefined;
  const rightPane = useRightPane();

  const doc = useQuery(api.support_feedback.getMyDocument);
  const archives = useQuery(api.support_feedback.listMyArchives);
  const saveMyDocument = useMutation(api.support_feedback.saveMyDocument);
  const archiveAndStartFresh = useMutation(api.support_feedback.archiveAndStartFresh);
  const clearMyDocument = useMutation(api.support_feedback.clearMyDocument);
  const deleteArchive = useMutation(api.support_feedback.deleteArchive);
  const generateScreenshotUploadUrl = useMutation(
    api.support_feedback.generateScreenshotUploadUrl,
  );
  const attachScreenshot = useMutation(api.support_feedback.attachScreenshot);
  const removeAttachment = useMutation(api.support_feedback.removeAttachment);

  const [draft, setDraft] = useState<string>(DEFAULT_SUPPORT_DOC_HEADER);
  const [initialized, setInitialized] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingShots, setUploadingShots] = useState(false);
  const [dragOverEditor, setDragOverEditor] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [viewMode, setViewMode] = useState<"edit" | "preview">("edit");
  const [archivesOpen, setArchivesOpen] = useState(false);
  const [inspectArchiveId, setInspectArchiveId] = useState<Id<"supportFeedbackArchives"> | null>(
    null,
  );
  const [zoomedShot, setZoomedShot] = useState<{ url: string; name: string } | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastSyncedAppendRef = useRef<number | undefined>(undefined);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!doc) return;
    if (!initialized) {
      setDraft(doc.content);
      setInitialized(true);
      setDirty(false);
      lastSyncedAppendRef.current = doc.lastAppendedAt;
      return;
    }
    const appendedChanged =
      doc.lastAppendedAt !== undefined && doc.lastAppendedAt !== lastSyncedAppendRef.current;
    if (appendedChanged || (!dirty && doc.content !== draft)) {
      setDraft(doc.content);
      setDirty(false);
      lastSyncedAppendRef.current = doc.lastAppendedAt;
    }
  }, [doc, initialized, dirty, draft]);

  const flushSave = useCallback(
    async (contentToSave: string) => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      setSaving(true);
      try {
        await saveMyDocument({ content: contentToSave });
        setDirty(false);
      } catch (err) {
        toast.error(getErrorMessage(err, "Could not save report."));
      } finally {
        setSaving(false);
      }
    },
    [saveMyDocument],
  );

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  const handleDraftChange = (next: string) => {
    setDraft(next);
    setDirty(true);
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      void flushSave(next);
    }, 650);
  };

  const insertMarkdownAtCursor = useCallback(
    (snippet: string) => {
      const el = textareaRef.current;
      const start = el && viewMode === "edit" ? el.selectionStart : draft.length;
      const end = el && viewMode === "edit" ? el.selectionEnd : draft.length;
      const before = draft.slice(0, start);
      const after = draft.slice(end);
      const padBefore = before.length > 0 && !before.endsWith("\n") ? "\n\n" : "";
      const padAfter = after.length > 0 && !after.startsWith("\n") ? "\n\n" : "\n";
      const next = `${before}${padBefore}${snippet}${padAfter}${after}`;
      setDraft(next);
      setDirty(true);
      void flushSave(next);
      window.requestAnimationFrame(() => {
        const area = textareaRef.current;
        if (area) {
          const caretPos = before.length + padBefore.length + snippet.length + padAfter.length;
          area.focus();
          area.setSelectionRange(caretPos, caretPos);
        }
      });
    },
    [draft, viewMode, flushSave],
  );

  const uploadScreenshotFiles = useCallback(
    async (inputFiles: FileList | File[]) => {
      const allowed = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
      const files = Array.from(inputFiles).filter((f) => allowed.has(f.type.toLowerCase()));
      if (files.length === 0) {
        toast.error("Please select a PNG, JPEG, WebP, or GIF image.");
        return;
      }
      setUploadingShots(true);
      try {
        let combined = draft;
        let uploadedCount = 0;
        for (const file of files) {
          if (file.size > 10 * 1024 * 1024) {
            toast.error(`"${file.name}" exceeds the 10 MB limit.`);
            continue;
          }
          const uploadUrl = await generateScreenshotUploadUrl({});
          const res = await fetch(uploadUrl, {
            method: "POST",
            headers: { "Content-Type": file.type || "image/png" },
            body: file,
          });
          if (!res.ok) {
            throw new Error(`Upload failed (${res.status})`);
          }
          const { storageId } = (await res.json()) as { storageId: Id<"_storage"> };
          const attached = await attachScreenshot({
            storageId,
            name: file.name,
            contentType: file.type || "image/png",
          });
          combined = appendEntryToSupportDoc(combined, attached.markdownLine);
          uploadedCount += 1;
        }
        if (uploadedCount > 0) {
          setDraft(combined);
          setDirty(true);
          await flushSave(combined);
          toast.success(
            `Attached ${uploadedCount} screenshot${uploadedCount === 1 ? "" : "s"} to report`,
          );
        }
      } catch (err) {
        toast.error(getErrorMessage(err, "Could not upload screenshot."));
      } finally {
        setUploadingShots(false);
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
    },
    [attachScreenshot, draft, flushSave, generateScreenshotUploadUrl],
  );

  const handleQuickInsert = (kind: "bug" | "request") => {
    const stub = formatSupportReportEntry({
      kind,
      title: kind === "bug" ? "Describe bug title" : "Describe feature request",
      summary:
        kind === "bug"
          ? "What went wrong or looked off."
          : "What you would like Flowkestra to do or improve.",
      stepsOrContext:
        kind === "bug"
          ? "Screen / steps to reproduce (optional)"
          : "Why this helps your workflow (optional)",
      severity: kind === "bug" ? "medium" : undefined,
      agentName: "Manual",
    });
    const next = appendEntryToSupportDoc(draft, stub);
    setViewMode("edit");
    handleDraftChange(next);
    window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.scrollTop = el.scrollHeight;
        el.setSelectionRange(next.length, next.length);
      }
    });
  };

  const handleCopy = async (text = draft, label = "Report copied for Antigravity") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success(label);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Could not access clipboard. Use Download .md instead.");
    }
  };

  const handleDownload = (text = draft, dateOverride?: string) => {
    const dateStr = dateOverride ?? new Date().toISOString().slice(0, 10);
    downloadMarkdown(`omni-support-feedback-${dateStr}.md`, text);
    toast.success("Downloaded Markdown report");
  };

  const handleEmail = async () => {
    const { href, truncated } = buildSupportMailtoHref(draft);
    if (truncated) {
      try {
        await navigator.clipboard.writeText(draft);
        toast.info(
          `Report is long — full Markdown copied to clipboard so you can paste or attach it for ${DEVELOPER_SUPPORT_EMAIL}.`,
        );
      } catch {
        toast.info(`Opening email draft to ${DEVELOPER_SUPPORT_EMAIL}.`);
      }
    }
    window.location.href = href;
  };

  const handleArchiveAndFresh = async () => {
    setArchiving(true);
    try {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      const res = await archiveAndStartFresh({ currentContent: draft });
      setDraft(DEFAULT_SUPPORT_DOC_HEADER);
      setDirty(false);
      setArchivesOpen(true);
      toast.success(
        `Archived "${res.title}" (${res.entryCount} ${res.entryCount === 1 ? "entry" : "entries"}) and started fresh`,
      );
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not archive report."));
    } finally {
      setArchiving(false);
    }
  };

  const handleClear = async () => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    await clearMyDocument({});
    setDraft(DEFAULT_SUPPORT_DOC_HEADER);
    setDirty(false);
    toast.success("Support & Feedback report cleared");
  };

  const entryCount = useMemo(() => countSupportEntries(draft), [draft]);
  const attachments = doc?.attachments ?? [];
  const hasCustomContent =
    (draft.trim().length > 0 && draft.trim() !== DEFAULT_SUPPORT_DOC_HEADER.trim()) ||
    attachments.length > 0;

  const inspectedArchive = useMemo(
    () => archives?.find((a) => a._id === inspectArchiveId) ?? null,
    [archives, inspectArchiveId],
  );

  return (
    <div className="flex h-full flex-col">
      <TopBar title="Support & Feedback">
        {rightPane && (
          <Button
            size="sm"
            variant="outline"
            className="h-7 cursor-pointer gap-1.5 text-xs"
            onClick={() => rightPane.setOpen(true)}
          >
            <Sparkles className="size-3.5 text-primary" />
            Ask Agent to Log Issue
          </Button>
        )}
      </TopBar>

      <div className="flex-1 overflow-auto">
        <div className="mx-auto flex max-w-4xl flex-col gap-5 px-4 py-6 md:px-8">
          {/* Header summary */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-serif text-2xl font-semibold tracking-tight sm:text-3xl">
                  Support &amp; Feedback
                </h1>
                <Badge variant="secondary" className="text-[11px] font-medium">
                  Shared across all workspaces
                </Badge>
                <Badge variant="outline" className="text-[11px]">
                  {entryCount} {entryCount === 1 ? "entry" : "entries"}
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                One continuous living report for bugs and feature requests across your account. Ask
                any AI agent anywhere in Flowkestra to draft an entry for your approval, then copy it for
                Antigravity or email it to{" "}
                <span className="font-medium text-foreground">{DEVELOPER_SUPPORT_EMAIL}</span>.
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
              {saving ? (
                <span className="inline-flex items-center gap-1.5 text-foreground">
                  <Spinner className="size-3" /> Saving...
                </span>
              ) : dirty ? (
                <span>Unsaved changes</span>
              ) : doc?.updatedAt ? (
                <span>Saved {formatShortDate(doc.updatedAt)}</span>
              ) : (
                <span>Ready</span>
              )}
            </div>
          </div>

          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-card/70 p-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Tabs
                value={viewMode}
                onValueChange={(v) => setViewMode(v as "edit" | "preview")}
              >
                <TabsList variant="segmented">
                  <TabsTrigger value="edit">
                    <FilePenLine className="size-3.5" />
                    Edit
                  </TabsTrigger>
                  <TabsTrigger value="preview">
                    <Eye className="size-3.5" />
                    Preview
                  </TabsTrigger>
                </TabsList>
              </Tabs>

              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 cursor-pointer gap-1.5 text-xs"
                onClick={() => handleQuickInsert("bug")}
              >
                <Bug className="size-3.5 text-rose-500" />+ Bug
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 cursor-pointer gap-1.5 text-xs"
                onClick={() => handleQuickInsert("request")}
              >
                <Lightbulb className="size-3.5 text-amber-500" />+ Request
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={uploadingShots}
                className="h-8 cursor-pointer gap-1.5 text-xs"
                onClick={() => fileInputRef.current?.click()}
              >
                {uploadingShots ? (
                  <Spinner className="size-3.5" />
                ) : (
                  <ImagePlus className="size-3.5 text-sky-500" />
                )}
                + Screenshot
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                multiple
                className="hidden"
                aria-label="Upload screenshot images"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    void uploadScreenshotFiles(e.target.files);
                  }
                }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="h-8 cursor-pointer gap-1.5 text-xs"
                onClick={() => void handleCopy()}
              >
                {copied ? (
                  <Check className="size-3.5 text-emerald-500" />
                ) : (
                  <Copy className="size-3.5" />
                )}
                {copied ? "Copied" : "Copy for Antigravity"}
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 cursor-pointer gap-1.5 text-xs"
                onClick={() => handleDownload()}
              >
                <Download className="size-3.5" />
                Download .md
              </Button>

              <Button
                type="button"
                size="sm"
                variant="default"
                className="h-8 cursor-pointer gap-1.5 text-xs"
                onClick={() => void handleEmail()}
              >
                <Mail className="size-3.5" />
                Email {DEVELOPER_SUPPORT_EMAIL}
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 cursor-pointer gap-1.5 text-xs"
                disabled={!hasCustomContent || archiving}
                onClick={() => void handleArchiveAndFresh()}
              >
                {archiving ? <Spinner className="size-3.5" /> : <Archive className="size-3.5" />}
                Archive &amp; Start Fresh
              </Button>

              <ConfirmDeleteButton
                itemType="Support & Feedback report"
                itemName="all current entries"
                title="Clear Support & Feedback report?"
                description="This resets the active Support & Feedback document back to a blank starter template. Tip: use Archive & Start Fresh first if you want to keep a snapshot."
                confirmLabel="Clear report"
                size="sm"
                variant="outline"
                disabled={!hasCustomContent}
                onConfirm={handleClear}
              />
            </div>
          </div>

          {/* Living Document Editor / Preview */}
          {doc === undefined ? (
            <Skeleton className="h-[460px] w-full rounded-xl" />
          ) : viewMode === "edit" ? (
            <div
              onDragOver={(e) => {
                if (Array.from(e.dataTransfer.types).includes("Files")) {
                  e.preventDefault();
                  setDragOverEditor(true);
                }
              }}
              onDragLeave={() => setDragOverEditor(false)}
              onDrop={(e) => {
                setDragOverEditor(false);
                if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                  e.preventDefault();
                  void uploadScreenshotFiles(e.dataTransfer.files);
                }
              }}
              className={`rounded-xl border bg-card shadow-xs transition-colors ${
                dragOverEditor ? "border-primary ring-2 ring-primary/30" : "border-border"
              }`}
            >
              <Textarea
                ref={textareaRef}
                value={draft}
                onChange={(e) => handleDraftChange(e.target.value)}
                onPaste={(e) => {
                  const imageFiles: File[] = [];
                  for (const item of Array.from(e.clipboardData.items)) {
                    if (item.type.startsWith("image/")) {
                      const f = item.getAsFile();
                      if (f) imageFiles.push(f);
                    }
                  }
                  if (imageFiles.length > 0) {
                    e.preventDefault();
                    void uploadScreenshotFiles(imageFiles);
                  }
                }}
                onBlur={() => {
                  if (dirty) void flushSave(draft);
                }}
                placeholder="Type bugs, feature requests, or paste/drop screenshots (Ctrl+V) here — or ask any AI agent in Flowkestra to draft a report..."
                aria-label="Support and feedback living report document"
                className="min-h-[460px] w-full resize-y border-0 bg-transparent p-5 font-mono text-[13px] leading-relaxed focus-visible:ring-0"
              />
            </div>
          ) : (
            <div className="min-h-[460px] rounded-xl border border-border bg-card p-6 shadow-xs">
              <MarkdownContent text={draft} />
            </div>
          )}

          {/* Attached Screenshots Gallery */}
          {attachments.length > 0 && (
            <div className="rounded-xl border border-border/80 bg-card/60 p-3.5">
              <div className="mb-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                  <ImagePlus className="size-3.5 text-sky-500" />
                  <span>Attached Screenshots</span>
                  <Badge variant="outline" className="text-[10px]">
                    {attachments.length}
                  </Badge>
                </div>
                <span className="text-[11px] text-muted-foreground">
                  Click any thumbnail to zoom, or insert back into Markdown
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="group flex flex-col overflow-hidden rounded-lg border border-border bg-background shadow-2xs"
                  >
                    <button
                      type="button"
                      disabled={!att.url}
                      onClick={() => att.url && setZoomedShot({ url: att.url, name: att.name })}
                      className="relative aspect-video w-full cursor-pointer overflow-hidden bg-muted/40"
                    >
                      {att.url ? (
                        <>
                          <img
                            src={att.url}
                            alt={att.name}
                            className="h-full w-full object-cover transition-transform group-hover:scale-[1.03]"
                          />
                          <span className="absolute right-1.5 bottom-1.5 rounded bg-background/85 p-1 text-foreground opacity-0 shadow-xs transition-opacity group-hover:opacity-100">
                            <Maximize2 className="size-3" />
                          </span>
                        </>
                      ) : (
                        <div className="flex h-full items-center justify-center text-[11px] text-muted-foreground">
                          Unavailable
                        </div>
                      )}
                    </button>
                    <div className="flex items-center justify-between gap-1 border-t px-2 py-1.5">
                      <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-foreground">
                        {att.name}
                      </span>
                      <div className="flex shrink-0 items-center gap-0.5">
                        {att.url && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            title="Insert Markdown image link"
                            onClick={() => {
                              setViewMode("edit");
                              insertMarkdownAtCursor(`![${att.name}](${att.url})`);
                            }}
                            className="h-6 cursor-pointer px-1.5 text-[10px]"
                          >
                            Insert
                          </Button>
                        )}
                        <ConfirmDeleteButton
                          itemType="screenshot"
                          itemName={att.name}
                          size="icon"
                          variant="ghost"
                          className="size-6 text-muted-foreground hover:text-destructive"
                          onConfirm={async () => {
                            await removeAttachment({ attachmentId: att.id });
                            toast.success(`Removed "${att.name}"`);
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Subtle tip for using agents anywhere */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/30 px-3.5 py-2.5 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <MessageSquarePlus className="size-4 shrink-0 text-primary" />
              <span>
                Testing tip: from any screen (Marketing, Sales &amp; Ops, Meeting Room, or
                Projects), tell the agent{" "}
                <span className="font-medium text-foreground">
                  &ldquo;Log a bug: ...&rdquo;
                </span>{" "}
                or{" "}
                <span className="font-medium text-foreground">
                  &ldquo;Request a feature: ...&rdquo;
                </span>{" "}
                — it will draft a card in chat for you to approve before appending here.
              </span>
            </div>
            {wsId && (
              <Link
                to={`/w/${wsId}/meeting`}
                className="shrink-0 font-medium text-primary hover:underline"
              >
                Open Meeting Room →
              </Link>
            )}
          </div>

          {/* Archived Reports */}
          <div className="rounded-xl border border-border/80 bg-card/50">
            <button
              type="button"
              onClick={() => setArchivesOpen((v) => !v)}
              className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left text-sm font-medium text-foreground hover:bg-muted/40"
            >
              <span className="flex items-center gap-2">
                {archivesOpen ? (
                  <ChevronDown className="size-4 text-muted-foreground" />
                ) : (
                  <ChevronRight className="size-4 text-muted-foreground" />
                )}
                <Archive className="size-4 text-muted-foreground" />
                Archived Reports
                <Badge variant="outline" className="text-[11px]">
                  {archives?.length ?? 0}
                </Badge>
              </span>
              <span className="text-xs font-normal text-muted-foreground">
                Saved snapshots from past testing batches
              </span>
            </button>

            {archivesOpen && (
              <div className="divide-y divide-border/60 border-t border-border/60">
                {archives === undefined ? (
                  <div className="p-4">
                    <Skeleton className="h-16 w-full" />
                  </div>
                ) : archives.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-muted-foreground">
                    No archived reports yet. Use <strong>Archive &amp; Start Fresh</strong> above
                    when you finish handing off a testing batch.
                  </p>
                ) : (
                  archives.map((arch) => (
                    <div
                      key={arch._id}
                      className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-medium text-foreground">
                            {arch.title}
                          </span>
                          <Badge variant="secondary" className="text-[10px]">
                            {arch.entryCount} {arch.entryCount === 1 ? "entry" : "entries"}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Archived {formatShortDate(arch.archivedAt)}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 cursor-pointer text-xs"
                          onClick={() => setInspectArchiveId(arch._id)}
                        >
                          View
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 cursor-pointer gap-1 text-xs"
                          onClick={() => void handleCopy(arch.content, `Copied "${arch.title}"`)}
                        >
                          <Copy className="size-3" />
                          Copy
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 cursor-pointer gap-1 text-xs"
                          onClick={() =>
                            handleDownload(
                              arch.content,
                              new Date(arch.archivedAt).toISOString().slice(0, 10),
                            )
                          }
                        >
                          <Download className="size-3" />
                          .md
                        </Button>
                        <ConfirmDeleteButton
                          itemType="archived report"
                          itemName={arch.title}
                          size="icon"
                          variant="ghost"
                          className="size-7 text-muted-foreground hover:text-destructive"
                          onConfirm={async () => {
                            await deleteArchive({ archiveId: arch._id });
                            toast.success(`Deleted "${arch.title}"`);
                          }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Inspect Archived Report Dialog */}
      <Dialog
        open={Boolean(inspectedArchive)}
        onOpenChange={(open) => {
          if (!open) setInspectArchiveId(null);
        }}
      >
        <DialogContent className="max-h-[85vh] max-w-3xl overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle>{inspectedArchive?.title ?? "Archived Report"}</DialogTitle>
            <DialogDescription>
              {inspectedArchive
                ? `Archived ${formatShortDate(inspectedArchive.archivedAt)} · ${inspectedArchive.entryCount} ${
                    inspectedArchive.entryCount === 1 ? "entry" : "entries"
                  }`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-border bg-muted/20 p-4 space-y-4">
            {inspectedArchive && <MarkdownContent text={inspectedArchive.content} />}
            {inspectedArchive && (inspectedArchive.attachments?.length ?? 0) > 0 && (
              <div className="border-t pt-3">
                <p className="mb-2 text-xs font-semibold text-foreground">
                  Archived Screenshots ({inspectedArchive.attachments.length})
                </p>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {inspectedArchive.attachments.map((att) =>
                    att.url ? (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() => setZoomedShot({ url: att.url!, name: att.name })}
                        className="group overflow-hidden rounded-lg border bg-background text-left cursor-pointer"
                      >
                        <img
                          src={att.url}
                          alt={att.name}
                          className="aspect-video w-full object-cover transition-transform group-hover:scale-[1.02]"
                        />
                        <p className="truncate px-2 py-1 text-[11px] font-medium">{att.name}</p>
                      </button>
                    ) : null,
                  )}
                </div>
              </div>
            )}
          </div>
          {inspectedArchive && (
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="cursor-pointer gap-1.5"
                onClick={() =>
                  void handleCopy(inspectedArchive.content, `Copied "${inspectedArchive.title}"`)
                }
              >
                <Copy className="size-3.5" />
                Copy for Antigravity
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="cursor-pointer gap-1.5"
                onClick={() =>
                  handleDownload(
                    inspectedArchive.content,
                    new Date(inspectedArchive.archivedAt).toISOString().slice(0, 10),
                  )
                }
              >
                <Download className="size-3.5" />
                Download .md
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Zoom Screenshot Lightbox */}
      <Dialog
        open={Boolean(zoomedShot)}
        onOpenChange={(open) => {
          if (!open) setZoomedShot(null);
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-4xl">
          <DialogHeader>
            <DialogTitle className="truncate text-sm">
              {zoomedShot?.name ?? "Screenshot"}
            </DialogTitle>
          </DialogHeader>
          {zoomedShot && (
            <div className="flex flex-col items-center gap-3">
              <img
                src={zoomedShot.url}
                alt={zoomedShot.name}
                className="max-h-[70vh] w-auto rounded-lg border object-contain"
              />
              <a
                href={zoomedShot.url}
                target="_blank"
                rel="noopener noreferrer"
                download={zoomedShot.name}
                className="text-xs font-medium text-primary hover:underline"
              >
                Open original / download
              </a>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
