import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useSearchParams } from "react-router-dom";
import {
  Activity,
  ChevronDown,
  Code2,
  Copy,
  FileText,
  Palette,
  Pencil,
  Route,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  calculateFormQuote,
  formatQuoteEstimateText,
  type CrmFormFieldSpec,
  type CrmFormPatchPayload,
} from "@/convex/lib/crm_form_calc.ts";
import { Input } from "@/components/ui/input.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { isEditableTarget } from "@/lib/presentation-sync.ts";
import { cn } from "@/lib/utils.ts";
import { useOptionalWorkspaceEditorBridge } from "@/views/workspace/_lib/workspace-editor-bridge-core.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { FormAnalyticsView } from "./form-analytics-view.tsx";
import {
  applyPatchToDraft,
  buildStudioContextSummary,
  computeFormSteps,
  createStarterDraft,
  docToDraft,
  slugifyFormName,
  type FormOperatorDraft,
  type LeadFormDraftState,
} from "./form-studio-types.ts";
import type { FormTemplateDefinition } from "./form-templates.ts";
import { UnifiedEmbedPanel } from "./unified-embed-panel.tsx";
import { UnifiedTrackingPanel } from "./unified-tracking-panel.tsx";
import { FormContentInspector } from "./forms/form-content-inspector.tsx";
import { FormDesignInspector } from "./forms/form-design-inspector.tsx";
import { FormRoutingInspector } from "./forms/form-routing-inspector.tsx";
import { FormStudioToolbar } from "./forms/form-studio-toolbar.tsx";
import { FormsDialogs } from "./forms/forms-dialogs.tsx";
import {
  buildUpsertLeadFormArgs,
  INSPECTOR_TAB_LABELS,
  type AvailableFormAgent,
  type FormInspectorTab,
  type FormStudioView,
  type FormViewport,
  type PreviewConsentState,
} from "./forms/forms-helpers.ts";
import { FormsHubView } from "./forms/forms-hub-view.tsx";
import { UnifiedFormPreview } from "./forms/unified-form-preview.tsx";
import { useCampaignSlotHandoff } from "./shared/use-campaign-slot-handoff.ts";

