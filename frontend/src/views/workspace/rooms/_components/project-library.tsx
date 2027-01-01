import { useMemo, useRef, useState } from "react";
import { useAction, useConvex, useMutation, useQuery } from "convex/react";
import {
  Archive,
  BookOpen,
  Brain,
  Check,
  ExternalLink,
  FileCode2,
  FileText,
  FolderOpen,
  Globe,
  Lock,
  Pencil,
  Plus,
  Presentation,
  Search,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Doc, Id } from "@/convex/_generated/dataModel.d.ts";
import { FILE_CABINET_FOLDERS, PROJECT_LIMITS } from "@/convex/lib/project_context.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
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
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import {
  ACCEPTED_DOCUMENT_EXTENSIONS,
  formatFileSize,
  parseAndUploadDocument,
} from "@/lib/document-parser.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import {
  buildCanvasItemSaveSource,
  saveCabinetSourceToLibrary,
} from "@/lib/save-cabinet-source.ts";
import { cn } from "@/lib/utils.ts";
import type { MeetingVaultEntry } from "./room-file-cabinet.tsx";

type LibrarySectionKey = "kb" | "room-files";

type DragPayload =
  | {
      kind: "doc";
      docId: Id<"projectDocs">;
      title: string;
      sourceSection: LibrarySectionKey;
    }
  | {
      kind: "canvas";
      itemId: Id<"projectCanvasItems">;
      title: string;
      sourceSection: "room-files";
    };

const DRAG_MIME_TYPE = "application/x-library-item";

