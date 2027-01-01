import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  buildBusinessPrefixedLandingSlug,
  buildBusinessSlugPrefix,
} from "@/convex/lib/landing_slug.ts";
import type { LandingPagePatchPayload } from "@/convex/lib/marketing_studio_tools.ts";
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
import {
  appendHtmlSection,
  applyDomMutationsToHtml,
  applySectionLayoutToHtml,
  extractCanvasHtmlDraftForStudio,
  extractHtmlLandingContext,
  mergeLandingCssUpdate,
  replaceHtmlSectionById,
  sanitizeLandingHtml,
} from "@/lib/landing-html-engine.ts";
import { runLandingPrePublishCheck } from "@/lib/landing-publish-audit.ts";
import { useOptionalWorkspaceEditorBridge } from "../../_lib/workspace-editor-bridge-core.ts";
import { LandingCanvaEditor } from "./landing-canva-editor.tsx";
import { LandingHtmlEditor } from "./landing-html-editor.tsx";
import { LandingPrePublishDialog } from "./landing-pre-publish-dialog.tsx";
import { LandingStudioHeader } from "./landing-studio/landing-studio-header.tsx";
import {
  LandingStudioHome,
  type ImportableCanvasHtmlDraft,
} from "./landing-studio/landing-studio-home.tsx";
import {
  buildLandingHubContextSummary,
  type LandingInspectorTab,
  type LandingStudioCanvasMode,
  type LandingStudioViewMode,
} from "./landing-studio/landing-studio-types.ts";
import {
  buildSectionFromAiPatch,
  exportLandingPageToStandaloneHtml,
  serializeElementsForMutation,
  serializeSectionsForMutation,
  slugifyLandingSlug,
  type EditableLandingPage,
  type LandingBrandKit,
  type LandingCanvasElement,
  type LandingSection,
  type LandingViewport,
} from "./landing-page-types.ts";
import { useCampaignSlotHandoff } from "./shared/use-campaign-slot-handoff.ts";

function injectHtmlImageOrSectionBackdrop(
  currentHtml: string,
  imageUrl: string,
): string {
  if (typeof DOMParser === "undefined" || !currentHtml) return currentHtml;
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div id="r">${currentHtml}</div>`, "text/html");
  const root = doc.getElementById("r");
  if (!root) return currentHtml;
  const slot = root.querySelector<HTMLElement>("[data-omni-img-slot], img");
  if (slot) {
    if (slot.tagName.toLowerCase() === "img") {
      slot.setAttribute("src", imageUrl);
    } else {
      slot.style.backgroundImage = `url('${imageUrl.replace(/'/g, "")}')`;
      slot.style.backgroundSize = "cover";
      slot.style.backgroundPosition = "center";
    }
    return root.innerHTML;
  }
  const hero = root.querySelector<HTMLElement>("section, header");
  if (hero) {
    hero.style.backgroundImage = `linear-gradient(rgba(8,12,24,0.52), rgba(8,12,24,0.62)), url('${imageUrl.replace(/'/g, "")}')`;
    hero.style.backgroundSize = "cover";
    hero.style.backgroundPosition = "center";
    return root.innerHTML;
  }
  return currentHtml;
}

function createBlankLandingPage(opts?: {
  title?: string;
  slug?: string;
  referenceUrl?: string;
  campaignId?: Id<"marketingCampaigns">;
  brandKit?: LandingBrandKit | null;
  businessName?: string | null;
}): EditableLandingPage {
  const title = opts?.title?.trim() || "New Landing Page";
  const accentColor =
    opts?.brandKit?.accentColor && /^#[0-9a-fA-F]{6}$/.test(opts.brandKit.accentColor)
      ? opts.brandKit.accentColor
      : "#2563eb";
  const resolvedBusiness =
    opts?.businessName?.trim() || opts?.brandKit?.companyName?.trim() || "";
  const rawSlug = opts?.slug || title;
  const slug = resolvedBusiness
    ? buildBusinessPrefixedLandingSlug(rawSlug, resolvedBusiness)
    : slugifyLandingSlug(rawSlug);
  return {
    renderMode: "html",
    title,
    slug,
    status: "draft",
    campaignId: opts?.campaignId,
    referenceUrl: opts?.referenceUrl,
    seoTitle: "",
    seoDescription: opts?.brandKit?.tagline?.trim() || "",
    showNavigation: true,
    resizeInMobile: true,
    accentColor,
    htmlContent: "",
    cssContent: "",
    googleFonts: ["Plus Jakarta Sans", "Inter"],
    floatingOverlays: [],
    versionSnapshots: [],
    sections: [],
  };
}

