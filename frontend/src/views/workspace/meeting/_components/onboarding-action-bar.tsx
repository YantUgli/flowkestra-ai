import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useNavigate } from "react-router-dom";
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Compass,
  ScanSearch,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import BusinessScanModal from "@/components/business-scan-modal.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog.tsx";
import { getErrorMessage } from "@/lib/errors.ts";

export default function OnboardingActionBar({
  workspaceId,
  onOpenScan,
}: {
  workspaceId: Id<"workspaces">;
  onOpenScan?: () => void;
}) {
  const navigate = useNavigate();
  const state = useQuery(api.onboarding.getState, { workspaceId });
  const billing = useQuery(api.billing.get, { workspaceId });
  const addDoc = useMutation(api.knowledge.addDoc);
  const markKnowledgePushed = useMutation(api.onboarding.markKnowledgePushed);
  const pushCompanyRules = useMutation(api.onboarding.pushCompanyRules);
  const pushStarterAgent = useMutation(api.onboarding.pushStarterAgent);
  const pushPersonal = useMutation(api.onboarding.pushPersonalPreferences);
  const setStatus = useMutation(api.onboarding.setStatus);
  const saveAndStartTour = useMutation(api.onboarding.saveAndStartTour);

  const [busy, setBusy] = useState<string | null>(null);
  const [confirmSkipOpen, setConfirmSkipOpen] = useState(false);
  const [localScanOpen, setLocalScanOpen] = useState(false);

  if (!state || state.status !== "in_progress") return null;

  const isAdmin = state.isAdmin;
  const draft = state.draft as {
    sessionKind?: string;
    restartedSession?: boolean;
    websiteUrl?: string;
    companySummary?: string;
    companyGoal?: string;
    toneAndRules?: string;
    recommendedAgentName?: string;
    recommendedAgentRole?: string;
    personalRole?: string;
    personalStyle?: string;
    pushedCompanyKnowledge?: boolean;
    pushedCompanyRules?: boolean;
    pushedStarterAgent?: boolean;
    pushedPersonal?: boolean;
  };

  const hasKnowledge = Boolean(draft.websiteUrl?.trim() || draft.companySummary?.trim());
  const hasRules = Boolean(draft.companyGoal?.trim() || draft.toneAndRules?.trim());
  const hasAgent = Boolean(draft.recommendedAgentName?.trim() || draft.recommendedAgentRole?.trim());
  const hasPersonal = Boolean(draft.personalRole?.trim() || draft.personalStyle?.trim());
  if (draft.sessionKind === "company_discovery") return null;
  const isRestartedSession = Boolean(draft.restartedSession);

  const saveKnowledgeOnly = async () => {
    const body = [
      draft.websiteUrl?.trim() ? `Website: ${draft.websiteUrl.trim()}` : "",
      draft.companySummary?.trim() ?? "",
    ]
      .filter(Boolean)
      .join("\n\n");
    if (!body) return;
    await addDoc({
      workspaceId,
      title: "Company Overview (Onboarding)",
      body,
    });
    await markKnowledgePushed({ workspaceId });
  };

  const runSingleSave = async (
    key: string,
    fn: () => Promise<unknown>,
    successMsg: string,
    errorFallback: string,
  ) => {
    setBusy(key);
    try {
      await fn();
      toast.success(successMsg);
    } catch (error) {
      toast.error(getErrorMessage(error, errorFallback));
    } finally {
      setBusy(null);
    }
  };

  const handleSaveKnowledge = () =>
    runSingleSave("knowledge", saveKnowledgeOnly, "Saved to Company Vault!", "Could not save to Company Vault");

  const handleSaveRules = () =>
    runSingleSave(
      "rules",
      () => pushCompanyRules({ workspaceId }),
      "Saved to Playbooks & Rules!",
      "Could not save rules",
    );

  const handleCreateAgent = () =>
    runSingleSave(
      "agent",
      () => pushStarterAgent({ workspaceId }).then(() => undefined),
      "Starter coworker saved!",
      "Could not create starter agent",
    );

  const handleSavePersonal = () =>
    runSingleSave(
      "personal",
      () => pushPersonal({ workspaceId }),
      "Saved to your Personal Preferences!",
      "Could not save personal preferences",
    );

  const steps = [
    ...(isAdmin
      ? [
          {
            key: "knowledge",
            step: 1,
            label: "Company Vault",
            done:
              Boolean(draft.pushedCompanyKnowledge) ||
              (!isRestartedSession && (billing?.usage.knowledgeDocs ?? 0) > 0),
            ready: hasKnowledge,
            saveSilent: saveKnowledgeOnly,
            onSave: handleSaveKnowledge,
            viewPath: `/w/${workspaceId}/knowledge`,
          },
          {
            key: "rules",
            step: 2,
            label: "Rules & Tone",
            done: Boolean(draft.pushedCompanyRules),
            ready: hasRules,
            saveSilent: () => pushCompanyRules({ workspaceId }),
            onSave: handleSaveRules,
            viewPath: `/w/${workspaceId}/sops?tab=rules`,
          },
          {
            key: "agent",
            step: 3,
            label: "Starter Agent",
            done: Boolean(draft.pushedStarterAgent),
            ready: hasAgent,
            saveSilent: () => pushStarterAgent({ workspaceId }),
            onSave: handleCreateAgent,
            viewPath: `/w/${workspaceId}`,
          },
        ]
      : []),
    {
      key: "personal",
      step: isAdmin ? 4 : 1,
      label: "Your Preferences",
      done: Boolean(draft.pushedPersonal),
      ready: hasPersonal,
      saveSilent: () => pushPersonal({ workspaceId }),
      onSave: handleSavePersonal,
      viewPath: `/w/${workspaceId}/account`,
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;
  const readySteps = steps.filter((s) => !s.done && s.ready);
  const allDone = completedCount === steps.length;
  const isBusyAll = busy === "all";

  const handleSaveAllReady = async () => {
    if (readySteps.length === 0 || busy) return;
    setBusy("all");
    try {
      await Promise.all(readySteps.map((s) => s.saveSilent()));
      toast.success(
        completedCount + readySteps.length === steps.length
          ? "All setup steps saved! Click any green step to inspect."
          : `Saved ${readySteps.length} ready ${readySteps.length === 1 ? "step" : "steps"}!`,
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save all setup steps"));
    } finally {
      setBusy(null);
    }
  };

  const handleSaveAndTour = async () => {
    if (busy) return;
    setBusy("tour");
    try {
      const res = await saveAndStartTour({ workspaceId });
      if (res.savedLabels.length > 0) {
        toast.success(`Saved ${res.savedLabels.join(", ")}! Starting your guided tour.`);
      } else {
        toast.success("Starting your guided tour!");
      }
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not start guided tour"));
    } finally {
      setBusy(null);
    }
  };

  const handleCloseOnboarding = async (status: "completed" | "dismissed", saveBeforeClosing: boolean) => {
    setBusy("close");
    try {
      const res = await setStatus({ workspaceId, status, saveBeforeClosing });
      setConfirmSkipOpen(false);
      if (res.savedLabels.length > 0) {
        toast.success(`Saved ${res.savedLabels.join(", ")} and cleaned up onboarding!`);
      } else if (status === "completed") {
        toast.success("Onboarding complete! Your workspace is ready.");
      }
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not close onboarding"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-3 mt-3 space-y-2.5 rounded-lg border bg-primary/5 px-3.5 py-2.5">
      <AlertDialog open={confirmSkipOpen} onOpenChange={setConfirmSkipOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Save your setup before leaving?</AlertDialogTitle>
            <AlertDialogDescription>
              You have {readySteps.length} unsaved setup{" "}
              {readySteps.length === 1 ? "item" : "items"} ({readySteps.map((s) => s.label).join(", ")}).
              Closing onboarding clears this temporary Meeting Room thread for privacy.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy !== null}>Keep editing</AlertDialogCancel>
            <Button
              type="button"
              variant="outline"
              disabled={busy !== null}
              onClick={() => void handleCloseOnboarding("dismissed", false)}
            >
              Discard & Skip
            </Button>
            <AlertDialogAction
              disabled={busy !== null}
              onClick={(e) => {
                e.preventDefault();
                void handleCloseOnboarding("completed", true);
              }}
            >
              Save & Finish
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-primary">
            <Sparkles className="size-3.5" />
            <span>
              Setup Checklist ({completedCount}/{steps.length})
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            {allDone
              ? "All saved! Start the guided tour or click Done to finish."
              : "Chat with GIA on the right — or click Scan My Business to configure everything in one step."}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isAdmin && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy !== null}
              onClick={() => {
                if (onOpenScan) {
                  onOpenScan();
                } else {
                  setLocalScanOpen(true);
                }
              }}
              className="h-7 cursor-pointer gap-1 border-primary/40 bg-background px-2.5 text-xs text-primary hover:bg-primary/10"
            >
              <ScanSearch className="size-3.5" />
              <span>Scan My Business</span>
            </Button>
          )}
          {allDone ? (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy !== null}
                className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
                onClick={() => void handleSaveAndTour()}
              >
                {busy === "tour" ? <Spinner className="size-3" /> : <Compass className="size-3.5" />}
                <span>Guided Tour</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="default"
                disabled={busy !== null}
                className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
                onClick={() => void handleCloseOnboarding("completed", false)}
              >
                <Check className="size-3.5" /> Done
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                size="sm"
                variant="default"
                disabled={busy !== null || readySteps.length === 0}
                title={
                  readySteps.length === 0
                    ? "Chat with GIA to complete a step first"
                    : `Save ${readySteps.length} completed ${readySteps.length === 1 ? "step" : "steps"}`
                }
                onClick={() => void handleSaveAllReady()}
                className="h-7 cursor-pointer gap-1.5 px-2.5 text-xs"
              >
                {isBusyAll ? (
                  <Spinner className="size-3" />
                ) : (
                  <CheckCircle2 className="size-3.5" />
                )}
                <span>Save Setup</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy !== null}
                className="h-7 cursor-pointer gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                onClick={() => {
                  if (readySteps.length > 0) {
                    setConfirmSkipOpen(true);
                  } else {
                    void handleCloseOnboarding("dismissed", false);
                  }
                }}
              >
                <X className="size-3" /> Skip
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {steps.map((item) => {
          if (item.done) {
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => navigate(item.viewPath)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-emerald-500/50 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-700 transition hover:bg-emerald-500/15 dark:text-emerald-300"
              >
                <Check className="size-3.5 shrink-0" />
                <span>
                  {item.step}. {item.label}
                </span>
                <ArrowUpRight className="size-3 shrink-0 opacity-75" />
              </button>
            );
          }

          if (item.ready) {
            return (
              <button
                key={item.key}
                type="button"
                disabled={busy !== null}
                onClick={() => void item.onSave()}
                title={`Click to save ${item.label} or use Save Setup above`}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-xs font-medium text-emerald-600 transition hover:bg-muted/70 disabled:opacity-60 dark:text-emerald-400"
              >
                {busy === item.key || isBusyAll ? (
                  <Spinner className="size-3 text-emerald-500" />
                ) : (
                  <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" />
                )}
                <span>
                  {item.step}. {item.label}
                </span>
              </button>
            );
          }

          return (
            <button
              key={item.key}
              type="button"
              onClick={() => navigate(item.viewPath)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-xs text-muted-foreground transition hover:bg-muted/70 hover:text-foreground"
            >
              <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" />
              <span>
                {item.step}. {item.label}
              </span>
            </button>
          );
        })}
      </div>
      {!onOpenScan && (
        <BusinessScanModal
          open={localScanOpen}
          onOpenChange={setLocalScanOpen}
          workspaceId={workspaceId}
          defaultTransitionToTour={true}
        />
      )}
    </div>
  );
}
