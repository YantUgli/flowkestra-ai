import { useState } from "react";
import { useAction, useMutation } from "convex/react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import type { AgentCreationCard } from "@/convex/schema/rooms.ts";
import { Button } from "@/components/ui/button.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { useRightPane } from "@/views/workspace/_lib/use-right-pane.ts";

export default function AgentCreationStepCard({
  card,
  workspaceId: workspaceIdProp,
  threadId,
  isLatestCard = true,
}: {
  card: AgentCreationCard;
  workspaceId?: Id<"workspaces">;
  threadId?: Id<"projectThreads">;
  isLatestCard?: boolean;
}) {
  const { workspaceId: paramWorkspaceId } = useParams();
  const wsId = (workspaceIdProp ?? paramWorkspaceId) as Id<"workspaces"> | undefined;
  const navigate = useNavigate();
  const rightPane = useRightPane();

  const stepWizard = useMutation(api.agent_wizard.stepGuidedCreation);
  const completeWizard = useAction(api.agent_wizard.completeGuidedCreation);

  const initialValue =
    card.step === "what_when"
      ? card.draftWhatWhen ?? card.exampleValue
      : card.step === "extra_rules"
        ? card.draftExtraRules ?? card.exampleValue
        : "";

  const syncKey = `${card.wizardId}:${card.step}:${card.stepIndex}:${initialValue}`;
  const [syncedKey, setSyncedKey] = useState(syncKey);
  const [text, setText] = useState(initialValue);
  if (syncedKey !== syncKey) {
    setSyncedKey(syncKey);
    setText(initialValue);
  }
  const [busy, setBusy] = useState<"back" | "next" | "create" | null>(null);

  if (!wsId) return null;

  const isCompletedCard = card.step === "completed";
  const isFinishedElsewhere = Boolean(card.completedAt) && !isCompletedCard;
  const isActive = !isCompletedCard && !isFinishedElsewhere && isLatestCard;

  if (isCompletedCard) {
    return (
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs">
        <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="size-3.5 shrink-0" />
          <span>{card.createdAgentName ?? "Specialist"} created &amp; saved</span>
        </span>
        {card.createdAgentId && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              if (threadId) rightPane?.setContinuousThreadId(wsId, threadId);
              rightPane?.setAgentTab("assistant");
              rightPane?.setOpen(true);
              navigate(
                threadId
                  ? `/w/${wsId}/agents/${card.createdAgentId}?thread=${encodeURIComponent(threadId)}`
                  : `/w/${wsId}/agents/${card.createdAgentId}`,
              );
            }}
            className="h-7 cursor-pointer px-2.5 text-xs"
          >
            Open Agent Studio
          </Button>
        )}
      </div>
    );
  }

  const handleBack = async () => {
    if (!isActive || !threadId || busy !== null) return;
    setBusy("back");
    try {
      await stepWizard({
        workspaceId: wsId,
        threadId,
        wizardId: card.wizardId,
        action: "back",
        whatWhen: card.draftWhatWhen,
        extraRules: text.trim() || undefined,
      });
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not go back"));
    } finally {
      setBusy(null);
    }
  };

  const handleNext = async () => {
    if (!isActive || !threadId || busy !== null) return;
    const trimmed = text.trim();
    if (card.step === "what_when") {
      if (trimmed.length < 3) {
        toast.info("Tell GIA briefly what this agent should do first.");
        return;
      }
      setBusy("next");
      try {
        await stepWizard({
          workspaceId: wsId,
          threadId,
          wizardId: card.wizardId,
          action: "next",
          whatWhen: trimmed,
          extraRules: card.draftExtraRules,
        });
      } catch (error) {
        toast.error(getErrorMessage(error, "Could not continue"));
      } finally {
        setBusy(null);
      }
      return;
    }

    setBusy("create");
    try {
      const result = await completeWizard({
        workspaceId: wsId,
        threadId,
        wizardId: card.wizardId,
        whatWhen: (card.draftWhatWhen ?? "").trim() || trimmed,
        ...(trimmed ? { extraRules: trimmed } : {}),
      });
      rightPane?.setContinuousThreadId(wsId, threadId);
      rightPane?.setAgentTab("assistant");
      rightPane?.setOpen(true);
      navigate(
        `/w/${wsId}${result.route}?thread=${encodeURIComponent(threadId)}`,
      );
      toast.success(`Hired and saved ${result.agentName}`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not create agent"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      className={
        isActive
          ? "mt-2 space-y-2.5 rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs"
          : "mt-2 space-y-2 rounded-lg border border-border/60 bg-muted/30 p-2.5 text-xs opacity-75"
      }
    >
      <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span className="font-medium text-foreground/85">
          Step {card.stepIndex + 1} of {card.totalSteps}
          {card.step === "what_when" ? " · What & When" : " · Extra Boundaries"}
        </span>
        {!isActive && (
          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <Check className="size-3" />
            <span>{isFinishedElsewhere ? "Completed" : "Continued below"}</span>
          </span>
        )}
      </div>

      {card.step === "extra_rules" && (
        <div className="flex items-center gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-1 text-[11px] text-emerald-700 dark:text-emerald-300">
          <ShieldCheck className="size-3.5 shrink-0" />
          <span>Company Rules are already inherited automatically.</span>
        </div>
      )}

      {isActive ? (
        <>
          <div className="space-y-1">
            <Textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={3}
              disabled={busy !== null}
              aria-label={
                card.step === "what_when"
                  ? "What do you want this agent to do and when?"
                  : "Optional extra agent rules"
              }
              placeholder={
                card.step === "what_when"
                  ? "Describe what they should do and when..."
                  : "Leave blank if Company Rules are enough..."
              }
              className="min-h-18 resize-y bg-background text-xs leading-relaxed"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span>
                {card.step === "what_when"
                  ? "Pre-filled example — edit freely or keep as a starting point."
                  : "Optional: edit this example or clear it if no extra rule is needed."}
              </span>
              {text.trim().length > 0 && (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setText("")}
                  className="cursor-pointer text-[11px] font-medium text-primary hover:underline disabled:opacity-50"
                >
                  {card.step === "extra_rules" ? "No extra rules needed" : "Clear"}
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={card.stepIndex === 0 || busy !== null}
              onClick={() => void handleBack()}
              className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
            >
              {busy === "back" ? (
                <Spinner className="size-3" />
              ) : (
                <ArrowLeft className="size-3.5" />
              )}
              <span>Back</span>
            </Button>

            <Button
              type="button"
              size="sm"
              variant="default"
              disabled={
                busy !== null || (card.step === "what_when" && text.trim().length < 3)
              }
              onClick={() => void handleNext()}
              className="h-7 cursor-pointer gap-1.5 px-3 text-xs"
            >
              {busy === "next" || busy === "create" ? (
                <Spinner className="size-3" />
              ) : card.step === "extra_rules" ? (
                <Sparkles className="size-3.5" />
              ) : (
                <ArrowRight className="size-3.5" />
              )}
              <span>
                {busy === "create"
                  ? "Setting up & saving..."
                  : card.step === "extra_rules"
                    ? "Create & Set Up Agent"
                    : "Next"}
              </span>
            </Button>
          </div>
        </>
      ) : (
        initialValue && (
          <p className="rounded-md bg-background/60 px-2.5 py-1.5 text-[11px] text-muted-foreground">
            {initialValue}
          </p>
        )
      )}
    </div>
  );
}
