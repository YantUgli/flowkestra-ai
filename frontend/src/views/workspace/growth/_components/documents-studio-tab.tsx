import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  BusinessDocumentPreviewDialog,
  type BusinessDocPreviewData,
} from "@/components/business-document-preview.tsx";
import {
  buildMatchDocumentStylePrompt,
  type ScannedDocumentReference,
} from "@/lib/document-reference-scan.ts";
import {
  buildSampleDocPreviewData,
  type DocStarterPreset,
  type DocTemplateKind,
  type DocumentRenderBrandKit,
} from "@/lib/document-studio-engine.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { useOptionalWorkspaceEditorBridge } from "../../_lib/workspace-editor-bridge-core.ts";
import { DocMatchStyleDialog } from "./document-studio/doc-match-style-dialog.tsx";
import { DocStudioCodeDrawer } from "./document-studio/doc-studio-code-drawer.tsx";
import { DocStudioHeader } from "./document-studio/doc-studio-header.tsx";
import { DocStudioHome } from "./document-studio/doc-studio-home.tsx";
import { DocStudioInspector } from "./document-studio/doc-studio-inspector.tsx";
import { DocStudioPreviewPane } from "./document-studio/doc-studio-preview-pane.tsx";
import {
  applyDocStudioPatchWithDiagnostics,
  buildActiveDocStudioContextSummary,
  buildBlankDocStudioDraft,
  buildDocStudioDraftFromStarter,
  buildDocStudioDraftFromTemplate,
  buildDocumentsHubContextSummary,
  clearDocSessionDraft,
  extractCurrentAccentFromCss,
  hasUnpublishedDocChanges,
  listDocSessionNewDraft,
  loadDocSessionDraft,
  saveDocSessionDraft,
  type DocCanvasMode,
  type DocInspectorTab,
  type DocStudioDraft,
  type DocStudioPatchPayload,
  type DocStudioTemplateRow,
  type DocStudioViewMode,
} from "./document-studio/doc-studio-types.ts";

export type DocumentsStudioTabProps = {
  workspaceId: Id<"workspaces">;
  pendingExternalPatch?: { id: string; patchJson: string } | null;
  onConsumeExternalPatch?: () => void;
  onStudioContextChange?: (summary: string | undefined) => void;
  onStudioModeChange?: (inStudio: boolean) => void;
  onQueuePrompt?: (prompt: string) => void;
  onStartGiaGuided?: (prompt: string) => void;
  onGreetGia?: (subject: string) => void;
  onSendReferenceToGia?: (
    prompt: string,
    imageDataUrl: string,
    opts?: { startNewChat?: boolean },
  ) => void;
};

const EMPTY_BRAND_KIT: DocumentRenderBrandKit = {
  companyName: "Your Company",
  accentColor: "#2563eb",
};

