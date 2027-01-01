import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useMutation } from "convex/react";
import {
  ArrowUp,
  ArrowUpLeft,
  Ban,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Eraser,
  FileDown,
  FolderPlus,
  Layers,
  Loader2,
  Minus,
  MousePointer2,
  Paperclip,
  Redo2,
  Smile,
  Square,
  Undo2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Doc, Id } from "@/convex/_generated/dataModel.d.ts";
import { PresentationOverlayShell } from "@/components/presentation-chrome.tsx";
import SaveToFileCabinetDialog from "@/components/save-to-file-cabinet-dialog.tsx";
import {
  createPresentationChannel,
  openSecondMonitorPresentation,
  stepSlideIndex,
  type PresentationLayoutMode,
} from "@/lib/presentation-sync.ts";
import { Button } from "@/components/ui/button.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { splitByTopHeadings } from "@/lib/center-pane-insert.ts";
import { ACCEPTED_DOCUMENT_EXTENSIONS, parseDocumentFile } from "@/lib/document-parser.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import { useOptionalWorkspaceEditorBridge } from "@/views/workspace/_lib/workspace-editor-bridge-core.ts";
import BoardBlock, { type BoardAnnotation, type BoardTool, type GenericBoardBlock } from "./board-block.tsx";

const PALETTE_COLORS = [
  "#000000", "#ffffff", "#d4d4d4", "#a3a3a3", "#737373", "#525252",
  "#be185d", "#ef4444", "#f97316", "#f59e0b", "#eab308", "#facc15",
  "#84cc16", "#22c55e", "#10b981", "#06b6d4", "#3b82f6", "#4f46e5",
  "#7c3aed", "#6b21a8", "#fed7aa", "#c29b61", "#92400e", "#5c3a21",
  "#f472b6", "#fdba74", "#fef08a", "#86efac", "#7dd3fc", "#c4b5fd",
];

const STAMP_EMOJIS = ["👍", "❤️", "🔥", "⭐", "✅", "💡", "🚀", "👀"];

const ALLOWED_EXTENSIONS = new Set([
  "png", "jpg", "jpeg", "gif", "webp", "svg",
  "pdf", "docx", "xlsx", "csv", "md", "markdown", "txt", "json", "html", "htm", "xml", "yaml", "yml", "log",
]);

function extractGoogleSlidesEmbedUrl(text: string): string | null {
  const match = text.trim().match(/^https?:\/\/docs\.google\.com\/presentation\/d\/([a-zA-Z0-9_-]+)/);
  if (!match) return null;
  return `https://docs.google.com/presentation/d/${match[1]}/embed?start=false&loop=false&delayms=3000`;
}

function detectPastedKind(text: string, hasAttachment: boolean): "markdown" | "html" | "image" {
  if (hasAttachment) return "image";
  const trimmed = text.trim();
  if (extractGoogleSlidesEmbedUrl(trimmed)) return "html";
  if (/^(<!doctype\s+html|<html[\s>]|<div[\s>]|<section[\s>]|<style[\s>]|<svg[\s>]|<table[\s>])/i.test(trimmed)) {
    return "html";
  }
  return "markdown";
}

type AnnotationHistoryItem = {
  blockId: string;
  item: BoardAnnotation;
};

