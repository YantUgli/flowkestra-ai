import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileDown,
  Layers,
  Loader2,
  Maximize,
  MessageSquare,
  Minimize,
  Monitor,
  MonitorUp,
  Pin,
  PinOff,
  Presentation,
  Rows3,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import {
  PRESENTATION_ZOOM_DEFAULT,
  clampPresentationZoom,
  enterBrowserFullscreen,
  exitBrowserFullscreen,
  isEditableTarget,
  stepSlideIndex,
  type PresentationLayoutMode,
} from "@/lib/presentation-sync.ts";
import { cn } from "@/lib/utils.ts";
import {
  DEFAULT_RIGHT_PANE_WIDTH,
  MIN_RIGHT_PANE_WIDTH,
  clampRightPaneWidth,
  useRightPane,
} from "@/views/workspace/_lib/use-right-pane.ts";

export function PresentControlMenu({
  onPresentSingle,
  onPresentSecondMonitor,
  canSecondMonitor = true,
  className,
}: {
  onPresentSingle: () => void;
  onPresentSecondMonitor?: () => void;
  canSecondMonitor?: boolean;
  className?: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="outline"
          data-testid="present-menu-trigger"
          title="Present full screen or on 2nd monitor"
          className={cn("h-7 cursor-pointer gap-1 rounded-md px-2 text-[11px]", className)}
        >
          <Presentation className="size-3.5 text-primary" />
          <span>Present</span>
          <ChevronDown className="size-3 opacity-70" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuItem
          onSelect={() => {
            void enterBrowserFullscreen();
            onPresentSingle();
          }}
          className="cursor-pointer gap-2 text-xs"
        >
          <Monitor className="size-3.5 text-primary" />
          <div className="flex flex-col">
            <span className="font-medium">Present Full Screen</span>
            <span className="text-[10px] text-muted-foreground">
              Full screen on this monitor + pinned chat
            </span>
          </div>
        </DropdownMenuItem>
        {canSecondMonitor && onPresentSecondMonitor && (
          <DropdownMenuItem
            onSelect={onPresentSecondMonitor}
            className="cursor-pointer gap-2 text-xs"
          >
            <MonitorUp className="size-3.5 text-emerald-500" />
            <div className="flex flex-col">
              <span className="font-medium">Present on 2nd Monitor</span>
              <span className="text-[10px] text-muted-foreground">
                Keep controls here &amp; show slides on Monitor 2
              </span>
            </div>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function CanvasTopBarControls({
  onPresentSingle,
  onPresentSecondMonitor,
  canSecondMonitor = true,
}: {
  fullWidth?: boolean;
  onToggleFullWidth?: () => void;
  onPresentSingle: () => void;
  onPresentSecondMonitor?: () => void;
  canSecondMonitor?: boolean;
}) {
  return (
    <div className="flex shrink-0 items-center">
      <PresentControlMenu
        onPresentSingle={onPresentSingle}
        onPresentSecondMonitor={onPresentSecondMonitor}
        canSecondMonitor={canSecondMonitor}
        className="h-8"
      />
    </div>
  );
}

const PRESENTATION_CHAT_OPEN_STORAGE_KEY = "ga:presentation-chat-open";

function readStoredPresentationChatOpen(): boolean {
  try {
    const raw = window.localStorage.getItem(PRESENTATION_CHAT_OPEN_STORAGE_KEY);
    if (raw === null) return true;
    return raw === "true";
  } catch {
    return true;
  }
}

function writeStoredPresentationChatOpen(open: boolean) {
  try {
    window.localStorage.setItem(PRESENTATION_CHAT_OPEN_STORAGE_KEY, String(open));
  } catch {
    // Ignore storage errors (e.g. private mode).
  }
}

export function PresentationOverlayShell({
  open,
  onExit,
  stageId,
  markingToolbar,
  chatPanel,
  slideCount = 0,
  slideIndex = 0,
  onChangeSlideIndex,
  onStepKey,
  layoutMode = "slides",
  onChangeLayoutMode,
  isAudienceWindow = false,
  onOpenSecondMonitor,
  onExportPdf,
  exportingPdf = false,
  defaultChatOpen = false,
  defaultZoom = PRESENTATION_ZOOM_DEFAULT,
  children,
}: {
  open: boolean;
  onExit: () => void;
  stageId?: string;
  markingToolbar?: React.ReactNode;
  chatPanel?: React.ReactNode;
  slideCount?: number;
  slideIndex?: number;
  onChangeSlideIndex?: (nextIndex: number) => void;
  onStepKey?: (key: string) => boolean;
  layoutMode?: PresentationLayoutMode;
  onChangeLayoutMode?: (mode: PresentationLayoutMode) => void;
  isAudienceWindow?: boolean;
  onOpenSecondMonitor?: () => void;
  onExportPdf?: () => void;
  exportingPdf?: boolean;
  defaultChatOpen?: boolean;
  defaultZoom?: number;
  children: React.ReactNode;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageZoomRef = useRef<HTMLDivElement>(null);
  const onExitRef = useRef(onExit);
  useEffect(() => {
    onExitRef.current = onExit;
  }, [onExit]);
  const rightPane = useRightPane();

  const [toolbarVisible, setToolbarVisible] = useState(true);
  const [toolbarPinned, setToolbarPinned] = useState(false);
  const toolbarPinnedRef = useRef(toolbarPinned);
  useEffect(() => {
    toolbarPinnedRef.current = toolbarPinned;
  }, [toolbarPinned]);
  const [chatOpen, setChatOpenState] = useState<boolean>(() =>
    readStoredPresentationChatOpen(),
  );
  const setChatOpen = useCallback((next: boolean | ((prev: boolean) => boolean)) => {
    setChatOpenState((prev) => {
      const resolved = typeof next === "function" ? next(prev) : next;
      writeStoredPresentationChatOpen(resolved);
      return resolved;
    });
  }, []);
  const [isFullscreen, setIsFullscreen] = useState(
    () => typeof document !== "undefined" && Boolean(document.fullscreenElement),
  );
  const resolvedDefaultZoom = clampPresentationZoom(defaultZoom);
  const [zoom, setZoom] = useState(resolvedDefaultZoom);

  const [localChatWidth, setLocalChatWidth] = useState(
    () => rightPane?.width ?? DEFAULT_RIGHT_PANE_WIDTH,
  );
  const chatWidth = rightPane?.width ?? localChatWidth;
  const setChatWidth = useCallback(
    (next: number) => {
      const clamped = clampRightPaneWidth(next);
      if (rightPane?.setWidth) {
        rightPane.setWidth(clamped);
      } else {
        setLocalChatWidth(clamped);
      }
    },
    [rightPane],
  );
  const resetChatWidth = useCallback(() => {
    if (rightPane?.resetWidth) {
      rightPane.resetWidth();
    } else {
      setLocalChatWidth(DEFAULT_RIGHT_PANE_WIDTH);
    }
  }, [rightPane]);

  const [draggingChat, setDraggingChat] = useState(false);
  const dragStartXRef = useRef(0);
  const dragStartWidthRef = useRef(DEFAULT_RIGHT_PANE_WIDTH);

  const hideToolbarTimerRef = useRef<number | null>(null);
  const hadEnteredFullscreenRef = useRef(false);

  const cancelToolbarTimer = useCallback(() => {
    if (hideToolbarTimerRef.current !== null) {
      window.clearTimeout(hideToolbarTimerRef.current);
      hideToolbarTimerRef.current = null;
    }
  }, []);

  const revealToolbar = useCallback(
    (autoFade = false) => {
      cancelToolbarTimer();
      setToolbarVisible(true);
      if (autoFade && !toolbarPinned) {
        hideToolbarTimerRef.current = window.setTimeout(() => {
          hideToolbarTimerRef.current = null;
          if (!document.querySelector("[data-radix-popper-content-wrapper]")) {
            setToolbarVisible(false);
          }
        }, 2200);
      }
    },
    [cancelToolbarTimer, toolbarPinned],
  );

  const scheduleHideToolbar = useCallback(() => {
    cancelToolbarTimer();
    if (toolbarPinned) return;
    hideToolbarTimerRef.current = window.setTimeout(() => {
      hideToolbarTimerRef.current = null;
      if (document.querySelector("[data-radix-popper-content-wrapper]")) return;
      setToolbarVisible(false);
    }, 380);
  }, [cancelToolbarTimer, toolbarPinned]);

  // Pointer drag handler for resizable slide-in chat panel
  useEffect(() => {
    if (!draggingChat) return;
    const handleMove = (e: PointerEvent) => {
      const delta = dragStartXRef.current - e.clientX;
      setChatWidth(dragStartWidthRef.current + delta);
    };
    const handleUp = () => setDraggingChat(false);
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
    return () => {
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };
  }, [draggingChat, setChatWidth]);

  // Pinch-to-zoom (Ctrl/Cmd + trackpad pinch wheel AND two-finger touch pinch) on presentation stage
  useEffect(() => {
    if (!open) return;
    const node = stageZoomRef.current;
    if (!node) return;

    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const delta = -e.deltaY * 0.45;
      setZoom((prev) => clampPresentationZoom(prev + delta));
    };

    let pinchStartDist: number | null = null;
    let pinchStartZoom = resolvedDefaultZoom;

    const getTouchDist = (t1: Touch, t2: Touch) =>
      Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        pinchStartDist = getTouchDist(e.touches[0]!, e.touches[1]!);
        setZoom((current) => {
          pinchStartZoom = current;
          return current;
        });
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchStartDist && pinchStartDist > 0) {
        e.preventDefault();
        const dist = getTouchDist(e.touches[0]!, e.touches[1]!);
        setZoom(clampPresentationZoom(pinchStartZoom * (dist / pinchStartDist)));
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        pinchStartDist = null;
      }
    };

    node.addEventListener("wheel", handleWheel, { passive: false });
    node.addEventListener("touchstart", handleTouchStart, { passive: true });
    node.addEventListener("touchmove", handleTouchMove, { passive: false });
    node.addEventListener("touchend", handleTouchEnd, { passive: true });
    return () => {
      node.removeEventListener("wheel", handleWheel);
      node.removeEventListener("touchstart", handleTouchStart);
      node.removeEventListener("touchmove", handleTouchMove);
      node.removeEventListener("touchend", handleTouchEnd);
    };
  }, [open, resolvedDefaultZoom]);

  // Enter true browser fullscreen automatically on single-monitor start, and sync state on Esc.
  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => {
      setToolbarVisible(true);
      setZoom(resolvedDefaultZoom);
      if (defaultChatOpen) {
        setChatOpenState(true);
      }
      if (document.fullscreenElement) {
        hadEnteredFullscreenRef.current = true;
        setIsFullscreen(true);
      }
    });
    if (!document.fullscreenElement && !isAudienceWindow) {
      void enterBrowserFullscreen();
    }

    const fadeTimer = window.setTimeout(() => {
      if (!toolbarPinnedRef.current && !document.querySelector("[data-radix-popper-content-wrapper]")) {
        setToolbarVisible(false);
      }
    }, 2600);

    const onFullscreenChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      if (!active && !isAudienceWindow && open && hadEnteredFullscreenRef.current) {
        onExitRef.current();
      }
      if (active) {
        hadEnteredFullscreenRef.current = true;
      }
    };

    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => {
      window.clearTimeout(fadeTimer);
      cancelToolbarTimer();
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      hadEnteredFullscreenRef.current = false;
    };
  }, [open, defaultChatOpen, resolvedDefaultZoom, isAudienceWindow, cancelToolbarTimer]);

  // Capture-phase PowerPoint keyboard navigation so nested buttons/scrollable elements cannot trap arrows or Spacebar.
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) return;

      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        if (isAudienceWindow) {
          void exitBrowserFullscreen();
        } else {
          void exitBrowserFullscreen();
          onExitRef.current();
        }
        return;
      }

      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === "f" || event.key === "F") {
        event.preventDefault();
        event.stopPropagation();
        if (document.fullscreenElement) {
          void exitBrowserFullscreen();
        } else {
          void enterBrowserFullscreen();
        }
        return;
      }

      if (onStepKey && onStepKey(event.key)) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }

      if (layoutMode === "slides" && slideCount > 0 && onChangeSlideIndex) {
        const nextIdx = stepSlideIndex(slideIndex, slideCount, event.key);
        if (nextIdx !== null) {
          event.preventDefault();
          event.stopPropagation();
          onChangeSlideIndex(nextIdx);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", handleKeyDown, { capture: true });
  }, [
    open,
    isAudienceWindow,
    layoutMode,
    slideCount,
    slideIndex,
    onChangeSlideIndex,
    onStepKey,
  ]);

  if (!open) return null;

  const showFloatingBar = toolbarVisible || toolbarPinned;
  const showChatDrawer = !isAudienceWindow && Boolean(chatPanel) && (chatOpen || draggingChat);

  return (
    <div
      ref={rootRef}
      data-presentation-stage="true"
      style={
        {
          "--presentation-chat-width": showChatDrawer ? `${chatWidth}px` : "0px",
        } as React.CSSProperties
      }
      className="fixed inset-0 z-[60] flex flex-col overflow-hidden bg-background text-foreground"
    >
      {/* Top-edge hover hotspot so moving mouse to top of stage reveals the floating toolbar without interfering with chat header */}
      <div
        data-testid="presentation-top-hover-zone"
        aria-hidden="true"
        onMouseEnter={() => revealToolbar(false)}
        style={{ left: 0, right: showChatDrawer ? chatWidth : 0 }}
        className="fixed top-0 z-[64] h-4"
      />

      {/* Floating Combined Marking + Presentation Control Toolbar (centered over slide stage, never overlapping chat drawer) */}
      <div
        data-testid="presentation-floating-toolbar"
        data-visible={showFloatingBar ? "true" : "false"}
        onMouseEnter={cancelToolbarTimer}
        onMouseLeave={scheduleHideToolbar}
        style={
          showChatDrawer
            ? {
                left: `calc((100vw - ${chatWidth}px) / 2)`,
                maxWidth: `calc(100vw - ${chatWidth + 24}px)`,
              }
            : undefined
        }
        className={cn(
          "fixed top-3 left-1/2 z-[65] flex max-w-[96vw] -translate-x-1/2 items-center gap-1.5 overflow-x-auto rounded-xl border border-border/80 bg-card/95 px-2.5 py-1.5 shadow-2xl backdrop-blur-md transition-all duration-200",
          showFloatingBar
            ? "translate-y-0 opacity-100"
            : "pointer-events-none -translate-y-[140%] opacity-0",
        )}
      >
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={(e) => {
            e.currentTarget.blur();
            void exitBrowserFullscreen();
            onExit();
          }}
          title={isAudienceWindow ? "Close presentation window" : "Back to Workspace (Esc)"}
          aria-label={isAudienceWindow ? "Close presentation window" : "Back"}
          className="h-7 shrink-0 cursor-pointer gap-1 rounded-md px-2 text-xs font-medium"
        >
          <ArrowLeft className="size-3.5" />
          <span>{isAudienceWindow ? "Exit" : "Back"}</span>
        </Button>

        <div className="h-4 w-px shrink-0 bg-border" />

        {markingToolbar && (
          <>
            <div className="flex shrink-0 items-center">{markingToolbar}</div>
            <div className="h-4 w-px shrink-0 bg-border" />
          </>
        )}

        {slideCount > 0 && onChangeLayoutMode && (
          <div className="flex shrink-0 items-center rounded-md border border-border/70 bg-muted/40 p-0.5">
            <Button
              type="button"
              size="sm"
              variant={layoutMode === "slides" ? "secondary" : "ghost"}
              onClick={(e) => {
                e.currentTarget.blur();
                onChangeLayoutMode("slides");
              }}
              title="PowerPoint Slide View"
              className="h-6 cursor-pointer gap-1 px-2 text-[11px]"
            >
              <Layers className="size-3" />
              <span>Slides</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={layoutMode === "scroll" ? "secondary" : "ghost"}
              onClick={(e) => {
                e.currentTarget.blur();
                onChangeLayoutMode("scroll");
              }}
              title="Continuous Scroll View"
              className="h-6 cursor-pointer gap-1 px-2 text-[11px]"
            >
              <Rows3 className="size-3" />
              <span>Scroll</span>
            </Button>
          </div>
        )}

        {slideCount > 0 && layoutMode === "slides" && onChangeSlideIndex && (
          <div className="flex shrink-0 items-center gap-0.5">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={slideIndex <= 0}
              onClick={(e) => {
                e.currentTarget.blur();
                onChangeSlideIndex(Math.max(0, slideIndex - 1));
              }}
              aria-label="Previous slide"
              title="Previous slide (← / PageUp)"
              className="size-7 cursor-pointer rounded-md"
            >
              <ChevronLeft className="size-3.5" />
            </Button>
            <span className="min-w-12 text-center font-mono text-[11px] font-medium text-muted-foreground">
              {slideIndex + 1} / {slideCount}
            </span>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={slideIndex >= slideCount - 1}
              onClick={(e) => {
                e.currentTarget.blur();
                onChangeSlideIndex(Math.min(slideCount - 1, slideIndex + 1));
              }}
              aria-label="Next slide"
              title="Next slide (→ / Space)"
              className="size-7 cursor-pointer rounded-md"
            >
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
        )}

        {/* Pinch-to-Zoom controls */}
        <div className="flex shrink-0 items-center rounded-md border border-border/70 bg-muted/40 px-0.5">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            onClick={(e) => {
              e.currentTarget.blur();
              setZoom((prev) => clampPresentationZoom(prev - 15));
            }}
            aria-label="Zoom out presentation"
            title="Zoom out (or pinch in)"
            className="size-6 cursor-pointer rounded"
          >
            <ZoomOut className="size-3" />
          </Button>
          <button
            type="button"
            data-testid="presentation-zoom-reset"
            onClick={(e) => {
              e.currentTarget.blur();
              setZoom(resolvedDefaultZoom);
            }}
            title={`Presentation zoom (pinch or Ctrl+Scroll · click to reset ${resolvedDefaultZoom}%)`}
            className="min-w-10 cursor-pointer px-1 text-center font-mono text-[10px] font-medium text-muted-foreground hover:text-foreground"
          >
            {zoom}%
          </button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            onClick={(e) => {
              e.currentTarget.blur();
              setZoom((prev) => clampPresentationZoom(prev + 15));
            }}
            aria-label="Zoom in presentation"
            title="Zoom in (or pinch out)"
            className="size-6 cursor-pointer rounded"
          >
            <ZoomIn className="size-3" />
          </Button>
        </div>

        {onExportPdf && !isAudienceWindow && (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            disabled={exportingPdf}
            onClick={(e) => {
              e.currentTarget.blur();
              onExportPdf();
            }}
            aria-label="Export Presentation as PDF"
            title="Export Presentation as PDF"
            className="size-7 shrink-0 cursor-pointer rounded-md"
          >
            {exportingPdf ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <FileDown className="size-3.5" />
            )}
          </Button>
        )}

        {onOpenSecondMonitor && !isAudienceWindow && (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            onClick={(e) => {
              e.currentTarget.blur();
              void exitBrowserFullscreen();
              onExit();
              onOpenSecondMonitor();
            }}
            aria-label="Switch to 2nd Monitor"
            title="Switch to 2nd Monitor (keep controls on Monitor 1)"
            className="size-7 shrink-0 cursor-pointer rounded-md"
          >
            <MonitorUp className="size-3.5 text-emerald-500" />
          </Button>
        )}

        <Button
          type="button"
          size="icon"
          variant="ghost"
          onClick={(e) => {
            e.currentTarget.blur();
            if (document.fullscreenElement) {
              void exitBrowserFullscreen();
            } else {
              void enterBrowserFullscreen();
            }
          }}
          aria-label={isFullscreen ? "Exit browser full screen" : "Enter browser full screen (F)"}
          title={isFullscreen ? "Exit browser full screen (F)" : "Full screen (F)"}
          className="size-7 shrink-0 cursor-pointer rounded-md"
        >
          {isFullscreen ? <Minimize className="size-3.5" /> : <Maximize className="size-3.5" />}
        </Button>

        <Button
          type="button"
          size="icon"
          variant={toolbarPinned ? "secondary" : "ghost"}
          onClick={(e) => {
            e.currentTarget.blur();
            setToolbarPinned((p) => !p);
            setToolbarVisible(true);
          }}
          aria-pressed={toolbarPinned}
          aria-label={toolbarPinned ? "Unpin presentation toolbar" : "Pin presentation toolbar"}
          title={
            toolbarPinned
              ? "Pinned — click to let toolbar auto-hide"
              : "Auto-hiding — click to pin toolbar open"
          }
          className="size-7 shrink-0 cursor-pointer rounded-md"
        >
          {toolbarPinned ? <Pin className="size-3.5 text-primary" /> : <PinOff className="size-3.5" />}
        </Button>

        {chatPanel && (
          <Button
            type="button"
            size="sm"
            variant={showChatDrawer ? "secondary" : "ghost"}
            onClick={(e) => {
              e.currentTarget.blur();
              setChatOpen((prev) => !prev);
            }}
            aria-pressed={showChatDrawer}
            aria-label="Toggle right pane chat"
            title={
              showChatDrawer
                ? "Hide right pane chat"
                : "Show right pane chat"
            }
            className={cn(
              "h-7 shrink-0 cursor-pointer gap-1 rounded-md px-2 text-xs",
              showChatDrawer
                ? "border border-primary/40 bg-primary/15 text-primary hover:bg-primary/20"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <MessageSquare className="size-3.5" />
            <span>Chat</span>
          </Button>
        )}
      </div>

      {/* Side-by-Side Workspace Split: Presentation shifts smoothly left when Chat opens */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div
          ref={stageZoomRef}
          id={stageId}
          data-presentation-viewport="true"
          className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-auto"
        >
          <div
            data-presentation-zoom-surface="true"
            className="flex min-h-full w-full flex-1 flex-col"
            style={zoom !== 100 ? { zoom: `${zoom}%` } : undefined}
          >
            {children}
          </div>
        </div>

        {/* Docked Side-by-Side Resizable Chat Drawer (kept mounted so slides never glitch/reflow) */}
        {chatPanel && (
          <aside
            data-presentation-chat-drawer="true"
            data-right-pane="true"
            data-visible={showChatDrawer ? "true" : "false"}
            style={{ width: showChatDrawer ? chatWidth : 0 }}
            className={cn(
              "relative z-[63] flex h-full shrink-0 overflow-hidden bg-sidebar",
              !draggingChat && "transition-[width] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]",
              showChatDrawer
                ? "border-l border-border shadow-2xl"
                : "pointer-events-none border-l-0",
            )}
          >
            <div
              aria-hidden={!showChatDrawer}
              style={{ width: chatWidth }}
              className={cn(
                "relative flex h-full shrink-0 flex-col transition-opacity duration-200",
                showChatDrawer ? "opacity-100" : "pointer-events-none opacity-0",
              )}
            >
              <div
                role="separator"
                tabIndex={showChatDrawer ? 0 : -1}
                aria-orientation="vertical"
                aria-label="Resize presentation chat"
                aria-valuenow={chatWidth}
                aria-valuemin={MIN_RIGHT_PANE_WIDTH}
                title="Drag to resize · Double-click to reset"
                onPointerDown={(e) => {
                  e.preventDefault();
                  dragStartXRef.current = e.clientX;
                  dragStartWidthRef.current = chatWidth;
                  setDraggingChat(true);
                }}
                onDoubleClick={resetChatWidth}
                onKeyDown={(e) => {
                  if (e.key === "ArrowLeft") {
                    e.preventDefault();
                    setChatWidth(chatWidth + 24);
                  } else if (e.key === "ArrowRight") {
                    e.preventDefault();
                    setChatWidth(chatWidth - 24);
                  }
                }}
                className="group absolute inset-y-0 left-0 z-20 flex w-2.5 cursor-col-resize items-center justify-start focus-visible:outline-none"
              >
                <span
                  className={cn(
                    "h-full transition-all duration-150",
                    draggingChat
                      ? "w-1 bg-primary shadow-[0_0_8px_rgba(59,130,246,0.45)]"
                      : "w-px bg-transparent group-hover:w-[3px] group-hover:bg-primary/80 group-focus-visible:w-[3px] group-focus-visible:bg-primary/80",
                  )}
                />
              </div>

              <div className="flex shrink-0 items-center justify-between gap-2 border-b bg-sidebar/95 px-3 py-2">
                <span className="truncate text-xs font-medium text-muted-foreground">
                  Live Presentation Chat
                </span>
                <button
                  type="button"
                  onClick={() => setChatOpen(false)}
                  aria-label="Hide presentation chat"
                  title="Hide chat drawer"
                  className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="size-4" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-hidden">{chatPanel}</div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
