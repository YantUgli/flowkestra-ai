import { useEffect, useMemo, useRef, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { useSearchParams } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteDialog } from "@/components/confirm-delete.tsx";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import type { SocialPostPatchPayload } from "@/convex/lib/marketing_studio_tools.ts";
import { useOptionalWorkspaceEditorBridge } from "../../_lib/workspace-editor-bridge-core.ts";
import type { SocialPostRecord } from "./social-calendar-view.tsx";
import {
  generateDefaultElementsForSlide,
  syncAiSlideFieldsIntoElements,
} from "./social-canvas-types.ts";
import { SocialCanvaEditor } from "./social-canva-editor.tsx";
import { SocialPlatformPreview } from "./social-post-preview.tsx";
import type {
  EditableSocialSlide,
  SocialAspectRatio,
  SocialLayoutStyle,
  SocialPlatform,
  SocialStatus,
} from "./social-templates.ts";
import {
  BrandLookDialog,
  MatchStyleDialog,
  UploadBrandTemplateDialog,
  type MediaStyleReferenceItem,
} from "./media-studio/media-studio-dialogs.tsx";
import { MediaStudioHeader } from "./media-studio/media-studio-header.tsx";
import {
  MediaStudioHome,
  type MediaCustomTemplateCard,
} from "./media-studio/media-studio-home.tsx";
import { MediaStudioInspector } from "./media-studio/media-studio-inspector.tsx";
import {
  applyCarouselFlow,
  applySmartResize,
  buildBlankPostState,
  buildBrandMoods,
  buildCleanSlide,
  deriveBrandHandle,
  downloadSlidesBatchPng,
  ensureReadableTextColor,
  makeSlideId,
  MEDIA_QUICK_STARTS,
  normalizeHex,
  PLATFORM_DEFAULT_RATIO,
  PLATFORM_LABELS,
  serializeElementsForMutation,
  type MediaBrandIdentity,
  type MediaInspectorTab,
  type MediaMoodPreset,
  type MediaPostFormState,
  type MediaQuickStart,
  type MediaStudioView,
} from "./media-studio/media-studio-types.ts";
import { useCampaignSlotHandoff } from "./shared/use-campaign-slot-handoff.ts";

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read image file"));
    reader.readAsDataURL(file);
  });
}

function recordSlideToEditable(
  slide: SocialPostRecord["slides"][number],
): EditableSocialSlide {
  return {
    id: slide.id,
    eyebrow: slide.eyebrow ?? "",
    headline: slide.headline,
    body: slide.body ?? "",
    cta: slide.cta ?? "",
    imageStorageId: slide.imageStorageId,
    imageUrl: slide.imageUrl,
    backgroundColor: slide.backgroundColor,
    textColor: slide.textColor,
    accentColor: slide.accentColor,
    layout: slide.layout,
    overlayOpacity: slide.overlayOpacity ?? 0.48,
    ...(slide.elements ? { elements: slide.elements } : {}),
  };
}

const INSPECTOR_SECTION_LABELS: Record<MediaInspectorTab, string> = {
  slide: "Slides",
  look: "Design",
  caption: "Post & Extras",
};

