import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { useSearchParams } from "react-router-dom";
import {
  Bot,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  ImagePlus,
  Palette,
  Pencil,
  Plus,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  ConfirmDeleteButton,
  ConfirmDeleteDialog,
} from "@/components/confirm-delete.tsx";
import { STUDIO_GREEN_OUTLINE } from "@/components/studio-ui.tsx";
import {
  AnimatedBotAvatar,
  BOT_AVATAR_CHARACTERS,
} from "@/components/animated-bot-avatar.tsx";
import type {
  ChatbotMessageItem,
  ChatbotWidgetConfig,
} from "@/components/chatbot-widget-card.tsx";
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
import { useOptionalWorkspaceEditorBridge } from "../../_lib/workspace-editor-bridge-core.ts";
import type { WebsiteChatbotPatchPayload } from "@/convex/lib/marketing_studio_tools.ts";
import {
  buildChatbotEmbedSnippet,
  CHATBOT_VISUAL_THEMES,
  ChatbotInstallCard,
  type ChatbotStagePatch,
} from "./chatbot-studio-stage.tsx";
import { ChatbotsHomeView } from "./chatbots/chatbots-home-view.tsx";
import { ChatbotStudioHeader } from "./chatbots/chatbot-studio-header.tsx";
import {
  UnifiedChatbotPreview,
  type ChatbotPreviewMode,
} from "./chatbots/unified-chatbot-preview.tsx";
import {
  ACCENT_SWATCHES,
  buildChatbotsHubContextSummary,
  buildChatbotStudioContextSummary,
  createInitialChatbotFormState,
  createStarterChatbotFormState,
  PROACTIVE_DELAY_OPTIONS,
  SURFACE_TONES,
  type ChatbotFormState,
  type ChatbotItem,
  type ChatbotStarterTemplate,
  type StudioTab,
} from "./chatbots/chatbot-types.ts";
import { slugify } from "./crm-shared-helpers.ts";
import { useCampaignSlotHandoff } from "./shared/use-campaign-slot-handoff.ts";

function isTrackableTextInput(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.closest("[data-skip-blur-save]")) return false;
  if (
    target instanceof HTMLInputElement &&
    target.type !== "file" &&
    target.type !== "checkbox" &&
    target.type !== "radio"
  ) {
    return true;
  }
  return target instanceof HTMLTextAreaElement;
}

