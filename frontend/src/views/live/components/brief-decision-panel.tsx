import { useId, useState } from "react";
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
import { getErrorMessage } from "@/live/forms.ts";
import { liveClient } from "@/live/session.ts";
import type { BriefResponse } from "@/live/types.ts";

export function BriefDecisionPanel({
  briefId,
  label,
  onDecided,
  onConflict,
  compact = false,
}: {
  briefId: string;
  label?: string;
  onDecided: (brief: BriefResponse) => void;
  onConflict: () => void;
  compact?: boolean;
}) {
  const noteId = useId();
  const [note, setNote] = useState("");
  const [pendingAction, setPendingAction] = useState<"setujui" | "revisi" | "tolak" | null>(
    null,
  );
  const [approveDialogOpen, setApproveDialogOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);

  const busy = pendingAction !== null;

  const submitDecision = async (keputusan: "setujui" | "revisi" | "tolak") => {
    setError(null);
    setNoteError(null);

    const trimmedNote = note.trim();
    if ((keputusan === "revisi" || keputusan === "tolak") && trimmedNote === "") {
      setNoteError(
        keputusan === "revisi"
          ? "Tulis catatan revisi agar tim Kreatif tahu yang perlu diperbaiki."
          : "Tulis alasan penolakan terlebih dahulu.",
      );
      return;
    }

    setPendingAction(keputusan);
    try {
      const updated = await liveClient().decideBrief(briefId, {
        keputusan,
        catatan: trimmedNote === "" ? null : trimmedNote,
      });
      setApproveDialogOpen(false);
      setNote("");
      const message =
        keputusan === "setujui"
          ? "Brief disetujui."
          : keputusan === "revisi"
            ? "Permintaan revisi dikirim."
            : "Brief ditolak.";
      toast.success(message);
      onDecided(updated);
    } catch (err) {
      const msg = getErrorMessage(err);
      setError(msg);
      if (err instanceof LiveApiError && err.status === 409) {
        setApproveDialogOpen(false);
        toast.error(msg);
        onConflict();
      }
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <div
      className={
        compact
          ? "space-y-3 rounded-lg border bg-muted/30 p-3"
          : "space-y-3 rounded-xl border bg-muted/30 p-4"
      }
    >
      <div className="space-y-1.5">
        <Label htmlFor={noteId}>
          Catatan Owner{" "}
          <span className="font-normal text-muted-foreground">
            (wajib untuk Minta revisi atau Tolak)
          </span>
        </Label>
        <Textarea
          id={noteId}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            if (noteError) setNoteError(null);
          }}
          placeholder="Contoh: Sesuaikan diskon maksimal atau perjelas target audiens."
          disabled={busy}
          aria-invalid={noteError !== null}
          className="min-h-18 bg-background"
        />
        {noteError && (
          <p role="alert" className="text-xs font-medium text-destructive">
            {noteError}
          </p>
        )}
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription className="break-words">{error}</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <AlertDialog open={approveDialogOpen} onOpenChange={setApproveDialogOpen}>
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
                {label
                  ? `${label} akan menjadi acuan aktif campaign ini.`
                  : "Brief ini akan menjadi acuan aktif campaign ini."}
                {" "}Versi sebelumnya yang disetujui akan digantikan.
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
                  void submitDecision("setujui");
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
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => void submitDecision("revisi")}
          className="cursor-pointer"
        >
          {pendingAction === "revisi" ? (
            <Spinner className="size-3.5" />
          ) : (
            <RotateCcw className="size-3.5" />
          )}
          Minta revisi
        </Button>

        <Button
          type="button"
          size="sm"
          variant="destructive"
          disabled={busy}
          onClick={() => void submitDecision("tolak")}
          className="cursor-pointer"
        >
          {pendingAction === "tolak" ? (
            <Spinner className="size-3.5" />
          ) : (
            <X className="size-3.5" />
          )}
          Tolak
        </Button>
      </div>
    </div>
  );
}
