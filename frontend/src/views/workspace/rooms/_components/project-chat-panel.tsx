import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import type { FunctionReference } from "convex/server";
import { useNavigate } from "react-router-dom";
import {
  ArchiveRestore,
  AtSign,
  Brain,
  ChevronDown,
  Clock,
  Eraser,
  FolderKanban,
  Lock,
  MoreHorizontal,
  Navigation,
  PanelRightClose,
  QrCode,
  RefreshCw,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import AgentAvatar from "@/components/agent-avatar.tsx";
import { ConfirmDeleteDialog } from "@/components/confirm-delete.tsx";
import ProjectThreadList from "@/components/project-thread-list.tsx";
import FacilitatorQrButton from "@/components/facilitator-qr-button.tsx";
import ParticipantBadgesBar, { type PresenterActor } from "@/components/participant-badges-bar.tsx";
import { useAuth } from "@/hooks/use-auth.ts";
import { useChatZoom } from "@/hooks/use-chat-preferences.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import { summarizeForMemory } from "@/sidepanel/browser-actions.ts";
import {
  captureBoardSnapshot,
  captureWorkspaceSnapshot,
  consumeCachedStageSelection,
  extractScreenAnnotationsAndSelection,
  getActiveStageHighlight,
} from "@/views/workspace/meeting/_lib/capture-board.ts";
import { AUTO_COMPACT_THRESHOLD } from "@/convex/lib/thread_areas.ts";
import { useRightPane } from "@/views/workspace/_lib/use-right-pane.ts";
import {
  CRM_STUDIO_BUILD_ROUTES,
  formatQuotesForMessage,
  resolveLandingDraftReturnPath,
  useOptionalWorkspaceEditorBridge,
} from "@/views/workspace/_lib/workspace-editor-bridge-core.ts";
import { collectWorkspaceUiSnapshot } from "@/views/workspace/_lib/collect-ui-snapshot.ts";
import { useOptionalAgentCursor } from "@/views/workspace/_lib/agent-cursor-context.tsx";
import { useOptionalGiaPopup } from "@/components/gia-guided-popup/use-gia-popup.ts";
import type { GuidedPopupDirectiveItem } from "@/components/gia-guided-popup/gia-popup-types.ts";
import RoomComposer, { type RoomComposerPayload } from "./room-composer.tsx";
import RoomMessage from "./room-message.tsx";
import RoomBrainDrawer, { type RoomBrainTab } from "./room-brain-drawer.tsx";
import type { FileCabinetSection } from "./room-file-cabinet.tsx";
import {
  ActLiveStatusStrip,
  deriveLiveActStatus,
  filterActClutterMessages,
} from "./act-live-status-strip.tsx";
import type { CrmFollowDirectiveItem } from "./crm-copilot-card.tsx";
import type { WorkspaceNavDirectiveItem } from "./workspace-proposal-cards.tsx";

type DirectPushField = {
  id?: string;
  kind?: "text" | "build_patch";
  targetTab?: string;
  content?: string;
  markdown?: string;
  title?: string;
  status: "pending" | "applied" | "fallback";
};

const markRoomDirectPushAppliedRef = (
  api.rooms as unknown as {
    markDirectPushApplied: FunctionReference<
      "mutation",
      "public",
      { messageId: Id<"roomMessages">; status?: "applied" | "fallback" },
      unknown
    >;
  }
).markDirectPushApplied;

type Participant = {
  _id: Id<"agents">;
  name: string;
  color: string;
  systemRole?: string | null;
};

type ProjectChatPanelProps = {
  workspaceId: Id<"workspaces">;
  roomId: Id<"rooms">;
  roomName: string;
  activeThreadId: Id<"projectThreads"> | undefined;
  onSelectThread: (threadId: Id<"projectThreads"> | undefined) => void;
  activeCanvasItemId?: Id<"projectCanvasItems">;
  onBeforeSend?: () => Promise<boolean>;
  participants: Participant[];
  participantUserIds?: Id<"users">[];
  currentPresenter?: PresenterActor;
  isArchived: boolean;
  archiving: boolean;
  onToggleArchive: () => void;
  isMeeting?: boolean;
  isApp?: boolean;
  facilitatorMode?: boolean;
  onPendingCrmDirective?: (
    directive: CrmFollowDirectiveItem,
    messageId: Id<"roomMessages">,
  ) => void;
  onJumpToCrmDirective?: (directive: CrmFollowDirectiveItem) => void;
  onExternalBuildPatch?: (payload: {
    pushId: string;
    patchJson: string;
    targetTab?: string;
  }) => boolean;
  queuedPrompt?: {
    id: string;
    text: string;
    localGreeting?: string;
    imageDataUrl?: string;
    autoSend?: boolean;
    startNewChat?: boolean;
    hiddenFromFeed?: boolean;
    waitForCanvasItemId?: Id<"projectCanvasItems">;
  } | null;
  onQueuedPromptConsumed?: () => void;
  focusComposerSignal?: number;
  animateFirstWelcome?: boolean;
  onOpenFileCabinet?: (section: FileCabinetSection) => void;
  majorAreaKey?: string;
  pageContext?: {
    title: string;
    url?: string;
    text?: string;
  };
  firstVisitGreeting?: ReactNode;
};

const SCREEN_ID = `scr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

const MAJOR_AREA_LABELS: Record<string, string> = {
  "creative-social": "Studio konten",
  marketing: "Marketing",
  "sales-ops": "Penjualan",
};

function normalizePathWithSearch(pathWithSearch: string): string {
  const [rawPath = "", rawSearch = ""] = pathWithSearch.split("?");
  const cleanPath = rawPath.length > 1 ? rawPath.replace(/\/+$/, "") : rawPath;
  return rawSearch ? `${cleanPath}?${rawSearch}` : cleanPath;
}

function detectActiveBoardStageId(): string | null {
  if (typeof document === "undefined") return null;
  if (document.getElementById("project-board-stage")) return "project-board-stage";
  if (document.getElementById("meeting-board-stage")) return "meeting-board-stage";
  return null;
}

function resolveLivePageContext(
  pageContext: ProjectChatPanelProps["pageContext"],
  fallbackTitle: string,
  boardStageId: string | null,
): { url: string; title: string; selection?: string; text?: string } | undefined {
  const liveBrowserEl = document.querySelector("[data-live-browser-text]");
  const liveBrowserText = liveBrowserEl?.getAttribute("data-live-browser-text")?.trim();
  const liveBrowserUrl = liveBrowserEl?.getAttribute("data-live-browser-url")?.trim();
  const liveBrowserTitle = liveBrowserEl?.getAttribute("data-live-browser-title")?.trim();
  const stageText = liveBrowserText
    ? liveBrowserText.slice(0, 5000)
    : !boardStageId
      ? (document.getElementById("workspace-main-stage")?.innerText ?? "").trim().slice(0, 4000) || undefined
      : undefined;
  const screenSelection = extractScreenAnnotationsAndSelection(
    boardStageId ?? "workspace-main-stage",
  );

  if (pageContext) {
    return {
      url: liveBrowserUrl || pageContext.url || (typeof window !== "undefined" ? window.location.href : ""),
      title: liveBrowserTitle || pageContext.title,
      ...(screenSelection ? { selection: screenSelection } : {}),
      text: liveBrowserText ? liveBrowserText.slice(0, 5000) : pageContext.text ?? stageText,
    };
  }
  if (!boardStageId || liveBrowserText || screenSelection) {
    return {
      url: liveBrowserUrl || (typeof window !== "undefined" ? window.location.href : ""),
      title: liveBrowserTitle || fallbackTitle,
      ...(screenSelection ? { selection: screenSelection } : {}),
      ...(stageText ? { text: stageText } : {}),
    };
  }
  return undefined;
}

export default function ProjectChatPanel({
  workspaceId,
  roomId,
  roomName,
  activeThreadId,
  onSelectThread,
  activeCanvasItemId,
  onBeforeSend,
  participants,
  participantUserIds = [],
  currentPresenter,
  isArchived,
  archiving,
  onToggleArchive,
  isMeeting = false,
  isApp = false,
  facilitatorMode = false,
  onPendingCrmDirective,
  onJumpToCrmDirective,
  onExternalBuildPatch,
  queuedPrompt,
  onQueuedPromptConsumed,
  focusComposerSignal,
  animateFirstWelcome = false,
  onOpenFileCabinet: _onOpenFileCabinet,
  majorAreaKey,
  pageContext,
  firstVisitGreeting,
}: ProjectChatPanelProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const rightPane = useRightPane();
  const contextRoomId = roomId;
  const giaAgent = participants.find((p) => p.systemRole === "gia");
  const cosName = giaAgent?.name ?? "GIA";

  const ensureAppRoom = useMutation(api.rooms.ensureAppRoom);
  const cachedOfficeRoomId = rightPane?.getOfficeRoomId(workspaceId);
  const [localOfficeRoomId, setLocalOfficeRoomId] = useState<Id<"rooms"> | undefined>(
    cachedOfficeRoomId,
  );
  const officeEnsureRef = useRef<string | null>(null);

  useEffect(() => {
    if (isMeeting) return;
    if (cachedOfficeRoomId) return;
    if (officeEnsureRef.current === workspaceId) return;
    officeEnsureRef.current = workspaceId;
    void ensureAppRoom({
      workspaceId,
      appSlug: "workspace-office",
      name: "Workspace Office",
    })
      .then((id) => {
        setLocalOfficeRoomId(id);
        rightPane?.setOfficeRoomId(workspaceId, id);
      })
      .catch(() => {
        officeEnsureRef.current = null;
      });
  }, [isMeeting, workspaceId, cachedOfficeRoomId, ensureAppRoom, rightPane]);

  const resolvedOfficeRoomId = cachedOfficeRoomId ?? localOfficeRoomId;
  const roomBrain = useQuery(api.room_brain.getRoomBrain, { roomId: contextRoomId });
  const isIsolatedClient = roomBrain?.isolationMode === "isolated_client";
  const allowContinuation = !isMeeting && !isIsolatedClient;

  const activePinned =
    allowContinuation && rightPane?.pinnedFollowThread?.workspaceId === workspaceId
      ? rightPane.pinnedFollowThread
      : null;

  // Match the current area's living thread by default. Only follow a pinned thread
  // when the user explicitly clicked the Pin icon — and keep it pinned until unpinned.
  const feedRoomId = activePinned ? activePinned.roomId : contextRoomId;
  const effectiveThreadId = activePinned ? activePinned.threadId : activeThreadId;

  const pinnedRoom = useQuery(
    api.rooms.get,
    activePinned ? { roomId: activePinned.roomId } : "skip",
  );
  const feedParticipants = activePinned && pinnedRoom ? pinnedRoom.participants : participants;

  const isCurrentThreadPinned = Boolean(
    activePinned &&
      activePinned.roomId === feedRoomId &&
      activePinned.threadId === effectiveThreadId,
  );

  const directory = useQuery(api.meeting.getWorkspaceDirectory, { workspaceId });
  const inviteParticipant = useMutation(api.rooms.inviteParticipant);
  const dismissParticipant = useMutation(api.rooms.dismissParticipant);
  const setCurrentPresenter = useMutation(api.rooms.setCurrentPresenter);
  const ensureFreshThread = useMutation(api.projects.ensureFreshThread);
  const compactThreadSegment = useMutation(api.projects.compactThreadSegment);
  const startFreshMajorThread = useMutation(api.projects.startFreshMajorThread);
  const setThreadFollowAcrossPages = useMutation(api.projects.setThreadFollowAcrossPages);
  const initContinuousRef = useRef<string | null>(null);
  const lastContextSubjectRef = useRef<{ threadId: string; label: string } | null>(null);

  const handleSelectFeedThread = useCallback(
    (nextId: Id<"projectThreads"> | undefined) => {
      if (activePinned && nextId !== activePinned.threadId) {
        rightPane?.releaseContinuedThread?.();
        void setThreadFollowAcrossPages({
          threadId: activePinned.threadId,
          follow: false,
        }).catch(() => {});
      }
      onSelectThread(nextId);
    },
    [activePinned, onSelectThread, rightPane, setThreadFollowAcrossPages],
  );

  useEffect(() => {
    if (isMeeting || activePinned || majorAreaKey || !contextRoomId || effectiveThreadId) return;
    if (initContinuousRef.current === contextRoomId) return;
    initContinuousRef.current = contextRoomId;
    void ensureFreshThread({ roomId: contextRoomId })
      .then((id) => {
        if (id) {
          handleSelectFeedThread(id);
        }
      })
      .catch(() => {
        initContinuousRef.current = null;
      });
  }, [
    isMeeting,
    activePinned,
    majorAreaKey,
    contextRoomId,
    effectiveThreadId,
    ensureFreshThread,
    handleSelectFeedThread,
  ]);

  const threads = useQuery(api.projects.listThreads, { roomId: feedRoomId });
  const messages = useQuery(api.rooms.listMessages, {
    roomId: feedRoomId,
    threadId: effectiveThreadId,
  });
  const [showThreads, setShowThreads] = useState(false);
  const [threadsScope, setThreadsScope] = useState<"all" | "room">("all");
  const roomAuditMessages = useQuery(
    api.room_brain.listRoomAuditMessages,
    showThreads && threadsScope === "room" ? { roomId: contextRoomId, limit: 30 } : "skip",
  );
  const [brainOpen, setBrainOpen] = useState(false);
  const [brainTab, setBrainTab] = useState<RoomBrainTab>("rules");
  const [facilitatorQrOpen, setFacilitatorQrOpen] = useState(false);
  const [showTopFade, setShowTopFade] = useState(false);

  const syncTopFade = useCallback(() => {
    const el = messagesScrollRef.current;
    setShowTopFade(Boolean(el && el.scrollTop > 4));
  }, []);

  const send = useMutation(api.rooms.send);
  const clearMessages = useMutation(api.rooms.clearMessages);
  const captureMeetingDecisions = useAction(api.librarian.captureMeetingDecisions);
  const generateChatAssetUploadUrl = useMutation(api.rooms.generateChatAssetUploadUrl);
  const stop = useMutation(api.rooms.stop);
  const createThread = useMutation(api.projects.createThread);
  const setThreadArchived = useMutation(api.projects.setThreadArchived);
  const addMemory = useMutation(api.projects.addMemory);
  const addDoc = useMutation(api.projects.addDoc);
  const markDirectPushApplied = useMutation(markRoomDirectPushAppliedRef);
  const markWorkspaceNavApplied = useMutation(api.rooms.markWorkspaceNavApplied);
  const markGuidedPopupApplied = useMutation(api.rooms.markGuidedPopupApplied);
  const startOnboardingTour = useMutation(api.onboarding.startOnboarding);
  const setFacilitatorMode = useMutation(api.rooms.setFacilitatorMode);
  const giaPopup = useOptionalGiaPopup();
  const bridge = useOptionalWorkspaceEditorBridge();
  const agentCursor = useOptionalAgentCursor();
  const runCursorPlan = agentCursor?.runPlan;
  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const { zoom, resetZoom } = useChatZoom(messagesScrollRef);

  const [creatingThread, setCreatingThread] = useState(false);
  const [awaitingReply, setAwaitingReply] = useState(false);
  const [confirmClearChat, setConfirmClearChat] = useState(false);
  const [clearingChat, setClearingChat] = useState(false);
  const [savingMeetingDecisions, setSavingMeetingDecisions] = useState(false);
  const [parkedPrompt, setParkedPrompt] = useState<{ id: string; text: string } | null>(null);
  /** How a ready-made prompt in the composer starts. Its language says nothing about the user's language. */
  const parkedStartRef = useRef("");
  const [localGreeting, setLocalGreeting] = useState<string | null>(null);
  const [fallbackAct, setFallbackAct] = useState(true);
  const rawCanAct = rightPane?.actEnabled ?? fallbackAct;
  // When cross-page Follow-Me is available, GIA can always edit the current open screen
  // even when cross-page Follow-Me is OFF.
  const canAct = allowContinuation ? true : rawCanAct;
  const toggleAct = rightPane?.toggleAct ?? (() => setFallbackAct((v) => !v));
  const setCanAct = useCallback(
    (enabled: boolean) => {
      if (rightPane) {
        rightPane.setActEnabled(enabled);
      } else {
        setFallbackAct(enabled);
      }
    },
    [rightPane],
  );
  const actRef = useRef(canAct);
  useEffect(() => {
    actRef.current = canAct;
  }, [canAct]);
  const pageContextRef = useRef(pageContext);
  const roomNameRef = useRef(roomName);
  useEffect(() => {
    pageContextRef.current = pageContext;
    roomNameRef.current = roomName;
  }, [pageContext, roomName]);

  const getLatestPageContext = useCallback(() => {
    const boardStageId = detectActiveBoardStageId();
    const resolved = resolveLivePageContext(
      pageContextRef.current,
      roomNameRef.current,
      boardStageId,
    );
    return resolved ? JSON.stringify(resolved) : "";
  }, []);
  const panelRef = useRef<HTMLDivElement>(null);
  const insertMentionRef = useRef<((name: string) => void) | null>(null);
  const [mentionMenuOpen, setMentionMenuOpen] = useState(false);
  const freshStartRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const lastTopAnchorKeyRef = useRef<string | null>(null);
  const lastScrollThreadIdRef = useRef<string | undefined>(undefined);
  const [scrollViewportHeight, setScrollViewportHeight] = useState(0);
  const fallbackMarkedIdsRef = useRef<Set<string>>(new Set());
  const handledDirectiveIdsRef = useRef<Set<string>>(new Set());
  const handledNavIdsRef = useRef<Set<string>>(new Set());
  const handledPopupIdsRef = useRef<Set<string>>(new Set());
  const [sessionStartedAt] = useState(() => Date.now());
  const seenPlanIdsRef = useRef<Set<string>>(new Set());
  const seededPlansKeyRef = useRef<string | null>(null);
  const lastConsumedQueuedIdRef = useRef<string | null>(null);
  const lastChainIdRef = useRef<string | null>(null);

  const last = messages?.at(-1);
  const lastHasOnboardingStepCard = Boolean(
    last?.onboardingStepCard || last?.agentCreationCard,
  );
  const live = messages?.filter((m) => m.status === "pending" || m.status === "streaming") ?? [];
  const activeThread = threads?.find((t) => t._id === effectiveThreadId) ?? null;
  const isThreadArchived = activeThread?.status === "archived";
  const activeThreadCount = threads?.filter((t) => t.status === "active").length ?? 0;
  const names = feedParticipants.map((p) => p.name);

  useEffect(() => {
    const el = messagesScrollRef.current;
    if (!el) return;
    const syncHeight = () => {
      setScrollViewportHeight(el.clientHeight);
      syncTopFade();
    };
    syncHeight();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(syncHeight);
    observer.observe(el);
    return () => observer.disconnect();
  }, [syncTopFade]);

  useEffect(() => {
    const frame = requestAnimationFrame(syncTopFade);
    return () => cancelAnimationFrame(frame);
  }, [effectiveThreadId, messages?.length, syncTopFade]);

  useEffect(() => {
    if (!messages) return;
    for (const m of messages) {
      const nav = (
        m as unknown as { workspaceNavDirective?: WorkspaceNavDirectiveItem }
      ).workspaceNavDirective;
      if (nav?.status === "pending" && !handledNavIdsRef.current.has(nav.id)) {
        handledNavIdsRef.current.add(nav.id);
        void markWorkspaceNavApplied({ messageId: m._id, directiveId: nav.id }).catch(() => {});
        if (actRef.current) {
          const targetPath = `/w/${workspaceId}${nav.route}`;
          const currentFullPath = `${window.location.pathname}${window.location.search}`;
          if (
            normalizePathWithSearch(currentFullPath) !==
            normalizePathWithSearch(targetPath)
          ) {
            navigate(targetPath);
          }
        } else {
          toast.info(`Mode bertindak dijeda. Klik "Open ${nav.label}" di obrolan untuk membuka halamannya.`);
        }
      }
    }
  }, [messages, markWorkspaceNavApplied, navigate, workspaceId]);

  useEffect(() => {
    if (!messages) return;
    for (const m of messages) {
      const popup = (
        m as unknown as { guidedPopupDirective?: GuidedPopupDirectiveItem }
      ).guidedPopupDirective;
      if (popup?.status === "pending" && !handledPopupIdsRef.current.has(popup.id)) {
        handledPopupIdsRef.current.add(popup.id);
        void markGuidedPopupApplied({ messageId: m._id, directiveId: popup.id }).catch(() => {});
        if (popup.mode === "guided_tour") {
          void startOnboardingTour({ workspaceId }).catch(() => {});
          continue;
        }
        giaPopup?.openPopup({
          mode: popup.mode,
          title: popup.title,
          subtitle: popup.subtitle,
          initialPrompt: popup.initialPrompt,
          steps: popup.steps,
          workspaceId,
        });
      }
    }
  }, [messages, giaPopup, markGuidedPopupApplied, startOnboardingTour, workspaceId]);

  useEffect(() => {
    if (!onPendingCrmDirective || !messages) return;
    for (const m of messages) {
      const directive = (
        m as unknown as { crmFollowDirective?: CrmFollowDirectiveItem }
      ).crmFollowDirective;
      if (
        directive?.status === "pending" &&
        !handledDirectiveIdsRef.current.has(directive.id)
      ) {
        handledDirectiveIdsRef.current.add(directive.id);
        onPendingCrmDirective(directive, m._id);
      }
    }
  }, [messages, onPendingCrmDirective]);

  const routeExternalBuildPatchFallback = useCallback(
    (pushPayload: { pushId: string; patchJson: string; targetTab?: string }): boolean => {
      const targetTab = pushPayload.targetTab;
      if (!targetTab) return false;
      const routeInfo = CRM_STUDIO_BUILD_ROUTES[targetTab];
      if (!routeInfo || !bridge?.stagePendingBuildPatch) return false;

      let parsedPatch: Record<string, unknown> | null;
      try {
        parsedPatch = JSON.parse(pushPayload.patchJson) as Record<string, unknown>;
      } catch {
        parsedPatch = null;
      }

      const returnPath =
        targetTab === "crm-landing"
          ? resolveLandingDraftReturnPath(workspaceId, {
              pageId:
                typeof parsedPatch?._targetPageId === "string"
                  ? parsedPatch._targetPageId
                  : undefined,
              returnPath:
                typeof parsedPatch?._returnPath === "string"
                  ? parsedPatch._returnPath
                  : undefined,
              fallbackDraft: bridge.getActiveLandingDraft?.(workspaceId) ?? null,
            })
          : `/w/${workspaceId}/${routeInfo.hub}?tab=${routeInfo.tab}`;

      bridge.stagePendingBuildPatch(workspaceId, {
        pushId: pushPayload.pushId,
        targetTab,
        patchJson: pushPayload.patchJson,
        returnPath,
      });
      navigate(returnPath);
      return true;
    },
    [bridge, navigate, workspaceId],
  );

  useEffect(() => {
    if (!bridge || !messages) return;
    for (const m of messages) {
      const dp = (m as unknown as { directPush?: DirectPushField }).directPush;
      const pushText = dp?.content?.trim() || dp?.markdown?.trim();
      if (dp?.status === "pending" && pushText) {
        if (dp.kind === "build_patch") {
          const pushPayload = {
            pushId: dp.id ?? `room:${m._id}`,
            patchJson: pushText,
            targetTab: dp.targetTab,
          };
          const applied =
            bridge.applyBuildPatch(pushPayload) ||
            Boolean(onExternalBuildPatch?.(pushPayload)) ||
            routeExternalBuildPatchFallback(pushPayload);
          if (applied) {
            void markDirectPushApplied({ messageId: m._id, status: "applied" }).catch(() => {});
          } else if (!fallbackMarkedIdsRef.current.has(m._id)) {
            fallbackMarkedIdsRef.current.add(m._id);
            void markDirectPushApplied({ messageId: m._id, status: "fallback" }).catch(() => {
              fallbackMarkedIdsRef.current.delete(m._id);
            });
          }
          continue;
        }
        if (bridge.hasCenterPaneTarget()) {
          void bridge
            .pushToCenterPane({
              pushId: dp.id ?? `room:${m._id}`,
              markdown: pushText,
              title: dp.title,
              sourceLabel: m.senderName,
            })
            .then((applied) => {
              if (applied) {
                void markDirectPushApplied({ messageId: m._id, status: "applied" }).catch(() => {});
              }
            });
        } else if (!fallbackMarkedIdsRef.current.has(m._id)) {
          fallbackMarkedIdsRef.current.add(m._id);
          void markDirectPushApplied({ messageId: m._id, status: "fallback" }).catch(() => {
            fallbackMarkedIdsRef.current.delete(m._id);
          });
        }
      }
    }
  }, [
    bridge,
    messages,
    markDirectPushApplied,
    onExternalBuildPatch,
    routeExternalBuildPatchFallback,
  ]);

  const setCursorChatThread = agentCursor?.setChatThread;
  const cursorChatTitle = pageContext?.title?.trim() || roomName;
  useEffect(() => {
    if (!setCursorChatThread || !allowContinuation) return;
    setCursorChatThread(
      effectiveThreadId
        ? { workspaceId, roomId: feedRoomId, threadId: effectiveThreadId, title: cursorChatTitle }
        : null,
    );
    return () => setCursorChatThread(null);
  }, [setCursorChatThread, allowContinuation, workspaceId, feedRoomId, effectiveThreadId, cursorChatTitle]);

  const threadPlanKey = `${feedRoomId}:${effectiveThreadId ?? "main"}`;
  useEffect(() => {
    if (!messages) return;
    if (seededPlansKeyRef.current !== threadPlanKey) {
      seededPlansKeyRef.current = threadPlanKey;
      const initialSeen = new Set<string>();
      for (const m of messages) {
        const plan = m.uiActionPlan;
        if (!plan?.id) continue;
        // Never treat plans created during this live session as stale history.
        const isFromThisSession =
          typeof plan.createdAt === "number" && plan.createdAt >= sessionStartedAt - 5_000;
        if (!isFromThisSession) {
          initialSeen.add(plan.id);
        }
      }
      seenPlanIdsRef.current = initialSeen;
    }

    for (const m of messages) {
      const plan = m.uiActionPlan;
      if (!plan || seenPlanIdsRef.current.has(plan.id)) continue;

      const executedAt = (plan as { executedAt?: string }).executedAt;
      const alreadyStartedOrDone = Boolean(
        executedAt || plan.resolvedAt || plan.completedSteps !== undefined,
      );

      if (plan.status === "approved" && !alreadyStartedOrDone) {
        // Rooms are shared, so only execute plans requested from this exact tab/screen.
        if (
          actRef.current &&
          runCursorPlan &&
          plan.isMine === true &&
          plan.screenId === SCREEN_ID
        ) {
          seenPlanIdsRef.current.add(plan.id);
          void runCursorPlan({
            messageId: m._id,
            workspaceId,
            plan,
            getPageContext: getLatestPageContext,
            auto: true,
          });
        }
      } else if (
        plan.status === "completed" ||
        plan.status === "stopped" ||
        plan.status === "cancelled"
      ) {
        seenPlanIdsRef.current.add(plan.id);
      }
    }
  }, [messages, threadPlanKey, sessionStartedAt, runCursorPlan, workspaceId, getLatestPageContext]);

  const handleSend = async (
    payload: RoomComposerPayload,
    overrideThreadId?: Id<"projectThreads">,
    extraOpts?: {
      hiddenFromFeed?: boolean;
      skipAutoHighlight?: boolean;
      forceAct?: boolean;
      presetPrompt?: boolean;
    },
  ): Promise<boolean> => {
    setLocalGreeting(null);
    const parkedStart = parkedStartRef.current;
    parkedStartRef.current = "";
    const isPresetPrompt =
      extraOpts?.presetPrompt === true || (parkedStart !== "" && payload.text.trim().startsWith(parkedStart));
    try {
      let messageContent = payload.text;
      if (payload.referenceFile) {
        await addDoc({
          roomId: contextRoomId,
          title: payload.referenceFile.name,
          body: payload.referenceFile.content,
        });
        toast.success(`"${payload.referenceFile.name}" disimpan ke dokumen sumber`);
        const refTag = `[Attached reference saved to Source Docs: ${payload.referenceFile.name}]`;
        messageContent = messageContent ? `${messageContent}\n\n${refTag}` : refTag;
      }
      if (!messageContent && payload.imageDataUrl) {
        messageContent = "Tolong periksa gambar terlampir.";
      }
      const userEditedCanvas = onBeforeSend ? await onBeforeSend() : undefined;
      const boardStageId = detectActiveBoardStageId();
      const hasBoardStage = Boolean(boardStageId);
      const autoSnapshot = !payload.imageDataUrl
        ? await (boardStageId
            ? captureBoardSnapshot(boardStageId)
            : captureWorkspaceSnapshot("workspace-main-stage")
          ).catch(() => undefined)
        : undefined;
      const activeHighlight =
        !extraOpts?.hiddenFromFeed && !extraOpts?.skipAutoHighlight
          ? getActiveStageHighlight(boardStageId ?? undefined)
          : null;
      const basePageContext = resolveLivePageContext(pageContext, roomName, boardStageId);
      const mergedSelection = [payload.regionContext, basePageContext?.selection]
        .filter(Boolean)
        .join("\n\n");
      const resolvedPageContext = basePageContext
        ? {
            ...basePageContext,
            ...(mergedSelection ? { selection: mergedSelection.slice(0, 4000) } : {}),
          }
        : mergedSelection
          ? {
              url: typeof window !== "undefined" ? window.location.href : "",
              title: roomName,
              selection: mergedSelection.slice(0, 4000),
            }
          : undefined;
      consumeCachedStageSelection();
      const finalContent =
        activeHighlight && !messageContent.includes("[Quote from ")
          ? formatQuotesForMessage(
              [{ id: "hl", sourceLabel: activeHighlight.sourceLabel, text: activeHighlight.text }],
              messageContent,
            )
          : messageContent;
      const resolvedActiveThreadId = overrideThreadId ?? effectiveThreadId;
      const targetThreadId =
        resolvedActiveThreadId ?? ((await ensureFreshThread({ roomId: feedRoomId })) ?? undefined);
      if (targetThreadId && targetThreadId !== effectiveThreadId) {
        handleSelectFeedThread(targetThreadId);
      }
      let attachedAssetStorageId: Id<"_storage"> | undefined;
      let attachedAssetName: string | undefined;
      if (payload.imageFile) {
        try {
          const uploadUrl = await generateChatAssetUploadUrl({ roomId: contextRoomId });
          const uploadRes = await fetch(uploadUrl, {
            method: "POST",
            headers: { "Content-Type": payload.imageFile.type || "image/png" },
            body: payload.imageFile,
          });
          if (uploadRes.ok) {
            const uploaded = (await uploadRes.json().catch(() => null)) as { storageId?: Id<"_storage"> } | null;
            if (uploaded?.storageId) {
              attachedAssetStorageId = uploaded.storageId;
              attachedAssetName = payload.imageFile.name?.trim() || "uploaded-image.png";
            }
          }
        } catch {
          // Graceful fallback: inline vision screenshot still goes through cleanly.
        }
      }
      const uiSnapshot = collectWorkspaceUiSnapshot();
      const effectiveCanAct = extraOpts?.forceAct ?? canAct;
      const isPassive =
        Boolean(panelRef.current?.closest('[aria-hidden="true"]')) ||
        (Boolean(document.querySelector('[data-presentation-stage="true"]')) &&
          !panelRef.current?.closest('[data-presentation-stage="true"]'));
      const chainId = `chn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      lastChainIdRef.current = chainId;
      if (effectiveCanAct && !isPassive) {
        actGraceUntilRef.current = Date.now() + 2500;
        agentCursor?.beginActSession(cosName, "Membaca layar...");
      }
      const currentBuildTargetTab = bridge?.getBuildTargetTab();
      const storedLandingDraft = bridge?.getActiveLandingDraft?.(workspaceId) ?? null;
      const originatingLandingDraft =
        storedLandingDraft &&
        (currentBuildTargetTab === "crm-landing" || Boolean(activePinned))
          ? {
              ...(storedLandingDraft.pageId ? { pageId: storedLandingDraft.pageId } : {}),
              title: storedLandingDraft.title,
              slug: storedLandingDraft.slug,
              returnPath: storedLandingDraft.returnPath,
            }
          : undefined;
      setAwaitingReply(true);
      try {
        await send({
          roomId: feedRoomId,
          ...(!isMeeting ? { contextRoomId } : {}),
          threadId: targetThreadId,
          content: finalContent,
          pageContext: resolvedPageContext,
          uiSnapshot,
          activeCanvasItemId,
          userEditedCanvas: userEditedCanvas || undefined,
          imageDataUrl: payload.imageDataUrl || autoSnapshot,
          ...(attachedAssetStorageId
            ? {
                attachedAssetStorageId,
                ...(attachedAssetName ? { attachedAssetName } : {}),
              }
            : {}),
          canPushToCenterPane: bridge?.hasCenterPaneTarget() ?? false,
          buildTargetTab: currentBuildTargetTab,
          ...(originatingLandingDraft ? { originatingLandingDraft } : {}),
          hasPresentationBoard: hasBoardStage,
          canAct: effectiveCanAct,
          presetPrompt: isPresetPrompt,
          screenId: SCREEN_ID,
          chainId,
          reasoningMode: payload.reasoningMode,
          ...(extraOpts?.hiddenFromFeed ? { hiddenFromFeed: true } : {}),
        });
        if (effectiveCanAct && !isPassive) {
          actGraceUntilRef.current = Date.now() + 2500;
        }
      } finally {
        setAwaitingReply(false);
      }
      return true;
    } catch (error) {
      actGraceUntilRef.current = 0;
      agentCursor?.finishActSession();
      toast.error(getErrorMessage(error, "Pesan gagal dikirim"));
      return false;
    }
  };

  const handleNewChat = async (): Promise<Id<"projectThreads"> | undefined> => {
    if (isArchived || creatingThread) return undefined;
    setCreatingThread(true);
    try {
      const nextId = await createThread({ roomId: feedRoomId });
      handleSelectFeedThread(nextId);
      setShowThreads(false);
      return nextId;
    } catch (error) {
      toast.error(getErrorMessage(error, "Obrolan gagal dibuat"));
      return undefined;
    } finally {
      setCreatingThread(false);
    }
  };

  const handleClearChat = async (saveDecisions = false) => {
    if (clearingChat || savingMeetingDecisions || isArchived) return;
    setClearingChat(true);
    try {
      let savedCount = 0;
      if (saveDecisions && isMeeting) {
        setSavingMeetingDecisions(true);
        try {
          const res = await captureMeetingDecisions({ roomId: feedRoomId });
          savedCount = res.memoriesAdded;
        } finally {
          setSavingMeetingDecisions(false);
        }
      }
      await clearMessages({
        roomId: feedRoomId,
        threadId: effectiveThreadId ?? undefined,
        mainOnly: effectiveThreadId ? undefined : true,
      });
      setConfirmClearChat(false);
      if (saveDecisions && isMeeting) {
        toast.success(
          savedCount > 0
            ? `${savedCount} keputusan disimpan ke ingatan ruang rapat, lalu obrolan dikosongkan.`
            : "Obrolan dikosongkan. Tidak ada keputusan baru yang perlu disimpan.",
        );
      } else {
        toast.success("Obrolan dikosongkan");
      }
    } catch (error) {
      toast.error(getErrorMessage(error, "Obrolan gagal dikosongkan"));
    } finally {
      setClearingChat(false);
    }
  };

  const handleSendRef = useRef(handleSend);
  const handleNewChatRef = useRef(handleNewChat);
  useEffect(() => {
    handleSendRef.current = handleSend;
    handleNewChatRef.current = handleNewChat;
  });

  useEffect(() => {
    if (!isMeeting) return;
    const onTryPrompt = (event: Event) => {
      const custom = event as CustomEvent<{ prompt?: string }>;
      const prompt = custom.detail?.prompt?.trim();
      if (!prompt) return;
      const isPassive =
        Boolean(panelRef.current?.closest('[aria-hidden="true"]')) ||
        (Boolean(document.querySelector('[data-presentation-stage="true"]')) &&
          !panelRef.current?.closest('[data-presentation-stage="true"]'));
      if (isPassive) return;
      window.dispatchEvent(new CustomEvent("omni:ensure-meeting-canvas"));
      setCanAct(true);
      void handleSendRef.current({ text: prompt }, undefined, { forceAct: true, presetPrompt: true });
    };
    window.addEventListener("omni:onboarding-try-prompt", onTryPrompt);
    return () => window.removeEventListener("omni:onboarding-try-prompt", onTryPrompt);
  }, [isMeeting, setCanAct]);

  useEffect(() => {
    if (!focusComposerSignal) return;
    const id = window.requestAnimationFrame(() => {
      panelRef.current?.querySelector<HTMLTextAreaElement>("textarea")?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [focusComposerSignal]);

  const centerPaneReadyForPush = !bridge || bridge.canPushToCenterPane;

  useEffect(() => {
    if (!queuedPrompt) return;
    if (!roomId || participants.length === 0 || isArchived || creatingThread) return;
    if (queuedPrompt.localGreeting) {
      if (lastConsumedQueuedIdRef.current === queuedPrompt.id) return;
      lastConsumedQueuedIdRef.current = queuedPrompt.id;
      onQueuedPromptConsumed?.();
      queueMicrotask(() => setLocalGreeting(queuedPrompt.localGreeting ?? null));
      return;
    }
    if (queuedPrompt.autoSend === false) {
      if (lastConsumedQueuedIdRef.current === queuedPrompt.id) return;
      lastConsumedQueuedIdRef.current = queuedPrompt.id;
      onQueuedPromptConsumed?.();
      const parkOnly = async () => {
        if (queuedPrompt.startNewChat) {
          await handleNewChatRef.current();
        } else {
          await Promise.resolve();
        }
        parkedStartRef.current = queuedPrompt.text.trim().slice(0, 40);
        setParkedPrompt({ id: queuedPrompt.id, text: queuedPrompt.text });
      };
      void parkOnly();
      return;
    }
    if (messages === undefined || live.length > 0) return;
    if (
      queuedPrompt.waitForCanvasItemId &&
      (activeCanvasItemId !== queuedPrompt.waitForCanvasItemId || !centerPaneReadyForPush)
    ) {
      return;
    }
    if (lastConsumedQueuedIdRef.current === queuedPrompt.id) return;

    lastConsumedQueuedIdRef.current = queuedPrompt.id;
    onQueuedPromptConsumed?.();

    const runQueued = async () => {
      let targetThreadId: Id<"projectThreads"> | undefined;
      if (queuedPrompt.startNewChat) {
        targetThreadId = await handleNewChatRef.current();
      }
      await handleSendRef.current(
        {
          text: queuedPrompt.text,
          ...(queuedPrompt.imageDataUrl ? { imageDataUrl: queuedPrompt.imageDataUrl } : {}),
        },
        targetThreadId,
        {
          ...(queuedPrompt.hiddenFromFeed ? { hiddenFromFeed: true } : {}),
          skipAutoHighlight: true,
          presetPrompt: true,
        },
      );
    };
    void runQueued();
  }, [
    queuedPrompt,
    roomId,
    participants.length,
    isArchived,
    creatingThread,
    messages,
    live.length,
    activeCanvasItemId,
    centerPaneReadyForPush,
    onQueuedPromptConsumed,
  ]);

  const handlePinMemory = async (text: string) => {
    try {
      await addMemory({
        roomId: contextRoomId,
        text: summarizeForMemory(text),
        kind: "decision",
      });
      toast.success(`Disimpan ke ingatan ${roomName}`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Ingatan proyek gagal disimpan"));
    }
  };

  const chatTitle = activeThread?.title ?? "Obrolan baru";
  const isBusy = awaitingReply || live.length > 0 || Boolean(agentCursor?.isRunning);
  const isGroupRoom = isMeeting || participantUserIds.length > 1 || feedParticipants.length > 1;
  const primaryAgent = giaAgent ?? feedParticipants[0];
  const primaryAgentFirstName = primaryAgent?.name.trim().split(/\s+/)[0] || "AI";
  const composerPlaceholder = isGroupRoom
    ? "Tulis pesan, atau ketik @ untuk bertanya ke AI..."
    : `Tanya ${primaryAgentFirstName}...`;

  const handleToggleFacilitation = () => {
    const next = !facilitatorMode;
    void setFacilitatorMode({ roomId: contextRoomId, enabled: next })
      .then(() => {
        toast.success(
          next
            ? "Mode pemandu menyala. Kirim pesan kalau sudah siap mulai."
            : "Mode pemandu mati",
        );
      })
      .catch((err) =>
        toast.error(getErrorMessage(err, "Mode pemandu gagal diubah")),
      );
  };

  const handleStopAll = () => {
    if (lastChainIdRef.current) {
      agentCursor?.stopChain(lastChainIdRef.current);
    }
    agentCursor?.stopActivePlan();
    live.forEach((m) => void stop({ messageId: m._id }));
  };

  const pendingRuleCount = roomBrain?.pendingRuleProposals.length ?? 0;
  // activePlanProgress is keyed by room messageId (not plan.id).
  const activeCursorMessageId = Object.entries(agentCursor?.activePlanProgress ?? {}).find(
    ([, p]) => p.status === "running",
  )?.[0];
  const visibleMessages = filterActClutterMessages(messages ?? [], {
    activeCursorMessageId,
  });

  // Auto-compact long uncompacted segments (>= 20 msgs) once the AI isn't actively streaming.
  const uncompactedMsgs = visibleMessages.filter(
    (m) => !m.compactedGroupId && m.messageKind !== "compact_summary",
  );
  const currentContextLabel = pageContext?.title?.trim() || roomName;

  // Split around the latest compact boundary so older real messages remain scrollable above
  // while the fresh section / opening agent message sits cleanly at the top of the viewport.
  let lastCompactIdx = -1;
  for (let i = visibleMessages.length - 1; i >= 0; i -= 1) {
    if (visibleMessages[i]?.messageKind === "compact_summary") {
      lastCompactIdx = i;
      break;
    }
  }
  const earlierMessages = lastCompactIdx >= 0 ? visibleMessages.slice(0, lastCompactIdx + 1) : [];
  const activeMessages =
    lastCompactIdx >= 0 ? visibleMessages.slice(lastCompactIdx + 1) : visibleMessages;
  const hasEarlierMessages = earlierMessages.some((m) => m.messageKind !== "compact_summary");
  const lastCompactId = lastCompactIdx >= 0 ? visibleMessages[lastCompactIdx]?._id : undefined;
  const activeSegmentHasUserMsg = activeMessages.some((m) => m.senderType === "user");
  const firstActiveMessage = activeMessages[0];
  const firstActiveMessageId = firstActiveMessage?._id;
  const isFreshOpeningView =
    !activeSegmentHasUserMsg &&
    (hasEarlierMessages || firstActiveMessage?.senderType === "agent");
  const freshSectionMinHeight =
    hasEarlierMessages && scrollViewportHeight > 0
      ? zoom === 100
        ? scrollViewportHeight
        : Math.ceil(scrollViewportHeight / (zoom / 100))
      : undefined;

  const messagesLoaded = messages !== undefined;
  useEffect(() => {
    if (!messagesLoaded) return;
    if (!isFreshOpeningView) {
      lastTopAnchorKeyRef.current = null;
      return;
    }
    if (hasEarlierMessages && scrollViewportHeight <= 0) return;
    const threadKey = effectiveThreadId ?? "main";
    const anchorKey = `${threadKey}|${lastCompactId ?? "none"}|${firstActiveMessageId ?? "empty"}`;
    if (lastTopAnchorKeyRef.current === anchorKey) return;
    const isThreadSwitch = lastScrollThreadIdRef.current !== threadKey;
    const behavior: ScrollBehavior = isThreadSwitch ? "auto" : "smooth";
    const frame = requestAnimationFrame(() => {
      const container = messagesScrollRef.current;
      const anchor = freshStartRef.current;
      if (!container || !anchor || container.clientHeight <= 0) return;
      const containerRect = container.getBoundingClientRect();
      const anchorRect = anchor.getBoundingClientRect();
      const targetTop = Math.max(0, container.scrollTop + (anchorRect.top - containerRect.top));
      container.scrollTo({ top: targetTop, behavior });
      lastTopAnchorKeyRef.current = anchorKey;
      lastScrollThreadIdRef.current = threadKey;
    });
    return () => cancelAnimationFrame(frame);
  }, [
    messagesLoaded,
    effectiveThreadId,
    isFreshOpeningView,
    hasEarlierMessages,
    scrollViewportHeight,
    lastCompactId,
    firstActiveMessageId,
  ]);

  const hasFirstVisitGreeting = Boolean(firstVisitGreeting);
  useEffect(() => {
    if (!messagesLoaded || isFreshOpeningView) return;
    lastScrollThreadIdRef.current = effectiveThreadId ?? "main";
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [
    messagesLoaded,
    isFreshOpeningView,
    effectiveThreadId,
    messages?.length,
    last?.content,
    last?.status,
    lastHasOnboardingStepCard,
    hasFirstVisitGreeting,
  ]);

  // Smart Auto-Compact ("clean desk, full notebook"): when switching sub-pages inside
  // the same Major Area (e.g. Inbox -> Pipeline, Overview -> Campaigns), fold the earlier
  // real conversation (only if >= 1 user message) into a collapsible summary divider.
  useEffect(() => {
    if (isMeeting || activePinned || !majorAreaKey || !effectiveThreadId || isBusy) return;
    if (messages === undefined) return;
    const prev = lastContextSubjectRef.current;
    lastContextSubjectRef.current = { threadId: effectiveThreadId, label: currentContextLabel };
    if (!prev || prev.threadId !== effectiveThreadId || prev.label === currentContextLabel) return;
    const hasRealUserChat = uncompactedMsgs.some((m) => m.senderType === "user");
    if (!hasRealUserChat) return;
    void compactThreadSegment({
      threadId: effectiveThreadId,
      label: prev.label,
    }).catch(() => {});
  }, [
    isMeeting,
    activePinned,
    majorAreaKey,
    effectiveThreadId,
    isBusy,
    messages,
    currentContextLabel,
    uncompactedMsgs,
    compactThreadSegment,
  ]);

  const autoCompactRef = useRef<string | null>(null);
  useEffect(() => {
    if (isMeeting || isBusy || !effectiveThreadId) return;
    if (uncompactedMsgs.length < AUTO_COMPACT_THRESHOLD) return;
    if (!uncompactedMsgs.some((m) => m.senderType === "user")) return;
    const guardKey = `${effectiveThreadId}:${uncompactedMsgs.length}`;
    if (autoCompactRef.current === guardKey) return;
    autoCompactRef.current = guardKey;
    void compactThreadSegment({
      threadId: effectiveThreadId,
      label: pageContext?.title?.trim() || activeThread?.title || roomName,
    }).catch(() => {
      autoCompactRef.current = null;
    });
  }, [
    isMeeting,
    isBusy,
    effectiveThreadId,
    uncompactedMsgs,
    compactThreadSegment,
    pageContext?.title,
    activeThread?.title,
    roomName,
  ]);

  const handleTogglePinThread = async () => {
    if (!allowContinuation || !rightPane) return;
    if (isCurrentThreadPinned && activePinned) {
      const prevId = activePinned.threadId;
      const wasInDifferentRoom = activePinned.roomId !== contextRoomId;
      rightPane.releaseContinuedThread?.();
      try {
        await setThreadFollowAcrossPages({ threadId: prevId, follow: false });
      } catch (err) {
        toast.error(getErrorMessage(err, "Sematan obrolan gagal dilepas"));
      }
      if (wasInDifferentRoom) {
        const currentAreaThread = majorAreaKey
          ? rightPane.getAreaThreadId?.(workspaceId, majorAreaKey)
          : undefined;
        onSelectThread(currentAreaThread);
      }
      toast.success("Obrolan ini tetap di halaman ini.");
      return;
    }

    if (!rightPane.setPinnedFollowThread) return;
    try {
      const targetThreadId =
        effectiveThreadId ?? ((await ensureFreshThread({ roomId: feedRoomId })) ?? undefined);
      if (!targetThreadId) {
        toast.info("Kirim pesan dulu sebelum menyematkan obrolan ini.");
        return;
      }
      const route =
        typeof window !== "undefined"
          ? `${window.location.pathname}${window.location.search}`
          : `/w/${workspaceId}`;
      rightPane.setPinnedFollowThread({
        workspaceId,
        roomId: feedRoomId,
        threadId: targetThreadId,
        title: activeThread?.title || currentContextLabel,
        route,
        source: "manual",
      });
      setCanAct(true);
      await setThreadFollowAcrossPages({ threadId: targetThreadId, follow: true });
      toast.success("Obrolan ini akan ikut ke setiap halaman.");
    } catch (err) {
      toast.error(getErrorMessage(err, "Obrolan gagal disematkan"));
    }
  };

  const handleManualCompact = async () => {
    if (!effectiveThreadId) return;
    try {
      const res = await compactThreadSegment({
        threadId: effectiveThreadId,
        label: pageContext?.title?.trim() || activeThread?.title || roomName,
      });
      if (res.compacted) {
        toast.success("Layar dibersihkan. Pesan sebelumnya ada di atas.");
        setShowThreads(false);
      } else {
        toast.info("Belum ada yang perlu dibersihkan. Kirim pesan dulu.");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Layar obrolan gagal dibersihkan"));
    }
  };
  let latestStepCardMessageId: Id<"roomMessages"> | undefined;
  for (let i = visibleMessages.length - 1; i >= 0; i -= 1) {
    if (visibleMessages[i]?.onboardingStepCard) {
      latestStepCardMessageId = visibleMessages[i]!._id;
      break;
    }
  }
  let latestCreationCardMessageId: Id<"roomMessages"> | undefined;
  for (let i = visibleMessages.length - 1; i >= 0; i -= 1) {
    if (visibleMessages[i]?.agentCreationCard) {
      latestCreationCardMessageId = visibleMessages[i]!._id;
      break;
    }
  }
  const liveActStatus = deriveLiveActStatus({
    messages,
    isCursorRunning: agentCursor?.isRunning,
    cursorAgentName: agentCursor?.cursorState.agentName,
    cursorThought: agentCursor?.cursorState.thought,
  });

  const hasPendingApprovedPlan = Boolean(
    canAct &&
      messages?.some((m) => {
        const plan = m.uiActionPlan;
        if (!plan || plan.status !== "approved") return false;
        if ((plan as { executedAt?: string }).executedAt || plan.resolvedAt) return false;
        // Only treat plans on still-streaming runs as pending so an old unexecuted plan on a
        // completed message never locks the Act spotlight on screen indefinitely.
        return m.status === "pending" || m.status === "streaming";
      }),
  );
  const beginActSession = agentCursor?.beginActSession;
  const focusStageTarget = agentCursor?.focusStageTarget;
  const finishActSession = agentCursor?.finishActSession;
  const cursorPhase = agentCursor?.cursorState.phase;
  const cursorVisible = agentCursor?.cursorState.visible;
  const cursorSticky = Boolean(agentCursor?.cursorState.stickySpotlight);
  const cursorRunning = Boolean(agentCursor?.isRunning);
  const liveProgressText = live.length > 0 ? liveActStatus?.label?.trim() : undefined;
  const liveAgentName = live.length > 0 ? liveActStatus?.agentName || live[0]?.senderName : undefined;
  const boardPulseUntilRef = useRef(0);
  const actGraceUntilRef = useRef(0);

  const isPanelShadowedByPresentation = () =>
    Boolean(panelRef.current?.closest('[aria-hidden="true"]')) ||
    (Boolean(document.querySelector('[data-presentation-stage="true"]')) &&
      !panelRef.current?.closest('[data-presentation-stage="true"]'));

  // Keep the emerald Act session & live tool pill active across streaming turns
  useEffect(() => {
    if (!canAct || cursorRunning || live.length === 0) return;
    if (isPanelShadowedByPresentation()) return;
    beginActSession?.(liveAgentName || cosName, liveProgressText || "Berpikir...");
  }, [canAct, cursorRunning, live.length, liveProgressText, liveAgentName, cosName, beginActSession]);

  // Glide the emerald Act cursor directly onto any board block updated by backend tools during an Act session
  useEffect(() => {
    if (!canAct || !cursorVisible || cursorRunning || !focusStageTarget) return;
    if (isPanelShadowedByPresentation()) return;
    const stageEl =
      document.querySelector<HTMLElement>('[data-presentation-viewport="true"]') ??
      document.getElementById("project-board-stage") ??
      document.getElementById("meeting-board-stage");
    if (!stageEl || typeof MutationObserver === "undefined") return;

    let lastFocusedBlockId: string | null = null;
    const observer = new MutationObserver((mutations) => {
      if (live.length === 0 && !cursorVisible) return;
      for (const m of mutations) {
        const el =
          m.target instanceof Element ? m.target : (m.target.parentElement ?? null);
        const blockCard = el?.closest<HTMLElement>("[data-board-block]");
        if (!blockCard || !blockCard.id) continue;
        if (lastFocusedBlockId === blockCard.id && Date.now() < boardPulseUntilRef.current) {
          continue;
        }
        lastFocusedBlockId = blockCard.id;
        boardPulseUntilRef.current = Date.now() + 900;
        const title = blockCard.getAttribute("data-quote-source") || "Board block";
        void focusStageTarget({
          selector: `#${CSS.escape(blockCard.id)}`,
          title,
          thought: `Updated ${title}`,
          pulseClick: true,
        });
        break;
      }
    });
    observer.observe(stageEl, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    return () => observer.disconnect();
  }, [canAct, cursorVisible, cursorRunning, live.length, focusStageTarget]);

  useEffect(() => {
    if (isPanelShadowedByPresentation()) return;
    if (
      !cursorVisible ||
      cursorSticky ||
      cursorRunning ||
      awaitingReply ||
      hasPendingApprovedPlan ||
      live.length > 0
    ) {
      return;
    }
    if (cursorPhase === "thinking" || cursorPhase === "acting") {
      const remainingGrace = Math.max(0, actGraceUntilRef.current - Date.now());
      const remainingPulse = Math.max(0, boardPulseUntilRef.current - Date.now());
      const delayMs = Math.max(remainingGrace, remainingPulse > 0 ? remainingPulse + 250 : 480);
      const timer = window.setTimeout(() => {
        finishActSession?.();
      }, delayMs);
      return () => window.clearTimeout(timer);
    }
  }, [
    cursorVisible,
    cursorSticky,
    cursorRunning,
    cursorPhase,
    awaitingReply,
    hasPendingApprovedPlan,
    live.length,
    finishActSession,
  ]);

  return (
    <div ref={panelRef} data-right-pane className="@container/chat flex h-full min-h-0 flex-col bg-sidebar">
      <div className="flex shrink-0 flex-col">
        <header className="flex h-12 min-w-0 shrink-0 items-center justify-between gap-2 border-b px-3">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <button
              type="button"
              aria-expanded={showThreads}
              aria-label="Buka daftar obrolan"
              title={chatTitle}
              onClick={() => setShowThreads((v) => !v)}
              className="flex min-w-0 shrink cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1.5 text-left transition-colors hover:bg-accent/60"
            >
              <span className="min-w-0 truncate text-[13px] font-semibold text-foreground">{chatTitle}</span>
              {activeThreadCount > 1 && (
                <span className="shrink-0 text-[11px] font-medium text-muted-foreground tabular-nums">
                  {activeThreadCount}
                </span>
              )}
              <ChevronDown
                className={cn(
                  "size-3.5 shrink-0 text-muted-foreground transition-transform",
                  showThreads && "rotate-180",
                )}
              />
            </button>

            {(() => {
              const followButtonActive = allowContinuation ? isCurrentThreadPinned : canAct;
              const followTooltip = allowContinuation
                ? isCurrentThreadPinned
                  ? activePinned?.source === "auto"
                    ? `Obrolan "${activePinned.label || activePinned.title}" ikut ke setiap halaman. Klik untuk melepas.`
                    : "Obrolan ini ikut ke setiap halaman. Klik untuk melepas."
                  : "Obrolan ini hanya di halaman ini. Klik supaya ikut ke setiap halaman."
                : canAct
                  ? "AI boleh bertindak di layar. Klik untuk menjeda."
                  : "AI hanya memberi saran. Klik untuk mengizinkannya bertindak di layar.";
              return (
                <Button
                  type="button"
                  size="sm"
                  data-omni-act-button
                  variant={followButtonActive ? "secondary" : "ghost"}
                  onClick={() => {
                    if (allowContinuation) {
                      void handleTogglePinThread();
                    } else {
                      toggleAct();
                    }
                  }}
                  aria-pressed={followButtonActive}
                  aria-label={followTooltip}
                  title={followTooltip}
                  className={cn(
                    "h-6.5 shrink-0 cursor-pointer gap-1 rounded-full px-2",
                    followButtonActive
                      ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                      : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                  )}
                >
                  {followButtonActive && (
                    <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />
                  )}
                  <Navigation className="size-3" />
                </Button>
              );
            })()}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {zoom !== 100 && (
              <button
                type="button"
                onClick={resetZoom}
                title="Klik untuk mengembalikan ukuran teks ke 100%"
                aria-label={`Ukuran teks obrolan ${zoom}%`}
                className="inline-flex h-6 shrink-0 cursor-pointer items-center rounded-full border border-primary/40 bg-primary/10 px-1.5 font-mono text-[10px] font-medium text-primary transition hover:bg-primary/15"
              >
                {zoom}%
              </button>
            )}

            {isBusy && (isArchived || isThreadArchived) && (
              <Button
                type="button"
                size="sm"
                variant="destructive"
                onClick={handleStopAll}
                aria-label="Hentikan AI"
                title="Hentikan AI yang sedang bekerja"
                className="h-6 shrink-0 cursor-pointer gap-1 rounded-full px-2 text-[11px]"
              >
                <Square className="size-3 fill-current" />
                <span>Hentikan</span>
              </Button>
            )}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Pilihan lain"
                  title="Pilihan lain"
                  className="relative size-7 shrink-0 cursor-pointer rounded-full text-muted-foreground hover:text-foreground"
                >
                  <MoreHorizontal className="size-4" />
                  {pendingRuleCount > 0 ? (
                    <span
                      aria-label={`${pendingRuleCount} aturan menunggu`}
                      className="absolute top-1 right-1 size-1.5 rounded-full bg-amber-500"
                    />
                  ) : !isArchived && facilitatorMode ? (
                    <span
                      aria-label="Mode pemandu menyala"
                      className="absolute top-1 right-1 size-1.5 rounded-full bg-primary"
                    />
                  ) : null}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                {!isArchived && (
                  <DropdownMenuItem
                    className="cursor-pointer"
                    onSelect={handleToggleFacilitation}
                  >
                    <Sparkles className={cn("size-3.5", facilitatorMode && "text-primary")} />
                    <span className="flex-1">Mode pemandu</span>
                    <span className="text-[10px] font-medium text-muted-foreground">
                      {facilitatorMode ? "Menyala" : "Mati"}
                    </span>
                  </DropdownMenuItem>
                )}
                {!isArchived && facilitatorMode && (
                  <DropdownMenuItem
                    className="cursor-pointer"
                    onSelect={() => setFacilitatorQrOpen(true)}
                  >
                    <QrCode className="size-3.5 text-primary" />
                    <span>QR untuk ponsel pemandu</span>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem
                  data-testid="brain-drawer-trigger"
                  className="cursor-pointer"
                  onSelect={() => {
                    setBrainTab("rules");
                    setBrainOpen(true);
                  }}
                >
                  <Brain className="size-3.5 text-primary" />
                  <span className="flex-1">Ingatan dan catatan</span>
                  {pendingRuleCount > 0 && (
                    <span className="inline-flex min-w-4 items-center justify-center rounded-full bg-amber-500/20 px-1.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                      {pendingRuleCount}
                    </span>
                  )}
                </DropdownMenuItem>
                {effectiveThreadId && (
                  <DropdownMenuItem
                    className="cursor-pointer"
                    onSelect={() => void handleManualCompact()}
                  >
                    <RefreshCw className="size-3.5" />
                    <span>Bersihkan layar</span>
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  className="cursor-pointer"
                  disabled={clearingChat || isArchived || (messages?.length ?? 0) === 0}
                  onSelect={() => setConfirmClearChat(true)}
                >
                  <Eraser className="size-3.5" />
                  <span>Kosongkan obrolan</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {rightPane && rightPane.open && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                // Below 1024 px the sheet already puts its own close button in this spot.
                className="size-7 shrink-0 cursor-pointer rounded-full text-muted-foreground hover:text-foreground max-lg:invisible"
                aria-label={`Tutup obrolan ${cosName}`}
                title={`Tutup obrolan ${cosName}`}
                onClick={() => rightPane.setOpen(false)}
              >
                <PanelRightClose className="size-3.5" />
              </Button>
            )}
          </div>
        </header>

        <div
          data-testid="active-context-pill"
          className="flex h-11 min-h-11 min-w-0 shrink-0 items-center justify-between gap-2 border-b bg-muted/15 px-3"
        >
          <div
            title={pageContext?.title?.trim() || roomName}
            className="flex min-w-0 flex-1 items-center gap-1.5 pl-1.5 text-[11px] text-muted-foreground"
          >
            {isIsolatedClient ? (
              <Lock className="size-3 shrink-0 text-amber-500" />
            ) : (
              <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden />
            )}
            <span className="truncate">Halaman: {pageContext?.title?.trim() || roomName}</span>
          </div>

          <div className="flex shrink-0 items-center">
            {directory && (
              <div
                className={cn(
                  "shrink-0",
                  "[&_[data-onboarding-invite]]:shrink-0 [&_[data-onboarding-invite]]:gap-1.5 [&_[data-onboarding-invite]]:px-1.5",
                  "[&_[data-onboarding-invite]>span:first-child]:gap-1 [&_[data-onboarding-invite]>span:first-child>*]:mx-0 [&_[data-onboarding-invite]>span:first-child>*]:shrink-0 [&_[data-onboarding-invite]>span:first-child>*]:ring-0",
                  "[&_[data-onboarding-invite]>span:first-child>*:nth-child(n+3)]:hidden @[360px]/chat:[&_[data-onboarding-invite]>span:first-child>*:nth-child(n+3)]:inline-flex",
                )}
              >
                <ParticipantBadgesBar
                  variant="stack"
                  humans={directory.humans}
                  agents={directory.agents}
                  invitedUserIds={
                    participantUserIds.length > 0
                      ? participantUserIds
                      : user?.id
                        ? [user.id]
                        : []
                  }
                  invitedAgentIds={feedParticipants.map((p) => p._id)}
                  currentUserId={user?.id}
                  currentPresenter={currentPresenter}
                  onToggleFloor={(takeFloor) =>
                    void setCurrentPresenter({ roomId: contextRoomId, takeFloor })
                  }
                  onMentionAgent={(name) => insertMentionRef.current?.(name)}
                  onInviteUser={(userId) =>
                    void inviteParticipant({
                      roomId: contextRoomId,
                      participantType: "user",
                      userId,
                    })
                  }
                  onInviteAgent={(agentId) =>
                    void inviteParticipant({
                      roomId: contextRoomId,
                      participantType: "agent",
                      agentId,
                    })
                  }
                  onDismissUser={(userId) =>
                    void dismissParticipant({
                      roomId: contextRoomId,
                      participantType: "user",
                      userId,
                    })
                  }
                  onDismissAgent={(agentId) =>
                    void dismissParticipant({
                      roomId: contextRoomId,
                      participantType: "agent",
                      agentId,
                    })
                  }
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {showThreads && (
        <div className="max-h-72 shrink-0 overflow-y-auto border-b bg-background/80">
          {!isMeeting && (
            <div className="flex items-center justify-between border-b px-2.5 py-1.5">
              <div className="inline-flex rounded-md border bg-muted/40 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setThreadsScope("all")}
                  className={cn(
                    "cursor-pointer rounded px-2 py-0.5 font-medium transition",
                    threadsScope === "all"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Semua
                </button>
                <button
                  type="button"
                  onClick={() => setThreadsScope("room")}
                  className={cn(
                    "cursor-pointer rounded px-2 py-0.5 font-medium transition",
                    threadsScope === "room"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Ruang ini
                </button>
              </div>
              <div className="flex items-center gap-2">
                {effectiveThreadId && (
                  <button
                    type="button"
                    onClick={() => void handleManualCompact()}
                    className="cursor-pointer rounded px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
                  >
                    Bersihkan layar
                  </button>
                )}
                {threadsScope === "room" && (
                  <button
                    type="button"
                    onClick={() => {
                      setBrainTab("history");
                      setBrainOpen(true);
                      setShowThreads(false);
                    }}
                    className="cursor-pointer text-[11px] font-medium text-primary hover:underline"
                  >
                    Riwayat lengkap
                  </button>
                )}
              </div>
            </div>
          )}
          {isMeeting || threadsScope === "all" ? (
            <ProjectThreadList
              roomId={feedRoomId}
              activeThreadId={effectiveThreadId}
              onSelectThread={(nextId) => {
                handleSelectFeedThread(nextId);
                setShowThreads(false);
              }}
              onCreateFreshThread={
                majorAreaKey
                  ? async () =>
                      await startFreshMajorThread({
                        roomId: feedRoomId,
                        areaKey: majorAreaKey,
                        currentThreadId: effectiveThreadId,
                      })
                  : undefined
              }
              archivedProject={isArchived}
              compact
            />
          ) : (
            <div className="space-y-1.5 p-2.5">
              {!roomAuditMessages ? (
                <Skeleton className="h-12 w-full" />
              ) : roomAuditMessages.length === 0 ? (
                <p className="py-3 text-center text-[11px] text-muted-foreground">
                  No messages recorded specifically in {roomName} yet.
                </p>
              ) : (
                roomAuditMessages.slice(0, 12).map((item) => (
                  <div
                    key={item._id}
                    className="rounded-md border bg-card px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">{item.senderName}</span>
                      <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                        <Clock className="size-2.5" />
                        {new Date(item.createdAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="line-clamp-2 text-muted-foreground">{item.content}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      <div className="relative min-h-0 flex-1">
        <div
          ref={messagesScrollRef}
          onScroll={syncTopFade}
          className="h-full overflow-y-auto"
        >
        {messages === undefined ? (
          <div className="space-y-4 p-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : visibleMessages.length === 0 && liveActStatus ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 px-4 py-8 text-center">
            <p className="text-xs text-muted-foreground">
              {liveActStatus.agentName ?? "AI"} sedang mengerjakan permintaan Anda...
            </p>
          </div>
        ) : visibleMessages.length === 0 && firstVisitGreeting ? (
          <div
            aria-live="polite"
            className="p-4"
            style={zoom === 100 ? undefined : { zoom: zoom / 100 }}
          >
            {firstVisitGreeting}
          </div>
        ) : visibleMessages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-4 py-8 text-center">
            <div className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
              <FolderKanban className="size-5" />
            </div>
            <div className="space-y-1">
              <p className="font-serif text-lg font-semibold">
                {isApp && giaAgent
                  ? `Tanya ${primaryAgentFirstName}`
                  : `Obrolan ${(majorAreaKey && MAJOR_AREA_LABELS[majorAreaKey]) || roomName}`}
              </p>
              <p className="text-xs text-muted-foreground">
                {isMeeting
                  ? "Obrolan, dokumen, dan ingatan rapat ini dipakai bersama. Ketik @ untuk memanggil AI."
                  : isApp
                    ? "Tulis pertanyaan tentang halaman yang sedang Anda buka. Obrolan ini juga terlihat oleh tim Anda."
                    : "Obrolan, dokumen, dan ingatan proyek ini dipakai bersama tim. Ketik @ untuk memanggil AI."}
              </p>
            </div>
          </div>
        ) : (
          <div aria-live="polite" style={zoom === 100 ? undefined : { zoom: zoom / 100 }}>
            {hasEarlierMessages && (
              <div className="space-y-4 px-4 pt-4">
                {(() => {
                  let sawRealBefore = false;
                  let prevWasBoundary = false;
                  let prevRealMessage: (typeof earlierMessages)[number] | null = null;
                  return earlierMessages.map((m) => {
                    if (m.messageKind === "compact_summary") {
                      if (!sawRealBefore || prevWasBoundary) return null;
                      prevWasBoundary = true;
                      return (
                        <div
                          key={m._id}
                          className="h-px w-full bg-border/60"
                          aria-hidden="true"
                          data-testid="compact-boundary-line"
                        />
                      );
                    }
                    const currScopeId = m.contextRoomId ?? feedRoomId;
                    const prevScopeId = prevRealMessage
                      ? (prevRealMessage.contextRoomId ?? feedRoomId)
                      : currScopeId;
                    const currScopeName = m.contextRoomName;
                    const showRoomDivider =
                      !isMeeting &&
                      Boolean(currScopeName) &&
                      !prevWasBoundary &&
                      prevRealMessage !== null &&
                      currScopeId !== prevScopeId;
                    sawRealBefore = true;
                    prevWasBoundary = false;
                    prevRealMessage = m;
                    return (
                      <div key={m._id} className="space-y-2">
                        {showRoomDivider && (
                          <div className="my-2 flex items-center gap-2 text-[10px] text-muted-foreground/80">
                            <div className="h-px flex-1 bg-border/60" />
                            <span className="shrink-0 rounded-full border border-border/60 bg-background/70 px-2 py-0.5 font-medium">
                              Pindah ke {currScopeName}
                            </span>
                            <div className="h-px flex-1 bg-border/60" />
                          </div>
                        )}
                        <RoomMessage
                          message={m}
                          workspaceId={workspaceId}
                          roomId={roomId}
                          threadId={activeThreadId ?? undefined}
                          names={names}
                          currentUserId={user?.id}
                          currentUserNameFallback={user?.profile.name || undefined}
                          isGroupRoom={isGroupRoom}
                          isLatest={false}
                          isLatestStepCard={m._id === latestStepCardMessageId}
                          isLatestCreationCard={m._id === latestCreationCardMessageId}
                          onPinMemory={isArchived ? undefined : handlePinMemory}
                          onJumpToCrmDirective={onJumpToCrmDirective}
                          onExternalBuildPatch={onExternalBuildPatch}
                          getPageContext={getLatestPageContext}
                          disableOptions={isBusy}
                          typewriterReveal={false}
                        />
                      </div>
                    );
                  });
                })()}
              </div>
            )}
            <div
              ref={freshStartRef}
              className="space-y-4 p-4"
              style={freshSectionMinHeight ? { minHeight: freshSectionMinHeight } : undefined}
            >
              {activeMessages.map((m, idx) => {
                const isLatestMessage = idx === activeMessages.length - 1;
                const prev = idx > 0 ? activeMessages[idx - 1] : null;
                const currScopeId = m.contextRoomId ?? feedRoomId;
                const prevScopeId = prev ? (prev.contextRoomId ?? feedRoomId) : currScopeId;
                const currScopeName = m.contextRoomName;
                const showRoomDivider =
                  !isMeeting &&
                  Boolean(currScopeName) &&
                  idx > 0 &&
                  currScopeId !== prevScopeId;
                return (
                  <div key={m._id} className="space-y-2">
                    {showRoomDivider && (
                      <div className="my-2 flex items-center gap-2 text-[10px] text-muted-foreground/80">
                        <div className="h-px flex-1 bg-border/60" />
                        <span className="shrink-0 rounded-full border border-border/60 bg-background/70 px-2 py-0.5 font-medium">
                          Pindah ke {currScopeName}
                        </span>
                        <div className="h-px flex-1 bg-border/60" />
                      </div>
                    )}
                    <RoomMessage
                      message={m}
                      workspaceId={workspaceId}
                      roomId={roomId}
                      threadId={activeThreadId ?? undefined}
                      names={names}
                      currentUserId={user?.id}
                      currentUserNameFallback={user?.profile.name || undefined}
                      isGroupRoom={isGroupRoom}
                      isLatest={isLatestMessage}
                      isLatestStepCard={m._id === latestStepCardMessageId}
                      isLatestCreationCard={m._id === latestCreationCardMessageId}
                      onPinMemory={isArchived ? undefined : handlePinMemory}
                      onJumpToCrmDirective={onJumpToCrmDirective}
                      onExternalBuildPatch={onExternalBuildPatch}
                      getPageContext={getLatestPageContext}
                      onSelectOption={
                        !isArchived && isLatestMessage
                          ? (optText) => void handleSend({ text: optText })
                          : undefined
                      }
                      onTypeOwnOption={
                        !isArchived && isLatestMessage
                          ? () => {
                              panelRef.current?.querySelector("textarea")?.focus();
                            }
                          : undefined
                      }
                      disableOptions={isBusy}
                      typewriterReveal={Boolean(
                        animateFirstWelcome &&
                          !hasEarlierMessages &&
                          idx === 0 &&
                          activeMessages.length === 1 &&
                          m.senderType === "agent",
                      )}
                    />
                  </div>
                );
              })}
              {firstVisitGreeting && !isBusy && (
                <div className="space-y-3">
                  {activeMessages.length > 0 && (
                    <div className="h-px w-full bg-border/60" aria-hidden="true" />
                  )}
                  {firstVisitGreeting}
                </div>
              )}
              <div ref={endRef} />
            </div>
          </div>
        )}
        </div>
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-x-0 top-0 z-10 h-7 bg-gradient-to-b from-sidebar via-sidebar/75 to-transparent transition-opacity duration-200",
            showTopFade ? "opacity-100" : "opacity-0",
          )}
        />
      </div>

      <div className="min-h-[6.375rem] shrink-0 space-y-2 border-t border-sidebar-border/60 px-3 pt-2 pb-3">
        {localGreeting && (
          <div className="flex items-start justify-between gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-foreground">
            <div className="flex min-w-0 items-start gap-2">
              <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" />
              <p className="leading-snug">{localGreeting}</p>
            </div>
            <button
              type="button"
              onClick={() => setLocalGreeting(null)}
              aria-label="Tutup sapaan"
              className="shrink-0 cursor-pointer rounded p-0.5 text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
            >
              <X className="size-3" />
            </button>
          </div>
        )}
        {liveActStatus && !cursorVisible && (
          <ActLiveStatusStrip
            agentName={liveActStatus.agentName}
            label={liveActStatus.label}
            onStop={handleStopAll}
          />
        )}
        {isArchived ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2.5 text-xs">
            <span className="text-muted-foreground">
              Proyek ini diarsipkan. Obrolan, dokumen, dan ingatannya hanya bisa dibaca.
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={archiving}
              onClick={onToggleArchive}
              className="h-7 cursor-pointer text-xs"
            >
              <ArchiveRestore className="size-3.5" /> Pulihkan
            </Button>
          </div>
        ) : isThreadArchived && activeThread ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2.5 text-xs">
            <span className="text-muted-foreground">
              Obrolan ini diarsipkan. Pulihkan untuk melanjutkan.
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void setThreadArchived({ threadId: activeThread._id, archived: false })}
              className="h-7 cursor-pointer text-xs"
            >
              <ArchiveRestore className="size-3.5" /> Pulihkan obrolan
            </Button>
          </div>
        ) : (
          <RoomComposer
            workspaceId={workspaceId}
            draftKey={`omni:draft:${feedRoomId}:${effectiveThreadId ?? "main"}`}
            participants={feedParticipants}
            busy={isBusy}
            onSend={handleSend}
            onStop={handleStopAll}
            placeholder={composerPlaceholder}
            hideDefaultMentionBar={true}
            insertMentionRef={insertMentionRef}
            parkedPrompt={parkedPrompt}
            onParkedPromptConsumed={() => setParkedPrompt(null)}
            toolbarExtra={
              isGroupRoom && feedParticipants.length > 0 ? (
                feedParticipants.length === 1 ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => insertMentionRef.current?.(feedParticipants[0]!.name)}
                    title={`Panggil @${feedParticipants[0]!.name}`}
                    className="h-7 cursor-pointer gap-1 rounded-full px-2 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                  >
                    <AtSign className="size-3" />
                    <span>AI</span>
                  </Button>
                ) : (
                  <Popover open={mentionMenuOpen} onOpenChange={setMentionMenuOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        title="Panggil asisten AI"
                        className="h-7 cursor-pointer gap-1 rounded-full px-2 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                      >
                        <AtSign className="size-3" />
                        <span>AI</span>
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent align="start" side="top" className="w-52 p-1">
                      <div className="space-y-0.5">
                        {feedParticipants.map((agent) => (
                          <button
                            key={agent._id}
                            type="button"
                            onClick={() => {
                              insertMentionRef.current?.(agent.name);
                              setMentionMenuOpen(false);
                            }}
                            className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-muted"
                          >
                            <AgentAvatar
                              name={agent.name}
                              color={agent.color}
                              isGia={agent.systemRole === "gia"}
                              size="sm"
                            />
                            <span className="truncate font-medium">@{agent.name}</span>
                          </button>
                        ))}
                      </div>
                    </PopoverContent>
                  </Popover>
                )
              ) : undefined
            }
          />
        )}
      </div>

      <RoomBrainDrawer
        roomId={contextRoomId}
        roomName={roomName}
        open={brainOpen}
        onOpenChange={setBrainOpen}
        initialTab={brainTab}
        readOnly={isArchived}
      />

      {!isArchived && facilitatorMode && (
        <FacilitatorQrButton
          roomId={contextRoomId}
          threadId={effectiveThreadId}
          open={facilitatorQrOpen}
          onOpenChange={setFacilitatorQrOpen}
          hideTrigger
        />
      )}

      {isMeeting ? (
        <Dialog
          open={confirmClearChat}
          onOpenChange={(next) => {
            if (!clearingChat && !savingMeetingDecisions) setConfirmClearChat(next);
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base">
                <Brain className="size-4 text-primary" />
                <span>Simpan keputusan sebelum dikosongkan?</span>
              </DialogTitle>
              <DialogDescription className="text-xs leading-relaxed">
                Semua pesan di obrolan rapat ini akan dihapus. Simpan dulu keputusan dan fakta
                pentingnya ke ingatan ruang rapat?
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="cursor-pointer"
                disabled={clearingChat || savingMeetingDecisions}
                onClick={() => setConfirmClearChat(false)}
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="cursor-pointer text-destructive hover:text-destructive"
                disabled={clearingChat || savingMeetingDecisions}
                onClick={() => void handleClearChat(false)}
              >
                Kosongkan tanpa menyimpan
              </Button>
              <Button
                type="button"
                size="sm"
                className="cursor-pointer"
                disabled={clearingChat || savingMeetingDecisions}
                onClick={() => void handleClearChat(true)}
              >
                {savingMeetingDecisions
                  ? "Menyimpan keputusan..."
                  : clearingChat
                    ? "Mengosongkan..."
                    : "Simpan, lalu kosongkan"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : (
        <ConfirmDeleteDialog
          open={confirmClearChat}
          onOpenChange={setConfirmClearChat}
          title="Kosongkan obrolan ini?"
          description="Semua pesan di obrolan ini dihapus dan tidak bisa dikembalikan. Obrolan lain tidak berubah."
          confirmLabel="Kosongkan"
          onConfirm={() => void handleClearChat(false)}
        />
      )}
    </div>
  );
}
