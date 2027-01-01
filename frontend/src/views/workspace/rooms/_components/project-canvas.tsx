import { useCallback, useEffect, useRef, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Code2,
  ExternalLink,
  FileText,
  FolderPlus,
  Globe,
  Plus,
  Presentation,
  Redo2,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  Undo2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Doc, Id } from "@/convex/_generated/dataModel.d.ts";
import { CANVAS_LIMITS } from "@/convex/lib/project_context.ts";
import { ConfirmDeleteDialog } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import NotionBlockEditor from "@/components/lazy-notion-block-editor.tsx";
import AnnotationToolbar, { AnnotationOverlay } from "@/components/annotation-toolbar.tsx";
import { PresentationOverlayShell } from "@/components/presentation-chrome.tsx";
import SaveToFileCabinetDialog, { type SaveCabinetSource } from "@/components/save-to-file-cabinet-dialog.tsx";
import {
  createPresentationChannel,
  openSecondMonitorPresentation,
} from "@/lib/presentation-sync.ts";
import InteractiveBoard from "@/views/workspace/meeting/_components/interactive-board.tsx";
import type { BoardAnnotation, BoardTool } from "@/views/workspace/meeting/_components/board-block.tsx";
import { useOptionalWorkspaceEditorBridge } from "@/views/workspace/_lib/workspace-editor-bridge-core.ts";
import { useExitAutosave } from "@/hooks/use-exit-autosave.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";

type CanvasItem = Doc<"projectCanvasItems">;

const STARTER_HTML = `<!doctype html>
<html>
  <head>
    <style>
      body { font-family: system-ui, sans-serif; padding: 24px; color: #111827; background: #f9fafb; }
      .card { max-width: 520px; background: white; border: 1px solid #e5e7eb; border-radius: 12px; padding: 20px; }
      h1 { margin: 0 0 8px; font-size: 20px; }
      p { margin: 0; color: #4b5563; line-height: 1.5; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>Live Preview</h1>
      <p>Edit this HTML/CSS or ask an agent in Project chat to build a prototype here.</p>
    </div>
  </body>
</html>`;

const STARTER_DOC = `# Project Draft

Write notes, proposals, or deliverables here—or ask an agent in Project chat to help draft this document.`;

function KindIcon({ kind, className }: { kind: CanvasItem["kind"]; className?: string }) {
  if (kind === "board") return <Presentation className={className} />;
  if (kind === "code") return <Code2 className={className} />;
  if (kind === "web") return <Globe className={className} />;
  return <FileText className={className} />;
}