export default function DocumentsStudioTab({
  workspaceId,
  pendingExternalPatch,
  onConsumeExternalPatch,
  onStudioContextChange,
  onStudioModeChange,
  onQueuePrompt,
  onStartGiaGuided,
  onGreetGia,
  onSendReferenceToGia,
}: DocumentsStudioTabProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const bridge = useOptionalWorkspaceEditorBridge();

  const data = useQuery(api.documents.getBrandAndTemplates, { workspaceId });
  const membership = useQuery(api.members.getMyMembership, { workspaceId });
  const isViewer = membership?.role === "viewer";

  const saveDocTemplateDesign = useMutation(
    api.documents.saveDocTemplateDesign,
  );
  const publishDocTemplateDesign = useMutation(
    api.documents.publishDocTemplateDesign,
  );
  const revertDocTemplateToClassic = useMutation(
    api.documents.revertDocTemplateToClassic,
  );
  const duplicateDocTemplate = useMutation(api.documents.duplicateDocTemplate);
  const deleteDocTemplate = useMutation(api.documents.deleteDocTemplate);

  const brandKit = useMemo<DocumentRenderBrandKit>(
    () => data?.brandKit ?? EMPTY_BRAND_KIT,
    [data?.brandKit],
  );
  const templates = useMemo<DocStudioTemplateRow[]>(
    () => (data?.templates ?? []) as DocStudioTemplateRow[],
    [data?.templates],
  );

  const [viewMode, setViewMode] = useState<DocStudioViewMode>("home");
  const [activeDraft, setActiveDraft] = useState<DocStudioDraft | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [printingId] = useState<string | null>(null);
  const [exportPreviewState, setExportPreviewState] = useState<{
    doc: BusinessDocPreviewData;
    brandKit: DocumentRenderBrandKit;
  } | null>(null);
  const [inspectorTab, setInspectorTab] = useState<DocInspectorTab>("design");
  const [canvasMode, setCanvasMode] = useState<DocCanvasMode>("preview");
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [codeDrawerOpen, setCodeDrawerOpen] = useState(false);
  const [matchStyleOpen, setMatchStyleOpen] = useState(false);
  const [matchStyleFromHome, setMatchStyleFromHome] = useState(false);
  const [codeDrawerTab, setCodeDrawerTab] = useState<"html" | "css">("html");
  const [undoStack, setUndoStack] = useState<DocStudioDraft[]>([]);
  const [redoStack, setRedoStack] = useState<DocStudioDraft[]>([]);
  const [aiUndoHighlight, setAiUndoHighlight] = useState(false);
  const [pendingInsertSlot, setPendingInsertSlot] = useState<{
    token: string;
    nonce: number;
  } | null>(null);
  const [sessionRefreshKey, setSessionRefreshKey] = useState(0);

  const htmlTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const activeDraftRef = useRef<DocStudioDraft | null>(activeDraft);
  const dirtyRef = useRef(dirty);
  const viewModeRef = useRef(viewMode);
  const brandKitRef = useRef(brandKit);

  useEffect(() => {
    activeDraftRef.current = activeDraft;
    dirtyRef.current = dirty;
    viewModeRef.current = viewMode;
    brandKitRef.current = brandKit;
  }, [activeDraft, dirty, viewMode, brandKit]);

  const setUrlTemplateParam = useCallback(
    (templateId?: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set("tab", "documents");
          if (templateId) {
            next.set("template", templateId);
          } else {
            next.delete("template");
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  // Sync outer hub tab bar visibility.
  useEffect(() => {
    onStudioModeChange?.(viewMode === "studio");
    return () => {
      onStudioModeChange?.(false);
    };
  }, [viewMode, onStudioModeChange]);

  // Sync live GIA context summary.
  useEffect(() => {
    if (!onStudioContextChange) return;
    if (viewMode === "studio" && activeDraft) {
      onStudioContextChange(
        buildActiveDocStudioContextSummary(activeDraft, brandKit, dirty),
      );
    } else {
      onStudioContextChange(
        buildDocumentsHubContextSummary(templates, brandKit),
      );
    }
  }, [viewMode, activeDraft, brandKit, dirty, templates, onStudioContextChange]);

  useEffect(() => {
    return () => {
      onStudioContextChange?.(undefined);
    };
  }, [onStudioContextChange]);

  // Persist unsaved active draft to sessionStorage so tab switches don't lose work.
  useEffect(() => {
    if (viewMode === "studio" && activeDraft && dirty) {
      saveDocSessionDraft(workspaceId, activeDraft);
    }
  }, [workspaceId, viewMode, activeDraft, dirty]);

  const unsavedNewDraft = useMemo(
    () => (sessionRefreshKey >= 0 ? listDocSessionNewDraft(workspaceId) : null),
    [workspaceId, sessionRefreshKey],
  );

  const openDraftInStudio = useCallback(
    (draft: DocStudioDraft, opts?: { markDirty?: boolean; updateUrl?: boolean }) => {
      setActiveDraft(draft);
      setDirty(Boolean(opts?.markDirty));
      setUndoStack([]);
      setRedoStack([]);
      setAiUndoHighlight(false);
      setInspectorTab("design");
      setViewMode("studio");
      if (opts?.updateUrl !== false) {
        setUrlTemplateParam(draft.templateId);
      }
    },
    [setUrlTemplateParam],
  );

  // Handle ?template=<id> deep link from Company Vault.
  const deepLinkParam = searchParams.get("template");
  const lastOpenedDeepLinkRef = useRef<string | null>(null);
  useEffect(() => {
    if (!deepLinkParam) {
      lastOpenedDeepLinkRef.current = null;
      return;
    }
    if (!data) return;
    if (lastOpenedDeepLinkRef.current === deepLinkParam) return;
    const match = templates.find((t) => t._id === deepLinkParam);
    if (!match) return;

    const stored = loadDocSessionDraft(workspaceId, match._id);
    const timer = window.setTimeout(() => {
      lastOpenedDeepLinkRef.current = deepLinkParam;
      if (stored) {
        openDraftInStudio(stored.draft, { markDirty: true, updateUrl: false });
        toast.info(`Restored your unsaved edits for "${stored.draft.name}"`);
      } else {
        openDraftInStudio(buildDocStudioDraftFromTemplate(match, brandKit), {
          markDirty: false,
          updateUrl: false,
        });
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [deepLinkParam, data, templates, workspaceId, brandKit, openDraftInStudio]);

  const commitDraftChange = useCallback(
    (updater: (prev: DocStudioDraft) => DocStudioDraft) => {
      setActiveDraft((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        if (next === prev) return prev;
        setUndoStack((stack) => [...stack.slice(-24), prev]);
        setRedoStack([]);
        setAiUndoHighlight(false);
        setDirty(true);
        return next;
      });
    },
    [],
  );

  const handleUndo = useCallback(() => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const prev = stack[stack.length - 1]!;
      const rest = stack.slice(0, -1);
      setActiveDraft((curr) => {
        if (curr) setRedoStack((r) => [...r.slice(-24), curr]);
        return prev;
      });
      setDirty(true);
      if (rest.length === 0) setAiUndoHighlight(false);
      return rest;
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((stack) => {
      if (stack.length === 0) return stack;
      const next = stack[stack.length - 1]!;
      setActiveDraft((curr) => {
        if (curr) setUndoStack((u) => [...u.slice(-24), curr]);
        return next;
      });
      setDirty(true);
      return stack.slice(0, -1);
    });
  }, []);

  // Apply AI patch pushed from GIA (`design_document_template`).
  const applyPatchFn = useCallback(
    (rawPatch: Record<string, unknown>) => {
      const patch = rawPatch as DocStudioPatchPayload;
      const prevDraft = activeDraftRef.current;
      const baseDraft =
        viewModeRef.current === "studio" && prevDraft
          ? prevDraft
          : buildBlankDocStudioDraft(brandKitRef.current);
      const result = applyDocStudioPatchWithDiagnostics(
        baseDraft,
        patch,
        brandKitRef.current,
      );
      const nextDraft = result.draft;

      if (!result.changed && result.missedOps.length > 0) {
        toast.warning(
          `GIA's edit didn't match the current draft — nothing was changed (${result.missedOps[0]}).`,
        );
        return () => {};
      }
      if (!result.changed && result.cssWarnings.length > 0) {
        toast.warning(`GIA's tweak may not be visible: ${result.cssWarnings[0]}`);
        return () => {};
      }

      setActiveDraft(nextDraft);
      setViewMode("studio");
      setDirty(true);
      if (prevDraft && viewModeRef.current === "studio") {
        setUndoStack((s) => [...s.slice(-24), prevDraft]);
      }
      setRedoStack([]);
      setAiUndoHighlight(true);

      const undo = () => {
        if (prevDraft && viewModeRef.current === "studio") {
          setActiveDraft(prevDraft);
        } else if (prevDraft) {
          setActiveDraft(prevDraft);
        } else {
          setViewMode("home");
          setActiveDraft(null);
          setDirty(false);
        }
        setAiUndoHighlight(false);
      };

      const hasWarnings =
        result.missedOps.length > 0 || result.cssWarnings.length > 0;
      const baseMsg =
        patch.summary?.trim() ||
        "Updated draft preview — click Save Draft or Publish to Vault when ready.";

      if (hasWarnings) {
        const note = result.cssWarnings[0] ?? result.missedOps[0] ?? "";
        toast.warning(`${baseMsg} (Heads up: ${note})`, {
          action: { label: "Undo", onClick: undo },
        });
      } else if (!result.changed) {
        toast.info("Preview already matches that update — no visible change needed.");
      } else {
        const resetSuffix = result.brandColorReset
          ? " (reset accent color to Brand Kit)"
          : "";
        toast.success(`${baseMsg}${resetSuffix}`, {
          action: { label: "Undo", onClick: undo },
        });
      }

      return undo;
    },
    [],
  );

  // Register live build target with Workspace Editor Bridge.
  useEffect(() => {
    if (!bridge) return;
    return bridge.registerBuildTarget({
      id: `crm-documents-${workspaceId}`,
      tab: "crm-documents",
      label: "Documents Studio",
      applyPatch: applyPatchFn,
    });
  }, [bridge, workspaceId, applyPatchFn]);

  // Consume any staged build patch waiting in the bridge on mount.
  const consumedStagedRef = useRef(false);
  useEffect(() => {
    if (consumedStagedRef.current || !bridge?.consumePendingBuildPatch) return;
    const staged = bridge.consumePendingBuildPatch(workspaceId, "crm-documents");
    if (!staged) return;
    consumedStagedRef.current = true;
    try {
      const parsed = JSON.parse(staged.patchJson) as Record<string, unknown>;
      window.setTimeout(() => applyPatchFn(parsed), 0);
    } catch {
      // Ignore malformed staged patch.
    }
  }, [bridge, workspaceId, applyPatchFn]);

  // Consume external patch prop passed down by the hub page.
  const lastConsumedExtRef = useRef<string | null>(null);
  useEffect(() => {
    if (!pendingExternalPatch) return;
    if (lastConsumedExtRef.current === pendingExternalPatch.id) return;
    lastConsumedExtRef.current = pendingExternalPatch.id;
    onConsumeExternalPatch?.();
    try {
      const parsed = JSON.parse(
        pendingExternalPatch.patchJson,
      ) as Record<string, unknown>;
      window.setTimeout(() => applyPatchFn(parsed), 0);
    } catch {
      // Ignore malformed external patch.
    }
  }, [pendingExternalPatch, onConsumeExternalPatch, applyPatchFn]);

  const handleOpenTemplate = (tpl: DocStudioTemplateRow) => {
    const stored = loadDocSessionDraft(workspaceId, tpl._id);
    if (stored) {
      openDraftInStudio(stored.draft, { markDirty: true });
      toast.info(`Resumed your unsaved edits for "${stored.draft.name}"`);
      return;
    }
    openDraftInStudio(buildDocStudioDraftFromTemplate(tpl, brandKit), {
      markDirty: false,
    });
  };

  const handleStartFromStarter = (preset: DocStarterPreset) => {
    const draft = buildDocStudioDraftFromStarter(preset, brandKit);
    openDraftInStudio(draft, { markDirty: true });
  };

  const handleCreateBlank = () => {
    const draft = buildBlankDocStudioDraft(brandKit);
    setCanvasMode("preview");
    setInspectorOpen(false);
    openDraftInStudio(draft, { markDirty: true });
  };

  const handleResumeUnsavedNew = () => {
    const stored = listDocSessionNewDraft(workspaceId);
    if (!stored) return;
    openDraftInStudio(stored.draft, { markDirty: true });
  };

  const handleDiscardUnsavedNew = () => {
    clearDocSessionDraft(workspaceId, undefined);
    setSessionRefreshKey((k) => k + 1);
    toast.success("Discarded unsaved draft");
  };

  const handleDiscardCurrentDraft = () => {
    if (!activeDraft) return;
    clearDocSessionDraft(workspaceId, activeDraft.templateId);
    setUndoStack([]);
    setRedoStack([]);
    setAiUndoHighlight(false);
    setDirty(false);
    setCodeDrawerOpen(false);
    setViewMode("home");
    setActiveDraft(null);
    setUrlTemplateParam(undefined);
    setSessionRefreshKey((k) => k + 1);
    toast.success("Discarded unsaved changes");
  };

  const handleBack = () => {
    setCodeDrawerOpen(false);
    setViewMode("home");
    setUrlTemplateParam(undefined);
    setSessionRefreshKey((k) => k + 1);
  };

  const handleSaveDraft = async () => {
    if (!activeDraft || isViewer) return;
    if (!activeDraft.designHtml.trim()) {
      toast.info(
        "This sheet is still blank — ask GIA to build, Match a Style, or pick a starter in the Inspector first.",
      );
      return;
    }
    setSaving(true);
    try {
      const prevTemplateId = activeDraft.templateId;
      const res = await saveDocTemplateDesign({
        workspaceId,
        templateId: activeDraft.templateId,
        kind: activeDraft.kind,
        name: activeDraft.name.trim() || "Untitled Template",
        prefix: activeDraft.prefix.trim() || "DOC",
        currency: activeDraft.currency.trim() || "IDR",
        taxRate: activeDraft.taxRate,
        validityDays: activeDraft.validityDays,
        headerTitle: activeDraft.headerTitle,
        introText: activeDraft.introText,
        termsText: activeDraft.termsText,
        footerNote: activeDraft.footerNote,
        coverMessageTemplate: activeDraft.coverMessageTemplate,
        isDefault: activeDraft.isDefault,
        designHtml: activeDraft.designHtml,
        designCss: activeDraft.designCss,
        designGoogleFonts: activeDraft.designGoogleFonts,
        layoutPreset: activeDraft.layoutPreset,
        sampleMergeValues: activeDraft.sampleMergeValues,
      });

      clearDocSessionDraft(workspaceId, prevTemplateId);
      clearDocSessionDraft(workspaceId, res.templateId);
      setActiveDraft((curr) =>
        curr
          ? {
              ...curr,
              templateId: res.templateId,
              designStatus: res.designStatus,
              draftUpdatedAt: res.draftUpdatedAt,
            }
          : curr,
      );
      setDirty(false);
      setAiUndoHighlight(false);
      setUrlTemplateParam(res.templateId);
      setSessionRefreshKey((k) => k + 1);
      toast.success("Saved draft safely in Studio");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save draft"));
    } finally {
      setSaving(false);
    }
  };

  const handlePublishToVault = async () => {
    if (!activeDraft || isViewer) return;
    if (!activeDraft.designHtml.trim()) {
      toast.info(
        "This sheet is still blank — ask GIA to build, Match a Style, or pick a starter in the Inspector first.",
      );
      return;
    }
    setPublishing(true);
    try {
      let targetId = activeDraft.templateId;
      if (!targetId) {
        const saved = await saveDocTemplateDesign({
          workspaceId,
          kind: activeDraft.kind,
          name: activeDraft.name.trim() || "Untitled Template",
          prefix: activeDraft.prefix.trim() || "DOC",
          currency: activeDraft.currency.trim() || "IDR",
          taxRate: activeDraft.taxRate,
          validityDays: activeDraft.validityDays,
          headerTitle: activeDraft.headerTitle,
          introText: activeDraft.introText,
          termsText: activeDraft.termsText,
          footerNote: activeDraft.footerNote,
          coverMessageTemplate: activeDraft.coverMessageTemplate,
          isDefault: activeDraft.isDefault,
          designHtml: activeDraft.designHtml,
          designCss: activeDraft.designCss,
          designGoogleFonts: activeDraft.designGoogleFonts,
          layoutPreset: activeDraft.layoutPreset,
          sampleMergeValues: activeDraft.sampleMergeValues,
        });
        targetId = saved.templateId;
      }

      const published = await publishDocTemplateDesign({
        workspaceId,
        templateId: targetId,
        designHtml: activeDraft.designHtml,
        designCss: activeDraft.designCss,
        designGoogleFonts: activeDraft.designGoogleFonts,
        layoutPreset: activeDraft.layoutPreset,
        sampleMergeValues: activeDraft.sampleMergeValues,
        name: activeDraft.name.trim() || "Untitled Template",
        headerTitle: activeDraft.headerTitle,
        isDefault: activeDraft.isDefault,
      });

      clearDocSessionDraft(workspaceId, activeDraft.templateId);
      clearDocSessionDraft(workspaceId, published.templateId);
      setActiveDraft((curr) =>
        curr
          ? {
              ...curr,
              templateId: published.templateId,
              designStatus: "published",
              publishedHtml: curr.designHtml,
              publishedAt: published.publishedAt,
              publishedBy: published.publishedBy,
              draftUpdatedAt: published.publishedAt,
            }
          : curr,
      );
      setDirty(false);
      setAiUndoHighlight(false);
      setUrlTemplateParam(published.templateId);
      setSessionRefreshKey((k) => k + 1);
      toast.success(
        "Published to Vault — real documents now use this A4 design!",
      );
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not publish template"));
    } finally {
      setPublishing(false);
    }
  };

  const handleRevertToClassic = async () => {
    if (!activeDraft?.templateId || isViewer) return;
    try {
      await revertDocTemplateToClassic({
        workspaceId,
        templateId: activeDraft.templateId,
      });
      setActiveDraft((curr) =>
        curr
          ? {
              ...curr,
              designStatus: curr.designHtml.trim() ? "draft" : "classic",
              publishedHtml: undefined,
              publishedAt: undefined,
              publishedBy: undefined,
            }
          : curr,
      );
      toast.success(
        "Live documents reverted to classic layout. Your visual draft stays saved in Studio.",
      );
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not revert template"));
    }
  };

  const handleDuplicate = async () => {
    if (!activeDraft?.templateId || isViewer) return;
    try {
      const res = await duplicateDocTemplate({
        workspaceId,
        templateId: activeDraft.templateId,
      });
      toast.success("Template duplicated as a draft");
      setUrlTemplateParam(res.templateId);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not duplicate template"));
    }
  };

  const handleDeleteTemplate = async (templateId: Id<"companyDocTemplates">) => {
    if (isViewer) return;
    await deleteDocTemplate({ templateId });
    clearDocSessionDraft(workspaceId, templateId);
    toast.success("Template deleted");
    if (activeDraft?.templateId === templateId) {
      setActiveDraft(null);
      setDirty(false);
      setViewMode("home");
      setUrlTemplateParam(undefined);
    }
  };

  const resolveBrandKitWithCssAccent = (cssText?: string): DocumentRenderBrandKit => {
    if (!cssText) return brandKit;
    return {
      ...brandKit,
      accentColor: extractCurrentAccentFromCss(cssText, brandKit.accentColor),
    };
  };

  const handlePrintFromDraft = (draft: DocStudioDraft) => {
    const sampleDoc = buildSampleDocPreviewData({
      kind: draft.kind,
      name: draft.name,
      prefix: draft.prefix,
      currency: draft.currency,
      taxRate: draft.taxRate,
      validityDays: draft.validityDays,
      headerTitle: draft.headerTitle,
      introText: draft.introText,
      termsText: draft.termsText,
      footerNote: draft.footerNote,
    });
    setExportPreviewState({
      doc: {
        ...sampleDoc,
        publishedHtml: draft.designHtml.trim()
          ? draft.designHtml
          : '<div class="doc-sheet"></div>',
        publishedCss: draft.designCss,
        publishedGoogleFonts: draft.designGoogleFonts,
        sampleMergeValues: draft.sampleMergeValues,
      },
      brandKit: resolveBrandKitWithCssAccent(draft.designCss),
    });
  };

  const handlePrintFromRow = (tpl: DocStudioTemplateRow) => {
    const draftHtml = tpl.designHtml?.trim();
    const html = draftHtml || tpl.publishedHtml?.trim() || "";
    const css = draftHtml ? (tpl.designCss ?? "") : (tpl.publishedCss ?? "");
    const fonts = draftHtml
      ? (tpl.designGoogleFonts ?? [])
      : (tpl.publishedGoogleFonts ?? []);
    const sampleDoc = buildSampleDocPreviewData(tpl);
    setExportPreviewState({
      doc: {
        ...sampleDoc,
        ...(html
          ? {
              publishedHtml: html,
              publishedCss: css,
              publishedGoogleFonts: fonts,
              sampleMergeValues: tpl.sampleMergeValues,
            }
          : {}),
      },
      brandKit: resolveBrandKitWithCssAccent(css),
    });
  };

  const handleAskGia = (prompt?: string) => {
    if (!prompt && onGreetGia) {
      const subject = activeDraft?.name?.trim()
        ? `"${activeDraft.name.trim()}"`
        : "your Documents Studio";
      onGreetGia(subject);
      return;
    }
    const text =
      prompt ??
      (activeDraft
        ? `Let's refine my "${activeDraft.name}" A4 template. Keep it clean, print-safe, and aligned with my Brand Kit.`
        : "Help me pick or design a crisp A4 document template for my business.");
    if (onStartGiaGuided) {
      onStartGiaGuided(text);
    } else if (onQueuePrompt) {
      onQueuePrompt(text);
    } else {
      toast.info("Open GIA in the right pane to collaborate on this design.");
    }
  };

  const handleSwitchStarter = (preset: DocStarterPreset) => {
    commitDraftChange((prev) => {
      const nextStarter = buildDocStudioDraftFromStarter(preset, brandKit);
      return {
        ...prev,
        designHtml: nextStarter.designHtml,
        designCss: nextStarter.designCss,
        designGoogleFonts: nextStarter.designGoogleFonts,
        layoutPreset: preset.id,
        sampleMergeValues:
          prev.sampleMergeValues.length > 0
            ? prev.sampleMergeValues
            : nextStarter.sampleMergeValues,
      };
    });
    toast.success(`Switched layout to ${preset.title}`);
  };

  const openMatchStyleDialog = (fromHome: boolean) => {
    if (isViewer) return;
    setMatchStyleFromHome(fromHome);
    setMatchStyleOpen(true);
  };

  const handleConfirmMatchStyle = (payload: {
    reference: ScannedDocumentReference;
    kind: DocTemplateKind;
    extraNotes: string;
  }) => {
    const isNew = matchStyleFromHome || !activeDraft;
    let targetName = activeDraft?.name || "Matched Template";
    let targetKind: DocTemplateKind = activeDraft?.kind || payload.kind;

    if (isNew) {
      const blankDraft = buildBlankDocStudioDraft(brandKit);
      const baseName =
        payload.reference.fileName
          .replace(/\.[^.]+$/, "")
          .replace(/[_-]+/g, " ")
          .trim()
          .slice(0, 60) || "Matched Document";
      const prefixMap: Record<DocTemplateKind, string> = {
        quotation: "QT",
        invoice: "INV",
        proposal: "PR",
        letter: "LTR",
      };
      const headingMap: Record<DocTemplateKind, string> = {
        quotation: "OFFICIAL QUOTATION",
        invoice: "INVOICE",
        proposal: "BUSINESS PROPOSAL",
        letter: "OFFICIAL LETTER",
      };
      const newDraft = {
        ...blankDraft,
        kind: payload.kind,
        name: `${baseName} Style`,
        prefix: prefixMap[payload.kind],
        headerTitle: headingMap[payload.kind],
      };
      targetName = newDraft.name;
      targetKind = newDraft.kind;
      openDraftInStudio(newDraft, { markDirty: true });
    }

    setCanvasMode("preview");
    setInspectorOpen(false);

    const prompt = buildMatchDocumentStylePrompt({
      templateName: targetName,
      kind: targetKind,
      sourceKind: payload.reference.sourceKind,
      fileName: payload.reference.fileName,
      extraNotes: payload.extraNotes,
      isNewDraft: isNew,
    });

    if (onSendReferenceToGia) {
      onSendReferenceToGia(prompt, payload.reference.imageDataUrl, {
        startNewChat: isNew,
      });
      toast.success("Sent reference to GIA — watch your A4 canvas update!");
    } else if (onStartGiaGuided) {
      onStartGiaGuided(prompt);
    } else {
      toast.info("Open GIA in the right pane to match this style.");
    }
  };

  if (viewMode === "home" || !activeDraft) {
    return (
      <>
        <DocStudioHome
          workspaceId={workspaceId}
          templates={templates}
          brandKit={brandKit}
          loading={data === undefined}
          isViewer={isViewer}
          printingId={printingId}
          unsavedNewDraft={unsavedNewDraft}
          onOpenTemplate={handleOpenTemplate}
          onStartFromStarter={handleStartFromStarter}
          onCreateBlank={handleCreateBlank}
          onOpenMatchStyle={
            onSendReferenceToGia ? () => openMatchStyleDialog(true) : undefined
          }
          onResumeUnsavedNew={handleResumeUnsavedNew}
          onDiscardUnsavedNew={handleDiscardUnsavedNew}
          onPrintTemplate={(tpl) => void handlePrintFromRow(tpl)}
          onDeleteTemplate={handleDeleteTemplate}
          onAskGia={onStartGiaGuided || onQueuePrompt ? handleAskGia : undefined}
        />
        <DocMatchStyleDialog
          open={matchStyleOpen}
          onOpenChange={setMatchStyleOpen}
          showKindPicker
          defaultKind="quotation"
          onConfirm={handleConfirmMatchStyle}
        />
        <BusinessDocumentPreviewDialog
          open={exportPreviewState !== null}
          onOpenChange={(open) => {
            if (!open) setExportPreviewState(null);
          }}
          brandKit={exportPreviewState?.brandKit ?? brandKit}
          doc={exportPreviewState?.doc ?? null}
          workspaceId={workspaceId}
        />
      </>
    );
  }

  const matchedRow = activeDraft.templateId
    ? templates.find((t) => t._id === activeDraft.templateId)
    : undefined;
  const hasPublishedVersion = Boolean(
    activeDraft.publishedHtml?.trim() || matchedRow?.publishedHtml?.trim(),
  );
  const unpublishedChanges =
    !dirty &&
    Boolean(matchedRow && hasUnpublishedDocChanges(matchedRow));

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <DocStudioHeader
        title={activeDraft.name}
        designStatus={activeDraft.designStatus}
        canvasMode={canvasMode}
        hasPublishedVersion={hasPublishedVersion}
        hasUnpublishedChanges={unpublishedChanges}
        dirty={dirty}
        saving={saving}
        publishing={publishing}
        printing={printingId !== null}
        canUndo={undoStack.length > 0}
        canRedo={redoStack.length > 0}
        aiUndoHighlight={aiUndoHighlight}
        isViewer={isViewer}
        canDuplicateOrDelete={Boolean(activeDraft.templateId)}
        onBack={handleBack}
        onRenameTitle={(nextTitle) =>
          commitDraftChange((prev) => ({ ...prev, name: nextTitle }))
        }
        onChangeCanvasMode={setCanvasMode}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onAskGia={() => handleAskGia()}
        onSaveDraft={() => void handleSaveDraft()}
        onPublishToVault={() => void handlePublishToVault()}
        onPrintPdf={() => void handlePrintFromDraft(activeDraft)}
        onOpenCodeDrawer={() => setCodeDrawerOpen(true)}
        onDuplicate={() => void handleDuplicate()}
        onRevertToClassic={handleRevertToClassic}
        onDiscardDraft={dirty ? handleDiscardCurrentDraft : undefined}
        onDelete={async () => {
          if (activeDraft.templateId) {
            await handleDeleteTemplate(activeDraft.templateId);
          }
        }}
      />

      <div className="@container min-h-0 flex-1 overflow-hidden">
        <div className="flex h-full min-h-0 overflow-hidden">
          <DocStudioPreviewPane
            canvasMode={canvasMode}
            inspectorOpen={inspectorOpen}
            onToggleInspector={() => setInspectorOpen((prev) => !prev)}
            title={activeDraft.name}
            kind={activeDraft.kind}
            prefix={activeDraft.prefix}
            currency={activeDraft.currency}
            taxRate={activeDraft.taxRate}
            validityDays={activeDraft.validityDays}
            headerTitle={activeDraft.headerTitle}
            introText={activeDraft.introText}
            termsText={activeDraft.termsText}
            footerNote={activeDraft.footerNote}
            html={activeDraft.designHtml}
            css={activeDraft.designCss}
            googleFonts={activeDraft.designGoogleFonts}
            sampleMergeValues={activeDraft.sampleMergeValues}
            brandKit={resolveBrandKitWithCssAccent(activeDraft.designCss)}
            isViewer={isViewer}
            printing={printingId !== null}
            onPrintPdf={() => void handlePrintFromDraft(activeDraft)}
            onInlineHtmlEdit={(nextRawHtml) =>
              commitDraftChange((prev) => ({
                ...prev,
                designHtml: nextRawHtml,
              }))
            }
            onAskGiaWithPrompt={
              onStartGiaGuided || onQueuePrompt ? handleAskGia : undefined
            }
          />

          {inspectorOpen && (
            <DocStudioInspector
              draft={activeDraft}
              brandKit={brandKit}
              activeTab={inspectorTab}
              onActiveTabChange={setInspectorTab}
              codeDrawerOpen={codeDrawerOpen}
              isViewer={isViewer}
              onChangeDraft={commitDraftChange}
              onSwitchStarter={handleSwitchStarter}
              onOpenCodeDrawer={() => setCodeDrawerOpen(true)}
              onInsertSlotIntoCode={(token) =>
                setPendingInsertSlot({ token, nonce: Date.now() })
              }
              onAskGiaWithPrompt={
                onStartGiaGuided || onQueuePrompt ? handleAskGia : undefined
              }
              onOpenMatchStyle={
                onSendReferenceToGia
                  ? () => openMatchStyleDialog(false)
                  : undefined
              }
              onClose={() => setInspectorOpen(false)}
            />
          )}
        </div>
      </div>

      <DocMatchStyleDialog
        open={matchStyleOpen}
        onOpenChange={setMatchStyleOpen}
        showKindPicker={false}
        defaultKind={activeDraft.kind}
        targetTemplateName={activeDraft.name}
        onConfirm={handleConfirmMatchStyle}
      />

      <BusinessDocumentPreviewDialog
        open={exportPreviewState !== null}
        onOpenChange={(open) => {
          if (!open) setExportPreviewState(null);
        }}
        brandKit={exportPreviewState?.brandKit ?? brandKit}
        doc={exportPreviewState?.doc ?? null}
        workspaceId={workspaceId}
      />

      <DocStudioCodeDrawer
        open={codeDrawerOpen}
        onOpenChange={setCodeDrawerOpen}
        html={activeDraft.designHtml}
        css={activeDraft.designCss}
        isViewer={isViewer}
        htmlTextareaRef={htmlTextareaRef}
        activeTab={codeDrawerTab}
        onActiveTabChange={setCodeDrawerTab}
        pendingInsertSlot={pendingInsertSlot}
        onConsumeInsertSlot={() => setPendingInsertSlot(null)}
        onApplyCode={({ html, css }) =>
          commitDraftChange((prev) => ({
            ...prev,
            designHtml: html,
            designCss: css,
          }))
        }
      />
    </div>
  );
}
