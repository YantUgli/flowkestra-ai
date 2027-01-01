import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { useOptionalWorkspaceSession } from "../../_lib/workspace-session-context.tsx";
import {
  buildAutomationStudioContextSummary,
  createBlankAutomationDraft,
  crmAutomationsApi,
  docToAutomationDraft,
  parseTeamPhones,
  type AutomationDraftState,
  type AutomationStarterTemplate,
  type CrmAutomationDoc,
  type CrmAutomationPendingApproval,
} from "./automation-studio-types.ts";
import { AutomationEditor } from "./automations/automation-editor.tsx";
import { AutomationOverview } from "./automations/automation-overview.tsx";

export interface AutomationsTabProps {
  workspaceId: Id<"workspaces">;
  view: "overview" | "editor";
  onViewChange: (view: "overview" | "editor") => void;
  draft: AutomationDraftState | null;
  onDraftChange: (next: AutomationDraftState | null) => void;
  dirty: boolean;
  onDirtyChange: (dirty: boolean) => void;
  aiNotice: string | null;
  onAiNoticeChange: (notice: string | null) => void;
  onStartInChat: (opts?: {
    prompt?: string;
    startNewChat?: boolean;
    hiddenFromFeed?: boolean;
    openEditor?: boolean;
  }) => void;
  onStudioContextChange?: (summary: string | undefined) => void;
  onOpenApprovals?: () => void;
  onGreetGia?: (focusedLabel: string) => void;
}