export default function ChatbotsTab({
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
  const chatbots = useQuery(api.chatbots.listChatbots, { workspaceId });
  const agents = useQuery(api.agents.list, { workspaceId });
  const upsertChatbot = useMutation(api.chatbots.upsertChatbot);
  const deleteChatbot = useMutation(api.chatbots.deleteChatbot);
  const generateUploadUrl = useMutation(
    api.chatbots.generateChatbotAvatarUploadUrl,
  );
  const sendPublicMessage = useAction(api.chatbots.sendPublicChatbotMessage);
  const capturePublicLead = useMutation(api.chatbots.capturePublicChatbotLead);

  const [searchParams, setSearchParams] = useSearchParams();
  const urlBotId = searchParams.get("bot") as Id<"crmChatbotWidgets"> | null;
  const slotHandoff = useCampaignSlotHandoff(workspaceId);

  const setBotInUrl = useCallback(
    (nextBotId: Id<"crmChatbotWidgets"> | null, replace = false) => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          params.set("tab", "chatbots");
          if (nextBotId) {
            params.set("bot", nextBotId);
          } else {
            params.delete("bot");
          }
          return params;
        },
        { replace },
      );
    },
    [setSearchParams],
  );

  const enabledAgents = useMemo(
    () => (agents ?? []).filter((a) => a.enabled),
    [agents],
  );
  const defaultAgentId = useMemo(() => {
    const specialist = enabledAgents.find(
      (a) => a.systemRole !== "gia" && !a.tags?.includes("gia"),
    );
    return specialist?._id ?? enabledAgents[0]?._id ?? agents?.[0]?._id ?? "";
  }, [enabledAgents, agents]);

  const [studioOpen, setStudioOpen] = useState(false);

  useEffect(() => {
    onStudioModeChange?.(studioOpen);
  }, [studioOpen, onStudioModeChange]);

  useEffect(() => {
    return () => onStudioModeChange?.(false);
  }, [onStudioModeChange]);

  const [editorTab, setEditorTab] = useState<StudioTab>("setup");
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [previewMode, setPreviewMode] = useState<ChatbotPreviewMode>("bubble");
  const [editingChatbotId, setEditingChatbotId] =
    useState<Id<"crmChatbotWidgets"> | null>(null);
  const [formState, setFormState] = useState<ChatbotFormState>(() =>
    createInitialChatbotFormState(),
  );
  const [formDirty, setFormDirty] = useState(false);
  const [undoStack, setUndoStack] = useState<ChatbotFormState[]>([]);
  const [redoStack, setRedoStack] = useState<ChatbotFormState[]>([]);
  const [aiUndoHighlight, setAiUndoHighlight] = useState(false);
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarPromptDraft, setAvatarPromptDraft] = useState("");
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(
    null,
  );

  // Studio Live Test Chat State
  const [testSessionSeq, setTestSessionSeq] = useState(1);
  const testSessionToken = `studio_test_${workspaceId}_${testSessionSeq}`;
  const [testMessages, setTestMessages] = useState<ChatbotMessageItem[]>([]);
  const [testSending, setTestSending] = useState(false);
  const [testLeadCaptured, setTestLeadCaptured] = useState(false);

  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);
  const editorMainRef = useRef<HTMLDivElement | null>(null);
  const suppressUrlRestoreRef = useRef(false);
  const restoredUrlBotRef = useRef<string | null>(null);
  const focusSnapshotRef = useRef<{
    json: string;
    state: ChatbotFormState;
  } | null>(null);
  const bridge = useOptionalWorkspaceEditorBridge();

  const editingBot = useMemo(
    () =>
      editingChatbotId && chatbots
        ? chatbots.find((b) => b._id === editingChatbotId) ?? null
        : null,
    [editingChatbotId, chatbots],
  );

  const sessions = useQuery(
    api.chatbots.listChatbotSessions,
    studioOpen && editingChatbotId
      ? { workspaceId, chatbotId: editingChatbotId }
      : "skip",
  );

  const effectiveAgentId = formState.agentId || defaultAgentId;
  const assignedAgentObj = useMemo(
    () => (agents ?? []).find((a) => a._id === effectiveAgentId) ?? null,
    [agents, effectiveAgentId],
  );

  const effectiveSlug = formState.slug.trim() || "ai-concierge";
  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : "https://flowkestra-ai.vercel.app";
  const publicUrl = `${origin}/chat/${effectiveSlug}`;

  const embedSnippet = useMemo(
    () =>
      buildChatbotEmbedSnippet({
        origin,
        slug: effectiveSlug,
        position: formState.design.position,
      }),
    [origin, effectiveSlug, formState.design.position],
  );

  // Sync rich live context up to GrowthCrmPage -> Unified Multi-Agent Right Pane
  useEffect(() => {
    if (!onStudioContextChange) return;
    if (!studioOpen) {
      onStudioContextChange(buildChatbotsHubContextSummary(chatbots, origin));
      return;
    }
    onStudioContextChange(
      buildChatbotStudioContextSummary({
        formState,
        assignedAgentName: assignedAgentObj?.name ?? "Unassigned",
        editorTab,
        isSaved: Boolean(editingChatbotId),
        isDirty: formDirty,
        sessionCount: sessions?.length ?? editingBot?.sessionCount,
        leadCount: editingBot?.leadCount,
        origin,
      }),
    );
  }, [
    onStudioContextChange,
    studioOpen,
    chatbots,
    origin,
    formState,
    assignedAgentObj?.name,
    editorTab,
    editingChatbotId,
    formDirty,
    sessions?.length,
    editingBot?.sessionCount,
    editingBot?.leadCount,
  ]);

  // Reset right-pane scroll when switching step cards or opening studio
  useEffect(() => {
    if (editorMainRef.current) {
      editorMainRef.current.scrollTop = 0;
    }
  }, [editorTab, studioOpen, editingChatbotId]);

  const updateFormState = (
    updater: (prev: ChatbotFormState) => ChatbotFormState,
  ) => {
    setFormDirty(true);
    setFormState(updater);
  };

  const handleNameChange = (nextName: string) => {
    updateFormState((prev) => ({
      ...prev,
      name: nextName,
      slug: slugManuallyEdited ? prev.slug : slugify(nextName),
      design: {
        ...prev.design,
        brandName:
          prev.design.brandName === prev.name ||
          prev.design.brandName === "AI Concierge"
            ? nextName || "AI Concierge"
            : prev.design.brandName,
      },
    }));
  };

  const commitDirectStageEdit = (patch: ChatbotStagePatch) => {
    setUndoStack((u) => [...u.slice(-24), formState]);
    setRedoStack([]);
    setFormDirty(true);
    setFormState((prev) => ({
      ...prev,
      ...(patch.welcomeMessage !== undefined
        ? { welcomeMessage: patch.welcomeMessage }
        : {}),
      ...(patch.proactiveGreeting !== undefined
        ? { proactiveGreeting: patch.proactiveGreeting }
        : {}),
      ...(patch.starterPrompts !== undefined
        ? { starterPrompts: patch.starterPrompts }
        : {}),
      ...(patch.design
        ? {
            design: {
              ...prev.design,
              ...patch.design,
            },
          }
        : {}),
    }));
  };

  const resetTestConversation = useCallback(() => {
    setTestSessionSeq((n) => n + 1);
    setTestMessages([]);
    setTestLeadCaptured(false);
  }, []);

  const closeStudioToHome = useCallback(
    (replaceUrl = false) => {
      suppressUrlRestoreRef.current = true;
      restoredUrlBotRef.current = null;
      setFormDirty(false);
      setStudioOpen(false);
      setEditingChatbotId(null);
      setPreviewMode("bubble");
      setBotInUrl(null, replaceUrl);
    },
    [setBotInUrl],
  );

  const openCreateStudio = useCallback(
    (initialTab: StudioTab = "setup") => {
      suppressUrlRestoreRef.current = false;
      restoredUrlBotRef.current = null;
      setEditingChatbotId(null);
      const initial = createInitialChatbotFormState(null, defaultAgentId);
      const prefilledName =
        !initial.name.trim() &&
        slotHandoff.hasSlotHandoff &&
        slotHandoff.draftTitle
          ? slotHandoff.draftTitle
          : initial.name;
      setFormState({
        ...initial,
        name: prefilledName,
        slug: prefilledName ? slugify(prefilledName) : initial.slug,
        design: {
          ...initial.design,
          brandName: prefilledName || initial.design.brandName,
        },
      });
      setFormDirty(false);
      setUndoStack([]);
      setRedoStack([]);
      setAiUndoHighlight(false);
      setSlugManuallyEdited(false);
      setEditorTab(initialTab);
      setPreviewMode("bubble");
      resetTestConversation();
      setStudioOpen(true);
      setBotInUrl(null, true);
    },
    [
      defaultAgentId,
      slotHandoff.hasSlotHandoff,
      slotHandoff.draftTitle,
      resetTestConversation,
      setBotInUrl,
    ],
  );

  const launchStarterTemplate = (template: ChatbotStarterTemplate) => {
    suppressUrlRestoreRef.current = false;
    restoredUrlBotRef.current = null;
    setEditingChatbotId(null);
    const starterState = createStarterChatbotFormState(
      template,
      defaultAgentId,
    );
    setFormState(
      slotHandoff.hasSlotHandoff && slotHandoff.draftTitle
        ? {
            ...starterState,
            name: slotHandoff.draftTitle,
            slug: slugify(slotHandoff.draftTitle) || starterState.slug,
            design: {
              ...starterState.design,
              brandName: slotHandoff.draftTitle,
            },
          }
        : starterState,
    );
    setFormDirty(true);
    setUndoStack([]);
    setRedoStack([]);
    setAiUndoHighlight(false);
    setSlugManuallyEdited(false);
    setEditorTab("setup");
    setPreviewMode("bubble");
    resetTestConversation();
    setStudioOpen(true);
    setBotInUrl(null, true);
  };

  const openEditStudio = useCallback(
    (bot: ChatbotItem, initialTab: StudioTab = "setup", updateUrl = true) => {
      suppressUrlRestoreRef.current = false;
      setEditingChatbotId(bot._id);
      setFormState(createInitialChatbotFormState(bot, defaultAgentId));
      setFormDirty(false);
      setUndoStack([]);
      setRedoStack([]);
      setAiUndoHighlight(false);
      setSlugManuallyEdited(true);
      setEditorTab(initialTab);
      setPreviewMode("bubble");
      resetTestConversation();
      setStudioOpen(true);
      if (updateUrl) {
        setBotInUrl(bot._id, false);
      }
    },
    [defaultAgentId, resetTestConversation, setBotInUrl],
  );

  const handleStartGiaGuided = useCallback(
    (prompt: string) => {
      openCreateStudio("setup");
      window.requestAnimationFrame(() => {
        if (onStartGiaGuided) {
          onStartGiaGuided(prompt);
        } else {
          onFocusCopilot?.(prompt);
        }
      });
    },
    [openCreateStudio, onStartGiaGuided, onFocusCopilot],
  );

  // Restore open chatbot from URL (?tab=chatbots&bot=<id>) and recover cleanly if deleted/missing
  useEffect(() => {
    if (!urlBotId) {
      suppressUrlRestoreRef.current = false;
      restoredUrlBotRef.current = null;
      return;
    }
    if (suppressUrlRestoreRef.current) return;
    if (!chatbots) return;

    const match = chatbots.find((b) => b._id === urlBotId);
    if (!match) {
      restoredUrlBotRef.current = null;
      setBotInUrl(null, true);
      if (studioOpen && editingChatbotId === urlBotId) {
        queueMicrotask(() => {
          setFormDirty(false);
          setStudioOpen(false);
          setEditingChatbotId(null);
        });
      }
      return;
    }

    if (studioOpen && editingChatbotId === urlBotId) {
      restoredUrlBotRef.current = urlBotId;
      return;
    }

    if (restoredUrlBotRef.current === urlBotId) return;
    restoredUrlBotRef.current = urlBotId;
    queueMicrotask(() => {
      openEditStudio(match, "setup", false);
    });
  }, [
    urlBotId,
    chatbots,
    studioOpen,
    editingChatbotId,
    openEditStudio,
    setBotInUrl,
  ]);

  const copyText = async (text: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(msg);
    } catch {
      toast.error("Could not copy to clipboard");
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file (PNG, JPG, WebP, or SVG).");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      toast.error("Image must be smaller than 4 MB.");
      return;
    }
    setUploadingAvatar(true);
    try {
      const uploadUrl = await generateUploadUrl({ workspaceId });
      const res = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      });
      if (!res.ok) throw new Error("Upload failed");
      const data = (await res.json()) as { storageId?: string };
      if (!data.storageId) throw new Error("No storage ID returned");
      const previewUrl = URL.createObjectURL(file);
      updateFormState((prev) => ({
        ...prev,
        design: {
          ...prev.design,
          avatarCharacter: "upload",
          avatarStorageId: data.storageId,
          avatarPreviewUrl: previewUrl,
        },
      }));
      toast.success("Custom avatar uploaded");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not upload avatar"));
    } finally {
      setUploadingAvatar(false);
    }
  };

  const stageConfig: ChatbotWidgetConfig = useMemo(
    () => ({
      name: formState.name.trim() || "Website AI Assistant",
      slug: effectiveSlug,
      agentName: assignedAgentObj?.name ?? "Flowkestra Agent",
      welcomeMessage: formState.welcomeMessage,
      proactiveGreeting: formState.proactiveGreeting,
      proactiveDelaySeconds: formState.proactiveDelaySeconds,
      starterPrompts: formState.starterPrompts,
      leadCaptureEnabled: formState.leadCaptureEnabled,
      whatsappHandoffPhone: formState.whatsappHandoffPhone,
      avatarUrl: formState.design.avatarPreviewUrl,
      design: {
        avatarCharacter: formState.design.avatarCharacter,
        avatarStorageId: formState.design.avatarStorageId,
        animateAvatar: formState.design.animateAvatar,
        brandName:
          formState.design.brandName.trim() ||
          formState.name.trim() ||
          "AI Concierge",
        subtitle: formState.design.subtitle,
        accentColor: formState.design.accentColor,
        surfaceTone: formState.design.surfaceTone,
        position: formState.design.position,
        showOnlineDot: formState.design.showOnlineDot,
      },
    }),
    [formState, effectiveSlug, assignedAgentObj?.name],
  );

  const persistChatbot = async (
    target: ChatbotFormState,
    options?: { silent?: boolean },
  ) => {
    const silent = Boolean(options?.silent);
    const currentEditingId = editingChatbotIdRef.current;
    // Never silently auto-save an unsaved draft or AI-generated unsaved draft
    if (silent && !currentEditingId) return;

    const resolvedAgentId = target.agentId || defaultAgentIdRef.current;
    if (!resolvedAgentId) {
      if (!silent) {
        toast.error("Please assign an AI Agent before saving.");
      }
      return;
    }
    const resolvedName = target.name.trim() || "Website AI Assistant";
    const resolvedSlug = target.slug.trim() || slugify(resolvedName);
    if (resolvedSlug.length < 2) {
      if (!silent) {
        toast.error("Short URL must be at least 2 characters.");
      }
      return;
    }

    const cleanAccent = /^#[0-9a-fA-F]{6}$/.test(
      target.design.accentColor.trim(),
    )
      ? target.design.accentColor.trim()
      : "#16a34a";

    const sentJson = JSON.stringify(target);
    savingRef.current = true;
    setSaving(true);
    try {
      const wasCreating = !currentEditingId;
      const savedId = await upsertChatbot({
        workspaceId,
        chatbotId: currentEditingId ?? undefined,
        name: resolvedName,
        slug: resolvedSlug,
        agentId: resolvedAgentId as Id<"agents">,
        status: target.status,
        welcomeMessage:
          target.welcomeMessage.trim() || "Hi there! How can I help you today?",
        proactiveGreeting: target.proactiveGreeting.trim() || undefined,
        proactiveDelaySeconds: target.proactiveDelaySeconds,
        starterPrompts: target.starterPrompts
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 4),
        leadCaptureEnabled: target.leadCaptureEnabled,
        whatsappHandoffPhone: target.whatsappHandoffPhone.trim() || undefined,
        design: {
          avatarCharacter: target.design.avatarCharacter,
          ...(target.design.avatarStorageId
            ? {
                avatarStorageId: target.design
                  .avatarStorageId as Id<"_storage">,
              }
            : {}),
          animateAvatar: target.design.animateAvatar,
          brandName: target.design.brandName.trim() || resolvedName,
          subtitle: target.design.subtitle.trim() || undefined,
          accentColor: cleanAccent,
          surfaceTone: target.design.surfaceTone,
          position: target.design.position,
          showOnlineDot: target.design.showOnlineDot,
        },
      });
      restoredUrlBotRef.current = savedId;
      editingChatbotIdRef.current = savedId;
      setEditingChatbotId(savedId);

      const stillMatchesSent =
        JSON.stringify(chatbotFormRef.current) === sentJson;
      if (stillMatchesSent) {
        setFormState((prev) => ({
          ...prev,
          name: resolvedName,
          slug: resolvedSlug,
          agentId: resolvedAgentId,
        }));
        setFormDirty(false);
      }
      if (wasCreating) {
        setBotInUrl(savedId, true);
      }
      if (!silent) {
        toast.success(
          wasCreating
            ? "Chatbot saved! Test live AI replies or copy your embed code."
            : "Chatbot saved and updated.",
        );
      }
      if (wasCreating && slotHandoff.hasSlotHandoff) {
        await slotHandoff.attachCreatedAsset({
          assetKind: "chatbot",
          assetId: savedId,
          assetTitle: resolvedName,
          assetSlug: resolvedSlug,
          isLive: target.status === "active",
          urlParamKey: "bot",
        });
      }
    } catch (err) {
      if (!silent) {
        toast.error(getErrorMessage(err, "Failed to save chatbot"));
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const AVATAR_STYLE_CHIPS = [
    {
      label: "3D Mascot",
      prompt:
        "Cute 3D clay mascot wearing a small headset, warm friendly smile, centered portrait, soft clean studio background",
    },
    {
      label: "Minimal Icon",
      prompt:
        "Modern flat geometric brand assistant icon with friendly eyes, crisp shapes, soft gradient background",
    },
    {
      label: "Brand Character",
      prompt:
        "Polished cartoon customer concierge character in smart casual attire, welcoming expression, simple clean backdrop",
    },
  ] as const;

  const handleGenerateAvatarWithGia = () => {
    const cleaned = avatarPromptDraft.trim();
    if (!cleaned) return;
    const botLabel = formState.name.trim() || "my website chatbot";
    const prompt = `Generate a custom 1:1 square chatbot avatar image using generate_artwork (purpose: "avatar", aspectRatio: "1:1") for "${botLabel}". Description: ${cleaned}. Keep the character centered with clean lighting, a simple backdrop matching accent color ${formState.design.accentColor}, and no text or watermarks. Update the live preview in Look & Avatar as an unsaved draft so I can review or undo before saving.`;
    if (onStartGiaGuided) {
      onStartGiaGuided(prompt);
    } else {
      onFocusCopilot?.(prompt);
    }
    setAvatarPromptDraft("");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await persistChatbot(formState);
  };

  const chatbotFormRef = useRef(formState);
  const editingChatbotIdRef = useRef(editingChatbotId);
  const formDirtyRef = useRef(formDirty);
  const savingRef = useRef(saving);
  const undoStackRef = useRef(undoStack);
  const redoStackRef = useRef(redoStack);
  const studioOpenRef = useRef(studioOpen);
  const editorTabRef = useRef(editorTab);
  const defaultAgentIdRef = useRef(defaultAgentId);
  const persistChatbotRef = useRef(persistChatbot);
  useEffect(() => {
    chatbotFormRef.current = formState;
    editingChatbotIdRef.current = editingChatbotId;
    formDirtyRef.current = formDirty;
    savingRef.current = saving;
    undoStackRef.current = undoStack;
    redoStackRef.current = redoStack;
    studioOpenRef.current = studioOpen;
    editorTabRef.current = editorTab;
    defaultAgentIdRef.current = defaultAgentId;
    persistChatbotRef.current = persistChatbot;
  });

  const handleEditorFocusCapture = (e: React.FocusEvent<HTMLElement>) => {
    if (!isTrackableTextInput(e.target)) return;
    focusSnapshotRef.current = {
      json: JSON.stringify(chatbotFormRef.current),
      state: chatbotFormRef.current,
    };
  };

  const handleEditorBlurCapture = (e: React.FocusEvent<HTMLElement>) => {
    if (!isTrackableTextInput(e.target)) return;

    const related = e.relatedTarget;
    const skipBlurSave =
      related instanceof HTMLElement &&
      Boolean(related.closest("[data-skip-blur-save]"));

    const captured = focusSnapshotRef.current;
    focusSnapshotRef.current = null;
    if (
      captured &&
      captured.json !== JSON.stringify(chatbotFormRef.current)
    ) {
      setUndoStack((u) => [...u.slice(-24), captured.state]);
      setRedoStack([]);
    }

    if (skipBlurSave) return;

    window.setTimeout(() => {
      if (
        editingChatbotIdRef.current &&
        formDirtyRef.current &&
        !savingRef.current
      ) {
        void persistChatbotRef.current(chatbotFormRef.current, {
          silent: true,
        });
      }
    }, 0);
  };

  const handleUndo = useCallback(() => {
    const currentStack = undoStackRef.current;
    if (currentStack.length === 0) return;
    const previous = currentStack[currentStack.length - 1]!;
    const nextStack = currentStack.slice(0, -1);
    undoStackRef.current = nextStack;
    setUndoStack(nextStack);
    if (nextStack.length === 0) setAiUndoHighlight(false);
    setRedoStack((r) => {
      const nextRedo = [...r.slice(-24), chatbotFormRef.current];
      redoStackRef.current = nextRedo;
      return nextRedo;
    });
    setFormState(previous);
    setFormDirty(true);
    toast.success("Reverted last change");
  }, []);

  const handleRedo = useCallback(() => {
    const currentRedo = redoStackRef.current;
    if (currentRedo.length === 0) return;
    const next = currentRedo[currentRedo.length - 1]!;
    const nextRedo = currentRedo.slice(0, -1);
    redoStackRef.current = nextRedo;
    setRedoStack(nextRedo);
    setUndoStack((u) => {
      const nextUndo = [...u.slice(-24), chatbotFormRef.current];
      undoStackRef.current = nextUndo;
      return nextUndo;
    });
    setFormState(next);
    setFormDirty(true);
  }, []);

  // Global Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z undo/redo inside studio (skips editable inputs)
  useEffect(() => {
    if (!studioOpen) return;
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
  }, [studioOpen, handleUndo, handleRedo]);

  useEffect(() => {
    if (!bridge) return;
    return bridge.registerBuildTarget({
      id: `crm-chatbots-${workspaceId}`,
      tab: "crm-chatbots",
      label: "AI Chatbot Studio",
      applyPatch: (rawPatch: Record<string, unknown>) => {
        const patch = rawPatch as WebsiteChatbotPatchPayload;
        const prevState = chatbotFormRef.current;
        const prevOpen = studioOpenRef.current;
        const prevTab = editorTabRef.current;

        const nextName = patch.name ?? prevState.name;
        const nextState: ChatbotFormState = {
          ...prevState,
          name: nextName,
          slug:
            patch.slug ??
            (!prevState.slug && nextName ? slugify(nextName) : prevState.slug),
          agentId: prevState.agentId || defaultAgentIdRef.current,
          status: patch.status ?? prevState.status,
          welcomeMessage: patch.welcomeMessage ?? prevState.welcomeMessage,
          proactiveGreeting:
            patch.proactiveGreeting ?? prevState.proactiveGreeting,
          proactiveDelaySeconds:
            patch.proactiveDelaySeconds ?? prevState.proactiveDelaySeconds,
          starterPrompts: patch.starterPrompts ?? prevState.starterPrompts,
          leadCaptureEnabled:
            patch.leadCaptureEnabled ?? prevState.leadCaptureEnabled,
          whatsappHandoffPhone:
            patch.whatsappHandoffPhone ?? prevState.whatsappHandoffPhone,
          design: {
            ...prevState.design,
            ...(patch.design ?? {}),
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
        if (patch.studioTab) setEditorTab(patch.studioTab);
        setFormState(nextState);
        setFormDirty(true);

        if (patch.saveDraft) {
          void persistChatbotRef.current(nextState);
        } else {
          toast.success(patch.summary || "AI updated Chatbot Studio live", {
            action: { label: "Undo", onClick: undo },
          });
        }

        return undo;
      },
    });
  }, [bridge, workspaceId]);

  const handleDelete = async (chatbotId: Id<"crmChatbotWidgets">) => {
    try {
      await deleteChatbot({ workspaceId, chatbotId });
      if (editingChatbotId === chatbotId || urlBotId === chatbotId) {
        closeStudioToHome(true);
      }
      toast.success("Chatbot deleted");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not delete chatbot"));
    }
  };

  const isLivePreviewReady =
    Boolean(editingChatbotId) && formState.status === "active" && !formDirty;

  const replyModeNote = isLivePreviewReady
    ? "Live preview · replies come from your assigned AI Agent."
    : "Simulated preview · save and set Active for live AI replies.";

  const handleStageTestMessage = async (text: string) => {
    const userMsg: ChatbotMessageItem = {
      id: `t_u_${Date.now()}`,
      role: "user",
      content: text,
      createdAt: new Date().toISOString(),
    };
    setTestMessages((prev) => [...prev, userMsg]);

    if (isLivePreviewReady) {
      setTestSending(true);
      try {
        const res = await sendPublicMessage({
          slug: effectiveSlug,
          sessionToken: testSessionToken,
          message: text,
        });
        setTestMessages((prev) => [
          ...prev,
          {
            id: res.messageId,
            role: "assistant",
            content: res.reply,
            createdAt: new Date().toISOString(),
          },
        ]);
      } catch (err) {
        toast.error(getErrorMessage(err, "Test chat failed"));
      } finally {
        setTestSending(false);
      }
      return;
    }

    setTestSending(true);
    window.setTimeout(() => {
      setTestMessages((prev) => [
        ...prev,
        {
          id: `t_a_${Date.now()}`,
          role: "assistant",
          content: `Preview response from ${assignedAgentObj?.name ?? "your AI Agent"}: Thanks for asking "${text}"! Save and set Active above to test live AI replies.`,
          createdAt: new Date().toISOString(),
        },
      ]);
      setTestSending(false);
    }, 650);
  };

  const handleStageCaptureLead = async (lead: {
    name: string;
    email?: string;
    phone?: string;
  }): Promise<boolean> => {
    if (isLivePreviewReady) {
      try {
        await capturePublicLead({
          slug: effectiveSlug,
          sessionToken: testSessionToken,
          name: lead.name,
          email: lead.email,
          phone: lead.phone,
        });
        setTestLeadCaptured(true);
        toast.success("Test lead saved into CRM Contacts!");
        return true;
      } catch (err) {
        toast.error(getErrorMessage(err, "Could not save test lead"));
        return false;
      }
    }
    setTestLeadCaptured(true);
    toast.success("Preview mode: Lead capture flow verified!");
    return true;
  };

  const isSaved = Boolean(editingChatbotId);
  const chatCount = Math.max(
    sessions?.length ?? 0,
    editingBot?.sessionCount ?? 0,
  );
  const charLabel =
    formState.design.avatarCharacter === "upload"
      ? "Custom logo"
      : (BOT_AVATAR_CHARACTERS.find(
          (c) => c.id === formState.design.avatarCharacter,
        )?.name ?? "Nova");
  const surfaceToneLabel =
    SURFACE_TONES.find((t) => t.id === formState.design.surfaceTone)?.label ??
    "Light";

  return (
    <>
      {studioOpen ? (
        <form
          onSubmit={(e) => void handleSave(e)}
          className="@container flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden bg-background"
        >
          <ChatbotStudioHeader
            botName={formState.name}
            effectiveSlug={effectiveSlug}
            publicUrl={publicUrl}
            status={formState.status}
            editorTab={editorTab}
            isSaved={isSaved}
            formDirty={formDirty}
            saving={saving}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            aiUndoHighlight={aiUndoHighlight}
            onBack={() => {
              if (formDirty) {
                setConfirmDiscardOpen(true);
              } else {
                closeStudioToHome(false);
              }
            }}
            onToggleStatus={(checked) => {
              const nextStatus = checked ? "active" : "paused";
              if (editingChatbotId && !formDirty) {
                void persistChatbot({ ...formState, status: nextStatus });
              } else {
                updateFormState((prev) => ({ ...prev, status: nextStatus }));
              }
            }}
            onCopyLink={() =>
              void copyText(publicUrl, "Direct AI chat link copied")
            }
            onUndo={handleUndo}
            onRedo={handleRedo}
            onFocusCopilot={onFocusCopilot}
            onRequestDelete={() => setConfirmDeleteOpen(true)}
            onRequestDiscard={() => setConfirmDiscardOpen(true)}
          />

          {/* Calm Two-Column Body: Shaded Left Rail (Name + 3 Steps + Preview) | Main Settings */}
          <div
            onFocusCapture={handleEditorFocusCapture}
            onBlurCapture={handleEditorBlurCapture}
            className="flex min-h-0 flex-1 flex-col overflow-hidden @[480px]:flex-row"
          >
            {/* Standard Shaded Left Rail */}
            <aside
              aria-label="Chatbot editor navigation and preview"
              className="flex max-h-72 shrink-0 flex-col gap-2 overflow-y-auto border-b border-border/70 bg-muted/25 p-3 @[480px]:max-h-none @[480px]:w-[308px] @[480px]:border-r @[480px]:border-b-0 @[680px]:w-[336px] @[880px]:w-[352px]"
            >
              {/* Pinned Bot Name Card */}
              <div className="space-y-1 rounded-xl border border-border/60 bg-card/60 p-2.5">
                <div className="flex min-w-0 items-center gap-1.5 px-1 text-[11px] whitespace-nowrap text-muted-foreground">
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
                  <span aria-hidden="true" className="shrink-0">
                    ·
                  </span>
                  <button
                    type="button"
                    data-skip-blur-save=""
                    onClick={() =>
                      void copyText(publicUrl, "Direct AI chat link copied")
                    }
                    title="Click to copy direct AI chat link"
                    className="inline-flex min-w-0 flex-1 cursor-pointer items-center gap-1 font-mono transition-colors hover:text-foreground"
                  >
                    <span className="truncate">/chat/{effectiveSlug}</span>
                    <Copy className="size-2.5 shrink-0 opacity-70" />
                  </button>
                  {isSaved && (
                    <span className="hidden shrink-0 items-center gap-1 @[680px]:inline-flex">
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {chatCount} {chatCount === 1 ? "chat" : "chats"}
                      </span>
                    </span>
                  )}
                </div>

                <div className="group relative flex items-center">
                  <Input
                    id="chatbot-name"
                    value={formState.name}
                    maxLength={120}
                    onChange={(e) => handleNameChange(e.target.value)}
                    placeholder="Chatbot name (e.g. Sales Assistant)"
                    aria-label="Chatbot name"
                    className="h-auto rounded-lg border-transparent bg-transparent px-1.5 py-1 pr-6 font-serif text-sm font-semibold tracking-tight text-foreground shadow-none transition-colors hover:bg-muted/40 focus-visible:border-border/70 focus-visible:bg-background focus-visible:ring-0"
                  />
                  <Pencil className="pointer-events-none absolute right-1.5 size-3 text-muted-foreground/60 opacity-0 transition-opacity group-focus-within:opacity-0 group-hover:opacity-100" />
                </div>
              </div>

              {/* 3 Calm Step Cards */}
              <div className="space-y-1.5 border-t border-border/60 pt-2.5" role="tablist" aria-label="Chatbot studio sections">
                {(
                  [
                    {
                      id: "setup" as const,
                      icon: Bot,
                      title: "Agent & Greeting",
                      subtitle: assignedAgentObj?.name || "Pick agent",
                    },
                    {
                      id: "appearance" as const,
                      icon: Palette,
                      title: "Look & Avatar",
                      subtitle: `${charLabel} · ${surfaceToneLabel}`,
                    },
                    {
                      id: "install" as const,
                      icon: Code2,
                      title: "Embed & Chats",
                      subtitle: isSaved
                        ? `${chatCount} ${chatCount === 1 ? "chat" : "chats"} · embed code`
                        : "Save to get embed code",
                    },
                  ] as const
                ).map(({ id, icon: StepIcon, title, subtitle }) => {
                  const active = editorTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setEditorTab(id)}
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
                })}
              </div>

              {/* Compact Left-Rail Live Preview + Expand Modal */}
              <UnifiedChatbotPreview
                config={stageConfig}
                status={formState.status}
                isSaved={isSaved}
                isDirty={formDirty}
                previewMode={previewMode}
                onPreviewModeChange={setPreviewMode}
                viewport={viewport}
                onViewportChange={setViewport}
                messages={testMessages}
                isSending={testSending}
                hasLeadCaptured={testLeadCaptured}
                onSendMessage={handleStageTestMessage}
                onCaptureLead={handleStageCaptureLead}
                onResetTestChat={resetTestConversation}
                onUpdateConfig={commitDirectStageEdit}
                replyModeNote={replyModeNote}
              />
            </aside>

            {/* Right Main Settings Pane */}
            <div
              ref={editorMainRef}
              className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-4 md:p-6"
              role="tabpanel"
            >
              <div className="@container mx-auto max-w-2xl min-w-0 space-y-4">
                {editorTab === "setup" && (
                  <>
                    {/* Agent Connection & Short Link */}
                    <div className="min-w-0 space-y-4 rounded-xl border bg-card p-5">
                      <div>
                        <h3 className="text-sm font-semibold">
                          Agent &amp; Link
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          Pick which Flowkestra AI Agent answers visitors on your
                          website. Rename this chatbot right at the top of the
                          left panel.
                        </p>
                      </div>

                      <div className="min-w-0 space-y-1.5">
                        <Label htmlFor="chatbot-slug">Short Link URL</Label>
                        <div className="flex min-w-0 items-center rounded-md border bg-muted/40 pl-2.5">
                          <span className="shrink-0 text-xs text-muted-foreground">
                            /chat/
                          </span>
                          <Input
                            id="chatbot-slug"
                            value={formState.slug}
                            onChange={(e) => {
                              setSlugManuallyEdited(true);
                              updateFormState((prev) => ({
                                ...prev,
                                slug: e.target.value,
                              }));
                            }}
                            placeholder="sales-concierge"
                            className="min-w-0 border-0 bg-transparent font-mono text-xs shadow-none focus-visible:ring-0"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label>Assigned Flowkestra Agent</Label>
                        <Select
                          value={effectiveAgentId}
                          onValueChange={(val) =>
                            updateFormState((prev) => ({
                              ...prev,
                              agentId: val,
                            }))
                          }
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Choose an AI agent from your Roster" />
                          </SelectTrigger>
                          <SelectContent>
                            {(agents ?? []).map((a) => (
                              <SelectItem key={a._id} value={a._id}>
                                {a.name}
                                {!a.enabled ? " (Disabled)" : ""}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <div
                          className={cn(
                            "flex items-start gap-2 rounded-lg border px-3 py-2 text-[11px]",
                            STUDIO_GREEN_OUTLINE,
                          )}
                        >
                          <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
                          <span>
                            <strong>Client-Safe Shield active:</strong> Visitors
                            can only access public Agent answers &amp; knowledge
                            docs marked Client-Safe. Internal SOPs and private
                            notes remain hidden.
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Greeting, Proactive Teaser & Quick Questions */}
                    <div className="space-y-4 rounded-xl border bg-card p-5">
                      <div>
                        <h3 className="text-sm font-semibold">
                          Greeting &amp; Conversation Starters
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          Customize how your animated avatar greets visitors
                          before and after they open the chat.
                        </p>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="chatbot-welcome">Welcome Message</Label>
                        <Textarea
                          id="chatbot-welcome"
                          rows={2}
                          value={formState.welcomeMessage}
                          onChange={(e) =>
                            updateFormState((prev) => ({
                              ...prev,
                              welcomeMessage: e.target.value,
                            }))
                          }
                          placeholder="Hi there! Ask me anything about our products or pricing."
                        />
                      </div>

                      <div className="grid gap-4 @[460px]:grid-cols-[minmax(0,1fr)_140px]">
                        <div className="min-w-0 space-y-1.5">
                          <Label htmlFor="chatbot-teaser">
                            Floating Teaser Bubble (shows while closed)
                          </Label>
                          <Input
                            id="chatbot-teaser"
                            value={formState.proactiveGreeting}
                            onChange={(e) =>
                              updateFormState((prev) => ({
                                ...prev,
                                proactiveGreeting: e.target.value,
                              }))
                            }
                            placeholder="Hi! Have a quick question?"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <Label>Pop-up Timing</Label>
                          <Select
                            value={String(formState.proactiveDelaySeconds)}
                            onValueChange={(val) =>
                              updateFormState((prev) => ({
                                ...prev,
                                proactiveDelaySeconds: Number(val),
                              }))
                            }
                          >
                            <SelectTrigger className="w-full text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {PROACTIVE_DELAY_OPTIONS.map((opt) => (
                                <SelectItem key={opt.value} value={opt.value}>
                                  {opt.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label className="text-xs font-medium">
                            Quick Starter Buttons (up to 4)
                          </Label>
                          {formState.starterPrompts.length < 4 && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-6 cursor-pointer gap-1 px-2 text-[11px]"
                              onClick={() =>
                                updateFormState((prev) => ({
                                  ...prev,
                                  starterPrompts: [...prev.starterPrompts, ""],
                                }))
                              }
                            >
                              <Plus className="size-3" />
                              <span>Add Question</span>
                            </Button>
                          )}
                        </div>
                        <div className="space-y-2">
                          {formState.starterPrompts.map((prompt, idx) => (
                            <div key={idx} className="flex items-center gap-1.5">
                              <Input
                                value={prompt}
                                onChange={(e) =>
                                  updateFormState((prev) => ({
                                    ...prev,
                                    starterPrompts: prev.starterPrompts.map(
                                      (p, i) =>
                                        i === idx ? e.target.value : p,
                                    ),
                                  }))
                                }
                                placeholder={`Starter question ${idx + 1}`}
                                className="h-8 text-xs"
                              />
                              <ConfirmDeleteButton
                                itemType="starter question"
                                itemName={
                                  prompt.trim() || `Starter question ${idx + 1}`
                                }
                                ariaLabel={`Remove starter question ${idx + 1}`}
                                size="icon"
                                variant="ghost"
                                className="size-8 shrink-0 cursor-pointer text-muted-foreground hover:text-destructive"
                                onConfirm={() =>
                                  updateFormState((prev) => ({
                                    ...prev,
                                    starterPrompts: prev.starterPrompts.filter(
                                      (_, i) => i !== idx,
                                    ),
                                  }))
                                }
                              >
                                <X className="size-3.5" />
                              </ConfirmDeleteButton>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Lead Capture & WhatsApp Handoff */}
                    <div className="space-y-4 rounded-xl border bg-card p-5">
                      <div>
                        <h3 className="text-sm font-semibold">
                          Lead Capture &amp; Human Handoff
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          Turn website visitors into CRM contacts and let them
                          jump to WhatsApp when needed.
                        </p>
                      </div>

                      <div className="flex min-w-0 items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold">
                            Optional Contact Capture
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            Visitors can chat freely right away and tap
                            &ldquo;Leave contact info&rdquo; anytime to save
                            into CRM Contacts.
                          </p>
                        </div>
                        <Switch
                          checked={formState.leadCaptureEnabled}
                          onCheckedChange={(checked) =>
                            updateFormState((prev) => ({
                              ...prev,
                              leadCaptureEnabled: checked,
                            }))
                          }
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="chatbot-handoff-wa">
                          WhatsApp Handoff Number (optional)
                        </Label>
                        <Input
                          id="chatbot-handoff-wa"
                          value={formState.whatsappHandoffPhone}
                          onChange={(e) =>
                            updateFormState((prev) => ({
                              ...prev,
                              whatsappHandoffPhone: e.target.value,
                            }))
                          }
                          placeholder="e.g. 628111000888 (shows a Chat on WhatsApp button)"
                          className="font-mono text-xs"
                        />
                      </div>
                    </div>
                  </>
                )}

                {editorTab === "appearance" && (
                  <>
                    {/* Living Animated Avatar Picker */}
                    <div className="space-y-4 rounded-xl border bg-card p-5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-semibold">
                            Animated Avatar Character
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            Pick a living character that blinks, smiles on
                            hover, and reacts while answering visitors.
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Label
                            htmlFor="animate-avatar-switch"
                            className="cursor-pointer text-xs font-medium"
                          >
                            Animate
                          </Label>
                          <Switch
                            id="animate-avatar-switch"
                            checked={formState.design.animateAvatar}
                            onCheckedChange={(checked) =>
                              updateFormState((prev) => ({
                                ...prev,
                                design: {
                                  ...prev.design,
                                  animateAvatar: checked,
                                },
                              }))
                            }
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2.5 @[460px]:grid-cols-6">
                        {BOT_AVATAR_CHARACTERS.map((char) => {
                          const selected =
                            formState.design.avatarCharacter === char.id;
                          return (
                            <button
                              key={char.id}
                              type="button"
                              onClick={() =>
                                updateFormState((prev) => ({
                                  ...prev,
                                  design: {
                                    ...prev.design,
                                    avatarCharacter: char.id,
                                  },
                                }))
                              }
                              className={cn(
                                "flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border p-2.5 text-center transition-all",
                                selected
                                  ? "border-primary bg-primary/10 ring-1 ring-primary"
                                  : "bg-background hover:bg-muted/40",
                              )}
                            >
                              <AnimatedBotAvatar
                                character={char.id}
                                mood={selected ? "greeting" : "idle"}
                                accentColor={formState.design.accentColor}
                                animate={formState.design.animateAvatar}
                                size={44}
                              />
                              <div>
                                <p className="text-[11px] font-semibold">
                                  {char.name}
                                </p>
                                <p className="text-[9px] text-muted-foreground">
                                  {char.tagline}
                                </p>
                              </div>
                            </button>
                          );
                        })}

                        {/* Custom Upload / AI Avatar Tile */}
                        <button
                          type="button"
                          title="Click to upload or replace custom image"
                          onClick={() => avatarFileInputRef.current?.click()}
                          className={cn(
                            "flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border p-2.5 text-center transition-all",
                            formState.design.avatarCharacter === "upload"
                              ? "border-primary bg-primary/10 ring-1 ring-primary"
                              : "bg-background hover:bg-muted/40",
                          )}
                        >
                          {uploadingAvatar ? (
                            <Spinner className="size-6" />
                          ) : formState.design.avatarPreviewUrl ? (
                            <img
                              src={formState.design.avatarPreviewUrl}
                              alt="Custom chatbot avatar"
                              className="size-11 rounded-full object-cover"
                            />
                          ) : (
                            <div className="flex size-11 items-center justify-center rounded-full border border-dashed bg-muted/40">
                              <ImagePlus className="size-4 text-muted-foreground" />
                            </div>
                          )}
                          <div>
                            <p className="text-[11px] font-semibold">
                              {formState.design.avatarPreviewUrl
                                ? "Custom"
                                : "Upload"}
                            </p>
                            <p className="text-[9px] text-muted-foreground">
                              {formState.design.avatarPreviewUrl
                                ? "Replace"
                                : "Brand Logo"}
                            </p>
                          </div>
                        </button>
                        <input
                          ref={avatarFileInputRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => void handleAvatarUpload(e)}
                        />
                      </div>

                      {/* Create Custom AI Avatar Picture with GIA */}
                      <div
                        data-skip-blur-save=""
                        className="space-y-3 rounded-xl border border-border/70 bg-muted/20 p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-0.5">
                            <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                              <Sparkles className="size-3.5 text-primary" />
                              <span>Create Avatar with GIA</span>
                            </p>
                            <p className="text-[11px] leading-snug text-muted-foreground">
                              Describe a custom mascot or icon — GIA generates a
                              square picture and drops it right into your live
                              preview. Click any character above to switch back.
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {AVATAR_STYLE_CHIPS.map((chip) => (
                            <button
                              key={chip.label}
                              type="button"
                              onClick={() => setAvatarPromptDraft(chip.prompt)}
                              className="cursor-pointer rounded-full border border-border/70 bg-card/80 px-2.5 py-1 text-[11px] font-medium text-foreground/90 transition-colors hover:border-primary/40 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                            >
                              {chip.label}
                            </button>
                          ))}
                        </div>

                        <textarea
                          rows={3}
                          value={avatarPromptDraft}
                          onChange={(e) => setAvatarPromptDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              handleGenerateAvatarWithGia();
                            }
                          }}
                          placeholder="e.g. Cute 3D clay coffee cup mascot with headphones, friendly smile, soft green backdrop…"
                          aria-label="Describe the custom chatbot avatar image for GIA to generate"
                          className="w-full resize-none rounded-xl border border-border/70 bg-background px-3 py-2 text-xs leading-relaxed text-foreground placeholder:text-muted-foreground focus:border-primary/60 focus:ring-1 focus:ring-primary/20 focus:outline-none"
                        />

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[11px] text-muted-foreground">
                            Uses AI image credits (Pro plan &amp; above). Stays
                            unsaved until you click Save.
                          </p>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={avatarPromptDraft.trim().length === 0}
                            onClick={handleGenerateAvatarWithGia}
                            className="h-8 shrink-0 cursor-pointer gap-1.5 rounded-xl border-border/80 bg-card/80 px-3.5 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-45"
                          >
                            <Sparkles className="size-3.5 text-primary" />
                            <span>Generate with GIA</span>
                          </Button>
                        </div>
                      </div>
                    </div>

                    {/* Visual Themes */}
                    <div className="space-y-3 rounded-xl border bg-card p-5">
                      <div>
                        <h3 className="text-sm font-semibold">
                          Quick Visual Themes
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          One-click look combining colors, tone, and avatar
                          personality.
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-2 @[460px]:grid-cols-4">
                        {CHATBOT_VISUAL_THEMES.map((theme) => {
                          const selected =
                            formState.design.accentColor.toLowerCase() ===
                              theme.accentColor.toLowerCase() &&
                            formState.design.surfaceTone === theme.surfaceTone;
                          return (
                            <button
                              key={theme.id}
                              type="button"
                              onClick={() => {
                                updateFormState((prev) => ({
                                  ...prev,
                                  design: {
                                    ...prev.design,
                                    accentColor: theme.accentColor,
                                    surfaceTone: theme.surfaceTone,
                                    avatarCharacter: theme.avatarCharacter,
                                    subtitle: theme.subtitleText,
                                  },
                                }));
                                toast.success(`Applied ${theme.label}`);
                              }}
                              className={cn(
                                "flex min-w-0 cursor-pointer flex-col items-start gap-2 rounded-xl border p-2.5 text-left transition-all",
                                selected
                                  ? "border-primary bg-primary/10 ring-1 ring-primary/40"
                                  : "bg-background hover:bg-muted/40",
                              )}
                            >
                              <AnimatedBotAvatar
                                character={theme.avatarCharacter}
                                accentColor={theme.accentColor}
                                animate={false}
                                size={28}
                              />
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold">
                                  {theme.label}
                                </p>
                                <p className="truncate text-[10px] text-muted-foreground">
                                  {theme.subtitle}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Colors, Header Labels & Position */}
                    <div className="space-y-4 rounded-xl border bg-card p-5">
                      <h3 className="text-sm font-semibold">
                        Colors &amp; Header Text
                      </h3>

                      <div className="grid gap-4 @[460px]:grid-cols-2">
                        <div className="min-w-0 space-y-1.5">
                          <Label htmlFor="chatbot-brand-name">
                            Display Title
                          </Label>
                          <Input
                            id="chatbot-brand-name"
                            value={formState.design.brandName}
                            onChange={(e) =>
                              updateFormState((prev) => ({
                                ...prev,
                                design: {
                                  ...prev.design,
                                  brandName: e.target.value,
                                },
                              }))
                            }
                            placeholder="Acme AI Concierge"
                          />
                        </div>

                        <div className="min-w-0 space-y-1.5">
                          <Label htmlFor="chatbot-subtitle">
                            Header Subtitle
                          </Label>
                          <Input
                            id="chatbot-subtitle"
                            value={formState.design.subtitle}
                            onChange={(e) =>
                              updateFormState((prev) => ({
                                ...prev,
                                design: {
                                  ...prev.design,
                                  subtitle: e.target.value,
                                },
                              }))
                            }
                            placeholder="Replies instantly with AI"
                          />
                        </div>
                      </div>

                      <div className="grid gap-4 @[460px]:grid-cols-2">
                        <div className="min-w-0 space-y-2">
                          <Label>Accent Color</Label>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {ACCENT_SWATCHES.map((hex) => (
                              <button
                                key={hex}
                                type="button"
                                aria-label={`Color ${hex}`}
                                onClick={() =>
                                  updateFormState((prev) => ({
                                    ...prev,
                                    design: {
                                      ...prev.design,
                                      accentColor: hex,
                                    },
                                  }))
                                }
                                className={cn(
                                  "size-6 cursor-pointer rounded-full border transition-transform hover:scale-110",
                                  formState.design.accentColor.toLowerCase() ===
                                    hex.toLowerCase()
                                    ? "ring-2 ring-primary ring-offset-2"
                                    : "",
                                )}
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                            <input
                              type="color"
                              value={
                                /^#[0-9a-fA-F]{6}$/.test(
                                  formState.design.accentColor,
                                )
                                  ? formState.design.accentColor
                                  : "#16a34a"
                              }
                              onChange={(e) =>
                                updateFormState((prev) => ({
                                  ...prev,
                                  design: {
                                    ...prev.design,
                                    accentColor: e.target.value,
                                  },
                                }))
                              }
                              className="h-7 w-9 cursor-pointer rounded border bg-transparent p-0.5"
                              aria-label="Custom accent color"
                            />
                          </div>
                        </div>

                        <div className="min-w-0 space-y-2">
                          <Label>Surface Tone</Label>
                          <div className="grid grid-cols-3 gap-1.5">
                            {SURFACE_TONES.map((tone) => (
                              <button
                                key={tone.id}
                                type="button"
                                onClick={() =>
                                  updateFormState((prev) => ({
                                    ...prev,
                                    design: {
                                      ...prev.design,
                                      surfaceTone: tone.id,
                                    },
                                  }))
                                }
                                className={cn(
                                  "cursor-pointer rounded-md border px-2 py-1.5 text-xs font-medium transition-colors",
                                  formState.design.surfaceTone === tone.id
                                    ? "border-primary bg-primary/10 text-primary"
                                    : "bg-background text-muted-foreground hover:text-foreground",
                                )}
                              >
                                {tone.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="grid gap-4 @[460px]:grid-cols-2">
                        <div className="min-w-0 space-y-1.5">
                          <Label>Corner Position</Label>
                          <div className="grid grid-cols-2 gap-2">
                            {(
                              [
                                {
                                  id: "bottom_right" as const,
                                  label: "Bottom Right",
                                },
                                {
                                  id: "bottom_left" as const,
                                  label: "Bottom Left",
                                },
                              ] as const
                            ).map((pos) => (
                              <button
                                key={pos.id}
                                type="button"
                                onClick={() =>
                                  updateFormState((prev) => ({
                                    ...prev,
                                    design: {
                                      ...prev.design,
                                      position: pos.id,
                                    },
                                  }))
                                }
                                className={cn(
                                  "cursor-pointer rounded-md border px-3 py-1.5 text-xs font-medium transition-colors",
                                  formState.design.position === pos.id
                                    ? "border-primary bg-primary/10 text-primary"
                                    : "bg-background text-muted-foreground hover:text-foreground",
                                )}
                              >
                                {pos.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-end">
                          <div className="flex w-full items-center justify-between rounded-lg border px-3 py-2">
                            <span className="text-xs font-medium">
                              Show Pulsing Online Dot
                            </span>
                            <Switch
                              checked={formState.design.showOnlineDot}
                              onCheckedChange={(checked) =>
                                updateFormState((prev) => ({
                                  ...prev,
                                  design: {
                                    ...prev.design,
                                    showOnlineDot: checked,
                                  },
                                }))
                              }
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {editorTab === "install" && (
                  <>
                    <ChatbotInstallCard
                      publicUrl={publicUrl}
                      embedSnippet={embedSnippet}
                      isSaved={isSaved}
                      isDirty={formDirty}
                      onCopyUrl={() =>
                        void copyText(publicUrl, "Direct AI chat link copied")
                      }
                      onCopyEmbed={() =>
                        void copyText(embedSnippet, "Website embed code copied")
                      }
                    />

                    {/* Recent Visitor Conversations */}
                    <div className="space-y-3 rounded-xl border bg-card p-4">
                      <div>
                        <h3 className="text-sm font-semibold">
                          Recent Visitor Chats
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          Conversations &amp; captured leads from visitors on
                          your website.
                        </p>
                      </div>

                      {!isSaved ? (
                        <div className="rounded-lg border border-dashed px-4 py-6 text-center text-xs text-muted-foreground">
                          Save your chatbot to start collecting visitor
                          conversations here.
                        </div>
                      ) : sessions === undefined ? (
                        <div className="flex justify-center py-6">
                          <Spinner className="size-5 text-primary" />
                        </div>
                      ) : sessions.length === 0 ? (
                        <div className="rounded-lg border border-dashed px-4 py-6 text-center text-xs text-muted-foreground">
                          No visitor chats yet. Try sending a message in the
                          preview or embed on your site!
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {sessions.map((s) => {
                            const isExpanded = expandedSessionId === s._id;
                            return (
                              <div
                                key={s._id}
                                className="rounded-lg border bg-background/70"
                              >
                                <button
                                  type="button"
                                  data-skip-blur-save=""
                                  onClick={() =>
                                    setExpandedSessionId(
                                      isExpanded ? null : s._id,
                                    )
                                  }
                                  className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-left"
                                >
                                  <div className="min-w-0 space-y-0.5">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <p className="truncate text-xs font-semibold">
                                        {s.visitorName || "Anonymous Visitor"}
                                      </p>
                                      {s.hasLead && (
                                        <Badge
                                          variant="outline"
                                          className={cn(
                                            "text-[10px]",
                                            STUDIO_GREEN_OUTLINE,
                                          )}
                                        >
                                          Lead Saved
                                        </Badge>
                                      )}
                                      {s.utmSource && (
                                        <Badge
                                          variant="secondary"
                                          className="text-[10px]"
                                        >
                                          {s.utmSource}
                                        </Badge>
                                      )}
                                    </div>
                                    <p className="text-[11px] text-muted-foreground">
                                      {s.visitorMessageCount}{" "}
                                      {s.visitorMessageCount === 1
                                        ? "message"
                                        : "messages"}
                                      {s.visitorEmail
                                        ? ` · ${s.visitorEmail}`
                                        : ""}
                                      {s.visitorPhone
                                        ? ` · +${s.visitorPhone}`
                                        : ""}
                                    </p>
                                  </div>
                                  {isExpanded ? (
                                    <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                                  ) : (
                                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                                  )}
                                </button>

                                {isExpanded && (
                                  <div className="space-y-2 border-t bg-muted/20 p-3 text-xs">
                                    {s.messages.length === 0 ? (
                                      <p className="text-muted-foreground">
                                        Lead form submitted without chat
                                        messages.
                                      </p>
                                    ) : (
                                      s.messages.map((m) => (
                                        <div
                                          key={m.id}
                                          className={cn(
                                            "rounded-lg px-2.5 py-1.5",
                                            m.role === "user"
                                              ? "ml-6 bg-primary/10 text-foreground"
                                              : "mr-6 border bg-background text-foreground",
                                          )}
                                        >
                                          <p className="mb-0.5 text-[10px] font-semibold uppercase opacity-60">
                                            {m.role === "user"
                                              ? "Visitor"
                                              : "AI"}
                                          </p>
                                          <p className="whitespace-pre-wrap break-words leading-relaxed">
                                            {m.content}
                                          </p>
                                        </div>
                                      ))
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </form>
      ) : (
        <ChatbotsHomeView
          chatbots={chatbots}
          origin={origin}
          onOpenCreateStudio={openCreateStudio}
          onLaunchStarterTemplate={launchStarterTemplate}
          onOpenEditStudio={(bot, tab) => openEditStudio(bot, tab ?? "setup")}
          onCopyLink={(url) =>
            void copyText(url, "Direct AI chat link copied")
          }
          onDeleteChatbot={handleDelete}
          onStartGiaGuided={handleStartGiaGuided}
        />
      )}

      <ConfirmDeleteDialog
        open={confirmDiscardOpen}
        onOpenChange={setConfirmDiscardOpen}
        title={
          editingChatbotId ? "Discard unsaved changes?" : "Discard this draft?"
        }
        description={
          editingChatbotId
            ? "You have unsaved edits in this AI Chatbot Studio. Leave without saving?"
            : "You have not saved this new chatbot yet. Discard this draft and return to Chatbots?"
        }
        confirmLabel="Discard"
        onConfirm={() => closeStudioToHome(false)}
      />

      <ConfirmDeleteDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title="Delete AI chatbot?"
        description={`Are you sure you want to delete "${formState.name.trim() || "this chatbot"}"? This cannot be undone.`}
        confirmLabel="Delete"
        onConfirm={() => {
          if (!editingChatbotId) return;
          return handleDelete(editingChatbotId);
        }}
      />
    </>
  );
}
