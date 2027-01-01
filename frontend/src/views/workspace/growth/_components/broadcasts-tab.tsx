import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  MessageSquare,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { isEditableTarget } from "@/lib/presentation-sync.ts";
import { cn } from "@/lib/utils.ts";
import {
  BroadcastTemplatesDialog,
  ConfirmBroadcastDialog,
} from "./broadcasts/broadcast-dialogs.tsx";
import { BroadcastStudioHeader } from "./broadcasts/broadcast-studio-header.tsx";
import {
  BROADCAST_STEP_LABELS,
  buildBroadcastsHubContextSummary,
  buildBroadcastStudioContextSummary,
  formatDelayRangeLabel,
  formatDelaySummaryLabel,
  formatEstimatedDuration,
  renderBroadcastMessage,
  resolveStageName,
  type AudienceFilter,
  type BroadcastComposerStep,
  type BroadcastCopilotDraft,
  type BroadcastFollowUpStep,
  type BroadcastListItem,
  type BroadcastStarterTemplate,
  type BroadcastTemplateItem,
  type BroadcastsView,
} from "./broadcasts/broadcasts-helpers.ts";
import { BroadcastsHomeView } from "./broadcasts/broadcasts-home-view.tsx";
import { UnifiedBroadcastPreview } from "./broadcasts/unified-broadcast-preview.tsx";
import { useCampaignSlotHandoff } from "./shared/use-campaign-slot-handoff.ts";

export type { BroadcastCopilotDraft, BroadcastFollowUpStep };

const DEFAULT_MESSAGE_TEMPLATE = "Hi {{name}}, quick update from our team!";

type BroadcastDraftSnapshot = {
  broadcastName: string;
  selectedChannelId: Id<"whatsappChannels"> | null;
  audienceFilter: AudienceFilter;
  targetStageId: string;
  targetTag: string;
  selectedTemplateId: Id<"crmTemplates"> | null;
  messageTemplate: string;
  followUpSteps: BroadcastFollowUpStep[];
};

function isTrackableBroadcastTextInput(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.closest("[data-skip-blur-save]")) return false;
  if (
    target instanceof HTMLInputElement &&
    target.type !== "file" &&
    target.type !== "checkbox" &&
    target.type !== "radio" &&
    target.type !== "number"
  ) {
    return true;
  }
  return target instanceof HTMLTextAreaElement;
}

