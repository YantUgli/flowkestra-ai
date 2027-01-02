import { useEffect, useId, useRef, useState } from "react";
import { Check, RotateCcw, X } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert.tsx";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { LiveApiError } from "@/live/client.ts";
import {
  hasReason,
  REVISION_REASONS,
  toggleReason,
} from "@/live/decision.ts";
import { getErrorMessage } from "@/live/forms.ts";
import { liveClient } from "@/live/session.ts";
import type { BriefResponse } from "@/live/types.ts";
import { useAction } from "@/live/use-action.ts";
import { ActionError } from "./campaign-shared.tsx";
import { StreamStepsPanel } from "./live-page-shell.tsx";

export type BriefDecisionOutcome = "shared" | "share_failed" | "returned";

export function BriefDecisionPanel({
  briefId,
  onDecided,
  onConflict,
  compact = false,
}: {
  briefId: string;
  label?: string;
  onDecided: (updated: BriefResponse, outcome: BriefDecisionOutcome) => void;
  onConflict: () => void;
  compact?: boolean;
}) {
  const noteId = useId();
  const [mode, setMode] = useState<"idle" | "revisi" | "tolak">("idle");
  const [note, setNote] = useState("");
  const [pendingAction, setPendingAction] = useState<"setujui" | "revisi" | "tolak" | null>(
    null,
  );
  const [approvedBrief, setApprovedBrief] = useState<BriefResponse | null>(null);
  const [approveDialogOpen, setApproveDialogOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);

  const { busy: sharingBusy, error: shareError, steps, run } = useAction();

  const mountedRef = useRef(true);
  // Synchronous lock stops double clicks before React commits pendingAction.
  const submittingRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const revisionButtonRef = useRef<HTMLButtonElement | null>(null);
  const rejectButtonRef = useRef<HTMLButtonElement | null>(null);
  const returnFocusToRef = useRef<"revisi" | "tolak" | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (mode === "revisi" || mode === "tolak") {
      textareaRef.current?.focus();
      return;
    }
    const target = returnFocusToRef.current;
    if (target === "revisi") {
      returnFocusToRef.current = null;
      revisionButtonRef.current?.focus();
    } else if (target === "tolak") {
      returnFocusToRef.current = null;
      rejectButtonRef.current?.focus();
    }
  }, [mode]);

  const busy = pendingAction !== null || sharingBusy !== null;
  const containerClass = compact
    ? "space-y-3 rounded-lg border bg-muted/30 p-3"
    : "space-y-3 rounded-xl border bg-muted/30 p-4";

  const openForm = (nextMode: "revisi" | "tolak") => {
    if (busy || submittingRef.current) return;
    setError(null);
    setNoteError(null);
    setMode(nextMode);
  };

  const cancelForm = () => {
    if (busy) return;
    returnFocusToRef.current = mode === "revisi" || mode === "tolak" ? mode : null;
    setMode("idle");
    setNote("");
    setNoteError(null);
    setError(null);
  };

  const submitApprove = async () => {
    if (submittingRef.current || approvedBrief !== null) return;
    submittingRef.current = true;
    setError(null);
    setPendingAction("setujui");

    let updated: BriefResponse;
    try {
      updated = await liveClient().decideBrief(briefId, {
        keputusan: "setujui",
        catatan: null,
      });
    } catch (err) {
      submittingRef.current = false;
      if (!mountedRef.current) return;
      const msg = getErrorMessage(err);
      setError(msg);
      setApproveDialogOpen(false);
      setPendingAction(null);
      if (err instanceof LiveApiError && err.status === 409) {
        toast.error(msg);
        onConflict();
      }
      return;
    }

    if (!mountedRef.current) return;
    // Approval is final from here on; keep submittingRef locked so it cannot run again.
    setApproveDialogOpen(false);
    setApprovedBrief(updated);
    setPendingAction(null);

    const shared = await run("tugas", (onEvent, signal) =>
      liveClient().createTasks(briefId, onEvent, signal),
    );
    if (!mountedRef.current) return;
    onDecided(updated, shared ? "shared" : "share_failed");
  };

  const submitReturn = async (keputusan: "revisi" | "tolak") => {
    if (submittingRef.current || approvedBrief !== null) return;
    setError(null);
    setNoteError(null);

    const trimmedNote = note.trim();
    if (trimmedNote === "") {
      setNoteError("Pilih alasan atau tulis catatan dulu.");
      textareaRef.current?.focus();
      return;
    }

    submittingRef.current = true;
    setPendingAction(keputusan);
    try {
      const updated = await liveClient().decideBrief(briefId, {
        keputusan,
        catatan: trimmedNote,
      });
      if (!mountedRef.current) return;
      toast.success(
        keputusan === "revisi" ? "Permintaan revisi dikirim." : "Brief ditolak.",
      );
      onDecided(updated, "returned");
    } catch (err) {
      submittingRef.current = false;
      if (!mountedRef.current) return;
      const msg = getErrorMessage(err);
      setError(msg);
      if (err instanceof LiveApiError && err.status === 409) {
        toast.error(msg);
        onConflict();
      }
    } finally {
      if (mountedRef.current) {
        setPendingAction(null);
      }
    }
  };

  if (approvedBrief !== null) {
    return (
      <div className={containerClass}>
        <p className="text-sm font-medium text-foreground">
          Brief sudah disetujui.
        </p>
        <StreamStepsPanel
          title="Membagi tugas ke Marketing dan Sales"
          steps={steps}
          running={sharingBusy === "tugas"}
        />
        {shareError && <ActionError message={shareError} />}
      </div>
    );
  }

  return (
    <div className={containerClass}>
      {error && (
        <Alert variant="destructive">
          <AlertDescription className="break-words">{error}</AlertDescription>
        </Alert>
      )}

      {mode === "idle" ? (
        <div className="flex flex-wrap items-center gap-2">
          <AlertDialog
            open={approveDialogOpen}
            onOpenChange={(open) => {
              if (!busy) setApproveDialogOpen(open);
            }}
          >
            <AlertDialogTrigger asChild>
              <Button
                type="button"
                size="sm"
                disabled={busy}
                className="cursor-pointer"
              >
                {pendingAction === "setujui" ? (
                  <Spinner className="size-3.5" />
                ) : (
                  <Check className="size-3.5" />
                )}
                Setujui
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Setujui brief ini?</AlertDialogTitle>
                <AlertDialogDescription>
                  Brief ini menjadi acuan tim, dan tugas Marketing dan Sales langsung dibagi. Kalau ada brief lama yang masih berlaku, brief ini menggantikannya.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={busy} className="cursor-pointer">
                  Batal
                </AlertDialogCancel>
                <AlertDialogAction
                  disabled={busy}
                  onClick={(e) => {
                    e.preventDefault();
                    void submitApprove();
                  }}
                  className="cursor-pointer"
                >
                  {pendingAction === "setujui" && <Spinner className="size-3.5" />}
                  Ya, setujui
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <Button
            ref={revisionButtonRef}
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => openForm("revisi")}
            className="cursor-pointer"
          >
            <RotateCcw className="size-3.5" />
            Minta revisi
          </Button>

          <Button
            ref={rejectButtonRef}
            type="button"
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => openForm("tolak")}
            className="cursor-pointer text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <X className="size-3.5" />
            Tolak
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="space-y-2">
            <Label htmlFor={noteId}>
              {mode === "revisi" ? "Apa yang perlu diubah?" : "Kenapa ditolak?"}
            </Label>
            <div className="flex flex-wrap gap-2">
              {REVISION_REASONS.map((reason) => {
                const pressed = hasReason(note, reason);
                return (
                  <Button
                    key={reason}
                    type="button"
                    variant={pressed ? "secondary" : "outline"}
                    aria-pressed={pressed}
                    disabled={busy}
                    onClick={() => {
                      setNote((current) => toggleReason(current, reason));
                      if (noteError) setNoteError(null);
                    }}
                    className={
                      pressed
                        ? "h-auto min-h-9 cursor-pointer border border-primary/40 px-3 py-1.5 text-left whitespace-normal"
                        : "h-auto min-h-9 cursor-pointer px-3 py-1.5 text-left whitespace-normal"
                    }
                  >
                    {reason}
                  </Button>
                );
              })}
            </div>
            <Textarea
              ref={textareaRef}
              id={noteId}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                if (noteError) setNoteError(null);
              }}
              disabled={busy}
              aria-invalid={noteError !== null}
              className="min-h-20 bg-background"
            />
            {noteError && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {noteError}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={mode === "tolak" ? "destructive" : "default"}
              disabled={busy}
              onClick={() => void submitReturn(mode)}
              className="cursor-pointer"
            >
              {pendingAction === mode && <Spinner className="size-3.5" />}
              {mode === "revisi" ? "Kirim ke Kreatif" : "Tolak brief"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={cancelForm}
              className="cursor-pointer"
            >
              Batal
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
