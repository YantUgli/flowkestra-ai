import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import type { OnboardingStepCard as OnboardingStepCardData } from "@/convex/schema/rooms.ts";
import { Button } from "@/components/ui/button.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { useOptionalAgentCursorActions } from "@/views/workspace/_lib/agent-cursor-context.tsx";
import { useRightPane } from "@/views/workspace/_lib/use-right-pane.ts";

export default function OnboardingStepCard({
  card,
  workspaceId: workspaceIdProp,
  isLatestStepCard = true,
}: {
  card: OnboardingStepCardData;
  workspaceId?: Id<"workspaces">;
  isLatestStepCard?: boolean;
}) {
  const { workspaceId: paramWorkspaceId } = useParams();
  const wsId = (workspaceIdProp ?? paramWorkspaceId) as Id<"workspaces"> | undefined;
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rightPane = useRightPane();
  const cursorActions = useOptionalAgentCursorActions();

  const onboardingState = useQuery(
    api.onboarding.getState,
    wsId ? { workspaceId: wsId } : "skip",
  );
  const stepTour = useMutation(api.onboarding.stepTour);
  const postStepDemoFollowUp = useMutation(api.onboarding.postStepDemoFollowUp);

  const [busy, setBusy] = useState<"prev" | "next" | "try" | null>(null);

  if (!wsId) return null;

  const isActiveStep = Boolean(
    onboardingState?.tourActive && onboardingState.tourStopIndex === card.stopIndex,
  );
  const isCardActive = isActiveStep && isLatestStepCard;
  const isContinuedBelow = isActiveStep && !isLatestStepCard;
  const isPastOrInactive = onboardingState !== undefined && !isActiveStep;

  const handleStep = async (action: "prev" | "next") => {
    if (!isCardActive || busy !== null) return;
    setBusy(action);
    try {
      cursorActions?.finishActSession();
      const res = await stepTour({ workspaceId: wsId, action });
      if (res.finished && res.message) {
        toast.success(res.message, { duration: 7000 });
      }
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update onboarding step"));
    } finally {
      setBusy(null);
    }
  };

  const handleTryIt = async () => {
    if (!isCardActive || !card.tryActionKind || busy !== null) return;
    setBusy("try");
    try {
      switch (card.tryActionKind) {
        case "scan_business": {
          cursorActions?.beginActSession("GIA", "Opening Refresh Business Info...");
          await cursorActions?.focusStageTarget({
            textMatch: "Scan Website / Upload Docs",
            thought: "Click Scan Website / Upload Docs to refresh your workspace!",
            pulseClick: true,
          });
          window.dispatchEvent(new CustomEvent("omni:open-business-scan"));
          cursorActions?.finishActSession();
          break;
        }
        case "billing_act_demo": {
          rightPane?.setOpen(true);
          cursorActions?.beginActSession("GIA", "Moving to Billing Plan with Act!");
          await cursorActions?.focusStageTarget({
            textMatch: "Billing Plan",
            thought: "Moving to Billing Plan with Act!",
            pulseClick: true,
          });
          const currentThreadParam =
            searchParams.get("thread") ??
            onboardingState?.tourThreadId ??
            rightPane?.getContinuousThreadId(wsId);
          if (currentThreadParam) {
            rightPane?.releaseContinuedThread?.();
          }
          const target = currentThreadParam
            ? `/w/${wsId}/settings?tab=billing&thread=${encodeURIComponent(currentThreadParam)}`
            : `/w/${wsId}/settings?tab=billing`;
          navigate(target);
          await postStepDemoFollowUp({ workspaceId: wsId, kind: "billing_arrived" });
          cursorActions?.finishActSession();
          break;
        }
        case "meeting_text_block":
        case "ga_html_card": {
          if (card.samplePrompt) {
            window.dispatchEvent(
              new CustomEvent("omni:onboarding-try-prompt", {
                detail: { prompt: card.samplePrompt },
              }),
            );
          }
          break;
        }
        case "invite_highlight": {
          cursorActions?.beginActSession(
            "GIA",
            "Click + Invite to add AI specialists or real teammates!",
            { sticky: true },
          );
          await cursorActions?.focusStageTarget({
            selector: "[data-onboarding-invite]",
            textMatch: "Invite",
            thought: "Click + Invite right above the composer!",
            pulseClick: false,
            allowRightPane: true,
          });
          window.dispatchEvent(new CustomEvent("omni:onboarding-open-invite"));
          break;
        }
        case "present_demo": {
          window.dispatchEvent(new CustomEvent("omni:onboarding-present-screen"));
          break;
        }
      }
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not run onboarding demo"));
      cursorActions?.finishActSession();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      className={
        isCardActive
          ? "mt-2 space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-2.5 text-xs"
          : "mt-2 space-y-2 rounded-lg border border-border/60 bg-muted/30 p-2.5 text-xs opacity-75"
      }
    >
      <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span className="font-medium text-foreground/85">
          Step {card.stopIndex + 1} of {card.totalStops}
        </span>
        {isContinuedBelow ? (
          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <Check className="size-3" />
            <span>Continued below</span>
          </span>
        ) : (
          isPastOrInactive && (
            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
              <Check className="size-3" />
              <span>Step completed</span>
            </span>
          )
        )}
      </div>

      {!isContinuedBelow && (
        <div className="flex flex-wrap items-center gap-1.5">
          {card.tryActionKind && isCardActive && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={busy !== null}
              onClick={() => void handleTryIt()}
              className="h-7 cursor-pointer gap-1.5 border border-primary/35 bg-primary/12 px-2.5 text-xs font-medium text-primary hover:bg-primary/20"
            >
              {busy === "try" ? (
                <Spinner className="size-3" />
              ) : (
                <Sparkles className="size-3.5" />
              )}
              <span>{card.tryLabel || "Try It Now"}</span>
            </Button>
          )}

          {card.canGoBack && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!isCardActive || busy !== null}
              onClick={() => void handleStep("prev")}
              className="h-7 cursor-pointer gap-1 px-2 text-xs"
            >
              {busy === "prev" ? <Spinner className="size-3" /> : <ArrowLeft className="size-3.5" />}
              <span>Back</span>
            </Button>
          )}

          <Button
            type="button"
            size="sm"
            variant={card.isFinal ? "default" : "outline"}
            disabled={!isCardActive || busy !== null}
            onClick={() => void handleStep("next")}
            className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
          >
            {busy === "next" ? (
              <Spinner className="size-3" />
            ) : card.isFinal ? (
              <CheckCircle2 className="size-3.5" />
            ) : (
              <ArrowRight className="size-3.5" />
            )}
            <span>{card.isFinal ? "Finish Onboarding" : "Next"}</span>
          </Button>
        </div>
      )}
    </div>
  );
}
