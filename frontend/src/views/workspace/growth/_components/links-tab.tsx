import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useSearchParams } from "react-router-dom";
import {
  Copy,
  Link2,
  MessageSquare,
  MousePointerClick,
  Pencil,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteDialog } from "@/components/confirm-delete.tsx";
import { Input } from "@/components/ui/input.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { isEditableTarget } from "@/lib/presentation-sync.ts";
import { cn } from "@/lib/utils.ts";
import { useOptionalWorkspaceEditorBridge } from "../../_lib/workspace-editor-bridge-core.ts";
import type { WhatsappLinkPatchPayload } from "@/convex/lib/marketing_studio_tools.ts";
import { slugify } from "./crm-shared-helpers.ts";
import { buildWidgetEmbedSnippet } from "./wa-widget-stage.tsx";
import { LinkSetupTab } from "./links/link-setup-tab.tsx";
import { LinksDialogs } from "./links/links-dialogs.tsx";
import { LinksOverview } from "./links/links-overview.tsx";
import { LinksStudioHeader } from "./links/links-studio-header.tsx";
import {
  applyCopilotDesignDraftToWidgetDesign,
  buildLinksStudioContextSummary,
  buildStudioWidgetDesign,
  computeActiveOpsDistribution,
  computeLiveMessagePreview,
  createEmptyOperator,
  createInitialRotatorFormState,
  extractWidgetDesign,
  prepareRotatorMutationPayload,
  splitPhoneNumber,
  STUDIO_TAB_LABELS,
  type EditableOperator,
  type EditableWidgetDesign,
  type LinkStarterTemplate,
  type RotatorDesignCopilotDraft,
  type RotatorFormState,
  type RotatorLinkItem,
  type StudioTab,
} from "./links/links-types.ts";
import { RotatorRoutingTab } from "./links/rotator-routing-tab.tsx";
import {
  UnifiedLinkPreview,
  type UnifiedPreviewMode,
} from "./links/unified-link-preview.tsx";
import { WidgetDesignTab } from "./links/widget-design-tab.tsx";
import { useCampaignSlotHandoff } from "./shared/use-campaign-slot-handoff.ts";

export type { RotatorDesignCopilotDraft } from "./links/links-types.ts";