function formatKnowledgeIndicator(markdown: string | undefined): string {
  const trimmed = (markdown ?? "").trim();
  if (!trimmed) return "Empty";
  const sections = (trimmed.match(/^#{1,3}\s+/gm) ?? []).length;
  if (sections > 0) {
    return `${sections} ${sections === 1 ? "section" : "sections"} · ${trimmed.length.toLocaleString()} chars`;
  }
  return `${trimmed.length.toLocaleString()} chars`;
}

function CanvasKindIcon({ kind }: { kind: Doc<"projectCanvasItems">["kind"] }) {
  if (kind === "board") return <Presentation className="size-4 shrink-0 text-primary" />;
  if (kind === "web" || kind === "code") return <Globe className="size-4 shrink-0 text-sky-500" />;
  return <FileText className="size-4 shrink-0 text-muted-foreground" />;
}

export default function ProjectLibrary({
  room,
  archived,
  isMeeting = false,
  allowBoard = true,
  canvasItems,
  meetingVault = [],
  onSelectCanvasItem,
  onAddCanvasItem,
  onRemoveCanvasItem,
  onOpenSystemFile,
  onOpenDocViewer,
  onDeleteVaultEntry,
}: {
  room: {
    _id: Id<"rooms">;
    roomKind?: "project" | "meeting" | "lounge" | "app";
    name: string;
    status?: "active" | "archived";
    ownerType?: "client" | "internal";
  };
  archived: boolean;
  isMeeting?: boolean;
  allowBoard?: boolean;
  canvasItems: Doc<"projectCanvasItems">[];
  meetingVault?: MeetingVaultEntry[];
  onSelectCanvasItem: (id: Id<"projectCanvasItems">) => void;
  onAddCanvasItem: (kind: "board" | "doc" | "web") => void;
  onRemoveCanvasItem?: (id: Id<"projectCanvasItems">) => Promise<void>;
  onOpenSystemFile: (section: "room-md" | "memory-md" | "knowledge-md") => void;
  onOpenDocViewer: (docId: Id<"projectDocs">, title: string) => void;
  onDeleteVaultEntry?: (vaultId: Id<"meetingVault">) => Promise<void>;
}) {
  const convex = useConvex();
  const brain = useQuery(api.room_brain.getRoomBrain, { roomId: room._id });
  const docs = useQuery(api.projects.listDocs, { roomId: room._id });

  const addDoc = useMutation(api.projects.addDoc);
  const renameDoc = useMutation(api.projects.renameDoc);
  const removeDoc = useMutation(api.projects.removeDoc);
  const moveDocToFolder = useMutation(api.projects.moveDocToFolder);
  const openDocInCanvas = useMutation(api.projects.openDocInCanvas);
  const updateCanvasItem = useMutation(api.projects.updateCanvasItem);
  const generateUploadUrl = useMutation(api.knowledge.generateUploadUrl);
  const importWebsiteToKnowledgeBase = useAction(api.projects.importWebsiteToKnowledgeBase);

  const [searchQuery, setSearchQuery] = useState("");
  const [uploadingFile, setUploadingFile] = useState(false);
  const [openingDocId, setOpeningDocId] = useState<Id<"projectDocs"> | null>(null);
  const [movingDocId, setMovingDocId] = useState<Id<"projectDocs"> | null>(null);
  const [savingCanvasToKbId, setSavingCanvasToKbId] = useState<Id<"projectCanvasItems"> | null>(
    null,
  );
  const [renamingKey, setRenamingKey] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [renamingBusy, setRenamingBusy] = useState(false);
  const [websiteDialogOpen, setWebsiteDialogOpen] = useState(false);
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [websiteTitle, setWebsiteTitle] = useState("");
  const [importingWebsite, setImportingWebsite] = useState(false);
  const [dragOverSection, setDragOverSection] = useState<LibrarySectionKey | null>(null);
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const dragPayloadRef = useRef<DragPayload | null>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const visibleCanvasItems = useMemo(
    () => (allowBoard ? canvasItems : canvasItems.filter((i) => i.kind !== "board")),
    [allowBoard, canvasItems],
  );

  const unlinkedCanvasItems = useMemo(() => {
    const savedDocIds = new Set((docs ?? []).map((d) => String(d._id)));
    return visibleCanvasItems.filter(
      (item) => !(item.sourceDocId && savedDocIds.has(String(item.sourceDocId))),
    );
  }, [visibleCanvasItems, docs]);

  const q = searchQuery.trim().toLowerCase();

  const filteredCanvasItems = useMemo(
    () =>
      q
        ? unlinkedCanvasItems.filter((i) => i.title.toLowerCase().includes(q))
        : unlinkedCanvasItems,
    [q, unlinkedCanvasItems],
  );

  const filteredDocs = useMemo(() => {
    const list = docs ?? [];
    if (!q) return list;
    return list.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        (d.fileName ?? "").toLowerCase().includes(q) ||
        (d.summary ?? "").toLowerCase().includes(q),
    );
  }, [docs, q]);

  const knowledgeBaseDocs = useMemo(
    () =>
      filteredDocs.filter(
        (d) => (d.folder ?? FILE_CABINET_FOLDERS.sourceDocs) === FILE_CABINET_FOLDERS.sourceDocs,
      ),
    [filteredDocs],
  );

  const roomFileDocs = useMemo(
    () =>
      filteredDocs.filter(
        (d) => (d.folder ?? FILE_CABINET_FOLDERS.sourceDocs) !== FILE_CABINET_FOLDERS.sourceDocs,
      ),
    [filteredDocs],
  );

  const filteredVault = useMemo(() => {
    if (!isMeeting) return [];
    if (!q) return meetingVault;
    return meetingVault.filter((v) => v.title.toLowerCase().includes(q));
  }, [isMeeting, meetingVault, q]);

  const pendingRulesCount = brain?.pendingRuleProposals.length ?? 0;
  const activeMemoriesCount = (brain?.memories ?? []).length;
  const isIsolated = brain?.isolationMode === "isolated_client";
  const knowledgeIndicator = formatKnowledgeIndicator(brain?.roomKnowledgeMarkdown);

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0 || archived) return;
    setUploadingFile(true);
    try {
      for (const file of Array.from(files)) {
        const uploaded = await parseAndUploadDocument(file, generateUploadUrl);
        await addDoc({
          roomId: room._id,
          title: uploaded.title,
          body: uploaded.body,
          fileName: uploaded.fileName,
          mimeType: uploaded.mimeType,
          fileSize: uploaded.fileSize,
          storageId: uploaded.storageId as Id<"_storage">,
          folder: FILE_CABINET_FOLDERS.sourceDocs,
        });
      }
      toast.success(
        files.length === 1
          ? `Uploaded ${files[0].name} to Knowledge Base`
          : `Uploaded ${files.length} files to Knowledge Base`,
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not upload file"));
    } finally {
      setUploadingFile(false);
    }
  };

  const handleMoveDoc = async (
    docId: Id<"projectDocs">,
    title: string,
    targetFolder: string,
  ) => {
    if (archived || movingDocId) return;
    setMovingDocId(docId);
    try {
      await moveDocToFolder({ docId, folder: targetFolder });
      toast.success(
        targetFolder === FILE_CABINET_FOLDERS.sourceDocs
          ? `Moved "${title}" to Knowledge Base`
          : `Moved "${title}" to Room Files`,
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not move file"));
    } finally {
      setMovingDocId(null);
    }
  };

  const handleSaveCanvasToKb = async (item: Doc<"projectCanvasItems">) => {
    if (archived || savingCanvasToKbId) return;
    setSavingCanvasToKbId(item._id);
    try {
      const blocks =
        item.kind === "board"
          ? await convex.query(api.project_board.listBlocks, {
              canvasItemId: item._id,
            })
          : [];
      const source = buildCanvasItemSaveSource(item, blocks);
      const saved = await saveCabinetSourceToLibrary({
        roomId: room._id,
        source,
        title: item.title,
        folder: FILE_CABINET_FOLDERS.sourceDocs,
        addDoc,
        generateUploadUrl,
      });
      toast.success(`Saved "${saved.title}" to Knowledge Base`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save to Knowledge Base"));
    } finally {
      setSavingCanvasToKbId(null);
    }
  };

  const handleImportWebsite = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = websiteUrl.trim();
    if (!trimmedUrl || importingWebsite || archived) return;
    setImportingWebsite(true);
    try {
      const res = await importWebsiteToKnowledgeBase({
        roomId: room._id,
        url: trimmedUrl,
        ...(websiteTitle.trim() ? { title: websiteTitle.trim() } : {}),
      });
      if (res.ok) {
        toast.success(`Imported "${res.title}" to Knowledge Base`);
        setWebsiteUrl("");
        setWebsiteTitle("");
        setWebsiteDialogOpen(false);
      } else {
        toast.error(res.error || "Could not import website");
      }
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not import website"));
    } finally {
      setImportingWebsite(false);
    }
  };

  const handleDragStart = (
    e: React.DragEvent<HTMLElement>,
    payload: DragPayload,
    itemKey: string,
  ) => {
    if (archived) {
      e.preventDefault();
      return;
    }
    dragPayloadRef.current = payload;
    setDraggingKey(itemKey);
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData(DRAG_MIME_TYPE, JSON.stringify(payload));
      e.dataTransfer.setData("text/plain", payload.title);
    }
  };

  const readDragPayload = (e: React.DragEvent<HTMLElement>): DragPayload | null => {
    const raw = e.dataTransfer?.getData(DRAG_MIME_TYPE);
    if (raw) {
      try {
        return JSON.parse(raw) as DragPayload;
      } catch {
        // Fall back to in-memory payload
      }
    }
    return dragPayloadRef.current;
  };

  const handleDragOver = (e: React.DragEvent<HTMLElement>, targetSection: LibrarySectionKey) => {
    if (archived) return;
    e.preventDefault();
    const payload = dragPayloadRef.current;
    if (payload && payload.sourceSection === targetSection) {
      return;
    }
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = "move";
    }
    setDragOverSection((prev) => (prev === targetSection ? prev : targetSection));
  };

  const handleDragLeave = (e: React.DragEvent<HTMLElement>, targetSection: LibrarySectionKey) => {
    if (e.relatedTarget && e.currentTarget.contains(e.relatedTarget as Node)) {
      return;
    }
    setDragOverSection((prev) => (prev === targetSection ? null : prev));
  };

  const handleDrop = (e: React.DragEvent<HTMLElement>, targetSection: LibrarySectionKey) => {
    e.preventDefault();
    setDragOverSection(null);
    const payload = readDragPayload(e);
    dragPayloadRef.current = null;
    setDraggingKey(null);
    if (archived || !payload || payload.sourceSection === targetSection) {
      return;
    }
    if (payload.kind === "doc") {
      const targetFolder =
        targetSection === "kb"
          ? FILE_CABINET_FOLDERS.sourceDocs
          : FILE_CABINET_FOLDERS.exports;
      void handleMoveDoc(payload.docId, payload.title, targetFolder);
      return;
    }
    if (payload.kind === "canvas" && targetSection === "kb") {
      const item = visibleCanvasItems.find((i) => i._id === payload.itemId);
      if (item) {
        void handleSaveCanvasToKb(item);
      }
    }
  };

  const handleDragEnd = () => {
    dragPayloadRef.current = null;
    setDraggingKey(null);
    setDragOverSection(null);
  };

  const handleOpenDoc = async (doc: NonNullable<typeof docs>[number]) => {
    const isPdf = Boolean(
      doc.mimeType?.toLowerCase().includes("pdf") ||
        doc.fileName?.toLowerCase().endsWith(".pdf"),
    );
    if (isPdf) {
      onOpenDocViewer(doc._id, doc.title);
      return;
    }
    setOpeningDocId(doc._id);
    try {
      const res = await openDocInCanvas({ docId: doc._id });
      onSelectCanvasItem(res.itemId);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not open file in editor"));
    } finally {
      setOpeningDocId(null);
    }
  };

  const handleCommitRename = async (
    target:
      | { type: "canvas"; id: Id<"projectCanvasItems"> }
      | { type: "doc"; id: Id<"projectDocs"> },
  ) => {
    const trimmed = renameDraft.trim();
    if (!trimmed || renamingBusy || archived) return;
    setRenamingBusy(true);
    try {
      if (target.type === "doc") {
        await renameDoc({ docId: target.id, title: trimmed });
      } else {
        await updateCanvasItem({ itemId: target.id, title: trimmed });
      }
      setRenamingKey(null);
      toast.success(`Renamed to "${trimmed}"`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not rename file"));
    } finally {
      setRenamingBusy(false);
    }
  };

  const totalRoomFiles =
    filteredCanvasItems.length + roomFileDocs.length + filteredVault.length;

  const renderDocRow = (
    doc: NonNullable<typeof docs>[number],
    section: LibrarySectionKey,
  ) => {
    const key = `doc:${doc._id}`;
    const isRenaming = renamingKey === key;
    const isOpening = openingDocId === doc._id;

    if (isRenaming) {
      return (
        <div key={key} className="flex items-center gap-1.5 rounded-lg bg-muted/40 px-2.5 py-1.5">
          <FileText className="size-4 shrink-0 text-muted-foreground" />
          <Input
            value={renameDraft}
            maxLength={PROJECT_LIMITS.docTitle}
            onChange={(e) => setRenameDraft(e.target.value)}
            autoFocus
            className="h-7 flex-1 text-xs"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void handleCommitRename({ type: "doc", id: doc._id });
              } else if (e.key === "Escape") {
                setRenamingKey(null);
              }
            }}
          />
          <Button
            type="button"
            size="icon"
            variant="ghost"
            disabled={!renameDraft.trim() || renamingBusy}
            onClick={() => void handleCommitRename({ type: "doc", id: doc._id })}
            aria-label="Save name"
            className="size-7 shrink-0"
          >
            <Check className="size-3.5" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            onClick={() => setRenamingKey(null)}
            aria-label="Cancel rename"
            className="size-7 shrink-0"
          >
            <X className="size-3.5" />
          </Button>
        </div>
      );
    }

    return (
      <div
        key={key}
        draggable={!archived}
        onDragStart={(e) =>
          handleDragStart(
            e,
            {
              kind: "doc",
              docId: doc._id,
              title: doc.title,
              sourceSection: section,
            },
            key,
          )
        }
        onDragEnd={handleDragEnd}
        className={cn(
          "group flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 transition-colors hover:bg-muted",
          draggingKey === key && "opacity-50",
        )}
      >
        <button
          type="button"
          disabled={isOpening}
          onClick={() => void handleOpenDoc(doc)}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
        >
          {isOpening ? (
            <Spinner className="size-4 shrink-0" />
          ) : doc.itemKind === "board_state" ? (
            <Presentation className="size-4 shrink-0 text-primary" />
          ) : doc.itemKind === "agent_blueprint" ? (
            <FileCode2 className="size-4 shrink-0 text-purple-500" />
          ) : doc.itemKind === "web_snapshot" || doc.itemKind === "browser_state" || doc.sourceUrl ? (
            <Globe className="size-4 shrink-0 text-sky-500" />
          ) : (
            <FileText className="size-4 shrink-0 text-muted-foreground" />
          )}
          <span className="truncate text-xs font-medium text-foreground">
            {doc.title}
          </span>
          {doc.itemKind === "board_state" && (
            <Badge variant="secondary" className="hidden text-[10px] sm:inline-flex">
              Saved Interactive Screen
            </Badge>
          )}
          {doc.itemKind === "browser_state" && (
            <Badge variant="secondary" className="hidden text-[10px] sm:inline-flex">
              Saved Browser
            </Badge>
          )}
          {doc.sourceUrl && doc.itemKind !== "browser_state" && (
            <Badge variant="outline" className="hidden text-[10px] sm:inline-flex">
              Web
            </Badge>
          )}
          {doc.fileSize && (
            <span className="hidden text-[11px] text-muted-foreground sm:inline">
              {formatFileSize(doc.fileSize)}
            </span>
          )}
        </button>

        {!archived && (
          <div className="flex shrink-0 items-center gap-1 opacity-75 transition-opacity group-hover:opacity-100">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              title="Rename"
              aria-label={`Rename ${doc.title}`}
              onClick={() => {
                setRenamingKey(key);
                setRenameDraft(doc.title);
              }}
              className="size-7 cursor-pointer text-muted-foreground hover:text-foreground"
            >
              <Pencil className="size-3.5" />
            </Button>
            <ConfirmDeleteButton
              itemName={doc.title}
              itemType="file"
              className="size-7 text-muted-foreground hover:text-destructive"
              onConfirm={async () => {
                await removeDoc({ docId: doc._id });
                toast.success(`Deleted "${doc.title}"`);
              }}
            />
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      data-testid="project-library-view"
      className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 px-4 py-6 md:px-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <FolderOpen className="size-5 text-primary" />
            <h1 className="text-xl font-semibold tracking-tight md:text-2xl">
              Library
            </h1>
          </div>
          <p className="pt-0.5 text-xs text-muted-foreground">
            All documents, notes, and files for {room.name} live here. Click any item to open and edit it.
          </p>
        </div>

        {!archived && (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={uploadingFile}
              onClick={() => uploadInputRef.current?.click()}
              className="h-8 cursor-pointer gap-1.5 text-xs"
            >
              {uploadingFile ? <Spinner className="size-3.5" /> : <Upload className="size-3.5" />}
              Upload
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  size="sm"
                  data-testid="library-new-menu-trigger"
                  className="h-8 cursor-pointer gap-1 text-xs"
                >
                  <Plus className="size-3.5" />
                  <span>New</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48 bg-background">
                <DropdownMenuItem
                  className="cursor-pointer gap-2 text-xs"
                  onSelect={() => onAddCanvasItem("doc")}
                >
                  <FileText className="size-3.5" />
                  New Document
                </DropdownMenuItem>
                {allowBoard && (
                  <DropdownMenuItem
                    className="cursor-pointer gap-2 text-xs"
                    onSelect={() => onAddCanvasItem("board")}
                  >
                    <Presentation className="size-3.5 text-primary" />
                    New Interactive Screen
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem
                  className="cursor-pointer gap-2 text-xs"
                  onSelect={() => onAddCanvasItem("web")}
                >
                  <Globe className="size-3.5 text-sky-500" />
                  New Browser View
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  data-testid="library-new-website-kb"
                  className="cursor-pointer gap-2 text-xs"
                  onSelect={() => setWebsiteDialogOpen(true)}
                >
                  <Globe className="size-3.5 text-primary" />
                  Website to Knowledge Base
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="cursor-pointer gap-2 text-xs"
                  onSelect={() => uploadInputRef.current?.click()}
                >
                  <Upload className="size-3.5 text-primary" />
                  Upload File...
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>

      <input
        ref={uploadInputRef}
        type="file"
        multiple
        accept={ACCEPTED_DOCUMENT_EXTENSIONS}
        className="hidden"
        onChange={(e) => {
          void handleUploadFiles(e.target.files);
          e.target.value = "";
        }}
      />

      {/* Search */}
      <div className="relative flex items-center">
        <Search className="pointer-events-none absolute left-3 size-3.5 text-muted-foreground" />
        <Input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Filter files..."
          aria-label="Filter library"
          className="h-9 bg-background pl-9 text-xs"
        />
      </div>

      {/* Single-Pane Root List */}
      <div className="divide-y overflow-hidden rounded-xl border bg-card">
        {/* SYSTEM FILES */}
        <div className="p-3">
          <p className="px-2 pb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            System Files
          </p>
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => onOpenSystemFile("room-md")}
              className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors hover:bg-muted"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                {isIsolated ? (
                  <Lock className="size-4 shrink-0 text-amber-500" />
                ) : (
                  <FileText className="size-4 shrink-0 text-primary" />
                )}
                <span className="truncate font-mono text-xs font-medium">ROOM.md</span>
                <span className="hidden text-[11px] text-muted-foreground sm:inline">
                  Room rules &amp; instructions
                </span>
              </span>
              {pendingRulesCount > 0 && (
                <Badge className="h-4 px-1.5 text-[10px]">{pendingRulesCount}</Badge>
              )}
            </button>

            <button
              type="button"
              onClick={() => onOpenSystemFile("memory-md")}
              className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors hover:bg-muted"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <Brain className="size-4 shrink-0 text-primary" />
                <span className="truncate font-mono text-xs font-medium">MEMORY.md</span>
                <span className="hidden text-[11px] text-muted-foreground sm:inline">
                  Pinned facts &amp; decisions
                </span>
              </span>
              <span className="text-[11px] text-muted-foreground">{activeMemoriesCount}</span>
            </button>
          </div>
        </div>

        {/* KNOWLEDGE BASE */}
        <div
          data-testid="library-dropzone-knowledge-base"
          onDragOver={(e) => handleDragOver(e, "kb")}
          onDragLeave={(e) => handleDragLeave(e, "kb")}
          onDrop={(e) => handleDrop(e, "kb")}
          className={cn(
            "p-3 transition-colors",
            dragOverSection === "kb" && "bg-primary/5 ring-2 ring-inset ring-primary/40",
          )}
        >
          <div className="flex items-center justify-between px-2 pb-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Knowledge Base
            </p>
            <span className="text-[11px] text-muted-foreground">
              {knowledgeBaseDocs.length}
            </span>
          </div>

          <div className="space-y-1">
            <button
              type="button"
              onClick={() => onOpenSystemFile("knowledge-md")}
              className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors hover:bg-muted"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <BookOpen className="size-4 shrink-0 text-primary" />
                <span className="truncate font-mono text-xs font-medium">KNOWLEDGE.md</span>
                <span className="hidden truncate text-[11px] text-muted-foreground sm:inline">
                  Project Knowledge Base · Standing client/project facts
                </span>
              </span>
              <Badge variant="secondary" className="h-4 shrink-0 px-1.5 text-[10px]">
                {knowledgeIndicator}
              </Badge>
            </button>

            {knowledgeBaseDocs.map((doc) => renderDocRow(doc, "kb"))}

            {knowledgeBaseDocs.length === 0 && q && (
              <p className="px-2.5 py-2 text-[11px] text-muted-foreground">
                No Knowledge Base documents match your filter.
              </p>
            )}
          </div>
        </div>

        {/* ROOM FILES */}
        <div
          data-testid="library-dropzone-room-files"
          onDragOver={(e) => handleDragOver(e, "room-files")}
          onDragLeave={(e) => handleDragLeave(e, "room-files")}
          onDrop={(e) => handleDrop(e, "room-files")}
          className={cn(
            "p-3 transition-colors",
            dragOverSection === "room-files" && "bg-primary/5 ring-2 ring-inset ring-primary/40",
          )}
        >
          <div className="flex items-center justify-between px-2 pb-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Room Files
            </p>
            <span className="text-[11px] text-muted-foreground">{totalRoomFiles}</span>
          </div>

          {totalRoomFiles === 0 ? (
            <div className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
              {q
                ? "No files match your filter."
                : "No room files yet. Click + New or drag items here."}
            </div>
          ) : (
            <div className="space-y-1">
              {/* Live Canvas & Docs */}
              {filteredCanvasItems.map((item) => {
                const key = `canvas:${item._id}`;
                const isRenaming = renamingKey === key;

                if (isRenaming) {
                  return (
                    <div key={key} className="flex items-center gap-1.5 rounded-lg bg-muted/40 px-2.5 py-1.5">
                      <CanvasKindIcon kind={item.kind} />
                      <Input
                        value={renameDraft}
                        maxLength={PROJECT_LIMITS.docTitle}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        autoFocus
                        className="h-7 flex-1 text-xs"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleCommitRename({ type: "canvas", id: item._id });
                          } else if (e.key === "Escape") {
                            setRenamingKey(null);
                          }
                        }}
                      />
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        disabled={!renameDraft.trim() || renamingBusy}
                        onClick={() => void handleCommitRename({ type: "canvas", id: item._id })}
                        aria-label="Save name"
                        className="size-7 shrink-0"
                      >
                        <Check className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => setRenamingKey(null)}
                        aria-label="Cancel rename"
                        className="size-7 shrink-0"
                      >
                        <X className="size-3.5" />
                      </Button>
                    </div>
                  );
                }

                return (
                  <div
                    key={key}
                    draggable={!archived}
                    onDragStart={(e) =>
                      handleDragStart(
                        e,
                        {
                          kind: "canvas",
                          itemId: item._id,
                          title: item.title,
                          sourceSection: "room-files",
                        },
                        key,
                      )
                    }
                    onDragEnd={handleDragEnd}
                    className={cn(
                      "group flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 transition-colors hover:bg-muted",
                      draggingKey === key && "opacity-50",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectCanvasItem(item._id)}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                    >
                      <CanvasKindIcon kind={item.kind} />
                      <span className="truncate text-xs font-medium text-foreground">
                        {item.title}
                      </span>
                      <Badge variant="secondary" className="hidden text-[10px] sm:inline-flex">
                        {item.kind === "board"
                          ? "Interactive Screen"
                          : item.kind === "web" || item.kind === "code"
                            ? "Browser"
                            : "Doc"}
                      </Badge>
                    </button>

                    {!archived && (
                      <div className="flex shrink-0 items-center gap-1 opacity-75 transition-opacity group-hover:opacity-100">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          title="Rename"
                          aria-label={`Rename ${item.title}`}
                          onClick={() => {
                            setRenamingKey(key);
                            setRenameDraft(item.title);
                          }}
                          className="size-7 cursor-pointer text-muted-foreground hover:text-foreground"
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        {onRemoveCanvasItem && visibleCanvasItems.length > 1 && (
                          <ConfirmDeleteButton
                            itemName={item.title}
                            itemType="file"
                            className="size-7 text-muted-foreground hover:text-destructive"
                            onConfirm={async () => {
                              await onRemoveCanvasItem(item._id);
                              toast.success(`Deleted "${item.title}"`);
                            }}
                          />
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Saved Room Files / Exports */}
              {roomFileDocs.map((doc) => renderDocRow(doc, "room-files"))}

              {/* Meeting Vault Entries */}
              {filteredVault.map((entry) => (
                <div
                  key={`vault:${entry._id}`}
                  className="group flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 transition-colors hover:bg-muted"
                >
                  <button
                    type="button"
                    onClick={() => onOpenSystemFile("room-md")}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                  >
                    <Archive className="size-4 shrink-0 text-muted-foreground" />
                    <span className="truncate text-xs font-medium text-foreground">
                      {entry.title}
                    </span>
                    <Badge variant="outline" className="hidden text-[10px] sm:inline-flex">
                      Meeting Archive
                    </Badge>
                  </button>
                  {onDeleteVaultEntry && !archived && (
                    <ConfirmDeleteButton
                      itemName={entry.title}
                      itemType="archived meeting"
                      className="size-7 text-muted-foreground opacity-70 hover:text-destructive group-hover:opacity-100"
                      onConfirm={async () => {
                        await onDeleteVaultEntry(entry._id);
                        toast.success(`Deleted "${entry.title}"`);
                      }}
                    />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Website to Knowledge Base Modal */}
      <Dialog
        modal
        open={websiteDialogOpen}
        onOpenChange={(nextOpen) => {
          if (!importingWebsite) {
            setWebsiteDialogOpen(nextOpen);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Globe className="size-4 text-primary" />
              Website to Knowledge Base
            </DialogTitle>
            <DialogDescription className="text-xs">
              Fetch readable content from any public webpage and store it in {room.name}&apos;s Knowledge Base.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleImportWebsite(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="website-kb-url" className="text-xs">
                Website URL
              </Label>
              <Input
                id="website-kb-url"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://example.com/docs"
                className="h-9 text-sm"
                autoFocus
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="website-kb-title" className="text-xs">
                Title (optional)
              </Label>
              <Input
                id="website-kb-title"
                value={websiteTitle}
                maxLength={PROJECT_LIMITS.docTitle}
                onChange={(e) => setWebsiteTitle(e.target.value)}
                placeholder="Auto-detected from webpage if left blank"
                className="h-9 text-sm"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={importingWebsite}
                onClick={() => setWebsiteDialogOpen(false)}
                className="cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={!websiteUrl.trim() || importingWebsite}
                className="cursor-pointer gap-1.5"
              >
                {importingWebsite ? (
                  <Spinner className="size-3.5" />
                ) : (
                  <ExternalLink className="size-3.5" />
                )}
                {importingWebsite ? "Importing..." : "Import Website"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
