import { useRef, useState, type DragEvent } from "react";
import {
  FileText,
  ImagePlus,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import {
  scanDocumentReferenceFile,
  type ScannedDocumentReference,
} from "@/lib/document-reference-scan.ts";
import type { DocTemplateKind } from "@/lib/document-studio-engine.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import { DOC_KIND_LABELS } from "./doc-studio-types.ts";

const KIND_OPTIONS: DocTemplateKind[] = [
  "quotation",
  "invoice",
  "proposal",
  "letter",
];

export type DocMatchStyleDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Shows the template type selector when starting a fresh template from Documents Home. */
  showKindPicker?: boolean;
  defaultKind?: DocTemplateKind;
  targetTemplateName?: string;
  onConfirm: (payload: {
    reference: ScannedDocumentReference;
    kind: DocTemplateKind;
    extraNotes: string;
  }) => void;
};

export function DocMatchStyleDialog({
  open,
  onOpenChange,
  showKindPicker = false,
  defaultKind = "quotation",
  targetTemplateName,
  onConfirm,
}: DocMatchStyleDialogProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [reference, setReference] = useState<ScannedDocumentReference | null>(
    null,
  );
  const [selectedKind, setSelectedKind] = useState<DocTemplateKind | null>(null);
  const [extraNotes, setExtraNotes] = useState("");
  const kind = selectedKind ?? defaultKind;

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      setReference(null);
      setSelectedKind(null);
      setExtraNotes("");
      setScanError(null);
      setDragging(false);
    }
    onOpenChange(nextOpen);
  };

  const processFile = async (file: File) => {
    setScanning(true);
    setScanError(null);
    try {
      const scanned = await scanDocumentReferenceFile(file);
      setReference(scanned);
    } catch (err) {
      const msg = getErrorMessage(err, "Could not scan that file.");
      setScanError(msg);
      toast.error(msg);
    } finally {
      setScanning(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleConfirm = () => {
    if (!reference) return;
    const payload = {
      reference,
      kind,
      extraNotes: extraNotes.trim(),
    };
    handleClose(false);
    onConfirm(payload);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-lg bg-card">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Sparkles className="size-4 text-primary" />
            <span>Match a Document Style</span>
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            {targetTemplateName
              ? `Drop a photo, screenshot, or PDF you like. GIA will copy its artwork, colors (overriding your Brand Kit colors), fonts, and sizes into "${targetTemplateName}" — replacing all text with your smart fill-in slots.`
              : "Drop a photo, screenshot, or PDF you love. GIA will copy its artwork, colors (overriding your Brand Kit colors), fonts, and sizes into a fresh A4 template — replacing all text with your smart fill-in slots."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,application/pdf,.pdf"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void processFile(file);
            }}
          />

          {!reference ? (
            <div
              role="button"
              tabIndex={0}
              onClick={() => !scanning && fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if ((e.key === "Enter" || e.key === " ") && !scanning) {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              className={cn(
                "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-5 py-8 text-center transition-colors",
                dragging
                  ? "border-primary bg-primary/10"
                  : "border-border bg-background/60 hover:border-primary/50 hover:bg-muted/40",
                scanning && "pointer-events-none opacity-75",
              )}
            >
              {scanning ? (
                <>
                  <Spinner className="size-6 text-primary" />
                  <p className="text-xs font-medium text-foreground">
                    Scanning document preview…
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Preparing page 1 for GIA to read cleanly.
                  </p>
                </>
              ) : (
                <>
                  <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Upload className="size-5" />
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-xs font-semibold text-foreground">
                      Click to upload or drag a file here
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      PNG, JPG, WebP (up to 15 MB) or PDF (up to 20 MB, uses page 1)
                    </p>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-border bg-background/60">
              <div className="flex items-center justify-between gap-2 border-b border-border/70 px-3 py-2">
                <div className="flex min-w-0 items-center gap-2 text-xs">
                  {reference.sourceKind === "pdf" ? (
                    <FileText className="size-3.5 shrink-0 text-primary" />
                  ) : (
                    <ImagePlus className="size-3.5 shrink-0 text-primary" />
                  )}
                  <span className="truncate font-medium text-foreground">
                    {reference.fileName}
                  </span>
                  {reference.sourceKind === "pdf" && (
                    <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                      Page 1 of {reference.pageCount}
                    </span>
                  )}
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Remove reference file"
                  onClick={() => setReference(null)}
                  className="size-6 shrink-0 cursor-pointer text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3.5" />
                </Button>
              </div>
              <div className="flex max-h-56 justify-center overflow-auto bg-muted/40 p-3">
                <img
                  src={reference.imageDataUrl}
                  alt={`Preview of ${reference.fileName}`}
                  className="max-h-48 rounded-[3px] bg-white object-contain shadow-md ring-1 ring-black/10"
                />
              </div>
            </div>
          )}

          {scanError && (
            <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-[11px] text-destructive">
              {scanError}
            </p>
          )}

          {showKindPicker && (
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-foreground">
                Document Type
              </Label>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {KIND_OPTIONS.map((opt) => {
                  const active = kind === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setSelectedKind(opt)}
                      className={cn(
                        "h-8 cursor-pointer rounded-lg border px-2 text-xs transition-colors",
                        active
                          ? "border-primary/50 bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                          : "border-border/70 bg-background/60 text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                      )}
                    >
                      {DOC_KIND_LABELS[opt]}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label
              htmlFor="doc-match-style-notes"
              className="text-xs font-medium text-foreground"
            >
              Any extra direction?{" "}
              <span className="font-normal text-muted-foreground">(optional)</span>
            </Label>
            <Textarea
              id="doc-match-style-notes"
              rows={2}
              maxLength={400}
              value={extraNotes}
              onChange={(e) => setExtraNotes(e.target.value)}
              placeholder='e.g. "Match the header curve and gold accents exactly, keep tables airy."'
              className="resize-none bg-background text-xs"
            />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleClose(false)}
            className="cursor-pointer text-xs"
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!reference || scanning}
            onClick={handleConfirm}
            className="cursor-pointer gap-1.5 text-xs"
          >
            <Sparkles className="size-3.5" />
            <span>Match This Style with GIA</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
