import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import {
  ArrowLeft,
  FileDown,
  MoreHorizontal,
  Plus,
  Presentation,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  formatCardBriefText,
  formatMasterBriefText,
  FUNNEL_ASSET_TOOL_META,
  type FunnelAssetKind,
  type FunnelStageId,
} from "@/convex/lib/campaign_funnel.ts";
import { ConfirmDeleteDialog } from "@/components/confirm-delete.tsx";
import { PresentationOverlayShell } from "@/components/presentation-chrome.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { enterBrowserFullscreen } from "@/lib/presentation-sync.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import { useRightPane } from "../../_lib/use-right-pane.ts";
import { CampaignsHome } from "./campaigns/campaigns-home.tsx";
import {
  FunnelRail,
  MASTER_BRIEF_SELECTION_ID,
  type EnrichedFunnelCard,
} from "./campaigns/funnel-rail.tsx";
import {
  FunnelCardCanvas,
  MasterBriefCanvas,
  type MasterNextStepNudge,
} from "./campaigns/funnel-brief-canvas.tsx";
import {
  AddFunnelCardDialog,
  LinkExistingAssetDialog,
  PreLaunchCheckDialog,
  SendFunnelBriefDialog,
  type PreLaunchWarning,
} from "./campaigns/funnel-dialogs.tsx";
import { FunnelPresentView } from "./campaigns/funnel-present-view.tsx";
import { buildFunnelSlides } from "./campaigns/funnel-slides.ts";
import {
  ExecutiveDocumentExportDialog,
  type ExecutiveDocumentExportInput,
} from "./strategy-room/strategy-session-export-dialog.tsx";

export type CampaignsTabProps = {
  workspaceId: Id<"workspaces">;
  selectedCampaignRoomId: Id<"rooms"> | null;
  selectedCanvasItemId: Id<"projectCanvasItems"> | null;
  activeCampaignChatThreadId?: Id<"projectThreads">;
  onSelectCampaign: (
    roomId: Id<"rooms"> | null,
    opts?: { canvasItemId?: Id<"projectCanvasItems"> | null },
  ) => void;
  onSelectCanvasItem: (canvasItemId: Id<"projectCanvasItems"> | null) => void;
  onAskGrowthAssistant: (opts: {
    roomId: Id<"rooms">;
    prompt: string;
    deliverableTitle?: string;
    canvasItemId?: Id<"projectCanvasItems">;
    waitForCanvasItemId?: Id<"projectCanvasItems">;
  }) => Promise<void> | void;
  onAskCampaignHomeAssistant?: (prompt: string) => Promise<void> | void;
  onActiveFunnelContextChange?: (ctx: { title: string; text: string } | null) => void;
  onOpenFoundations: () => void;
  presentationChatPanel?: React.ReactNode;
  onPresentingChange?: (presenting: boolean) => void;
  canEdit?: boolean;
};

