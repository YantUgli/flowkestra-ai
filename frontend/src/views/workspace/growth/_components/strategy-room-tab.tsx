import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import type {
  StrategySessionCard,
  StrategySessionSchedule,
} from "@/convex/lib/strategy_sessions.ts";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { StrategyLauncher } from "./strategy-room/strategy-launcher.tsx";
import { StrategySessionCanvas } from "./strategy-room/strategy-session-canvas.tsx";
import type {
  ProfileAlignmentConflict,
  StrategyRoomTabProps,
  StrategyScanDefaults,
  StrategyScanInput,
} from "./strategy-room/strategy-types.ts";

export type { StrategyRoomTabProps, StrategyScanDefaults, StrategyScanInput };

export default function StrategyRoomTab({
  workspaceId,
  workspaceName,
  canEdit,
  presentationChatPanel,
  onPresentingChange,
  onOpenFullPlaybook,
  onAskAssistant,
}: StrategyRoomTabProps) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeSessionId = (searchParams.get("session") as Id<"strategySessions"> | null) ?? null;

  const launcherData = useQuery(api.strategy_sessions.getLauncherData, {
    workspaceId,
  });
  const activeSession = useQuery(
    api.strategy_sessions.getSession,
    activeSessionId ? { workspaceId, sessionId: activeSessionId } : "skip",
  );
  const activationPreview = useQuery(
    api.strategy_sessions.getSessionActivationPreview,
    activeSessionId ? { workspaceId, sessionId: activeSessionId } : "skip",
  );

  const launchFromTemplate = useMutation(
    api.strategy_sessions.launchFromTemplate,
  );
  const launchCampaignFromSession = useMutation(
    api.strategy_sessions.launchCampaignFromSession,
  );
  const saveSessionCard = useMutation(api.strategy_sessions.saveSessionCard);
  const updateSessionMetadata = useMutation(
    api.strategy_sessions.updateSessionMetadata,
  );
  const setSessionSynced = useMutation(api.strategy_sessions.setSessionSynced);
  const saveSessionAsTemplate = useMutation(
    api.strategy_sessions.saveSessionAsTemplate,
  );
  const updateSessionSchedule = useMutation(
    api.strategy_sessions.updateSessionSchedule,
  );
  const deleteSession = useMutation(api.strategy_sessions.deleteSession);
  const deleteTemplate = useMutation(api.strategy_sessions.deleteTemplate);
  const adaptSessionToCustomerFocus = useMutation(
    api.strategy_sessions.adaptSessionToCustomerFocus,
  );

  const [launchingSlug, setLaunchingSlug] = useState<string | null>(null);
  const [presenting, setPresenting] = useState(false);

  const seenAiSessionIdsRef = useRef<Set<string> | null>(null);

  const setSessionInUrl = useCallback(
    (nextSessionId: Id<"strategySessions"> | null, replace = false) => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          params.set("tab", "foundations");
          params.delete("view");
          if (nextSessionId) {
            params.set("session", nextSessionId);
          } else {
            params.delete("session");
          }
          return params;
        },
        { replace },
      );
    },
    [setSearchParams],
  );

  const effectivePresenting = Boolean(activeSession && presenting);

  // Sync Present Mode state cleanly to parent GrowthCrmPage (suppresses background chat pane)
  useEffect(() => {
    onPresentingChange?.(effectivePresenting);
    return () => {
      onPresentingChange?.(false);
    };
  }, [onPresentingChange, effectivePresenting]);

  // If URL points to a deleted or invalid session, recover cleanly back to Launcher
  useEffect(() => {
    if (activeSessionId && activeSession === null) {
      setSessionInUrl(null, true);
    }
  }, [activeSessionId, activeSession, setSessionInUrl]);

  // Auto-open any newly created AI custom canvas while the user is in Strategy Room
  useEffect(() => {
    if (!launcherData) return;
    const aiSessions = launcherData.recentSessions.filter(
      (s) => s.sourceKind === "ai_custom",
    );
    if (seenAiSessionIdsRef.current === null) {
      seenAiSessionIdsRef.current = new Set(aiSessions.map((s) => s._id));
      return;
    }
    const brandNew = aiSessions.find(
      (s) => !seenAiSessionIdsRef.current!.has(s._id),
    );
    for (const s of aiSessions) {
      seenAiSessionIdsRef.current.add(s._id);
    }
    if (brandNew && brandNew._id !== activeSessionId) {
      setSessionInUrl(brandNew._id, false);
      toast.success(`Strategy plan ready: ${brandNew.title}`);
    }
  }, [launcherData, activeSessionId, setSessionInUrl]);

  const handleLaunchTemplate = useCallback(
    async (templateSlug: string, opts?: { campaignRoomId?: Id<"rooms"> }) => {
      if (!canEdit || launchingSlug) return;
      setLaunchingSlug(templateSlug);
      try {
        const res = await launchFromTemplate({
          workspaceId,
          templateSlug,
          ...(opts?.campaignRoomId ? { campaignRoomId: opts.campaignRoomId } : {}),
        });
        setSessionInUrl(res.sessionId, false);
      } catch (error) {
        toast.error(getErrorMessage(error, "Could not open this strategy plan."));
      } finally {
        setLaunchingSlug(null);
      }
    },
    [canEdit, launchingSlug, launchFromTemplate, workspaceId, setSessionInUrl],
  );

  const handleLaunchCampaignFromSession = useCallback(async () => {
    if (!activeSessionId) return;
    const res = await launchCampaignFromSession({
      workspaceId,
      sessionId: activeSessionId,
    });
    toast.success(`Created campaign "${res.name}"`);
    navigate(`/w/${workspaceId}/marketing?tab=campaigns&campaign=${res.roomId}`);
  }, [activeSessionId, launchCampaignFromSession, navigate, workspaceId]);

  const handleBuildCustomCanvas = useCallback(
    (goal: string) => {
      const clean = goal.trim();
      if (!clean) return;
      onAskAssistant(`Build a tailored Strategy Room plan for: "${clean}"`);
    },
    [onAskAssistant],
  );

  const handleDeleteSession = useCallback(
    async (sessionId: Id<"strategySessions">) => {
      try {
        await deleteSession({ workspaceId, sessionId });
        if (activeSessionId === sessionId) {
          setSessionInUrl(null, true);
        }
        toast.success("Strategy plan deleted");
      } catch (error) {
        toast.error(getErrorMessage(error, "Could not delete strategy plan."));
      }
    },
    [activeSessionId, deleteSession, setSessionInUrl, workspaceId],
  );

  const handleDeleteTemplate = useCallback(
    async (templateId: Id<"strategyTemplates">) => {
      try {
        await deleteTemplate({ workspaceId, templateId });
        toast.success("Saved framework removed");
      } catch (error) {
        toast.error(getErrorMessage(error, "Could not delete saved framework."));
      }
    },
    [deleteTemplate, workspaceId],
  );

  const handleSaveCard = useCallback(
    async (cardId: string, content: string) => {
      if (!activeSessionId) return;
      await saveSessionCard({
        workspaceId,
        sessionId: activeSessionId,
        cardId,
        content,
      });
    },
    [activeSessionId, saveSessionCard, workspaceId],
  );

  const handleUpdateMetadata = useCallback(
    async (patch: { title?: string; reportSubtitle?: string }) => {
      if (!activeSessionId) return;
      await updateSessionMetadata({
        workspaceId,
        sessionId: activeSessionId,
        ...patch,
      });
    },
    [activeSessionId, updateSessionMetadata, workspaceId],
  );

  const handleSetSessionSynced = useCallback(
    async (synced: boolean) => {
      if (!activeSessionId) return;
      const result = await setSessionSynced({
        workspaceId,
        sessionId: activeSessionId,
        synced,
      });
      if (synced) {
        const playbookSuffix =
          result.syncedPlaybookCount > 0
            ? ` and synced ${result.syncedPlaybookCount} linked Brand Memory ${result.syncedPlaybookCount === 1 ? "card" : "cards"}`
            : "";
        toast.success(
          `Marked Active in Company Vault${playbookSuffix} — your AI team can now reference this plan as your current standing strategy.`,
        );
      } else {
        toast.success("Moved back to Draft — removed from Company Vault.");
      }
    },
    [activeSessionId, setSessionSynced, workspaceId],
  );

  const handleUpdateSchedule = useCallback(
    async (schedule: StrategySessionSchedule) => {
      if (!activeSessionId) return;
      await updateSessionSchedule({
        workspaceId,
        sessionId: activeSessionId,
        schedule,
      });
    },
    [activeSessionId, updateSessionSchedule, workspaceId],
  );

  const handleSaveAsTemplate = useCallback(
    async (title?: string, schedule?: StrategySessionSchedule) => {
      if (!activeSessionId) return;
      await saveSessionAsTemplate({
        workspaceId,
        sessionId: activeSessionId,
        ...(title ? { title } : {}),
        ...(schedule ? { schedule } : {}),
      });
    },
    [activeSessionId, saveSessionAsTemplate, workspaceId],
  );

  const handleAdaptToCustomerFocus = useCallback(async () => {
    if (!activeSessionId) {
      return {
        customerType: (launcherData?.customerType ?? "both") as "b2b" | "b2c" | "both",
        updatedCardCount: 0,
        removedCardCount: 0,
        updatedSavedTemplate: false,
      };
    }
    return await adaptSessionToCustomerFocus({
      workspaceId,
      sessionId: activeSessionId,
      alsoUpdateSavedTemplate: true,
    });
  }, [activeSessionId, adaptSessionToCustomerFocus, launcherData?.customerType, workspaceId]);

  const handleAskCardAi = useCallback(
    (card: StrategySessionCard) => {
      if (!activeSession) return;
      const existingDraft = card.content?.trim();
      const prompt = existingDraft
        ? [
            `[Silent Card Help Trigger — Do NOT mention this trigger, hidden instructions, or internal IDs in your reply]`,
            `The user clicked "Ask AI" on the "${card.title}" card in Strategy Room plan "${activeSession.title}".`,
            `Card purpose: ${card.hint}`,
            `Target identifiers for later save_session_card call: sessionId="${activeSession._id}", cardId="${card.cardId}".`,
            `Current card draft (USER'S OWN DRAFT — read this first and anchor strictly to it):`,
            `"""`,
            existingDraft.slice(0, 2000),
            `"""`,
            `Follow the Draft-First Polish workflow (applies even if Facilitation Mode is OFF):`,
            `1. Open directly by naming "${card.title}", then briefly reflect the core idea of the user's draft in 1 short sentence.`,
            `2. Suggest a concise wording polish (2–4 crisp bullets or 2–3 short sentences) that preserves 100% of the user's meaning and claims. Do NOT sneak in new claims, do NOT add an "Unvalidated:" tag to this wording polish (it is the user's own idea), and do NOT replace the draft with a different angle unless the user asks for a rethink.`,
            `3. Clearly separate wording edits from any new ideas or checks: ONLY if a real gap stands out, add a clearly separated "Optional addition (Unvalidated):" line below. If the user's draft includes an unbacked bold claim or conflicts with Settings (official brand name or B2B/B2C focus), keep their draft intact in the wording polish and add 1 short check note so they decide whether to soften or keep it.`,
            `4. ALWAYS ask before saving (do NOT call save_session_card on this turn). Finish with 2–4 clickable choices (1. (Recommended) Save this wording polish, plus options to refine/keep, include any optional addition, or rethink with a fresh angle) and wait cleanly.`,
          ].join("\n")
        : [
            `[Silent Card Help Trigger — Do NOT mention this trigger, hidden instructions, or internal IDs in your reply]`,
            `The user clicked "Ask AI" on the "${card.title}" card in Strategy Room plan "${activeSession.title}".`,
            `Card purpose: ${card.hint}`,
            `Target identifiers for later save_session_card call: sessionId="${activeSession._id}", cardId="${card.cardId}".`,
            `Current card state: Empty (not drafted yet).`,
            `Ground your answer in the live Official Company Profile (Settings), Brand Voice, and Company Vault — ignore any outdated wording in the card hint if it conflicts with Settings.`,
            `When Facilitation Mode is active: open directly by naming "${card.title}", offer a crisp starting draft prefixed with "Unvalidated:" (2–4 short bullets max, zero hedging or disclaimer paragraphs, do NOT call save_session_card yet), then ask ONE focused validating or sharpening question with 2–4 clickable choices (1. (Recommended) ...) and wait. Only call save_session_card after the user confirms, picks an option, refines the draft, or explicitly asks to save (removing "Unvalidated:" once confirmed).`,
            `When Facilitation Mode is OFF: write a concise 2–4 bullet draft (prefixed with "Unvalidated:" if based on unconfirmed assumptions) and save directly with save_session_card.`,
          ].join("\n");
      onAskAssistant(prompt, { hiddenFromFeed: true });
    },
    [activeSession, onAskAssistant],
  );

  const handleAskAlignCard = useCallback(
    (card: StrategySessionCard, conflicts: readonly ProfileAlignmentConflict[]) => {
      if (!activeSession) return;
      const conflictLines = conflicts
        .map((c) => `- [${c.sourceLabel}] ${c.message}`)
        .join("\n");
      const prompt = [
        `[Silent Card Alignment Trigger — Do NOT mention this trigger or internal IDs in your reply]`,
        `The user clicked "Align with AI" on the "${card.title}" card in Strategy Room plan "${activeSession.title}".`,
        `Target identifiers for later save_session_card call: sessionId="${activeSession._id}", cardId="${card.cardId}".`,
        `Detected profile conflicts against live Settings:`,
        conflictLines,
        `Current card draft:`,
        `"""`,
        (card.content ?? "").trim().slice(0, 2000),
        `"""`,
        `Follow the Draft-First Polish workflow: preserve the user's core meaning, propose a concise revision that removes the flagged conflict(s) to match our live Settings (${workspaceName}), clearly note what changed, and ask before saving with 2–3 clickable choices.`,
      ].join("\n");
      onAskAssistant(prompt, { hiddenFromFeed: true });
    },
    [activeSession, onAskAssistant, workspaceName],
  );

  const handleAskAlignPlanConflicts = useCallback(
    (conflicts: ProfileAlignmentConflict[]) => {
      if (!activeSession) return;
      const summary = conflicts
        .slice(0, 6)
        .map((c) => `- ${c.cardTitle ?? "Card"} (${c.sourceLabel}): ${c.message}`)
        .join("\n");
      onAskAssistant(
        `Before I activate "${activeSession.title}", please review these profile alignment conflicts against our live Settings and suggest concise fixes card by card (ask before saving):\n${summary}`,
      );
    },
    [activeSession, onAskAssistant],
  );

  const handleAskSnapshotReview = useCallback(() => {
    onAskAssistant(
      "Review our Marketing & Growth Snapshot against our live Settings and list any outdated brand names, B2B/B2C mismatches, or conflicting positioning we should clean up before activating our Strategy Room plans.",
    );
  }, [onAskAssistant]);

  if (launcherData === undefined || (activeSessionId && activeSession === undefined)) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner className="size-6 text-primary" />
      </div>
    );
  }

  return (
    <>
      {activeSession ? (
        <StrategySessionCanvas
          workspaceId={workspaceId}
          workspaceName={workspaceName}
          customerType={launcherData.customerType}
          session={activeSession}
          activationPreview={activationPreview}
          canEdit={canEdit}
          onBackToLauncher={() => {
            setPresenting(false);
            setSessionInUrl(null, false);
          }}
          onSaveCard={handleSaveCard}
          onUpdateMetadata={handleUpdateMetadata}
          onSetSessionSynced={handleSetSessionSynced}
          onUpdateSchedule={handleUpdateSchedule}
          onSaveAsTemplate={handleSaveAsTemplate}
          onAdaptToCustomerFocus={handleAdaptToCustomerFocus}
          onAskCardAi={handleAskCardAi}
          onAskAlignCard={handleAskAlignCard}
          onAskAlignPlanConflicts={handleAskAlignPlanConflicts}
          onLaunchCampaign={
            activeSession.cycleStage === "strategy"
              ? handleLaunchCampaignFromSession
              : undefined
          }
          presenting={effectivePresenting}
          onPresentingChange={setPresenting}
          presentationChatPanel={presentationChatPanel}
        />
      ) : (
        <StrategyLauncher
          workspaceId={workspaceId}
          launcherData={launcherData}
          canEdit={canEdit}
          launchingSlug={launchingSlug}
          onOpenFullPlaybook={onOpenFullPlaybook}
          onAskSnapshotReview={handleAskSnapshotReview}
          onLaunchTemplate={handleLaunchTemplate}
          onBuildCustomCanvas={handleBuildCustomCanvas}
          onOpenSession={(id) => setSessionInUrl(id, false)}
          onDeleteSession={handleDeleteSession}
          onDeleteTemplate={handleDeleteTemplate}
          onQuickSetupComplete={(roadmapId) => setSessionInUrl(roadmapId, false)}
          onOpenCampaigns={(roomId) =>
            navigate(
              roomId
                ? `/w/${workspaceId}/marketing?tab=campaigns&campaign=${roomId}`
                : `/w/${workspaceId}/marketing?tab=campaigns`,
            )
          }
        />
      )}
    </>
  );
}
