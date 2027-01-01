import { useCallback, useEffect, useRef, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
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
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { RoomToolsMenu, RoomViewTabs } from "@/components/room-view-switcher.tsx";
import SaveToFileCabinetDialog from "@/components/save-to-file-cabinet-dialog.tsx";
import { canvasItemNeedsSaveOnClose } from "@/lib/save-cabinet-source.ts";
import { buildRoomLibraryBreadcrumb } from "../rooms/_lib/doc-visual-meta.ts";
import {
  RoomCanvasPresentControls,
  RoomMobileChatSheetButton,
} from "../rooms/_components/room-workspace-shell.tsx";
import { useMediaQuery } from "@/hooks/use-mobile.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import TopBar, { SubTopBar, TopBarBreadcrumb } from "../_components/top-bar.tsx";
import ResizableRightPane from "../_components/resizable-right-pane.tsx";
import { useFreshRoomThread } from "../_lib/use-fresh-room-thread.ts";
import { useRightPane } from "../_lib/use-right-pane.ts";
import ProjectCanvas from "../rooms/_components/project-canvas.tsx";
import ProjectChatPanel from "../rooms/_components/project-chat-panel.tsx";
import ProjectSettingsView from "../rooms/_components/project-settings-view.tsx";
import RoomFileCabinet, { type FileCabinetSection } from "../rooms/_components/room-file-cabinet.tsx";
import ProjectLibrary from "../rooms/_components/project-library.tsx";
import { useRoomTabActions } from "../rooms/_lib/use-room-tab-actions.ts";
import ConfettiBurst from "@/components/confetti-burst.tsx";
import { getTourStops, isMeetingTourRoute } from "@/convex/lib/onboarding_script.ts";
import OnboardingActionBar from "./_components/onboarding-action-bar.tsx";

export default function MeetingPage() {
  const { workspaceId } = useParams();
  const wsId = workspaceId as Id<"workspaces">;
  const navigate = useNavigate();
  const isMobileOrTablet = useMediaQuery("(max-width: 1023px)");
  const rightPane = useRightPane();

  const ensureMeetingRoom = useMutation(api.rooms.ensureMeetingRoom);
  const resetMeetingRoom = useMutation(api.rooms.resetMeetingRoom);
  const captureMeetingDecisions = useAction(api.librarian.captureMeetingDecisions);
  const convertToProject = useMutation(api.rooms.convertToProject);
  const deleteVaultEntry = useMutation(api.meeting.deleteVaultEntry);
  const createCanvasItem = useMutation(api.projects.createCanvasItem);
  const removeCanvasItem = useMutation(api.projects.removeCanvasItem);
  const setActiveCanvasItem = useMutation(api.projects.setActiveCanvasItem);
  const postStepDemoFollowUp = useMutation(api.onboarding.postStepDemoFollowUp);

  const [meetingRoomId, setMeetingRoomId] = useState<Id<"rooms"> | null>(null);
  const ensuredRef = useRef<string | null>(null);

  useEffect(() => {
    if (!wsId || ensuredRef.current === wsId) return;
    ensuredRef.current = wsId;
    void ensureMeetingRoom({ workspaceId: wsId })
      .then((id) => setMeetingRoomId(id))
      .catch(() => {
        ensuredRef.current = null;
      });
  }, [wsId, ensureMeetingRoom]);

  const room = useQuery(api.rooms.get, meetingRoomId ? { roomId: meetingRoomId } : "skip");
  const canvasItems = useQuery(
    api.projects.listCanvasItems,
    meetingRoomId ? { roomId: meetingRoomId } : "skip",
  );
  const flushCanvasRef = useRef<(() => Promise<boolean>) | null>(null);
  const flushActiveCanvas = useCallback(async () => {
    await flushCanvasRef.current?.();
  }, []);
  const {
    renameCanvasView,
    closeCanvasView,
    requestSaveAndCloseView,
    closeSaveDialogProps,
  } = useRoomTabActions({
    roomId: meetingRoomId,
    canvasItems,
    flushActiveCanvas,
  });
  const meetingState = useQuery(api.meeting.getState, { workspaceId: wsId });
  const onboardingState = useQuery(api.onboarding.getState, { workspaceId: wsId });
  const roomBrain = useQuery(
    api.room_brain.getRoomBrain,
    meetingRoomId ? { roomId: meetingRoomId } : "skip",
  );

  const [centerViewState, setCenterViewState] = useState<{
    view: "canvas" | "library" | "files" | "settings";
    tourNavSeq: number | null;
  }>({ view: "canvas", tourNavSeq: null });
  const [canvasPresenting, setCanvasPresenting] = useState(false);
  const [fileCabinetSection, setFileCabinetSection] = useState<FileCabinetSection>("room-md");
  const [fileCabinetKey, setFileCabinetKey] = useState(0);
  const [selectedCabinetDocId, setSelectedCabinetDocId] = useState<Id<"projectDocs"> | null>(null);
  const [selectedCabinetDocTitle, setSelectedCabinetDocTitle] = useState<string>("Document");
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [savingDecisions, setSavingDecisions] = useState(false);
  const [converting, setConverting] = useState(false);
  const [canvasSelection, setCanvasSelection] = useState<{
    tourNavSeq: number | null;
    id: Id<"projectCanvasItems"> | null;
  }>({ tourNavSeq: null, id: null });
  const activeTourNavSeq = onboardingState?.tourActive ? (onboardingState.tourNavSeq ?? null) : null;
  const activeTourStops = getTourStops(onboardingState?.tourVariant === "admin");
  const activeTourStop = onboardingState?.tourActive
    ? activeTourStops[onboardingState.tourStopIndex ?? 0]
    : undefined;
  const isMeetingTourStep = Boolean(
    onboardingState?.tourActive && isMeetingTourRoute(activeTourStop?.route),
  );
  const centerView =
    isMeetingTourStep &&
    activeTourNavSeq !== null &&
    centerViewState.tourNavSeq !== activeTourNavSeq
      ? "canvas"
      : centerViewState.view;
  const setCenterView = useCallback(
    (
      next:
        | "canvas"
        | "library"
        | "files"
        | "settings"
        | ((
            prev: "canvas" | "library" | "files" | "settings",
          ) => "canvas" | "library" | "files" | "settings"),
    ) => {
      setCenterViewState((curr) => {
        const currentView =
          isMeetingTourStep && activeTourNavSeq !== null && curr.tourNavSeq !== activeTourNavSeq
            ? "canvas"
            : curr.view;
        const resolved = typeof next === "function" ? next(currentView) : next;
        return { view: resolved, tourNavSeq: activeTourNavSeq };
      });
    },
    [isMeetingTourStep, activeTourNavSeq],
  );
  const selectedCanvasId =
    canvasSelection.tourNavSeq === activeTourNavSeq ? canvasSelection.id : null;
  const [searchParams, setSearchParams] = useSearchParams();
  const hasWelcomeParam = searchParams.get("welcome") === "1";
  const [welcomeEntrance, setWelcomeEntrance] = useState(hasWelcomeParam);
  const [confettiActive, setConfettiActive] = useState(hasWelcomeParam);
  const [paneGlow, setPaneGlow] = useState(hasWelcomeParam);

  useEffect(() => {
    if (!hasWelcomeParam) return;
    rightPane?.setOpen(true);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("welcome");
    setSearchParams(nextParams, { replace: true });
    const t = window.setTimeout(() => {
      setWelcomeEntrance(true);
      setConfettiActive(true);
      setPaneGlow(true);
    }, 0);
    return () => window.clearTimeout(t);
  }, [hasWelcomeParam, searchParams, setSearchParams, rightPane]);

  useEffect(() => {
    if (!welcomeEntrance) return;
    const confettiTimer = window.setTimeout(() => setConfettiActive(false), 2100);
    const glowTimer = window.setTimeout(() => setPaneGlow(false), 3800);
    return () => {
      window.clearTimeout(confettiTimer);
      window.clearTimeout(glowTimer);
    };
  }, [welcomeEntrance]);

  const requestedThreadId = searchParams.get("thread") as Id<"projectThreads"> | null;
  const {
    threadId,
    selectThread: handleSelectThread,
    resetToFreshThread,
  } = useFreshRoomThread(meetingRoomId, { skip: Boolean(requestedThreadId) });
  const effectiveThreadId = requestedThreadId ?? threadId;

  useEffect(() => {
    if (!meetingRoomId || !requestedThreadId) return;
    handleSelectThread(requestedThreadId);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("thread");
        return next;
      },
      { replace: true },
    );
  }, [meetingRoomId, requestedThreadId, handleSelectThread, setSearchParams]);

  useEffect(() => {
    const onPresentScreen = () => {
      setCenterView("canvas");
      setCanvasPresenting(true);
      toast.info("Presenting full screen — press Esc anytime to return");
    };
    const onEnsureCanvas = () => {
      setCenterView("canvas");
    };
    window.addEventListener("omni:onboarding-present-screen", onPresentScreen);
    window.addEventListener("omni:ensure-meeting-canvas", onEnsureCanvas);
    return () => {
      window.removeEventListener("omni:onboarding-present-screen", onPresentScreen);
      window.removeEventListener("omni:ensure-meeting-canvas", onEnsureCanvas);
    };
  }, [setCenterView]);

  const wasPresentingRef = useRef(false);
  useEffect(() => {
    const wasPresenting = wasPresentingRef.current;
    wasPresentingRef.current = canvasPresenting;
    if (!wasPresenting || canvasPresenting) return;
    if (!onboardingState?.tourActive || !wsId) return;
    const stops = getTourStops(onboardingState.tourVariant === "admin");
    const activeStop = stops[onboardingState.tourStopIndex ?? 0];
    if (activeStop?.key === "meeting_present") {
      void postStepDemoFollowUp({
        workspaceId: wsId,
        kind: "present_exited" as const,
      }).catch(() => {});
    }
  }, [
    canvasPresenting,
    onboardingState?.tourActive,
    onboardingState?.tourVariant,
    onboardingState?.tourStopIndex,
    wsId,
    postStepDemoFollowUp,
  ]);

  const savedCanvasId =
    room?.lastActiveCanvasItemId &&
    canvasItems?.some((i) => i._id === room.lastActiveCanvasItemId)
      ? room.lastActiveCanvasItemId
      : null;
  const effectiveCanvasId =
    selectedCanvasId && canvasItems?.some((i) => i._id === selectedCanvasId)
      ? selectedCanvasId
      : (savedCanvasId ?? canvasItems?.[0]?._id ?? null);

  const handleSelectCanvasId = useCallback(
    (nextId: Id<"projectCanvasItems"> | null) => {
      setCanvasSelection({ tourNavSeq: activeTourNavSeq, id: nextId });
      if (nextId && meetingRoomId) {
        void setActiveCanvasItem({ roomId: meetingRoomId, itemId: nextId });
      }
    },
    [activeTourNavSeq, meetingRoomId, setActiveCanvasItem],
  );

  const registerCanvasFlush = useCallback((fn: (() => Promise<boolean>) | null) => {
    flushCanvasRef.current = fn;
  }, []);

  const handleBeforeSend = useCallback(async () => {
    if (!flushCanvasRef.current) return false;
    return await flushCanvasRef.current();
  }, []);

  const openFileCabinet = useCallback((section: FileCabinetSection = "source-docs") => {
    setFileCabinetSection(section);
    setSelectedCabinetDocId(null);
    setFileCabinetKey((k) => k + 1);
    setCenterView("files");
  }, [setCenterView]);

  const handleReset = async (saveDecisions = false) => {
    if (!room || clearing || savingDecisions) return;
    setClearing(true);
    try {
      let savedCount = 0;
      if (saveDecisions) {
        setSavingDecisions(true);
        try {
          const res = await captureMeetingDecisions({ roomId: room._id });
          savedCount = res.memoriesAdded;
        } finally {
          setSavingDecisions(false);
        }
      }
      await resetMeetingRoom({
        roomId: room._id,
        preserveMemories: saveDecisions,
      });
      resetToFreshThread();
      setCanvasSelection({ tourNavSeq: activeTourNavSeq, id: null });
      setResetConfirmOpen(false);
      setCenterView("canvas");
      if (saveDecisions) {
        toast.success(
          savedCount > 0
            ? `Meeting reset — saved ${savedCount} decision${savedCount > 1 ? "s" : ""} to MEMORY.md & archived to Vault`
            : "Meeting reset — notes & excerpt saved to Vault",
        );
      } else {
        toast.success("Meeting reset — notes & excerpt saved to Vault");
      }
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to reset meeting"));
    } finally {
      setClearing(false);
    }
  };

  const handleConvertToProject = async () => {
    if (!room || converting) return;
    setConverting(true);
    try {
      const newProjectId = await convertToProject({ roomId: room._id });
      toast.success("Converted to Project Suite!");
      navigate(`/w/${wsId}/rooms/${newProjectId}`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not convert to Project Suite"));
    } finally {
      setConverting(false);
    }
  };

  if (!room || !meetingRoomId) {
    return (
      <div className="flex h-full flex-col">
        <TopBar title="Meeting Room" />
        <div className="flex-1 space-y-4 p-6">
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  const chatPanel = (
    <ProjectChatPanel
      workspaceId={wsId}
      roomId={meetingRoomId}
      roomName={room.name}
      activeThreadId={effectiveThreadId}
      onSelectThread={handleSelectThread}
      activeCanvasItemId={centerView === "canvas" ? (effectiveCanvasId ?? undefined) : undefined}
      onBeforeSend={handleBeforeSend}
      participants={room.participants}
      participantUserIds={room.participantUserIds}
      currentPresenter={room.currentPresenter}
      isArchived={false}
      archiving={false}
      onToggleArchive={() => {}}
      isMeeting
      facilitatorMode={Boolean(room.facilitatorMode)}
      animateFirstWelcome={welcomeEntrance}
      onOpenFileCabinet={openFileCabinet}
      pageContext={
        centerView === "canvas"
          ? undefined
          : {
              title: `${room.name} · ${
                centerView === "files" ? "File Cabinet" : "Meeting Settings"
              }`,
              url: typeof window !== "undefined" ? window.location.href : undefined,
            }
      }
    />
  );

  return (
    <div className="flex h-full min-h-0">
      <ConfettiBurst active={confettiActive} />
      {/* Middle Pane (TopBar + Interactive Screen / Settings) */}
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          hideGlobalToggle={isMobileOrTablet}
          title={
            <TopBarBreadcrumb
              items={[
                {
                  label: room.name || "Meeting Room",
                  onClick: () => navigate(`/w/${wsId}/meeting`),
                },
                ...(centerView === "library" || centerView === "files"
                  ? buildRoomLibraryBreadcrumb({
                      activeView: centerView,
                      selectedDocId: selectedCabinetDocId,
                      selectedDocTitle: selectedCabinetDocTitle,
                      fileCabinetSection,
                      onOpenLibrary: () => {
                        setSelectedCabinetDocId(null);
                        setCenterView("library");
                      },
                    })
                  : centerView === "settings"
                    ? [{ label: "Settings" }]
                    : (() => {
                        const activeView =
                          (canvasItems ?? []).find((i) => i._id === effectiveCanvasId) ??
                          (canvasItems ?? [])[0];
                        return activeView ? [{ label: activeView.title }] : [];
                      })()),
              ]}
            />
          }
          moreMenu={
            <RoomToolsMenu
              roomActions={{
                onOpenLibrary: () => {
                  setSelectedCabinetDocId(null);
                  setCenterView((v) => (v === "library" ? "canvas" : "library"));
                },
                libraryActive: centerView === "library",
                pendingRuleProposalsCount: roomBrain?.pendingRuleProposals.length ?? 0,
                onOpenSettings: () => setCenterView((v) => (v === "settings" ? "canvas" : "settings")),
                settingsActive: centerView === "settings",
                onResetMeeting: () => setResetConfirmOpen(true),
                resetDisabled: clearing,
              }}
            />
          }
        >
          {isMobileOrTablet && (
            <RoomMobileChatSheetButton
              title="Team Chat"
              description="Invite online teammates and AI agents to the Meeting Room."
            >
              {chatPanel}
            </RoomMobileChatSheetButton>
          )}
        </TopBar>
        <SubTopBar>
          <RoomViewTabs
            views={(canvasItems ?? []).map((i) => ({
              id: i._id,
              kind: i.kind,
              title: i.title,
              needsSaveOnClose: canvasItemNeedsSaveOnClose(i),
            }))}
            activeViewId={effectiveCanvasId}
            active={centerView === "canvas"}
            onSelectView={(nextId) => {
              setCenterView("canvas");
              setSelectedCabinetDocId(null);
              handleSelectCanvasId(nextId as Id<"projectCanvasItems">);
            }}
            onAddView={(kind) => {
              setCenterView("canvas");
              setSelectedCabinetDocId(null);
              const defaultTitle =
                kind === "board"
                  ? "Interactive Screen"
                  : kind === "web"
                    ? "Browser"
                    : "Untitled Document";
              void createCanvasItem({ roomId: meetingRoomId, kind, title: defaultTitle }).then(
                (createdId) => handleSelectCanvasId(createdId),
              );
            }}
            onCloseView={closeCanvasView}
            onRenameView={renameCanvasView}
            onRequestSaveAndCloseView={requestSaveAndCloseView}
          />
          {centerView === "canvas" && (canvasItems?.length ?? 0) > 0 && (
            <RoomCanvasPresentControls
              workspaceId={wsId}
              roomId={meetingRoomId}
              canvasItemId={effectiveCanvasId}
              onPresentSingle={() => setCanvasPresenting(true)}
            />
          )}
        </SubTopBar>

        <div
          className={`flex min-h-0 flex-1 flex-col ${
            centerView === "canvas" || centerView === "files" ? "overflow-hidden" : "overflow-y-auto"
          }`}
        >
          {centerView === "library" ? (
            <ProjectLibrary
              room={room}
              archived={false}
              isMeeting
              canvasItems={canvasItems ?? []}
              meetingVault={meetingState?.vault ?? []}
              onSelectCanvasItem={(itemId) => {
                setCenterView("canvas");
                setSelectedCabinetDocId(null);
                handleSelectCanvasId(itemId);
              }}
              onAddCanvasItem={(kind) => {
                setCenterView("canvas");
                setSelectedCabinetDocId(null);
                const defaultTitle =
                  kind === "board"
                    ? "Interactive Screen"
                    : kind === "web"
                      ? "Browser"
                      : "Untitled Document";
                void createCanvasItem({ roomId: meetingRoomId, kind, title: defaultTitle }).then(
                  (createdId) => handleSelectCanvasId(createdId),
                );
              }}
              onRemoveCanvasItem={async (targetId) => {
                await removeCanvasItem({ itemId: targetId });
              }}
              onOpenSystemFile={(section) => {
                setFileCabinetSection(section);
                setSelectedCabinetDocId(null);
                setFileCabinetKey((k) => k + 1);
                setCenterView("files");
              }}
              onOpenDocViewer={(docId, title) => {
                setSelectedCabinetDocId(docId);
                setSelectedCabinetDocTitle(title);
                setFileCabinetKey((k) => k + 1);
                setCenterView("files");
              }}
              onDeleteVaultEntry={async (vaultId) => {
                await deleteVaultEntry({ vaultId });
              }}
            />
          ) : centerView === "files" ? (
            <RoomFileCabinet
              workspaceId={wsId}
              room={room}
              isMeeting
              hideSidebar
              initialSection={fileCabinetSection}
              requestedSectionKey={fileCabinetKey}
              selectedDocId={selectedCabinetDocId}
              onSelectDocId={(nextId) => {
                setSelectedCabinetDocId(nextId);
                if (nextId === null) setCenterView("library");
              }}
              meetingVault={meetingState?.vault ?? []}
              onDeleteVaultEntry={async (vaultId) => {
                await deleteVaultEntry({ vaultId });
              }}
              onOpenCanvasItem={(itemId) => {
                handleSelectCanvasId(itemId);
                setSelectedCabinetDocId(null);
                setCenterView("canvas");
              }}
              onClose={() => setCenterView("canvas")}
            />
          ) : centerView === "settings" ? (
            <ProjectSettingsView
              room={room}
              archived={false}
              archiving={false}
              onToggleArchive={() => {}}
              onOpenFileCabinet={() => openFileCabinet("source-docs")}
              onDeleted={() => setCenterView("canvas")}
              onClose={() => setCenterView("canvas")}
              onConvertToProject={() => void handleConvertToProject()}
              converting={converting}
              onResetMeeting={() => setResetConfirmOpen(true)}
            />
          ) : (
            <>
              <OnboardingActionBar workspaceId={wsId} />
              <ProjectCanvas
                roomId={meetingRoomId}
                roomName={room.name}
                archived={false}
                selectedId={effectiveCanvasId}
                onSelectId={handleSelectCanvasId}
                onOpenSettings={() => setCenterView("settings")}
                onRegisterFlush={registerCanvasFlush}
                presentationChatPanel={chatPanel}
                presenting={canvasPresenting}
                onPresentingChange={setCanvasPresenting}
                onOpenKnowledgeBase={() => openFileCabinet("knowledge-md")}
              />
            </>
          )}
        </div>
      </div>

      {/* Right Pane (Divided cleanly all the way to the top like Project Suites) */}
      {!isMobileOrTablet && rightPane?.open !== false && (
        <div
          className={`flex h-full min-h-0 transition-shadow duration-700 ease-out ${
            welcomeEntrance ? "animate-in fade-in slide-in-from-right-8 duration-700" : ""
          } ${
            paneGlow
              ? "ring-2 ring-primary/70 shadow-[0_0_42px_-4px_hsl(var(--primary)/0.45)]"
              : ""
          }`}
        >
          <ResizableRightPane ariaLabel="Team Chat Panel">
            {chatPanel}
          </ResizableRightPane>
        </div>
      )}

      <AlertDialog
        open={resetConfirmOpen}
        onOpenChange={(next) => {
          if (!clearing && !savingDecisions) setResetConfirmOpen(next);
        }}
      >
        <AlertDialogContent className="bg-background sm:max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Save decisions to Memory before resetting?</AlertDialogTitle>
            <AlertDialogDescription>
              This clears the current Interactive Screen, documents, source docs, and chat threads,
              and archives a summary to the <strong>Meeting Room Vault</strong>. Choose{" "}
              <strong>Save Decisions &amp; Reset</strong> to keep extracted decisions in this
              room&apos;s <strong>MEMORY.md</strong>.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col gap-2 sm:flex-row sm:justify-end">
            <AlertDialogCancel disabled={clearing || savingDecisions}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={clearing || savingDecisions}
              onClick={(e) => {
                e.preventDefault();
                void handleReset(false);
              }}
              className="border border-destructive/40 bg-transparent text-destructive hover:bg-destructive/10"
            >
              {clearing && !savingDecisions ? "Resetting..." : "Reset Without Saving"}
            </AlertDialogAction>
            <AlertDialogAction
              disabled={clearing || savingDecisions}
              onClick={(e) => {
                e.preventDefault();
                void handleReset(true);
              }}
            >
              {savingDecisions ? "Saving decisions..." : clearing ? "Resetting..." : "Save Decisions & Reset"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {meetingRoomId && (
        <SaveToFileCabinetDialog {...closeSaveDialogProps} roomId={meetingRoomId} />
      )}
    </div>
  );
}
