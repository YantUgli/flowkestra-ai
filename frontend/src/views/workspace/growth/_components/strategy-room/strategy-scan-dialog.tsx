import { useId, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  ChevronDown,
  ChevronUp,
  FileText,
  Globe,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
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
import {
  ACCEPTED_DOCUMENT_EXTENSIONS,
  formatFileSize,
  parseDocumentFile,
} from "@/lib/document-parser.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";

export type StrategyReferenceItem = {
  _id: Id<"strategyReferences">;
  kind: "website" | "file";
  title: string;
  sourceUrl?: string;
  fileName?: string;
  fileSize?: number;
  summary: string;
  content: string;
  status: "scanning" | "ready" | "error";
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
};

function normalizeWebsiteInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

function getReferenceMeta(ref: StrategyReferenceItem): string {
  if (ref.kind === "website") {
    if (!ref.sourceUrl) return "Website";
    try {
      return new URL(ref.sourceUrl).hostname;
    } catch {
      return ref.sourceUrl;
    }
  }
  const sizeLabel = formatFileSize(ref.fileSize);
  return [ref.fileName, sizeLabel].filter(Boolean).join(" · ") || "Uploaded file";
}

function ReferenceStatusBadge({ status }: { status: StrategyReferenceItem["status"] }) {
  if (status === "scanning") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
        <Spinner className="size-2.5" />
        <span>Scanning…</span>
      </span>
    );
  }
  if (status === "error") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
        <span className="size-1.5 rounded-full bg-amber-500" />
        <span>Error</span>
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
      <span className="size-1.5 rounded-full bg-emerald-500" />
      <span>Ready</span>
    </span>
  );
}