function isSafeHttpUrl(raw: string | undefined): boolean {
  if (!raw?.trim()) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function resolveOmniboxInput(raw: string):
  | { mode: "url"; url: string }
  | { mode: "search"; query: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { mode: "search", query: "" };
  if (/^https?:\/\//i.test(trimmed)) {
    return { mode: "url", url: trimmed };
  }
  if (/^(localhost|127\.0\.0\.1)(:\d+)?([/?#].*)?$/i.test(trimmed)) {
    return { mode: "url", url: `http://${trimmed}` };
  }
  if (!/\s/.test(trimmed) && /^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(trimmed)) {
    return { mode: "url", url: `https://${trimmed}` };
  }
  return { mode: "search", query: trimmed };
}

function hostnameLabel(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, "");
  } catch {
    return "Web Reference";
  }
}

function getCanvasItemDefaults(kind: CanvasItem["kind"]): {
  title: string;
  content: string;
  language?: string;
  url?: string;
} {
  if (kind === "board") {
    return { title: "Interactive Screen", content: "" };
  }
  if (kind === "code") {
    return { title: "Live Preview", content: STARTER_HTML, language: "html" };
  }
  if (kind === "web") {
    return { title: "Web Reference", content: "", url: "" };
  }
  return { title: "Untitled Document", content: STARTER_DOC };
}

function CanvasSaveStatus({
  saving,
  dirty,
  saveError,
  onSaveNow,
}: {
  saving: boolean;
  dirty: boolean;
  saveError?: string | null;
  onSaveNow?: () => void;
}) {
  if (saveError) {
    return (
      <button
        type="button"
        onClick={onSaveNow}
        title={saveError}
        className="inline-flex h-7 cursor-pointer items-center gap-1 px-1.5 text-[11px] font-medium text-destructive hover:underline"
      >
        Save failed · Retry
      </button>
    );
  }
  if (saving) {
    return (
      <span
        title="Saving..."
        aria-label="Saving"
        className="inline-flex h-7 items-center gap-1 px-1.5 text-[11px] text-muted-foreground"
      >
        <Spinner className="size-3.5" />
        <span className="hidden sm:inline">Saving…</span>
      </span>
    );
  }
  if (dirty) {
    return (
      <button
        type="button"
        onClick={onSaveNow}
        title="Saves automatically when you leave — click to save now"
        aria-label="Unsaved changes — click to save now"
        className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-1.5 text-[11px] text-amber-600 transition-colors hover:bg-foreground/5 dark:text-amber-400"
      >
        <span className="size-1.5 rounded-full bg-amber-500" />
        <span className="hidden sm:inline">Unsaved</span>
      </button>
    );
  }
  return (
    <span
      title="Saved"
      aria-label="Saved"
      className="inline-flex h-7 items-center gap-1 px-1.5 text-[11px] text-muted-foreground"
    >
      <Check className="size-3.5" strokeWidth={1.75} />
      <span className="hidden sm:inline">Saved</span>
    </span>
  );
}

function CanvasEditor({
  item,
  roomId,
  roomName,
  archived,
  allowBoard = true,
  liveAgentName,
  onRegisterFlush,
  presentationChatPanel,
  fullWidth: controlledFullWidth,
  presenting: controlledPresenting,
  onPresentingChange,
  onOpenKnowledgeBase,
}: {
  item: CanvasItem;
  roomId: Id<"rooms">;
  roomName?: string;
  archived: boolean;
  allowBoard?: boolean;
  liveAgentName?: string | null;
  onRegisterFlush?: (fn: (() => Promise<boolean>) | null) => void;
  presentationChatPanel?: React.ReactNode;
  fullWidth?: boolean;
  presenting?: boolean;
  onPresentingChange?: (presenting: boolean) => void;
  onOpenKnowledgeBase?: () => void;
}) {
  const updateItem = useMutation(api.projects.updateCanvasItem);
  const undoItem = useMutation(api.projects.undoCanvasUpdate);
  const searchWeb = useAction(api.projects.searchWeb);
  const readWeb = useAction(api.projects.readWeb);
  const browserNavigate = useAction(api.browser_actions.navigate);
  const browserAct = useAction(api.browser_actions.act);
  const [liveBrowser, setLiveBrowser] = useState<{
    ok: boolean;
    url: string;
    title: string;
    text: string;
    screenshotDataUrl?: string;
    viewport?: { width: number; height: number };
    error?: string;
  } | null>(null);
  const [browserBusy, setBrowserBusy] = useState(false);
  const [browserTypeText, setBrowserTypeText] = useState("");

  const [titleDraft, setTitleDraft] = useState<{
    itemId: Id<"projectCanvasItems">;
    syncedTitle: string;
    value: string;
  }>(() => ({ itemId: item._id, syncedTitle: item.title, value: item.title }));
  const titleInput =
    titleDraft.itemId === item._id && titleDraft.syncedTitle === item.title
      ? titleDraft.value
      : item.title;
  const setTitleInput = (next: string) =>
    setTitleDraft({ itemId: item._id, syncedTitle: item.title, value: next });
  const [url, setUrl] = useState(item.url ?? "");
  const [activeTool, setActiveTool] = useState<BoardTool>("select");
  const [outlineColor, setOutlineColor] = useState("#ef4444");
  const [fillColor, setFillColor] = useState<string | null>(null);
  const [strokeWidth, setStrokeWidth] = useState(6);
  const [activeEmoji, setActiveEmoji] = useState("👍");
  const [annotations, setAnnotations] = useState<BoardAnnotation[]>([]);
  const [redoAnnotations, setRedoAnnotations] = useState<BoardAnnotation[]>([]);
  const [internalPresenting, setInternalPresenting] = useState(false);
  const fullWidth = controlledFullWidth ?? false;
  const presenting = controlledPresenting ?? internalPresenting;
  const setPresenting = (next: boolean) => {
    if (onPresentingChange) onPresentingChange(next);
    else setInternalPresenting(next);
  };
  const stageSurfaceRef = useRef<HTMLDivElement>(null);
  const [webView, setWebView] = useState<"live" | "reader" | "search">("live");
  const [searching, setSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<{ title: string; url: string; snippet: string }[]>([]);
  const [reading, setReading] = useState(false);
  const [readerData, setReaderData] = useState<{ ok: boolean; title?: string; url: string; text: string } | null>(null);
  const [manualSaving, setManualSaving] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [cabinetSource, setCabinetSource] = useState<SaveCabinetSource | null>(null);
  const [preparingCabinet, setPreparingCabinet] = useState(false);
  const boardBlocks = useQuery(
    api.project_board.listBlocks,
    item.kind === "board" ? { canvasItemId: item._id } : "skip",
  );

  const urlRef = useRef(url);
  const userEditedRef = useRef(item.updatedBy === "user");

  useEffect(() => {
    urlRef.current = url;
  });

  const {
    editorValue: content,
    dirty: docDirty,
    saving: docSaving,
    saveError,
    getLatest: getLatestContent,
    handleChange: handleAutosaveChange,
    applyValue: applyContentValue,
    flushSave,
    handleBlurCapture,
  } = useExitAutosave({
    serverValue: item.content,
    entityKey: item._id,
    disabled: archived || item.kind === "board",
    saveErrorMessage: "Could not save tab",
    onSave: async (nextContent) => {
      await updateItem({
        itemId: item._id,
        title: item.title,
        content: nextContent,
        url: item.kind === "web" ? urlRef.current : undefined,
      });
    },
  });

  const dirty = docDirty || (item.kind === "web" && url !== (item.url ?? ""));
  const saving = manualSaving || docSaving;

  const historyRef = useRef<{ stack: string[]; index: number }>({
    stack: [item.content],
    index: 0,
  });
  const historyItemIdRef = useRef(item._id);
  const [undoRedoAvailability, setUndoRedoAvailability] = useState({
    canUndo: false,
    canRedo: false,
  });

  const syncUndoRedoFlags = useCallback(() => {
    const h = historyRef.current;
    const canUndo = h.index > 0;
    const canRedo = h.index < h.stack.length - 1;
    setUndoRedoAvailability((prev) =>
      prev.canUndo === canUndo && prev.canRedo === canRedo ? prev : { canUndo, canRedo },
    );
  }, []);

  useEffect(() => {
    if (historyItemIdRef.current !== item._id) {
      historyItemIdRef.current = item._id;
      historyRef.current = { stack: [item.content], index: 0 };
      queueMicrotask(() => syncUndoRedoFlags());
    }
  }, [item._id, item.content, syncUndoRedoFlags]);

  useEffect(() => {
    if (!onRegisterFlush || item.kind === "board") return;
    onRegisterFlush(async () => {
      const flushed = await flushSave();
      return flushed || dirty || userEditedRef.current;
    });
    return () => onRegisterFlush(null);
  }, [onRegisterFlush, item.kind, flushSave, dirty]);

  const handleContentChange = useCallback(
    (nextContent: string) => {
      userEditedRef.current = true;
      const h = historyRef.current;
      if (h.stack[h.index] !== nextContent) {
        const sliced = h.stack.slice(0, h.index + 1);
        const nextStack = [...sliced, nextContent].slice(-50);
        historyRef.current = { stack: nextStack, index: nextStack.length - 1 };
        syncUndoRedoFlags();
      }
      handleAutosaveChange(nextContent);
    },
    [handleAutosaveChange, syncUndoRedoFlags],
  );

  const bridge = useOptionalWorkspaceEditorBridge();
  const handleContentChangeRef = useRef(handleContentChange);
  const getLatestContentRef = useRef(getLatestContent);

  useEffect(() => {
    handleContentChangeRef.current = handleContentChange;
    getLatestContentRef.current = getLatestContent;
  });

  useEffect(() => {
    if (!bridge || archived || item.kind !== "code") return;
    return bridge.registerCenterPane({
      id: `canvas-code-${item._id}`,
      label: item.title || "Code",
      applyPush: (payload) => {
        const prev = getLatestContentRef.current();
        const incoming = payload.markdown.trim();
        const isFullHtml = /^<!doctype\s+html|^<html[\s>]/i.test(incoming);
        const next = isFullHtml ? incoming : prev ? `${prev}\n\n${incoming}` : incoming;
        handleContentChangeRef.current(next);
        applyContentValue(next);
        return () => {
          handleContentChangeRef.current(prev);
          applyContentValue(prev);
        };
      },
    });
  }, [bridge, archived, item._id, item.kind, item.title, applyContentValue]);

  const canLocalUndo = undoRedoAvailability.canUndo;
  const canLocalRedo = undoRedoAvailability.canRedo;

  const handleLocalUndo = () => {
    const h = historyRef.current;
    if (h.index > 0) {
      const nextIndex = h.index - 1;
      const prevContent = h.stack[nextIndex] ?? "";
      historyRef.current = { stack: h.stack, index: nextIndex };
      syncUndoRedoFlags();
      applyContentValue(prevContent);
      return;
    }
    if (item.previousContent !== undefined) {
      void handleUndo();
    }
  };

  const handleLocalRedo = () => {
    const h = historyRef.current;
    if (h.index >= h.stack.length - 1) return;
    const nextIndex = h.index + 1;
    const nextContent = h.stack[nextIndex] ?? "";
    historyRef.current = { stack: h.stack, index: nextIndex };
    syncUndoRedoFlags();
    applyContentValue(nextContent);
  };

  const navigateToUrl = async (targetUrl: string, customTitle?: string) => {
    setUrl(targetUrl);
    setWebView("live");
    setReaderData(null);
    const nextTitle =
      customTitle?.trim() ||
      (item.title === "Web Reference" || !item.title.trim() ? hostnameLabel(targetUrl) : item.title.trim());
    if (!archived) {
      try {
        await updateItem({
          itemId: item._id,
          title: nextTitle.slice(0, CANVAS_LIMITS.title),
          url: targetUrl,
        });
      } catch (error) {
        toast.error(getErrorMessage(error, "Could not open URL"));
      }
    }
  };

  useEffect(() => {
    if (item.kind !== "web" || !item.url || webView !== "live") return;
    let cancelled = false;
    const targetUrl = item.url;
    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setBrowserBusy(true);
      try {
        const snap = await browserNavigate({ roomId, itemId: item._id, url: targetUrl });
        if (!cancelled) setLiveBrowser(snap);
      } catch {
        if (!cancelled) setLiveBrowser(null);
      } finally {
        if (!cancelled) setBrowserBusy(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [item.kind, item._id, item.url, webView, roomId, browserNavigate]);

  const handleBrowserAct = async (args: {
    action: "click" | "type" | "press" | "scroll" | "back" | "forward" | "reload";
    x?: number;
    y?: number;
    text?: string;
    submit?: boolean;
    key?: string;
    deltaY?: number;
  }) => {
    setBrowserBusy(true);
    try {
      const snap = await browserAct({
        roomId,
        itemId: item._id,
        ...args,
      });
      setLiveBrowser(snap);
      if (snap.ok && snap.url && snap.url !== url) {
        setUrl(snap.url);
        if (!archived) {
          void updateItem({ itemId: item._id, url: snap.url }).catch(() => {});
        }
      }
    } catch (error) {
      toast.error(getErrorMessage(error, "Browser action failed"));
    } finally {
      setBrowserBusy(false);
    }
  };

  const handleOmniboxSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = url.trim();
    if (/^<(?:!doctype|html|div|section|style|svg|table)/i.test(trimmed)) {
      applyContentValue(trimmed, { markDirty: false });
      setUrl("");
      setWebView("live");
      await updateItem({ itemId: item._id, content: trimmed, url: "", title: item.title === "Web Page" ? "Browser" : item.title });
      return;
    }
    const resolved = resolveOmniboxInput(url);
    if (resolved.mode === "url") {
      if (!isSafeHttpUrl(resolved.url)) {
        toast.error("Enter a valid http:// or https:// web address.");
        return;
      }
      await navigateToUrl(resolved.url);
      return;
    }
    if (!resolved.query) return;
    setSearching(true);
    setSearchQuery(resolved.query);
    setWebView("search");
    try {
      const res = await searchWeb({ roomId, query: resolved.query });
      setSearchResults(res.results);
      if (res.error && res.results.length === 0) {
        toast.info("In-app search couldn't reach the web—use Search on Google below.");
      }
    } catch (error) {
      toast.error(getErrorMessage(error, "Web search failed"));
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleOpenReader = async () => {
    const activeUrl = isSafeHttpUrl(url) ? url : item.url;
    setWebView("reader");
    if (!activeUrl || !isSafeHttpUrl(activeUrl)) return;
    setReading(true);
    try {
      const res = await readWeb({ roomId, url: activeUrl });
      setReaderData(res);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not load Reader View"));
    } finally {
      setReading(false);
    }
  };

  const handleOpenCabinetFromItem = async () => {
    if (archived || preparingCabinet) return;

    if (item.kind === "doc") {
      const latestBody = getLatestContent();
      if (!latestBody.trim()) return;
      void flushSave();
      setCabinetSource({
        kind: "doc",
        title: item.title.trim() || "Canvas Document",
        body: latestBody,
        sourceCanvasItemId: item._id,
      });
      return;
    }

    if (item.kind === "code") {
      const latestCode = getLatestContent();
      void flushSave();
      setCabinetSource({
        kind: "code",
        title: item.title.trim() || "Live Preview",
        body: latestCode,
        language: item.language,
        sourceCanvasItemId: item._id,
      });
      return;
    }

    if (item.kind === "web") {
      if (readerData?.ok) {
        setCabinetSource({
          kind: "web",
          title: (readerData.title || item.title || "Web Page").slice(0, 120),
          url: readerData.url,
          body: readerData.text,
          sourceCanvasItemId: item._id,
        });
        return;
      }

      if (liveBrowser?.ok) {
        setCabinetSource({
          kind: "web",
          title: (liveBrowser.title || item.title || "Web Page").slice(0, 120),
          url: liveBrowser.url,
          body: liveBrowser.text,
          sourceCanvasItemId: item._id,
        });
        return;
      }

      const activeUrl = isSafeHttpUrl(url)
        ? url
        : isSafeHttpUrl(item.url)
          ? item.url
          : undefined;
      if (activeUrl) {
        setPreparingCabinet(true);
        try {
          const res = await readWeb({ roomId, url: activeUrl });
          if (res.ok && res.text.trim()) {
            setCabinetSource({
              kind: "web",
              title: (res.title || item.title || hostnameLabel(activeUrl)).slice(0, 120),
              url: res.url,
              body: res.text,
              sourceCanvasItemId: item._id,
            });
            return;
          }
        } catch {
          // Fall back to bookmark snapshot below
        } finally {
          setPreparingCabinet(false);
        }

        setCabinetSource({
          kind: "web",
          title: (item.title || hostnameLabel(activeUrl)).slice(0, 120),
          url: activeUrl,
          body: content.trim() || `Saved web reference: ${activeUrl}`,
          sourceCanvasItemId: item._id,
        });
        return;
      }

      if (content.trim()) {
        setCabinetSource({
          kind: "web",
          title: item.title.trim() || "Web Preview",
          url: "",
          body: content,
          sourceCanvasItemId: item._id,
        });
        return;
      }

      toast.info("Open a URL or add HTML first to send to File Cabinet.");
    }
  };

  const handleUndo = async () => {
    if (archived || item.previousContent === undefined || undoing) return;
    setUndoing(true);
    try {
      await undoItem({ itemId: item._id });
      toast.success("Restored previous canvas content");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not undo agent edit"));
    } finally {
      setUndoing(false);
    }
  };

  const validUrl = isSafeHttpUrl(url);
  const savedValidUrl = isSafeHttpUrl(item.url);

  const handleTitleCommit = async () => {
    const trimmed = titleInput.trim();
    if (archived || !trimmed || trimmed === item.title) {
      setTitleInput(item.title);
      return;
    }
    setManualSaving(true);
    try {
      await updateItem({
        itemId: item._id,
        title: trimmed,
        content: getLatestContent(),
        url: item.kind === "web" ? url : undefined,
      });
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not rename document"));
      setTitleInput(item.title);
    } finally {
      setManualSaving(false);
    }
  };

  if (item.kind === "board" && allowBoard) {
    return (
      <InteractiveBoard
        roomId={roomId}
        projectBoardCanvasId={item._id}
        workspaceId={item.workspaceId}
        boardTitle={item.title || roomName}
        blocks={boardBlocks ?? []}
        stageId="project-board-stage"
        disabled={archived}
        presentationChatPanel={presentationChatPanel}
        fullWidth={fullWidth}
        presenting={presenting}
        onPresentingChange={setPresenting}
        onOpenKnowledgeBase={onOpenKnowledgeBase}
        onRegisterFlush={onRegisterFlush}
      />
    );
  }

  const handleOpenSecondMonitor = () => {
    const popup = openSecondMonitorPresentation(
      String(item.workspaceId),
      String(roomId),
      String(item._id),
    );
    if (!popup) {
      toast.error("Please allow popups for this site so the 2nd monitor window can open.");
    }
  };

  const sharedToolbarProps = {
    activeTool,
    onSelectTool: setActiveTool,
    outlineColor,
    onOutlineColorChange: setOutlineColor,
    fillColor,
    onFillColorChange: setFillColor,
    strokeWidth,
    onStrokeWidthChange: setStrokeWidth,
    activeEmoji,
    onSelectEmoji: setActiveEmoji,
    canUndo: annotations.length > 0,
    canRedo: redoAnnotations.length > 0,
    onUndo: () => {
      const last = annotations[annotations.length - 1];
      if (!last) return;
      setAnnotations((prev) => prev.slice(0, -1));
      setRedoAnnotations((prev) => [...prev, last]);
    },
    onRedo: () => {
      const itemToRedo = redoAnnotations[redoAnnotations.length - 1];
      if (!itemToRedo) return;
      setRedoAnnotations((prev) => prev.slice(0, -1));
      setAnnotations((prev) => [...prev, itemToRedo]);
    },
  };

  const canvasStageBody = (
    <div
      id={presenting ? "project-board-stage-present" : "project-board-stage"}
      ref={stageSurfaceRef}
      className={cn(
        "relative flex min-h-0 flex-1 flex-col overflow-hidden",
        !fullWidth && !presenting && "mx-auto w-full max-w-5xl",
        presenting && "w-full max-w-none py-6",
      )}
    >
      {item.kind !== "doc" && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b bg-sidebar/50 px-3 py-1.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-xs font-medium text-foreground">{item.title}</span>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {liveAgentName && (
              <Badge variant="secondary" className="gap-1.5 px-2 py-0.5 text-[11px] text-primary">
                <span className="size-1.5 animate-pulse rounded-full bg-primary" />
                @{liveAgentName} is editing...
              </Badge>
            )}
            {!archived && item.previousContent !== undefined && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                disabled={undoing}
                onClick={() => void handleUndo()}
                title="Restore content before last agent edit"
                aria-label="Undo last agent edit"
                className="size-7 cursor-pointer rounded-md text-muted-foreground hover:text-foreground"
              >
                {undoing ? <Spinner className="size-4" /> : <RotateCcw className="size-4" strokeWidth={1.75} />}
              </Button>
            )}
            {!archived && (item.kind === "web" || item.kind === "code") && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                disabled={preparingCabinet}
                onClick={() => void handleOpenCabinetFromItem()}
                title="Save to Library"
                aria-label="Save to Library"
                className="size-7 cursor-pointer rounded-md text-muted-foreground hover:text-foreground"
              >
                {preparingCabinet ? <Spinner className="size-4" /> : <FolderPlus className="size-4" strokeWidth={1.75} />}
              </Button>
            )}
            {!archived && (
              <>
                {(item.previousContent !== undefined || item.kind === "web" || item.kind === "code") && (
                  <div className="mx-0.5 h-4 w-px bg-border/70" />
                )}
                <CanvasSaveStatus
                  saving={saving}
                  dirty={dirty}
                  saveError={saveError}
                  onSaveNow={() => void flushSave()}
                />
              </>
            )}
          </div>
        </div>
      )}

      {/* Body */}
      {item.kind === "doc" && (
        <div
          className="min-h-0 flex-1 overflow-auto"
          onBlurCapture={handleBlurCapture}
        >
          <NotionBlockEditor
            frameless
            fullWidth
            value={content}
            disabled={archived}
            registerBridge
            quoteSourceLabel={item.title.trim() || "Document"}
            onChange={handleContentChange}
            header={
                <div className="flex items-center justify-between gap-2 border-b bg-background/50 px-3 py-1.5">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <FileText className="size-4 shrink-0 text-primary" strokeWidth={1.75} />
                    {archived ? (
                      <span className="truncate text-xs font-medium">{item.title}</span>
                    ) : (
                      <input
                        value={titleInput}
                        maxLength={CANVAS_LIMITS.title}
                        onChange={(e) => setTitleInput(e.target.value)}
                        onBlur={() => void handleTitleCommit()}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.currentTarget.blur();
                          }
                        }}
                        aria-label="Document name"
                        className="min-w-0 flex-1 truncate bg-transparent text-xs font-medium text-foreground outline-none focus:underline"
                      />
                    )}
                    {liveAgentName ? (
                      <Badge variant="secondary" className="gap-1.5 px-1.5 py-0 text-[10px] text-primary">
                        <span className="size-1.5 animate-pulse rounded-full bg-primary" />
                        @{liveAgentName} is editing...
                      </Badge>
                    ) : (
                      item.updatedBy === "agent" && (
                        <Badge variant="secondary" className="hidden gap-1 px-1.5 py-0 text-[10px] sm:inline-flex">
                          <Sparkles className="size-2.5 text-primary" />
                          {item.agentName ?? "Agent"}
                        </Badge>
                      )
                    )}
                  </div>

                <div className="flex shrink-0 items-center gap-1">
                  {!archived && (
                    <>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        disabled={(!canLocalUndo && item.previousContent === undefined) || undoing}
                        onClick={handleLocalUndo}
                        title="Undo"
                        aria-label="Undo"
                        className="size-7 cursor-pointer rounded-md text-muted-foreground hover:text-foreground disabled:opacity-35"
                      >
                        {undoing ? <Spinner className="size-4" /> : <Undo2 className="size-4" strokeWidth={1.75} />}
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        disabled={!canLocalRedo}
                        onClick={handleLocalRedo}
                        title="Redo"
                        aria-label="Redo"
                        className="size-7 cursor-pointer rounded-md text-muted-foreground hover:text-foreground disabled:opacity-35"
                      >
                        <Redo2 className="size-4" strokeWidth={1.75} />
                      </Button>
                      <div className="mx-0.5 h-4 w-px bg-border/70" />
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        disabled={!content.trim() && !dirty}
                        onClick={() => void handleOpenCabinetFromItem()}
                        title="Save to Library"
                        aria-label="Save to Library"
                        className="size-7 cursor-pointer rounded-md text-muted-foreground hover:text-foreground"
                      >
                        <FolderPlus className="size-4" strokeWidth={1.75} />
                      </Button>
                      <div className="mx-0.5 h-4 w-px bg-border/70" />
                      <CanvasSaveStatus
                        saving={saving}
                        dirty={dirty}
                        saveError={saveError}
                        onSaveNow={() => void flushSave()}
                      />
                    </>
                  )}
                </div>
              </div>
              }
            />
        </div>
      )}

      {item.kind === "code" && (
        <div className="flex min-h-0 flex-1 flex-col bg-white">
          <iframe
            sandbox="allow-scripts"
            title={item.title || "Live Preview"}
            srcDoc={content}
            className="h-full min-h-[360px] w-full flex-1 border-0"
          />
        </div>
      )}

      {item.kind === "web" && (
        <div className="flex min-h-0 flex-1 flex-col">
          <form
            onSubmit={(e) => void handleOmniboxSubmit(e)}
            className="flex flex-wrap items-center gap-2 border-b bg-background px-4 py-2"
          >
            <div className="relative flex min-w-[200px] flex-1 items-center">
              <Search className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" />
              <Input
                type="text"
                value={url}
                maxLength={CANVAS_LIMITS.url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="Enter URL, localhost:PORT, paste HTML, or search the web..."
                aria-label="Web address or search"
                className="h-8 pl-8 font-mono text-xs"
              />
            </div>
            <Button type="submit" size="sm" disabled={!url.trim() || searching} className="h-8 cursor-pointer gap-1 text-xs">
              {searching ? <Spinner className="size-3" /> : <ArrowRight className="size-3.5" />}
              Go
            </Button>
            {(savedValidUrl || validUrl) && (
              <div className="flex items-center rounded-md border bg-card p-0.5">
                <button
                  type="button"
                  onClick={() => setWebView("live")}
                  className={cn(
                    "flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-xs font-medium",
                    webView === "live" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Globe className="size-3" /> Live
                </button>
                <button
                  type="button"
                  onClick={() => void handleOpenReader()}
                  className={cn(
                    "flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-xs font-medium",
                    webView === "reader" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <BookOpen className="size-3" /> Reader
                </button>
              </div>
            )}
            {(savedValidUrl || validUrl) && (
              <a
                href={validUrl ? url : item.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs font-medium hover:bg-accent"
              >
                Open <ExternalLink className="size-3" />
              </a>
            )}
          </form>

          {webView === "search" ? (
            <div className="min-h-0 flex-1 overflow-auto p-4 md:p-6">
              <div className="mx-auto max-w-3xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">
                    Search results for <span className="font-medium text-foreground">&ldquo;{searchQuery}&rdquo;</span>
                  </p>
                  <a
                    href={`https://www.google.com/search?q=${encodeURIComponent(searchQuery)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    Search on Google <ExternalLink className="size-3" />
                  </a>
                </div>
                {searching ? (
                  <div className="space-y-3">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <Skeleton key={i} className="h-20 w-full" />
                    ))}
                  </div>
                ) : searchResults.length === 0 ? (
                  <div className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
                    No results found. Try another search or open Google directly above.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {searchResults.map((res) => (
                      <div key={res.url} className="space-y-1.5 rounded-lg border bg-card p-3.5">
                        <div className="flex items-start justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => void navigateToUrl(res.url, res.title)}
                            className="min-w-0 flex-1 cursor-pointer text-left text-sm font-medium text-primary hover:underline"
                          >
                            {res.title}
                          </button>
                          <a
                            href={res.url}
                            target="_blank"
                            rel="noreferrer"
                            className="shrink-0 text-muted-foreground hover:text-foreground"
                            aria-label={`Open ${res.title} in new tab`}
                          >
                            <ExternalLink className="size-3.5" />
                          </a>
                        </div>
                        <p className="truncate font-mono text-[11px] text-muted-foreground">{res.url}</p>
                        {res.snippet && <p className="text-xs text-muted-foreground">{res.snippet}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : webView === "reader" ? (
            <div className="min-h-0 flex-1 overflow-auto p-4 md:p-6">
              <div className="mx-auto max-w-3xl space-y-3">
                {reading ? (
                  <Skeleton className="h-64 w-full" />
                ) : readerData ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-medium text-muted-foreground">
                        Reader View · {readerData.title ?? hostnameLabel(readerData.url)}
                      </p>
                      {readerData.ok && !archived && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={preparingCabinet}
                          onClick={() => void handleOpenCabinetFromItem()}
                          className="h-7 cursor-pointer gap-1 text-xs"
                        >
                          {preparingCabinet ? <Spinner className="size-3" /> : <FolderPlus className="size-3" />}
                          Send to Cabinet
                        </Button>
                      )}
                    </div>
                    <div
                      data-quote-source={readerData.title || item.title.trim() || "Browser"}
                      className="rounded-xl border bg-card p-5 text-sm leading-relaxed whitespace-pre-wrap"
                    >
                      {readerData.text}
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground">Enter a URL and click Reader to extract readable text.</p>
                )}
              </div>
            </div>
          ) : savedValidUrl ? (
            <div
              className="flex min-h-0 flex-1 flex-col"
              data-live-browser-url={liveBrowser?.ok ? liveBrowser.url : item.url}
              data-live-browser-title={liveBrowser?.ok ? liveBrowser.title : item.title}
              data-live-browser-text={liveBrowser?.ok ? liveBrowser.text : ""}
            >
              {liveBrowser?.ok && liveBrowser.screenshotDataUrl ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/40 px-3 py-1.5 text-[11px]">
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-6 cursor-pointer"
                        title="Back"
                        disabled={browserBusy}
                        onClick={() => void handleBrowserAct({ action: "back" })}
                      >
                        <ArrowLeft className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-6 cursor-pointer"
                        title="Forward"
                        disabled={browserBusy}
                        onClick={() => void handleBrowserAct({ action: "forward" })}
                      >
                        <ArrowRight className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-6 cursor-pointer"
                        title="Reload live browser"
                        disabled={browserBusy}
                        onClick={() => void handleBrowserAct({ action: "reload" })}
                      >
                        <RefreshCw className={cn("size-3.5", browserBusy && "animate-spin")} />
                      </Button>
                      <Badge variant="outline" className="ml-1 text-[10px] text-emerald-500 border-emerald-500/30">
                        Live Agent Browser
                      </Badge>
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!browserTypeText.trim()) return;
                        const text = browserTypeText;
                        setBrowserTypeText("");
                        void handleBrowserAct({ action: "type", text, submit: true });
                      }}
                      className="flex items-center gap-1"
                    >
                      <Input
                        value={browserTypeText}
                        onChange={(e) => setBrowserTypeText(e.target.value)}
                        placeholder="Type into focused field + Enter..."
                        className="h-6 w-52 text-[11px]"
                      />
                    </form>
                  </div>
                  <div className="relative min-h-[400px] flex-1 overflow-auto bg-zinc-950">
                    <img
                      src={liveBrowser.screenshotDataUrl}
                      alt={liveBrowser.title || "Live Browser"}
                      onClick={(e) => {
                        if (browserBusy) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        const vpWidth = liveBrowser.viewport?.width ?? 1280;
                        const vpHeight = liveBrowser.viewport?.height ?? 800;
                        const x = Math.round(((e.clientX - rect.left) / rect.width) * vpWidth);
                        const y = Math.round(((e.clientY - rect.top) / rect.height) * vpHeight);
                        void handleBrowserAct({ action: "click", x, y });
                      }}
                      className="w-full cursor-pointer select-none"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/40 px-4 py-1.5 text-[11px] text-muted-foreground">
                    <span>
                      {browserBusy
                        ? "Starting Live Agent Browser..."
                        : "If a site blocks in-app embedding, switch to Reader View or start the Browser Gateway."}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleOpenReader()}
                      className="cursor-pointer font-medium text-primary hover:underline"
                    >
                      Reader View
                    </button>
                  </div>
                  <iframe
                    sandbox="allow-scripts allow-same-origin allow-forms"
                    title={item.title || "Web Reference"}
                    src={item.url}
                    className="min-h-[400px] w-full flex-1 border-0 bg-white"
                  />
                </>
              )}
            </div>
          ) : content.trim() ? (
            <div className="flex min-h-0 flex-1 flex-col bg-white">
              <iframe
                sandbox="allow-scripts"
                title={item.title || "Browser Preview"}
                srcDoc={content}
                className="min-h-[400px] w-full flex-1 border-0"
              />
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
              <Globe className="size-8 text-muted-foreground" />
              <p className="text-sm font-medium">Type a URL, localhost:PORT, search query, or paste HTML above</p>
              <p className="max-w-sm text-xs text-muted-foreground">
                Open live websites, local dev apps, or ask an agent to build a prototype right here.
              </p>
            </div>
          )}
        </div>
      )}
      <AnnotationOverlay
        surfaceRef={stageSurfaceRef}
        activeTool={presenting ? activeTool : "select"}
        outlineColor={outlineColor}
        fillColor={fillColor}
        strokeWidth={strokeWidth}
        activeEmoji={activeEmoji}
        annotations={annotations}
        onAddAnnotation={(item) => {
          setAnnotations((prev) => [...prev, item]);
          setRedoAnnotations([]);
        }}
        onRemoveAnnotation={(id) => setAnnotations((prev) => prev.filter((a) => a.id !== id))}
      />
      </div>
  );

  const cabinetDialog = (
    <SaveToFileCabinetDialog
      open={cabinetSource !== null}
      onOpenChange={(next) => {
        if (!next) setCabinetSource(null);
      }}
      roomId={roomId}
      source={cabinetSource}
    />
  );

  if (presenting) {
    return (
      <>
        <PresentationOverlayShell
          open
          onExit={() => setPresenting(false)}
          markingToolbar={<AnnotationToolbar {...sharedToolbarProps} hideChrome />}
          chatPanel={presentationChatPanel}
          onOpenSecondMonitor={handleOpenSecondMonitor}
        >
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 py-8">
            {canvasStageBody}
          </div>
        </PresentationOverlayShell>
        {cabinetDialog}
      </>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {canvasStageBody}
      {cabinetDialog}
    </div>
  );
}

export function ProjectCanvasTabs({
  roomId,
  archived,
  allowBoard = true,
  selectedId,
  onSelectId,
  hasBrief = false,
  onOpenProjectBrief,
  liveAgentName,
}: {
  roomId: Id<"rooms">;
  archived: boolean;
  allowBoard?: boolean;
  selectedId: Id<"projectCanvasItems"> | null;
  onSelectId: (id: Id<"projectCanvasItems"> | null) => void;
  hasBrief?: boolean;
  onOpenProjectBrief?: () => void;
  liveAgentName?: string | null;
}) {
  const items = useQuery(api.projects.listCanvasItems, { roomId });
  const createItem = useMutation(api.projects.createCanvasItem);
  const removeItem = useMutation(api.projects.removeCanvasItem);
  const [creating, setCreating] = useState(false);
  const [pendingDeleteItem, setPendingDeleteItem] = useState<CanvasItem | null>(null);
  const seenIdsRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!items) return;
    if (seenIdsRef.current === null) {
      seenIdsRef.current = new Set(items.map((i) => i._id));
      return;
    }
    const newlyCreatedByAgent = items.find(
      (i) => !seenIdsRef.current?.has(i._id) && i.updatedBy === "agent",
    );
    seenIdsRef.current = new Set(items.map((i) => i._id));
    if (newlyCreatedByAgent) {
      onSelectId(newlyCreatedByAgent._id);
    }
  }, [items, onSelectId]);

  if (items === undefined) return null;

  const visibleItems = allowBoard ? items : items.filter((item) => item.kind !== "board");
  const activeItem =
    visibleItems.find((item) => item._id === selectedId) ?? visibleItems[0] ?? null;

  const handleCreate = async (kind: CanvasItem["kind"]) => {
    if (archived || creating) return;
    if (kind === "board" && !allowBoard) return;
    setCreating(true);
    try {
      const defaults = getCanvasItemDefaults(kind);
      const id = await createItem({
        roomId,
        kind,
        title: defaults.title,
        content: defaults.content,
        language: defaults.language,
        url: defaults.url,
      });
      onSelectId(id);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not create canvas tab"));
    } finally {
      setCreating(false);
    }
  };

  const handleRemove = async (id: Id<"projectCanvasItems">) => {
    try {
      await removeItem({ itemId: id });
      if (selectedId === id) onSelectId(null);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not close canvas tab"));
    }
  };

  return (
    <div className="flex min-w-0 items-center gap-1">
      <div className="flex min-w-0 items-center gap-1 overflow-x-auto">
        {visibleItems.map((item) => {
          const active = activeItem?._id === item._id;
          return (
            <div
              key={item._id}
              className={cn(
                "group flex max-w-[140px] shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-xs transition-colors",
                active
                  ? "border-primary/40 bg-accent/60 font-medium text-foreground"
                  : "border-transparent text-muted-foreground hover:bg-accent/40 hover:text-foreground",
              )}
            >
              <button
                type="button"
                onClick={() => onSelectId(item._id)}
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left"
              >
                {active && liveAgentName ? (
                  <span
                    title={`@${liveAgentName} is editing...`}
                    className="size-1.5 shrink-0 animate-pulse rounded-full bg-primary"
                  />
                ) : (
                  <KindIcon kind={item.kind} className="size-3 shrink-0 text-primary" />
                )}
                <span className="truncate">{item.title}</span>
              </button>
              {!archived && (
                <button
                  type="button"
                  aria-label={`Close ${item.title}`}
                  onClick={() => setPendingDeleteItem(item)}
                  className="cursor-pointer rounded p-0.5 text-muted-foreground opacity-60 hover:bg-muted hover:text-foreground group-hover:opacity-100"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>
      {!archived && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={creating}
              aria-label="New tab"
              title="New tab"
              className="size-7 shrink-0 cursor-pointer"
            >
              {creating ? <Spinner className="size-3.5" /> : <Plus className="size-3.5" />}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-52">
            {onOpenProjectBrief && (
              <DropdownMenuItem
                className="cursor-pointer font-medium text-primary"
                onSelect={() => onOpenProjectBrief()}
              >
                <Sparkles className="size-4" />
                {hasBrief ? "Revisit Project Brief" : "Start Project Brief"}
              </DropdownMenuItem>
            )}
            {allowBoard && (
              <DropdownMenuItem className="cursor-pointer" onSelect={() => void handleCreate("board")}>
                <Presentation className="size-4" /> Interactive Screen
              </DropdownMenuItem>
            )}
            <DropdownMenuItem className="cursor-pointer" onSelect={() => void handleCreate("doc")}>
              <FileText className="size-4" /> New Document
            </DropdownMenuItem>
            <DropdownMenuItem className="cursor-pointer" onSelect={() => void handleCreate("web")}>
              <Globe className="size-4" /> Browser
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <ConfirmDeleteDialog
        open={pendingDeleteItem !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDeleteItem(null);
        }}
        title={`Delete "${pendingDeleteItem?.title ?? "tab"}"?`}
        description="This closes and permanently removes this canvas tab from the project."
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!pendingDeleteItem) return;
          await handleRemove(pendingDeleteItem._id);
          setPendingDeleteItem(null);
        }}
      />
    </div>
  );
}

export default function ProjectCanvas({
  roomId,
  roomName,
  archived,
  allowBoard = true,
  selectedId,
  onSelectId,
  onOpenSettings,
  hasBrief = false,
  openingBrief = false,
  onOpenProjectBrief,
  liveAgentName,
  onRegisterFlush,
  presentationChatPanel,
  fullWidth,
  presenting,
  onPresentingChange,
  onOpenKnowledgeBase,
}: {
  roomId: Id<"rooms">;
  roomName: string;
  archived: boolean;
  allowBoard?: boolean;
  selectedId: Id<"projectCanvasItems"> | null;
  onSelectId: (id: Id<"projectCanvasItems"> | null) => void;
  onOpenSettings: () => void;
  hasBrief?: boolean;
  openingBrief?: boolean;
  onOpenProjectBrief?: () => void;
  liveAgentName?: string | null;
  onRegisterFlush?: (fn: (() => Promise<boolean>) | null) => void;
  presentationChatPanel?: React.ReactNode;
  fullWidth?: boolean;
  presenting?: boolean;
  onPresentingChange?: (presenting: boolean) => void;
  onOpenKnowledgeBase?: () => void;
}) {
  const items = useQuery(api.projects.listCanvasItems, { roomId });
  const createItem = useMutation(api.projects.createCanvasItem);

  const [creating, setCreating] = useState(false);

  const visibleItems = allowBoard ? items : items?.filter((item) => item.kind !== "board");
  const activeItem =
    visibleItems?.find((item) => item._id === selectedId) ?? visibleItems?.[0] ?? null;

  useEffect(() => {
    if (!activeItem) return;
    const ch = createPresentationChannel(String(roomId));
    ch.post({
      type: "sync_state",
      canvasItemId: String(activeItem._id),
      slideIndex: 0,
      layoutMode: "slides",
    });
    return () => ch.close();
  }, [roomId, activeItem]);

  const handleCreate = async (kind: CanvasItem["kind"]) => {
    if (archived || creating) return;
    if (kind === "board" && !allowBoard) return;
    setCreating(true);
    try {
      const defaults = getCanvasItemDefaults(kind);
      const id = await createItem({
        roomId,
        kind,
        title: defaults.title,
        content: defaults.content,
        language: defaults.language,
        url: defaults.url,
      });
      onSelectId(id);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not create canvas tab"));
    } finally {
      setCreating(false);
    }
  };

  if (items === undefined) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-6">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {activeItem ? (
        <CanvasEditor
          key={`${activeItem._id}:${activeItem.updatedBy === "agent" ? activeItem.updatedAt : "user"}`}
          item={activeItem}
          roomId={roomId}
          roomName={roomName}
          archived={archived}
          allowBoard={allowBoard}
          liveAgentName={liveAgentName}
          onRegisterFlush={onRegisterFlush}
          presentationChatPanel={presentationChatPanel}
          fullWidth={fullWidth}
          presenting={presenting}
          onPresentingChange={onPresentingChange}
          onOpenKnowledgeBase={onOpenKnowledgeBase}
        />
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center p-6">
          <div className="w-full max-w-2xl space-y-6 text-center">
            <div className="space-y-3">
              {onOpenProjectBrief && (
                <div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={archived || openingBrief}
                    onClick={onOpenProjectBrief}
                    className="cursor-pointer gap-1.5 rounded-full px-4"
                  >
                    {openingBrief ? <Spinner className="size-3.5" /> : <Sparkles className="size-3.5" />}
                    {hasBrief ? "Revisit Project Brief" : "Start Project Brief"}
                  </Button>
                </div>
              )}
              <h2 className="font-serif text-2xl font-semibold tracking-tight">
                Start creating in {roomName}
              </h2>
              <p className="text-sm text-muted-foreground">
                Open a live document, HTML/code preview, or web reference here—side-by-side with your project team chat.
              </p>
            </div>

            <div className={cn("grid gap-3", allowBoard ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
              {allowBoard && (
                <button
                  type="button"
                  disabled={archived || creating}
                  onClick={() => void handleCreate("board")}
                  className="flex cursor-pointer flex-col items-start gap-2 rounded-xl border bg-card p-4 text-left transition-colors hover:border-primary/50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Presentation className="size-5 text-primary" />
                  <div>
                    <p className="text-sm font-semibold">Interactive Screen</p>
                    <p className="pt-0.5 text-xs text-muted-foreground">
                      Present slides, PDFs, images, and Notion blocks with annotations.
                    </p>
                  </div>
                </button>
              )}

              <button
                type="button"
                disabled={archived || creating}
                onClick={() => void handleCreate("doc")}
                className="flex cursor-pointer flex-col items-start gap-2 rounded-xl border bg-card p-4 text-left transition-colors hover:border-primary/50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FileText className="size-5 text-primary" />
                <div>
                  <p className="text-sm font-semibold">New Document</p>
                  <p className="pt-0.5 text-xs text-muted-foreground">
                    Draft proposals, meeting notes, or reports in Markdown.
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={archived || creating}
                onClick={() => void handleCreate("web")}
                className="flex cursor-pointer flex-col items-start gap-2 rounded-xl border bg-card p-4 text-left transition-colors hover:border-primary/50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Globe className="size-5 text-primary" />
                <div>
                  <p className="text-sm font-semibold">Browser</p>
                  <p className="pt-0.5 text-xs text-muted-foreground">
                    Open localhost apps, live websites, or interactive HTML previews.
                  </p>
                </div>
              </button>
            </div>

            <div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onOpenSettings}
                className="cursor-pointer gap-1.5 text-xs text-muted-foreground"
              >
                <Settings className="size-3.5" />
                Open Project Settings (Brief, Team, Source Docs &amp; Memory)
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