export default function AutomationsTab({
  workspaceId,
  view,
  onViewChange,
  draft,
  onDraftChange,
  dirty,
  onDirtyChange,
  aiNotice,
  onAiNoticeChange,
  onStartInChat,
  onStudioContextChange,
  onOpenApprovals,
  onGreetGia,
}: AutomationsTabProps) {
  const [, setSearchParams] = useSearchParams();
  const session = useOptionalWorkspaceSession();
  const myRole = session?.workspace?.role;
  const canDedupe =
    myRole === "owner" || myRole === "admin" || myRole === undefined;
  const [selectedAutomationId, setSelectedAutomationId] = useState<string | null>(
    null,
  );
  const [runFilterId, setRunFilterId] = useState<string>("all");
  const [busyToggleId, setBusyToggleId] = useState<string | null>(null);
  const [busyRunId, setBusyRunId] = useState<string | null>(null);
  const [busyApprovalKey, setBusyApprovalKey] = useState<string | null>(null);
  const [deduping, setDeduping] = useState(false);
  const [saving, setSaving] = useState(false);

  const automations = useQuery(crmAutomationsApi.list, { workspaceId });
  const allRuns = useQuery(crmAutomationsApi.listRuns, { workspaceId });
  const effectiveRunFilterId =
    view === "overview" && selectedAutomationId
      ? selectedAutomationId
      : runFilterId;
  const scopedRuns = useQuery(
    crmAutomationsApi.listRuns,
    effectiveRunFilterId === "all"
      ? "skip"
      : { workspaceId, automationId: effectiveRunFilterId },
  );
  const runs = effectiveRunFilterId === "all" ? allRuns : scopedRuns;
  const totalPendingApprovalCount = useMemo(() => {
    if (allRuns === undefined) return undefined;
    let count = 0;
    for (const run of allRuns) {
      for (const approval of run.pendingApprovals ?? []) {
        if (approval.status === "pending") count += 1;
      }
    }
    return count;
  }, [allRuns]);
  const agents = useQuery(api.agents.list, { workspaceId });
  const pipelines = useQuery(api.crm.listPipelines, { workspaceId });
  const crmSettings = useQuery(api.crm.getSettings, { workspaceId });

  const brandData = useQuery(api.documents.getBrandAndTemplates, {
    workspaceId,
  });
  const upsertAutomation = useMutation(crmAutomationsApi.upsertAutomation);
  const toggleAutomation = useMutation(crmAutomationsApi.toggleAutomation);
  const deleteAutomation = useMutation(crmAutomationsApi.deleteAutomation);
  const runNow = useMutation(crmAutomationsApi.runNow);
  const resolveRunApproval = useMutation(crmAutomationsApi.resolveRunApproval);
  const dedupePendingRuns = useMutation(
    api.crm_automations.dedupePendingAutomationRuns,
  );

  const defaultAgentId = useMemo(() => {
    if (!agents || agents.length === 0) return "";
    const giaOrFallback =
      agents.find((a) => a.systemRole === "gia") ??
      agents.find((a) => a.name.toLowerCase() === "gia") ??
      agents[0];
    return giaOrFallback?._id ?? "";
  }, [agents]);

  const agentNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const agent of agents ?? []) {
      map.set(agent._id, agent.name);
    }
    return map;
  }, [agents]);

  const flatStages = useMemo(() => {
    const out: Array<{
      pipelineName: string;
      stageId: string;
      stageName: string;
    }> = [];
    for (const pipeline of pipelines ?? []) {
      const sorted = [...pipeline.stages].sort((a, b) => a.order - b.order);
      for (const stage of sorted) {
        out.push({
          pipelineName: pipeline.name,
          stageId: stage.id,
          stageName: stage.name,
        });
      }
    }
    return out;
  }, [pipelines]);

  const stageNameMap = useMemo(
    () => new Map(flatStages.map((s) => [s.stageId, s.stageName])),
    [flatStages],
  );

  // Ensure a draft loaded without an agent (or referencing a removed agent) picks the workspace default cleanly
  useEffect(() => {
    if (
      view !== "editor" ||
      !draft ||
      !agents ||
      agents.length === 0 ||
      !defaultAgentId
    ) {
      return;
    }
    const agentExists = draft.agentId
      ? agents.some((a) => a._id === draft.agentId)
      : false;
    if (!agentExists) {
      onDraftChange({ ...draft, agentId: defaultAgentId });
    }
  }, [view, draft, agents, defaultAgentId, onDraftChange]);

  // Keep live studio context synced for the Right-Pane AI Chat
  useEffect(() => {
    if (!onStudioContextChange) return;
    const summary = buildAutomationStudioContextSummary({
      viewMode: view,
      draft: view === "editor" ? draft : null,
      dirty,
      automations: automations ?? [],
      agents: (agents ?? []).map((a) => ({
        _id: a._id,
        name: a.name,
        systemRole: a.systemRole,
      })),
      stages: flatStages,
      templates: brandData?.templates ?? [],
    });
    onStudioContextChange(summary);
  }, [
    onStudioContextChange,
    view,
    draft,
    dirty,
    automations,
    agents,
    flatStages,
    brandData?.templates,
  ]);

  const openBlankEditor = () => {
    onDraftChange(createBlankAutomationDraft(defaultAgentId));
    onDirtyChange(false);
    onAiNoticeChange(null);
    onViewChange("editor");
  };

  const openTemplateEditor = (tpl: AutomationStarterTemplate) => {
    onDraftChange({
      ...tpl.draft,
      agentId: defaultAgentId,
    });
    onDirtyChange(true);
    onAiNoticeChange(null);
    onViewChange("editor");
  };

  const openExistingEditor = (doc: CrmAutomationDoc) => {
    const next = docToAutomationDraft(doc);
    if (!next.agentId && defaultAgentId) {
      next.agentId = defaultAgentId;
    }
    onDraftChange(next);
    onDirtyChange(false);
    onAiNoticeChange(null);
    onViewChange("editor");
  };

  const handleToggle = async (doc: CrmAutomationDoc, nextEnabled: boolean) => {
    setBusyToggleId(doc._id);
    try {
      await toggleAutomation({
        automationId: doc._id,
        workspaceId,
        enabled: nextEnabled,
      });
      toast.success(
        nextEnabled ? `Enabled "${doc.name}"` : `Paused "${doc.name}"`,
      );
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update automation status"));
    } finally {
      setBusyToggleId(null);
    }
  };

  const handleDelete = async (doc: CrmAutomationDoc) => {
    try {
      await deleteAutomation({
        automationId: doc._id,
        workspaceId,
      });
      if (runFilterId === doc._id) {
        setRunFilterId("all");
      }
      if (selectedAutomationId === doc._id) {
        setSelectedAutomationId(null);
      }
      if (draft?.automationId === doc._id) {
        onDraftChange(null);
        onDirtyChange(false);
        onAiNoticeChange(null);
      }
      toast.success(`Deleted "${doc.name}"`);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not delete automation"));
    }
  };

  const handleRunNow = async (doc: CrmAutomationDoc) => {
    setBusyRunId(doc._id);
    try {
      await runNow({ automationId: doc._id, workspaceId });
      toast.success(`Started "${doc.name}"`);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not run automation"));
    } finally {
      setBusyRunId(null);
    }
  };

  const handleResolveApproval = async (
    runId: string,
    approval: CrmAutomationPendingApproval,
    decision: "approved" | "dismissed",
  ) => {
    const key = `${runId}:${approval.id}`;
    setBusyApprovalKey(key);
    try {
      await resolveRunApproval({
        runId,
        approvalId: approval.id,
        decision,
        workspaceId,
      });
      toast.success(
        decision === "approved"
          ? `Approved & executed: ${approval.title}`
          : `Dismissed: ${approval.title}`,
      );
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not resolve approval"));
    } finally {
      setBusyApprovalKey(null);
    }
  };

  const handleOpenApprovals = () => {
    if (onOpenApprovals) {
      onOpenApprovals();
      return;
    }
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("tab", "approvals");
        return next;
      },
      { replace: true },
    );
  };

  const handleDedupePendingRuns = async () => {
    setDeduping(true);
    try {
      const res = await dedupePendingRuns({ workspaceId });
      if (res.dismissedDuplicates > 0) {
        toast.success(
          `Cleaned ${res.dismissedDuplicates} duplicate pending proposal${res.dismissedDuplicates === 1 ? "" : "s"}.`,
        );
      } else {
        toast.info("No duplicate pending automation proposals found.");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not clean duplicate proposals"));
    } finally {
      setDeduping(false);
    }
  };

  const handleSaveDraft = async (currentDraft: AutomationDraftState) => {
    setSaving(true);
    try {
      const phones = parseTeamPhones(currentDraft.teamPhonesText);
      const isSchedule = currentDraft.triggerType === "schedule";
      await upsertAutomation({
        workspaceId,
        automationId: currentDraft.automationId,
        name: currentDraft.name.trim(),
        enabled: currentDraft.enabled,
        agentId: currentDraft.agentId || undefined,
        conversationMode: currentDraft.conversationMode,
        safetyMode: currentDraft.safetyMode,
        triggerType: currentDraft.triggerType,
        scheduleFrequency: isSchedule
          ? currentDraft.scheduleFrequency
          : undefined,
        scheduleTime:
          isSchedule &&
          (currentDraft.scheduleFrequency === "daily" ||
            currentDraft.scheduleFrequency === "weekly")
            ? currentDraft.scheduleTime
            : undefined,
        scheduleWeekday:
          isSchedule && currentDraft.scheduleFrequency === "weekly"
            ? currentDraft.scheduleWeekday
            : undefined,
        scheduleEveryHours:
          isSchedule && currentDraft.scheduleFrequency === "custom_hours"
            ? Math.max(1, currentDraft.scheduleEveryHours)
            : undefined,
        timezoneOffsetMinutes: isSchedule
          ? currentDraft.timezoneOffsetMinutes
          : undefined,
        noReplyHours:
          currentDraft.triggerType === "no_reply_hours"
            ? Math.max(1, currentDraft.noReplyHours)
            : undefined,
        targetStageId:
          currentDraft.triggerType === "stage_changed" &&
          currentDraft.targetStageId
            ? currentDraft.targetStageId
            : undefined,
        triggerKeywords: currentDraft.triggerKeywords?.trim() || undefined,
        cooldownHours:
          typeof currentDraft.cooldownHours === "number"
            ? currentDraft.cooldownHours
            : 24,
        actionPrepareQuote: Boolean(currentDraft.actionPrepareQuote),
        actionQuoteTemplateId: currentDraft.actionQuoteTemplateId
          ? (currentDraft.actionQuoteTemplateId as Id<"companyDocTemplates">)
          : undefined,
        actionMoveStageId: currentDraft.actionMoveStageId || undefined,
        actionAddLabel: currentDraft.actionAddLabel?.trim() || undefined,
        instructions: currentDraft.instructions.trim(),
        postToRightChat: currentDraft.postToRightChat,
        sendTeamDigest: currentDraft.sendTeamDigest,
        teamPhones:
          currentDraft.sendTeamDigest && phones.length > 0 ? phones : undefined,
      });
      toast.success(
        currentDraft.automationId
          ? `Saved "${currentDraft.name.trim()}"`
          : `Created automation "${currentDraft.name.trim()}"`,
      );
      onDirtyChange(false);
      onAiNoticeChange(null);
      onDraftChange(null);
      onViewChange("overview");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save automation"));
    } finally {
      setSaving(false);
    }
  };

  if (view === "editor" && draft) {
    return (
      <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
        <AutomationEditor
          draft={draft}
          onChange={(next) => {
            onDraftChange(next);
            onDirtyChange(true);
          }}
          onCancel={() => {
            onDirtyChange(false);
            onAiNoticeChange(null);
            onDraftChange(null);
            onViewChange("overview");
          }}
          onSubmit={handleSaveDraft}
          saving={saving}
          aiNotice={aiNotice}
          onDismissAiNotice={() => onAiNoticeChange(null)}
          onRefineInChat={() =>
            onStartInChat({
              openEditor: true,
              prompt:
                "Help me design or refine this CRM automation (set trigger timing, follow-up message instructions, and delivery channel).",
            })
          }
          agents={agents ?? []}
          stages={flatStages}
          templates={brandData?.templates ?? []}
          fallbackAlertPhones={crmSettings?.deviceAlertNumbers ?? []}
        />
      </div>
    );
  }

  const handleAskGia = (prompt?: string) => {
    const trimmed = prompt?.trim();
    if (trimmed) {
      onStartInChat({ prompt: trimmed, openEditor: true });
      return;
    }
    if (onGreetGia) {
      onGreetGia("Automations");
      return;
    }
    onStartInChat({ openEditor: true });
  };

  return (
    <AutomationOverview
      automations={automations}
      runs={runs}
      totalPendingApprovalCount={totalPendingApprovalCount}
      selectedAutomationId={selectedAutomationId}
      onSelectAutomationId={setSelectedAutomationId}
      agentNameMap={agentNameMap}
      stageNameMap={stageNameMap}
      runFilterId={runFilterId}
      onRunFilterChange={setRunFilterId}
      busyToggleId={busyToggleId}
      busyRunId={busyRunId}
      busyApprovalKey={busyApprovalKey}
      onCreateBlank={openBlankEditor}
      onSelectTemplate={openTemplateEditor}
      onAskGia={handleAskGia}
      onEdit={openExistingEditor}
      onToggle={handleToggle}
      onDelete={handleDelete}
      onRunNow={handleRunNow}
      onResolveApproval={handleResolveApproval}
      onOpenApprovals={handleOpenApprovals}
      canDedupe={canDedupe}
      deduping={deduping}
      onDedupePendingRuns={handleDedupePendingRuns}
    />
  );
}