function ReferenceGuidanceBody({
  workspaceId,
  references,
  canEdit,
  onClose,
}: {
  workspaceId: Id<"workspaces">;
  references: StrategyReferenceItem[] | undefined;
  canEdit: boolean;
  onClose: () => void;
}) {
  const urlInputId = useId();
  const fileInputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const addWebsiteReference = useMutation(
    api.strategy_references.addWebsiteReference,
  );
  const addFileReference = useMutation(api.strategy_references.addFileReference);
  const deleteReference = useMutation(api.strategy_references.deleteReference);

  const [websiteUrl, setWebsiteUrl] = useState("");
  const [submittingUrl, setSubmittingUrl] = useState(false);
  const [processingFileName, setProcessingFileName] = useState<string | null>(
    null,
  );
  const [dragOver, setDragOver] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const isUploadingFile = processingFileName !== null;

  const handleAddWebsite = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeWebsiteInput(websiteUrl);
    if (!canEdit || !normalized || submittingUrl) return;
    setSubmittingUrl(true);
    try {
      await addWebsiteReference({
        workspaceId,
        url: normalized,
      });
      setWebsiteUrl("");
      toast.success("Scanning website in the background…");
    } catch (err) {
      toast.error(
        getErrorMessage(
          err,
          "Could not scan this website. Please check the URL and try again.",
        ),
      );
    } finally {
      setSubmittingUrl(false);
    }
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || !canEdit || isUploadingFile) return;
    const files = Array.from(fileList);
    let addedCount = 0;

    for (const file of files) {
      setProcessingFileName(file.name);
      try {
        const parsed = await parseDocumentFile(file);
        if (!parsed.body.trim()) {
          toast.error(`"${file.name}" doesn't contain any readable text.`);
          continue;
        }
        await addFileReference({
          workspaceId,
          title: parsed.title,
          fileName: parsed.fileName,
          fileSize: parsed.fileSize,
          content: parsed.body,
        });
        addedCount += 1;
      } catch (err) {
        toast.error(
          getErrorMessage(err, `Could not read "${file.name}". Please try another file.`),
        );
      }
    }

    setProcessingFileName(null);
    if (addedCount === 1) {
      toast.success("Reference file added");
    } else if (addedCount > 1) {
      toast.success(`${addedCount} reference files added`);
    }
  };

  const handleDelete = async (ref: StrategyReferenceItem) => {
    try {
      await deleteReference({
        workspaceId,
        referenceId: ref._id,
      });
      if (expandedId === ref._id) {
        setExpandedId(null);
      }
      toast.success("Reference removed");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not remove this reference."));
    }
  };

  const count = references?.length ?? 0;

  return (
    <div className="space-y-4">
      {/* Add Website URL */}
      <form
        onSubmit={(e) => void handleAddWebsite(e)}
        className="space-y-1.5"
      >
        <Label htmlFor={urlInputId} className="text-xs font-medium">
          Website URL
        </Label>
        <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
          <Input
            id={urlInputId}
            type="text"
            inputMode="url"
            autoComplete="url"
            disabled={!canEdit || submittingUrl}
            placeholder="https://example.com"
            value={websiteUrl}
            onChange={(e) => setWebsiteUrl(e.target.value)}
            className="h-9 min-w-[200px] flex-1 rounded-xl border-border/80 bg-background text-xs focus-visible:border-primary/60"
          />
          <Button
            type="submit"
            size="sm"
            disabled={!canEdit || !websiteUrl.trim() || submittingUrl}
            className="h-9 shrink-0 cursor-pointer gap-1.5 rounded-xl px-3.5 text-xs"
          >
            {submittingUrl ? (
              <Spinner className="size-3.5" />
            ) : (
              <Globe className="size-3.5" />
            )}
            <span>Scan Website</span>
          </Button>
        </div>
      </form>

      {/* Upload Reference File */}
      <div
        onDragOver={(e) => {
          if (!canEdit || isUploadingFile) return;
          if (e.dataTransfer?.types?.includes("Files")) {
            e.preventDefault();
            setDragOver(true);
          }
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          setDragOver(false);
          if (!canEdit || isUploadingFile) return;
          const files = e.dataTransfer?.files;
          if (files && files.length > 0) {
            e.preventDefault();
            void handleFilesSelected(files);
          }
        }}
        className={cn(
          "flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-dashed px-3.5 py-2.5 transition-colors",
          dragOver
            ? "border-primary/70 bg-primary/[0.06]"
            : "border-border/70 bg-foreground/[0.02]",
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
        <div className="min-w-0 space-y-0.5">
          <p className="text-xs font-medium text-foreground">
            Upload reference file
          </p>
          <p className="text-[11px] text-muted-foreground">
            {processingFileName
              ? `Reading ${processingFileName}…`
              : "Drop or choose Word, PDF, Excel, or text files."}
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!canEdit || isUploadingFile}
          onClick={() => fileInputRef.current?.click()}
          className="h-8 shrink-0 cursor-pointer gap-1.5 rounded-lg text-xs"
        >
          {isUploadingFile ? (
            <Spinner className="size-3.5" />
          ) : (
            <Upload className="size-3.5" />
          )}
          <span>{isUploadingFile ? "Saving…" : "Choose File"}</span>
        </Button>
      </div>

      {/* Saved References List */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-medium text-foreground">
            Saved references
          </h3>
          {references !== undefined && (
            <span className="text-[11px] tabular-nums text-muted-foreground">
              {count} {count === 1 ? "item" : "items"}
            </span>
          )}
        </div>

        {references === undefined ? (
          <div className="flex items-center justify-center rounded-xl border border-border/60 py-8">
            <Spinner className="size-4 text-primary" />
          </div>
        ) : references.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border/70 px-4 py-6 text-center">
            <p className="text-xs font-medium text-foreground">
              No saved references yet
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Add a public website or upload a reference file above to give
              GIA direction and structure.
            </p>
          </div>
        ) : (
          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {references.map((ref) => {
              const isExpanded = expandedId === ref._id;
              const previewText = ref.content.trim() || ref.summary.trim();
              const canPreview = previewText.length > 0;
              const meta = getReferenceMeta(ref);

              return (
                <div
                  key={ref._id}
                  className="rounded-xl border border-border/70 bg-card p-3 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <div className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg bg-foreground/[0.04] text-muted-foreground">
                        {ref.kind === "website" ? (
                          <Globe className="size-3.5" />
                        ) : (
                          <FileText className="size-3.5" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-xs font-medium text-foreground">
                            {ref.title}
                          </p>
                          <ReferenceStatusBadge status={ref.status} />
                        </div>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {meta}
                        </p>
                        {ref.status === "error" && ref.errorMessage && (
                          <p className="pt-0.5 text-[11px] leading-snug text-amber-700 dark:text-amber-300">
                            {ref.errorMessage}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {canPreview && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-expanded={isExpanded}
                          onClick={() =>
                            setExpandedId((prev) =>
                              prev === ref._id ? null : ref._id,
                            )
                          }
                          className="h-7 cursor-pointer gap-1 rounded-lg px-2 text-[11px] text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
                        >
                          <span>{isExpanded ? "Hide" : "Preview"}</span>
                          {isExpanded ? (
                            <ChevronUp className="size-3" />
                          ) : (
                            <ChevronDown className="size-3" />
                          )}
                        </Button>
                      )}
                      {canEdit && (
                        <ConfirmDeleteButton
                          itemName={ref.title}
                          itemType="reference"
                          size="icon"
                          className="size-7 cursor-pointer rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          onConfirm={() => handleDelete(ref)}
                        >
                          <Trash2 className="size-3.5" />
                        </ConfirmDeleteButton>
                      )}
                    </div>
                  </div>

                  {isExpanded && canPreview && (
                    <div className="mt-2.5 max-h-44 overflow-y-auto rounded-lg border border-border/60 bg-background px-3 py-2 text-[11px] leading-relaxed whitespace-pre-wrap break-words text-muted-foreground">
                      {previewText}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Whisper-quiet isolation note */}
      <div className="rounded-xl border border-border/60 bg-foreground/[0.02] px-3 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
        <p>
          Guidance only — never writes into your Marketing Playbook or Company
          Vault. GIA uses these only as inspiration and examples in
          Strategy Room and Marketing Playbook.
        </p>
      </div>

      <DialogFooter>
        <Button
          type="button"
          variant="ghost"
          onClick={onClose}
          className="cursor-pointer"
        >
          Close
        </Button>
      </DialogFooter>
    </div>
  );
}

export function ReferenceGuidanceDialog({
  open,
  onOpenChange,
  workspaceId,
  references,
  canEdit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: Id<"workspaces">;
  references: StrategyReferenceItem[] | undefined;
  canEdit: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Get Reference</DialogTitle>
          <DialogDescription>
            Add external websites or files as inspiration and examples for Growth
            Assistant in Strategy Room and Marketing Playbook.
          </DialogDescription>
        </DialogHeader>

        {open && (
          <ReferenceGuidanceBody
            workspaceId={workspaceId}
            references={references}
            canEdit={canEdit}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

export function ReferenceGuidanceButton({
  workspaceId,
}: {
  workspaceId: Id<"workspaces">;
}) {
  const [open, setOpen] = useState(false);
  const references = useQuery(api.strategy_references.listReferences, {
    workspaceId,
  });
  const myMembership = useQuery(api.members.getMyMembership, { workspaceId });
  const canEdit = Boolean(myMembership && myMembership.role !== "viewer");
  const referenceCount = references?.length ?? 0;
  const isScanning = Boolean(references?.some((r) => r.status === "scanning"));

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={!canEdit && referenceCount === 0}
        onClick={() => setOpen(true)}
        title="Add external websites or files as inspiration and examples for Strategy Room and Marketing Playbook AI — never written to your Marketing Playbook or Company Vault."
        className="h-7 shrink-0 cursor-pointer gap-1.5 rounded-lg px-2.5 text-xs whitespace-nowrap"
      >
        {isScanning ? (
          <Spinner className="size-3.5" />
        ) : (
          <Globe className="size-3.5" />
        )}
        <span>Get Reference</span>
        {referenceCount > 0 && (
          <span className="tabular-nums text-muted-foreground">
            ({referenceCount})
          </span>
        )}
      </Button>

      <ReferenceGuidanceDialog
        open={open}
        onOpenChange={setOpen}
        workspaceId={workspaceId}
        references={references}
        canEdit={canEdit}
      />
    </>
  );
}