export default function InteractiveBoard({
  meeting,
  roomId,
  projectBoardCanvasId,
  workspaceId,
  boardTitle,
  blocks,
  stageId = "meeting-board-stage",
  disabled = false,
  presentationChatPanel,
  isAudienceWindow = false,
  externalSlideIndex,
  externalLayoutMode,
  externalPdfPage,
  onPresentationStateChange,
  fullWidth: controlledFullWidth,
  presenting: controlledPresenting,
  onPresentingChange,
  onOpenKnowledgeBase,
  onRegisterFlush,
}: {
  meeting?: Doc<"meetings">;
  roomId?: Id<"rooms">;
  projectBoardCanvasId?: Id<"projectCanvasItems">;
  workspaceId?: Id<"workspaces">;
  boardTitle?: string;
  blocks: GenericBoardBlock[];
  stageId?: string;
  disabled?: boolean;
  currentUserName?: string;
  presentationChatPanel?: React.ReactNode;
  isAudienceWindow?: boolean;
  externalSlideIndex?: number;
  externalLayoutMode?: PresentationLayoutMode;
  externalPdfPage?: number;
  onPresentationStateChange?: (state: {
    slideIndex: number;
    layoutMode: PresentationLayoutMode;
    pdfPage?: number;
  }) => void;
  fullWidth?: boolean;
  presenting?: boolean;
  onPresentingChange?: (presenting: boolean) => void;
  onOpenKnowledgeBase?: () => void;
  onRegisterFlush?: (fn: (() => Promise<boolean>) | null) => void;
}) {
  const meetingAddBlock = useMutation(api.meeting.addBlock);
  const meetingUploadUrl = useMutation(api.meeting.generateUploadUrl);
  const meetingUpdateMarkings = useMutation(api.meeting.updateBlockMarkings);
  const meetingDeleteBlock = useMutation(api.meeting.deleteBlock);

  const projectAddBlock = useMutation(api.project_board.addBlock);
  const projectUploadUrl = useMutation(api.project_board.generateUploadUrl);
  const projectUpdateMarkings = useMutation(api.project_board.updateBlockMarkings);
  const projectUpdateContent = useMutation(api.project_board.updateBlockContent);
  const projectDeleteBlock = useMutation(api.project_board.deleteBlock);
  const appendBlockToKnowledge = useMutation(api.room_brain.appendBlockToKnowledge);

  const boardId = useId();
  const bridge = useOptionalWorkspaceEditorBridge();
  const activeBlockIdRef = useRef<string | null>(null);
  const blockApplyMapRef = useRef<Map<string, (markdown: string) => () => void>>(new Map());
  const blockFlushMapRef = useRef<Map<string, () => Promise<boolean>>>(new Map());

  const handleActiveBlock = useCallback((blockId: string) => {
    activeBlockIdRef.current = blockId;
  }, []);

  const handleRegisterBlockApply = useCallback(
    (blockId: string, fn: ((markdown: string) => () => void) | null) => {
      if (fn) blockApplyMapRef.current.set(blockId, fn);
      else blockApplyMapRef.current.delete(blockId);
    },
    [],
  );

  const handleRegisterBlockFlush = useCallback(
    (blockId: string, fn: (() => Promise<boolean>) | null) => {
      if (fn) blockFlushMapRef.current.set(blockId, fn);
      else blockFlushMapRef.current.delete(blockId);
    },
    [],
  );

  const flushAllBoardBlocks = useCallback(async (): Promise<boolean> => {
    const fns = [...blockFlushMapRef.current.values()];
    if (fns.length === 0) return false;
    const results = await Promise.all(fns.map((fn) => fn().catch(() => false)));
    return results.some(Boolean);
  }, []);

  useEffect(() => {
    if (!onRegisterFlush) return;
    onRegisterFlush(flushAllBoardBlocks);
    return () => onRegisterFlush(null);
  }, [onRegisterFlush, flushAllBoardBlocks]);

  const isProjectMode = Boolean(projectBoardCanvasId);
  const activeWorkspaceId = workspaceId ?? meeting?.workspaceId;

  const saveMarkings = (blockId: string, annotationsJson: string) =>
    isProjectMode
      ? projectUpdateMarkings({ blockId: blockId as Id<"projectBoardBlocks">, annotationsJson })
      : meetingUpdateMarkings({ blockId: blockId as Id<"meetingBlocks">, annotationsJson });

  const [activeTool, setActiveTool] = useState<BoardTool>("select");
  const [outlineColor, setOutlineColor] = useState("#ef4444");
  const [fillColor, setFillColor] = useState<string | null>(null);
  const [strokeWidth, setStrokeWidth] = useState(6);
  const [activeEmoji, setActiveEmoji] = useState("👍");

  const [stampPopoverOpen, setStampPopoverOpen] = useState(false);
  const [fillPopoverOpen, setFillPopoverOpen] = useState(false);
  const [outlinePopoverOpen, setOutlinePopoverOpen] = useState(false);

  const [undoStack, setUndoStack] = useState<AnnotationHistoryItem[]>([]);
  const [redoStack, setRedoStack] = useState<AnnotationHistoryItem[]>([]);

  const [content, setContent] = useState("");
  const [attachedFile, setAttachedFile] = useState<{ name: string; file: File } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [saveCabinetOpen, setSaveCabinetOpen] = useState(false);
  const [pushingBlockId, setPushingBlockId] = useState<string | null>(null);
  const [internalPresenting, setInternalPresenting] = useState(false);
  const fullWidth = controlledFullWidth ?? false;
  const presenting = controlledPresenting ?? internalPresenting;
  const setPresenting = useCallback(
    (next: boolean) => {
      if (onPresentingChange) onPresentingChange(next);
      else setInternalPresenting(next);
    },
    [onPresentingChange],
  );
  const [slideIndex, setSlideIndex] = useState(0);
  const [layoutMode, setLayoutMode] = useState<PresentationLayoutMode>("slides");
  const [pdfPage, setPdfPage] = useState(1);
  const [pdfPageCounts, setPdfPageCounts] = useState<Record<string, number>>({});

  const resolvedRoomId =
    roomId ?? (blocks[0] as { roomId?: Id<"rooms"> } | undefined)?.roomId;
  const effectiveSlideIndex =
    typeof externalSlideIndex === "number" ? externalSlideIndex : slideIndex;
  const effectiveLayoutMode = externalLayoutMode ?? layoutMode;
  const safeSlideIndex =
    blocks.length === 0 ? 0 : Math.min(Math.max(0, effectiveSlideIndex), blocks.length - 1);
  const effectivePdfPage =
    typeof externalPdfPage === "number" ? Math.max(1, externalPdfPage) : pdfPage;
  const activeSlideBlock = blocks[safeSlideIndex] ?? null;
  const activePdfPageCount = activeSlideBlock ? (pdfPageCounts[activeSlideBlock._id] ?? 0) : 0;

  const broadcastState = useCallback(
    (nextSlideIndex: number, nextLayoutMode: PresentationLayoutMode, nextPdfPage?: number) => {
      if (!resolvedRoomId || isAudienceWindow) return;
      const ch = createPresentationChannel(String(resolvedRoomId));
      ch.post({
        type: "sync_state",
        canvasItemId: projectBoardCanvasId ? String(projectBoardCanvasId) : undefined,
        slideIndex: nextSlideIndex,
        layoutMode: nextLayoutMode,
        ...(typeof nextPdfPage === "number" ? { pdfPage: nextPdfPage } : {}),
      });
      ch.close();
    },
    [resolvedRoomId, isAudienceWindow, projectBoardCanvasId],
  );

  const updateSlideIndex = useCallback(
    (next: number, nextPdf = 1) => {
      const clamped =
        blocks.length === 0 ? 0 : Math.min(Math.max(0, next), blocks.length - 1);
      setSlideIndex(clamped);
      setPdfPage(nextPdf);
      onPresentationStateChange?.({
        slideIndex: clamped,
        layoutMode: effectiveLayoutMode,
        pdfPage: nextPdf,
      });
      broadcastState(clamped, effectiveLayoutMode, nextPdf);
    },
    [blocks.length, effectiveLayoutMode, onPresentationStateChange, broadcastState],
  );

  const updatePdfPage = useCallback(
    (nextPage: number) => {
      const clamped =
        activePdfPageCount > 0
          ? Math.min(activePdfPageCount, Math.max(1, nextPage))
          : Math.max(1, nextPage);
      setPdfPage(clamped);
      onPresentationStateChange?.({
        slideIndex: safeSlideIndex,
        layoutMode: effectiveLayoutMode,
        pdfPage: clamped,
      });
      broadcastState(safeSlideIndex, effectiveLayoutMode, clamped);
    },
    [
      activePdfPageCount,
      safeSlideIndex,
      effectiveLayoutMode,
      onPresentationStateChange,
      broadcastState,
    ],
  );

  const updateLayoutMode = useCallback(
    (nextMode: PresentationLayoutMode) => {
      setLayoutMode(nextMode);
      onPresentationStateChange?.({
        slideIndex: safeSlideIndex,
        layoutMode: nextMode,
        pdfPage: effectivePdfPage,
      });
      broadcastState(safeSlideIndex, nextMode, effectivePdfPage);
    },
    [safeSlideIndex, effectivePdfPage, onPresentationStateChange, broadcastState],
  );

  const handleStepKey = useCallback(
    (key: string): boolean => {
      if (effectiveLayoutMode !== "slides" || blocks.length === 0) return false;
      const isForward = key === "ArrowRight" || key === " " || key === "PageDown";
      const isBackward = key === "ArrowLeft" || key === "PageUp";

      if (activePdfPageCount > 1) {
        if (isForward && effectivePdfPage < activePdfPageCount) {
          updatePdfPage(effectivePdfPage + 1);
          return true;
        }
        if (isBackward && effectivePdfPage > 1) {
          updatePdfPage(effectivePdfPage - 1);
          return true;
        }
        if (blocks.length === 1 && (key === "Home" || key === "End")) {
          updatePdfPage(key === "Home" ? 1 : activePdfPageCount);
          return true;
        }
      }

      const nextIdx = stepSlideIndex(safeSlideIndex, blocks.length, key);
      if (nextIdx !== null) {
        if (nextIdx !== safeSlideIndex) {
          updateSlideIndex(nextIdx, 1);
        }
        return true;
      }
      return false;
    },
    [
      effectiveLayoutMode,
      blocks.length,
      activePdfPageCount,
      effectivePdfPage,
      safeSlideIndex,
      updatePdfPage,
      updateSlideIndex,
    ],
  );

  // Sync current state when a 2nd-monitor audience window asks for initial state.
  useEffect(() => {
    if (!resolvedRoomId || isAudienceWindow) return;
    const ch = createPresentationChannel(String(resolvedRoomId));
    const unsub = ch.subscribe((msg) => {
      if (msg.type === "request_state") {
        ch.post({
          type: "sync_state",
          canvasItemId: projectBoardCanvasId ? String(projectBoardCanvasId) : undefined,
          slideIndex: safeSlideIndex,
          layoutMode: effectiveLayoutMode,
          pdfPage: effectivePdfPage,
        });
      }
    });
    return () => {
      unsub();
      ch.close();
    };
  }, [
    resolvedRoomId,
    isAudienceWindow,
    projectBoardCanvasId,
    safeSlideIndex,
    effectiveLayoutMode,
    effectivePdfPage,
  ]);

  const resolvedBoardTitle = boardTitle || meeting?.title || "Interactive Screen";
  const handlePushBlockToKnowledge = async (targetBlock: GenericBoardBlock) => {
    if (!roomId || pushingBlockId) return;
    setPushingBlockId(targetBlock._id);
    try {
      const safeImageUrl =
        targetBlock.kind === "image" &&
        typeof targetBlock.resolvedFileUrl === "string" &&
        /^https?:\/\//i.test(targetBlock.resolvedFileUrl.trim())
          ? targetBlock.resolvedFileUrl.trim()
          : undefined;
      const res = await appendBlockToKnowledge({
        roomId,
        title: (targetBlock.title || resolvedBoardTitle || "Screen Block").slice(0, 120),
        kind: targetBlock.kind,
        content: targetBlock.content,
        presenterName: targetBlock.presenter?.name,
        fileMimeType: targetBlock.fileMimeType,
        ...(safeImageUrl ? { imageUrl: safeImageUrl } : {}),
      });
      const action = onOpenKnowledgeBase
        ? {
            label: "View KNOWLEDGE.md",
            onClick: () => onOpenKnowledgeBase(),
          }
        : undefined;
      if (res.skippedDuplicate) {
        toast.info("Already in KNOWLEDGE.md", { action });
      } else {
        toast.success(`Added "${targetBlock.title || "block"}" to KNOWLEDGE.md`, {
          action,
        });
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not add block to KNOWLEDGE.md"));
    } finally {
      setPushingBlockId(null);
    }
  };
  const handleExportPdf = useCallback(async () => {
    if (exportingPdf || blocks.length === 0) return;
    setExportingPdf(true);
    try {
      await flushAllBoardBlocks();
      const { exportBoardToPdf } = await import("../_lib/export-board-pdf.ts");
      const { filename, pageCount } = await exportBoardToPdf({
        title: resolvedBoardTitle,
        blocks,
      });
      toast.success(
        `Exported ${pageCount} ${pageCount === 1 ? "slide" : "slides"} to ${filename}`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not export PDF");
    } finally {
      setExportingPdf(false);
    }
  }, [exportingPdf, blocks, resolvedBoardTitle, flushAllBoardBlocks]);

  const handleOpenSecondMonitor = useCallback(() => {
    if (!activeWorkspaceId || !resolvedRoomId) {
      toast.info("Wait for the room to finish loading before projecting to a 2nd monitor.");
      return;
    }
    const popup = openSecondMonitorPresentation(
      String(activeWorkspaceId),
      String(resolvedRoomId),
      projectBoardCanvasId ? String(projectBoardCanvasId) : undefined,
    );
    if (!popup) {
      toast.error("Please allow popups for this site so the 2nd monitor window can open.");
      return;
    }
    broadcastState(safeSlideIndex, effectiveLayoutMode);
  }, [
    activeWorkspaceId,
    resolvedRoomId,
    projectBoardCanvasId,
    broadcastState,
    safeSlideIndex,
    effectiveLayoutMode,
  ]);

  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const prevBlockCountRef = useRef(blocks.length);

  useEffect(() => {
    if (blocks.length > prevBlockCountRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
    prevBlockCountRef.current = blocks.length;
  }, [blocks.length]);

  // Clear active board block when clicking empty space outside any board block,
  // while preserving it when clicking into the right-pane chat or quote overlay.
  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target;
      if (!(target instanceof Element)) return;
      if (
        target.closest("[data-board-block]") ||
        target.closest("[data-right-pane]") ||
        target.closest("[data-chat-composer]") ||
        target.closest("[data-quote-overlay]") ||
        target.closest("[role='dialog']") ||
        target.closest("[role='alertdialog']")
      ) {
        return;
      }
      activeBlockIdRef.current = null;
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, []);

  // Register InteractiveBoard as the active center-pane target for direct AI pushes.
  useEffect(() => {
    if (!bridge || disabled) return;
    return bridge.registerCenterPane({
      id: `interactive-board-${projectBoardCanvasId ?? meeting?._id ?? boardId}`,
      label: "Board",
      applyPush: async (payload) => {
        const activeId = activeBlockIdRef.current;
        if (activeId) {
          const applyFn = blockApplyMapRef.current.get(activeId);
          if (applyFn) {
            return applyFn(payload.markdown);
          }
        }

        const chunks = splitByTopHeadings(payload.markdown);
        if (chunks.length === 0) return;

        const createdIds: string[] = [];
        for (const chunk of chunks) {
          const firstLine = chunk.split("\n").find((l) => l.trim()) ?? "";
          const headingTitle = firstLine.replace(/^#{1,6}\s+/, "").trim().slice(0, 80);
          const blockTitle = headingTitle || payload.title || "AI Section";
          if (isProjectMode && projectBoardCanvasId) {
            const newId = await projectAddBlock({
              canvasItemId: projectBoardCanvasId,
              title: blockTitle,
              kind: "markdown",
              content: chunk,
            });
            if (typeof newId === "string") createdIds.push(newId);
          } else if (meeting) {
            const newId = await meetingAddBlock({
              meetingId: meeting._id,
              title: blockTitle,
              kind: "markdown",
              content: chunk,
            });
            if (typeof newId === "string") createdIds.push(newId);
          }
        }

        if (createdIds.length > 0) {
          return () => {
            for (const id of createdIds) {
              if (isProjectMode) {
                void projectDeleteBlock({ blockId: id as Id<"projectBoardBlocks"> }).catch(() => {});
              } else {
                void meetingDeleteBlock({ blockId: id as Id<"meetingBlocks"> }).catch(() => {});
              }
            }
          };
        }
      },
    });
  }, [
    bridge,
    disabled,
    boardId,
    isProjectMode,
    projectBoardCanvasId,
    meeting,
    projectAddBlock,
    meetingAddBlock,
    projectDeleteBlock,
    meetingDeleteBlock,
  ]);

  const handleAnnotationAdded = (blockId: string, item: BoardAnnotation) => {
    setUndoStack((prev) => [...prev, { blockId, item }]);
    setRedoStack([]);
  };

  const handleUndo = () => {
    const last = undoStack[undoStack.length - 1];
    if (!last) return;
    const block = blocks.find((b) => b._id === last.blockId);
    if (!block) return;
    let items: BoardAnnotation[];
    try {
      items = JSON.parse(block.annotationsJson || "[]");
    } catch {
      items = [];
    }
    const next = items.filter((a) => a.id !== last.item.id);
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, last]);
    void saveMarkings(block._id, JSON.stringify(next));
  };

  const handleRedo = () => {
    const entry = redoStack[redoStack.length - 1];
    if (!entry) return;
    const block = blocks.find((b) => b._id === entry.blockId);
    if (!block) return;
    let items: BoardAnnotation[];
    try {
      items = JSON.parse(block.annotationsJson || "[]");
    } catch {
      items = [];
    }
    const next = [...items, entry.item];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev, entry]);
    void saveMarkings(block._id, JSON.stringify(next));
  };

  const handleFileUpload = (file: File | undefined) => {
    if (!file) return;
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (ext === "doc" || file.type === "application/msword") {
      toast.error("Legacy .doc files are not supported — please save as .docx or .pdf first.");
      return;
    }
    if (ext === "xls" || file.type === "application/vnd.ms-excel") {
      toast.error("Legacy .xls files are not supported — please save as .xlsx or .csv first.");
      return;
    }
    if (!file.type.startsWith("image/") && file.type !== "application/pdf" && !ALLOWED_EXTENSIONS.has(ext)) {
      toast.error("Unsupported file. Allowed: Images, Word (.docx), PDF, Excel (.xlsx), Markdown, TXT, CSV, HTML, JSON.");
      return;
    }

    if (file.type.startsWith("image/") || file.type === "application/pdf" || ext === "pdf") {
      setAttachedFile({ name: file.name, file });
      return;
    }

    void parseDocumentFile(file)
      .then((parsed) => {
        setContent((prev) => (prev ? `${prev}\n\n${parsed.body}` : parsed.body));
        toast.success(`Loaded ${parsed.fileName}`);
      })
      .catch((error: unknown) => {
        toast.error(error instanceof Error ? error.message : `Could not read ${file.name}`);
      });
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith("image/")) {
        e.preventDefault();
        const file = item.getAsFile();
        if (file) handleFileUpload(file);
        return;
      }
    }
  };

  const handlePresentSubmit = async () => {
    if (submitting) return;
    if (!content.trim() && !attachedFile) return;

    const detectedKind = detectPastedKind(content, Boolean(attachedFile));
    const slidesEmbed = !attachedFile ? extractGoogleSlidesEmbedUrl(content) : null;
    setSubmitting(true);
    try {
      let fileStorageId: Id<"_storage"> | undefined;
      let fileMimeType: string | undefined;

      if (attachedFile && activeWorkspaceId) {
        const uploadUrl = isProjectMode
          ? await projectUploadUrl({ workspaceId: activeWorkspaceId })
          : await meetingUploadUrl({ workspaceId: activeWorkspaceId });
        const mime =
          attachedFile.file.type ||
          (attachedFile.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "application/octet-stream");
        const uploadRes = await fetch(uploadUrl, {
          method: "POST",
          headers: { "Content-Type": mime },
          body: attachedFile.file,
        });
        if (!uploadRes.ok) {
          throw new Error("Failed to upload file");
        }
        const json = (await uploadRes.json()) as { storageId: Id<"_storage"> };
        fileStorageId = json.storageId;
        fileMimeType = mime;
      }

      if (isProjectMode && projectBoardCanvasId) {
        await projectAddBlock({
          canvasItemId: projectBoardCanvasId,
          title: attachedFile?.name || (slidesEmbed ? "Google Slides" : "Presented Idea"),
          kind: detectedKind,
          content: slidesEmbed ?? content.trim(),
          fileStorageId,
          fileMimeType,
        });
      } else if (meeting) {
        await meetingAddBlock({
          meetingId: meeting._id,
          title: attachedFile?.name || (slidesEmbed ? "Google Slides" : "Presented Idea"),
          kind: detectedKind,
          content: slidesEmbed ?? content.trim(),
          fileStorageId,
          fileMimeType,
        });
      }
      setContent("");
      setAttachedFile(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to present");
    } finally {
      setSubmitting(false);
    }
  };

  const markingToolsCluster = (
    <div className="flex shrink-0 items-center gap-0.5">
      <Button
        type="button"
        size="icon"
        variant="ghost"
        title="Select & Scroll"
        onClick={() => setActiveTool("select")}
        className={cn(
          "size-7 rounded-md",
          activeTool === "select" && "border border-sky-500/80 bg-muted text-foreground",
        )}
      >
        <MousePointer2 className="size-4" strokeWidth={1.75} />
      </Button>

          <div className="mx-0.5 h-4 w-px bg-border/70" />

          {/* Emoji Stamp */}
          <Popover open={stampPopoverOpen} onOpenChange={setStampPopoverOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                title="Stamp Emoji"
                onClick={(e) => {
                  if (activeTool !== "stamp") {
                    e.preventDefault();
                    setActiveTool("stamp");
                  }
                }}
                className={cn(
                  "size-7 rounded-md",
                  activeTool === "stamp" && "border border-sky-500/80 bg-muted text-foreground",
                )}
              >
                {activeTool === "stamp" ? (
                  <span className="text-xs">{activeEmoji}</span>
                ) : (
                  <Smile className="size-4" strokeWidth={1.75} />
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-48 border-border bg-white p-2 text-neutral-900 shadow-2xl dark:bg-neutral-900 dark:text-neutral-100">
              <div className="grid grid-cols-4 gap-1">
                {STAMP_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      setActiveEmoji(emoji);
                      setActiveTool("stamp");
                      setStampPopoverOpen(false);
                    }}
                    className={cn(
                      "rounded-md py-1.5 text-lg hover:bg-muted",
                      activeEmoji === emoji && "bg-muted ring-1 ring-primary",
                    )}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>

          <div className="mx-0.5 h-4 w-px bg-border" />

          {/* Shape Tools: Rect, Circle, Line, Arrow */}
          <Button
            type="button"
            size="icon"
            variant="ghost"
            title="Rectangle"
            onClick={() => setActiveTool("rect")}
            className={cn(
              "size-7 rounded-md",
              activeTool === "rect" && "border border-sky-500/80 bg-muted text-foreground",
            )}
          >
            <Square className="size-4" strokeWidth={1.75} />
          </Button>

          <Button
            type="button"
            size="icon"
            variant="ghost"
            title="Circle / Oval"
            onClick={() => setActiveTool("circle")}
            className={cn(
              "size-7 rounded-md",
              activeTool === "circle" && "border border-sky-500/80 bg-muted text-foreground",
            )}
          >
            <Circle className="size-4" strokeWidth={1.75} />
          </Button>

          <Button
            type="button"
            size="icon"
            variant="ghost"
            title="Line"
            onClick={() => setActiveTool("line")}
            className={cn(
              "size-7 rounded-md",
              activeTool === "line" && "border border-sky-500/80 bg-muted text-foreground",
            )}
          >
            <Minus className="size-4 rotate-45" strokeWidth={1.75} />
          </Button>

          <Button
            type="button"
            size="icon"
            variant="ghost"
            title="Arrow"
            onClick={() => setActiveTool("arrow")}
            className={cn(
              "size-7 rounded-md",
              activeTool === "arrow" && "border border-sky-500/80 bg-muted text-foreground",
            )}
          >
            <ArrowUpLeft className="size-4" strokeWidth={1.75} />
          </Button>

          <div className="mx-0.5 h-4 w-px bg-border/70" />

          {/* Fill Dropdown */}
          <Popover open={fillPopoverOpen} onOpenChange={setFillPopoverOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 gap-1 rounded-md px-1.5 text-[11px] text-muted-foreground hover:text-foreground"
              >
                {fillColor ? (
                  <span style={{ backgroundColor: fillColor }} className="size-3 rounded-full border border-border" />
                ) : (
                  <Ban className="size-3" />
                )}
                <span>Fill</span>
                <ChevronDown className="size-2.5 opacity-70" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-64 border-border bg-white p-3.5 text-neutral-900 shadow-2xl dark:bg-neutral-900 dark:text-neutral-100">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold">Fill Colour</p>
                  <button
                    type="button"
                    onClick={() => {
                      setFillColor(null);
                      setFillPopoverOpen(false);
                    }}
                    className={cn(
                      "inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] hover:bg-muted",
                      fillColor === null && "bg-muted font-semibold",
                    )}
                  >
                    <Ban className="size-3" />
                    No Fill
                  </button>
                </div>
                <div className="grid grid-cols-6 gap-2">
                  {PALETTE_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => {
                        setFillColor(color);
                        setFillPopoverOpen(false);
                      }}
                      style={{ backgroundColor: color }}
                      className={cn(
                        "size-7 rounded-full border border-border/60 transition",
                        fillColor === color ? "scale-110 ring-2 ring-foreground ring-offset-2 ring-offset-background" : "hover:scale-105",
                      )}
                    />
                  ))}
                </div>
              </div>
            </PopoverContent>
          </Popover>

          {/* Outline Dropdown (Non-transparent ink + bolder line default) */}
          <Popover open={outlinePopoverOpen} onOpenChange={setOutlinePopoverOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 gap-1 rounded-md px-1.5 text-[11px] text-foreground"
              >
                <span
                  style={{ borderColor: outlineColor }}
                  className="size-3 rounded-full border-[2.5px]"
                />
                <span>Outline</span>
                <ChevronDown className="size-2.5 opacity-70" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-64 border-border bg-white p-3.5 text-neutral-900 shadow-2xl dark:bg-neutral-900 dark:text-neutral-100">
              <div className="space-y-3">
                <div>
                  <p className="mb-2 text-xs font-semibold">Outline Colours</p>
                  <div className="grid grid-cols-6 gap-2">
                    {PALETTE_COLORS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => setOutlineColor(color)}
                        style={{ backgroundColor: color }}
                        className={cn(
                          "size-7 rounded-full border border-border/60 transition",
                          outlineColor === color ? "scale-110 ring-2 ring-foreground ring-offset-2 ring-offset-background" : "hover:scale-105",
                        )}
                      />
                    ))}
                  </div>
                </div>

                <div className="space-y-2 border-t border-border pt-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold">Line Weight</p>
                    <span className="text-[11px] text-muted-foreground">{strokeWidth}px</span>
                  </div>
                  <svg viewBox="0 0 200 32" className="h-8 w-full">
                    <line
                      x1="12"
                      y1="16"
                      x2="188"
                      y2="16"
                      stroke={outlineColor}
                      strokeWidth={strokeWidth}
                      strokeLinecap="round"
                    />
                  </svg>
                  <input
                    type="range"
                    min={2}
                    max={14}
                    value={strokeWidth}
                    onChange={(e) => setStrokeWidth(Number(e.target.value))}
                    className="w-full accent-primary"
                  />
                </div>
              </div>
            </PopoverContent>
          </Popover>

          <div className="mx-0.5 h-4 w-px bg-border/70" />

          <Button
            type="button"
            size="icon"
            variant="ghost"
            title="Erase Annotation"
            onClick={() => setActiveTool("eraser")}
            className={cn(
              "size-7 rounded-md",
              activeTool === "eraser" && "border border-sky-500/80 bg-muted text-foreground",
            )}
          >
            <Eraser className="size-4" strokeWidth={1.75} />
          </Button>

          <Button
            type="button"
            size="icon"
            variant="ghost"
            title="Undo"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
            className="size-7 rounded-md"
          >
            <Undo2 className="size-4" strokeWidth={1.75} />
          </Button>

          <Button
            type="button"
            size="icon"
            variant="ghost"
            title="Redo"
            disabled={redoStack.length === 0}
            onClick={handleRedo}
            className="size-7 rounded-md"
          >
            <Redo2 className="size-4" strokeWidth={1.75} />
          </Button>
    </div>
  );

  const renderBoardBlockCard = (
    block: GenericBoardBlock,
    idx: number,
    wide = fullWidth,
    controlPdf = false,
    isPresentingCard = false,
  ) => (
    <BoardBlock
      key={block._id}
      block={block}
      index={idx}
      activeTool={presenting || isAudienceWindow ? activeTool : "select"}
      outlineColor={outlineColor}
      fillColor={fillColor}
      strokeWidth={strokeWidth}
      activeEmoji={activeEmoji}
      boardFullWidth={wide}
      presenting={isPresentingCard}
      pdfPage={controlPdf ? effectivePdfPage : undefined}
      onPdfPageChange={controlPdf ? updatePdfPage : undefined}
      onPdfPageCountChange={(count) => {
        setPdfPageCounts((prev) =>
          prev[block._id] === count ? prev : { ...prev, [block._id]: count },
        );
      }}
      onAnnotationAdded={handleAnnotationAdded}
      onUpdateMarkings={saveMarkings}
      onActiveBlock={handleActiveBlock}
      onRegisterApplyPush={handleRegisterBlockApply}
      onRegisterFlush={handleRegisterBlockFlush}
      saveToLibraryTitle={roomId ? "Add to KNOWLEDGE.md" : undefined}
      savingToLibrary={pushingBlockId === block._id}
      onSaveToLibrary={
        roomId ? (targetBlock) => void handlePushBlockToKnowledge(targetBlock) : undefined
      }
      onUpdateContent={
        isProjectMode
          ? (id, patch) => projectUpdateContent({ blockId: id as Id<"projectBoardBlocks">, ...patch })
          : undefined
      }
      onDelete={
        isProjectMode
          ? (id) => projectDeleteBlock({ blockId: id as Id<"projectBoardBlocks"> })
          : undefined
      }
    />
  );

  if (presenting || isAudienceWindow) {
    const isSinglePdfDeck = blocks.length === 1 && activePdfPageCount > 1;
    const toolbarSlideCount = isSinglePdfDeck ? activePdfPageCount : blocks.length;
    const toolbarSlideIndex = isSinglePdfDeck ? effectivePdfPage - 1 : safeSlideIndex;
    const handleToolbarSlideChange = (idx: number) => {
      if (isSinglePdfDeck) {
        updatePdfPage(idx + 1);
      } else {
        updateSlideIndex(idx);
      }
    };
    const canStepBackward = isSinglePdfDeck ? effectivePdfPage > 1 : safeSlideIndex > 0 || (activePdfPageCount > 1 && effectivePdfPage > 1);
    const canStepForward = isSinglePdfDeck
      ? effectivePdfPage < activePdfPageCount
      : safeSlideIndex < blocks.length - 1 || (activePdfPageCount > 1 && effectivePdfPage < activePdfPageCount);

    return (
      <PresentationOverlayShell
        open
        stageId={stageId}
        onExit={() => {
          if (isAudienceWindow) {
            window.close();
          } else {
            setPresenting(false);
          }
        }}
        markingToolbar={markingToolsCluster}
        chatPanel={!isAudienceWindow ? presentationChatPanel : undefined}
        slideCount={toolbarSlideCount}
        slideIndex={toolbarSlideIndex}
        onChangeSlideIndex={handleToolbarSlideChange}
        onStepKey={handleStepKey}
        layoutMode={effectiveLayoutMode}
        onChangeLayoutMode={updateLayoutMode}
        isAudienceWindow={isAudienceWindow}
        onExportPdf={blocks.length > 0 ? () => void handleExportPdf() : undefined}
        exportingPdf={exportingPdf}
        onOpenSecondMonitor={
          activeWorkspaceId && resolvedRoomId ? handleOpenSecondMonitor : undefined
        }
      >
        <div
          id={isAudienceWindow ? `${stageId}-audience` : `${stageId}-present`}
          className="relative flex min-h-0 flex-1 flex-col bg-background px-4 py-4 sm:px-8 sm:py-5"
        >
          {blocks.length === 0 ? (
            <div className="m-auto flex max-w-lg flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-muted/15 px-8 py-16 text-center">
              <Layers className="mb-3 size-9 text-muted-foreground/60" />
              <h3 className="text-base font-semibold text-foreground">
                Presentation Stage Ready
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Add blocks on the board or ask an AI agent in chat to display content here live.
              </p>
            </div>
          ) : effectiveLayoutMode === "slides" && activeSlideBlock ? (
            <div className="relative mx-auto flex min-h-0 w-full max-w-none flex-1 flex-col">
              {renderBoardBlockCard(activeSlideBlock, safeSlideIndex, true, true, true)}

              {(blocks.length > 1 || activePdfPageCount > 1) && (
                <>
                  <button
                    type="button"
                    disabled={!canStepBackward}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      handleStepKey("ArrowLeft");
                    }}
                    aria-label="Previous slide"
                    className="fixed top-1/2 left-4 z-[61] -translate-y-1/2 cursor-pointer rounded-full border border-border/70 bg-card/80 p-2 text-muted-foreground shadow-lg backdrop-blur transition hover:bg-card hover:text-foreground disabled:pointer-events-none disabled:opacity-20"
                  >
                    <ChevronLeft className="size-5" />
                  </button>
                  <button
                    type="button"
                    disabled={!canStepForward}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      handleStepKey("ArrowRight");
                    }}
                    aria-label="Next slide"
                    style={{ right: "calc(var(--presentation-chat-width, 0px) + 2.25rem)" }}
                    className="fixed top-1/2 z-[61] -translate-y-1/2 cursor-pointer rounded-full border border-border/70 bg-card/80 p-2 text-muted-foreground shadow-lg backdrop-blur transition hover:bg-card hover:text-foreground disabled:pointer-events-none disabled:opacity-20"
                  >
                    <ChevronRight className="size-5" />
                  </button>
                </>
              )}

              <div className="mt-2.5 flex shrink-0 items-center justify-center gap-2 text-[11px] text-muted-foreground">
                <span>
                  Slide {toolbarSlideIndex + 1} of {toolbarSlideCount}
                </span>
                <span className="opacity-50">·</span>
                <span>Use ← / → / Space · Pinch to zoom · Esc to exit</span>
              </div>
            </div>
          ) : (
            <div className="mx-auto w-full max-w-none space-y-6">
              {blocks.map((block, idx) => renderBoardBlockCard(block, idx, true, false, true))}
            </div>
          )}
        </div>
      </PresentationOverlayShell>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      {/* Continuously Scrolling Board */}
      <div id={stageId} className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
        {blocks.length === 0 ? (
          <div className="mx-auto flex max-w-lg flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-muted/15 px-6 py-16 text-center">
            <Layers className="mb-3 size-8 text-muted-foreground/60" />
            <h3 className="text-sm font-semibold text-foreground">Interactive Screen is Ready</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Presenters take turns adding blocks underneath. Type an idea below or ask an AI agent in chat to present.
            </p>
          </div>
        ) : (
          <div className="w-full max-w-none space-y-5">
            {blocks.map((block, idx) => renderBoardBlockCard(block, idx, fullWidth))}
            <div ref={bottomRef} className="h-2" />
          </div>
        )}
      </div>

      {/* Slim Auto-Detecting Bottom Composer */}
      {!disabled && !isAudienceWindow && (
      <div className="min-h-[6.375rem] shrink-0 border-t border-border/60 bg-background/95 px-3 pt-2 pb-3">
        <div className="mx-auto max-w-4xl space-y-2">
          {attachedFile && (
            <div className="inline-flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-xs">
              <span className="max-w-[240px] truncate font-medium text-foreground">{attachedFile.name}</span>
              <button
                type="button"
                onClick={() => setAttachedFile(null)}
                className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                title="Remove file"
              >
                <X className="size-3" />
              </button>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept={`image/*,${ACCEPTED_DOCUMENT_EXTENSIONS}`}
            className="hidden"
            onChange={(e) => {
              handleFileUpload(e.target.files?.[0]);
              e.target.value = "";
            }}
          />

          <div className="rounded-2xl border border-border bg-background transition-colors focus-within:border-primary/60">
            <Textarea
              value={content}
              onPaste={handlePaste}
              onChange={(e) => setContent(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void handlePresentSubmit();
                }
              }}
              placeholder="Paste text, HTML, an image, or a Google Slides link — or upload a PDF/file..."
              className="max-h-40 min-h-11 resize-none border-0 bg-transparent px-3.5 pt-2.5 pb-1 shadow-none focus-visible:ring-0 dark:bg-transparent"
            />
            <div className="flex items-center justify-between px-2 pb-2">
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  onClick={() => fileInputRef.current?.click()}
                  title="Upload file (Images, Word .docx, PDF, Excel, HTML, Markdown, TXT, CSV, JSON)"
                  className="size-7 shrink-0 cursor-pointer rounded-full text-muted-foreground hover:text-foreground"
                >
                  <Paperclip className="size-4" strokeWidth={1.75} />
                </Button>
                {blocks.length > 0 && (
                  <>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      disabled={exportingPdf}
                      data-testid="export-board-pdf"
                      title="Export Presentation as PDF"
                      aria-label="Export Presentation as PDF"
                      onClick={() => void handleExportPdf()}
                      className="size-7 shrink-0 cursor-pointer rounded-full text-muted-foreground hover:text-foreground"
                    >
                      {exportingPdf ? (
                        <Loader2 className="size-4 animate-spin" strokeWidth={1.75} />
                      ) : (
                        <FileDown className="size-4" strokeWidth={1.75} />
                      )}
                    </Button>
                    {roomId && (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        disabled={disabled}
                        data-testid="send-board-to-cabinet"
                        title="Save to Library"
                        aria-label="Save to Library"
                        onClick={() => {
                          void flushAllBoardBlocks();
                          setSaveCabinetOpen(true);
                        }}
                        className="size-7 shrink-0 cursor-pointer rounded-full text-muted-foreground hover:text-foreground"
                      >
                        <FolderPlus className="size-4" strokeWidth={1.75} />
                      </Button>
                    )}
                  </>
                )}
              </div>

              <Button
                type="button"
                size="icon"
                disabled={submitting || (!content.trim() && !attachedFile)}
                onClick={() => void handlePresentSubmit()}
                title="Present on Board"
                className="size-7 shrink-0 cursor-pointer rounded-full"
              >
                <ArrowUp className="size-4" strokeWidth={1.75} />
              </Button>
            </div>
          </div>
        </div>
      </div>
      )}

      {roomId && (
        <SaveToFileCabinetDialog
          open={saveCabinetOpen}
          onOpenChange={setSaveCabinetOpen}
          roomId={roomId}
          source={
            saveCabinetOpen
              ? {
                  kind: "board",
                  title: resolvedBoardTitle,
                  blocks,
                  sourceCanvasItemId: projectBoardCanvasId,
                }
              : null
          }
        />
      )}
    </div>
  );
}