export default function BroadcastsTab({
  workspaceId,
  copilotDraft,
  highlightLabel,
  onFocusCopilot,
  onStartGiaGuided,
  onStudioContextChange,
  onStudioModeChange,
}: {
  workspaceId: Id<"workspaces">;
  copilotDraft?: BroadcastCopilotDraft | null;
  highlightLabel?: string | null;
  onFocusCopilot?: (prompt?: string) => void;
  onStartGiaGuided?: (prompt: string) => void;
  onStudioContextChange?: (summary: string | undefined) => void;
  onStudioModeChange?: (inStudio: boolean) => void;
}) {
  const broadcasts = useQuery(api.crm.listBroadcasts, { workspaceId });
  const contacts = useQuery(api.crm.listContacts, { workspaceId });
  const pipelines = useQuery(api.crm.listPipelines, { workspaceId });
  const channelsData = useQuery(api.channels.listWorkspaceChannels, {
    workspaceId,
  });
  const settings = useQuery(api.crm.getSettings, { workspaceId });
  const templates = useQuery(api.crm.listTemplates, { workspaceId });
  const enrollments = useQuery(api.crm.listSequenceEnrollments, {
    workspaceId,
  });

  const launchBroadcast = useMutation(api.crm.launchBroadcast);
  const pauseBroadcast = useMutation(api.crm.pauseBroadcast);
  const resumeBroadcast = useMutation(api.crm.resumeBroadcast);
  const stopBroadcast = useMutation(api.crm.stopBroadcast);
  const saveBroadcastRoiToBrain = useMutation(api.crm.saveBroadcastRoiToBrain);
  const upsertTemplate = useMutation(api.crm.upsertTemplate);
  const deleteTemplate = useMutation(api.crm.deleteTemplate);
  const syncTemplates = useMutation(api.crm.syncTemplates);
  const deleteBroadcast = useMutation(api.crm.deleteBroadcast);
  const updateBroadcastSettings = useMutation(api.crm.updateBroadcastSettings);
  const syncMetaTemplates = useAction(api.channels.syncMetaTemplates);

  const [searchParams, setSearchParams] = useSearchParams();
  const urlBroadcastId = searchParams.get("broadcast")?.trim() || null;
  const slotHandoff = useCampaignSlotHandoff(workspaceId);

  const [view, setView] = useState<BroadcastsView>("home");
  const [activeStep, setActiveStep] =
    useState<BroadcastComposerStep>("audience");
  const [confirmSendOpen, setConfirmSendOpen] = useState(false);

  const [broadcastName, setBroadcastName] = useState("");
  const [selectedChannelId, setSelectedChannelId] =
    useState<Id<"whatsappChannels"> | null>(null);
  const [audienceFilter, setAudienceFilter] = useState<AudienceFilter>("all");
  const [targetStageId, setTargetStageId] = useState("");
  const [targetTag, setTargetTag] = useState("");
  const [selectedTemplateId, setSelectedTemplateId] =
    useState<Id<"crmTemplates"> | null>(null);
  const [syncingTemplates, setSyncingTemplates] = useState(false);
  const [syncingMetaTemplates, setSyncingMetaTemplates] = useState(false);
  const [templatesDialogOpen, setTemplatesDialogOpen] = useState(false);
  const [messageTemplate, setMessageTemplate] = useState(
    DEFAULT_MESSAGE_TEMPLATE,
  );
  const [followUpSteps, setFollowUpSteps] = useState<BroadcastFollowUpStep[]>(
    [],
  );
  const [intervalSecondsText, setIntervalSecondsText] = useState("8");
  const [naturalPace, setNaturalPace] = useState(true);
  const [dailyLimitEnabled, setDailyLimitEnabled] = useState(true);
  const [dailyLimitText, setDailyLimitText] = useState("50");
  const [guardrailsSyncedKey, setGuardrailsSyncedKey] = useState("");
  const [savingGuardrails, setSavingGuardrails] = useState(false);

  const [undoStack, setUndoStack] = useState<BroadcastDraftSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<BroadcastDraftSnapshot[]>([]);
  const [aiUndoHighlight, setAiUndoHighlight] = useState(false);

  const [isLaunching, setIsLaunching] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const composerMainRef = useRef<HTMLDivElement | null>(null);
  const suppressUrlRestoreRef = useRef(false);
  const restoredUrlBroadcastRef = useRef<string | null>(null);
  const focusSnapshotRef = useRef<{
    json: string;
    state: BroadcastDraftSnapshot;
  } | null>(null);

  const [lastAppliedDraftId, setLastAppliedDraftId] = useState<string | null>(
    null,
  );

  useEffect(() => {
    onStudioModeChange?.(view === "composer");
  }, [view, onStudioModeChange]);

  useEffect(() => {
    return () => {
      onStudioModeChange?.(false);
    };
  }, [onStudioModeChange]);

  useEffect(() => {
    if (composerMainRef.current) {
      composerMainRef.current.scrollTop = 0;
    }
  }, [activeStep, view]);

  if (settings) {
    const key = [
      settings.updatedAt,
      settings.broadcastIntervalSeconds,
      settings.broadcastJitterEnabled,
      settings.broadcastDailyLimitEnabled,
      settings.broadcastDailyLimit,
    ].join(":");
    if (key !== guardrailsSyncedKey) {
      setGuardrailsSyncedKey(key);
      setIntervalSecondsText(String(settings.broadcastIntervalSeconds));
      setNaturalPace(settings.broadcastJitterEnabled);
      setDailyLimitEnabled(settings.broadcastDailyLimitEnabled);
      setDailyLimitText(String(settings.broadcastDailyLimit));
    }
  }

  // Apply GIA drafts as reversible composer previews only — NEVER auto-send
  if (copilotDraft && lastAppliedDraftId !== copilotDraft.id) {
    const prevSnapshot: BroadcastDraftSnapshot = {
      broadcastName,
      selectedChannelId,
      audienceFilter,
      targetStageId,
      targetTag,
      selectedTemplateId,
      messageTemplate,
      followUpSteps,
    };
    setLastAppliedDraftId(copilotDraft.id);
    setUndoStack((u) => [...u.slice(-24), prevSnapshot]);
    setRedoStack([]);
    setAiUndoHighlight(true);
    setView("composer");
    if (copilotDraft.name !== undefined) setBroadcastName(copilotDraft.name);
    if (copilotDraft.messageTemplate !== undefined) {
      setMessageTemplate(copilotDraft.messageTemplate);
    }
    if (Array.isArray(copilotDraft.followUpSteps)) {
      setFollowUpSteps(
        copilotDraft.followUpSteps.slice(0, 5).map((s, idx) => ({
          id: `copilot_step_${idx + 1}`,
          delayHours: Math.max(1, Math.min(720, Math.round(s.delayHours || 24))),
          messageTemplate: s.messageTemplate,
        })),
      );
    }
    if (copilotDraft.targetStageId) {
      setAudienceFilter("stage");
      setTargetStageId(copilotDraft.targetStageId);
    } else if (copilotDraft.targetTag) {
      setAudienceFilter("tag");
      setTargetTag(copilotDraft.targetTag);
    }
    if (
      copilotDraft.messageTemplate !== undefined ||
      Array.isArray(copilotDraft.followUpSteps)
    ) {
      setActiveStep("message");
    }
  }

  const channels = useMemo(() => channelsData?.channels ?? [], [channelsData]);

  const clearBroadcastUrlParam = useCallback(() => {
    setSearchParams(
      (prev) => {
        if (!prev.has("broadcast")) return prev;
        const next = new URLSearchParams(prev);
        next.delete("broadcast");
        return next;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  const handleBackToHome = useCallback(() => {
    suppressUrlRestoreRef.current = true;
    restoredUrlBroadcastRef.current = null;
    setView("home");
    clearBroadcastUrlParam();
  }, [clearBroadcastUrlParam]);

  // Restore composer once from ?broadcast=<id> without bouncing back after clicking ← Broadcasts
  useEffect(() => {
    if (!urlBroadcastId) {
      suppressUrlRestoreRef.current = false;
      restoredUrlBroadcastRef.current = null;
      return;
    }
    if (suppressUrlRestoreRef.current) return;
    if (broadcasts === undefined) return;
    if (restoredUrlBroadcastRef.current === urlBroadcastId) return;

    const matched = broadcasts.find((b) => b._id === urlBroadcastId);
    if (!matched) {
      restoredUrlBroadcastRef.current = null;
      return;
    }

    restoredUrlBroadcastRef.current = urlBroadcastId;
    queueMicrotask(() => {
      if (suppressUrlRestoreRef.current) return;
      setSelectedTemplateId(null);
      setBroadcastName(matched.name);
      setMessageTemplate(matched.messageTemplate);
      if (
        matched.channelId &&
        channels.some((c) => c._id === matched.channelId)
      ) {
        setSelectedChannelId(matched.channelId);
      }
      if (matched.targetStageId) {
        setAudienceFilter("stage");
        setTargetStageId(matched.targetStageId);
        setTargetTag("");
      } else if (matched.targetTag) {
        setAudienceFilter("tag");
        setTargetTag(matched.targetTag);
        setTargetStageId("");
      } else {
        setAudienceFilter("all");
        setTargetStageId("");
        setTargetTag("");
      }
      setFollowUpSteps(
        (matched.followUpSteps ?? []).slice(0, 5).map((s, idx) => ({
          id: s.id || `linked_step_${idx + 1}`,
          delayHours: s.delayHours,
          messageTemplate: s.messageTemplate,
        })),
      );
      setUndoStack([]);
      setRedoStack([]);
      setAiUndoHighlight(false);
      setActiveStep("audience");
      setView("composer");
    });
  }, [urlBroadcastId, broadcasts, channels]);

  const draftSnapshot = useMemo<BroadcastDraftSnapshot>(
    () => ({
      broadcastName,
      selectedChannelId,
      audienceFilter,
      targetStageId,
      targetTag,
      selectedTemplateId,
      messageTemplate,
      followUpSteps,
    }),
    [
      broadcastName,
      selectedChannelId,
      audienceFilter,
      targetStageId,
      targetTag,
      selectedTemplateId,
      messageTemplate,
      followUpSteps,
    ],
  );

  const draftSnapshotRef = useRef(draftSnapshot);
  const undoStackRef = useRef(undoStack);
  const redoStackRef = useRef(redoStack);
  useEffect(() => {
    draftSnapshotRef.current = draftSnapshot;
    undoStackRef.current = undoStack;
    redoStackRef.current = redoStack;
  });

  const applyDraftSnapshot = useCallback((snapshot: BroadcastDraftSnapshot) => {
    setBroadcastName(snapshot.broadcastName);
    setSelectedChannelId(snapshot.selectedChannelId);
    setAudienceFilter(snapshot.audienceFilter);
    setTargetStageId(snapshot.targetStageId);
    setTargetTag(snapshot.targetTag);
    setSelectedTemplateId(snapshot.selectedTemplateId);
    setMessageTemplate(snapshot.messageTemplate);
    setFollowUpSteps(snapshot.followUpSteps);
  }, []);

  const pushUndoSnapshot = useCallback(() => {
    const snap = draftSnapshotRef.current;
    setUndoStack((u) => [...u.slice(-24), snap]);
    setRedoStack([]);
  }, []);

  const handleUndo = useCallback(() => {
    const currentStack = undoStackRef.current;
    if (currentStack.length === 0) return;
    const previous = currentStack[currentStack.length - 1]!;
    const nextStack = currentStack.slice(0, -1);
    undoStackRef.current = nextStack;
    setUndoStack(nextStack);
    if (nextStack.length === 0) setAiUndoHighlight(false);
    setRedoStack((r) => {
      const nextRedo = [...r.slice(-24), draftSnapshotRef.current];
      redoStackRef.current = nextRedo;
      return nextRedo;
    });
    applyDraftSnapshot(previous);
    toast.success("Reverted last change");
  }, [applyDraftSnapshot]);

  const handleRedo = useCallback(() => {
    const currentRedo = redoStackRef.current;
    if (currentRedo.length === 0) return;
    const next = currentRedo[currentRedo.length - 1]!;
    const nextRedo = currentRedo.slice(0, -1);
    redoStackRef.current = nextRedo;
    setRedoStack(nextRedo);
    setUndoStack((u) => {
      const nextUndo = [...u.slice(-24), draftSnapshotRef.current];
      undoStackRef.current = nextUndo;
      return nextUndo;
    });
    applyDraftSnapshot(next);
  }, [applyDraftSnapshot]);

  // Global Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z undo/redo inside composer (skips editable inputs)
  useEffect(() => {
    if (view !== "composer") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (!mod || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey) {
        if (undoStackRef.current.length === 0) return;
        e.preventDefault();
        handleUndo();
      } else if ((key === "z" && e.shiftKey) || key === "y") {
        if (redoStackRef.current.length === 0) return;
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [view, handleUndo, handleRedo]);

  const handleComposerFocusCapture = (e: React.FocusEvent<HTMLElement>) => {
    if (!isTrackableBroadcastTextInput(e.target)) return;
    focusSnapshotRef.current = {
      json: JSON.stringify(draftSnapshotRef.current),
      state: draftSnapshotRef.current,
    };
  };

  const handleComposerBlurCapture = (e: React.FocusEvent<HTMLElement>) => {
    if (!isTrackableBroadcastTextInput(e.target)) return;
    const captured = focusSnapshotRef.current;
    focusSnapshotRef.current = null;
    if (captured && captured.json !== JSON.stringify(draftSnapshotRef.current)) {
      setUndoStack((u) => [...u.slice(-24), captured.state]);
      setRedoStack([]);
    }
  };

  const activeChannel = useMemo(() => {
    if (channels.length === 0) return null;
    if (selectedChannelId) {
      return channels.find((c) => c._id === selectedChannelId) ?? channels[0];
    }
    return channels.find((c) => c.scope === "workspace") ?? channels[0];
  }, [channels, selectedChannelId]);

  const isMetaChannel =
    activeChannel?.transportMode === "meta_cloud" ||
    activeChannel?.transportMode === "meta_coexistence";

  const availableStages = useMemo(() => {
    const ordered: Array<{ id: string; name: string }> = [];
    const seen = new Set<string>();
    const defaultPipeline =
      pipelines?.find((p) => p.isDefault) ?? pipelines?.[0];
    const sortedDefault = (defaultPipeline?.stages ?? [])
      .slice()
      .sort((a, b) => a.order - b.order);
    for (const st of sortedDefault) {
      if (seen.has(st.id)) continue;
      seen.add(st.id);
      ordered.push({ id: st.id, name: st.name });
    }
    if (targetStageId && !seen.has(targetStageId)) {
      const otherName = resolveStageName(pipelines, targetStageId);
      if (otherName) {
        ordered.push({ id: targetStageId, name: otherName });
      }
    }
    return ordered;
  }, [pipelines, targetStageId]);

  const availableTags = useMemo(() => {
    const set = new Set<string>();
    for (const c of contacts ?? []) {
      for (const t of c.tags) {
        if (t.trim()) set.add(t.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [contacts]);

  const effectiveStageId =
    audienceFilter === "stage"
      ? targetStageId || availableStages[0]?.id || ""
      : "";
  const effectiveTag = audienceFilter === "tag" ? targetTag.trim() : "";

  const selectedStageName = useMemo(
    () => resolveStageName(pipelines, effectiveStageId),
    [pipelines, effectiveStageId],
  );

  const selectedTemplate = useMemo(
    () =>
      selectedTemplateId
        ? (templates ?? []).find((t) => t._id === selectedTemplateId) ?? null
        : null,
    [templates, selectedTemplateId],
  );

  const { recipients, excludedOptOutCount } = useMemo(() => {
    const list = contacts ?? [];
    const matched = list.filter((c) => {
      if (!c.phone?.trim()) return false;
      if (audienceFilter === "stage" && effectiveStageId) {
        if (c.stageId !== effectiveStageId) return false;
      }
      if (audienceFilter === "tag" && effectiveTag) {
        const lower = effectiveTag.toLowerCase();
        if (!c.tags.some((t) => t.toLowerCase() === lower)) return false;
      }
      return true;
    });
    const active = matched.filter((c) => !c.optedOut);
    return {
      recipients: active,
      excludedOptOutCount: matched.length - active.length,
    };
  }, [contacts, audienceFilter, effectiveStageId, effectiveTag]);

  const sampleRecipient = useMemo(
    () =>
      recipients[0] ?? {
        name: "Alex",
        company: "Acme Co",
      },
    [recipients],
  );

  const previewText = useMemo(
    () => renderBroadcastMessage(messageTemplate, sampleRecipient),
    [messageTemplate, sampleRecipient],
  );

  const parsedIntervalSeconds = Math.min(
    300,
    Math.max(1, Math.round(Number(intervalSecondsText) || 8)),
  );
  const parsedDailyLimit = Math.min(
    5000,
    Math.max(1, Math.round(Number(dailyLimitText) || 50)),
  );
  const sentToday = settings?.broadcastDailySentCount ?? 0;
  const remainingToday = dailyLimitEnabled
    ? Math.max(0, parsedDailyLimit - sentToday)
    : null;
  const dailyLimitReached =
    dailyLimitEnabled && remainingToday !== null && remainingToday <= 0;

  const preview = useQuery(
    api.crm.previewBroadcastSend,
    view === "composer"
      ? {
          workspaceId,
          ...(activeChannel ? { channelId: activeChannel._id } : {}),
          ...(selectedTemplateId ? { templateId: selectedTemplateId } : {}),
          ...(audienceFilter === "stage" && effectiveStageId
            ? { targetStageId: effectiveStageId }
            : {}),
          ...(audienceFilter === "tag" && effectiveTag
            ? { targetTag: effectiveTag }
            : {}),
          intervalSeconds: parsedIntervalSeconds,
        }
      : "skip",
  );

  const plannedRecipients = useMemo(() => {
    if (!dailyLimitEnabled || remainingToday === null) return recipients;
    return recipients.slice(0, remainingToday);
  }, [recipients, dailyLimitEnabled, remainingToday]);

  const rollOverCount =
    preview?.willRollOverCount ??
    (dailyLimitEnabled && remainingToday !== null
      ? Math.max(0, recipients.length - remainingToday)
      : 0);

  const isDailyLimitExceeded =
    !dailyLimitReached &&
    dailyLimitEnabled &&
    remainingToday !== null &&
    recipients.length > remainingToday;

  const hasSafetyWarning =
    (dailyLimitReached && recipients.length > 0) ||
    isDailyLimitExceeded ||
    Boolean(preview?.requiresApprovedTemplate);

  const isDailyLimitDirty = Boolean(
    settings &&
      (dailyLimitEnabled !== settings.broadcastDailyLimitEnabled ||
        parsedDailyLimit !== settings.broadcastDailyLimit),
  );
  const isGuardrailsDirty = Boolean(
    settings &&
      (parsedIntervalSeconds !== settings.broadcastIntervalSeconds ||
        naturalPace !== settings.broadcastJitterEnabled ||
        isDailyLimitDirty),
  );

  const activeChannelLabel =
    activeChannel?.displayName ??
    activeChannel?.label ??
    activeChannel?.phoneNumber ??
    "Business WhatsApp";

  // Sync rich live context up to GrowthCrmPage -> Unified Multi-Agent Right Pane
  useEffect(() => {
    if (!onStudioContextChange) return;
    if (
      broadcasts === undefined ||
      contacts === undefined ||
      pipelines === undefined
    ) {
      return;
    }
    if (view === "home") {
      onStudioContextChange(
        buildBroadcastsHubContextSummary({
          broadcasts,
          pipelines,
          channels,
          templatesCount: (templates ?? []).length,
          sentToday,
          dailyLimitEnabled,
          dailyLimit: parsedDailyLimit,
        }),
      );
      return;
    }
    onStudioContextChange(
      buildBroadcastStudioContextSummary({
        activeStep,
        broadcastName,
        channelLabel: activeChannel ? activeChannelLabel : "",
        isMetaChannel,
        audienceFilter,
        targetStageLabel: selectedStageName,
        targetTag: effectiveTag,
        recipientCount: recipients.length,
        excludedOptOutCount,
        messageTemplate,
        followUpSteps,
        availableStages,
        availableTags,
        templatesCount: (templates ?? []).length,
        selectedTemplateName: selectedTemplate?.name ?? null,
        requiresApprovedTemplate: Boolean(preview?.requiresApprovedTemplate),
        intervalSeconds: parsedIntervalSeconds,
        naturalPace,
        dailyLimitEnabled,
        dailyLimit: parsedDailyLimit,
        sentToday,
        remainingToday,
      }),
    );
  }, [
    onStudioContextChange,
    broadcasts,
    contacts,
    pipelines,
    view,
    channels,
    templates,
    sentToday,
    dailyLimitEnabled,
    parsedDailyLimit,
    activeStep,
    broadcastName,
    activeChannel,
    activeChannelLabel,
    isMetaChannel,
    audienceFilter,
    selectedStageName,
    effectiveTag,
    recipients.length,
    excludedOptOutCount,
    messageTemplate,
    followUpSteps,
    availableStages,
    availableTags,
    selectedTemplate?.name,
    preview?.requiresApprovedTemplate,
    parsedIntervalSeconds,
    naturalPace,
    remainingToday,
  ]);

  const handleSaveGuardrails = async () => {
    setSavingGuardrails(true);
    try {
      await updateBroadcastSettings({
        workspaceId,
        broadcastIntervalSeconds: parsedIntervalSeconds,
        broadcastJitterEnabled: naturalPace,
        broadcastDailyLimitEnabled: dailyLimitEnabled,
        broadcastDailyLimit: parsedDailyLimit,
      });
      toast.success("Safety limits saved");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save safety limits"));
    } finally {
      setSavingGuardrails(false);
    }
  };

  const handlePauseBroadcast = async (broadcastId: Id<"crmBroadcasts">) => {
    try {
      await pauseBroadcast({ broadcastId, workspaceId });
      toast.success("Broadcast paused");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not pause broadcast"));
    }
  };

  const handleResumeBroadcast = async (broadcastId: Id<"crmBroadcasts">) => {
    try {
      await resumeBroadcast({ broadcastId, workspaceId });
      toast.success("Broadcast resumed");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not resume broadcast"));
    }
  };

  const handleStopBroadcast = async (broadcastId: Id<"crmBroadcasts">) => {
    try {
      await stopBroadcast({ broadcastId, workspaceId });
      toast.success("Broadcast stopped");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not stop broadcast"));
    }
  };

  const handleSaveRoiToBrain = async (broadcastId: Id<"crmBroadcasts">) => {
    try {
      const res = await saveBroadcastRoiToBrain({ broadcastId, workspaceId });
      toast.success(
        res.alreadySaved
          ? "ROI is already saved to Brain"
          : "Broadcast ROI saved to Brain",
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save ROI to Brain"));
    }
  };

  const handleInsertVariable = (token: "{{name}}" | "{{company}}") => {
    pushUndoSnapshot();
    const el = textareaRef.current;
    if (!el) {
      setMessageTemplate((prev) => `${prev}${prev ? " " : ""}${token}`);
      return;
    }
    const start = el.selectionStart ?? messageTemplate.length;
    const end = el.selectionEnd ?? messageTemplate.length;
    const next =
      messageTemplate.slice(0, start) + token + messageTemplate.slice(end);
    setMessageTemplate(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + token.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleNewBroadcast = useCallback(() => {
    suppressUrlRestoreRef.current = true;
    restoredUrlBroadcastRef.current = null;
    clearBroadcastUrlParam();
    setSelectedTemplateId(null);
    const prefilledName =
      slotHandoff.hasSlotHandoff && slotHandoff.draftTitle
        ? slotHandoff.draftTitle
        : "";
    const prefilledMessage =
      slotHandoff.hasSlotHandoff && slotHandoff.draftHook
        ? `Hi {{name}}, ${slotHandoff.draftHook}${slotHandoff.draftCta ? `\n\n${slotHandoff.draftCta}` : ""}`
        : DEFAULT_MESSAGE_TEMPLATE;
    setBroadcastName(prefilledName);
    setMessageTemplate(prefilledMessage);
    setAudienceFilter("all");
    setTargetStageId("");
    setTargetTag("");
    setFollowUpSteps([]);
    setUndoStack([]);
    setRedoStack([]);
    setAiUndoHighlight(false);
    setActiveStep("audience");
    setView("composer");
  }, [
    clearBroadcastUrlParam,
    slotHandoff.hasSlotHandoff,
    slotHandoff.draftTitle,
    slotHandoff.draftHook,
    slotHandoff.draftCta,
  ]);

  const handleStartGiaGuided = useCallback(
    (prompt: string) => {
      handleNewBroadcast();
      window.requestAnimationFrame(() => {
        if (onStartGiaGuided) {
          onStartGiaGuided(prompt);
        } else {
          onFocusCopilot?.(prompt);
        }
      });
    },
    [handleNewBroadcast, onStartGiaGuided, onFocusCopilot],
  );

  const handleLaunchStarter = (starter: BroadcastStarterTemplate) => {
    suppressUrlRestoreRef.current = true;
    restoredUrlBroadcastRef.current = null;
    clearBroadcastUrlParam();
    setSelectedTemplateId(null);
    setBroadcastName(
      slotHandoff.hasSlotHandoff && slotHandoff.draftTitle
        ? slotHandoff.draftTitle
        : starter.name,
    );
    setMessageTemplate(starter.messageTemplate);
    setAudienceFilter("all");
    setTargetStageId("");
    setTargetTag("");
    setFollowUpSteps(
      starter.followUpSteps.map((s, idx) => ({
        id: `starter_step_${Date.now()}_${idx + 1}`,
        delayHours: s.delayHours,
        messageTemplate: s.messageTemplate,
      })),
    );
    setUndoStack([]);
    setRedoStack([]);
    setAiUndoHighlight(false);
    setActiveStep("audience");
    setView("composer");
  };

  const handleReuseBroadcast = (b: BroadcastListItem) => {
    suppressUrlRestoreRef.current = true;
    restoredUrlBroadcastRef.current = null;
    clearBroadcastUrlParam();
    setSelectedTemplateId(null);
    setBroadcastName(`${b.name} (Copy)`);
    setMessageTemplate(b.messageTemplate);
    if (b.channelId && channels.some((c) => c._id === b.channelId)) {
      setSelectedChannelId(b.channelId);
    }
    if (b.targetStageId) {
      setAudienceFilter("stage");
      setTargetStageId(b.targetStageId);
      setTargetTag("");
    } else if (b.targetTag) {
      setAudienceFilter("tag");
      setTargetTag(b.targetTag);
      setTargetStageId("");
    } else {
      setAudienceFilter("all");
      setTargetStageId("");
      setTargetTag("");
    }
    setFollowUpSteps(
      (b.followUpSteps ?? []).slice(0, 5).map((s, idx) => ({
        id: `reuse_step_${Date.now()}_${idx + 1}`,
        delayHours: s.delayHours,
        messageTemplate: s.messageTemplate,
      })),
    );
    setUndoStack([]);
    setRedoStack([]);
    setAiUndoHighlight(false);
    setActiveStep("audience");
    setView("composer");
  };

  const handleUseTemplate = (tpl: BroadcastTemplateItem) => {
    if (view === "composer") {
      pushUndoSnapshot();
    }
    setSelectedTemplateId(tpl._id);
    setMessageTemplate(tpl.body);
    if (!broadcastName.trim()) {
      setBroadcastName(tpl.name.replace(/_/g, " "));
    }
    setActiveStep("message");
    setView("composer");
  };

  const handleSyncStarterDrafts = async () => {
    setSyncingTemplates(true);
    try {
      const res = await syncTemplates({
        workspaceId,
        ...(activeChannel ? { channelId: activeChannel._id } : {}),
      });
      toast.success(
        res.seeded > 0
          ? `Added ${res.seeded} starter draft${res.seeded === 1 ? "" : "s"}`
          : `${res.synced} local ${res.synced === 1 ? "draft" : "drafts"} ready`,
      );
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not add starter drafts"));
    } finally {
      setSyncingTemplates(false);
    }
  };

  const handleSyncMetaTemplates = async () => {
    if (!activeChannel) return;
    setSyncingMetaTemplates(true);
    try {
      const res = await syncMetaTemplates({
        workspaceId,
        channelId: activeChannel._id,
      });
      if (!res.ok) {
        toast.error(res.error || "Could not sync templates from Meta");
        return;
      }
      const synced = res.syncedCount ?? 0;
      const approved = res.approvedCount ?? 0;
      toast.success(
        `Synced ${synced} template${synced === 1 ? "" : "s"} (${approved} approved)`,
      );
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not sync templates from Meta"));
    } finally {
      setSyncingMetaTemplates(false);
    }
  };

  const handleAskGia = () => {
    if (!onFocusCopilot) return;
    const audienceDesc =
      audienceFilter === "stage"
        ? `pipeline stage "${selectedStageName ?? "selected stage"}"`
        : audienceFilter === "tag" && effectiveTag
          ? `contacts tagged "${effectiveTag}"`
          : "all contacts with phone numbers";
    const parts = [
      `Help me improve this WhatsApp broadcast${broadcastName.trim() ? ` called "${broadcastName.trim()}"` : ""}.`,
      `Audience: ${audienceDesc} (${recipients.length} contact${recipients.length === 1 ? "" : "s"}).`,
      messageTemplate.trim()
        ? `Current message: "${messageTemplate.trim().slice(0, 220)}"`
        : "Please draft a friendly first message using {{name}} and {{company}}.",
      followUpSteps.length > 0
        ? `It currently has ${followUpSteps.length} follow-up step${followUpSteps.length === 1 ? "" : "s"}.`
        : "Suggest 1 short follow-up message if they don't reply.",
      "Update the composer as an unsent draft only so I can review or undo before sending.",
    ];
    onFocusCopilot(parts.join(" "));
  };

  const validateBeforeSend = (): boolean => {
    if (!broadcastName.trim()) {
      toast.error("Please enter a broadcast name");
      nameInputRef.current?.focus();
      return false;
    }
    if (!messageTemplate.trim()) {
      toast.error("Please enter a broadcast message");
      setActiveStep("message");
      return false;
    }
    if (!activeChannel) {
      toast.error("Connect a WhatsApp line before sending a broadcast");
      setActiveStep("audience");
      return false;
    }
    if (recipients.length === 0) {
      toast.error("No contacts with phone numbers match this audience");
      setActiveStep("audience");
      return false;
    }
    if (preview?.requiresApprovedTemplate) {
      toast.error(
        "Some recipients are outside the free reply window. Pick an approved Meta template before sending.",
      );
      setActiveStep("message");
      return false;
    }
    return true;
  };

  const handleRequestSend = () => {
    if (!validateBeforeSend()) return;
    setConfirmSendOpen(true);
  };

  const handleLaunchBroadcast = async () => {
    if (!activeChannel || !validateBeforeSend()) return;

    setIsLaunching(true);
    try {
      if (isDailyLimitDirty) {
        await updateBroadcastSettings({
          workspaceId,
          broadcastIntervalSeconds: parsedIntervalSeconds,
          broadcastJitterEnabled: naturalPace,
          broadcastDailyLimitEnabled: dailyLimitEnabled,
          broadcastDailyLimit: parsedDailyLimit,
        });
      }

      const createdTitle = broadcastName.trim();
      const res = await launchBroadcast({
        workspaceId,
        name: createdTitle,
        channelId: activeChannel._id,
        ...(selectedTemplateId ? { templateId: selectedTemplateId } : {}),
        messageTemplate: messageTemplate.trim(),
        targetStageId:
          audienceFilter === "stage" && effectiveStageId
            ? effectiveStageId
            : undefined,
        targetTag:
          audienceFilter === "tag" && effectiveTag ? effectiveTag : undefined,
        intervalSeconds: parsedIntervalSeconds,
        randomJitter: naturalPace,
        ...(followUpSteps.some((s) => s.messageTemplate.trim())
          ? {
              followUpSteps: followUpSteps
                .filter((s) => s.messageTemplate.trim().length > 0)
                .map((s) => ({
                  id: s.id,
                  delayHours: s.delayHours,
                  messageTemplate: s.messageTemplate.trim(),
                })),
            }
          : {}),
      });

      if (slotHandoff.hasSlotHandoff) {
        suppressUrlRestoreRef.current = true;
        restoredUrlBroadcastRef.current = res.broadcastId;
        await slotHandoff.attachCreatedAsset({
          assetKind: "broadcast",
          assetId: res.broadcastId,
          assetTitle: createdTitle,
          isLive: false,
          urlParamKey: "broadcast",
        });
      }

      if (res.status === "paused") {
        toast.info(
          "Queued — daily limit full today, will auto-resume tomorrow morning.",
        );
      } else {
        toast.success(
          "Broadcast running in background — safe to close this tab.",
        );
      }
      setBroadcastName("");
      setFollowUpSteps([]);
      setSelectedTemplateId(null);
      setUndoStack([]);
      setRedoStack([]);
      setAiUndoHighlight(false);
      setActiveStep("audience");
      suppressUrlRestoreRef.current = true;
      restoredUrlBroadcastRef.current = null;
      setView("home");
      clearBroadcastUrlParam();
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not launch broadcast"));
    } finally {
      setIsLaunching(false);
    }
  };

  const handleDeleteBroadcast = async (broadcastId: Id<"crmBroadcasts">) => {
    try {
      await deleteBroadcast({ broadcastId, workspaceId });
      toast.success("Broadcast deleted");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not delete broadcast"));
    }
  };

  if (
    broadcasts === undefined ||
    contacts === undefined ||
    pipelines === undefined
  ) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner className="size-6" />
      </div>
    );
  }

  const activeFollowUpCount = followUpSteps.filter((s) =>
    s.messageTemplate.trim(),
  ).length;

  const audienceSummary =
    audienceFilter === "stage"
      ? selectedStageName
        ? `Stage: ${selectedStageName}`
        : "By stage"
      : audienceFilter === "tag"
        ? effectiveTag
          ? `Tag: ${effectiveTag}`
          : "By tag"
        : "All with phone";

  const messageStepSubtitle = `${activeFollowUpCount} follow-up${
    activeFollowUpCount === 1 ? "" : "s"
  }${selectedTemplate ? ` · ${selectedTemplate.name}` : ""}`;

  const safetySummary = `${formatDelaySummaryLabel(
    parsedIntervalSeconds,
    naturalPace,
  )} · ${dailyLimitEnabled ? `${parsedDailyLimit}/day cap` : "No cap"}`;

  const quotaPillText = dailyLimitEnabled
    ? `${sentToday} / ${parsedDailyLimit} sent today`
    : `${sentToday} sent today`;

  return (
    <>
      {view === "home" ? (
        <BroadcastsHomeView
          broadcasts={broadcasts}
          pipelines={pipelines}
          enrollments={enrollments ?? []}
          templatesCount={(templates ?? []).length}
          sentToday={sentToday}
          dailyLimitEnabled={dailyLimitEnabled}
          dailyLimit={parsedDailyLimit}
          dailyLimitReached={dailyLimitReached}
          highlightLabel={highlightLabel}
          onOpenTemplates={() => setTemplatesDialogOpen(true)}
          onNewBroadcast={handleNewBroadcast}
          onStartGiaGuided={handleStartGiaGuided}
          onLaunchStarter={handleLaunchStarter}
          onReuseBroadcast={handleReuseBroadcast}
          onPauseBroadcast={handlePauseBroadcast}
          onResumeBroadcast={handleResumeBroadcast}
          onStopBroadcast={handleStopBroadcast}
          onSaveRoiToBrain={handleSaveRoiToBrain}
          onDeleteBroadcast={handleDeleteBroadcast}
        />
      ) : (
        <div className="@container flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden bg-background">
          <BroadcastStudioHeader
            quotaPillText={quotaPillText}
            dailyLimitReached={dailyLimitReached}
            isDailyLimitExceeded={isDailyLimitExceeded}
            templatesCount={(templates ?? []).length}
            isLaunching={isLaunching}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            aiUndoHighlight={aiUndoHighlight}
            onBack={handleBackToHome}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onAskGia={onFocusCopilot ? handleAskGia : undefined}
            onOpenTemplates={() => setTemplatesDialogOpen(true)}
          />

          {/* Calm Two-Column Composer Body: Shaded Left Rail | Main Settings */}
          <div
            onFocusCapture={handleComposerFocusCapture}
            onBlurCapture={handleComposerBlurCapture}
            className="flex min-h-0 flex-1 flex-col overflow-hidden @[480px]:flex-row"
          >
            {/* Standard Shaded Left Rail */}
            <aside
              aria-label="Broadcast composer steps and preview"
              className="flex max-h-72 shrink-0 flex-col gap-2 overflow-y-auto border-b border-border/70 bg-muted/25 p-3 @[480px]:max-h-none @[480px]:w-[308px] @[480px]:border-r @[480px]:border-b-0 @[680px]:w-[336px] @[880px]:w-[352px]"
            >
              {/* Pinned Broadcast Name Card */}
              <div className="space-y-1 rounded-xl border border-border/60 bg-card/60 p-2.5">
                <div className="flex min-w-0 items-center gap-1.5 px-1 text-[11px] whitespace-nowrap text-muted-foreground">
                  <span
                    className={cn(
                      "size-1.5 shrink-0 rounded-full",
                      dailyLimitReached
                        ? "bg-destructive"
                        : hasSafetyWarning
                          ? "bg-amber-500"
                          : recipients.length > 0
                            ? "bg-emerald-500"
                            : "bg-muted-foreground/45",
                    )}
                  />
                  <span className="truncate tabular-nums">
                    {recipients.length} recipient
                    {recipients.length === 1 ? "" : "s"}
                    {excludedOptOutCount > 0
                      ? ` · ${excludedOptOutCount} opted out`
                      : ""}
                  </span>
                </div>

                <div className="group relative flex items-center">
                  <Input
                    ref={nameInputRef}
                    id="broadcast-name"
                    value={broadcastName}
                    maxLength={120}
                    disabled={isLaunching}
                    onChange={(e) => setBroadcastName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        e.currentTarget.blur();
                      }
                    }}
                    placeholder="Broadcast name (e.g. Weekend Promo)"
                    aria-label="Broadcast name"
                    className="h-auto rounded-lg border-transparent bg-transparent px-1.5 py-1 pr-6 font-serif text-sm font-semibold tracking-tight text-foreground shadow-none transition-colors hover:bg-muted/40 focus-visible:border-border/70 focus-visible:bg-background focus-visible:ring-0"
                  />
                  <Pencil className="pointer-events-none absolute right-1.5 size-3 text-muted-foreground/60 opacity-0 transition-opacity group-focus-within:opacity-0 group-hover:opacity-100" />
                </div>
              </div>

              {/* 3 Calm Step Cards */}
              <div
                className="space-y-1.5 border-t border-border/60 pt-2.5"
                role="tablist"
                aria-label="Broadcast composer sections"
              >
                {(
                  [
                    {
                      id: "audience" as const,
                      icon: Users,
                      title: BROADCAST_STEP_LABELS.audience,
                      subtitle: `${recipients.length} contact${
                        recipients.length === 1 ? "" : "s"
                      } · ${audienceSummary}`,
                      showWarningDot: false,
                    },
                    {
                      id: "message" as const,
                      icon: MessageSquare,
                      title: BROADCAST_STEP_LABELS.message,
                      subtitle: messageStepSubtitle,
                      showWarningDot: Boolean(
                        preview?.requiresApprovedTemplate,
                      ),
                    },
                    {
                      id: "safety" as const,
                      icon: ShieldCheck,
                      title: BROADCAST_STEP_LABELS.safety,
                      subtitle: safetySummary,
                      showWarningDot: hasSafetyWarning,
                    },
                  ] as const
                ).map(
                  ({ id, icon: StepIcon, title, subtitle, showWarningDot }) => {
                    const active = activeStep === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveStep(id)}
                        className={cn(
                          "flex w-full min-w-0 cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                          active
                            ? "border-primary/50 bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                            : "border-border/40 bg-card/50 text-foreground/90 hover:bg-foreground/5",
                        )}
                      >
                        <div
                          className={cn(
                            "flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80",
                            active ? "text-primary" : "text-muted-foreground",
                          )}
                        >
                          <StepIcon className="size-3.5" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <p
                              className={cn(
                                "truncate text-xs font-semibold",
                                active
                                  ? "text-sidebar-accent-foreground"
                                  : "text-foreground",
                              )}
                            >
                              {title}
                            </p>
                            {showWarningDot && (
                              <span
                                aria-label="Needs attention"
                                className={cn(
                                  "size-1.5 shrink-0 rounded-full",
                                  id === "safety" && dailyLimitReached
                                    ? "bg-destructive"
                                    : "bg-amber-500",
                                )}
                              />
                            )}
                          </div>
                          <p
                            className={cn(
                              "truncate text-[11px]",
                              active
                                ? "text-sidebar-accent-foreground/75"
                                : "text-muted-foreground",
                            )}
                          >
                            {subtitle}
                          </p>
                        </div>
                      </button>
                    );
                  },
                )}
              </div>

              {/* Compact Left-Rail WhatsApp Preview + Expand Modal */}
              <UnifiedBroadcastPreview
                activeChannelLabel={activeChannelLabel}
                avatarInitials={activeChannel?.label ?? undefined}
                sampleRecipient={sampleRecipient}
                previewText={previewText}
                followUpSteps={followUpSteps}
                selectedTemplateName={selectedTemplate?.name ?? null}
              />
            </aside>

            {/* Right Main Settings Pane */}
            <div
              ref={composerMainRef}
              role="tabpanel"
              className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-4 md:p-6"
            >
              <div className="@container mx-auto max-w-2xl min-w-0 space-y-4">
                {activeStep === "audience" && (
                  <section className="space-y-4 rounded-2xl border border-border/80 bg-card p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <h2 className="text-sm font-semibold text-foreground">
                          {BROADCAST_STEP_LABELS.audience}
                        </h2>
                        <p className="text-xs text-muted-foreground">
                          Pick your WhatsApp line and who should receive this
                          broadcast. Rename it at the top of the left panel.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {excludedOptOutCount > 0 && (
                          <Badge
                            variant="outline"
                            className="border-amber-500/40 bg-amber-500/10 text-[11px] text-amber-700 dark:text-amber-300"
                          >
                            {excludedOptOutCount} opted-out excluded
                          </Badge>
                        )}
                        <Badge
                          variant="secondary"
                          className="gap-1.5 text-xs tabular-nums"
                        >
                          <Users className="size-3.5" />
                          <span>
                            {recipients.length} contact
                            {recipients.length === 1 ? "" : "s"}
                          </span>
                        </Badge>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 @[480px]:grid-cols-2">
                      <div className="min-w-0 space-y-1.5">
                        <Label className="text-xs text-muted-foreground">
                          WhatsApp Line
                        </Label>
                        {channels.length > 0 && activeChannel ? (
                          <Select
                            value={activeChannel._id}
                            onValueChange={(val) => {
                              pushUndoSnapshot();
                              setSelectedChannelId(
                                val as Id<"whatsappChannels">,
                              );
                            }}
                            disabled={isLaunching}
                          >
                            <SelectTrigger className="h-9 w-full min-w-0 text-xs">
                              <SelectValue placeholder="Select WhatsApp line" />
                            </SelectTrigger>
                            <SelectContent>
                              {channels.map((ch) => (
                                <SelectItem key={ch._id} value={ch._id}>
                                  {ch.label || ch.phoneNumber || ch._id}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <p className="rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">
                            No WhatsApp line connected.{" "}
                            <Link
                              to={`/w/${workspaceId}/settings?tab=channels`}
                              className="font-medium text-primary underline underline-offset-2 hover:opacity-80"
                            >
                              Connect one in Settings
                            </Link>
                            .
                          </p>
                        )}
                      </div>

                      <div className="min-w-0 space-y-1.5">
                        <Label className="text-xs text-muted-foreground">
                          Audience
                        </Label>
                        <Select
                          value={audienceFilter}
                          onValueChange={(val) => {
                            pushUndoSnapshot();
                            setAudienceFilter(val as AudienceFilter);
                          }}
                          disabled={isLaunching}
                        >
                          <SelectTrigger className="h-9 w-full min-w-0 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All with Phone</SelectItem>
                            <SelectItem value="stage">
                              By Pipeline Stage
                            </SelectItem>
                            <SelectItem value="tag">By Tag</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {audienceFilter === "stage" && (
                      <div className="space-y-1.5">
                        <Label className="text-xs text-muted-foreground">
                          Pipeline Stage
                        </Label>
                        <Select
                          value={effectiveStageId}
                          onValueChange={(val) => {
                            pushUndoSnapshot();
                            setTargetStageId(val);
                          }}
                          disabled={isLaunching}
                        >
                          <SelectTrigger className="h-9 w-full text-xs">
                            <SelectValue placeholder="Select pipeline stage" />
                          </SelectTrigger>
                          <SelectContent>
                            {availableStages.map((st) => (
                              <SelectItem key={st.id} value={st.id}>
                                {st.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    {audienceFilter === "tag" && (
                      <div className="space-y-2">
                        <div className="space-y-1.5">
                          <Label
                            htmlFor="broadcast-target-tag"
                            className="text-xs text-muted-foreground"
                          >
                            Contact Tag
                          </Label>
                          <Input
                            id="broadcast-target-tag"
                            value={targetTag}
                            onChange={(e) => setTargetTag(e.target.value)}
                            placeholder="Enter tag (e.g. vip)..."
                            disabled={isLaunching}
                            className="h-9 text-xs"
                          />
                        </div>
                        {availableTags.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {availableTags.slice(0, 12).map((tag) => (
                              <button
                                key={tag}
                                type="button"
                                disabled={isLaunching}
                                onClick={() => {
                                  pushUndoSnapshot();
                                  setTargetTag(tag);
                                }}
                                className={cn(
                                  "cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] transition-colors",
                                  targetTag.trim().toLowerCase() ===
                                    tag.toLowerCase()
                                    ? "border-primary bg-primary/10 font-medium text-primary"
                                    : "border-border/70 bg-background text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                                )}
                              >
                                {tag}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="border-t border-border/60 pt-3.5 text-xs text-muted-foreground">
                      {recipients.length === 0 ? (
                        <span>
                          No contacts with phone numbers match this audience.
                        </span>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-foreground">
                            Preview:
                          </span>
                          {recipients.slice(0, 5).map((r) => (
                            <Badge
                              key={r._id}
                              variant="outline"
                              className="text-[11px] font-normal"
                            >
                              {r.name} ({r.phone})
                            </Badge>
                          ))}
                          {recipients.length > 5 && (
                            <span>+{recipients.length - 5} more</span>
                          )}
                        </div>
                      )}
                    </div>
                  </section>
                )}

                {activeStep === "message" && (
                  <section className="space-y-4 rounded-2xl border border-border/80 bg-card p-5">
                    <div className="flex flex-wrap items-end justify-between gap-3">
                      <div className="space-y-0.5">
                        <h2 className="text-sm font-semibold text-foreground">
                          {BROADCAST_STEP_LABELS.message}
                        </h2>
                        <p className="text-xs text-muted-foreground">
                          Personalize with contact details and optional timed
                          reminders.
                        </p>
                      </div>
                      {(isMetaChannel || (templates ?? []).length > 0) && (
                        <div className="flex flex-wrap items-center gap-2">
                          {(templates ?? []).length > 0 && (
                            <div className="w-full min-w-[180px] max-w-[220px]">
                              <Select
                                value={selectedTemplateId ?? "custom"}
                                onValueChange={(val) => {
                                  if (val === "custom") {
                                    pushUndoSnapshot();
                                    setSelectedTemplateId(null);
                                    return;
                                  }
                                  const tpl = (templates ?? []).find(
                                    (t) => t._id === val,
                                  );
                                  if (tpl) handleUseTemplate(tpl);
                                }}
                                disabled={isLaunching}
                              >
                                <SelectTrigger
                                  aria-label={
                                    isMetaChannel
                                      ? "Select Meta approved template"
                                      : "Use saved template"
                                  }
                                  className="h-8 text-xs"
                                >
                                  <SelectValue placeholder="Use saved draft" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="custom">
                                    Custom message
                                  </SelectItem>
                                  {(templates ?? []).map((tpl) => (
                                    <SelectItem key={tpl._id} value={tpl._id}>
                                      {tpl.name} (
                                      {tpl.metaStatus
                                        ? tpl.metaStatus.toLowerCase()
                                        : tpl.status}
                                      )
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          )}
                          {isMetaChannel && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isLaunching || syncingMetaTemplates}
                              onClick={() => void handleSyncMetaTemplates()}
                              className="h-8 shrink-0 cursor-pointer gap-1.5 text-xs"
                            >
                              <RefreshCw
                                className={cn(
                                  "size-3.5",
                                  syncingMetaTemplates && "animate-spin",
                                )}
                              />
                              <span>
                                {syncingMetaTemplates
                                  ? "Syncing..."
                                  : "Sync from Meta"}
                              </span>
                            </Button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Label htmlFor="broadcast-message" className="text-xs">
                          First Message
                        </Label>
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isLaunching}
                            onClick={() => handleInsertVariable("{{name}}")}
                            className="h-6 cursor-pointer px-2 text-[11px]"
                          >
                            {"+ {{name}}"}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isLaunching}
                            onClick={() => handleInsertVariable("{{company}}")}
                            className="h-6 cursor-pointer px-2 text-[11px]"
                          >
                            {"+ {{company}}"}
                          </Button>
                        </div>
                      </div>
                      <Textarea
                        ref={textareaRef}
                        id="broadcast-message"
                        rows={5}
                        value={messageTemplate}
                        onChange={(e) => setMessageTemplate(e.target.value)}
                        placeholder="Write your WhatsApp message..."
                        disabled={isLaunching}
                        className="rounded-xl text-sm"
                      />
                    </div>

                    <div className="space-y-2.5 border-t border-border/60 pt-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <Label className="text-xs font-semibold">
                            Timed Follow-ups
                          </Label>
                          <p className="text-[11px] text-muted-foreground">
                            Sends automatically if they haven&apos;t replied.
                            Stops right away on reply or STOP.
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isLaunching || followUpSteps.length >= 5}
                          onClick={() => {
                            pushUndoSnapshot();
                            setFollowUpSteps((prev) => [
                              ...prev,
                              {
                                id: `step_${Date.now()}_${prev.length + 1}`,
                                delayHours: prev.length === 0 ? 24 : 48,
                                messageTemplate:
                                  "Hi {{name}}, just checking in—did you get a chance to see our message?",
                              },
                            ]);
                          }}
                          className="h-7 cursor-pointer gap-1 px-2.5 text-[11px]"
                        >
                          <Plus className="size-3" />
                          <span>Add Follow-Up</span>
                        </Button>
                      </div>

                      {followUpSteps.length > 0 && (
                        <div className="space-y-2">
                          {followUpSteps.map((step, idx) => (
                            <div
                              key={step.id}
                              className="space-y-2 rounded-xl border border-border/70 bg-muted/20 p-3"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <Badge
                                    variant="secondary"
                                    className="text-[10px]"
                                  >
                                    Step {idx + 2}
                                  </Badge>
                                  <Select
                                    value={String(step.delayHours)}
                                    onValueChange={(val) => {
                                      pushUndoSnapshot();
                                      setFollowUpSteps((prev) =>
                                        prev.map((s) =>
                                          s.id === step.id
                                            ? { ...s, delayHours: Number(val) }
                                            : s,
                                        ),
                                      );
                                    }}
                                    disabled={isLaunching}
                                  >
                                    <SelectTrigger className="h-7 w-[140px] bg-background text-[11px]">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="12">
                                        Wait 12 hours
                                      </SelectItem>
                                      <SelectItem value="24">
                                        Wait 24 hours
                                      </SelectItem>
                                      <SelectItem value="48">
                                        Wait 48 hours
                                      </SelectItem>
                                      <SelectItem value="72">
                                        Wait 3 days
                                      </SelectItem>
                                      <SelectItem value="168">
                                        Wait 7 days
                                      </SelectItem>
                                    </SelectContent>
                                  </Select>
                                </div>
                                <ConfirmDeleteButton
                                  itemName={`follow-up step ${idx + 1}`}
                                  itemType="follow-up step"
                                  disabled={isLaunching}
                                  ariaLabel="Remove follow-up step"
                                  className="size-6 cursor-pointer text-muted-foreground hover:text-destructive"
                                  onConfirm={() => {
                                    pushUndoSnapshot();
                                    setFollowUpSteps((prev) =>
                                      prev.filter((s) => s.id !== step.id),
                                    );
                                  }}
                                >
                                  <Trash2 className="size-3.5" />
                                </ConfirmDeleteButton>
                              </div>
                              <Textarea
                                rows={2}
                                value={step.messageTemplate}
                                onChange={(e) =>
                                  setFollowUpSteps((prev) =>
                                    prev.map((s) =>
                                      s.id === step.id
                                        ? {
                                            ...s,
                                            messageTemplate: e.target.value,
                                          }
                                        : s,
                                    ),
                                  )
                                }
                                placeholder="Write follow-up message..."
                                disabled={isLaunching}
                                className="bg-background text-xs"
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </section>
                )}

                {activeStep === "safety" && (
                  <section className="space-y-4 rounded-2xl border border-border/80 bg-card p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5">
                        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                          <ShieldCheck className="size-4" />
                        </div>
                        <div className="space-y-0.5">
                          <h2 className="text-sm font-semibold text-foreground">
                            {BROADCAST_STEP_LABELS.safety}
                          </h2>
                          <p className="text-xs text-muted-foreground">
                            Control pacing and daily caps so your WhatsApp line
                            stays healthy. Opted-out contacts are always skipped
                            automatically.
                          </p>
                        </div>
                      </div>
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[11px] tabular-nums",
                          dailyLimitReached
                            ? "border-destructive/40 bg-destructive/10 text-destructive"
                            : isDailyLimitExceeded
                              ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                              : "text-muted-foreground",
                        )}
                      >
                        {quotaPillText}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-1 gap-4 @[480px]:grid-cols-2">
                      <div className="min-w-0 space-y-1.5">
                        <Label
                          htmlFor="broadcast-send-interval"
                          className="text-xs text-muted-foreground"
                        >
                          Send Interval (seconds)
                        </Label>
                        <Input
                          id="broadcast-send-interval"
                          type="number"
                          min={1}
                          max={300}
                          value={intervalSecondsText}
                          onChange={(e) =>
                            setIntervalSecondsText(e.target.value)
                          }
                          disabled={isLaunching}
                          className="h-9 text-sm"
                        />
                        <p className="text-[11px] text-muted-foreground">
                          Pace:{" "}
                          <span className="font-medium text-foreground">
                            {formatDelayRangeLabel(
                              parsedIntervalSeconds,
                              naturalPace,
                            )}
                          </span>
                        </p>
                      </div>

                      <div className="min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <Label
                            htmlFor="broadcast-daily-limit"
                            className="text-xs text-muted-foreground"
                          >
                            Max Messages / Day
                          </Label>
                          <Switch
                            aria-label="Enable maximum messages per day"
                            checked={dailyLimitEnabled}
                            onCheckedChange={setDailyLimitEnabled}
                            disabled={isLaunching}
                          />
                        </div>
                        <Input
                          id="broadcast-daily-limit"
                          type="number"
                          min={1}
                          max={5000}
                          value={dailyLimitText}
                          onChange={(e) => setDailyLimitText(e.target.value)}
                          disabled={isLaunching || !dailyLimitEnabled}
                          className="h-9 text-sm"
                        />
                        <p className="text-[11px] text-muted-foreground">
                          {dailyLimitEnabled
                            ? `Auto-resumes tomorrow after ${parsedDailyLimit}/day`
                            : "Daily cap disabled"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-background px-3.5 py-3">
                      <div className="space-y-0.5">
                        <Label
                          htmlFor="broadcast-natural-pace"
                          className="text-xs font-medium"
                        >
                          Natural sending pace
                        </Label>
                        <p className="text-[11px] text-muted-foreground">
                          Varies wait times gently to protect your line from
                          spam flags
                        </p>
                      </div>
                      <Switch
                        id="broadcast-natural-pace"
                        checked={naturalPace}
                        onCheckedChange={setNaturalPace}
                        disabled={isLaunching}
                      />
                    </div>

                    {isGuardrailsDirty && (
                      <div className="flex justify-end border-t border-border/60 pt-3">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isLaunching || savingGuardrails}
                          onClick={() => void handleSaveGuardrails()}
                          className="h-8 cursor-pointer gap-1.5 text-xs"
                        >
                          <Save className="size-3.5" />
                          <span>
                            {savingGuardrails ? "Saving..." : "Save Defaults"}
                          </span>
                        </Button>
                      </div>
                    )}
                  </section>
                )}
              </div>
            </div>
          </div>

          {/* Persistent Quota Alert + Calm Review & Send Bar */}
          <div className="shrink-0 border-t border-border/60 bg-background">
            <div className="mx-auto max-w-6xl space-y-2.5 px-4 py-3 md:px-6">
              {preview?.requiresApprovedTemplate && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/45 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="size-3.5 shrink-0" />
                    <span>
                      Some recipients are outside the free reply window. Pick an
                      approved Meta template before sending.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTemplatesDialogOpen(true)}
                    className="shrink-0 cursor-pointer font-medium underline underline-offset-2"
                  >
                    Open Templates
                  </button>
                </div>
              )}

              {!preview?.requiresApprovedTemplate &&
                dailyLimitReached &&
                recipients.length > 0 && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="size-3.5 shrink-0" />
                      <span>
                        Daily limit reached ({sentToday}/{parsedDailyLimit} sent
                        today). You can still launch — it will be queued and
                        auto-resume tomorrow morning.
                      </span>
                    </div>
                    {activeStep !== "safety" && (
                      <button
                        type="button"
                        onClick={() => setActiveStep("safety")}
                        className="shrink-0 cursor-pointer font-medium underline underline-offset-2"
                      >
                        Adjust
                      </button>
                    )}
                  </div>
                )}

              {!preview?.requiresApprovedTemplate &&
                !dailyLimitReached &&
                (rollOverCount > 0 || isDailyLimitExceeded) && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="size-3.5 shrink-0" />
                      <span>
                        {recipients.length} contacts match, and{" "}
                        {remainingToday ?? 0} message
                        {(remainingToday ?? 0) === 1 ? "" : "s"} fit in
                        today&apos;s limit. The remaining {rollOverCount} will
                        auto-resume tomorrow morning.
                      </span>
                    </div>
                    {activeStep !== "safety" && (
                      <button
                        type="button"
                        onClick={() => setActiveStep("safety")}
                        className="shrink-0 cursor-pointer font-medium underline underline-offset-2"
                      >
                        Adjust
                      </button>
                    )}
                  </div>
                )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-muted-foreground tabular-nums">
                  {isLaunching
                    ? "Starting background broadcast..."
                    : `${formatDelayRangeLabel(parsedIntervalSeconds, naturalPace)} · Est. ${formatEstimatedDuration(recipients.length, parsedIntervalSeconds)} · Safe to close tab after launch`}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleRequestSend}
                    disabled={
                      isLaunching ||
                      !activeChannel ||
                      !broadcastName.trim() ||
                      !messageTemplate.trim() ||
                      recipients.length === 0 ||
                      Boolean(preview?.requiresApprovedTemplate)
                    }
                    className="h-9 cursor-pointer gap-1.5 px-4"
                  >
                    <Send className="size-3.5" />
                    <span>
                      {isLaunching
                        ? "Launching..."
                        : dailyLimitReached
                          ? `Queue for Tomorrow (${recipients.length})`
                          : rollOverCount > 0
                            ? `Review & Launch (${recipients.length})`
                            : `Review & Send (${recipients.length})`}
                    </span>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmBroadcastDialog
        open={confirmSendOpen}
        onOpenChange={setConfirmSendOpen}
        broadcastName={broadcastName.trim()}
        channelLabel={activeChannelLabel}
        plannedCount={plannedRecipients.length}
        totalMatchedCount={recipients.length}
        excludedOptOutCount={excludedOptOutCount}
        intervalSeconds={parsedIntervalSeconds}
        naturalPace={naturalPace}
        followUpCount={activeFollowUpCount}
        previewText={previewText}
        sampleRecipientName={sampleRecipient.name}
        preview={preview ?? null}
        isLaunching={isLaunching}
        willQueueForTomorrow={dailyLimitReached}
        onOpenTemplates={() => setTemplatesDialogOpen(true)}
        onConfirmSend={() => void handleLaunchBroadcast()}
      />

      <BroadcastTemplatesDialog
        open={templatesDialogOpen}
        onOpenChange={setTemplatesDialogOpen}
        templates={templates ?? []}
        selectedTemplateId={selectedTemplateId}
        syncingTemplates={syncingTemplates}
        isMetaChannel={isMetaChannel}
        syncingMetaTemplates={syncingMetaTemplates}
        onSaveTemplate={async (draft) => {
          await upsertTemplate({
            workspaceId,
            ...(activeChannel ? { channelId: activeChannel._id } : {}),
            name: draft.name,
            category: draft.category,
            body: draft.body,
            status: draft.status,
          });
        }}
        onDeleteTemplate={async (templateId) => {
          await deleteTemplate({ templateId, workspaceId });
          if (selectedTemplateId === templateId) setSelectedTemplateId(null);
          toast.success("Template deleted");
        }}
        onSyncStarterDrafts={handleSyncStarterDrafts}
        onSyncMetaTemplates={isMetaChannel ? handleSyncMetaTemplates : undefined}
        onUseTemplate={handleUseTemplate}
      />
    </>
  );
}
