import { useState } from "react";
import { useMutation } from "convex/react";
import { ArrowLeft, ArrowRight, CheckCircle2, Compass, CornerUpLeft, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { getTourStops } from "@/convex/lib/onboarding_script.ts";
import { Button } from "@/components/ui/button.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/lib/errors.ts";

function formatShortBlurb(blurb: string): string {
  const firstLine = blurb.split("\n")[0] ?? blurb;
  return firstLine.replace(/\*\*/g, "").replace(/\*/g, "").trim();
}

export default function GuidedTourBar({
  workspaceId,
  stopIndex,
  tourVariant = "admin",
  isOffRoute,
  onReturnToStep,
}: {
  workspaceId: Id<"workspaces">;
  stopIndex: number;
  tourVariant?: "admin" | "member";
  isOffRoute?: boolean;
  onReturnToStep?: () => void;
}) {
  const stepTour = useMutation(api.onboarding.stepTour);
  const endTour = useMutation(api.onboarding.endTour);
  const [busy, setBusy] = useState<"prev" | "next" | "end" | null>(null);

  const stops = getTourStops(tourVariant === "admin");
  const safeIdx = Math.max(0, Math.min(stops.length - 1, stopIndex));
  const currentStop = stops[safeIdx]!;
  const isFirstStop = safeIdx === 0;
  const isFinalStop = safeIdx === stops.length - 1;
  const shortBlurb = formatShortBlurb(currentStop.blurb);

  const handleStep = async (action: "prev" | "next") => {
    if (busy !== null) return;
    setBusy(action);
    try {
      const res = await stepTour({ workspaceId, action });
      if (res.finished && res.message) {
        toast.success(res.message, { duration: 7000 });
      }
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not step through onboarding"));
    } finally {
      setBusy(null);
    }
  };

  const handleEnd = async () => {
    if (busy !== null) return;
    setBusy("end");
    try {
      const res = await endTour({ workspaceId });
      toast.success(res.message, { duration: 7000 });
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not finish onboarding"));
    } finally {
      setBusy(null);
    }
  };

  const showReturnToStep = Boolean(onReturnToStep) && isOffRoute !== false;

  return (
    <div
      role="region"
      aria-label="Onboarding progress"
      className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-primary/25 bg-primary/10 px-4 py-2 text-xs"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <Compass aria-hidden="true" className="size-3.5 shrink-0 text-primary" />
        <span className="shrink-0 font-semibold text-primary">
          Step {safeIdx + 1} of {stops.length}
        </span>
        <span className="shrink-0 font-medium text-foreground">{currentStop.label}</span>
        {shortBlurb && (
          <span className="hidden min-w-0 truncate text-muted-foreground md:inline">
            — {shortBlurb}
          </span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {showReturnToStep && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={busy !== null}
            onClick={onReturnToStep}
            className="h-7 cursor-pointer gap-1 border border-primary/35 bg-primary/15 px-2.5 text-xs font-medium text-primary hover:bg-primary/25"
          >
            <CornerUpLeft className="size-3.5" />
            <span>Return to Step {safeIdx + 1}</span>
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isFirstStop || busy !== null}
          onClick={() => void handleStep("prev")}
          className="h-7 cursor-pointer gap-1 px-2 text-xs"
        >
          {busy === "prev" ? <Spinner className="size-3" /> : <ArrowLeft className="size-3.5" />}
          <span>Back</span>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="default"
          disabled={busy !== null}
          onClick={() => void handleStep("next")}
          className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
        >
          {busy === "next" ? (
            <Spinner className="size-3" />
          ) : isFinalStop ? (
            <CheckCircle2 className="size-3.5" />
          ) : (
            <ArrowRight className="size-3.5" />
          )}
          <span>{isFinalStop ? "Finish" : "Next"}</span>
        </Button>
        {!isFinalStop && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={busy !== null}
            onClick={() => void handleEnd()}
            className="h-7 cursor-pointer gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
          >
            {busy === "end" ? <Spinner className="size-3" /> : <X className="size-3" />}
            <span>Skip</span>
          </Button>
        )}
      </div>
    </div>
  );
}