export default function SocialTab({
  workspaceId,
  onStudioContextChange,
  onStudioModeChange,
  onQueuePrompt,
  onStartGiaGuided,
  onGreetGia,
}: {
  workspaceId: Id<"workspaces">;
  onStudioContextChange?: (summary: string | undefined) => void;
  onStudioModeChange?: (inStudio: boolean) => void;
  onQueuePrompt?: (prompt: string) => void;
  onStartGiaGuided?: (prompt: string) => void;
  onGreetGia?: (focusedLabel: string) => void;
}) {
  const data = useQuery(api.social.listSocialWorkspaceData, { workspaceId });
  const businessIdentity = useQuery(api.workspaces.getBusinessIdentity, {
    workspaceId,
  });
  const marketingProjects = useQuery(api.marketing.listMarketingProjects, {
    workspaceId,
  });

  const upsertPost = useMutation(api.social.upsertSocialPost);
  const deletePost = useMutation(api.social.deleteSocialPost);
  const generateUploadUrl = useMutation(api.social.generateSocialMediaUploadUrl);
  const saveCustomTemplate = useMutation(api.social.saveCustomTemplate);
  const deleteCustomTemplate = useMutation(api.social.deleteCustomTemplate);
  const saveStyleReference = useMutation(api.social.saveStyleReference);
  const deleteStyleReference = useMutation(api.social.deleteStyleReference);

  const draftWithAi = useAction(api.social.draftPostWithAi);
  const remixWithAi = useAction(api.social.remixPostForPlatform);
  const extractStyleWithAi = useAction(api.social.extractStyleReferenceWithAi);
  const generateSlideVisual = useAction(api.social.generateSlideVisualWithAi);

  const [searchParams, setSearchParams] = useSearchParams();
  const deepLinkPostId = searchParams.get("post");
  const deepLinkDate = searchParams.get("date");
  const handledDeepLinkRef = useRef<string | null>(null);
  const slotHandoff = useCampaignSlotHandoff(workspaceId);

  const brand: MediaBrandIdentity = useMemo(() => {
    const businessName = businessIdentity?.businessName ?? "";
    const website = businessIdentity?.website ?? "";
    return {
      businessName,
      handle: deriveBrandHandle(businessName, website),
      accentColor: normalizeHex(businessIdentity?.accentColor, "#2563eb"),
      logoUrl: businessIdentity?.logoLightUrl || businessIdentity?.logoDarkUrl || "",
      tagline: businessIdentity?.tagline ?? "",
    };
  }, [businessIdentity]);

  const brandMoods = useMemo(
    () => buildBrandMoods(brand.accentColor),
    [brand.accentColor],
  );

  const campaigns = useMemo(() => {
    const list: Array<{ id: string; name: string }> = [];
    for (const row of marketingProjects?.campaigns ?? []) {
      if (row.marketingCampaignId) {
        list.push({ id: row.marketingCampaignId, name: row.name });
      }
    }
    return list;
  }, [marketingProjects]);

  const posts = useMemo(
    () => (data?.posts ?? []) as (SocialPostRecord & { campaignId?: string })[],
    [data?.posts],
  );
  const customTemplates = useMemo(
    () => (data?.customTemplates ?? []) as Array<MediaCustomTemplateCard & {
      imageStorageId: Id<"_storage">;
      defaultBackgroundColor: string;
      defaultTextColor: string;
      defaultAccentColor: string;
      elements?: EditableSocialSlide["elements"];
    }>,
    [data?.customTemplates],
  );
  const styleReferences = useMemo(
    () => (data?.styleReferences ?? []) as MediaStyleReferenceItem[],
    [data?.styleReferences],
  );

  const [view, setView] = useState<MediaStudioView>("home");
  const [canvasMode, setCanvasMode] = useState<"preview" | "edit">("edit");
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<MediaInspectorTab>("slide");
  const [editingPostId, setEditingPostId] =
    useState<Id<"socialPosts"> | null>(null);
  const editingPostPlatformRef = useRef<SocialPlatform | null>(null);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [formState, setFormState] = useState<MediaPostFormState>(() =>
    buildBlankPostState({
      quickStart: MEDIA_QUICK_STARTS[0]!,
      brand: {
        businessName: "",
        handle: "@yourbrand",
        accentColor: "#2563eb",
        logoUrl: "",
        tagline: "",
      },
    }),
  );
  const [dirty, setDirty] = useState(false);
  const [undoStack, setUndoStack] = useState<MediaPostFormState[]>([]);
  const [redoStack, setRedoStack] = useState<MediaPostFormState[]>([]);
  const [aiUndoHighlight, setAiUndoHighlight] = useState(false);

  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [aiCreating, setAiCreating] = useState(false);
  const [remixing, setRemixing] = useState(false);
  const [generatingImage, setGeneratingImage] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [extractingStyle, setExtractingStyle] = useState(false);
  const [uploadingTemplate, setUploadingTemplate] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);

  const [matchStyleOpen, setMatchStyleOpen] = useState(false);
  const [uploadTemplateOpen, setUploadTemplateOpen] = useState(false);
  const [brandLookOpen, setBrandLookOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [discardDialogOpen, setDiscardDialogOpen] = useState(false);

  const bridge = useOptionalWorkspaceEditorBridge();

  useEffect(() => {
    onStudioModeChange?.(view === "studio");
    return () => onStudioModeChange?.(false);
  }, [view, onStudioModeChange]);

  const safeSlideIdx = Math.min(
    activeSlideIndex,
    Math.max(0, formState.slides.length - 1),
  );
  const currentSlide = formState.slides[safeSlideIdx];

  const commitChange = (
    updater: (prev: MediaPostFormState) => MediaPostFormState,
    trackUndo = true,
  ) => {
    if (trackUndo) {
      setUndoStack((u) => [...u.slice(-24), formState]);
      setRedoStack([]);
    }
    setDirty(true);
    setFormState(updater);
  };

  const openCalendarTab = () => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("tab", "calendar");
        next.delete("post");
        next.delete("date");
        return next;
      },
      { replace: false },
    );
  };

  const clearDeepLinkParams = () => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("tab", "social");
        next.delete("post");
        next.delete("date");
        return next;
      },
      { replace: true },
    );
  };

  const openEditPost = (post: SocialPostRecord & { campaignId?: string }) => {
    setEditingPostId(post._id as Id<"socialPosts">);
    editingPostPlatformRef.current = post.platform;
    setActiveSlideIndex(0);
    setCanvasMode("edit");
    setInspectorTab("slide");
    setUndoStack([]);
    setRedoStack([]);
    setAiUndoHighlight(false);
    setDirty(false);
    setFormState({
      title: post.title,
      platform: post.platform,
      format: post.format,
      status: post.status,
      scheduledAt: post.scheduledAt ?? "",
      campaignId: post.campaignId,
      templateId: post.templateId,
      caption: post.caption,
      hashtagsText: post.hashtags.join(", "),
      videoScript: post.videoScript ?? "",
      brandHandle: post.brandHandle || brand.handle,
      aspectRatio: post.aspectRatio,
      carouselFlow: post.slides.length > 1,
      slides: post.slides.map((s) => {
        const mapped = recordSlideToEditable(s);
        return {
          ...mapped,
          elements:
            mapped.elements && mapped.elements.length > 0
              ? mapped.elements
              : generateDefaultElementsForSlide(
                  mapped,
                  post.brandHandle || brand.handle,
                ),
        };
      }),
    });
    setView("studio");
  };

  const startFromQuickStart = (
    quickStart: MediaQuickStart,
    scheduledDateKey?: string,
  ) => {
    setEditingPostId(null);
    editingPostPlatformRef.current = null;
    setActiveSlideIndex(0);
    setCanvasMode("edit");
    setInspectorTab("slide");
    setUndoStack([]);
    setRedoStack([]);
    setAiUndoHighlight(false);
    setDirty(true);
    const blank = buildBlankPostState({
      quickStart,
      brand,
      scheduledDateKey,
      mood: brandMoods[0],
    });
    setFormState(
      slotHandoff.hasSlotHandoff && slotHandoff.draftTitle
        ? { ...blank, title: slotHandoff.draftTitle }
        : blank,
    );
    setView("studio");
  };

  // Handle deep links from Posting Calendar (?tab=social&post=<id> or ?date=<YYYY-MM-DD>)
  useEffect(() => {
    const key = deepLinkPostId
      ? `post:${deepLinkPostId}`
      : deepLinkDate
        ? `date:${deepLinkDate}`
        : null;
    if (!key || handledDeepLinkRef.current === key) return;
    if (deepLinkPostId) {
      if (data === undefined) return;
      const found = posts.find((p) => p._id === deepLinkPostId);
      handledDeepLinkRef.current = key;
      if (found) {
        queueMicrotask(() => openEditPost(found));
      } else {
        queueMicrotask(() => setView("home"));
      }
      return;
    }
    if (deepLinkDate && /^\d{4}-\d{2}-\d{2}$/.test(deepLinkDate)) {
      handledDeepLinkRef.current = key;
      queueMicrotask(() =>
        startFromQuickStart(MEDIA_QUICK_STARTS[0]!, deepLinkDate),
      );
    }
  });

  // Sync context with Right-Pane GIA
  useEffect(() => {
    if (!onStudioContextChange) return;
    if (view !== "studio") {
      onStudioContextChange(
        `Active Screen: Media Studio Home (${posts.length} posts, ${customTemplates.length} brand templates, ${styleReferences.length} style references, brand color ${brand.accentColor}, handle ${brand.handle}). Help the user create scroll-stopping brand-locked posts or carousels.`,
      );
      return;
    }
    const captionPreview = formState.caption.trim().slice(0, 120);
    onStudioContextChange(
      [
        `Active Screen: Media Studio (${canvasMode} mode · section: ${INSPECTOR_SECTION_LABELS[inspectorTab]} · ${formState.platform} · ${formState.format} · ${formState.aspectRatio}).`,
        `Title: "${formState.title}" | Status: ${formState.status} | Slide ${safeSlideIdx + 1}/${formState.slides.length}`,
        currentSlide?.headline
          ? `Current slide headline: "${currentSlide.headline}"`
          : "",
        currentSlide?.body ? `Current slide body: "${currentSlide.body}"` : "",
        currentSlide?.cta ? `Current slide CTA: "${currentSlide.cta}"` : "",
        captionPreview ? `Caption preview: "${captionPreview}"` : "",
        `Brand color: ${brand.accentColor} | Handle: ${formState.brandHandle || brand.handle}`,
      ]
        .filter(Boolean)
        .join("\n"),
    );
  }, [
    onStudioContextChange,
    view,
    posts.length,
    customTemplates.length,
    styleReferences.length,
    brand.accentColor,
    brand.handle,
    canvasMode,
    inspectorTab,
    formState.platform,
    formState.format,
    formState.aspectRatio,
    formState.title,
    formState.status,
    formState.caption,
    formState.brandHandle,
    formState.slides.length,
    safeSlideIdx,
    currentSlide,
  ]);

  const uploadStorageFile = async (file: File) => {
    const uploadUrl = await generateUploadUrl({ workspaceId });
    const res = await fetch(uploadUrl, {
      method: "POST",
      headers: { "Content-Type": file.type || "application/octet-stream" },
      body: file,
    });
    if (!res.ok) throw new Error("Upload failed");
    const json = (await res.json()) as { storageId?: Id<"_storage"> };
    if (!json.storageId) throw new Error("No storage ID returned");
    return {
      storageId: json.storageId,
      previewUrl: URL.createObjectURL(file),
    };
  };

  const handleSavePost = async (
    target: MediaPostFormState = formState,
    statusOverride?: SocialStatus,
  ): Promise<boolean> => {
    setSaving(true);
    try {
      const wasCreating = !editingPostId;
      const savedTitle = target.title.trim() || "Untitled Post";
      const nextStatus = statusOverride ?? target.status;
      const hashtags = target.hashtagsText
        .split(/[,\s]+/)
        .map((h) => h.trim().replace(/^#+/, ""))
        .filter(Boolean)
        .slice(0, 15);

      const savedId = await upsertPost({
        workspaceId,
        postId: editingPostId ?? undefined,
        title: savedTitle,
        platform: target.platform,
        format: target.format,
        status: nextStatus,
        scheduledAt: target.scheduledAt.trim() || undefined,
        campaignId: target.campaignId
          ? (target.campaignId as Id<"marketingCampaigns">)
          : undefined,
        templateId: target.templateId,
        customTemplateId: target.customTemplateId
          ? (target.customTemplateId as Id<"socialCustomTemplates">)
          : undefined,
        styleRefId: target.styleRefId
          ? (target.styleRefId as Id<"socialStyleReferences">)
          : undefined,
        caption: target.caption,
        hashtags,
        videoScript: target.videoScript.trim() || undefined,
        brandHandle: target.brandHandle.trim() || brand.handle,
        aspectRatio: target.aspectRatio,
        slides: target.slides.map((s) => ({
          id: s.id,
          eyebrow: s.eyebrow || undefined,
          headline: s.headline.trim() || "Untitled slide",
          body: s.body || undefined,
          cta: s.cta || undefined,
          imageStorageId: s.imageStorageId
            ? (s.imageStorageId as Id<"_storage">)
            : undefined,
          backgroundColor: normalizeHex(s.backgroundColor, "#ffffff"),
          textColor: ensureReadableTextColor(
            s.backgroundColor,
            s.textColor,
          ),
          accentColor: normalizeHex(s.accentColor, brand.accentColor),
          layout: s.layout,
          overlayOpacity: s.overlayOpacity,
          ...(s.elements
            ? { elements: serializeElementsForMutation(s.elements) }
            : {}),
        })),
      });

      setEditingPostId(savedId);
      editingPostPlatformRef.current = target.platform;
      setFormState((prev) => ({ ...prev, status: nextStatus }));
      setDirty(false);
      toast.success(
        wasCreating ? "Post saved to Media Studio" : "Post saved",
      );
      if (wasCreating && slotHandoff.hasSlotHandoff) {
        handledDeepLinkRef.current = `post:${savedId}`;
        await slotHandoff.attachCreatedAsset({
          assetKind: "social_post",
          assetId: savedId,
          assetTitle: savedTitle,
          isLive: false,
          urlParamKey: "post",
        });
      }
      return true;
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save post"));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSendToCalendarInbox = async () => {
    setSaving(true);
    try {
      const target = formState;
      const savedTitle = target.title.trim() || "Untitled Post";
      const hashtags = target.hashtagsText
        .split(/[,\s]+/)
        .map((h) => h.trim().replace(/^#+/, ""))
        .filter(Boolean)
        .slice(0, 15);
      // If the user remixed to a different platform (or the post already has a
      // scheduled slot), create a fresh unscheduled copy in Posting Calendar Inbox
      // so the previous platform's post stays intact.
      const reusePostId =
        editingPostId !== null &&
        editingPostPlatformRef.current === target.platform &&
        !target.scheduledAt.trim()
          ? editingPostId
          : undefined;
      const savedId = await upsertPost({
        workspaceId,
        postId: reusePostId,
        title: savedTitle,
        platform: target.platform,
        format: target.format,
        status: "idea",
        scheduledAt: undefined,
        campaignId: target.campaignId
          ? (target.campaignId as Id<"marketingCampaigns">)
          : undefined,
        templateId: target.templateId,
        customTemplateId: target.customTemplateId
          ? (target.customTemplateId as Id<"socialCustomTemplates">)
          : undefined,
        styleRefId: target.styleRefId
          ? (target.styleRefId as Id<"socialStyleReferences">)
          : undefined,
        caption: target.caption,
        hashtags,
        videoScript: target.videoScript.trim() || undefined,
        brandHandle: target.brandHandle.trim() || brand.handle,
        aspectRatio: target.aspectRatio,
        slides: target.slides.map((s) => ({
          id: s.id,
          eyebrow: s.eyebrow || undefined,
          headline: s.headline.trim() || "Untitled slide",
          body: s.body || undefined,
          cta: s.cta || undefined,
          imageStorageId: s.imageStorageId
            ? (s.imageStorageId as Id<"_storage">)
            : undefined,
          backgroundColor: normalizeHex(s.backgroundColor, "#ffffff"),
          textColor: ensureReadableTextColor(s.backgroundColor, s.textColor),
          accentColor: normalizeHex(s.accentColor, brand.accentColor),
          layout: s.layout,
          overlayOpacity: s.overlayOpacity,
          ...(s.elements
            ? { elements: serializeElementsForMutation(s.elements) }
            : {}),
        })),
      });

      setEditingPostId(savedId);
      editingPostPlatformRef.current = target.platform;
      setFormState((prev) => ({ ...prev, status: "idea", scheduledAt: "" }));
      setDirty(false);
      if (!reusePostId && slotHandoff.hasSlotHandoff) {
        handledDeepLinkRef.current = `post:${savedId}`;
        await slotHandoff.attachCreatedAsset({
          assetKind: "social_post",
          assetId: savedId,
          assetTitle: savedTitle,
          isLive: false,
          urlParamKey: "post",
        });
      }
      toast.success(
        `Sent ${PLATFORM_LABELS[target.platform]} post to Posting Calendar Inbox`,
        {
          description: "Use Remix to adapt & send another platform.",
          action: { label: "Open Calendar", onClick: openCalendarTab },
        },
      );
    } catch (err) {
      toast.error(
        getErrorMessage(err, "Could not send to Posting Calendar Inbox"),
      );
    } finally {
      setSaving(false);
    }
  };

  // Register Center-Pane Build Control bridge for Right-Pane AI Agent
  const formStateRef = useRef(formState);
  const viewRef = useRef(view);
  const activeSlideIndexRef = useRef(safeSlideIdx);
  useEffect(() => {
    formStateRef.current = formState;
    viewRef.current = view;
    activeSlideIndexRef.current = safeSlideIdx;
  });

  useEffect(() => {
    if (!bridge) return;
    return bridge.registerBuildTarget({
      id: `crm-social-${workspaceId}`,
      tab: "crm-social",
      label: "Media Studio",
      applyPatch: (rawPatch: Record<string, unknown>) => {
        const patch = rawPatch as SocialPostPatchPayload;
        const prevState = formStateRef.current;
        const prevView = viewRef.current;
        const prevSlideIdx = activeSlideIndexRef.current;

        const baseSlide =
          prevState.slides[prevSlideIdx] ??
          prevState.slides[0] ??
          buildCleanSlide({ mood: brandMoods[0]!, brandHandle: brand.handle });

        let nextSlides = prevState.slides;
        if (patch.slides && patch.slides.length > 0) {
          nextSlides = patch.slides.map((s, idx) => {
            const existing = prevState.slides[idx] ?? baseSlide;
            const bg = s.backgroundColor ?? existing.backgroundColor;
            const text = ensureReadableTextColor(
              bg,
              s.textColor ?? existing.textColor,
            );
            const merged: EditableSocialSlide = {
              id: existing.id || makeSlideId(),
              eyebrow: s.eyebrow ?? existing.eyebrow,
              headline: s.headline ?? existing.headline,
              body: s.body ?? existing.body,
              cta: s.cta ?? existing.cta,
              imageStorageId:
                s.imageStorageId !== undefined
                  ? s.imageStorageId
                  : existing.imageStorageId,
              imageUrl:
                s.imageUrl !== undefined ? s.imageUrl : existing.imageUrl,
              backgroundColor: bg,
              textColor: text,
              accentColor: s.accentColor ?? existing.accentColor,
              layout: s.layout ?? existing.layout,
              overlayOpacity: existing.overlayOpacity ?? 0.48,
            };
            return {
              ...merged,
              elements: syncAiSlideFieldsIntoElements(
                existing.elements,
                {
                  ...(s.eyebrow !== undefined ? { eyebrow: s.eyebrow } : {}),
                  ...(s.headline !== undefined ? { headline: s.headline } : {}),
                  ...(s.body !== undefined ? { body: s.body } : {}),
                  ...(s.cta !== undefined ? { cta: s.cta } : {}),
                  ...(patch.brandHandle !== undefined
                    ? { brandHandle: patch.brandHandle }
                    : {}),
                  textColor: text,
                  accentColor: merged.accentColor,
                  hasImageBg: Boolean(merged.imageUrl),
                },
                merged,
              ),
            };
          });
        } else if (patch.updateActiveSlide) {
          const u = patch.updateActiveSlide;
          nextSlides = prevState.slides.map((s, idx) => {
            if (idx !== prevSlideIdx) return s;
            const bg = u.backgroundColor ?? s.backgroundColor;
            const text = ensureReadableTextColor(bg, u.textColor ?? s.textColor);
            const merged: EditableSocialSlide = {
              ...s,
              ...(u.eyebrow !== undefined ? { eyebrow: u.eyebrow } : {}),
              ...(u.headline !== undefined ? { headline: u.headline } : {}),
              ...(u.body !== undefined ? { body: u.body } : {}),
              ...(u.cta !== undefined ? { cta: u.cta } : {}),
              ...(u.imageStorageId !== undefined
                ? { imageStorageId: u.imageStorageId }
                : {}),
              ...(u.imageUrl !== undefined ? { imageUrl: u.imageUrl } : {}),
              backgroundColor: bg,
              textColor: text,
              accentColor: u.accentColor ?? s.accentColor,
              layout: u.layout ?? s.layout,
            };
            return {
              ...merged,
              elements: syncAiSlideFieldsIntoElements(
                s.elements,
                {
                  ...(u.eyebrow !== undefined ? { eyebrow: u.eyebrow } : {}),
                  ...(u.headline !== undefined ? { headline: u.headline } : {}),
                  ...(u.body !== undefined ? { body: u.body } : {}),
                  ...(u.cta !== undefined ? { cta: u.cta } : {}),
                  textColor: text,
                  accentColor: merged.accentColor,
                  hasImageBg: Boolean(merged.imageUrl),
                },
                merged,
              ),
            };
          });
        }

        const nextPlatform = patch.platform ?? prevState.platform;
        const nextState: MediaPostFormState = {
          ...prevState,
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          platform: nextPlatform,
          format: patch.format ?? prevState.format,
          aspectRatio:
            patch.aspectRatio ??
            (patch.platform && patch.platform !== prevState.platform
              ? PLATFORM_DEFAULT_RATIO[patch.platform]
              : prevState.aspectRatio),
          ...(patch.status !== undefined ? { status: patch.status } : {}),
          ...(patch.scheduledAt !== undefined
            ? { scheduledAt: patch.scheduledAt }
            : {}),
          ...(patch.brandHandle !== undefined
            ? { brandHandle: patch.brandHandle }
            : {}),
          ...(patch.caption !== undefined ? { caption: patch.caption } : {}),
          ...(patch.hashtags !== undefined
            ? { hashtagsText: patch.hashtags.join(", ") }
            : {}),
          ...(patch.videoScript !== undefined
            ? { videoScript: patch.videoScript }
            : {}),
          slides: nextSlides,
        };

        const undo = () => {
          setFormState(prevState);
          setView(prevView);
          setActiveSlideIndex(prevSlideIdx);
          setUndoStack((u) => u.slice(0, -1));
          setRedoStack((r) => [...r.slice(-24), nextState]);
          setAiUndoHighlight(false);
        };

        setUndoStack((u) => [...u.slice(-24), prevState]);
        setRedoStack([]);
        setAiUndoHighlight(true);
        setDirty(true);
        setView("studio");
        setFormState(nextState);
        toast.success(patch.summary || "Media Studio updated by AI", {
          action: { label: "Undo", onClick: undo },
        });
        return undo;
      },
    });
  }, [bridge, workspaceId, brandMoods, brand.handle]);

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1]!;
    setUndoStack((u) => {
      const next = u.slice(0, -1);
      if (next.length === 0) setAiUndoHighlight(false);
      return next;
    });
    setRedoStack((r) => [...r.slice(-24), formState]);
    setFormState(prev);
    setDirty(true);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1]!;
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u.slice(-24), formState]);
    setFormState(next);
    setDirty(true);
  };

  const undoRedoRef = useRef({
    canUndo: false,
    canRedo: false,
    undo: handleUndo,
    redo: handleRedo,
  });
  useEffect(() => {
    undoRedoRef.current = {
      canUndo: undoStack.length > 0,
      canRedo: redoStack.length > 0,
      undo: handleUndo,
      redo: handleRedo,
    };
  });

  // Global keyboard shortcuts for Undo / Redo inside Media Studio
  useEffect(() => {
    if (view !== "studio") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          target.isContentEditable
        ) {
          return;
        }
      }
      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey) {
        if (!undoRedoRef.current.canUndo) return;
        e.preventDefault();
        undoRedoRef.current.undo();
      } else if ((key === "z" && e.shiftKey) || (key === "y" && !e.shiftKey)) {
        if (!undoRedoRef.current.canRedo) return;
        e.preventDefault();
        undoRedoRef.current.redo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [view]);

  const handleAiCreateFromHome = async ({
    topic,
    quickStart,
    styleRefId,
  }: {
    topic: string;
    quickStart: MediaQuickStart;
    styleRefId?: string;
  }) => {
    setAiCreating(true);
    try {
      const result = await draftWithAi({
        workspaceId,
        topic,
        platform: quickStart.platform,
        format: quickStart.format,
        slideCount: quickStart.slideCount,
        ...(styleRefId
          ? { styleRefId: styleRefId as Id<"socialStyleReferences"> }
          : {}),
      });

      const activeMood = brandMoods[0]!;
      const rawSlides: EditableSocialSlide[] =
        result.slides.length > 0
          ? result.slides.map((s, idx) =>
              buildCleanSlide({
                eyebrow: s.eyebrow ?? `POINT 0${idx + 1}`,
                headline: s.headline,
                body: s.body ?? "",
                cta: s.cta ?? "",
                layout:
                  idx === 0
                    ? quickStart.defaultLayout
                    : idx === result.slides.length - 1
                      ? "bold_center"
                      : "editorial_split",
                mood: activeMood,
                brandHandle: brand.handle,
              }),
            )
          : buildBlankPostState({ quickStart, brand, mood: activeMood }).slides;

      const hasFlow = rawSlides.length > 1;
      setEditingPostId(null);
      setActiveSlideIndex(0);
      setCanvasMode("edit");
      setInspectorTab("slide");
      setUndoStack([]);
      setRedoStack([]);
      setDirty(true);
      setFormState({
        title:
          (slotHandoff.hasSlotHandoff && slotHandoff.draftTitle) ||
          result.title ||
          topic.slice(0, 60),
        platform: quickStart.platform,
        format: hasFlow ? "carousel" : quickStart.format,
        status: "draft",
        scheduledAt: "",
        templateId: `ai:${quickStart.id}`,
        styleRefId,
        caption: result.caption,
        hashtagsText: result.hashtags.join(", "),
        videoScript: result.videoScript ?? "",
        brandHandle: brand.handle,
        aspectRatio: quickStart.aspectRatio,
        carouselFlow: hasFlow,
        slides: hasFlow
          ? applyCarouselFlow(rawSlides, activeMood, brand.handle)
          : rawSlides,
      });
      setView("studio");
      toast.success("Post created in your brand colors!");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not generate post"));
    } finally {
      setAiCreating(false);
    }
  };

  const handleUpdateSlide = (patch: Partial<EditableSocialSlide>) => {
    commitChange((prev) => ({
      ...prev,
      slides: prev.slides.map((s, idx) => {
        if (idx !== safeSlideIdx) return s;
        const bg = patch.backgroundColor ?? s.backgroundColor;
        const text = ensureReadableTextColor(bg, patch.textColor ?? s.textColor);
        const merged: EditableSocialSlide = {
          ...s,
          ...patch,
          backgroundColor: bg,
          textColor: text,
        };
        return {
          ...merged,
          elements: syncAiSlideFieldsIntoElements(
            s.elements,
            {
              ...(patch.eyebrow !== undefined ? { eyebrow: patch.eyebrow } : {}),
              ...(patch.headline !== undefined
                ? { headline: patch.headline }
                : {}),
              ...(patch.body !== undefined ? { body: patch.body } : {}),
              ...(patch.cta !== undefined ? { cta: patch.cta } : {}),
              textColor: text,
              accentColor: merged.accentColor,
              hasImageBg: Boolean(merged.imageUrl),
            },
            merged,
          ),
        };
      }),
    }));
  };

  const handleApplyLayout = (layout: SocialLayoutStyle) => {
    commitChange((prev) => ({
      ...prev,
      slides: prev.slides.map((s, idx) => {
        if (idx !== safeSlideIdx) return s;
        const updated: EditableSocialSlide = { ...s, layout };
        return {
          ...updated,
          elements: generateDefaultElementsForSlide(updated, prev.brandHandle),
        };
      }),
    }));
  };

  const handleApplyMood = (mood: MediaMoodPreset) => {
    commitChange((prev) => {
      if (prev.carouselFlow && prev.slides.length > 1) {
        return {
          ...prev,
          slides: applyCarouselFlow(prev.slides, mood, prev.brandHandle),
        };
      }
      return {
        ...prev,
        slides: prev.slides.map((s) => {
          const updated: EditableSocialSlide = {
            ...s,
            backgroundColor: mood.backgroundColor,
            textColor: ensureReadableTextColor(
              mood.backgroundColor,
              mood.textColor,
            ),
            accentColor: mood.accentColor,
          };
          return {
            ...updated,
            elements: generateDefaultElementsForSlide(updated, prev.brandHandle),
          };
        }),
      };
    });
  };

  const handleToggleCarouselFlow = (enabled: boolean) => {
    commitChange((prev) => {
      if (!enabled) return { ...prev, carouselFlow: false };
      const mood =
        brandMoods.find(
          (m) => m.accentColor === normalizeHex(prev.slides[0]?.accentColor),
        ) ?? brandMoods[0]!;
      return {
        ...prev,
        carouselFlow: true,
        slides: applyCarouselFlow(prev.slides, mood, prev.brandHandle),
      };
    });
  };

  const handleSmartResize = (ratio: SocialAspectRatio) => {
    commitChange((prev) => ({
      ...prev,
      aspectRatio: ratio,
      slides: applySmartResize(prev.slides, prev.brandHandle),
    }));
    toast.success(`Resized cleanly to ${ratio}`);
  };

  const handleUploadPhoto = async (file: File) => {
    setUploadingPhoto(true);
    try {
      const { storageId, previewUrl } = await uploadStorageFile(file);
      handleUpdateSlide({
        imageStorageId: storageId,
        imageUrl: previewUrl,
        layout: "photo_overlay",
      });
      toast.success("Photo added");
    } catch (err) {
      toast.error(getErrorMessage(err, "Upload failed"));
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleGenerateAiImage = async (prompt: string) => {
    setGeneratingImage(true);
    try {
      const { storageId, url } = await generateSlideVisual({
        workspaceId,
        prompt: prompt.trim() || `${formState.title}: ${currentSlide?.headline ?? ""}`,
        aspectRatio: formState.aspectRatio,
      });
      handleUpdateSlide({
        imageStorageId: storageId,
        imageUrl: url,
        layout: "photo_overlay",
      });
      toast.success("AI image generated!");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not generate image"));
    } finally {
      setGeneratingImage(false);
    }
  };

  const handleRemixPlatform = async (target: SocialPlatform) => {
    setRemixing(true);
    try {
      const remixed = await remixWithAi({
        workspaceId,
        targetPlatform: target,
        title: formState.title,
        caption: formState.caption,
        slides: formState.slides.map((s) => ({
          eyebrow: s.eyebrow || undefined,
          headline: s.headline,
          body: s.body || undefined,
          cta: s.cta || undefined,
        })),
      });
      const nextRatio = PLATFORM_DEFAULT_RATIO[target];
      commitChange((prev) => ({
        ...prev,
        platform: target,
        aspectRatio: nextRatio,
        caption: remixed.caption,
        hashtagsText: remixed.hashtags.join(", "),
        videoScript: remixed.videoScript ?? prev.videoScript,
        slides: applySmartResize(
          prev.slides.map((s, idx) => {
            const rs = remixed.slides[idx];
            if (!rs) return s;
            return {
              ...s,
              eyebrow: rs.eyebrow ?? s.eyebrow,
              headline: rs.headline,
              body: rs.body ?? s.body,
              cta: rs.cta ?? s.cta,
            };
          }),
          prev.brandHandle,
        ),
      }));
      toast.success(`Adapted for ${target}!`);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not adapt post"));
    } finally {
      setRemixing(false);
    }
  };

  const handleCopyCaption = async () => {
    const tags = formState.hashtagsText
      .split(/[,\s]+/)
      .map((h) => h.trim().replace(/^#+/, ""))
      .filter(Boolean)
      .map((h) => `#${h}`)
      .join(" ");
    const full = [formState.caption.trim(), tags].filter(Boolean).join("\n\n");
    if (!full) {
      toast.info("Write a caption first");
      return;
    }
    try {
      await navigator.clipboard.writeText(full);
      toast.success("Caption & hashtags copied");
    } catch {
      toast.error("Could not copy caption");
    }
  };

  const handleExport = async (onlyCurrent: boolean) => {
    setExporting(true);
    try {
      const count = await downloadSlidesBatchPng(formState.slides, {
        aspectRatio: formState.aspectRatio,
        title: formState.title,
        brandHandle: formState.brandHandle,
        onlyIndex: onlyCurrent ? safeSlideIdx : undefined,
      });
      toast.success(
        count === 1 ? "Slide exported as PNG" : `Exported all ${count} slides`,
      );
    } catch (err) {
      toast.error(getErrorMessage(err, "Export failed"));
    } finally {
      setExporting(false);
    }
  };

  const handleExportSavedPost = async (post: SocialPostRecord) => {
    if (exporting || post.slides.length === 0) return;
    setExporting(true);
    try {
      const count = await downloadSlidesBatchPng(
        post.slides.map(recordSlideToEditable),
        {
          aspectRatio: post.aspectRatio,
          title: post.title,
          brandHandle: post.brandHandle || brand.handle,
        },
      );
      toast.success(
        count === 1 ? "Post exported as PNG" : `Exported all ${count} slides`,
      );
    } catch (err) {
      toast.error(getErrorMessage(err, "Export failed"));
    } finally {
      setExporting(false);
    }
  };

  const handleSaveCurrentAsBrandTemplate = async () => {
    if (!currentSlide) return;
    setSavingTemplate(true);
    try {
      const { renderSlideToPngDataUrl } = await import("./social-templates.ts");
      const dataUrl = await renderSlideToPngDataUrl(currentSlide, {
        aspectRatio: formState.aspectRatio,
        brandHandle: formState.brandHandle,
        slideIndex: safeSlideIdx,
        totalSlides: formState.slides.length,
      });
      const blob = await (await fetch(dataUrl)).blob();
      const uploadUrl = await generateUploadUrl({ workspaceId });
      const uploadRes = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": "image/png" },
        body: blob,
      });
      if (!uploadRes.ok) throw new Error("Template upload failed");
      const uploaded = (await uploadRes.json()) as {
        storageId?: Id<"_storage">;
      };
      if (!uploaded.storageId) throw new Error("No storage ID returned");

      await saveCustomTemplate({
        workspaceId,
        name: formState.title.trim() || "Brand Template",
        category: "Promo & Offer",
        imageStorageId: uploaded.storageId,
        defaultBackgroundColor: currentSlide.backgroundColor,
        defaultTextColor: currentSlide.textColor,
        defaultAccentColor: currentSlide.accentColor,
        ...(currentSlide.elements
          ? { elements: serializeElementsForMutation(currentSlide.elements) }
          : {}),
        aspectRatio: formState.aspectRatio,
      });
      toast.success("Saved to Your Brand Templates!");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save brand template"));
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleUseBrandTemplate = (tplId: string) => {
    const tpl = customTemplates.find((t) => t._id === tplId);
    if (!tpl) return;
    const slide: EditableSocialSlide = {
      id: makeSlideId(),
      eyebrow: tpl.category,
      headline: tpl.name,
      body: "Customize this slide with your message.",
      cta: "Learn more",
      imageStorageId: tpl.imageStorageId,
      imageUrl: tpl.imageUrl,
      backgroundColor: tpl.defaultBackgroundColor,
      textColor: tpl.defaultTextColor,
      accentColor: tpl.defaultAccentColor,
      layout: "photo_overlay",
      overlayOpacity: 0.45,
      ...(tpl.elements ? { elements: tpl.elements } : {}),
    };
    setEditingPostId(null);
    setActiveSlideIndex(0);
    setCanvasMode("edit");
    setInspectorTab("slide");
    setDirty(true);
    setFormState({
      title:
        slotHandoff.hasSlotHandoff && slotHandoff.draftTitle
          ? slotHandoff.draftTitle
          : `New ${tpl.name}`,
      platform: "instagram",
      format: "single",
      status: "draft",
      scheduledAt: "",
      templateId: `custom:${tpl._id}`,
      customTemplateId: tpl._id,
      caption: "",
      hashtagsText: "",
      videoScript: "",
      brandHandle: brand.handle,
      aspectRatio: tpl.aspectRatio,
      carouselFlow: false,
      slides: [slide],
    });
    setView("studio");
  };

  const handleExtractStyle = async (input: {
    name: string;
    sourceUrl: string;
    notes: string;
    file: File | null;
  }) => {
    setExtractingStyle(true);
    try {
      let imageStorageId: Id<"_storage"> | undefined;
      let imageDataUrl: string | undefined;
      if (input.file) {
        const [uploaded, dataUrl] = await Promise.all([
          uploadStorageFile(input.file),
          fileToDataUrl(input.file),
        ]);
        imageStorageId = uploaded.storageId;
        imageDataUrl = dataUrl;
      }
      const derivedName =
        input.name.trim() ||
        (input.sourceUrl.trim() ? "Style Reference" : "Uploaded Style");
      const extracted = await extractStyleWithAi({
        workspaceId,
        name: derivedName,
        sourceType: input.file ? "upload" : "pinterest_url",
        sourceUrl: input.sourceUrl.trim() || undefined,
        imageDataUrl,
        notes: input.notes.trim() || undefined,
      });
      await saveStyleReference({
        workspaceId,
        name: derivedName,
        sourceType: input.file ? "upload" : "pinterest_url",
        sourceUrl: input.sourceUrl.trim() || undefined,
        imageStorageId,
        palette: {
          backgroundColor: extracted.backgroundColor,
          textColor: extracted.textColor,
          accentColor: extracted.accentColor,
        },
        vibe: extracted.vibe,
        typographyStyle: extracted.typographyStyle,
        layoutNotes: extracted.layoutNotes,
      });
      toast.success(`Saved style "${derivedName}"`);
      return true;
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not extract style"));
      return false;
    } finally {
      setExtractingStyle(false);
    }
  };

  const handleUseStyle = (styleRef: MediaStyleReferenceItem) => {
    const mood: MediaMoodPreset = {
      id: `style:${styleRef._id}`,
      label: styleRef.name,
      subtitle: styleRef.vibe,
      backgroundColor: styleRef.palette.backgroundColor,
      textColor: ensureReadableTextColor(
        styleRef.palette.backgroundColor,
        styleRef.palette.textColor,
      ),
      accentColor: styleRef.palette.accentColor,
      altBackgroundColor: styleRef.palette.backgroundColor,
      altTextColor: ensureReadableTextColor(
        styleRef.palette.backgroundColor,
        styleRef.palette.textColor,
      ),
    };
    setMatchStyleOpen(false);
    if (view === "studio") {
      handleApplyMood(mood);
      toast.success(`Applied "${styleRef.name}"`);
    } else {
      setEditingPostId(null);
      setActiveSlideIndex(0);
      setCanvasMode("edit");
      setInspectorTab("slide");
      setDirty(true);
      const blank = buildBlankPostState({
        quickStart: MEDIA_QUICK_STARTS[0]!,
        brand,
        mood,
      });
      setFormState(
        slotHandoff.hasSlotHandoff && slotHandoff.draftTitle
          ? { ...blank, title: slotHandoff.draftTitle }
          : blank,
      );
      setView("studio");
    }
  };

  const handleUploadTemplate = async (input: {
    name: string;
    category: string;
    aspectRatio: SocialAspectRatio;
    file: File;
  }) => {
    setUploadingTemplate(true);
    try {
      const { storageId } = await uploadStorageFile(input.file);
      await saveCustomTemplate({
        workspaceId,
        name: input.name.trim(),
        category: input.category,
        imageStorageId: storageId,
        defaultBackgroundColor: "#0f172a",
        defaultTextColor: "#ffffff",
        defaultAccentColor: brand.accentColor,
        aspectRatio: input.aspectRatio,
      });
      toast.success(`Saved brand template "${input.name.trim()}"`);
      setUploadTemplateOpen(false);
      return true;
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not upload template"));
      return false;
    } finally {
      setUploadingTemplate(false);
    }
  };

  const handleAddSlide = () => {
    const mood = brandMoods[0]!;
    const newSlide = buildCleanSlide({
      eyebrow: `POINT 0${formState.slides.length + 1}`,
      headline: "Next key takeaway",
      body: "Keep it short and punchy for mobile readers.",
      cta: "",
      mood,
      brandHandle: formState.brandHandle,
    });
    commitChange((prev) => {
      const slides = [...prev.slides, newSlide];
      return {
        ...prev,
        format: "carousel",
        slides: prev.carouselFlow
          ? applyCarouselFlow(slides, mood, prev.brandHandle)
          : slides,
      };
    });
    setActiveSlideIndex(formState.slides.length);
  };

  const handleDuplicateSlide = (idx: number) => {
    const src = formState.slides[idx];
    if (!src) return;
    const copy: EditableSocialSlide = {
      ...src,
      id: makeSlideId(),
      elements: src.elements?.map((el, eIdx) => ({
        ...el,
        id: `${el.id}_cp_${eIdx}`,
      })),
    };
    commitChange((prev) => ({
      ...prev,
      format: "carousel",
      slides: [
        ...prev.slides.slice(0, idx + 1),
        copy,
        ...prev.slides.slice(idx + 1),
      ],
    }));
    setActiveSlideIndex(idx + 1);
  };

  const handleDeleteSlide = (idx: number) => {
    if (formState.slides.length <= 1) return;
    commitChange((prev) => ({
      ...prev,
      slides: prev.slides.filter((_, i) => i !== idx),
    }));
    setActiveSlideIndex(Math.max(0, idx - 1));
  };

  const handleMoveSlide = (idx: number, direction: -1 | 1) => {
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= formState.slides.length) return;
    commitChange((prev) => {
      const slides = [...prev.slides];
      const [moved] = slides.splice(idx, 1);
      if (!moved) return prev;
      slides.splice(targetIdx, 0, moved);
      return { ...prev, slides };
    });
    if (activeSlideIndex === idx) {
      setActiveSlideIndex(targetIdx);
    } else if (activeSlideIndex === targetIdx) {
      setActiveSlideIndex(idx);
    }
  };

  const handleDeleteCurrentPost = async () => {
    if (!editingPostId) {
      setDirty(false);
      setView("home");
      clearDeepLinkParams();
      return;
    }
    try {
      await deletePost({ workspaceId, postId: editingPostId });
      toast.success("Post deleted");
      setEditingPostId(null);
      setDirty(false);
      setView("home");
      clearDeepLinkParams();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not delete post"));
    }
  };

  const activeCampaignName = campaigns.find(
    (c) => c.id === formState.campaignId,
  )?.name;

  const hashtagsArray = formState.hashtagsText
    .split(/[,\s]+/)
    .map((h) => h.trim().replace(/^#+/, ""))
    .filter(Boolean);

  return (
    <div className="@container flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden bg-background">
      {view === "home" ? (
        <MediaStudioHome
          workspaceId={workspaceId}
          brand={brand}
          posts={posts}
          customTemplates={customTemplates}
          styleReferences={styleReferences}
          styleReferencesCount={styleReferences.length}
          loading={data === undefined}
          aiCreating={aiCreating}
          onAiCreate={handleAiCreateFromHome}
          onQuickStart={(qs) => startFromQuickStart(qs)}
          onOpenPost={(p) => openEditPost(p)}
          onDeletePost={async (postId) => {
            await deletePost({
              workspaceId,
              postId: postId as Id<"socialPosts">,
            });
            toast.success("Post deleted");
          }}
          onUseBrandTemplate={handleUseBrandTemplate}
          onDeleteBrandTemplate={async (tplId) => {
            await deleteCustomTemplate({
              workspaceId,
              templateId: tplId as Id<"socialCustomTemplates">,
            });
            toast.success("Brand template deleted");
          }}
          onOpenUploadTemplate={() => setUploadTemplateOpen(true)}
          onOpenMatchStyle={() => setMatchStyleOpen(true)}
          onUseStyle={handleUseStyle}
          onDeleteStyle={async (styleRefId) => {
            await deleteStyleReference({
              workspaceId,
              styleRefId: styleRefId as Id<"socialStyleReferences">,
            });
            toast.success("Style reference deleted");
          }}
          onOpenBrandLook={() => setBrandLookOpen(true)}
          onOpenCalendar={openCalendarTab}
          onStartGiaGuided={onStartGiaGuided}
          onExportPost={(post) => void handleExportSavedPost(post)}
        />
      ) : (
        <>
          <MediaStudioHeader
            formState={formState}
            viewMode={canvasMode}
            showTitle={true}
            editingPostId={editingPostId}
            campaignName={activeCampaignName}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            aiUndoHighlight={aiUndoHighlight}
            saving={saving || savingTemplate}
            exporting={exporting}
            dirty={dirty}
            onBack={() => {
              if (dirty) {
                setDiscardDialogOpen(true);
              } else {
                setView("home");
                clearDeepLinkParams();
              }
            }}
            onRename={(nextTitle) =>
              commitChange((prev) => ({ ...prev, title: nextTitle }))
            }
            onStatusChange={(nextStatus) =>
              commitChange((prev) => ({ ...prev, status: nextStatus }))
            }
            onViewModeChange={setCanvasMode}
            onOpenSchedule={() => void handleSendToCalendarInbox()}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onAskAi={() => {
              const titleText = formState.title.trim();
              const focusedLabel = titleText
                ? `"${titleText}" (Slide ${safeSlideIdx + 1})`
                : `Media Studio (Slide ${safeSlideIdx + 1})`;
              if (onGreetGia) {
                onGreetGia(focusedLabel);
              } else {
                const prompt = `Help me sharpen my ${formState.platform} post "${formState.title}".`;
                if (onStartGiaGuided) {
                  onStartGiaGuided(prompt);
                } else {
                  onQueuePrompt?.(prompt);
                }
              }
            }}
            onExportCurrentSlide={() => void handleExport(true)}
            onExportAllSlides={() => void handleExport(false)}
            onSave={() => void handleSavePost()}
            onSaveAsTemplate={() => void handleSaveCurrentAsBrandTemplate()}
            onOpenCalendar={openCalendarTab}
            onRequestDelete={() => setDeleteDialogOpen(true)}
          />

          {/* UNIFIED STUDIO BODY: Hero Canvas/Preview + Collapsible Right Inspector */}
          <div className="flex min-h-0 flex-1 overflow-hidden bg-background">
            <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
              {canvasMode === "preview" ? (
                <>
                  <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-border/60 bg-background px-3 text-xs">
                    <p className="min-w-0 truncate text-[11px] text-muted-foreground">
                      Preview mode — this is how your post looks to followers.
                    </p>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {formState.slides.length > 1 && (
                        <div className="flex h-6 items-center gap-0.5 rounded-md border border-border/60 bg-background/80 px-0.5">
                          <button
                            type="button"
                            aria-label="Previous slide"
                            disabled={safeSlideIdx === 0}
                            onClick={() =>
                              setActiveSlideIndex((i) => Math.max(0, i - 1))
                            }
                            className="flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-foreground/5 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <ChevronLeft className="size-3" />
                          </button>
                          <span className="px-1 text-[10.5px] font-medium whitespace-nowrap text-muted-foreground tabular-nums">
                            {safeSlideIdx + 1} / {formState.slides.length}
                          </span>
                          <button
                            type="button"
                            aria-label="Next slide"
                            disabled={
                              safeSlideIdx >= formState.slides.length - 1
                            }
                            onClick={() =>
                              setActiveSlideIndex((i) =>
                                Math.min(formState.slides.length - 1, i + 1),
                              )
                            }
                            className="flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-foreground/5 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <ChevronRight className="size-3" />
                          </button>
                        </div>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-pressed={inspectorOpen}
                        onClick={() => setInspectorOpen((o) => !o)}
                        className={cn(
                          "h-6 cursor-pointer gap-1 rounded-md px-2 text-[11px] transition-colors",
                          inspectorOpen
                            ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2px_0_0_var(--primary)]"
                            : "font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                        )}
                      >
                        <SlidersHorizontal className="size-3" />
                        <span>Inspector</span>
                      </Button>
                    </div>
                  </div>

                  <div className="flex min-h-0 flex-1 overflow-auto bg-muted/20 p-6 sm:p-8">
                    <div className="m-auto flex w-full max-w-md items-center justify-center gap-3">
                      {formState.slides.length > 1 && (
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          disabled={safeSlideIdx === 0}
                          onClick={() =>
                            setActiveSlideIndex((i) => Math.max(0, i - 1))
                          }
                          aria-label="Previous slide"
                          className="size-8 shrink-0 cursor-pointer rounded-full bg-background/90 shadow-xs"
                        >
                          <ChevronLeft className="size-4" />
                        </Button>
                      )}
                      <div className="min-w-0 flex-1">
                        <SocialPlatformPreview
                          platform={formState.platform}
                          aspectRatio={formState.aspectRatio}
                          slides={formState.slides}
                          caption={formState.caption}
                          hashtags={hashtagsArray}
                          brandHandle={formState.brandHandle}
                          activeSlideIndex={safeSlideIdx}
                          onSelectSlide={setActiveSlideIndex}
                        />
                      </div>
                      {formState.slides.length > 1 && (
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          disabled={safeSlideIdx >= formState.slides.length - 1}
                          onClick={() =>
                            setActiveSlideIndex((i) =>
                              Math.min(formState.slides.length - 1, i + 1),
                            )
                          }
                          aria-label="Next slide"
                          className="size-8 shrink-0 cursor-pointer rounded-full bg-background/90 shadow-xs"
                        >
                          <ChevronRight className="size-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <SocialCanvaEditor
                  embeddedMode
                  inspectorOpen={inspectorOpen}
                  onToggleInspector={() => setInspectorOpen((o) => !o)}
                  slideControls={
                    <div className="flex h-6 items-center gap-0.5 rounded-md border border-border/60 bg-background/80 px-0.5">
                      <button
                        type="button"
                        aria-label="Previous slide"
                        disabled={safeSlideIdx === 0}
                        onClick={() =>
                          setActiveSlideIndex((i) => Math.max(0, i - 1))
                        }
                        className="flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-foreground/5 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <ChevronLeft className="size-3" />
                      </button>
                      <span className="px-1 text-[10.5px] font-medium whitespace-nowrap text-muted-foreground tabular-nums">
                        {safeSlideIdx + 1} / {formState.slides.length}
                      </span>
                      <button
                        type="button"
                        aria-label="Next slide"
                        disabled={safeSlideIdx >= formState.slides.length - 1}
                        onClick={() =>
                          setActiveSlideIndex((i) =>
                            Math.min(formState.slides.length - 1, i + 1),
                          )
                        }
                        className="flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-foreground/5 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <ChevronRight className="size-3" />
                      </button>
                      <span
                        aria-hidden="true"
                        className="mx-0.5 h-3.5 w-px bg-border/70"
                      />
                      <button
                        type="button"
                        onClick={handleAddSlide}
                        aria-label="Add slide"
                        title="Add slide"
                        className="inline-flex h-5 cursor-pointer items-center gap-0.5 rounded px-1.5 text-[10.5px] font-medium whitespace-nowrap text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
                      >
                        <Plus className="size-3" />
                        <span className="hidden @[720px]:inline">Slide</span>
                      </button>
                    </div>
                  }
                  slides={formState.slides}
                  activeSlideIndex={safeSlideIdx}
                  aspectRatio={formState.aspectRatio}
                  brandHandle={formState.brandHandle}
                  onSelectSlide={setActiveSlideIndex}
                  onUpdateSlide={(nextSlide) =>
                    setFormState((prev) => ({
                      ...prev,
                      slides: prev.slides.map((s, i) =>
                        i === safeSlideIdx ? nextSlide : s,
                      ),
                    }))
                  }
                  onCommitSlideChange={(beforeSlide, afterSlide) => {
                    setUndoStack((u) => [
                      ...u.slice(-24),
                      {
                        ...formState,
                        slides: formState.slides.map((s, i) =>
                          i === safeSlideIdx ? beforeSlide : s,
                        ),
                      },
                    ]);
                    setRedoStack([]);
                    setDirty(true);
                    setFormState((prev) => ({
                      ...prev,
                      slides: prev.slides.map((s, i) =>
                        i === safeSlideIdx ? afterSlide : s,
                      ),
                    }));
                  }}
                  onAddSlide={handleAddSlide}
                  onDuplicateSlide={handleDuplicateSlide}
                  onDeleteSlide={handleDeleteSlide}
                  onUndo={handleUndo}
                  onRedo={handleRedo}
                  onSaveAsTemplate={() =>
                    void handleSaveCurrentAsBrandTemplate()
                  }
                  savingTemplate={savingTemplate}
                  onUploadBgPhoto={(file) => void handleUploadPhoto(file)}
                  onUploadElementImage={(file, replaceId) => {
                    setUploadingPhoto(true);
                    void uploadStorageFile(file)
                      .then(({ storageId, previewUrl }) => {
                        commitChange((prev) => ({
                          ...prev,
                          slides: prev.slides.map((s, i) => {
                            if (i !== safeSlideIdx) return s;
                            const curEls =
                              s.elements && s.elements.length > 0
                                ? s.elements
                                : generateDefaultElementsForSlide(
                                    s,
                                    prev.brandHandle,
                                  );
                            const nextEls = replaceId
                              ? curEls.map((el) =>
                                  el.id === replaceId
                                    ? {
                                        ...el,
                                        imageStorageId: storageId,
                                        imageUrl: previewUrl,
                                      }
                                    : el,
                                )
                              : [
                                  ...curEls,
                                  {
                                    id: `img_${Date.now().toString(36)}`,
                                    kind: "image" as const,
                                    role: "custom" as const,
                                    x: 35,
                                    y: 8,
                                    width: 30,
                                    height: 22,
                                    rotation: 0,
                                    opacity: 1,
                                    borderRadius: 16,
                                    imageStorageId: storageId,
                                    imageUrl: previewUrl,
                                  },
                                ];
                            return { ...s, elements: nextEls };
                          }),
                        }));
                        toast.success(
                          replaceId ? "Image replaced" : "Image added",
                        );
                      })
                      .catch((err) =>
                        toast.error(getErrorMessage(err, "Upload failed")),
                      )
                      .finally(() => setUploadingPhoto(false));
                  }}
                  onGenerateAiBg={(prompt) =>
                    void handleGenerateAiImage(prompt)
                  }
                  generatingBg={generatingImage}
                  uploadingPhoto={uploadingPhoto}
                />
              )}
            </div>

            {inspectorOpen && (
              <aside className="flex w-[320px] shrink-0 flex-col border-l border-border/70 bg-background xl:w-[356px]">
                <MediaStudioInspector
                  formState={formState}
                  activeSlideIndex={safeSlideIdx}
                  brand={brand}
                  campaigns={campaigns}
                  inspectorTab={inspectorTab}
                  onInspectorTabChange={setInspectorTab}
                  hideTabBar={false}
                  onClose={() => setInspectorOpen(false)}
                  slides={formState.slides}
                  onSelectSlide={setActiveSlideIndex}
                  onAddSlide={handleAddSlide}
                  onDuplicateSlide={handleDuplicateSlide}
                  onDeleteSlide={handleDeleteSlide}
                  onMoveSlide={handleMoveSlide}
                  styleReferences={styleReferences}
                  onOpenMatchStyle={() => setMatchStyleOpen(true)}
                  onExportCurrentSlide={() => void handleExport(true)}
                  onExportAllSlides={() => void handleExport(false)}
                  onSaveAsTemplate={() =>
                    void handleSaveCurrentAsBrandTemplate()
                  }
                  onUpdateSlide={handleUpdateSlide}
                  onUpdatePost={(patch) =>
                    commitChange((prev) => ({ ...prev, ...patch }))
                  }
                  onApplyLayout={handleApplyLayout}
                  onApplyMood={handleApplyMood}
                  onToggleCarouselFlow={handleToggleCarouselFlow}
                  onSmartResize={handleSmartResize}
                  onUploadPhoto={(file) => void handleUploadPhoto(file)}
                  onGenerateAiImage={(prompt) =>
                    void handleGenerateAiImage(prompt)
                  }
                  onRemovePhoto={() =>
                    handleUpdateSlide({
                      imageStorageId: undefined,
                      imageUrl: null,
                    })
                  }
                  uploadingPhoto={uploadingPhoto}
                  generatingImage={generatingImage}
                  onRemixPlatform={(target) => void handleRemixPlatform(target)}
                  remixing={remixing}
                  onCopyCaption={() => void handleCopyCaption()}
                  onOpenCalendar={openCalendarTab}
                />
              </aside>
            )}
          </div>
        </>
      )}

      {/* Dialogs */}
      <MatchStyleDialog
        open={matchStyleOpen}
        onOpenChange={setMatchStyleOpen}
        styleReferences={styleReferences}
        extracting={extractingStyle}
        onExtractStyle={handleExtractStyle}
        onUseStyle={handleUseStyle}
        onDeleteStyle={async (styleRefId) => {
          await deleteStyleReference({
            workspaceId,
            styleRefId: styleRefId as Id<"socialStyleReferences">,
          });
          toast.success("Style reference deleted");
        }}
      />

      <UploadBrandTemplateDialog
        open={uploadTemplateOpen}
        onOpenChange={setUploadTemplateOpen}
        uploading={uploadingTemplate}
        onSaveTemplate={handleUploadTemplate}
      />

      <BrandLookDialog
        open={brandLookOpen}
        onOpenChange={setBrandLookOpen}
        workspaceId={workspaceId}
        brand={brand}
      />

      <ConfirmDeleteDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title={editingPostId ? "Delete this post?" : "Discard unsaved draft?"}
        description={
          editingPostId
            ? `This permanently deletes "${formState.title}" from Media Studio and Posting Calendar.`
            : "Your unsaved edits will be discarded."
        }
        confirmLabel={editingPostId ? "Delete Post" : "Discard"}
        onConfirm={() => void handleDeleteCurrentPost()}
      />

      <AlertDialog
        open={discardDialogOpen}
        onOpenChange={(open) => {
          if (!saving) setDiscardDialogOpen(open);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Save your changes before leaving?</AlertDialogTitle>
            <AlertDialogDescription>
              You have unsaved edits on &ldquo;
              {formState.title.trim() || "Untitled Post"}&rdquo;. Save them
              before heading back to Media Studio Home, or discard them.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => {
                setDiscardDialogOpen(false);
                setDirty(false);
                setView("home");
                clearDeepLinkParams();
              }}
              className="cursor-pointer text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              Discard Changes
            </Button>
            <AlertDialogCancel disabled={saving} className="cursor-pointer">
              Stay in Editor
            </AlertDialogCancel>
            <Button
              type="button"
              disabled={saving}
              onClick={() => {
                void handleSavePost().then((ok) => {
                  if (ok) {
                    setDiscardDialogOpen(false);
                    setView("home");
                    clearDeepLinkParams();
                  }
                });
              }}
              className="cursor-pointer"
            >
              {saving ? "Saving…" : "Save & Leave"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