export default function LandingPagesTab({
  workspaceId,
  pendingExternalPatch,
  onConsumeExternalPatch,
  onStudioContextChange,
  onQueuePrompt,
  onStartGiaGuided,
  onStartInterview,
  onOpenBlankStudio,
  onStudioModeChange,
}: {
  workspaceId: Id<"workspaces">;
  pendingExternalPatch?: { id: string; patchJson: string } | null;
  onConsumeExternalPatch?: () => void;
  onStudioContextChange?: (summary: string | undefined) => void;
  onQueuePrompt?: (prompt: string) => void;
  onStartGiaGuided?: (prompt: string) => void;
  onStartInterview?: (
    prompt: string,
    opts?: { imageDataUrl?: string },
  ) => void;
  onOpenBlankStudio?: () => void;
  onStudioModeChange?: (inStudio: boolean) => void;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const slotHandoff = useCampaignSlotHandoff(workspaceId);
  const data = useQuery(api.landing_pages.listLandingPageWorkspaceData, {
    workspaceId,
  });
  const importableCanvasDrafts = useQuery(
    api.projects.listImportableCanvasHtmlDrafts,
    { workspaceId },
  );
  const upsertPage = useMutation(api.landing_pages.upsertLandingPage);
  const unpublishPage = useMutation(api.landing_pages.unpublishLandingPage);
  const deletePage = useMutation(api.landing_pages.deleteLandingPage);
  const duplicatePage = useMutation(api.landing_pages.duplicateLandingPage);
  const removeCanvasItem = useMutation(api.projects.removeCanvasItem);
  const generateUploadUrl = useMutation(
    api.landing_pages.generateLandingUploadUrl,
  );

  const [viewMode, setViewMode] = useState<LandingStudioViewMode>("home");
  const [formState, setFormState] = useState<EditableLandingPage>(() =>
    createBlankLandingPage({
      title:
        slotHandoff.hasSlotHandoff && slotHandoff.draftTitle
          ? slotHandoff.draftTitle
          : undefined,
    }),
  );
  const [activeSectionIndex, setActiveSectionIndex] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [undoStack, setUndoStack] = useState<EditableLandingPage[]>([]);
  const [redoStack, setRedoStack] = useState<EditableLandingPage[]>([]);
  const [aiUndoHighlight, setAiUndoHighlight] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const slugManuallyEditedRef = useRef(slugManuallyEdited);
  useEffect(() => {
    slugManuallyEditedRef.current = slugManuallyEdited;
  }, [slugManuallyEdited]);

  const [canvasMode, setCanvasMode] = useState<LandingStudioCanvasMode>("preview");
  const [viewport, setViewport] = useState<LandingViewport>("desktop");
  const [inspectorTab, setInspectorTab] = useState<LandingInspectorTab>("sections");
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [codeDrawerOpen, setCodeDrawerOpen] = useState(false);
  const [publishDialogOpen, setPublishDialogOpen] = useState(false);
  const [unpublishConfirmOpen, setUnpublishConfirmOpen] = useState(false);
  const [unpublishing, setUnpublishing] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [unsavedDraftVersion, setUnsavedDraftVersion] = useState(0);
  const [browserLiveContext, setBrowserLiveContext] = useState<string | undefined>(undefined);
  const [previewMetricsSummary, setPreviewMetricsSummary] = useState<string | undefined>(undefined);
  const [awaitingGiaDraft, setAwaitingGiaDraft] = useState(false);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  const selectedHtmlImageTargetRef = useRef<
    ((imageUrl: string, title?: string) => void) | null
  >(null);
  const hydratedPageIdFromUrlRef = useRef<string | null>(null);
  const suppressUrlRestoreRef = useRef<string | null>(null);
  const resumedDraftFlagRef = useRef(false);

  const bridge = useOptionalWorkspaceEditorBridge();

  const pages = useMemo(() => data?.pages ?? [], [data?.pages]);
  const pagesRef = useRef(pages);
  useEffect(() => {
    pagesRef.current = pages;
  }, [pages]);
  const campaigns = useMemo(() => data?.campaigns ?? [], [data?.campaigns]);
  const forms = useMemo(() => data?.forms ?? [], [data?.forms]);
  const whatsappLinks = useMemo(
    () => data?.whatsappLinks ?? [],
    [data?.whatsappLinks],
  );
  const chatbots = useMemo(() => data?.chatbots ?? [], [data?.chatbots]);
  const bookingPages = useMemo(
    () => data?.bookingPages ?? [],
    [data?.bookingPages],
  );
  const brandKit = data?.brandKit ?? null;
  const officialBusinessName =
    data?.officialBusinessName?.trim() ||
    brandKit?.companyName?.trim() ||
    data?.workspaceName?.trim() ||
    "";
  const officialBusinessNameRef = useRef(officialBusinessName);
  useEffect(() => {
    officialBusinessNameRef.current = officialBusinessName;
  }, [officialBusinessName]);

  // Ensure an unsaved blank draft picks up the Official Business Name prefix once workspace data loads
  useEffect(() => {
    if (!officialBusinessName || formState.pageId || slugManuallyEdited) return;
    const prefix = buildBusinessSlugPrefix(officialBusinessName);
    if (!prefix || formState.slug.startsWith(`${prefix}-`)) return;
    queueMicrotask(() => {
      setFormState((prev) => {
        if (prev.pageId) return prev;
        const next = buildBusinessPrefixedLandingSlug(
          prev.slug || prev.title,
          officialBusinessName,
        );
        return next === prev.slug ? prev : { ...prev, slug: next };
      });
    });
  }, [officialBusinessName, formState.pageId, formState.slug, slugManuallyEdited]);

  const formStateRef = useRef(formState);
  const viewModeRef = useRef(viewMode);
  const canvasModeRef = useRef(canvasMode);
  const activeSecIdxRef = useRef(activeSectionIndex);
  const saveFnRef = useRef<
    (overrideStatus?: "draft" | "published", explicit?: EditableLandingPage) => Promise<boolean>
  >(async () => false);

  useEffect(() => {
    formStateRef.current = formState;
    viewModeRef.current = viewMode;
    canvasModeRef.current = canvasMode;
    activeSecIdxRef.current = activeSectionIndex;
  });

  useEffect(() => {
    onStudioModeChange?.(viewMode === "studio");
  }, [viewMode, onStudioModeChange]);

  useEffect(() => {
    return () => onStudioModeChange?.(false);
  }, [onStudioModeChange]);

  const setUrlPageId = useCallback(
    (pageId: string | null) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (pageId) next.set("page", pageId);
          else next.delete("page");
          next.delete("resumeDraft");
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const buildEditableFromDoc = useCallback(
    (doc: (typeof pages)[number]): EditableLandingPage => ({
      pageId: doc._id,
      renderMode: doc.renderMode ?? "canva",
      htmlContent: doc.htmlContent,
      cssContent: doc.cssContent,
      googleFonts: doc.googleFonts,
      referenceUrl: doc.referenceUrl,
      referenceMode: doc.referenceMode,
      floatingOverlays: (doc.floatingOverlays ?? []) as LandingCanvasElement[],
      title: doc.title,
      slug: doc.slug,
      status: doc.status,
      campaignId: doc.campaignId,
      templateId: doc.templateId,
      referenceImageStorageId: doc.referenceImageStorageId,
      referenceImageUrl: doc.referenceImageUrl,
      seoTitle: doc.seoTitle ?? "",
      seoDescription: doc.seoDescription ?? "",
      ogImageStorageId: doc.ogImageStorageId,
      ogImageUrl: doc.ogImageUrl,
      faviconStorageId: doc.faviconStorageId,
      faviconUrl: doc.faviconUrl,
      showNavigation: doc.showNavigation ?? true,
      resizeInMobile: doc.resizeInMobile ?? true,
      accentColor: doc.accentColor,
      floatingChatbotSlug: doc.floatingChatbotSlug,
      floatingWhatsappSlug: doc.floatingWhatsappSlug,
      publishedSnapshot: doc.publishedSnapshot,
      versionSnapshots: doc.versionSnapshots ?? [],
      sections: doc.sections as LandingSection[],
    }),
    [],
  );

  const loadPageDoc = useCallback(
    (
      doc: (typeof pages)[number],
      opts?: { restoredDraft?: EditableLandingPage; isDirty?: boolean },
    ) => {
      setFormState(opts?.restoredDraft ?? buildEditableFromDoc(doc));
      setActiveSectionIndex(0);
      setUndoStack([]);
      setRedoStack([]);
      setAiUndoHighlight(false);
      setSlugManuallyEdited(true);
      setDirty(Boolean(opts?.isDirty));
      setPreviewOpen(false);
      setCodeDrawerOpen(false);
      setCanvasMode("preview");
      setInspectorTab("sections");
      setInspectorOpen(true);
      setBrowserLiveContext(undefined);
      setAwaitingGiaDraft(false);
      setViewMode("studio");
    },
    [buildEditableFromDoc],
  );

  // Sync active Landing Page Studio draft into WorkspaceEditorBridge + sessionStorage
  // so Pin-across-pages, tab switching, or stepping back to Home never loses unsaved work.
  useEffect(() => {
    if (!bridge?.setActiveLandingDraft || viewMode !== "studio") return;
    const hasContent =
      Boolean(formState.htmlContent?.trim()) || formState.sections.length > 0;
    const hasUnsavedChanges = dirty || (!formState.pageId && hasContent);
    const returnPath = formState.pageId
      ? `/w/${workspaceId}/creative-social?tab=landing&page=${formState.pageId}`
      : `/w/${workspaceId}/creative-social?tab=landing&resumeDraft=1`;
    let draftStateJson: string | undefined;
    if (hasUnsavedChanges) {
      try {
        draftStateJson = JSON.stringify(formState);
      } catch {
        draftStateJson = undefined;
      }
    }
    bridge.setActiveLandingDraft({
      workspaceId,
      ...(formState.pageId ? { pageId: formState.pageId } : {}),
      title: formState.title.trim() || "New Landing Page",
      slug: formState.slug,
      returnPath,
      hasUnsavedChanges,
      ...(draftStateJson ? { draftStateJson } : {}),
      updatedAt: Date.now(),
    });
  }, [bridge, workspaceId, viewMode, formState, dirty]);

  // Warn before closing or reloading the browser tab with unsaved landing page edits.
  useEffect(() => {
    if (viewMode !== "studio" || !dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [viewMode, dirty]);

  // Re-open page from ?page=<id> or ?resumeDraft=1 deep link (e.g. after cross-page brief lookup)
  const requestedPageId = searchParams.get("page");
  const requestedResumeDraft = searchParams.get("resumeDraft") === "1";
  useEffect(() => {
    if (!requestedPageId) {
      hydratedPageIdFromUrlRef.current = null;
      suppressUrlRestoreRef.current = null;
      return;
    }
    if (suppressUrlRestoreRef.current === requestedPageId) return;
    if (hydratedPageIdFromUrlRef.current === requestedPageId) return;
    if (data === undefined) return;
    const match = pages.find((p) => p._id === requestedPageId);
    hydratedPageIdFromUrlRef.current = requestedPageId;
    if (!match) {
      bridge?.clearActiveLandingDraft?.(workspaceId);
      setUrlPageId(null);
      toast.warning(
        "The originating Landing Page draft could not be reopened (it may have been deleted). Ask before creating a preview elsewhere.",
      );
      return;
    }
    const stored = bridge?.getActiveLandingDraft?.(workspaceId);
    let restoredDraft: EditableLandingPage | undefined;
    if (stored?.pageId === match._id && stored.draftStateJson) {
      try {
        restoredDraft = JSON.parse(stored.draftStateJson) as EditableLandingPage;
      } catch {
        restoredDraft = undefined;
      }
    }
    queueMicrotask(() =>
      loadPageDoc(match, {
        restoredDraft,
        isDirty: Boolean(restoredDraft),
      }),
    );
  }, [requestedPageId, data, pages, loadPageDoc, setUrlPageId, bridge, workspaceId]);

  useEffect(() => {
    if (!requestedResumeDraft || requestedPageId) {
      resumedDraftFlagRef.current = false;
      return;
    }
    if (resumedDraftFlagRef.current) return;
    const stored = bridge?.getActiveLandingDraft?.(workspaceId);
    if (!stored) {
      if (data !== undefined) {
        resumedDraftFlagRef.current = true;
        setUrlPageId(null);
      }
      return;
    }
    if (stored.pageId) {
      if (data === undefined) return;
      resumedDraftFlagRef.current = true;
      const match = pages.find((p) => p._id === stored.pageId);
      if (!match) {
        bridge?.clearActiveLandingDraft?.(workspaceId);
        setUrlPageId(null);
        toast.warning(
          `Could not reopen originating draft "${stored.title}" — it may have been removed.`,
        );
        return;
      }
      let restoredDraft: EditableLandingPage | undefined;
      if (stored.draftStateJson) {
        try {
          restoredDraft = JSON.parse(stored.draftStateJson) as EditableLandingPage;
        } catch {
          restoredDraft = undefined;
        }
      }
      hydratedPageIdFromUrlRef.current = match._id;
      setUrlPageId(match._id);
      queueMicrotask(() =>
        loadPageDoc(match, {
          restoredDraft,
          isDirty: Boolean(restoredDraft),
        }),
      );
      return;
    }
    resumedDraftFlagRef.current = true;
    let parsedUnsaved: EditableLandingPage | null = null;
    if (stored.draftStateJson) {
      try {
        parsedUnsaved = JSON.parse(stored.draftStateJson) as EditableLandingPage;
      } catch {
        parsedUnsaved = null;
      }
    }
    const nextDraft =
      parsedUnsaved ??
      createBlankLandingPage({
        title: stored.title,
        slug: stored.slug,
        brandKit,
        businessName: officialBusinessNameRef.current,
      });
    queueMicrotask(() => {
      setFormState(nextDraft);
      setActiveSectionIndex(0);
      setUndoStack([]);
      setRedoStack([]);
      setAiUndoHighlight(false);
      setDirty(Boolean(nextDraft.htmlContent?.trim()));
      setCanvasMode("preview");
      setInspectorTab("sections");
      setInspectorOpen(true);
      setBrowserLiveContext(undefined);
      setViewMode("studio");
    });
  }, [
    requestedResumeDraft,
    requestedPageId,
    data,
    pages,
    bridge,
    workspaceId,
    brandKit,
    loadPageDoc,
    setUrlPageId,
  ]);

  const handleUploadImage = async (
    file: File,
  ): Promise<{ storageId: string; url: string | null }> => {
    const uploadUrl = await generateUploadUrl({ workspaceId });
    const res = await fetch(uploadUrl, {
      method: "POST",
      headers: { "Content-Type": file.type || "image/png" },
      body: file,
    });
    if (!res.ok) throw new Error("Upload failed");
    const json = (await res.json()) as { storageId: string };
    return {
      storageId: json.storageId,
      url: URL.createObjectURL(file),
    };
  };

  const handleSave = async (
    overrideStatus?: "draft" | "published",
    explicitState?: EditableLandingPage,
  ): Promise<boolean> => {
    const target = explicitState ?? formState;
    const wasCreating = !target.pageId;
    const statusToSave = overrideStatus ?? target.status;
    setSaving(true);
    try {
      const savedTitle = target.title.trim() || "Untitled Landing Page";
      const saved = await upsertPage({
        workspaceId,
        pageId: target.pageId,
        renderMode: target.renderMode ?? "canva",
        htmlContent: target.htmlContent,
        cssContent: target.cssContent,
        googleFonts: target.googleFonts,
        referenceUrl: target.referenceUrl,
        referenceMode: target.referenceMode,
        floatingOverlays: target.floatingOverlays
          ? serializeElementsForMutation(target.floatingOverlays)
          : undefined,
        title: savedTitle,
        slug: slugifyLandingSlug(target.slug || target.title),
        status: statusToSave,
        campaignId: target.campaignId,
        templateId: target.templateId,
        referenceImageStorageId: target.referenceImageStorageId as
          | Id<"_storage">
          | undefined,
        seoTitle: target.seoTitle?.trim() || undefined,
        seoDescription: target.seoDescription.trim() || undefined,
        ogImageStorageId: target.ogImageStorageId as Id<"_storage"> | undefined,
        ogImageUrl: target.ogImageUrl || undefined,
        faviconStorageId: target.faviconStorageId as Id<"_storage"> | undefined,
        faviconUrl: target.faviconUrl || undefined,
        showNavigation: target.showNavigation,
        resizeInMobile: target.resizeInMobile,
        accentColor: target.accentColor,
        floatingChatbotSlug: target.floatingChatbotSlug,
        floatingWhatsappSlug: target.floatingWhatsappSlug,
        versionSnapshots: target.versionSnapshots,
        sections: serializeSectionsForMutation(target.sections),
      });

      const nowIso = new Date().toISOString();
      hydratedPageIdFromUrlRef.current = saved.pageId;
      setUrlPageId(saved.pageId);
      setFormState((prev) => ({
        ...prev,
        pageId: saved.pageId,
        slug: saved.slug,
        status: statusToSave,
        ...(statusToSave === "published"
          ? {
              publishedSnapshot: {
                title: savedTitle,
                slug: saved.slug,
                htmlContent: target.htmlContent,
                cssContent: target.cssContent,
                accentColor: target.accentColor,
                publishedAt: nowIso,
              },
            }
          : {}),
      }));
      setDirty(false);
      setPublishDialogOpen(false);
      const liveUrl = `${window.location.origin}/p/${saved.slug}`;
      if (statusToSave === "published") {
        toast.success(`Live at /p/${saved.slug}!`, {
          action: {
            label: "Copy Link",
            onClick: () => {
              void navigator.clipboard.writeText(liveUrl);
              toast.success("Live link copied!");
            },
          },
        });
      } else {
        toast.success("Saved as draft");
      }
      if (wasCreating && slotHandoff.hasSlotHandoff) {
        await slotHandoff.attachCreatedAsset({
          assetKind: "landing_page",
          assetId: saved.pageId,
          assetTitle: savedTitle,
          assetSlug: saved.slug,
          isLive: false,
          urlParamKey: "page",
        });
      }
      return true;
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save landing page"));
      return false;
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    saveFnRef.current = handleSave;
  });

  const htmlStudioContext = useMemo(
    () =>
      viewMode === "studio" && formState.renderMode === "html"
        ? extractHtmlLandingContext(
            formState.htmlContent ?? "",
            formState.cssContent ?? "",
          )
        : "",
    [
      viewMode,
      formState.renderMode,
      formState.htmlContent,
      formState.cssContent,
    ],
  );

  // Expose live context to Right-Pane AI Agent
  useEffect(() => {
    if (!onStudioContextChange) return;
    if (viewMode === "home") {
      const campaignNameById = new Map<string, string>();
      for (const c of campaigns) {
        campaignNameById.set(c._id, c.name);
      }
      onStudioContextChange(
        buildLandingHubContextSummary({
          pages: pages.map((p) => ({
            title: p.title,
            slug: p.slug,
            status: p.status,
            viewsCount: p.viewsCount,
            campaignName: p.campaignId
              ? campaignNameById.get(p.campaignId)
              : undefined,
          })),
          forms,
          whatsappLinks,
          chatbots,
          bookingPages,
          origin: typeof window !== "undefined" ? window.location.origin : undefined,
        }),
      );
      return;
    }

    const activeSec = formState.sections[activeSectionIndex];
    const linkedCampaign = campaigns.find((c) => c._id === formState.campaignId);
    const studioReturnPath = formState.pageId
      ? `/w/${workspaceId}/creative-social?tab=landing&page=${formState.pageId}`
      : `/w/${workspaceId}/creative-social?tab=landing&resumeDraft=1`;
    onStudioContextChange(
      [
        `Active Screen: Landing Page Studio (${formState.renderMode === "html" ? `Responsive Page · ${canvasMode} mode` : "Legacy Section Mode"})`,
        `Draft ID: ${formState.pageId ?? "unsaved-draft"} | Studio Return Path: ${studioReturnPath}`,
        `Page Title: "${formState.title}" | URL: "/p/${formState.slug}" | Status: ${formState.status}`,
        formState.renderMode === "html"
          ? `Update via \`design_landing_page\` (\`cssAppend\`, \`domMutations\`, \`replaceSectionHtml\`, \`appendSectionHtml\`, or full \`htmlContent\`+\`cssContent\`). Prefer surgical edits for single-section tweaks.`
          : `Active Section (${activeSectionIndex + 1}/${formState.sections.length}): "${activeSec?.name ?? "Home"}"`,
        browserLiveContext ?? "",
        previewMetricsSummary ?? "",
        htmlStudioContext,
        (() => {
          const waSlug = formState.floatingWhatsappSlug;
          const waMatch = waSlug
            ? whatsappLinks.find((w) => w.slug === waSlug)
            : undefined;
          const waDesc = waSlug
            ? `/wa/${waSlug} (${waMatch ? (waMatch.status === "paused" ? "PAUSED — activate to show" : "ACTIVE, visible in Studio preview") : "NOT FOUND in CRM"})`
            : "off";
          const botSlug = formState.floatingChatbotSlug;
          const botMatch = botSlug
            ? chatbots.find((b) => b.slug === botSlug)
            : undefined;
          const botDesc = botSlug
            ? `/chat/${botSlug} (${botMatch ? (botMatch.status === "paused" ? "PAUSED — activate to show" : "ACTIVE, visible in Studio preview") : "NOT FOUND in CRM"})`
            : "off";
          return `Attached Floating Overlays: WhatsApp Bubble=${waDesc} | AI Chatbot Bubble=${botDesc}`;
        })(),
        `Settings: showNavigation=${formState.showNavigation}, resizeInMobile=${formState.resizeInMobile}, accent=${formState.accentColor}`,
        linkedCampaign
          ? `Linked Campaign: "${linkedCampaign.name}" (Goal: ${linkedCampaign.goal}; Offer: ${linkedCampaign.offerSummary})`
          : "",
        data?.foundationSummary
          ? `Foundations Brief:\n${data.foundationSummary.slice(0, 750)}`
          : "",
        brandKit
          ? `Brand Kit: Company="${brandKit.companyName}", Accent="${brandKit.accentColor}"${brandKit.logoUrl ? `, Logo="${brandKit.logoUrl}"` : ""}${brandKit.tagline ? `, Tagline="${brandKit.tagline}"` : ""}`
          : "",
        `Available Forms: ${forms.map((f) => `${f.name}(/f/${f.slug})`).join(", ") || "none"} | WhatsApp: ${whatsappLinks.map((w) => `${w.name}(/wa/${w.slug})`).join(", ") || "none"} | Bookings: ${bookingPages.map((b) => `${b.name}(/book/${b.slug})`).join(", ") || "none"} | Chatbots: ${chatbots.map((b) => `${b.name}(/chat/${b.slug})`).join(", ") || "none"}`,
      ]
        .filter(Boolean)
        .join("\n"),
    );
  }, [
    onStudioContextChange,
    workspaceId,
    viewMode,
    pages,
    formState.pageId,
    formState.renderMode,
    formState.title,
    formState.slug,
    formState.status,
    formState.sections,
    formState.campaignId,
    formState.showNavigation,
    formState.resizeInMobile,
    formState.accentColor,
    canvasMode,
    browserLiveContext,
    previewMetricsSummary,
    htmlStudioContext,
    formState.floatingWhatsappSlug,
    formState.floatingChatbotSlug,
    activeSectionIndex,
    campaigns,
    data?.foundationSummary,
    brandKit,
    forms,
    whatsappLinks,
    bookingPages,
    chatbots,
  ]);

  // Register "crm-landing" Co-Pilot build target so AI can update live canvas with 1-click Undo.
  // Hold registration briefly while a deep-linked ?page=<id> or ?resumeDraft=1 is hydrating
  // from Convex so any staged cross-page patch always lands on the exact originating draft.
  const awaitingDraftHydration =
    Boolean(requestedPageId || requestedResumeDraft) &&
    data === undefined &&
    viewMode === "home";
  const applyLandingPatchRef = useRef<(rawPatch: unknown) => (() => void)>(() => () => {});
  useEffect(() => {
    if (!bridge || !workspaceId || awaitingDraftHydration) return;
    const applyPatchFn = (rawPatch: unknown) => {
      const patch = rawPatch as LandingPagePatchPayload & {
        _targetPageId?: string;
        _returnPath?: string;
        _targetTitle?: string;
      };
      let prevState = formStateRef.current;
      const requestedTargetPageId =
        typeof patch._targetPageId === "string" && patch._targetPageId.trim()
          ? patch._targetPageId.trim()
          : undefined;
      if (
        (viewModeRef.current === "home" ||
          (requestedTargetPageId && prevState.pageId !== requestedTargetPageId)) &&
        workspaceId
      ) {
        const stored = bridge.getActiveLandingDraft?.(workspaceId) ?? null;
        const targetId = requestedTargetPageId ?? stored?.pageId;
        if (targetId) {
          const matchedDoc = pagesRef.current.find((p) => p._id === targetId);
          if (matchedDoc) {
            let restored: EditableLandingPage | undefined;
            if (stored?.pageId === matchedDoc._id && stored.draftStateJson) {
              try {
                restored = JSON.parse(stored.draftStateJson) as EditableLandingPage;
              } catch {
                restored = undefined;
              }
            }
            prevState = restored ?? buildEditableFromDoc(matchedDoc);
            hydratedPageIdFromUrlRef.current = matchedDoc._id;
            setUrlPageId(matchedDoc._id);
          }
        } else if (stored?.draftStateJson && viewModeRef.current === "home") {
          try {
            prevState = JSON.parse(stored.draftStateJson) as EditableLandingPage;
          } catch {
            // Fall back to current blank state.
          }
        }
      }
      const prevView = viewModeRef.current;
      const prevCanvasMode = canvasModeRef.current;
      const prevSecIdx = activeSecIdxRef.current;

      let nextSections: LandingSection[] = prevState.sections;
      let nextRenderMode: "canva" | "html" = prevState.renderMode ?? "canva";
      let nextHtmlContent = prevState.htmlContent ?? "";
      let nextCssContent = prevState.cssContent ?? "";
      let nextGoogleFonts = prevState.googleFonts ?? ["Plus Jakarta Sans"];
      let shouldSwitchToPreview = false;

      const isHtmlPatch = Boolean(
        patch.renderMode === "html" ||
          patch.htmlContent ||
          patch.cssContent !== undefined ||
          patch.cssAppend ||
          (patch.domMutations && patch.domMutations.length > 0) ||
          (patch.sectionLayoutOps && patch.sectionLayoutOps.length > 0) ||
          patch.replaceSectionHtml ||
          patch.appendSectionHtml ||
          (patch.generatedImage?.url && nextRenderMode === "html"),
      );

      if (isHtmlPatch) {
        nextRenderMode = "html";
        let hasFullHtmlReplacement = false;

        if (patch.generatedImage?.url) {
          if (selectedHtmlImageTargetRef.current && canvasModeRef.current === "edit") {
            selectedHtmlImageTargetRef.current(
              patch.generatedImage.url,
              patch.generatedImage.title,
            );
          } else {
            nextHtmlContent = injectHtmlImageOrSectionBackdrop(
              nextHtmlContent,
              patch.generatedImage.url,
            );
          }
        }

        if (patch.htmlContent) {
          nextHtmlContent = sanitizeLandingHtml(patch.htmlContent);
          hasFullHtmlReplacement = true;
          shouldSwitchToPreview = true;
        }

        if (patch.replaceSectionHtml) {
          const replaced = replaceHtmlSectionById(
            nextHtmlContent,
            patch.replaceSectionHtml.sectionId,
            sanitizeLandingHtml(patch.replaceSectionHtml.html),
          );
          if (replaced.matched) {
            nextHtmlContent = replaced.html;
          } else {
            toast.info(
              `Section "${patch.replaceSectionHtml.sectionId}" was not found cleanly; check the section name.`,
            );
          }
          if (patch.replaceSectionHtml.cssAppend) {
            nextCssContent = mergeLandingCssUpdate(nextCssContent, {
              cssAppend: patch.replaceSectionHtml.cssAppend,
            });
          }
        }

        if (patch.appendSectionHtml) {
          nextHtmlContent = appendHtmlSection(
            nextHtmlContent,
            sanitizeLandingHtml(patch.appendSectionHtml.html),
            patch.appendSectionHtml.afterSectionId,
          );
          if (patch.appendSectionHtml.cssAppend) {
            nextCssContent = mergeLandingCssUpdate(nextCssContent, {
              cssAppend: patch.appendSectionHtml.cssAppend,
            });
          }
        }

        if (patch.domMutations && patch.domMutations.length > 0) {
          const mutated = applyDomMutationsToHtml(
            nextHtmlContent,
            patch.domMutations,
          );
          nextHtmlContent = mutated.html;
          if (mutated.missedSelectors.length > 0) {
            toast.warning(
              `Some AI edits did not match an element on the page (${mutated.missedSelectors.slice(0, 2).join(", ")}). Ask AI to retry with the exact button or section.`,
            );
          }
          const touchedMotion = patch.domMutations.some(
            (m) =>
              m.setAttrs?.["data-omni-anim"] &&
              m.setAttrs["data-omni-anim"] !== "none",
          );
          if (touchedMotion) shouldSwitchToPreview = true;
        }

        if (patch.sectionLayoutOps && patch.sectionLayoutOps.length > 0) {
          const layoutRes = applySectionLayoutToHtml(
            nextHtmlContent,
            patch.sectionLayoutOps,
          );
          nextHtmlContent = layoutRes.html;
          if (layoutRes.missedSections.length > 0) {
            toast.warning(
              `Section layout target not found (${layoutRes.missedSections.join(", ")}).`,
            );
          }
        }

        nextCssContent = mergeLandingCssUpdate(nextCssContent, {
          cssContent: patch.cssContent,
          cssAppend: patch.cssAppend,
          replaceFullCss: patch.replaceFullCss,
          hasFullHtmlReplacement,
        });
        if (
          (patch.cssAppend && /@keyframes|animation\s*:|transform\s*:/i.test(patch.cssAppend)) ||
          (patch.cssContent &&
            !hasFullHtmlReplacement &&
            /@keyframes|animation\s*:/i.test(patch.cssContent))
        ) {
          shouldSwitchToPreview = true;
        }

        if (patch.googleFonts?.length) {
          nextGoogleFonts = patch.googleFonts;
        }
      } else if (Array.isArray(patch.sections) && patch.sections.length > 0) {
        nextRenderMode = "canva";
        nextSections = patch.sections.map((secPatch, idx) =>
          buildSectionFromAiPatch(
            {
              ...secPatch,
              accentColor: secPatch.accentColor ?? patch.accentColor ?? prevState.accentColor,
            },
            idx,
          ),
        );
      } else if (patch.updateActiveSection) {
        const upd = patch.updateActiveSection;
        nextSections = prevState.sections.map((sec, idx) => {
          if (idx !== prevSecIdx) return sec;
          if (upd.backgroundImageStorageId || upd.backgroundImageUrl !== undefined) {
            return {
              ...sec,
              ...(upd.name ? { name: upd.name } : {}),
              ...(upd.backgroundColor ? { backgroundColor: upd.backgroundColor } : {}),
              ...(upd.backgroundGradient !== undefined
                ? { backgroundGradient: upd.backgroundGradient }
                : {}),
              ...(upd.backgroundImageStorageId
                ? { backgroundImageStorageId: upd.backgroundImageStorageId }
                : {}),
              ...(upd.backgroundImageUrl !== undefined
                ? { backgroundImageUrl: upd.backgroundImageUrl }
                : {}),
              overlayOpacity: sec.overlayOpacity ?? 0.42,
            };
          }
          if (upd.blueprint || upd.items || upd.faqItems) {
            return buildSectionFromAiPatch(
              {
                ...upd,
                name: upd.name ?? sec.name,
                backgroundColor: upd.backgroundColor ?? sec.backgroundColor,
                accentColor: upd.accentColor ?? patch.accentColor ?? prevState.accentColor,
              },
              idx,
            );
          }
          return {
            ...sec,
            ...(upd.name ? { name: upd.name } : {}),
            ...(upd.backgroundColor ? { backgroundColor: upd.backgroundColor } : {}),
            ...(upd.backgroundGradient !== undefined
              ? { backgroundGradient: upd.backgroundGradient }
              : {}),
            elements: sec.elements.map((el) => {
              if (el.role === "headline" && upd.headline !== undefined) {
                return { ...el, text: upd.headline };
              }
              if (el.role === "subheadline" && upd.subheadline !== undefined) {
                return { ...el, text: upd.subheadline };
              }
              if (el.role === "eyebrow" && upd.eyebrow !== undefined) {
                return { ...el, text: upd.eyebrow };
              }
              if (el.role === "body" && upd.body !== undefined) {
                return { ...el, text: upd.body };
              }
              if (el.role === "cta" && upd.ctaLabel !== undefined) {
                return { ...el, text: upd.ctaLabel };
              }
              return el;
            }),
          };
        });
      }

      const defaultBlankSlug = officialBusinessNameRef.current
        ? buildBusinessPrefixedLandingSlug("new-landing-page", officialBusinessNameRef.current)
        : "new-landing-page";
      const hasCustomTitle =
        Boolean(prevState.pageId) ||
        (prevState.title.trim().length > 0 &&
          prevState.title.trim().toLowerCase() !== "new landing page");
      const hasCustomSlug =
        Boolean(prevState.pageId) ||
        slugManuallyEditedRef.current ||
        (prevState.slug.trim().length > 0 &&
          prevState.slug.trim().toLowerCase() !== "new-landing-page" &&
          prevState.slug.trim().toLowerCase() !== defaultBlankSlug);
      const nextTitle = !hasCustomTitle && patch.title ? patch.title : prevState.title;
      const rawNextSlug = !hasCustomSlug && (patch.slug || patch.title)
        ? (patch.slug || patch.title!)
        : null;
      const nextSlug = rawNextSlug
        ? officialBusinessNameRef.current
          ? buildBusinessPrefixedLandingSlug(rawNextSlug, officialBusinessNameRef.current)
          : slugifyLandingSlug(rawNextSlug)
        : prevState.slug;

      const nextState: EditableLandingPage = {
        ...prevState,
        renderMode: nextRenderMode,
        ...(nextRenderMode === "html"
          ? {
              htmlContent: nextHtmlContent,
              cssContent: nextCssContent,
              googleFonts: nextGoogleFonts,
            }
          : {}),
        ...(patch.referenceUrl ? { referenceUrl: patch.referenceUrl } : {}),
        ...(patch.referenceMode ? { referenceMode: patch.referenceMode } : {}),
        title: nextTitle,
        slug: nextSlug,
        seoTitle: patch.seoTitle ?? prevState.seoTitle,
        seoDescription: patch.seoDescription ?? prevState.seoDescription,
        accentColor: patch.accentColor ?? prevState.accentColor,
        showNavigation:
          patch.showNavigation !== undefined
            ? patch.showNavigation
            : prevState.showNavigation,
        resizeInMobile:
          patch.resizeInMobile !== undefined
            ? patch.resizeInMobile
            : prevState.resizeInMobile,
        ...(patch.floatingChatbotSlug !== undefined
          ? { floatingChatbotSlug: patch.floatingChatbotSlug }
          : {}),
        ...(patch.floatingWhatsappSlug !== undefined
          ? { floatingWhatsappSlug: patch.floatingWhatsappSlug }
          : {}),
        sections: nextSections,
      };

      const undo = () => {
        setFormState(prevState);
        setViewMode(prevView);
        setCanvasMode(prevCanvasMode);
        setActiveSectionIndex(prevSecIdx);
        setUndoStack((u) => u.slice(0, -1));
        setRedoStack((r) => [...r.slice(-24), nextState]);
        setAiUndoHighlight(false);
      };

      setUndoStack((u) => [...u.slice(-24), prevState]);
      setRedoStack([]);
      setAiUndoHighlight(true);
      setViewMode("studio");
      if (shouldSwitchToPreview) {
        setCanvasMode("preview");
      }
      if (nextHtmlContent.trim().length > 0 || nextSections.length > 0) {
        setAwaitingGiaDraft(false);
      }
      setDirty(true);
      setFormState(nextState);
      setActiveSectionIndex(
        Math.min(prevSecIdx, Math.max(0, nextSections.length - 1)),
      );

      if (patch.saveDraft) {
        void saveFnRef.current("draft", nextState);
      } else {
        toast.success(
          patch.summary ||
            (nextRenderMode === "html"
              ? "Page updated — review in Preview or switch to Edit!"
              : "AI drafted updates onto your page"),
          { action: { label: "Undo", onClick: undo } },
        );
      }
      return undo;
    };
    applyLandingPatchRef.current = applyPatchFn;
    return bridge.registerBuildTarget({
      id: `crm-landing-${workspaceId}`,
      tab: "crm-landing",
      label: "Landing Page Studio",
      applyPatch: applyPatchFn,
    });
  }, [bridge, workspaceId, awaitingDraftHydration, buildEditableFromDoc, setUrlPageId]);

  const lastConsumedExtIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!pendingExternalPatch) return;
    if (lastConsumedExtIdRef.current === pendingExternalPatch.id) return;
    lastConsumedExtIdRef.current = pendingExternalPatch.id;
    onConsumeExternalPatch?.();
    let parsed: unknown;
    try {
      parsed = JSON.parse(pendingExternalPatch.patchJson);
    } catch {
      return;
    }
    queueMicrotask(() => {
      applyLandingPatchRef.current(parsed);
    });
  }, [pendingExternalPatch, onConsumeExternalPatch]);

  const commitPageWithUndo = useCallback(
    (next: EditableLandingPage) => {
      setUndoStack((u) => [...u.slice(-24), formState]);
      setRedoStack([]);
      setFormState(next);
      setDirty(true);
    },
    [formState],
  );

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1]!;
    setUndoStack((u) => {
      const rest = u.slice(0, -1);
      if (rest.length === 0) setAiUndoHighlight(false);
      return rest;
    });
    setRedoStack((r) => [...r.slice(-24), formState]);
    setFormState(prev);
    setDirty(true);
    toast.success("Undid last change");
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1]!;
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u.slice(-24), formState]);
    setFormState(next);
    setDirty(true);
    toast.success("Redid change");
  };

  const openBlankStudio = (opts?: {
    title?: string;
    slug?: string;
    referenceUrl?: string;
    initialCanvasMode?: LandingStudioCanvasMode;
    openChat?: boolean;
  }) => {
    const resolvedTitle =
      opts?.title?.trim() ||
      (slotHandoff.hasSlotHandoff && slotHandoff.draftTitle
        ? slotHandoff.draftTitle
        : undefined);
    setFormState(
      createBlankLandingPage({
        title: resolvedTitle,
        slug: opts?.slug,
        referenceUrl: opts?.referenceUrl,
        brandKit,
        businessName: officialBusinessName,
      }),
    );
    setActiveSectionIndex(0);
    setUndoStack([]);
    setRedoStack([]);
    setAiUndoHighlight(false);
    setSlugManuallyEdited(Boolean(opts?.slug));
    setDirty(false);
    setPreviewOpen(false);
    setCodeDrawerOpen(false);
    setBrowserLiveContext(undefined);
    setAwaitingGiaDraft(false);
    setCanvasMode(opts?.initialCanvasMode ?? "preview");
    setInspectorTab("sections");
    setInspectorOpen(true);
    if (requestedPageId) {
      suppressUrlRestoreRef.current = requestedPageId;
    }
    hydratedPageIdFromUrlRef.current = null;
    setUrlPageId(null);
    setViewMode("studio");
    if (opts?.openChat) {
      onOpenBlankStudio?.();
    }
  };

  const exitStudioToHome = useCallback(
    (opts: { clearDraft: boolean }) => {
      if (requestedPageId) {
        suppressUrlRestoreRef.current = requestedPageId;
      }
      setLeaveConfirmOpen(false);
      setViewMode("home");
      setBrowserLiveContext(undefined);
      setAwaitingGiaDraft(false);
      setCodeDrawerOpen(false);
      hydratedPageIdFromUrlRef.current = null;
      resumedDraftFlagRef.current = false;
      if (opts.clearDraft) {
        bridge?.clearActiveLandingDraft?.(workspaceId);
      }
      setUnsavedDraftVersion((v) => v + 1);
      setUrlPageId(null);
    },
    [requestedPageId, bridge, workspaceId, setUrlPageId],
  );

  const handleBackToHome = () => {
    const hasContent =
      Boolean(formState.htmlContent?.trim()) || formState.sections.length > 0;
    const hasUnsaved = dirty || (!formState.pageId && hasContent);
    if (hasUnsaved) {
      setLeaveConfirmOpen(true);
      return;
    }
    exitStudioToHome({ clearDraft: true });
  };

  const handleSaveAndLeave = async () => {
    const ok = await handleSave("draft");
    if (ok) {
      exitStudioToHome({ clearDraft: true });
    }
  };

  const handleResumeUnsavedDraft = () => {
    const stored = bridge?.getActiveLandingDraft?.(workspaceId);
    if (!stored) {
      setUnsavedDraftVersion((v) => v + 1);
      return;
    }
    if (stored.pageId) {
      const match = pages.find((p) => p._id === stored.pageId);
      if (!match) {
        bridge?.clearActiveLandingDraft?.(workspaceId);
        setUnsavedDraftVersion((v) => v + 1);
        toast.warning(
          `Could not reopen "${stored.title}" — the saved page may have been deleted.`,
        );
        return;
      }
      let restoredDraft: EditableLandingPage | undefined;
      if (stored.draftStateJson) {
        try {
          restoredDraft = JSON.parse(stored.draftStateJson) as EditableLandingPage;
        } catch {
          restoredDraft = undefined;
        }
      }
      suppressUrlRestoreRef.current = null;
      hydratedPageIdFromUrlRef.current = match._id;
      setUrlPageId(match._id);
      loadPageDoc(match, {
        restoredDraft,
        isDirty: Boolean(restoredDraft ?? stored.hasUnsavedChanges),
      });
      return;
    }
    let parsedUnsaved: EditableLandingPage | null = null;
    if (stored.draftStateJson) {
      try {
        parsedUnsaved = JSON.parse(stored.draftStateJson) as EditableLandingPage;
      } catch {
        parsedUnsaved = null;
      }
    }
    if (!parsedUnsaved) {
      bridge?.clearActiveLandingDraft?.(workspaceId);
      setUnsavedDraftVersion((v) => v + 1);
      toast.warning("That unsaved draft could not be restored.");
      return;
    }
    suppressUrlRestoreRef.current = null;
    hydratedPageIdFromUrlRef.current = null;
    resumedDraftFlagRef.current = true;
    setFormState(parsedUnsaved);
    setActiveSectionIndex(0);
    setUndoStack([]);
    setRedoStack([]);
    setAiUndoHighlight(false);
    setSlugManuallyEdited(true);
    setDirty(true);
    setPreviewOpen(false);
    setCodeDrawerOpen(false);
    setBrowserLiveContext(undefined);
    setAwaitingGiaDraft(false);
    setCanvasMode("preview");
    setInspectorTab("sections");
    setInspectorOpen(true);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("page");
        next.set("resumeDraft", "1");
        return next;
      },
      { replace: true },
    );
    setViewMode("studio");
  };

  const handleDiscardUnsavedDraft = () => {
    bridge?.clearActiveLandingDraft?.(workspaceId);
    setUnsavedDraftVersion((v) => v + 1);
    toast.success("Discarded unsaved draft");
  };

  const unsavedDraftBanner = useMemo(() => {
    void unsavedDraftVersion;
    if (viewMode !== "home") return null;
    const stored = bridge?.getActiveLandingDraft?.(workspaceId);
    if (!stored || !stored.hasUnsavedChanges || !stored.draftStateJson) {
      return null;
    }
    if (stored.pageId && data !== undefined && !pages.some((p) => p._id === stored.pageId)) {
      return null;
    }
    return {
      pageId: stored.pageId,
      title: stored.title,
      slug: stored.slug,
      updatedAt: stored.updatedAt,
    };
  }, [unsavedDraftVersion, viewMode, bridge, workspaceId, data, pages]);

  const handleImportCanvasDraft = async (draft: ImportableCanvasHtmlDraft) => {
    const extracted = extractCanvasHtmlDraftForStudio(draft.content);
    const title =
      draft.title.trim() ||
      extracted.detectedTitle ||
      (slotHandoff.hasSlotHandoff && slotHandoff.draftTitle
        ? slotHandoff.draftTitle
        : "Imported Landing Page");
    const base = createBlankLandingPage({
      title,
      brandKit,
      businessName: officialBusinessName,
    });
    const nextDraft: EditableLandingPage = {
      ...base,
      renderMode: "html",
      title,
      htmlContent: extracted.htmlContent,
      cssContent: extracted.cssContent,
      googleFonts: extracted.googleFonts,
      status: "draft",
    };
    setFormState(nextDraft);
    setActiveSectionIndex(0);
    setUndoStack([]);
    setRedoStack([]);
    setAiUndoHighlight(false);
    setSlugManuallyEdited(false);
    setCanvasMode("preview");
    setInspectorTab("sections");
    setInspectorOpen(true);
    setBrowserLiveContext(undefined);
    setAwaitingGiaDraft(false);
    setViewMode("studio");
    await handleSave("draft", nextDraft);
    toast.success(
      `Imported "${title}" into Landing Page Studio as a Draft (not published).`,
    );
  };

  const handleDeleteCanvasDraft = async (itemId: Id<"projectCanvasItems">) => {
    await removeCanvasItem({ itemId });
    toast.success("Deleted Project Canvas tab");
  };

  const handleOpenPageById = (pageId: Id<"landingPages">) => {
    const doc = pages.find((p) => p._id === pageId);
    if (!doc) return;
    const stored = bridge?.getActiveLandingDraft?.(workspaceId);
    let restoredDraft: EditableLandingPage | undefined;
    if (
      stored?.pageId === pageId &&
      stored.hasUnsavedChanges &&
      stored.draftStateJson
    ) {
      try {
        restoredDraft = JSON.parse(stored.draftStateJson) as EditableLandingPage;
      } catch {
        restoredDraft = undefined;
      }
    }
    suppressUrlRestoreRef.current = null;
    hydratedPageIdFromUrlRef.current = pageId;
    setUrlPageId(pageId);
    loadPageDoc(doc, {
      restoredDraft,
      isDirty: Boolean(restoredDraft),
    });
  };

  const handleStartFromIdea = (
    prompt: string,
    opts?: { title?: string; referenceUrl?: string },
  ) => {
    openBlankStudio({
      title: opts?.title,
      referenceUrl: opts?.referenceUrl,
      initialCanvasMode: "preview",
      openChat: false,
    });
    if (onStartInterview) {
      setAwaitingGiaDraft(true);
      onStartInterview(prompt);
    }
  };

  const handleStartGiaGuided = (
    prompt: string,
    opts?: { title?: string; referenceUrl?: string },
  ) => {
    openBlankStudio({
      title: opts?.title,
      referenceUrl: opts?.referenceUrl,
      initialCanvasMode: "preview",
      openChat: false,
    });
    if (onStartGiaGuided) {
      setAwaitingGiaDraft(true);
      onStartGiaGuided(prompt);
    } else {
      onQueuePrompt?.(prompt);
    }
  };

  const handleOpenReferenceBrowser = (url?: string) => {
    openBlankStudio({
      referenceUrl: url,
      initialCanvasMode: "reference",
      openChat: true,
    });
  };

  const handleExportHtml = () => {
    const html = exportLandingPageToStandaloneHtml(formState);
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slugifyLandingSlug(formState.slug || formState.title)}.html`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Downloaded HTML page file!");
  };

  const copyLiveUrl = async (slug: string) => {
    const url = `${window.location.origin}/p/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSlug(slug);
      window.setTimeout(() => setCopiedSlug(null), 1800);
      toast.success(`Copied ${url}`);
    } catch {
      toast.error("Could not copy link");
    }
  };

  const handleUnpublishConfirm = async () => {
    if (!formState.pageId) return;
    setUnpublishing(true);
    try {
      const res = await unpublishPage({
        workspaceId,
        pageId: formState.pageId,
      });
      setFormState((prev) => ({
        ...prev,
        status: res.status,
      }));
      setUnpublishConfirmOpen(false);
      toast.success(
        `Unpublished "/p/${res.slug}" — visitors can no longer view it, and your draft is safely saved.`,
      );
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not unpublish landing page"));
    } finally {
      setUnpublishing(false);
    }
  };

  const handleDuplicateById = async (pageId: Id<"landingPages">) => {
    try {
      await duplicatePage({ workspaceId, pageId });
      toast.success("Page duplicated");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not duplicate page"));
    }
  };

  const handleDeleteById = async (pageId: Id<"landingPages">) => {
    await deletePage({ workspaceId, pageId });
    toast.success("Landing page deleted");
    const stored = bridge?.getActiveLandingDraft?.(workspaceId);
    if (stored?.pageId === pageId) {
      bridge?.clearActiveLandingDraft?.(workspaceId);
      setUnsavedDraftVersion((v) => v + 1);
    }
    if (formState.pageId === pageId) {
      exitStudioToHome({ clearDraft: true });
    }
  };

  const shouldEnforceBusinessPrefix =
    !formState.publishedSnapshot && formState.status !== "published";

  const prePublishAudit = useMemo(
    () =>
      runLandingPrePublishCheck(formState, {
        forms,
        whatsappLinks,
        bookingPages,
        businessName: shouldEnforceBusinessPrefix ? officialBusinessName : undefined,
      }),
    [
      formState,
      forms,
      whatsappLinks,
      bookingPages,
      shouldEnforceBusinessPrefix,
      officialBusinessName,
    ],
  );

  const livePublicUrl =
    typeof window !== "undefined" && formState.slug
      ? `${window.location.origin}/p/${formState.slug}`
      : null;

  const linkedCampaignName = campaigns.find((c) => c._id === formState.campaignId)?.name;

  if (viewMode === "studio") {
    const isLegacyCanva = formState.renderMode !== "html";
    return (
      <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background">
        <LandingStudioHeader
          title={formState.title}
          slug={formState.slug}
          status={formState.status}
          dirty={dirty}
          saving={saving}
          canUndo={undoStack.length > 0}
          canRedo={redoStack.length > 0}
          aiUndoHighlight={aiUndoHighlight}
          canvasMode={canvasMode}
          isLegacyCanva={isLegacyCanva}
          campaignName={linkedCampaignName}
          businessName={officialBusinessName}
          enforceBusinessPrefix={shouldEnforceBusinessPrefix}
          slugManuallyEdited={slugManuallyEdited}
          copiedSlug={copiedSlug}
          onBack={handleBackToHome}
          onRenameTitle={(nextTitle) => {
            setDirty(true);
            setFormState((prev) => ({
              ...prev,
              title: nextTitle,
              slug: slugManuallyEdited
                ? prev.slug
                : officialBusinessName && shouldEnforceBusinessPrefix
                  ? buildBusinessPrefixedLandingSlug(nextTitle, officialBusinessName)
                  : slugifyLandingSlug(nextTitle),
            }));
          }}
          onChangeSlug={(nextSlug) => {
            setSlugManuallyEdited(true);
            setDirty(true);
            setFormState((prev) => ({
              ...prev,
              slug: nextSlug,
            }));
          }}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onChangeCanvasMode={(mode) => {
            setCanvasMode(mode);
            if (mode !== "reference") setBrowserLiveContext(undefined);
          }}
          onAskAi={() =>
            onQueuePrompt?.(
              isLegacyCanva
                ? `Please refine the "${formState.title}" landing page (active section: "${formState.sections[activeSectionIndex]?.name ?? "Home"}"). I want to adjust: `
                : `Please refine my "${formState.title}" landing page (colors, layout, motion, or wording). I want to change: `,
            )
          }
          onSaveDraft={() => void handleSave("draft")}
          onOpenPublishDialog={() => setPublishDialogOpen(true)}
          onRequestUnpublish={
            formState.pageId && formState.status === "published"
              ? () => setUnpublishConfirmOpen(true)
              : undefined
          }
          onCopyLiveUrl={() => void copyLiveUrl(formState.slug)}
          onExportHtml={handleExportHtml}
          onOpenCodeDrawer={
            !isLegacyCanva ? () => setCodeDrawerOpen((v) => !v) : undefined
          }
          onOpenVersionsTab={
            !isLegacyCanva
              ? () => {
                  setCanvasMode("edit");
                  setInspectorTab("extras");
                  setInspectorOpen(true);
                }
              : undefined
          }
          onOpenReferenceBrowser={
            !isLegacyCanva ? () => setCanvasMode("reference") : undefined
          }
          onDuplicate={
            formState.pageId
              ? () => void handleDuplicateById(formState.pageId!)
              : undefined
          }
          onDelete={
            formState.pageId
              ? () => handleDeleteById(formState.pageId!)
              : undefined
          }
        />

        {!isLegacyCanva ? (
          <LandingHtmlEditor
            workspaceId={workspaceId}
            page={formState}
            editorMode={canvasMode}
            viewport={viewport}
            onViewportChange={setViewport}
            inspectorTab={inspectorTab}
            onInspectorTabChange={setInspectorTab}
            inspectorOpen={inspectorOpen}
            onInspectorOpenChange={setInspectorOpen}
            campaigns={campaigns}
            onExitReferenceMode={() => {
              setCanvasMode("preview");
              setBrowserLiveContext(undefined);
            }}
            codeDrawerOpen={codeDrawerOpen}
            onCodeDrawerOpenChange={setCodeDrawerOpen}
            onChangePage={(next) => {
              setFormState(next);
              setDirty(true);
            }}
            onCommitPage={commitPageWithUndo}
            onUndoSnapshotPush={(snap) => {
              setUndoStack((u) => [...u.slice(-24), snap]);
              setRedoStack([]);
              setDirty(true);
            }}
            onUploadImage={handleUploadImage}
            onAskAiArtwork={(hint) =>
              onQueuePrompt?.(
                `Please generate a high-resolution image for "${hint}" on my "${formState.title}" landing page (clean visual composition, keep text off the image). Style: `,
              )
            }
            onAskAgentSection={(secName, secId) =>
              onQueuePrompt?.(
                `Please redesign ONLY section "${secName}" (sectionId="${secId}") on my "${formState.title}" landing page using \`replaceSectionHtml\`. Improvements wanted: `,
              )
            }
            onQueuePrompt={onQueuePrompt}
            onStartPrompt={(prompt) => onStartInterview?.(prompt)}
            isBuildingWithGia={awaitingGiaDraft}
            onDismissBuildingWithGia={() => setAwaitingGiaDraft(false)}
            onBrowserContextChange={setBrowserLiveContext}
            onViewportMetricsChange={setPreviewMetricsSummary}
            selectedImageTargetRef={selectedHtmlImageTargetRef}
            assets={{ forms, whatsappLinks, chatbots, bookingPages }}
            brandKit={brandKit}
          />
        ) : (
          <LandingCanvaEditor
            page={formState}
            activeSectionIndex={activeSectionIndex}
            onSelectSectionIndex={setActiveSectionIndex}
            onChangePage={(next) => {
              setFormState(next);
              setDirty(true);
            }}
            onCommitPage={commitPageWithUndo}
            onUndoSnapshotPush={(snap) => {
              setUndoStack((u) => [...u.slice(-24), snap]);
              setRedoStack([]);
              setDirty(true);
            }}
            onUploadImage={handleUploadImage}
            onAskAiArtwork={(secName) =>
              onQueuePrompt?.(
                `Please generate a matching high-resolution background image for the "${secName}" section of my "${formState.title}" landing page (keep text off the image). Style direction: `,
              )
            }
            onPublish={() => void handleSave("published")}
            publishing={saving}
            previewOpen={previewOpen}
            onPreviewOpenChange={setPreviewOpen}
            assets={{ forms, whatsappLinks, chatbots }}
            livePublicUrl={livePublicUrl}
          />
        )}

        <LandingPrePublishDialog
          open={publishDialogOpen}
          onOpenChange={setPublishDialogOpen}
          pageTitle={formState.title}
          pageSlug={formState.slug}
          isAlreadyPublished={formState.status === "published"}
          audit={prePublishAudit}
          publishing={saving}
          unpublishing={unpublishing}
          onConfirmPublish={() => void handleSave("published")}
          onRequestUnpublish={
            formState.pageId && formState.status === "published"
              ? () => setUnpublishConfirmOpen(true)
              : undefined
          }
          onAskAiToFix={(prompt) => onStartInterview?.(prompt)}
        />

        <AlertDialog
          open={unpublishConfirmOpen}
          onOpenChange={(next) => !unpublishing && setUnpublishConfirmOpen(next)}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Unpublish this landing page?</AlertDialogTitle>
              <AlertDialogDescription>
                Visitors will immediately stop seeing{" "}
                <code className="rounded bg-muted px-1 font-mono text-xs text-foreground">
                  /p/{formState.slug}
                </code>
                . Your page content, design, and URL stay saved as a Draft so you can
                keep previewing internally and republish at the exact same address anytime.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={unpublishing}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                disabled={unpublishing}
                onClick={(e) => {
                  e.preventDefault();
                  void handleUnpublishConfirm();
                }}
                className="bg-amber-600 text-white hover:bg-amber-700"
              >
                {unpublishing ? "Unpublishing…" : "Unpublish to Draft"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <AlertDialog
          open={leaveConfirmOpen}
          onOpenChange={(next) => !saving && setLeaveConfirmOpen(next)}
        >
          <AlertDialogContent className="sm:max-w-xl">
            <AlertDialogHeader>
              <AlertDialogTitle>Save your unsaved landing page?</AlertDialogTitle>
              <AlertDialogDescription>
                &ldquo;{formState.title.trim() || "New Landing Page"}&rdquo; has
                unsaved changes. Save it as a draft to keep it permanently, or
                keep working later and resume it from the banner on Landing
                Pages.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <button
                type="button"
                disabled={saving}
                onClick={() => exitStudioToHome({ clearDraft: true })}
                className="cursor-pointer self-center text-xs font-medium text-destructive underline-offset-4 hover:underline disabled:opacity-50 sm:mr-auto sm:self-auto"
              >
                Discard Changes
              </button>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
                <AlertDialogCancel disabled={saving}>
                  Stay in Editor
                </AlertDialogCancel>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => exitStudioToHome({ clearDraft: false })}
                  className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md border border-border bg-background px-3.5 text-sm font-medium whitespace-nowrap text-foreground transition-colors hover:bg-accent disabled:opacity-50"
                >
                  Keep Working Later
                </button>
                <AlertDialogAction
                  disabled={saving}
                  onClick={(e) => {
                    e.preventDefault();
                    void handleSaveAndLeave();
                  }}
                  className="whitespace-nowrap"
                >
                  {saving ? "Saving…" : "Save & Leave"}
                </AlertDialogAction>
              </div>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    );
  }

  return (
    <LandingStudioHome
      workspaceId={workspaceId}
      pages={pages}
      campaigns={campaigns}
      brandKit={brandKit}
      loading={data === undefined}
      copiedSlug={copiedSlug}
      unsavedDraft={unsavedDraftBanner}
      onResumeUnsavedDraft={handleResumeUnsavedDraft}
      onDiscardUnsavedDraft={handleDiscardUnsavedDraft}
      onOpenPage={handleOpenPageById}
      onCreateBlank={(opts) =>
        openBlankStudio({
          title: opts?.title,
          slug: opts?.slug,
          initialCanvasMode: "preview",
          openChat: true,
        })
      }
      onStartFromIdea={handleStartFromIdea}
      onStartGiaGuided={handleStartGiaGuided}
      onOpenReferenceBrowser={handleOpenReferenceBrowser}
      onDuplicatePage={handleDuplicateById}
      onDeletePage={handleDeleteById}
      onCopyLiveUrl={(slug) => void copyLiveUrl(slug)}
      importableCanvasDrafts={importableCanvasDrafts ?? []}
      onImportCanvasDraft={handleImportCanvasDraft}
      onDeleteCanvasDraft={handleDeleteCanvasDraft}
    />
  );
}