export default function LinksTab({
  workspaceId,
  highlightLabel,
  copilotDesignDraft,
  onStudioContextChange,
  onFocusCopilot,
  onStartGiaGuided,
  onStudioModeChange,
}: {
  workspaceId: Id<"workspaces">;
  highlightLabel?: string | null;
  copilotDesignDraft?: RotatorDesignCopilotDraft | null;
  onStudioContextChange?: (summary: string | undefined) => void;
  onFocusCopilot?: (prompt?: string) => void;
  onStartGiaGuided?: (prompt: string) => void;
  onStudioModeChange?: (inStudio: boolean) => void;
}) {
  const links = useQuery(api.crm_intake.listRotatorLinks, { workspaceId });
  const channelsData = useQuery(api.channels.listWorkspaceChannels, { workspaceId });
  const membersData = useQuery(api.members.list, { workspaceId });
  const upsertRotatorLink = useMutation(api.crm_intake.upsertRotatorLink);
  const deleteRotatorLink = useMutation(api.crm_intake.deleteRotatorLink);
  const generateRotatorAvatarUploadUrl = useMutation(
    api.crm_intake.generateRotatorAvatarUploadUrl,
  );

  const channels = useMemo(() => channelsData?.channels ?? [], [channelsData]);
  const primaryChannel = useMemo(
    () =>
      channels.find((c) => c.scope === "workspace" && c.status === "connected") ??
      channels.find((c) => c.scope === "workspace") ??
      channels[0] ??
      null,
    [channels],
  );
  const channelPhoneMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of channels) {
      if (c.phoneNumber) map.set(c._id, c.phoneNumber.replace(/\D/g, ""));
    }
    return map;
  }, [channels]);

  const [searchParams, setSearchParams] = useSearchParams();
  const urlLinkId = searchParams.get("link") as Id<"crmRotatorLinks"> | null;
  const slotHandoff = useCampaignSlotHandoff(workspaceId);

  const setLinkInUrl = useCallback(
    (nextLinkId: Id<"crmRotatorLinks"> | null, replace = false) => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          params.set("tab", "links");
          if (nextLinkId) {
            params.set("link", nextLinkId);
          } else {
            params.delete("link");
          }
          return params;
        },
        { replace },
      );
    },
    [setSearchParams],
  );

  const [studioOpen, setStudioOpen] = useState(false);

  useEffect(() => {
    onStudioModeChange?.(studioOpen);
  }, [studioOpen, onStudioModeChange]);

  useEffect(() => {
    return () => onStudioModeChange?.(false);
  }, [onStudioModeChange]);

  const [editorTab, setEditorTab] = useState<StudioTab>("links");
  const [previewMode, setPreviewMode] = useState<UnifiedPreviewMode>("phone");
  const [dialCode, setDialCode] = useState<string>("62");
  const [editingLinkId, setEditingLinkId] = useState<Id<"crmRotatorLinks"> | null>(
    null,
  );
  const editingLink = useMemo(
    () =>
      editingLinkId && links
        ? links.find((l) => l._id === editingLinkId) ?? null
        : null,
    [editingLinkId, links],
  );

  const [formState, setFormState] = useState<RotatorFormState>(() =>
    createInitialRotatorFormState(),
  );
  const [formDirty, setFormDirty] = useState(false);
  const [undoStack, setUndoStack] = useState<RotatorFormState[]>([]);
  const [redoStack, setRedoStack] = useState<RotatorFormState[]>([]);
  const [aiUndoHighlight, setAiUndoHighlight] = useState(false);
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewBubbleOpen, setPreviewBubbleOpen] = useState(false);
  const [uploadingBrandAvatar, setUploadingBrandAvatar] = useState(false);
  const [uploadingOpIndex, setUploadingOpIndex] = useState<number | null>(null);
  const [showCustomCodeDrawer, setShowCustomCodeDrawer] = useState(false);
  const [showAdvancedDrawer, setShowAdvancedDrawer] = useState(false);
  const [showDynamicTags, setShowDynamicTags] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [confirmDeleteCurrentOpen, setConfirmDeleteCurrentOpen] = useState(false);
  const [copiedWidgetCode, setCopiedWidgetCode] = useState(false);
  const [qrModalLink, setQrModalLink] = useState<RotatorLinkItem | null>(null);

  const lastSyncedWidgetJsonRef = useRef<string>("");
  const lastAppliedDesignDraftIdRef = useRef<string | null>(null);
  const lastSavedFormRef = useRef<RotatorFormState>(formState);
  const focusSnapshotRef = useRef<{ json: string; state: RotatorFormState } | null>(
    null,
  );
  const bridge = useOptionalWorkspaceEditorBridge();
  const copilotPrevFormRef = useRef(formState);
  const linkFormRef = useRef(formState);
  const linkStudioOpenRef = useRef(studioOpen);
  const linkEditorTabRef = useRef(editorTab);
  const editingLinkIdRef = useRef(editingLinkId);
  const formDirtyRef = useRef(formDirty);
  const savingRef = useRef(saving);
  const undoStackRef = useRef(undoStack);
  const redoStackRef = useRef(redoStack);
  useEffect(() => {
    copilotPrevFormRef.current = formState;
    linkFormRef.current = formState;
    linkStudioOpenRef.current = studioOpen;
    linkEditorTabRef.current = editorTab;
    editingLinkIdRef.current = editingLinkId;
    formDirtyRef.current = formDirty;
    savingRef.current = saving;
    undoStackRef.current = undoStack;
    redoStackRef.current = redoStack;
  });

  useEffect(() => {
    if (
      !copilotDesignDraft ||
      lastAppliedDesignDraftIdRef.current === copilotDesignDraft.id
    ) {
      return;
    }
    lastAppliedDesignDraftIdRef.current = copilotDesignDraft.id;
    const prevSnapshot = copilotPrevFormRef.current;
    queueMicrotask(() => {
      setStudioOpen(true);
      setEditorTab("widget");
      setPreviewMode(
        copilotDesignDraft.embedStyle === "inline_card" ? "card" : "bubble",
      );
      setFormDirty(true);
      setPreviewBubbleOpen(false);
      setUndoStack((u) => [...u.slice(-24), prevSnapshot]);
      setRedoStack([]);
      setAiUndoHighlight(true);
      setFormState((prev) => ({
        ...prev,
        widgetDesign: applyCopilotDesignDraftToWidgetDesign(
          prev.widgetDesign,
          copilotDesignDraft,
        ),
      }));
    });
  }, [copilotDesignDraft]);

  const updateFormState = useCallback(
    (updater: (prev: RotatorFormState) => RotatorFormState) => {
      setFormDirty(true);
      setFormState(updater);
    },
    [],
  );

  const commitFormState = useCallback(
    (updater: (prev: RotatorFormState) => RotatorFormState) => {
      setUndoStack((u) => [...u.slice(-24), linkFormRef.current]);
      setRedoStack([]);
      setFormDirty(true);
      setFormState(updater);
    },
    [],
  );

  const openCreateStudio = (initialTab: StudioTab = "links") => {
    const defaultPhone = primaryChannel?.phoneNumber?.replace(/\D/g, "") ?? "";
    const parsed = splitPhoneNumber(defaultPhone, "62");
    setDialCode(parsed.dialCode);
    setEditingLinkId(null);
    const initial = createInitialRotatorFormState(
      null,
      primaryChannel?._id,
      defaultPhone,
    );
    const prefilledName =
      !initial.name.trim() && slotHandoff.hasSlotHandoff && slotHandoff.draftTitle
        ? slotHandoff.draftTitle
        : initial.name;
    const nextInitial: RotatorFormState = {
      ...initial,
      name: prefilledName,
      slug: prefilledName ? slugify(prefilledName) : initial.slug,
      widgetDesign: {
        ...initial.widgetDesign,
        brandName: prefilledName || initial.widgetDesign.brandName,
      },
    };
    setFormState(nextInitial);
    lastSavedFormRef.current = nextInitial;
    focusSnapshotRef.current = null;
    lastSyncedWidgetJsonRef.current = "";
    setFormDirty(false);
    setUndoStack([]);
    setRedoStack([]);
    setAiUndoHighlight(false);
    setSlugManuallyEdited(false);
    setShowAdvancedDrawer(false);
    setShowCustomCodeDrawer(false);
    setShowDynamicTags(false);
    setEditorTab(initialTab);
    setPreviewMode(
      initialTab === "widget"
        ? nextInitial.widgetDesign.embedStyle === "inline_card"
          ? "card"
          : "bubble"
        : "phone",
    );
    setPreviewBubbleOpen(false);
    setStudioOpen(true);
    setLinkInUrl(null, true);
  };

  const launchStarterTemplate = (template: LinkStarterTemplate) => {
    const defaultPhone = primaryChannel?.phoneNumber?.replace(/\D/g, "") ?? "";
    const parsed = splitPhoneNumber(defaultPhone, "62");
    setDialCode(parsed.dialCode);
    setEditingLinkId(null);
    const base = createInitialRotatorFormState(
      null,
      primaryChannel?._id,
      defaultPhone,
    );
    const starterName =
      slotHandoff.hasSlotHandoff && slotHandoff.draftTitle
        ? slotHandoff.draftTitle
        : template.defaultName;
    const starterSlug =
      slotHandoff.hasSlotHandoff && slotHandoff.draftTitle
        ? slugify(slotHandoff.draftTitle) || template.defaultSlug
        : template.defaultSlug;
    const nextStarter: RotatorFormState = {
      ...base,
      name: starterName,
      slug: starterSlug,
      messageTemplate: template.messageTemplate,
      operators: template.startWithTeam ? [createEmptyOperator(1)] : [],
      widgetDesign: {
        ...base.widgetDesign,
        brandName: starterName,
      },
    };
    setFormState(nextStarter);
    lastSavedFormRef.current = base;
    focusSnapshotRef.current = null;
    lastSyncedWidgetJsonRef.current = "";
    setFormDirty(true);
    setUndoStack([]);
    setRedoStack([]);
    setAiUndoHighlight(false);
    setSlugManuallyEdited(false);
    setShowAdvancedDrawer(false);
    setShowCustomCodeDrawer(false);
    setShowDynamicTags(false);
    setEditorTab(template.initialTab);
    setPreviewMode(
      template.initialTab === "widget"
        ? nextStarter.widgetDesign.embedStyle === "inline_card"
          ? "card"
          : "bubble"
        : "phone",
    );
    setPreviewBubbleOpen(false);
    setStudioOpen(true);
    setLinkInUrl(null, true);
  };

  const openEditStudio = useCallback(
    (link: RotatorLinkItem, initialTab: StudioTab = "links") => {
      const initial = createInitialRotatorFormState(
        link,
        primaryChannel?._id,
        primaryChannel?.phoneNumber?.replace(/\D/g, ""),
      );
      const parsed = splitPhoneNumber(
        initial.companyPhone ||
          primaryChannel?.phoneNumber?.replace(/\D/g, "") ||
          "",
        "62",
      );
      setDialCode(parsed.dialCode);
      setEditingLinkId(link._id);
      setFormState(initial);
      lastSavedFormRef.current = initial;
      focusSnapshotRef.current = null;
      lastSyncedWidgetJsonRef.current = JSON.stringify(initial.widgetDesign);
      setFormDirty(false);
      setUndoStack([]);
      setRedoStack([]);
      setAiUndoHighlight(false);
      setSlugManuallyEdited(true);
      setShowAdvancedDrawer(false);
      setShowCustomCodeDrawer(false);
      setShowDynamicTags(false);
      setEditorTab(initialTab);
      setPreviewMode(
        initialTab === "widget"
          ? initial.widgetDesign.embedStyle === "inline_card"
            ? "card"
            : "bubble"
          : "phone",
      );
      setPreviewBubbleOpen(false);
      setStudioOpen(true);
      setLinkInUrl(link._id, false);
    },
    [primaryChannel, setLinkInUrl],
  );

  // Restore open link from URL (?tab=links&link=<id>) across page refreshes
  const restoredUrlLinkRef = useRef<string | null>(null);
  useEffect(() => {
    if (!urlLinkId) {
      restoredUrlLinkRef.current = null;
      return;
    }
    if (!links) return;
    if (studioOpen && editingLinkId === urlLinkId) {
      restoredUrlLinkRef.current = urlLinkId;
      return;
    }
    if (restoredUrlLinkRef.current === urlLinkId) return;
    const match = links.find((l) => l._id === urlLinkId);
    if (!match) {
      restoredUrlLinkRef.current = null;
      setLinkInUrl(null, true);
      return;
    }
    restoredUrlLinkRef.current = urlLinkId;
    queueMicrotask(() => {
      openEditStudio(match, "links");
    });
  }, [urlLinkId, links, studioOpen, editingLinkId, openEditStudio, setLinkInUrl]);

  const copyText = async (text: string, successMessage: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(successMessage);
    } catch {
      toast.error("Could not copy to clipboard");
    }
  };

  const handleNameChange = (name: string) => {
    updateFormState((prev) => ({
      ...prev,
      name,
      slug: slugManuallyEdited ? prev.slug : slugify(name),
    }));
  };

  const handleWidgetDesignChange = (patch: Partial<EditableWidgetDesign>) => {
    if (patch.embedStyle !== undefined) {
      setPreviewBubbleOpen(false);
      setPreviewMode(patch.embedStyle === "inline_card" ? "card" : "bubble");
    }
    updateFormState((prev) => ({
      ...prev,
      widgetDesign: {
        ...prev.widgetDesign,
        ...patch,
      },
    }));
  };

  const handleOperatorChange = (
    index: number,
    patch: Partial<EditableOperator>,
  ) => {
    updateFormState((prev) => ({
      ...prev,
      operators: prev.operators.map((op, i) =>
        i === index ? { ...op, ...patch } : op,
      ),
    }));
  };

  const handleAddOperator = (prefill?: Partial<EditableOperator>) => {
    commitFormState((prev) => ({
      ...prev,
      operators: [
        ...prev.operators,
        {
          ...createEmptyOperator(prev.operators.length + 1),
          ...prefill,
        },
      ],
    }));
  };

  const handleRemoveOperator = (index: number) => {
    commitFormState((prev) => ({
      ...prev,
      operators: prev.operators.filter((_, i) => i !== index),
    }));
  };

  const uploadAvatarFile = async (
    file: File,
  ): Promise<{ storageId: string; previewUrl: string }> => {
    if (!file.type.startsWith("image/")) {
      throw new Error("Please select an image file (PNG, JPG, WebP, or SVG).");
    }
    if (file.size > 4 * 1024 * 1024) {
      throw new Error("Image must be smaller than 4 MB.");
    }
    const uploadUrl = await generateRotatorAvatarUploadUrl({ workspaceId });
    const res = await fetch(uploadUrl, {
      method: "POST",
      headers: { "Content-Type": file.type || "application/octet-stream" },
      body: file,
    });
    if (!res.ok) {
      throw new Error("Failed to upload avatar image.");
    }
    const data = (await res.json()) as { storageId?: string };
    if (!data.storageId) {
      throw new Error("Upload succeeded but no storage ID was returned.");
    }
    return {
      storageId: data.storageId,
      previewUrl: URL.createObjectURL(file),
    };
  };

  const handleBrandAvatarUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingBrandAvatar(true);
    try {
      const { storageId, previewUrl } = await uploadAvatarFile(file);
      commitFormState((prev) => ({
        ...prev,
        widgetDesign: {
          ...prev.widgetDesign,
          avatarType: "upload",
          avatarStorageId: storageId,
          avatarPreviewUrl: previewUrl,
        },
      }));
      toast.success("Brand avatar uploaded");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not upload brand avatar"));
    } finally {
      setUploadingBrandAvatar(false);
    }
  };

  const handleOperatorAvatarUpload = async (
    index: number,
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingOpIndex(index);
    try {
      const { storageId, previewUrl } = await uploadAvatarFile(file);
      handleOperatorChange(index, {
        avatarStorageId: storageId,
        avatarPreviewUrl: previewUrl,
      });
      toast.success("Operator avatar uploaded");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not upload operator avatar"));
    } finally {
      setUploadingOpIndex(null);
    }
  };

  const destinationPhonePreview = useMemo(() => {
    if (formState.companyChannelId && formState.companyChannelId !== "custom") {
      const chPhone = channelPhoneMap.get(formState.companyChannelId);
      if (chPhone) return chPhone;
    }
    return (
      formState.companyPhone.replace(/\D/g, "") ||
      primaryChannel?.phoneNumber?.replace(/\D/g, "") ||
      ""
    );
  }, [
    formState.companyChannelId,
    formState.companyPhone,
    channelPhoneMap,
    primaryChannel,
  ]);

  const displayedLocalPhone = useMemo(
    () => splitPhoneNumber(formState.companyPhone, dialCode).localDigits,
    [formState.companyPhone, dialCode],
  );

  const livePreview = useMemo(
    () =>
      computeLiveMessagePreview(
        formState.messageTemplate,
        formState.operators,
        formState.name,
        destinationPhonePreview,
      ),
    [
      formState.messageTemplate,
      formState.operators,
      formState.name,
      destinationPhonePreview,
    ],
  );

  const studioWidgetDesign = useMemo(
    () => buildStudioWidgetDesign(formState.widgetDesign, formState.name),
    [formState.widgetDesign, formState.name],
  );

  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : "https://flowkestra-ai.vercel.app";
  const effectiveSlug = formState.slug.trim() || "sales-team";
  const directPublicUrl = `${origin}/wa/${effectiveSlug}`;
  const htmlLinkSnippet = `<a href="${directPublicUrl}" target="_blank" rel="noopener noreferrer">${(formState.widgetDesign.ctaLabel || "Chat on WhatsApp").replace(/[<>]/g, "")}</a>`;
  const widgetEmbedSnippet = useMemo(
    () =>
      buildWidgetEmbedSnippet({
        origin,
        slug: effectiveSlug,
        embedStyle: formState.widgetDesign.embedStyle,
        position: formState.widgetDesign.position,
        bubbleLayout: formState.widgetDesign.bubbleLayout,
        autoResize: formState.embedAutoResize,
      }),
    [
      origin,
      effectiveSlug,
      formState.widgetDesign.embedStyle,
      formState.widgetDesign.position,
      formState.widgetDesign.bubbleLayout,
      formState.embedAutoResize,
    ],
  );

  const persistRotatorLink = async (
    target: RotatorFormState,
    targetEditorTab: StudioTab = editorTab,
    options?: { silent?: boolean },
  ): Promise<boolean> => {
    const silent = Boolean(options?.silent);
    const prepared = prepareRotatorMutationPayload({
      workspaceId,
      editingLinkId,
      target,
      targetEditorTab,
      channelPhoneMap,
      primaryChannelPhone: primaryChannel?.phoneNumber,
    });
    if (!prepared.ok) {
      if (!silent) {
        toast.error(prepared.error);
        if (prepared.switchTab) setEditorTab(prepared.switchTab);
      }
      return false;
    }

    const sentJson = JSON.stringify(target);
    setSaving(true);
    try {
      const wasCreating = !editingLinkId;
      const savedId = await upsertRotatorLink(prepared.args);
      const resolvedSnapshot: RotatorFormState = {
        ...target,
        name: prepared.resolvedName,
        slug: prepared.resolvedSlug,
        widgetDesign: {
          ...target.widgetDesign,
          brandName: prepared.resolvedBrandName,
          accentColor: prepared.normalizedAccent,
        },
      };
      lastSyncedWidgetJsonRef.current = JSON.stringify(
        resolvedSnapshot.widgetDesign,
      );
      lastSavedFormRef.current = resolvedSnapshot;
      setEditingLinkId(savedId);
      setLinkInUrl(savedId, true);

      // Only clear dirty state / overwrite fields if user hasn't typed newer changes mid-flight
      if (JSON.stringify(linkFormRef.current) === sentJson) {
        setFormState(resolvedSnapshot);
        setFormDirty(false);
      }

      if (!silent) {
        toast.success(
          wasCreating
            ? "Live and ready! Copy your link, QR code, or widget code."
            : "Saved — live link and embed code updated.",
        );
      }
      if (wasCreating && slotHandoff.hasSlotHandoff) {
        await slotHandoff.attachCreatedAsset({
          assetKind: "rotator_link",
          assetId: savedId,
          assetTitle: prepared.resolvedName,
          assetSlug: prepared.resolvedSlug,
          isLive: target.status === "active",
          urlParamKey: "link",
        });
      }
      return true;
    } catch (err) {
      if (!silent) {
        toast.error(getErrorMessage(err, "Failed to save WhatsApp link"));
      }
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await persistRotatorLink(formState, editorTab);
  };

  const persistLinkRef = useRef(persistRotatorLink);
  useEffect(() => {
    persistLinkRef.current = persistRotatorLink;
  });

  useEffect(() => {
    if (!bridge) return;
    return bridge.registerBuildTarget({
      id: `crm-links-${workspaceId}`,
      tab: "crm-links",
      label: "WhatsApp Links & Widget Studio",
      applyPatch: (rawPatch: Record<string, unknown>) => {
        const patch = rawPatch as WhatsappLinkPatchPayload;
        const prevState = linkFormRef.current;
        const prevOpen = linkStudioOpenRef.current;
        const prevTab = linkEditorTabRef.current;

        const nextName = patch.name ?? prevState.name;
        const nextCompanyPhone = patch.companyPhone ?? prevState.companyPhone;
        const nextTab =
          patch.studioTab ??
          (patch.widgetDesign ? "widget" : prevOpen ? prevTab : "links");
        const nextState: RotatorFormState = {
          ...prevState,
          name: nextName,
          slug:
            patch.slug ??
            (!prevState.slug && nextName ? slugify(nextName) : prevState.slug),
          mode: patch.mode ?? prevState.mode,
          status: patch.status ?? prevState.status,
          companyChannelId:
            patch.companyPhone !== undefined ? "custom" : prevState.companyChannelId,
          companyPhone: nextCompanyPhone,
          messageTemplate: patch.messageTemplate ?? prevState.messageTemplate,
          widgetDesign: {
            ...prevState.widgetDesign,
            ...(patch.widgetDesign ?? {}),
          },
        };

        const undo = () => {
          setFormState(prevState);
          setStudioOpen(prevOpen);
          setEditorTab(prevTab);
          setUndoStack((u) => u.slice(0, -1));
          setRedoStack((r) => [...r.slice(-24), nextState]);
          setAiUndoHighlight(false);
        };

        setUndoStack((u) => [...u.slice(-24), prevState]);
        setRedoStack([]);
        setAiUndoHighlight(true);
        setStudioOpen(true);
        setEditorTab(nextTab);
        if (nextTab === "widget") {
          const nextEmbedStyle =
            patch.widgetDesign?.embedStyle ?? nextState.widgetDesign.embedStyle;
          setPreviewMode(nextEmbedStyle === "inline_card" ? "card" : "bubble");
        } else if (!prevOpen) {
          setPreviewMode("phone");
        }
        if (patch.widgetDesign?.embedStyle !== undefined) {
          setPreviewBubbleOpen(false);
        }
        if (patch.companyPhone !== undefined) {
          const parsed = splitPhoneNumber(patch.companyPhone, "62");
          setDialCode(parsed.dialCode);
        }
        setFormState(nextState);
        setFormDirty(true);

        if (patch.saveDraft) {
          void persistLinkRef.current(nextState, nextTab);
        } else {
          toast.success(patch.summary || "AI updated Links & Widget Studio live", {
            action: { label: "Undo", onClick: undo },
          });
        }

        return undo;
      },
    });
  }, [bridge, workspaceId]);

  const handleDelete = async (rotatorId: Id<"crmRotatorLinks">) => {
    try {
      await deleteRotatorLink({ workspaceId, rotatorId });
      if (editingLinkId === rotatorId) {
        setConfirmDeleteCurrentOpen(false);
        setStudioOpen(false);
        setEditingLinkId(null);
        setFormDirty(false);
        setLinkInUrl(null, true);
      }
      if (qrModalLink?._id === rotatorId) {
        setQrModalLink(null);
      }
      toast.success("Deleted");
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to delete"));
    }
  };

  const handleUndo = useCallback(() => {
    const currentStack = undoStackRef.current;
    if (currentStack.length === 0) return;
    const previous = currentStack[currentStack.length - 1]!;
    const current = linkFormRef.current;
    const nextStack = currentStack.slice(0, -1);
    undoStackRef.current = nextStack;
    setUndoStack(nextStack);
    setRedoStack((r) => {
      const nextRedo = [...r.slice(-24), current];
      redoStackRef.current = nextRedo;
      return nextRedo;
    });
    setFormState(previous);
    setDialCode(splitPhoneNumber(previous.companyPhone, "62").dialCode);
    setFormDirty(true);
    if (nextStack.length === 0) setAiUndoHighlight(false);
    if (editingLinkIdRef.current) {
      void persistLinkRef.current(previous, linkEditorTabRef.current, {
        silent: true,
      });
    }
    toast.success("Reverted last change");
  }, []);

  const handleRedo = useCallback(() => {
    const currentRedo = redoStackRef.current;
    if (currentRedo.length === 0) return;
    const next = currentRedo[currentRedo.length - 1]!;
    const current = linkFormRef.current;
    const nextRedo = currentRedo.slice(0, -1);
    redoStackRef.current = nextRedo;
    setRedoStack(nextRedo);
    setUndoStack((u) => {
      const nextUndo = [...u.slice(-24), current];
      undoStackRef.current = nextUndo;
      return nextUndo;
    });
    setFormState(next);
    setDialCode(splitPhoneNumber(next.companyPhone, "62").dialCode);
    setFormDirty(true);
    if (editingLinkIdRef.current) {
      void persistLinkRef.current(next, linkEditorTabRef.current, {
        silent: true,
      });
    }
  }, []);

  const handleReset = useCallback(() => {
    const baseline = lastSavedFormRef.current;
    setUndoStack((u) => [...u.slice(-24), linkFormRef.current]);
    setRedoStack([]);
    setFormState(baseline);
    setDialCode(splitPhoneNumber(baseline.companyPhone, "62").dialCode);
    setFormDirty(false);
    focusSnapshotRef.current = null;
    toast.success("Reverted unsaved changes");
  }, []);

  // Global Ctrl+Z / Ctrl+Y undo/redo inside the Link Studio (skips active text inputs)
  useEffect(() => {
    if (!studioOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (!mod || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey) {
        if (undoStack.length === 0) return;
        e.preventDefault();
        handleUndo();
      } else if ((key === "z" && e.shiftKey) || key === "y") {
        if (redoStack.length === 0) return;
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [studioOpen, undoStack.length, redoStack.length, handleUndo, handleRedo]);

  const handleEditorFocusCapture = (e: React.FocusEvent<HTMLElement>) => {
    const target = e.target;
    if (
      (target instanceof HTMLInputElement &&
        target.type !== "file" &&
        target.type !== "checkbox" &&
        target.type !== "radio") ||
      target instanceof HTMLTextAreaElement
    ) {
      focusSnapshotRef.current = {
        json: JSON.stringify(linkFormRef.current),
        state: linkFormRef.current,
      };
    }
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
    if (captured && captured.json !== JSON.stringify(linkFormRef.current)) {
      setUndoStack((u) => [...u.slice(-24), captured.state]);
      setRedoStack([]);
    }

    if (skipBlurSave) return;

    window.setTimeout(() => {
      if (
        editingLinkIdRef.current &&
        formDirtyRef.current &&
        !savingRef.current
      ) {
        void persistLinkRef.current(
          linkFormRef.current,
          linkEditorTabRef.current,
          { silent: true },
        );
      }
    }, 0);
  };

  // Sync live Studio context up to GrowthCrmPage -> Right-Pane Co-Pilot
  useEffect(() => {
    if (!onStudioContextChange) return;
    onStudioContextChange(
      buildLinksStudioContextSummary({
        studioOpen,
        links,
        editorTab,
        editingLinkId,
        name: formState.name,
        slug: formState.slug,
        status: formState.status,
        mode: formState.mode,
        destinationPhone: destinationPhonePreview,
        messageTemplate: formState.messageTemplate,
        operatorsCount: formState.operators.length,
        widgetDesign: formState.widgetDesign,
      }),
    );
  }, [
    onStudioContextChange,
    studioOpen,
    editorTab,
    links,
    editingLinkId,
    formState.name,
    formState.slug,
    formState.status,
    formState.mode,
    destinationPhonePreview,
    formState.messageTemplate,
    formState.operators.length,
    formState.widgetDesign,
  ]);

  // Live Co-Pilot sync: update widgetDesign when underlying links query updates
  useEffect(() => {
    if (!studioOpen || !editingLink) return;
    const incomingDesign = extractWidgetDesign(editingLink);
    const nextJson = JSON.stringify(incomingDesign);
    if (nextJson === lastSyncedWidgetJsonRef.current) return;
    lastSyncedWidgetJsonRef.current = nextJson;
    if (formDirty) return;

    queueMicrotask(() => {
      setFormState((prev) => {
        const synced = {
          ...prev,
          name: editingLink.name,
          slug: editingLink.slug,
          mode: editingLink.mode,
          status: editingLink.status,
          messageTemplate: editingLink.messageTemplate ?? prev.messageTemplate,
          widgetDesign: incomingDesign,
        };
        lastSavedFormRef.current = synced;
        return synced;
      });
      toast.success("Widget updated from Co-Pilot");
    });
  }, [studioOpen, editingLink, formDirty]);

  const showMissingPhoneNotice = destinationPhonePreview.length < 6;

  const activeOpsDistribution = useMemo(
    () => computeActiveOpsDistribution(formState.operators, formState.mode),
    [formState.operators, formState.mode],
  );

  const availableTeammates = useMemo(() => {
    const assignedUserIds = new Set(
      formState.operators.map((op) => op.userId).filter(Boolean),
    );
    return (membersData?.members ?? []).filter(
      (m) => !assignedUserIds.has(m.userId),
    );
  }, [membersData?.members, formState.operators]);

  const stepItems = useMemo(
    () => [
      {
        id: "links" as const,
        icon: Link2,
        title: STUDIO_TAB_LABELS.links,
        subtitle: editingLink
          ? `${editingLink.clicks ?? 0} ${(editingLink.clicks ?? 0) === 1 ? "click" : "clicks"} · /wa/${effectiveSlug}`
          : `Short link · /wa/${effectiveSlug}`,
      },
      {
        id: "widget" as const,
        icon: MessageSquare,
        title: STUDIO_TAB_LABELS.widget,
        subtitle: "Optional floating bubble",
      },
      {
        id: "rotator" as const,
        icon: Users,
        title: STUDIO_TAB_LABELS.rotator,
        subtitle:
          formState.operators.length > 0
            ? `${formState.operators.length} ${formState.operators.length === 1 ? "rep" : "reps"} rotating`
            : "Optional rep rotation",
      },
    ],
    [editingLink, effectiveSlug, formState.operators.length],
  );

  return (
    <>
      {studioOpen ? (
        <form
          onSubmit={(e) => void handleSave(e)}
          className="@container flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden bg-background"
        >
          <LinksStudioHeader
            linkName={formState.name}
            status={formState.status}
            editorTab={editorTab}
            isSaved={Boolean(editingLinkId)}
            formDirty={formDirty}
            saving={saving}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            aiUndoHighlight={aiUndoHighlight}
            onBack={() => {
              if (formDirty) {
                setConfirmDiscardOpen(true);
              } else {
                setStudioOpen(false);
                setLinkInUrl(null, false);
              }
            }}
            onToggleStatus={(nextActive) => {
              const nextStatus = nextActive ? "active" : "paused";
              commitFormState((prev) => ({
                ...prev,
                status: nextStatus,
              }));
              if (editingLinkIdRef.current) {
                void persistLinkRef.current(
                  { ...linkFormRef.current, status: nextStatus },
                  linkEditorTabRef.current,
                  { silent: true },
                );
              }
            }}
            onCopyLink={() =>
              void copyText(directPublicUrl, "WhatsApp link copied")
            }
            onOpenQr={editingLink ? () => setQrModalLink(editingLink) : undefined}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onReset={handleReset}
            onRequestDelete={
              editingLinkId ? () => setConfirmDeleteCurrentOpen(true) : undefined
            }
            onFocusCopilot={onFocusCopilot}
          />

          {/* Calm Two-Column Split (matches Campaigns Editor & Strategy Plan Editor) */}
          <div
            onFocusCapture={handleEditorFocusCapture}
            onBlurCapture={handleEditorBlurCapture}
            className="flex min-h-0 flex-1 flex-col @[480px]:flex-row"
          >
            {/* Left Rail: Pinned Link Name + 3 Steps + Single Unified Preview */}
            <aside
              aria-label="WhatsApp link editor navigation and preview"
              className="flex max-h-72 w-full shrink-0 flex-col gap-2 overflow-y-auto border-b bg-muted/15 p-3 @[480px]:max-h-none @[480px]:w-[308px] @[680px]:w-[336px] @[880px]:w-[352px] @[480px]:border-r @[480px]:border-b-0"
            >
              {/* Pinned Link Name Card (visible across all 3 steps) */}
              <div className="space-y-1 rounded-xl border border-border/60 bg-card/60 p-2.5">
                <div className="flex min-w-0 items-center gap-x-1.5 px-1 text-[10.5px] whitespace-nowrap text-muted-foreground">
                  <span className="inline-flex shrink-0 items-center gap-1">
                    <span
                      className={cn(
                        "size-1.5 rounded-full",
                        formState.status === "active"
                          ? "bg-emerald-500"
                          : "bg-amber-500",
                      )}
                    />
                    <span>
                      {formState.status === "active" ? "Active" : "Paused"}
                    </span>
                  </span>
                  <span aria-hidden="true" className="shrink-0">·</span>
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(directPublicUrl, "WhatsApp link copied")
                    }
                    title="Click to copy full WhatsApp link"
                    className="inline-flex min-w-0 flex-1 cursor-pointer items-center gap-1 font-mono transition-colors hover:text-foreground"
                  >
                    <span className="truncate">/wa/{effectiveSlug}</span>
                    <Copy className="size-2.5 shrink-0 opacity-70" />
                  </button>
                  {editingLink && (
                    <>
                      <span aria-hidden="true" className="shrink-0">·</span>
                      <span className="inline-flex shrink-0 items-center gap-0.5 tabular-nums">
                        <MousePointerClick className="size-2.5" />
                        {editingLink.clicks ?? 0}
                      </span>
                    </>
                  )}
                </div>

                <div className="group relative flex items-center">
                  <Input
                    id="rotator-name"
                    value={formState.name}
                    maxLength={120}
                    onChange={(e) => handleNameChange(e.target.value)}
                    placeholder="Link title (e.g. Sales Inquiry)"
                    aria-label="Link title"
                    className="h-auto rounded-lg border-transparent bg-transparent px-1.5 py-1 pr-6 text-sm font-semibold tracking-tight text-foreground shadow-none transition-colors hover:bg-muted/40 focus-visible:border-border/70 focus-visible:bg-background focus-visible:ring-0"
                  />
                  <Pencil className="pointer-events-none absolute right-1.5 size-3 text-muted-foreground/60 opacity-0 transition-opacity group-focus-within:opacity-0 group-hover:opacity-100" />
                </div>
              </div>

              {/* 3 Step Cards */}
              <div className="space-y-1.5 border-t border-border/60 pt-2.5">
                {stepItems.map(({ id, icon: StepIcon, title, subtitle }) => {
                  const active = editorTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-current={active ? "page" : undefined}
                      onClick={() => {
                        setEditorTab(id);
                        if (id === "widget") {
                          setPreviewBubbleOpen(false);
                          setPreviewMode(
                            formState.widgetDesign.embedStyle === "inline_card"
                              ? "card"
                              : "bubble",
                          );
                        } else {
                          setPreviewMode("phone");
                        }
                      }}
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

              {/* Single Unified Live Preview (Phone · QR · Bubble · Card) */}
              <UnifiedLinkPreview
                mode={previewMode}
                onModeChange={setPreviewMode}
                title={formState.name || formState.widgetDesign.brandName}
                phoneDigits={destinationPhonePreview}
                messagePreview={livePreview}
                slug={effectiveSlug}
                publicUrl={directPublicUrl}
                avatarUrl={formState.widgetDesign.avatarPreviewUrl}
                isSaved={Boolean(editingLinkId)}
                isDirty={formDirty}
                onCopyLink={() =>
                  void copyText(directPublicUrl, "WhatsApp link copied")
                }
                design={studioWidgetDesign}
                operators={formState.operators.map((op) => ({
                  id: op.id,
                  name: op.name || "Team Rep",
                  roleLabel: op.roleLabel,
                  avatarUrl: op.avatarPreviewUrl,
                  active: op.active,
                }))}
                bubbleOpen={previewBubbleOpen}
                onBubbleOpenChange={setPreviewBubbleOpen}
                showRoutingHint={editorTab === "rotator"}
              />
            </aside>

            {/* Right Calm Canvas */}
            <main className="@container min-w-0 flex-1 overflow-y-auto bg-background p-4 sm:p-6">
              {editorTab === "links" && (
                <LinkSetupTab
                  formState={formState}
                  channels={channels}
                  channelPhoneMap={channelPhoneMap}
                  dialCode={dialCode}
                  displayedLocalPhone={displayedLocalPhone}
                  destinationPhonePreview={destinationPhonePreview}
                  directPublicUrl={directPublicUrl}
                  htmlLinkSnippet={htmlLinkSnippet}
                  showDynamicTags={showDynamicTags}
                  showAdvancedDrawer={showAdvancedDrawer}
                  onToggleDynamicTags={() => setShowDynamicTags((v) => !v)}
                  onToggleAdvancedDrawer={() => setShowAdvancedDrawer((v) => !v)}
                  onDialCodeChange={setDialCode}
                  onSlugManualEdit={() => setSlugManuallyEdited(true)}
                  onUpdateFormState={updateFormState}
                  onCommitFormState={commitFormState}
                  onCopyHtml={() =>
                    void copyText(htmlLinkSnippet, "HTML link snippet copied")
                  }
                />
              )}

              {editorTab === "widget" && (
                <WidgetDesignTab
                  formState={formState}
                  showMissingPhoneNotice={showMissingPhoneNotice}
                  onJumpToLinkSetup={() => {
                    setEditorTab("links");
                    setPreviewMode("phone");
                  }}
                  onJumpToTeamSharing={() => {
                    setEditorTab("rotator");
                    setPreviewMode("phone");
                  }}
                  onUpdateFormState={updateFormState}
                  onWidgetDesignChange={handleWidgetDesignChange}
                  uploadingBrandAvatar={uploadingBrandAvatar}
                  onBrandAvatarUpload={handleBrandAvatarUpload}
                  widgetEmbedSnippet={widgetEmbedSnippet}
                  isSaved={Boolean(editingLinkId)}
                  isDirty={formDirty}
                  copiedWidgetCode={copiedWidgetCode}
                  onCopyWidgetCode={() => {
                    void copyText(
                      widgetEmbedSnippet,
                      "Widget embed code copied",
                    );
                    setCopiedWidgetCode(true);
                    window.setTimeout(() => setCopiedWidgetCode(false), 1800);
                  }}
                  showCustomCodeDrawer={showCustomCodeDrawer}
                  onToggleCustomCodeDrawer={() =>
                    setShowCustomCodeDrawer((prev) => !prev)
                  }
                />
              )}

              {editorTab === "rotator" && (
                <RotatorRoutingTab
                  formState={formState}
                  destinationPhonePreview={destinationPhonePreview}
                  activeOpsDistribution={activeOpsDistribution}
                  availableTeammates={availableTeammates}
                  uploadingOpIndex={uploadingOpIndex}
                  directPublicUrl={directPublicUrl}
                  isSaved={Boolean(editingLinkId)}
                  isDirty={formDirty}
                  onUpdateFormState={updateFormState}
                  onAddOperator={handleAddOperator}
                  onOperatorChange={handleOperatorChange}
                  onRemoveOperator={handleRemoveOperator}
                  onOperatorAvatarUpload={handleOperatorAvatarUpload}
                  onCopyRotatorLink={() =>
                    void copyText(directPublicUrl, "Rotator link copied")
                  }
                />
              )}
            </main>
          </div>
        </form>
      ) : (
        <LinksOverview
          links={links}
          origin={origin}
          highlightLabel={highlightLabel}
          onOpenCreateStudio={openCreateStudio}
          onLaunchStarterTemplate={launchStarterTemplate}
          onOpenEditStudio={openEditStudio}
          onCopyLink={(url) => void copyText(url, "WhatsApp link copied")}
          onOpenQrModal={setQrModalLink}
          onDeleteLink={handleDelete}
          onAskGia={(prompt, targetTab) => {
            const lower = prompt.toLowerCase();
            const inferredTab: StudioTab =
              targetTab ??
              (/\b(widget|button|bubble|floating|inline card|website)\b/.test(lower)
                ? "widget"
                : /\b(rotator|sales rep|team sharing|share leads|round robin)\b/.test(lower)
                  ? "rotator"
                  : "links");
            openCreateStudio(inferredTab);
            window.requestAnimationFrame(() => {
              if (onStartGiaGuided) {
                onStartGiaGuided(prompt);
              } else {
                onFocusCopilot?.(prompt);
              }
            });
          }}
        />
      )}

      <LinksDialogs
        qrModalLink={qrModalLink}
        origin={origin}
        onCloseQrModal={() => setQrModalLink(null)}
        onCopyLink={(url) => void copyText(url, "WhatsApp link copied")}
        confirmDiscardOpen={confirmDiscardOpen}
        onConfirmDiscardOpenChange={setConfirmDiscardOpen}
        onConfirmDiscard={() => {
          setFormDirty(false);
          setStudioOpen(false);
          setLinkInUrl(null, false);
        }}
      />

      <ConfirmDeleteDialog
        open={confirmDeleteCurrentOpen}
        onOpenChange={setConfirmDeleteCurrentOpen}
        title="Delete WhatsApp link?"
        description={`This will permanently remove "${formState.name || effectiveSlug}" and deactivate /wa/${effectiveSlug}.`}
        confirmLabel="Delete"
        onConfirm={() => {
          if (editingLinkId) {
            void handleDelete(editingLinkId);
          }
        }}
      />
    </>
  );
}