export default function CampaignsTab({
  workspaceId,
  selectedCampaignRoomId,
  activeCampaignChatThreadId,
  onSelectCampaign,
  onAskGrowthAssistant,
  onAskCampaignHomeAssistant,
  onActiveFunnelContextChange,
  presentationChatPanel,
  onPresentingChange,
  canEdit,
}: CampaignsTabProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const rightPane = useRightPane();

  const myMembership = useQuery(
    api.members.getMyMembership,
    canEdit === undefined ? { workspaceId } : "skip",
  );
  const effectiveCanEdit =
    canEdit !== undefined
      ? canEdit
      : myMembership === undefined
        ? true
        : Boolean(myMembership && myMembership.role !== "viewer");

  const workspace = useQuery(
    api.campaign_funnels.getFunnelWorkspace,
    selectedCampaignRoomId
      ? { workspaceId, roomId: selectedCampaignRoomId }
      : "skip",
  );
  const fallbackCampaignThreads = useQuery(
    api.projects.listThreads,
    selectedCampaignRoomId && !activeCampaignChatThreadId
      ? { roomId: selectedCampaignRoomId }
      : "skip",
  );
  const resolvedCampaignThreadId =
    activeCampaignChatThreadId ??
    fallbackCampaignThreads?.find((t) => t.status === "active")?._id ??
    fallbackCampaignThreads?.[0]?._id;

  const updateMasterBrief = useMutation(api.campaign_funnels.updateMasterBrief);
  const updateFunnelCard = useMutation(api.campaign_funnels.updateFunnelCard);
  const addFunnelCard = useMutation(api.campaign_funnels.addFunnelCard);
  const removeFunnelCard = useMutation(api.campaign_funnels.removeFunnelCard);
  const linkExistingAsset = useMutation(api.campaign_funnels.linkExistingAsset);
  const unlinkAssetFromCard = useMutation(api.campaign_funnels.unlinkAssetFromCard);
  const autoWireLandingCta = useMutation(api.campaign_funnels.autoWireLandingCta);
  const markFunnelBriefSent = useMutation(api.campaign_funnels.markFunnelBriefSent);
  const setCampaignLiveStatus = useMutation(api.campaign_funnels.setCampaignLiveStatus);
  const setThreadFollowAcrossPages = useMutation(api.projects.setThreadFollowAcrossPages);
  const archiveRoom = useMutation(api.rooms.setArchived);

  const [viewModeState, setViewModeState] = useState<{
    roomId: Id<"rooms"> | null;
    viewMode: "build" | "results";
  }>({
    roomId: selectedCampaignRoomId,
    viewMode: "build",
  });
  const selectedId = searchParams.get("card") || MASTER_BRIEF_SELECTION_ID;
  const viewMode =
    viewModeState.roomId === selectedCampaignRoomId
      ? viewModeState.viewMode
      : "build";
  const setSelectedId = useCallback(
    (cardId: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (cardId === MASTER_BRIEF_SELECTION_ID) {
            next.delete("card");
          } else {
            next.set("card", cardId);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );
  const setViewMode = useCallback(
    (nextMode: "build" | "results") => {
      setViewModeState({
        roomId: selectedCampaignRoomId,
        viewMode: nextMode,
      });
    },
    [selectedCampaignRoomId],
  );
  const [saveState, setSaveState] = useState<"saved" | "saving">("saved");
  const [presenting, setPresenting] = useState(false);
  const [presentSlideIndex, setPresentSlideIndex] = useState(0);

  const [linkDialogCard, setLinkDialogCard] = useState<EnrichedFunnelCard | null>(null);
  const [briefDialogState, setBriefDialogState] = useState<{
    target: "master" | "card";
    card?: EnrichedFunnelCard;
    stageLabel?: string;
  } | null>(null);
  const [addCardOpen, setAddCardOpen] = useState(false);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [preLaunchOpen, setPreLaunchOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const workspaceMeta = useQuery(
    api.workspaces.get,
    exportDialogOpen ? { workspaceId } : "skip",
  );

  const masterTimerRef = useRef<number | null>(null);
  const cardTimerRef = useRef<number | null>(null);
  const pendingMasterPatchRef = useRef<Record<string, string | undefined>>({});
  const pendingCardPatchesRef = useRef<Map<string, Record<string, string | undefined>>>(
    new Map(),
  );

  // Sync presenting state upward (guarded so cleanup doesn't trigger extra parent updates)
  const lastPresentingRef = useRef(false);
  useEffect(() => {
    if (lastPresentingRef.current !== presenting) {
      lastPresentingRef.current = presenting;
      onPresentingChange?.(presenting);
    }
    return () => {
      if (lastPresentingRef.current) {
        lastPresentingRef.current = false;
        onPresentingChange?.(false);
      }
    };
  }, [presenting, onPresentingChange]);

  // Clear Follow-Me context when leaving a campaign
  const lastSentContextKeyRef = useRef<string>("");
  useEffect(() => {
    if (!selectedCampaignRoomId && lastSentContextKeyRef.current !== "") {
      lastSentContextKeyRef.current = "";
      onActiveFunnelContextChange?.(null);
    }
  }, [selectedCampaignRoomId, onActiveFunnelContextChange]);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (masterTimerRef.current) window.clearTimeout(masterTimerRef.current);
      if (cardTimerRef.current) window.clearTimeout(cardTimerRef.current);
    };
  }, []);

  let selectedStageAndCard: {
    stage: NonNullable<typeof workspace>["funnelSteps"][number];
    card: EnrichedFunnelCard;
  } | null = null;
  if (workspace && selectedId !== MASTER_BRIEF_SELECTION_ID) {
    for (const stage of workspace.funnelSteps) {
      const card = stage.cards.find((c) => c.id === selectedId);
      if (card) {
        selectedStageAndCard = { stage, card };
        break;
      }
    }
  }

  const effectiveSelectedId =
    selectedId === MASTER_BRIEF_SELECTION_ID || selectedStageAndCard
      ? selectedId
      : MASTER_BRIEF_SELECTION_ID;

  const slides = useMemo(
    () => (workspace ? buildFunnelSlides(workspace.funnelSteps) : []),
    [workspace],
  );
  const activePresentSlide =
    presenting && slides.length > 0
      ? slides[Math.max(0, Math.min(slides.length - 1, presentSlideIndex))]
      : null;

  // Broadcast primitive Follow-Me context to GIA Co-Pilot (synced with Present Mode slides when presenting)
  const funnelContextTitle = workspace
    ? presenting && activePresentSlide
      ? activePresentSlide.kind === "card" && activePresentSlide.card
        ? `${activePresentSlide.stageLabel ?? "Funnel Step"} · ${activePresentSlide.card.title}`
        : `Campaign Brief · ${workspace.name}`
      : effectiveSelectedId === MASTER_BRIEF_SELECTION_ID || !selectedStageAndCard
        ? `Campaign Brief · ${workspace.name}`
        : `${selectedStageAndCard.stage.label} · ${selectedStageAndCard.card.title}`
    : "";
  const funnelContextText = workspace
    ? (() => {
        const formatMasterCtx = (prefix: string) =>
          [
            `${prefix} for "${workspace.name}" (${workspace.blueprintLabel}, tracking tag: ${workspace.slug}).`,
            `Goal: ${workspace.masterBrief.goal || "—"}`,
            `Audience: ${workspace.masterBrief.audience || "—"}`,
            `Offer: ${workspace.masterBrief.offer || "—"}`,
            `Guardrails: ${workspace.masterBrief.guardrails || "—"}`,
            `Readiness: ${workspace.readiness.ready}/${workspace.readiness.total} cards ready. Mode: ${viewMode}.`,
          ].join("\n");
        const formatCardCtx = (
          prefix: string,
          stageLabel: string,
          card: EnrichedFunnelCard,
        ) =>
          [
            `${prefix} "${card.title}" (${stageLabel}, tool: ${card.toolLabel}, status: ${card.status}) inside campaign "${workspace.name}" (tracking tag: ${workspace.slug}).`,
            `Master Campaign Goal: ${workspace.masterBrief.goal || "—"}`,
            `Master Offer: ${workspace.masterBrief.offer || "—"}`,
            `Master Tone/Guardrails: ${workspace.masterBrief.guardrails || "—"}`,
            `Card Goal: ${card.goal || "—"}`,
            `Card Hook: ${card.hook || "—"}`,
            `Card Draft Brief: ${card.draftBrief || "—"}`,
            `Card CTA: ${card.cta || "—"}`,
          ].join("\n");

        if (presenting && activePresentSlide) {
          const slideLabel = `Presenting Slide ${presentSlideIndex + 1}/${slides.length}:`;
          return activePresentSlide.kind === "card" && activePresentSlide.card
            ? formatCardCtx(
                `${slideLabel} Funnel Card`,
                activePresentSlide.stageLabel ?? "Funnel Step",
                activePresentSlide.card,
              )
            : formatMasterCtx(`${slideLabel} Master Campaign Brief`);
        }

        return effectiveSelectedId === MASTER_BRIEF_SELECTION_ID || !selectedStageAndCard
          ? formatMasterCtx("Viewing Master Campaign Brief")
          : formatCardCtx(
              "Viewing Funnel Card",
              selectedStageAndCard.stage.label,
              selectedStageAndCard.card,
            );
      })()
    : "";

  useEffect(() => {
    if (!onActiveFunnelContextChange || !funnelContextTitle) return;
    const key = `${funnelContextTitle}\n${funnelContextText}`;
    if (lastSentContextKeyRef.current === key) return;
    lastSentContextKeyRef.current = key;
    onActiveFunnelContextChange({
      title: funnelContextTitle,
      text: funnelContextText,
    });
  }, [funnelContextTitle, funnelContextText, onActiveFunnelContextChange]);

  const queueMasterSave = useCallback(
    (patch: {
      name?: string;
      goal?: string;
      audience?: string;
      offer?: string;
      guardrails?: string;
      timeline?: string;
      budget?: string;
      owner?: string;
      dueDate?: string;
    }) => {
      if (!selectedCampaignRoomId) return;
      pendingMasterPatchRef.current = { ...pendingMasterPatchRef.current, ...patch };
      setSaveState("saving");
      if (masterTimerRef.current) window.clearTimeout(masterTimerRef.current);
      masterTimerRef.current = window.setTimeout(() => {
        const toSend = { ...pendingMasterPatchRef.current };
        pendingMasterPatchRef.current = {};
        void updateMasterBrief({
          workspaceId,
          roomId: selectedCampaignRoomId,
          ...toSend,
        })
          .then(() => setSaveState("saved"))
          .catch((error) => {
            setSaveState("saved");
            toast.error(getErrorMessage(error, "Could not save campaign brief"));
          });
      }, 500);
    },
    [selectedCampaignRoomId, updateMasterBrief, workspaceId],
  );

  const queueCardSave = useCallback(
    (
      cardId: string,
      patch: {
        title?: string;
        goal?: string;
        hook?: string;
        draftBrief?: string;
        cta?: string;
        owner?: string;
        dueDate?: string;
        externalUrl?: string;
      },
    ) => {
      if (!selectedCampaignRoomId) return;
      const existing = pendingCardPatchesRef.current.get(cardId) ?? {};
      pendingCardPatchesRef.current.set(cardId, { ...existing, ...patch });
      setSaveState("saving");
      if (cardTimerRef.current) window.clearTimeout(cardTimerRef.current);
      cardTimerRef.current = window.setTimeout(() => {
        const entries = Array.from(pendingCardPatchesRef.current.entries());
        pendingCardPatchesRef.current.clear();
        void Promise.all(
          entries.map(([id, p]) =>
            updateFunnelCard({
              workspaceId,
              roomId: selectedCampaignRoomId,
              cardId: id,
              ...p,
            }),
          ),
        )
          .then(() => setSaveState("saved"))
          .catch((error) => {
            setSaveState("saved");
            toast.error(getErrorMessage(error, "Could not save card brief"));
          });
      }, 500);
    },
    [selectedCampaignRoomId, updateFunnelCard, workspaceId],
  );

  const saveMasterNow = useCallback(
    async (patch: {
      name?: string;
      goal?: string;
      audience?: string;
      offer?: string;
      guardrails?: string;
      timeline?: string;
      budget?: string;
      owner?: string;
      dueDate?: string;
    }) => {
      if (!selectedCampaignRoomId) return;
      if (masterTimerRef.current) {
        window.clearTimeout(masterTimerRef.current);
        masterTimerRef.current = null;
      }
      const merged = { ...pendingMasterPatchRef.current, ...patch };
      pendingMasterPatchRef.current = {};
      setSaveState("saving");
      try {
        await updateMasterBrief({
          workspaceId,
          roomId: selectedCampaignRoomId,
          ...merged,
        });
        setSaveState("saved");
      } catch (error) {
        setSaveState("saved");
        toast.error(getErrorMessage(error, "Could not save campaign brief"));
      }
    },
    [selectedCampaignRoomId, updateMasterBrief, workspaceId],
  );

  const saveCardNow = useCallback(
    async (
      cardId: string,
      patch: {
        title?: string;
        goal?: string;
        hook?: string;
        draftBrief?: string;
        cta?: string;
        owner?: string;
        dueDate?: string;
        externalUrl?: string;
      },
    ) => {
      if (!selectedCampaignRoomId) return;
      const existing = pendingCardPatchesRef.current.get(cardId) ?? {};
      pendingCardPatchesRef.current.delete(cardId);
      setSaveState("saving");
      try {
        await updateFunnelCard({
          workspaceId,
          roomId: selectedCampaignRoomId,
          cardId,
          ...existing,
          ...patch,
        });
        setSaveState("saved");
      } catch (error) {
        setSaveState("saved");
        toast.error(getErrorMessage(error, "Could not save card brief"));
      }
    },
    [selectedCampaignRoomId, updateFunnelCard, workspaceId],
  );

  const handleOpenTool = useCallback(
    (card: EnrichedFunnelCard) => {
      if (!workspace) return;
      const meta = FUNNEL_ASSET_TOOL_META[card.assetKind];
      if (!meta.tab) {
        if (card.externalUrl) {
          const url = /^https?:\/\//i.test(card.externalUrl)
            ? card.externalUrl
            : `https://${card.externalUrl}`;
          window.open(url, "_blank", "noopener,noreferrer");
        } else {
          toast.info("Paste an external URL in the Linked Asset row first.");
        }
        return;
      }

      // Smart Auto-Pin Follow-Me so campaign chat travels to the destination studio
      // without overriding an existing manual pin.
      const hasManualPin =
        rightPane?.pinnedFollowThread?.workspaceId === workspaceId &&
        rightPane.pinnedFollowThread.source !== "auto";
      if (
        rightPane?.setPinnedFollowThread &&
        !hasManualPin &&
        workspace.roomId &&
        resolvedCampaignThreadId
      ) {
        rightPane.setPinnedFollowThread({
          workspaceId,
          roomId: workspace.roomId,
          threadId: resolvedCampaignThreadId,
          title: workspace.name,
          route: `${location.pathname}${location.search}`,
          source: "auto",
          label: workspace.name,
        });
        void setThreadFollowAcrossPages({
          threadId: resolvedCampaignThreadId,
          follow: true,
        }).catch(() => {});
      }

      const params = new URLSearchParams();
      params.set("tab", meta.tab);
      params.set("campaignRoomId", workspace.roomId);
      params.set("campaignName", workspace.name);
      params.set("slotId", card.id);
      params.set("utm", workspace.slug);
      if (card.assetKind === "quiet_capture") {
        params.set("section", "rules");
      }
      if (card.linkedAssetId) {
        if (card.assetKind === "landing_page") params.set("page", card.linkedAssetId);
        if (card.assetKind === "lead_form") params.set("form", card.linkedAssetId);
        if (card.assetKind === "rotator_link") params.set("link", card.linkedAssetId);
        if (card.assetKind === "chatbot") params.set("bot", card.linkedAssetId);
        if (card.assetKind === "social_post") params.set("post", card.linkedAssetId);
        if (card.assetKind === "broadcast") params.set("broadcast", card.linkedAssetId);
      } else {
        if (card.title.trim()) params.set("draftTitle", card.title.trim());
        if (card.goal.trim()) params.set("draftGoal", card.goal.trim().slice(0, 160));
        if (card.hook.trim()) params.set("draftHook", card.hook.trim().slice(0, 160));
        if (card.cta.trim()) params.set("draftCta", card.cta.trim().slice(0, 120));
      }
      const routeBase =
        meta.section === "creative_social"
          ? "creative-social"
          : meta.section === "sales_ops"
            ? "sales-ops"
            : "marketing";
      navigate(`/w/${workspaceId}/${routeBase}?${params.toString()}`);
    },
    [
      location.pathname,
      location.search,
      navigate,
      resolvedCampaignThreadId,
      rightPane,
      setThreadFollowAcrossPages,
      workspace,
      workspaceId,
    ],
  );

  const handleAutoWire = useCallback(
    async (cardId: string) => {
      if (!selectedCampaignRoomId) return;
      try {
        const res = await autoWireLandingCta({
          workspaceId,
          roomId: selectedCampaignRoomId,
          cardId,
        });
        toast.success(`Wired page button → ${res.wiredUrl}`);
      } catch (error) {
        toast.error(getErrorMessage(error, "Could not auto-wire button yet"));
      }
    },
    [autoWireLandingCta, selectedCampaignRoomId, workspaceId],
  );

  const { preLaunchWarnings, unwiredLandingCardId, masterNextStep } = useMemo<{
    preLaunchWarnings: PreLaunchWarning[];
    unwiredLandingCardId: string | null;
    masterNextStep: MasterNextStepNudge | null;
  }>(() => {
    if (!workspace) {
      return { preLaunchWarnings: [], unwiredLandingCardId: null, masterNextStep: null };
    }
    const allCards = workspace.funnelSteps.flatMap((s) => s.cards);
    const unlinkedCards = allCards.filter(
      (c) =>
        c.assetKind !== "pipeline" &&
        FUNNEL_ASSET_TOOL_META[c.assetKind].linkable &&
        !c.linkedAssetId,
    );
    const hasLinkedCaptureTarget = allCards.some(
      (c) =>
        (c.assetKind === "lead_form" || c.assetKind === "rotator_link") &&
        Boolean(c.linkedAssetId),
    );
    const unwiredLanding = hasLinkedCaptureTarget
      ? allCards.find(
          (c) =>
            c.assetKind === "landing_page" &&
            Boolean(c.linkedAssetId) &&
            !c.wiredUrl,
        )
      : undefined;

    const warnings: PreLaunchWarning[] = [];
    if (workspace.readiness.ready <= 1 || unlinkedCards.length > 0) {
      const firstUnlinked = unlinkedCards[0];
      const previewNames = unlinkedCards
        .slice(0, 3)
        .map((c) => c.title)
        .join(", ");
      const moreCount = unlinkedCards.length > 3 ? ` +${unlinkedCards.length - 3} more` : "";
      warnings.push({
        id: "missing-assets",
        title:
          workspace.readiness.ready <= 1
            ? "Most funnel steps aren't linked yet"
            : `${unlinkedCards.length} funnel ${unlinkedCards.length === 1 ? "step needs" : "steps need"} a linked asset`,
        detail: previewNames
          ? `Still unlinked: ${previewNames}${moreCount}. Build or link them so visitors don't hit a dead end.`
          : `Only ${workspace.readiness.ready} of ${workspace.readiness.total} steps are ready so far.`,
        cardId: firstUnlinked?.id,
      });
    }
    if (unwiredLanding) {
      warnings.push({
        id: "unwired-landing",
        title: "Landing page button isn't wired yet",
        detail: `Your "${unwiredLanding.title}" button isn't connected to your form or WhatsApp link yet. Click Auto-Wire Now to connect it with your tracking tag.`,
        cardId: unwiredLanding.id,
      });
    }

    let nudge: MasterNextStepNudge | null = null;
    if (unwiredLanding) {
      nudge = {
        label: `Connect your ${unwiredLanding.title} button to your form or WhatsApp link`,
        cardId: unwiredLanding.id,
        canAutoWire: true,
        askGiaPrompt: `Help me wire and polish "${unwiredLanding.title}" for our "${workspace.name}" campaign.`,
      };
    } else if (unlinkedCards[0]) {
      const nextCard = unlinkedCards[0];
      nudge = {
        label: `Build or link your ${nextCard.title} — or ask GIA to draft it`,
        cardId: nextCard.id,
        askGiaPrompt: `Help me draft and prepare "${nextCard.title}" for our "${workspace.name}" campaign.`,
      };
    }

    return {
      preLaunchWarnings: warnings,
      unwiredLandingCardId: unwiredLanding?.id ?? null,
      masterNextStep: nudge,
    };
  }, [workspace]);

  const applyCampaignLiveStatus = async (nextStatus: "draft" | "active") => {
    if (!workspace || !effectiveCanEdit) return;
    try {
      await setCampaignLiveStatus({
        workspaceId,
        roomId: workspace.roomId,
        status: nextStatus,
      });
      toast.success(
        nextStatus === "active"
          ? "Campaign marked Live"
          : "Campaign switched to Draft",
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update status"));
    }
  };

  const handleToggleLive = async () => {
    if (!workspace || !effectiveCanEdit) return;
    const nextStatus = workspace.status === "active" ? "draft" : "active";
    if (nextStatus === "active" && preLaunchWarnings.length > 0) {
      setPreLaunchOpen(true);
      return;
    }
    await applyCampaignLiveStatus(nextStatus);
  };

  const handleStartPresent = () => {
    if (!workspace) return;
    if (effectiveSelectedId === MASTER_BRIEF_SELECTION_ID) {
      setPresentSlideIndex(0);
    } else {
      const idx = slides.findIndex(
        (s) => s.kind === "card" && s.card?.id === effectiveSelectedId,
      );
      setPresentSlideIndex(idx >= 0 ? idx : 0);
    }
    void enterBrowserFullscreen();
    setPresenting(true);
  };

  const handleDeleteCampaign = async () => {
    if (!workspace) return;
    try {
      setDeleteConfirmOpen(false);
      await archiveRoom({ roomId: workspace.roomId, archived: true });
      lastSentContextKeyRef.current = "";
      onActiveFunnelContextChange?.(null);
      toast.success(`Removed "${workspace.name}"`);
      onSelectCampaign(null);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not remove campaign"));
    }
  };

  const handleOpenBriefDialog = (
    target: "master" | "card",
    card?: EnrichedFunnelCard,
  ) => {
    if (!workspace) return;
    let stageLabel: string | undefined;
    if (target === "card" && card) {
      stageLabel = workspace.funnelSteps.find((s) =>
        s.cards.some((c) => c.id === card.id),
      )?.label;
    }
    setBriefDialogState({ target, card, stageLabel });
  };

  const exportDocument = useMemo<ExecutiveDocumentExportInput | null>(() => {
    if (!workspace) return null;
    const statusLabelMap: Record<string, string> = {
      live: "Live",
      draft: "Draft",
      brief_sent: "Brief Sent",
      not_started: "Not Started",
    };

    const masterCards = [
      {
        cardId: "mb_goal",
        title: "Campaign Goal",
        hint: "What result this campaign should deliver.",
        content: workspace.masterBrief.goal.trim(),
        status: workspace.status === "active" ? ("synced" as const) : ("draft" as const),
      },
      {
        cardId: "mb_audience",
        title: "Target Audience",
        hint: "Who this campaign speaks to.",
        content: workspace.masterBrief.audience.trim(),
        status: workspace.status === "active" ? ("synced" as const) : ("draft" as const),
      },
      {
        cardId: "mb_offer",
        title: "Core Offer & Angle",
        hint: "Main promise, hook, or bonus.",
        content: workspace.masterBrief.offer.trim(),
        status: workspace.status === "active" ? ("synced" as const) : ("draft" as const),
      },
      {
        cardId: "mb_guardrails",
        title: "Tone & Guardrails",
        hint: "Voice rules and messaging boundaries shared with GIA.",
        content: workspace.masterBrief.guardrails.trim(),
        status: workspace.status === "active" ? ("synced" as const) : ("draft" as const),
      },
      {
        cardId: "mb_logistics",
        title: "Timeline, Budget & Owner",
        hint: "Launch logistics and tracking tag.",
        content: [
          workspace.masterBrief.timeline ? `Timeline: ${workspace.masterBrief.timeline}` : "",
          workspace.masterBrief.budget ? `Budget: ${workspace.masterBrief.budget}` : "",
          workspace.masterBrief.owner ? `Lead / Owner: ${workspace.masterBrief.owner}` : "",
          workspace.masterBrief.dueDate ? `Kickoff Date: ${workspace.masterBrief.dueDate}` : "",
          `Tracking tag: ${workspace.slug}`,
        ]
          .filter(Boolean)
          .join("\n"),
        status: workspace.status === "active" ? ("synced" as const) : ("draft" as const),
      },
    ];

    const stageGroups = workspace.funnelSteps.map((stage) => ({
      heading: stage.label,
      hint: `${stage.cards.length} ${stage.cards.length === 1 ? "card" : "cards"}`,
      cards: stage.cards.map((card) => {
        const lines: string[] = [];
        lines.push(`**Status:** ${statusLabelMap[card.status] ?? card.status} · **Tool:** ${card.toolLabel}`);
        if (card.goal.trim()) lines.push(`**Goal:** ${card.goal.trim()}`);
        if (card.hook.trim()) lines.push(`**Hook / Headline:** ${card.hook.trim()}`);
        if (card.draftBrief.trim()) lines.push(`**Draft Copy & Brief:**\n${card.draftBrief.trim()}`);
        if (card.cta.trim()) lines.push(`**CTA:** ${card.cta.trim()}`);
        if (card.wiredUrl) lines.push(`**Wired URL:** ${card.wiredUrl}`);
        if (card.linkedAssetTitle) lines.push(`**Linked Asset:** ${card.linkedAssetTitle}`);
        else if (card.externalUrl) lines.push(`**External Link:** ${card.externalUrl}`);
        if (card.owner && card.owner !== "Unassigned") lines.push(`**Owner:** ${card.owner}`);
        if (card.dueDate) lines.push(`**Due:** ${card.dueDate}`);

        return {
          cardId: card.id,
          title: card.title,
          hint: `${stage.label} · ${card.toolLabel}`,
          content: lines.join("\n\n"),
          status: card.status === "live" ? ("synced" as const) : ("draft" as const),
        };
      }),
    }));

    const hasResults =
      viewMode === "results" ||
      workspace.metrics.viewsOrClicks > 0 ||
      workspace.metrics.leadsCount > 0 ||
      workspace.metrics.realInboxChats > 0 ||
      workspace.metrics.wonRevenue > 0;

    const resultsGroup = hasResults
      ? [
          {
            heading: "Live Funnel Results",
            hint: `Attributed to tracking tag: ${workspace.slug}`,
            cards: [
              {
                cardId: "live_metrics_summary",
                title: "Performance Snapshot",
                hint: "Live UTM-attributed funnel numbers.",
                content: [
                  `**Visits / Clicks:** ${workspace.metrics.viewsOrClicks.toLocaleString()}`,
                  `**Landing Page Views:** ${workspace.metrics.landingViews.toLocaleString()}`,
                  `**Form Starts / Submitted:** ${workspace.metrics.formStarts.toLocaleString()} / ${workspace.metrics.formSubmissions.toLocaleString()}`,
                  `**Quick Replies / Real Inbox Chats:** ${workspace.metrics.promoOnlyReplies.toLocaleString()} / ${workspace.metrics.realInboxChats.toLocaleString()}`,
                  `**Leads Captured:** ${workspace.metrics.leadsCount.toLocaleString()}`,
                  `**Deals / Won:** ${workspace.metrics.dealsCount.toLocaleString()} / ${workspace.metrics.wonCount.toLocaleString()}`,
                  `**Closed-Won Revenue:** ${workspace.metrics.currency || "USD"} ${Math.round(workspace.metrics.wonRevenue).toLocaleString()}`,
                ].join("\n"),
                status: "synced" as const,
              },
            ],
          },
        ]
      : [];

    return {
      id: workspace.roomId,
      title: workspace.name,
      summary: workspace.masterBrief.goal.trim() || `${workspace.blueprintLabel} campaign funnel.`,
      reportSubtitle: `${workspace.blueprintLabel} · ${workspace.readiness.ready}/${workspace.readiness.total} cards ready`,
      rationale: workspace.masterBrief.offer.trim() || undefined,
      cycleStage: "execution",
      scope: "campaign",
      schedule: "manual",
      status: workspace.status === "active" ? "synced" : "draft",
      updatedAt: workspace.updatedAt,
      groups: [
        {
          heading: "Master Campaign Brief",
          hint: `Blueprint: ${workspace.blueprintLabel} · Tracking tag: ${workspace.slug}`,
          cards: masterCards,
        },
        ...stageGroups,
        ...resultsGroup,
      ],
    };
  }, [workspace, viewMode]);

  // HOME VIEW
  if (!selectedCampaignRoomId) {
    return (
      <CampaignsHome
        workspaceId={workspaceId}
        canEdit={effectiveCanEdit}
        onOpenCampaign={(roomId) => onSelectCampaign(roomId)}
        onAskGiaHome={onAskCampaignHomeAssistant}
      />
    );
  }

  // LOADING STATE
  if (workspace === undefined) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="h-11 shrink-0 border-b bg-muted/15 px-4" />
        <div className="flex flex-1 gap-4 p-4">
          <Skeleton className="h-full w-72 shrink-0 rounded-xl" />
          <Skeleton className="h-full flex-1 rounded-xl" />
        </div>
      </div>
    );
  }

  if (workspace === null || workspace.archived) {
    return (
      <CampaignsHome
        workspaceId={workspaceId}
        canEdit={effectiveCanEdit}
        onOpenCampaign={(roomId) => onSelectCampaign(roomId)}
        onAskGiaHome={onAskCampaignHomeAssistant}
      />
    );
  }

  const totalCards = workspace.funnelSteps.reduce(
    (sum, s) => sum + s.cards.length,
    0,
  );

  const briefText =
    briefDialogState?.target === "master"
      ? formatMasterBriefText({
          campaignName: workspace.name,
          blueprintLabel: workspace.blueprintLabel,
          utmSlug: workspace.slug,
          masterBrief: workspace.masterBrief,
          stages: workspace.funnelSteps,
        })
      : briefDialogState?.card
        ? formatCardBriefText({
            campaignName: workspace.name,
            stageLabel: briefDialogState.stageLabel ?? "Funnel Step",
            card: briefDialogState.card,
            masterBrief: workspace.masterBrief,
          })
        : "";

  return (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden">
      {/* Calm Single SubTopBar (mirrors AI Team sub-bar) */}
      <div className="flex min-h-11 shrink-0 flex-wrap items-center justify-between gap-2 border-b bg-background px-3 py-1.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onSelectCampaign(null)}
            className="h-7 shrink-0 cursor-pointer gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            <span>Campaigns</span>
          </Button>
          <button
            type="button"
            onClick={() => void handleToggleLive()}
            disabled={!effectiveCanEdit}
            title="Toggle Draft / Live"
            className="flex h-6 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border bg-card px-2 text-[11px] transition-colors hover:bg-muted disabled:cursor-default"
          >
            <span
              className={cn(
                "size-2 rounded-full",
                workspace.status === "active" ? "bg-emerald-500" : "bg-amber-500",
              )}
            />
            <span>{workspace.status === "active" ? "Live" : "Draft"}</span>
          </button>
          <span className="hidden text-[11px] text-muted-foreground @[640px]:inline">
            {saveState === "saving" ? "Saving..." : "Saved"}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* Build / Live Results switcher */}
          <div className="flex items-center rounded-lg border bg-card p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode("build")}
              className={cn(
                "h-6 cursor-pointer rounded-md px-2.5 text-xs transition-colors",
                viewMode === "build"
                  ? "bg-muted font-semibold text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Build
            </button>
            <button
              type="button"
              onClick={() => setViewMode("results")}
              className={cn(
                "h-6 cursor-pointer rounded-md px-2.5 text-xs transition-colors",
                viewMode === "results"
                  ? "bg-muted font-semibold text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Live Results
            </button>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleStartPresent}
            data-testid="campaign-present-button"
            className="h-7 shrink-0 cursor-pointer gap-1.5 px-2.5 text-xs"
            title="Present this campaign full screen on a large display"
          >
            <Presentation className="size-3.5 text-primary" />
            <span>Present</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setExportDialogOpen(true)}
            data-testid="campaign-export-pdf-button"
            className="h-7 shrink-0 cursor-pointer gap-1.5 px-2.5 text-xs"
            title="Preview and export this campaign brief as PDF"
          >
            <FileDown className="size-3.5" />
            <span>Export</span>
          </Button>

          {effectiveCanEdit && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setAddCardOpen(true)}
              className="h-7 shrink-0 cursor-pointer gap-1 px-2.5 text-xs"
            >
              <Plus className="size-3.5" />
              <span>Add Card</span>
            </Button>
          )}

          {effectiveCanEdit && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-7 cursor-pointer"
                  aria-label="More campaign actions"
                >
                  <MoreHorizontal className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem
                  onSelect={() => setDeleteConfirmOpen(true)}
                  className="cursor-pointer gap-2 text-xs text-destructive focus:text-destructive"
                >
                  <Trash2 className="size-3.5" />
                  <span>Remove Campaign</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {/* 2-COLUMN SPLIT (AI Team Style) */}
      <div className="flex min-h-0 flex-1 flex-col @[480px]:flex-row">
        <FunnelRail
          campaignName={workspace.name}
          utmSlug={workspace.slug}
          campaignStatus={workspace.status}
          masterBrief={workspace.masterBrief}
          stages={workspace.funnelSteps}
          metrics={workspace.metrics}
          readiness={workspace.readiness}
          viewMode={viewMode}
          selectedId={effectiveSelectedId}
          onSelect={setSelectedId}
        />

        <main className="min-w-0 flex-1 overflow-y-auto bg-background p-4 sm:p-6">
          {effectiveSelectedId === MASTER_BRIEF_SELECTION_ID || !selectedStageAndCard ? (
            <MasterBriefCanvas
              key={workspace.roomId}
              campaignName={workspace.name}
              blueprintLabel={workspace.blueprintLabel}
              utmSlug={workspace.slug}
              campaignStatus={workspace.status}
              masterBrief={workspace.masterBrief}
              totalCards={totalCards}
              metrics={workspace.metrics}
              diagnosis={workspace.diagnosis}
              viewMode={viewMode}
              canEdit={effectiveCanEdit}
              nextStep={masterNextStep}
              onSaveMaster={queueMasterSave}
              onSendFullBrief={() => handleOpenBriefDialog("master")}
              onJumpToCard={(cardId) => setSelectedId(cardId)}
              onAutoWire={(cardId) => void handleAutoWire(cardId)}
              onAskGia={(prompt) =>
                void onAskGrowthAssistant({
                  roomId: workspace.roomId,
                  prompt,
                })
              }
            />
          ) : (
            <FunnelCardCanvas
              key={selectedStageAndCard.card.id}
              stageLabel={selectedStageAndCard.stage.label}
              utmSlug={workspace.slug}
              card={selectedStageAndCard.card}
              metrics={workspace.metrics}
              diagnosis={workspace.diagnosis}
              viewMode={viewMode}
              canEdit={effectiveCanEdit}
              onSaveCard={(patch) => queueCardSave(selectedStageAndCard.card.id, patch)}
              onOpenTool={() => handleOpenTool(selectedStageAndCard.card)}
              onOpenLinkDialog={() => setLinkDialogCard(selectedStageAndCard.card)}
              onUnlinkAsset={() => {
                void unlinkAssetFromCard({
                  workspaceId,
                  roomId: workspace.roomId,
                  cardId: selectedStageAndCard.card.id,
                })
                  .then(() => toast.success("Asset unlinked"))
                  .catch((error) =>
                    toast.error(getErrorMessage(error, "Could not unlink asset")),
                  );
              }}
              onAutoWire={() => void handleAutoWire(selectedStageAndCard.card.id)}
              onSendBrief={() =>
                handleOpenBriefDialog("card", selectedStageAndCard.card)
              }
              onAskGia={(prompt) =>
                void onAskGrowthAssistant({
                  roomId: workspace.roomId,
                  prompt,
                  deliverableTitle: selectedStageAndCard.card.title,
                })
              }
              onRemoveCard={async () => {
                await removeFunnelCard({
                  workspaceId,
                  roomId: workspace.roomId,
                  cardId: selectedStageAndCard.card.id,
                });
                setSelectedId(MASTER_BRIEF_SELECTION_ID);
                toast.success("Card removed");
              }}
            />
          )}
        </main>
      </div>

      {/* Full-Screen Present Mode (large screen team review + docked GIA) */}
      <PresentationOverlayShell
        open={presenting}
        onExit={() => setPresenting(false)}
        stageId={workspace.name}
        chatPanel={presentationChatPanel}
        slideCount={slides.length}
        slideIndex={presentSlideIndex}
        onChangeSlideIndex={setPresentSlideIndex}
        defaultChatOpen={false}
        onExportPdf={() => {
          setPresenting(false);
          setExportDialogOpen(true);
        }}
      >
        <FunnelPresentView
          campaignName={workspace.name}
          blueprintLabel={workspace.blueprintLabel}
          utmSlug={workspace.slug}
          masterBrief={workspace.masterBrief}
          stages={workspace.funnelSteps}
          metrics={workspace.metrics}
          viewMode={viewMode}
          slideIndex={presentSlideIndex}
          canEdit={effectiveCanEdit}
          saveState={saveState}
          onSaveMaster={(patch) => void saveMasterNow(patch)}
          onSaveCard={(cardId, patch) => void saveCardNow(cardId, patch)}
          onSelectSlide={setPresentSlideIndex}
          onAskGia={(prompt) =>
            void onAskGrowthAssistant({
              roomId: workspace.roomId,
              prompt,
            })
          }
        />
      </PresentationOverlayShell>

      {/* Dialogs */}
      {linkDialogCard && (
        <LinkExistingAssetDialog
          open={Boolean(linkDialogCard)}
          onOpenChange={(open) => !open && setLinkDialogCard(null)}
          workspaceId={workspaceId}
          cardTitle={linkDialogCard.title}
          assetKind={linkDialogCard.assetKind}
          onSelectMode={async (assetId, mode) => {
            try {
              const res = await linkExistingAsset({
                workspaceId,
                roomId: workspace.roomId,
                cardId: linkDialogCard.id,
                assetKind: linkDialogCard.assetKind,
                assetId,
                mode,
              });
              toast.success(
                mode === "live_shared"
                  ? `Linked live asset "${res.linkedAssetTitle}" with UTM tracking`
                  : `Created draft copy "${res.linkedAssetTitle}"`,
              );
            } catch (error) {
              toast.error(getErrorMessage(error, "Could not link asset"));
            }
          }}
        />
      )}

      {briefDialogState && (
        <SendFunnelBriefDialog
          open={Boolean(briefDialogState)}
          onOpenChange={(open) => !open && setBriefDialogState(null)}
          title={
            briefDialogState.target === "master"
              ? "Send Full Campaign Brief"
              : "Send Brief to Agency"
          }
          subtitle={
            briefDialogState.target === "master"
              ? `${workspace.name} · Master brief + all ${totalCards} funnel steps`
              : `${briefDialogState.stageLabel ?? "Funnel Step"} · ${briefDialogState.card?.title ?? ""}`
          }
          briefText={briefText}
          defaultOwner={
            briefDialogState.target === "master"
              ? workspace.masterBrief.owner
              : briefDialogState.card?.owner || workspace.masterBrief.owner
          }
          canEdit={effectiveCanEdit}
          onMarkSent={async (owner) => {
            try {
              await markFunnelBriefSent({
                workspaceId,
                roomId: workspace.roomId,
                target: briefDialogState.target,
                ...(briefDialogState.target === "card" && briefDialogState.card
                  ? { cardId: briefDialogState.card.id }
                  : {}),
                owner,
              });
              toast.success(`Brief marked sent to ${owner}`);
            } catch (error) {
              toast.error(getErrorMessage(error, "Could not mark brief sent"));
            }
          }}
        />
      )}

      <AddFunnelCardDialog
        open={addCardOpen}
        onOpenChange={setAddCardOpen}
        onAdd={async (input: {
          stageId: FunnelStageId;
          title: string;
          assetKind: FunnelAssetKind;
        }) => {
          try {
            const res = await addFunnelCard({
              workspaceId,
              roomId: workspace.roomId,
              ...input,
            });
            setSelectedId(res.cardId);
            toast.success(`Added "${input.title}"`);
          } catch (error) {
            toast.error(getErrorMessage(error, "Could not add funnel card"));
          }
        }}
      />

      <PreLaunchCheckDialog
        open={preLaunchOpen}
        onOpenChange={setPreLaunchOpen}
        campaignName={workspace.name}
        warnings={preLaunchWarnings}
        autoWireCardId={unwiredLandingCardId}
        onAutoWire={handleAutoWire}
        onJumpToCard={(cardId) => setSelectedId(cardId)}
        onGoLiveAnyway={() => applyCampaignLiveStatus("active")}
      />

      <ConfirmDeleteDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title={`Remove "${workspace.name}"?`}
        description="This archives the campaign workspace. Linked landing pages, forms, posts, and contacts remain untouched."
        confirmLabel="Remove campaign"
        onConfirm={handleDeleteCampaign}
      />

      {exportDocument && (
        <ExecutiveDocumentExportDialog
          open={exportDialogOpen}
          onOpenChange={setExportDialogOpen}
          workspaceId={workspaceId}
          workspaceName={workspaceMeta?.name ?? "Your Business"}
          customerType={
            (workspaceMeta?.customerType as "b2b" | "b2c" | "both" | undefined) ?? "both"
          }
          document={exportDocument}
          isDocSynced={workspace.status === "active"}
          canEdit={effectiveCanEdit}
          onUpdateMetadata={async (patch) => {
            await saveMasterNow({
              ...(patch.title !== undefined ? { name: patch.title } : {}),
              ...(patch.reportSubtitle !== undefined ? { goal: patch.reportSubtitle } : {}),
            });
          }}
          labels={{
            dialogTitle: "Campaign Funnel PDF Preview",
            documentKindLabel: "Campaign Funnel Brief",
            activeStatusLabel: "Live",
            draftStatusLabel: "Draft",
            summaryHeading: "Campaign Snapshot",
            summaryToggleLabel: "Include Campaign Summary",
            emptySectionPlaceholder: "Not filled in yet — complete before launch.",
            openSectionsHeading: "Open Funnel Items",
            filenameSuffix: "campaign-brief",
            downloadSuccessText: "Campaign PDF downloaded",
          }}
        />
      )}
    </div>
  );
}
