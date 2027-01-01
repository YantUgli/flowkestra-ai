import { useId, useMemo, useRef, useState } from "react";
import { BookOpen, FileText, Search, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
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
import { cn } from "@/lib/utils.ts";

export const MAX_VAULT_PICK_COUNT = 8;
export const MAX_UPLOAD_SCAN_COUNT = 5;

export type UploadedStrategyDocItem = {
  id: string;
  file: File;
  title: string;
  text: string;
  fileSize: number;
  mimeType?: string;
};

export type StrategyVaultDocSummary = {
  _id: string;
  title: string;
  fileName?: string;
  fileSize?: number;
  charCount: number;
  sourceKind?: "manual" | "foundation" | "strategy_report" | "strategy_session";
};

function stripFileExtension(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, "").trim() || fileName;
}

export default function StrategyDocSourcesField({
  vaultDocs,
  selectedVaultDocIds,
  onChangeSelectedVaultDocIds,
  uploadedFiles,
  onChangeUploadedFiles,
  disabled = false,
  compact = false,
}: {
  vaultDocs: StrategyVaultDocSummary[] | undefined;
  selectedVaultDocIds: string[];
  onChangeSelectedVaultDocIds: (next: string[]) => void;
  uploadedFiles: UploadedStrategyDocItem[];
  onChangeUploadedFiles: (next: UploadedStrategyDocItem[]) => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [vaultDialogOpen, setVaultDialogOpen] = useState(false);
  const [vaultSearch, setVaultSearch] = useState("");
  const [parsingFileName, setParsingFileName] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const selectedIdSet = useMemo(() => new Set(selectedVaultDocIds), [selectedVaultDocIds]);
  const vaultDocMap = useMemo(() => {
    const map = new Map<string, StrategyVaultDocSummary>();
    for (const d of vaultDocs ?? []) {
      map.set(d._id, d);
    }
    return map;
  }, [vaultDocs]);

  const selectedVaultDocs = useMemo(
    () =>
      selectedVaultDocIds
        .map((id) => vaultDocMap.get(id))
        .filter((d): d is StrategyVaultDocSummary => Boolean(d)),
    [selectedVaultDocIds, vaultDocMap],
  );

  const filteredVaultDocs = useMemo(() => {
    const list = vaultDocs ?? [];
    const q = vaultSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        (d.fileName ?? "").toLowerCase().includes(q),
    );
  }, [vaultDocs, vaultSearch]);

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || disabled) return;
    const incoming = Array.from(fileList);
    const remainingSlots = MAX_UPLOAD_SCAN_COUNT - uploadedFiles.length;
    if (remainingSlots <= 0) {
      toast.error(`You can attach up to ${MAX_UPLOAD_SCAN_COUNT} files per scan.`);
      return;
    }

    const toProcess = incoming.slice(0, remainingSlots);
    if (incoming.length > remainingSlots) {
      toast.info(`Only the first ${remainingSlots} file(s) were added (max ${MAX_UPLOAD_SCAN_COUNT}).`);
    }

    const nextItems: UploadedStrategyDocItem[] = [];
    for (const file of toProcess) {
      setParsingFileName(file.name);
      try {
        const parsed = await parseDocumentFile(file);
        if (!parsed.body.trim()) {
          toast.error(`"${file.name}" doesn't have readable text to scan.`);
          continue;
        }
        nextItems.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          title: parsed.title || stripFileExtension(file.name).slice(0, 120),
          text: parsed.body,
          fileSize: parsed.fileSize || file.size,
          mimeType: parsed.mimeType || undefined,
        });
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : `Could not read "${file.name}".`,
        );
      }
    }
    setParsingFileName(null);

    if (nextItems.length > 0) {
      onChangeUploadedFiles([...uploadedFiles, ...nextItems]);
    }
  };

  const toggleVaultDoc = (docId: string) => {
    if (selectedIdSet.has(docId)) {
      onChangeSelectedVaultDocIds(selectedVaultDocIds.filter((id) => id !== docId));
      return;
    }
    if (selectedVaultDocIds.length >= MAX_VAULT_PICK_COUNT) {
      toast.error(`Pick up to ${MAX_VAULT_PICK_COUNT} Company Vault documents per scan.`);
      return;
    }
    onChangeSelectedVaultDocIds([...selectedVaultDocIds, docId]);
  };

  const vaultCount = vaultDocs?.length ?? 0;
  const hasAttachments = selectedVaultDocs.length > 0 || uploadedFiles.length > 0;

  return (
    <div
      onDragOver={(e) => {
        if (disabled) return;
        if (e.dataTransfer?.types?.includes("Files")) {
          e.preventDefault();
          setDragOver(true);
        }
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        setDragOver(false);
        if (disabled) return;
        const files = e.dataTransfer?.files;
        if (files && files.length > 0) {
          e.preventDefault();
          void handleFilesSelected(files);
        }
      }}
      className={cn(
        "space-y-2.5 rounded-xl border border-dashed px-3.5 transition-colors",
        compact ? "py-2.5" : "py-3",
        dragOver
          ? "border-primary/70 bg-primary/[0.06]"
          : "border-border/70 bg-foreground/[0.02]",
      )}
    >
      <input
        ref={fileInputRef}
        id={inputId}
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
        <div className="min-w-0">
          <p className="text-xs font-medium text-foreground">
            Company documents{" "}
            <span className="font-normal text-muted-foreground">(optional)</span>
          </p>
          <p className="text-[11px] text-muted-foreground">
            Upload Word, PDF, Excel, or text files — or pick existing docs from Company Vault.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled || Boolean(parsingFileName)}
            onClick={() => fileInputRef.current?.click()}
            className="h-7 cursor-pointer gap-1.5 rounded-lg text-xs"
          >
            {parsingFileName ? (
              <Spinner className="size-3" />
            ) : (
              <Upload className="size-3" />
            )}
            <span>
              {parsingFileName ? "Reading…" : "Upload file"}
            </span>
          </Button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => setVaultDialogOpen(true)}
            className="h-7 cursor-pointer gap-1.5 rounded-lg text-xs"
          >
            <BookOpen className="size-3" />
            <span>
              Pick from Company Vault
              {vaultCount > 0 ? ` (${vaultCount})` : ""}
            </span>
          </Button>
        </div>
      </div>

      {hasAttachments && (
        <div className="space-y-2 border-t border-border/50 pt-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {selectedVaultDocs.map((doc) => (
              <span
                key={`vault-${doc._id}`}
                className="inline-flex max-w-[240px] items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/[0.06] px-2 py-1 text-[11px] text-foreground"
              >
                <BookOpen className="size-3 shrink-0 text-primary" />
                <span className="truncate font-medium">{doc.title}</span>
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={`Remove ${doc.title}`}
                  onClick={() =>
                    onChangeSelectedVaultDocIds(
                      selectedVaultDocIds.filter((id) => id !== doc._id),
                    )
                  }
                  className="cursor-pointer rounded p-0.5 text-muted-foreground hover:text-foreground disabled:pointer-events-none"
                >
                  <X className="size-3" />
                </button>
              </span>
            ))}

            {uploadedFiles.map((item) => (
              <span
                key={`upload-${item.id}`}
                className="inline-flex max-w-[260px] items-center gap-1.5 rounded-lg border border-border/70 bg-background/80 px-2 py-1 text-[11px] text-foreground"
              >
                <FileText className="size-3 shrink-0 text-muted-foreground" />
                <span className="truncate font-medium">{item.title}</span>
                <span className="shrink-0 text-[10px] text-muted-foreground">
                  {formatFileSize(item.fileSize)}
                </span>
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={`Remove ${item.title}`}
                  onClick={() =>
                    onChangeUploadedFiles(
                      uploadedFiles.filter((f) => f.id !== item.id),
                    )
                  }
                  className="cursor-pointer rounded p-0.5 text-muted-foreground hover:text-foreground disabled:pointer-events-none"
                >
                  <X className="size-3" />
                </button>
              </span>
            ))}
          </div>

          {uploadedFiles.length > 0 && (
            <p className="text-[11px] text-muted-foreground">
              Scanned for this report only, then discarded automatically (never saved to Company Vault).
            </p>
          )}
        </div>
      )}

      <Dialog open={vaultDialogOpen} onOpenChange={setVaultDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Pick from Company Vault</DialogTitle>
            <DialogDescription>
              Choose up to {MAX_VAULT_PICK_COUNT} documents for the AI to read. If you leave none picked, AI checks your recent Vault docs automatically.
            </DialogDescription>
          </DialogHeader>

          {vaultDocs === undefined ? (
            <div className="flex items-center justify-center py-8">
              <Spinner className="size-5 text-primary" />
            </div>
          ) : vaultDocs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border/70 px-4 py-8 text-center">
              <BookOpen className="mx-auto mb-2 size-6 text-muted-foreground/60" />
              <p className="text-sm font-medium text-foreground">
                No documents in Company Vault yet
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Close this window and click &ldquo;Upload file&rdquo; to attach your brochure, price list, or deck directly.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {vaultDocs.length > 4 && (
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={vaultSearch}
                    onChange={(e) => setVaultSearch(e.target.value)}
                    placeholder="Search Company Vault…"
                    className="h-8 pl-8 text-xs"
                  />
                </div>
              )}

              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>
                  {selectedVaultDocIds.length === 0
                    ? "None picked (auto-reads top recent Vault docs)"
                    : `${selectedVaultDocIds.length} of ${MAX_VAULT_PICK_COUNT} max selected`}
                </span>
                {selectedVaultDocIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onChangeSelectedVaultDocIds([])}
                    className="cursor-pointer font-medium text-primary hover:underline"
                  >
                    Clear selection
                  </button>
                )}
              </div>

              <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                {filteredVaultDocs.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    No Vault documents match &ldquo;{vaultSearch.trim()}&rdquo;.
                  </p>
                ) : (
                  filteredVaultDocs.map((doc) => {
                    const checked = selectedIdSet.has(doc._id);
                    const ext = doc.fileName?.split(".").pop()?.toUpperCase();
                    const sizeLabel = formatFileSize(doc.fileSize);
                    const checkId = `${inputId}-vault-doc-${doc._id}`;
                    return (
                      <Label
                        key={doc._id}
                        htmlFor={checkId}
                        className={cn(
                          "flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 transition-colors",
                          checked
                            ? "border-primary/40 bg-primary/[0.06]"
                            : "border-border/70 bg-background/60 hover:bg-foreground/[0.03]",
                        )}
                      >
                        <Checkbox
                          id={checkId}
                          checked={checked}
                          onCheckedChange={() => toggleVaultDoc(doc._id)}
                          className="mt-0.5"
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-xs font-medium text-foreground">
                              {doc.title}
                            </span>
                            {(doc.sourceKind === "foundation" || doc.sourceKind === "strategy_report") && (
                              <Badge
                                variant="secondary"
                                className="px-1.5 py-0 text-[10px]"
                              >
                                Active Knowledge
                              </Badge>
                            )}
                            {ext && (
                              <Badge
                                variant="outline"
                                className="px-1.5 py-0 text-[10px]"
                              >
                                {ext}
                              </Badge>
                            )}
                          </div>
                          <p className="text-[11px] font-normal text-muted-foreground">
                            {sizeLabel ? `${sizeLabel} · ` : ""}
                            {doc.charCount.toLocaleString()} characters
                          </p>
                        </div>
                      </Label>
                    );
                  })
                )}
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              size="sm"
              onClick={() => setVaultDialogOpen(false)}
              className="cursor-pointer"
            >
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