export default function FormsTab({
  workspaceId,
  onStudioContextChange,
  onFocusCopilot,
  onStartGiaGuided,
  onStudioModeChange,
}: {
  workspaceId: Id<"workspaces">;
  onStudioContextChange?: (summary: string | undefined) => void;
  onFocusCopilot?: (prompt?: string) => void;
  onStartGiaGuided?: (prompt: string) => void;
  onStudioModeChange?: (inStudio: boolean) => void;
}) {
  const forms = useQuery(api.crm_intake.listLeadForms, { workspaceId });
  const pipelines = useQuery(api.crm.listPipelines, { workspaceId });
  const membersData = useQuery(api.members.list, { workspaceId });
  const channelsData = useQuery(api.channels.listWorkspaceChannels, {
    workspaceId,
  });
  const whatsappChannels = useMemo(
    () => channelsData?.channels ?? [],
    [channelsData],
  );

  const upsertLeadForm = useMutation(api.crm_intake.upsertLeadForm);
  const deleteLeadForm = useMutation(api.crm_intake.deleteLeadForm);
  const bridge = useOptionalWorkspaceEditorBridge();
  const [searchParams, setSearchParams] = useSearchParams();
  const slotHandoff = useCampaignSlotHandoff(workspaceId);

  const urlFormId = searchParams.get("form");
  const urlView = searchParams.get("view");
  const suppressUrlRestoreRef = useRef<string | null>(null);

  const [studioView, setStudioView] = useState<FormStudioView>(() => {
    if (urlView === "submissions") return "analytics";
    if (urlFormId) return "builder";
    return "hub";
  });
  const [analyticsFormFilter, setAnalyticsFormFilter] = useState<string>(
    urlFormId ?? "all",
  );
  const [inspectorTab, setInspectorTab] = useState<FormInspectorTab>("content");
  const [viewport, setViewport] = useState<FormViewport>("desktop");

  const [selectedFormId, setSelectedFormId] = useState<string | null>(urlFormId);
  const [draft, setDraft] = useState<LeadFormDraftState | null>(null);
  const [undoStack, setUndoStack] = useState<LeadFormDraftState[]>([]);
  const [redoStack, setRedoStack] = useState<LeadFormDraftState[]>([]);
  const [dirty, setDirty] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);

  const [expandedFieldId, setExpandedFieldId] = useState<string | null>(null);
  const [previewValues, setPreviewValues] = useState<Record<string, string>>({});
  const [previewConsent, setPreviewConsent] = useState<PreviewConsentState>({
    serviceAccepted: false,
    marketingAccepted: false,
    crossBorderAccepted: false,
  });
  const [previewSubmitNote, setPreviewSubmitNote] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [trackingOpen, setTrackingOpen] = useState(false);
  const [editDirectly, setEditDirectly] = useState(true);
  const [selectedCanvasId, setSelectedCanvasId] = useState<string | null>(null);
  const [pendingLeaveAction, setPendingLeaveAction] = useState<{
    label: string;
    run: () => void;
  } | null>(null);
  const focusSnapshotRef = useRef<{
    json: string;
    state: LeadFormDraftState;
  } | null>(null);

  const runWithDirtyCheck = (label: string, run: () => void) => {
    if (dirty) {
      setPendingLeaveAction({ label, run });
      return;
    }
    run();
  };

  const syncFormsUrl = useCallback(
    (next: { view?: FormStudioView; formId?: string | null }) => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          params.set("tab", "forms");
          if (next.view === "analytics") {
            params.set("view", "submissions");
            if (next.formId) {
              params.set("form", next.formId);
            } else {
              params.delete("form");
            }
          } else if (next.view === "builder") {
            params.delete("view");
            if (next.formId) {
              params.set("form", next.formId);
            } else {
              params.delete("form");
            }
          } else {
            params.delete("view");
            params.delete("form");
          }
          return params;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  // Restore saved form from URL (?tab=forms&form=<id>) or recover cleanly if deleted/missing
  useEffect(() => {
    if (forms === undefined || pipelines === undefined) return;
    if (urlView === "submissions") {
      queueMicrotask(() => {
        setStudioView("analytics");
        setAnalyticsFormFilter(urlFormId ?? "all");
      });
      return;
    }
    if (!urlFormId) {
      suppressUrlRestoreRef.current = null;
      return;
    }
    if (suppressUrlRestoreRef.current === urlFormId) return;
    if (dirty) return;
    const found = forms.find((f) => f._id === urlFormId);
    if (!found) {
      queueMicrotask(() => {
        setSelectedFormId(null);
      setInspectorTab("content");
        setDraft(null);
        setStudioView("hub");
        syncFormsUrl({ view: "hub", formId: null });
      });
      return;
    }
    if (draft?.formId !== found._id || studioView !== "builder") {
      queueMicrotask(() => {
        setSelectedFormId(found._id);
        setDraft(docToDraft(found, pipelines));
        setUndoStack([]);
        setRedoStack([]);
        setPreviewValues({});
        setPreviewSubmitNote(null);
        setStudioView("builder");
      });
    }
  }, [forms, pipelines, urlFormId, urlView, draft?.formId, studioView, dirty, syncFormsUrl]);

  const draftRef = useRef(draft);
  const pipelinesRef = useRef(pipelines);
  const slotHandoffRef = useRef(slotHandoff);
  const dirtyRef = useRef(dirty);
  const savingRef = useRef(saving);
  const undoStackRef = useRef(undoStack);
  const redoStackRef = useRef(redoStack);
  useEffect(() => {
    draftRef.current = draft;
    pipelinesRef.current = pipelines;
    slotHandoffRef.current = slotHandoff;
    dirtyRef.current = dirty;
    savingRef.current = saving;
    undoStackRef.current = undoStack;
    redoStackRef.current = redoStack;
  });

  useEffect(() => {
    onStudioModeChange?.(studioView === "builder");
  }, [studioView, onStudioModeChange]);

  useEffect(() => {
    return () => onStudioModeChange?.(false);
  }, [onStudioModeChange]);

  const commitDraftChange = useCallback(
    (
      updater: (prev: LeadFormDraftState) => LeadFormDraftState,
      notice?: string,
    ) => {
      setDraft((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        setUndoStack((u) => [...u.slice(-29), prev]);
        setRedoStack([]);
        setDirty(true);
        if (notice !== undefined) setAiNotice(notice);
        return next;
      });
    },
    [],
  );

  const handleSelectSavedForm = (formId: Id<"crmLeadForms">) => {
    const found = forms?.find((f) => f._id === formId);
    if (!found) return;
    setSelectedFormId(found._id);
    setDraft(docToDraft(found, pipelines));
    setUndoStack([]);
    setRedoStack([]);
    setDirty(false);
    setAiNotice(null);
    setPreviewValues({});
    setPreviewSubmitNote(null);
    setInspectorTab("content");
    setExpandedFieldId(null);
    setAnalyticsFormFilter(found._id);
    setStudioView("builder");
    syncFormsUrl({ view: "builder", formId: found._id });
  };

  const handleApplyTemplate = (next: LeadFormDraftState, label: string) => {
    const prefilledDraft: LeadFormDraftState =
      !next.formId && slotHandoff.hasSlotHandoff && slotHandoff.draftTitle
        ? {
            ...next,
            name: slotHandoff.draftTitle,
            slug: slugifyFormName(slotHandoff.draftTitle) || next.slug,
          }
        : next;
    const apply = () => {
      setSelectedFormId(null);
      setInspectorTab("content");
      setDraft(prefilledDraft);
      setUndoStack([]);
      setRedoStack([]);
      setDirty(true);
      setAiNotice(
        `Loaded "${label}" template — customize or chat with AI on the right.`,
      );
      setPreviewValues({});
      setPreviewSubmitNote(null);
      setExpandedFieldId(prefilledDraft.fields[0]?.id ?? null);
      setTemplatesOpen(false);
      setStudioView("builder");
      syncFormsUrl({ view: "builder", formId: null });
    };
    if (studioView === "builder" && dirty) {
      setTemplatesOpen(false);
      runWithDirtyCheck(`Load "${label}" template`, apply);
      return;
    }
    apply();
  };

  const handleLaunchQuickTemplate = (template: FormTemplateDefinition) => {
    handleApplyTemplate(template.buildDraft(pipelines), template.name);
  };

  const handleOpenHub = useCallback(() => {
    if (urlFormId) {
      suppressUrlRestoreRef.current = urlFormId;
    }
    setStudioView("hub");
    setAiNotice(null);
    setSelectedCanvasId(null);
    syncFormsUrl({ view: "hub", formId: null });
  }, [urlFormId, syncFormsUrl]);

  const handleOpenSubmissions = (formId?: Id<"crmLeadForms">) => {
    const targetFilter = formId ?? draft?.formId ?? "all";
    setAnalyticsFormFilter(targetFilter);
    setStudioView("analytics");
    syncFormsUrl({
      view: "analytics",
      formId: targetFilter === "all" ? null : targetFilter,
    });
  };

  const handleUndo = useCallback(() => {
    const currentStack = undoStackRef.current;
    const currentDraft = draftRef.current;
    if (currentStack.length === 0 || !currentDraft) return;
    const previous = currentStack[currentStack.length - 1]!;
    const nextStack = currentStack.slice(0, -1);
    undoStackRef.current = nextStack;
    setUndoStack(nextStack);
    setRedoStack((r) => {
      const nextRedo = [...r, currentDraft];
      redoStackRef.current = nextRedo;
      return nextRedo;
    });
    setDraft(previous);
    setDirty(true);
    setPreviewSubmitNote(null);
  }, []);

  const handleRedo = useCallback(() => {
    const currentRedo = redoStackRef.current;
    const currentDraft = draftRef.current;
    if (currentRedo.length === 0 || !currentDraft) return;
    const next = currentRedo[currentRedo.length - 1]!;
    const nextRedo = currentRedo.slice(0, -1);
    redoStackRef.current = nextRedo;
    setRedoStack(nextRedo);
    setUndoStack((u) => {
      const nextUndo = [...u, currentDraft];
      undoStackRef.current = nextUndo;
      return nextUndo;
    });
    setDraft(next);
    setDirty(true);
    setPreviewSubmitNote(null);
  }, []);

  // Global Ctrl+Z / Ctrl+Y undo/redo inside the Form Builder (skips active text inputs)
  useEffect(() => {
    if (studioView !== "builder" || !draft) return;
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
  }, [studioView, draft, handleUndo, handleRedo]);

  // Register Center-Pane Build Control target for the Unified Multi-Agent Chat
  useEffect(() => {
    if (!bridge) return;
    return bridge.registerBuildTarget({
      id: `crm-forms-${workspaceId}`,
      tab: "crm-forms",
      label: "CRM Forms & Quote Studio",
      applyPatch: (rawPatch: Record<string, unknown>) => {
        const patch = rawPatch as CrmFormPatchPayload;
        const starter = createStarterDraft(
          patch.design?.mode === "quote_calculator"
            ? "quote_calculator"
            : "form",
          pipelinesRef.current,
        );
        const handoff = slotHandoffRef.current;
        const before =
          draftRef.current ??
          (handoff.hasSlotHandoff && handoff.draftTitle
            ? {
                ...starter,
                name: handoff.draftTitle,
                slug: slugifyFormName(handoff.draftTitle) || starter.slug,
              }
            : starter);
        const after = applyPatchToDraft(before, patch);
        setDraft(after);
        setStudioView("builder");
        setUndoStack((u) => [...u.slice(-29), before]);
        setRedoStack([]);
        setDirty(true);
        setPreviewSubmitNote(null);
        setAiNotice(patch.summary || "AI updated your Form Studio preview.");
        toast.success("Updated Form Studio from AI Team Chat");
        return () => {
          setDraft(before);
          setDirty(true);
        };
      },
    });
  }, [bridge, workspaceId]);

  const activePipeline = useMemo(
    () =>
      pipelines?.find((p) => p._id === draft?.pipelineId) ??
      pipelines?.[0] ??
      null,
    [pipelines, draft?.pipelineId],
  );

  const activeStage = useMemo(
    () =>
      activePipeline?.stages.find((s) => s.id === draft?.stageId) ??
      activePipeline?.stages[0] ??
      null,
    [activePipeline, draft?.stageId],
  );

  const channelPhoneMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const ch of whatsappChannels) {
      const digits = ch.phoneNumber?.replace(/\D/g, "") ?? "";
      if (digits) map.set(ch._id, digits);
    }
    return map;
  }, [whatsappChannels]);

  const availableAgents: AvailableFormAgent[] = useMemo(() => {
    return (membersData?.members ?? [])
      .filter((m) => (m.phoneNumber?.replace(/\D/g, "").length ?? 0) >= 6)
      .map((m) => ({
        userId: m.userId as Id<"users">,
        name: m.name || m.email || "Agent",
        phone: m.phoneNumber!.replace(/\D/g, ""),
      }));
  }, [membersData]);

  // Sync live Form Studio context up to GrowthCrmPage -> Unified Multi-Agent Right Pane
  useEffect(() => {
    if (!onStudioContextChange) return;
    if (studioView === "hub" || (studioView === "builder" && !draft)) {
      const liveCount = forms?.filter((f) => f.status === "active").length ?? 0;
      onStudioContextChange(
        `Active Screen: Lead Forms & Quote Calculators Hub (${forms?.length ?? 0} saved forms, ${liveCount} live). Supports multi-step forms, checkbox multi-select, quote pricing, and custom HTML/CSS via design_crm_form.`,
      );
      return;
    }
    if (studioView === "analytics") {
      onStudioContextChange(
        `Active Screen: Form Submissions (${forms?.length ?? 0} saved forms).`,
      );
      return;
    }
    if (!draft) return;
    onStudioContextChange(
      buildStudioContextSummary(
        draft,
        dirty,
        forms?.length ?? 0,
        activePipeline?.name,
        activeStage?.name,
      ),
    );
  }, [
    onStudioContextChange,
    studioView,
    draft,
    dirty,
    forms,
    activePipeline?.name,
    activeStage?.name,
  ]);

  const handleSave = async (
    statusOverride?: "active" | "paused",
    options?: { silent?: boolean },
  ) => {
    const silent = Boolean(options?.silent);
    const currentDraft = draftRef.current;
    if (!currentDraft) return;
    const resolvedPipeline =
      pipelinesRef.current?.find((p) => p._id === currentDraft.pipelineId) ??
      pipelinesRef.current?.[0] ??
      activePipeline;
    const resolvedStage =
      resolvedPipeline?.stages.find((s) => s.id === currentDraft.stageId) ??
      resolvedPipeline?.stages[0] ??
      activeStage;
    const pipelineId = (currentDraft.pipelineId ||
      resolvedPipeline?._id ||
      "") as Id<"crmPipelines">;
    const stageId = currentDraft.stageId || resolvedStage?.id || "";
    if (!pipelineId || !stageId) {
      if (!silent) {
        toast.error("Please select a Pipeline & Stage in the Where Leads Go step");
        setInspectorTab("routing");
      }
      return;
    }
    if (
      currentDraft.assigneeMode === "rotator" &&
      currentDraft.operators.length === 0
    ) {
      if (!silent) {
        toast.error("Select at least one agent for the Agent Rotator");
        setInspectorTab("routing");
      }
      return;
    }

    const sentJson = JSON.stringify(currentDraft);
    setSaving(true);
    try {
      const wasCreating = !currentDraft.formId;
      const nextStatus = statusOverride ?? currentDraft.status;
      const savedId = await upsertLeadForm(
        buildUpsertLeadFormArgs({
          workspaceId,
          draft: currentDraft,
          pipelineId,
          stageId,
          nextStatus,
        }),
      );

      setSelectedFormId(savedId);
      setAnalyticsFormFilter(savedId);
      syncFormsUrl({ view: "builder", formId: savedId });
      const stillMatchesSent = JSON.stringify(draftRef.current) === sentJson;
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              formId: savedId,
              status: stillMatchesSent ? nextStatus : prev.status,
              tracking: {
                ...prev.tracking,
                hasMetaAccessToken:
                  prev.tracking.hasMetaAccessToken ||
                  Boolean(prev.tracking.metaAccessToken.trim()),
                metaAccessToken: stillMatchesSent
                  ? ""
                  : prev.tracking.metaAccessToken,
              },
            }
          : prev,
      );
      if (stillMatchesSent) {
        setDirty(false);
        setAiNotice(null);
      }
      if (!silent) {
        toast.success(
          wasCreating
            ? `Created "${currentDraft.name}" at /f/${currentDraft.slug}`
            : `Saved "${currentDraft.name}" — live at /f/${currentDraft.slug}`,
        );
      }
      if (wasCreating && slotHandoff.hasSlotHandoff) {
        await slotHandoff.attachCreatedAsset({
          assetKind: "lead_form",
          assetId: savedId,
          assetTitle: currentDraft.name.trim() || "Lead Form",
          assetSlug: currentDraft.slug,
          isLive: nextStatus === "active",
          urlParamKey: "form",
        });
      }
    } catch (err) {
      if (!silent) {
        toast.error(getErrorMessage(err, "Could not save form"));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRef = useRef(handleSave);
  useEffect(() => {
    handleSaveRef.current = handleSave;
  });

  const handleEditorFocusCapture = (e: React.FocusEvent<HTMLElement>) => {
    const target = e.target;
    if (
      !draftRef.current ||
      !(
        (target instanceof HTMLInputElement &&
          target.type !== "file" &&
          target.type !== "checkbox" &&
          target.type !== "radio") ||
        target instanceof HTMLTextAreaElement
      )
    ) {
      return;
    }
    focusSnapshotRef.current = {
      json: JSON.stringify(draftRef.current),
      state: draftRef.current,
    };
  };

  const handleEditorBlurCapture = (e: React.FocusEvent<HTMLElement>) => {
    const target = e.target;
    if (
      !(
        (target instanceof HTMLInputElement &&
          target.type !== "file" &&
          target.type !== "checkbox" &&
          target.type !== "radio") ||
        target instanceof HTMLTextAreaElement
      )
    ) {
      return;
    }

    const related = e.relatedTarget;
    const skipBlurSave =
      related instanceof HTMLElement &&
      Boolean(related.closest("[data-skip-blur-save]"));

    const captured = focusSnapshotRef.current;
    focusSnapshotRef.current = null;
    if (
      captured &&
      draftRef.current &&
      captured.json !== JSON.stringify(draftRef.current)
    ) {
      setUndoStack((u) => [...u.slice(-29), captured.state]);
      setRedoStack([]);
    }

    if (skipBlurSave) return;

    window.setTimeout(() => {
      if (
        draftRef.current?.formId &&
        dirtyRef.current &&
        !savingRef.current
      ) {
        void handleSaveRef.current(undefined, { silent: true });
      }
    }, 0);
  };

  const handleRenameInline = (nextName: string) => {
    setDirty(true);
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            name: nextName,
            slug: prev.formId
              ? prev.slug
              : slugifyFormName(nextName) || prev.slug,
          }
        : prev,
    );
  };

  const handleToggleStatus = (checked: boolean) => {
    if (!draft) return;
    const nextStatus = checked ? "active" : "paused";
    if (!dirty && draft.formId) {
      void handleSave(nextStatus);
    } else {
      commitDraftChange((prev) => ({ ...prev, status: nextStatus }));
    }
  };

  const handleDelete = async () => {
    if (!draft?.formId) {
      setDraft(null);
      setDirty(false);
      setAiNotice(null);
      setSelectedFormId(null);
      setInspectorTab("content");
      handleOpenHub();
      return;
    }
    try {
      await deleteLeadForm({ workspaceId, formId: draft.formId });
      toast.success("Form deleted");
      setDraft(null);
      setDirty(false);
      setAiNotice(null);
      setSelectedFormId(null);
      setInspectorTab("content");
      handleOpenHub();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to delete form"));
    }
  };

  const handlePreviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    const quote = calculateFormQuote(
      { fields: draft.fields, design: draft.design },
      previewValues,
    );
    const estimateText = formatQuoteEstimateText(quote);
    setPreviewSubmitNote(
      quote.enabled && estimateText
        ? `Preview tested — calculated quote: ${estimateText}. (Live submissions go to "${activePipeline?.name ?? "Pipeline"} / ${activeStage?.name ?? "Stage"}")`
        : `Preview tested — submission will route to "${activePipeline?.name ?? "Pipeline"} / ${activeStage?.name ?? "Stage"}".`,
    );
  };

  const handleCopyLink = async () => {
    if (!draft?.slug) return;
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/f/${draft.slug}`,
      );
      toast.success("Public form URL copied");
    } catch {
      toast.error("Could not copy URL");
    }
  };

  const updateFieldAt = (index: number, patch: Partial<CrmFormFieldSpec>) => {
    commitDraftChange((prev) => ({
      ...prev,
      fields: prev.fields.map((f, i) => (i === index ? { ...f, ...patch } : f)),
    }));
  };

  const moveFieldAt = (index: number, dir: -1 | 1) => {
    const targetIdx = index + dir;
    commitDraftChange((prev) => {
      if (targetIdx < 0 || targetIdx >= prev.fields.length) return prev;
      const next = [...prev.fields];
      const [item] = next.splice(index, 1);
      next.splice(targetIdx, 0, item!);
      return { ...prev, fields: next };
    });
  };

  const removeFieldAt = (index: number) => {
    commitDraftChange((prev) => ({
      ...prev,
      fields: prev.fields.filter((_, i) => i !== index),
    }));
  };

  const updateFieldById = (
    fieldId: string,
    patch: Partial<CrmFormFieldSpec>,
  ) => {
    commitDraftChange((prev) => ({
      ...prev,
      fields: prev.fields.map((f) =>
        f.id === fieldId ? { ...f, ...patch } : f,
      ),
    }));
  };

  const moveFieldById = (fieldId: string, dir: -1 | 1) => {
    commitDraftChange((prev) => {
      const idx = prev.fields.findIndex((f) => f.id === fieldId);
      const targetIdx = idx + dir;
      if (idx < 0 || targetIdx < 0 || targetIdx >= prev.fields.length) {
        return prev;
      }
      const next = [...prev.fields];
      const [item] = next.splice(idx, 1);
      next.splice(targetIdx, 0, item!);
      return { ...prev, fields: next };
    });
  };

  const duplicateFieldById = (fieldId: string) => {
    const newId = `field_${Date.now().toString(36).slice(-4)}`;
    commitDraftChange((prev) => {
      const idx = prev.fields.findIndex((f) => f.id === fieldId);
      if (idx < 0) return prev;
      const orig = prev.fields[idx]!;
      const copy: CrmFormFieldSpec = {
        ...orig,
        id: newId,
        label: `${orig.label} (Copy)`,
      };
      const next = [...prev.fields];
      next.splice(idx + 1, 0, copy);
      return { ...prev, fields: next };
    });
    setSelectedCanvasId(newId);
    setExpandedFieldId(newId);
  };

  const removeFieldById = (fieldId: string) => {
    commitDraftChange((prev) => ({
      ...prev,
      fields: prev.fields.filter((f) => f.id !== fieldId),
    }));
    setSelectedCanvasId((cur) => (cur === fieldId ? null : cur));
  };

  const addNewField = () => {
    if (!draft || draft.fields.length >= 30) return;
    const id = `field_${Date.now().toString(36).slice(-4)}`;
    commitDraftChange((prev) => ({
      ...prev,
      fields: [
        ...prev.fields,
        {
          id,
          label: `Question ${prev.fields.length + 1}`,
          type: "text",
          required: false,
          placeholder: "Enter response...",
          mapTo: "none",
        },
      ],
    }));
    setExpandedFieldId(id);
  };

  const toggleAgentInRotator = (agent: AvailableFormAgent) => {
    if (!draft) return;
    const exists = draft.operators.some((op) => op.userId === agent.userId);
    if (exists) {
      commitDraftChange((prev) => ({
        ...prev,
        operators: prev.operators.filter((op) => op.userId !== agent.userId),
      }));
    } else {
      const nextOp: FormOperatorDraft = {
        id: `op_${agent.userId}`,
        userId: agent.userId,
        name: agent.name,
        phone: agent.phone,
        active: true,
        weight: 1,
      };
      commitDraftChange((prev) => ({
        ...prev,
        operators: [...prev.operators, nextOp],
      }));
    }
  };

  const stepGroups = useMemo(() => {
    if (!draft) return [];
    return computeFormSteps(draft.fields, draft.design.formLayout);
  }, [draft]);

  const activeLeadsCount =
    draft?.formId && forms
      ? forms.find((f) => f._id === draft.formId)?.submissionsCount
      : undefined;

  const activeStepTab = inspectorTab === "tracking" ? "embed" : inspectorTab;
  const surfaceToneLabel =
    draft?.design.surfaceTone === "dark"
      ? "Dark"
      : draft?.design.surfaceTone === "warm"
        ? "Warm"
        : "Light";
  const afterActionLabel =
    draft?.afterSubmitAction === "redirect"
      ? "Redirect"
      : draft?.afterSubmitAction === "whatsapp"
        ? "WhatsApp"
        : "Message";

  if (forms === undefined || pipelines === undefined) {
    return (
      <div className="flex h-full items-center justify-center py-16">
        <Spinner className="size-6 text-primary" />
      </div>
    );
  }

  return (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-background">
      {studioView === "hub" ? (
        <FormsHubView
          forms={forms}
          onOpenAnalytics={() => handleOpenSubmissions()}
          onOpenFormSubmissions={(formId) => handleOpenSubmissions(formId)}
          onOpenTemplates={() => setTemplatesOpen(true)}
          onCreateStarter={(mode) =>
            handleApplyTemplate(
              createStarterDraft(mode, pipelines),
              mode === "quote_calculator" ? "Quote Calculator" : "Blank Form",
            )
          }
          onApplyTemplate={handleLaunchQuickTemplate}
          onEditForm={(formId) => handleSelectSavedForm(formId)}
          onDeleteForm={async (formId) => {
            await deleteLeadForm({ workspaceId, formId });
            if (selectedFormId === formId) {
              setSelectedFormId(null);
      setInspectorTab("content");
              setDraft(null);
              syncFormsUrl({ view: "hub", formId: null });
            }
            toast.success("Form deleted");
          }}
          onAskGia={(prompt: string, starterMode?: "form" | "quote_calculator") => {
            const inferredMode: "form" | "quote_calculator" =
              starterMode ??
              (/\b(quote|calculator|estimate|price)\b/i.test(prompt)
                ? "quote_calculator"
                : "form");
            handleApplyTemplate(
              createStarterDraft(inferredMode, pipelines),
              inferredMode === "quote_calculator"
                ? "Quote Calculator"
                : "Blank Form",
            );
            window.requestAnimationFrame(() => {
              if (onStartGiaGuided) {
                onStartGiaGuided(prompt);
              } else {
                onFocusCopilot?.(prompt);
              }
            });
          }}
        />
      ) : (
        <>
          <FormStudioToolbar
            draft={draft}
            leadsCount={activeLeadsCount}
            studioView={studioView}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            aiNotice={aiNotice}
            dirty={dirty}
            saving={saving}
            onBack={() =>
              studioView === "builder"
                ? runWithDirtyCheck("Back to Forms", handleOpenHub)
                : handleOpenHub()
            }
            onRename={handleRenameInline}
            onOpenTemplates={() => setTemplatesOpen(true)}
            onCreateBlankForm={() =>
              runWithDirtyCheck("Create blank form", () =>
                handleApplyTemplate(
                  createStarterDraft("form", pipelines),
                  "Blank Form",
                ),
              )
            }
            onChangeStudioView={(view) => {
              if (view === "analytics") {
                handleOpenSubmissions(draft?.formId);
              } else {
                setStudioView("builder");
                syncFormsUrl({ view: "builder", formId: draft?.formId ?? null });
              }
            }}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onFocusCopilot={onFocusCopilot}
            onToggleStatus={handleToggleStatus}
            onSave={() => void handleSave()}
            onCopyLink={() => void handleCopyLink()}
            onRequestDelete={() => setDeleteOpen(true)}
          />

          {/* Main Content Area */}
          {studioView === "analytics" ? (
            <div className="min-h-0 flex-1 overflow-hidden">
              <FormAnalyticsView
                workspaceId={workspaceId}
                forms={forms}
                initialFormId={
                  analyticsFormFilter !== "all"
                    ? (analyticsFormFilter as Id<"crmLeadForms">)
                    : undefined
                }
              />
            </div>
          ) : !draft ? (
            <div className="flex flex-1 items-center justify-center p-6">
              <Spinner className="size-5 text-primary" />
            </div>
          ) : (
            /* Calm Two-Column Builder: Left Rail (Name + 4 Steps + Preview) | Right Calm Canvas */
            <div
              onFocusCapture={handleEditorFocusCapture}
              onBlurCapture={handleEditorBlurCapture}
              className="flex min-h-0 flex-1 flex-col @[480px]:flex-row"
            >
              {/* Left Rail */}
              <aside
                aria-label="Form editor navigation and preview"
                className="flex max-h-72 w-full shrink-0 flex-col gap-2 overflow-y-auto border-b bg-muted/15 p-3 @[480px]:max-h-none @[480px]:w-[308px] @[680px]:w-[336px] @[880px]:w-[352px] @[480px]:border-r @[480px]:border-b-0"
              >
                {/* Pinned Form Name Card */}
                <div className="space-y-1 rounded-xl border border-border/60 bg-card/60 p-2.5">
                  <div className="flex min-w-0 items-center gap-x-1.5 px-1 text-[10.5px] whitespace-nowrap text-muted-foreground">
                    <span className="inline-flex shrink-0 items-center gap-1">
                      <span
                        className={cn(
                          "size-1.5 rounded-full",
                          draft.status === "active"
                            ? "bg-emerald-500"
                            : "bg-amber-500",
                        )}
                      />
                      <span>
                        {draft.status === "active" ? "Live" : "Paused"}
                      </span>
                    </span>
                    <span aria-hidden="true" className="shrink-0">·</span>
                    <button
                      type="button"
                      onClick={() => void handleCopyLink()}
                      title="Click to copy public form link"
                      className="inline-flex min-w-0 flex-1 cursor-pointer items-center gap-1 font-mono transition-colors hover:text-foreground"
                    >
                      <span className="truncate">/f/{draft.slug}</span>
                      <Copy className="size-2.5 shrink-0 opacity-70" />
                    </button>
                    {draft.formId && typeof activeLeadsCount === "number" && (
                      <>
                        <span aria-hidden="true" className="shrink-0">·</span>
                        <span
                          className="inline-flex shrink-0 items-center gap-0.5 tabular-nums"
                          title={`${activeLeadsCount} ${activeLeadsCount === 1 ? "lead" : "leads"}`}
                        >
                          <Users className="size-2.5" />
                          {activeLeadsCount}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="group relative flex items-center">
                    <Input
                      id="lead-form-name"
                      value={draft.name}
                      maxLength={120}
                      onChange={(e) => handleRenameInline(e.target.value)}
                      placeholder="Form name (e.g. Quote Request)"
                      aria-label="Form name"
                      className="h-auto rounded-lg border-transparent bg-transparent px-1.5 py-1 pr-6 text-sm font-semibold tracking-tight text-foreground shadow-none transition-colors hover:bg-muted/40 focus-visible:border-border/70 focus-visible:bg-background focus-visible:ring-0"
                    />
                    <Pencil className="pointer-events-none absolute right-1.5 size-3 text-muted-foreground/60 opacity-0 transition-opacity group-focus-within:opacity-0 group-hover:opacity-100" />
                  </div>
                </div>

                {/* 4 Calm Step Cards */}
                <div className="space-y-1.5 border-t border-border/60 pt-2.5">
                  {(
                    [
                      {
                        id: "content" as const,
                        icon: FileText,
                        title: INSPECTOR_TAB_LABELS.content,
                        subtitle: `${draft.fields.length} ${draft.fields.length === 1 ? "question" : "questions"} · ${draft.design.formLayout === "multi_step" ? "Multi-step" : "Single"}`,
                      },
                      {
                        id: "design" as const,
                        icon: Palette,
                        title: INSPECTOR_TAB_LABELS.design,
                        subtitle: `${draft.design.mode === "quote_calculator" ? "Quote Calc" : "Lead Form"} · ${surfaceToneLabel}`,
                      },
                      {
                        id: "routing" as const,
                        icon: Route,
                        title: INSPECTOR_TAB_LABELS.routing,
                        subtitle: `${activePipeline?.name || "Pipeline"} · ${afterActionLabel}`,
                      },
                      {
                        id: "embed" as const,
                        icon: Code2,
                        title: INSPECTOR_TAB_LABELS.embed,
                        subtitle: "Link, embed & tracking",
                      },
                    ] as const
                  ).map(({ id, icon: StepIcon, title, subtitle }) => {
                    const active = activeStepTab === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-current={active ? "page" : undefined}
                        onClick={() => setInspectorTab(id)}
                        className={cn(
                          "flex w-full min-w-0 cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                          active
                            ? "border-primary/50 bg-primary/10 text-foreground shadow-[inset_2.5px_0_0_var(--primary)] ring-1 ring-primary/15"
                            : "border-border/40 bg-card/50 text-foreground/90 hover:bg-accent/50",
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
                          <p className="truncate text-xs font-semibold text-foreground">
                            {title}
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {subtitle}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Compact Left-Rail Live Preview + Expand Dialog */}
                <UnifiedFormPreview
                  draft={draft}
                  stepGroups={stepGroups}
                  isSaved={Boolean(draft.formId)}
                  isDirty={dirty}
                  viewport={viewport}
                  onChangeViewport={setViewport}
                  aiNotice={aiNotice}
                  canUndo={undoStack.length > 0}
                  saving={saving}
                  editDirectly={editDirectly}
                  selectedCanvasId={selectedCanvasId}
                  previewValues={previewValues}
                  previewConsent={previewConsent}
                  previewSubmitNote={previewSubmitNote}
                  onUndo={handleUndo}
                  onSave={() => void handleSave()}
                  onSetEditDirectly={setEditDirectly}
                  onSelectCanvasElement={(id) => {
                    setSelectedCanvasId(id);
                    if (id && draft.fields.some((f) => f.id === id)) {
                      setExpandedFieldId(id);
                    }
                  }}
                  onChangePreviewValue={(fid, next) => {
                    setPreviewSubmitNote(null);
                    setPreviewValues((prev) => ({ ...prev, [fid]: next }));
                  }}
                  onChangePreviewConsent={setPreviewConsent}
                  onPreviewSubmit={handlePreviewSubmit}
                  onCommitDraftChange={commitDraftChange}
                  onUpdateFieldById={updateFieldById}
                  onMoveFieldById={moveFieldById}
                  onDuplicateFieldById={duplicateFieldById}
                  onRemoveFieldById={removeFieldById}
                  onAddNewField={addNewField}
                />
              </aside>

              {/* Right Calm Canvas */}
              <main className="@container min-w-0 flex-1 overflow-y-auto bg-background p-4 sm:p-6">
                <div className="mx-auto max-w-2xl min-w-0 space-y-5">
                  {activeStepTab === "content" && (
                    <FormContentInspector
                      draft={draft}
                      stepGroups={stepGroups}
                      expandedFieldId={expandedFieldId}
                      onSetExpandedFieldId={setExpandedFieldId}
                      onCommitDraftChange={commitDraftChange}
                      onAddNewField={addNewField}
                      onMoveFieldAt={moveFieldAt}
                      onRemoveFieldAt={removeFieldAt}
                      onUpdateFieldAt={updateFieldAt}
                    />
                  )}

                  {activeStepTab === "design" && (
                    <FormDesignInspector
                      draft={draft}
                      onCommitDraftChange={commitDraftChange}
                    />
                  )}

                  {activeStepTab === "routing" && (
                    <FormRoutingInspector
                      draft={draft}
                      pipelines={pipelines}
                      activePipeline={activePipeline}
                      availableAgents={availableAgents}
                      whatsappChannels={whatsappChannels}
                      channelPhoneMap={channelPhoneMap}
                      onCommitDraftChange={commitDraftChange}
                      onToggleAgentInRotator={toggleAgentInRotator}
                    />
                  )}

                  {activeStepTab === "embed" && (
                    <>
                      <UnifiedEmbedPanel
                        mode="form"
                        slug={draft.slug}
                        isSaved={Boolean(draft.formId)}
                        isDirty={dirty}
                        embedMode={draft.embedMode}
                        autoResize={draft.embedAutoResize}
                        onEmbedModeChange={(next) =>
                          commitDraftChange((prev) => ({
                            ...prev,
                            embedMode: next,
                          }))
                        }
                        onAutoResizeChange={(next) =>
                          commitDraftChange((prev) => ({
                            ...prev,
                            embedAutoResize: next,
                          }))
                        }
                      />

                      <div className="rounded-xl border border-border/60 bg-card/40">
                        <button
                          type="button"
                          aria-expanded={trackingOpen}
                          data-skip-blur-save=""
                          onClick={() => setTrackingOpen((v) => !v)}
                          className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-left text-xs font-medium text-foreground transition-colors hover:bg-foreground/[0.03]"
                        >
                          <span className="flex items-center gap-2">
                            <Activity className="size-3.5 text-muted-foreground" />
                            <span>Ad Tracking &amp; Pixels (optional)</span>
                            {draft.tracking.enabled && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 px-1.5 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                                <span className="size-1.5 rounded-full bg-emerald-500" />
                                On
                              </span>
                            )}
                          </span>
                          <ChevronDown
                            className={cn(
                              "size-4 shrink-0 text-muted-foreground transition-transform",
                              trackingOpen && "rotate-180",
                            )}
                          />
                        </button>
                        {trackingOpen && (
                          <div className="border-t border-border/60 p-4">
                            <UnifiedTrackingPanel
                              mode="form"
                              value={draft.tracking}
                              onChange={(updater) =>
                                commitDraftChange((prev) => ({
                                  ...prev,
                                  tracking: updater(prev.tracking),
                                }))
                              }
                            />
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </main>
            </div>
          )}
        </>
      )}

      <FormsDialogs
        pipelines={pipelines}
        draft={draft}
        templatesOpen={templatesOpen}
        onTemplatesOpenChange={setTemplatesOpen}
        onApplyTemplate={handleApplyTemplate}
        deleteOpen={deleteOpen}
        onDeleteOpenChange={setDeleteOpen}
        onConfirmDelete={() => void handleDelete()}
        pendingLeaveOpen={pendingLeaveAction !== null}
        onClosePendingLeave={() => setPendingLeaveAction(null)}
        onConfirmPendingLeave={() => {
          const action = pendingLeaveAction;
          setPendingLeaveAction(null);
          action?.run();
        }}
      />
    </div>
  );
}
