import { useMemo, useRef, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { useExitAutosave } from "@/hooks/use-exit-autosave.ts";
import {
  Archive,
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Bot,
  Brain,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Globe,
  Link2,
  Lock,
  Pencil,
  Plus,
  Rocket,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  FILE_CABINET_FOLDERS,
  MEMORY_KINDS,
  MEMORY_KIND_LABELS,
  PROJECT_LIMITS,
  type MemoryKind,
} from "@/convex/lib/project_context.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import DocumentPreviewDialog from "@/components/document-preview-dialog.tsx";
import MarkdownContent from "@/components/markdown-content.tsx";
import {
  downloadTextBlob,
  getDocVisualMeta,
  slugifyName,
} from "../_lib/doc-visual-meta.ts";
import RoomBrainMarkdownEditor from "./room-brain-markdown-editor.tsx";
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
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { Input } from "@/components/ui/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import {
  ACCEPTED_DOCUMENT_EXTENSIONS,
  formatFileSize,
  parseAndUploadDocument,
} from "@/lib/document-parser.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";

export type FileCabinetSection =
  | "room-md"
  | "memory-md"
  | "knowledge-md"
  | "source-docs"
  | "exports"
  | "agents"
  | "vault"
  | string;

export type MeetingVaultEntry = {
  _id: Id<"meetingVault">;
  title: string;
  groundingPrompt: string;
  notesMarkdown: string;
  excerptSummary: string;
  participantNames: string[];
  blockCount: number;
  messageCount: number;
  archivedAt: number;
};

export type RoomFileCabinetProps = {
  workspaceId: Id<"workspaces">;
  room: {
    _id: Id<"rooms">;
    roomKind?: "project" | "meeting" | "lounge" | "app";
    name: string;
    status?: "active" | "archived";
    ownerType?: "client" | "internal";
  };
  archived?: boolean;
  isMeeting?: boolean;
  initialSection?: FileCabinetSection;
  requestedSectionKey?: number;
  hideSidebar?: boolean;
  selectedDocId?: Id<"projectDocs"> | null;
  onSelectDocId?: (id: Id<"projectDocs"> | null) => void;
  onClose: () => void;
  onOpenCanvasItem?: (itemId: Id<"projectCanvasItems">) => void;
  onAgentImported?: (agentId: Id<"agents">) => void;
  meetingVault?: MeetingVaultEntry[];
  onDeleteVaultEntry?: (vaultId: Id<"meetingVault">) => Promise<void>;
};

type CabinetFolderDescriptor = {
  slug: string;
  name: string;
  builtin: boolean;
  tone: "amber" | "emerald" | "violet" | "custom";
};

const CABINET_BUILTIN_FOLDERS: readonly CabinetFolderDescriptor[] = [
  {
    slug: FILE_CABINET_FOLDERS.sourceDocs,
    name: "Knowledge Base",
    builtin: true,
    tone: "amber",
  },
  {
    slug: FILE_CABINET_FOLDERS.exports,
    name: "Room Files & Exports",
    builtin: true,
    tone: "emerald",
  },
  {
    slug: FILE_CABINET_FOLDERS.agents,
    name: "Agent Blueprints",
    builtin: true,
    tone: "violet",
  },
] as const;

const FOLDER_TONE_CLASSES: Record<CabinetFolderDescriptor["tone"], string> = {
  amber: "text-amber-500",
  emerald: "text-emerald-500",
  violet: "text-violet-500",
  custom: "text-amber-400",
};

function formatShortDate(isoOrMs: string | number | undefined): string {
  if (!isoOrMs) return "";
  try {
    return new Date(isoOrMs).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  } catch {
    return "";
  }
}

function hostnameFromUrl(raw: string): string {
  try {
    return new URL(raw).hostname.replace(/^www\./, "");
  } catch {
    return raw;
  }
}

function buildMemoryMarkdownDocument(
  roomName: string,
  activeMemories: Array<{
    text: string;
    kind?: MemoryKind;
    source?: string;
    agentName?: string;
    updatedAt?: string;
    _creationTime: number;
  }>,
  supersededMemories: Array<{ text: string; kind?: MemoryKind }>,
): string {
  const lines: string[] = [`# ${roomName} — MEMORY.md`, ""];

  if (activeMemories.length === 0) {
    lines.push("_No active memories recorded yet._");
  } else {
    const groups = new Map<string, typeof activeMemories>();
    for (const mem of activeMemories) {
      const label = mem.kind ? MEMORY_KIND_LABELS[mem.kind] : "General";
      const bucket = groups.get(label) ?? [];
      bucket.push(mem);
      groups.set(label, bucket);
    }
    for (const [label, items] of groups.entries()) {
      lines.push(`## ${label}`, "");
      for (const item of items) {
        const who =
          item.source === "auto"
            ? "Auto Librarian"
            : item.source === "agent"
              ? item.agentName || "Agent"
              : "Manual";
        const date = formatShortDate(item.updatedAt ?? item._creationTime);
        lines.push(`- ${item.text} _(${who}${date ? ` · ${date}` : ""})_`);
      }
      lines.push("");
    }
  }

  if (supersededMemories.length > 0) {
    lines.push("## Retired / Superseded", "");
    for (const mem of supersededMemories) {
      lines.push(`- ~~${mem.text}~~`);
    }
    lines.push("");
  }

  return lines.join("\n").trimEnd();
}

export default function RoomFileCabinet({
  room,
  archived,
  isMeeting: isMeetingProp,
  initialSection = FILE_CABINET_FOLDERS.sourceDocs,
  requestedSectionKey = 0,
  hideSidebar = false,
  selectedDocId,
  onSelectDocId,
  onClose,
  onOpenCanvasItem,
  onAgentImported,
  meetingVault = [],
  onDeleteVaultEntry,
}: RoomFileCabinetProps) {
  const isMeeting = isMeetingProp ?? room.roomKind === "meeting";
  const isArchived = archived ?? room.status === "archived";

  const brain = useQuery(api.room_brain.getRoomBrain, { roomId: room._id });
  const docs = useQuery(api.projects.listDocs, { roomId: room._id });
  const promotions = useQuery(
    api.projects.listPromotionsByRoom,
    !isMeeting ? { roomId: room._id } : "skip",
  );
  const targetWorkspaces = useQuery(api.handoffs.listTargetWorkspaces, {});

  const updateRoomBrief = useMutation(api.room_brain.updateRoomBrief);
  const updateRoomKnowledge = useMutation(api.room_brain.updateRoomKnowledge);
  const acceptOrDismissRule = useMutation(api.room_brain.acceptOrDismissRuleProposal);
  const promoteMemoryToCompany = useMutation(api.room_brain.promoteMemoryToCompany);
  const createRoomFolder = useMutation(api.room_brain.createRoomFolder);
  const renameRoomFolder = useMutation(api.room_brain.renameRoomFolder);
  const deleteRoomFolder = useMutation(api.room_brain.deleteRoomFolder);

  const addDoc = useMutation(api.projects.addDoc);
  const removeDoc = useMutation(api.projects.removeDoc);
  const moveDocToFolder = useMutation(api.projects.moveDocToFolder);
  const openDocInCanvas = useMutation(api.projects.openDocInCanvas);
  const generateUploadUrl = useMutation(api.knowledge.generateUploadUrl);
  const readWeb = useAction(api.projects.readWeb);

  const addMemory = useMutation(api.projects.addMemory);
  const setMemorySuperseded = useMutation(api.projects.setMemorySuperseded);
  const removeMemory = useMutation(api.projects.removeMemory);
  const clearMemories = useMutation(api.projects.clearMemories);
  const requestPromotion = useMutation(api.projects.requestPromotionToCompany);
  const reviewPromotion = useMutation(api.projects.reviewPromotion);

  const importBundleToProjectRoom = useMutation(api.handoffs.importBundleToProjectRoom);
  const importBundleJson = useMutation(api.handoffs.importBundleJson);

  const [selectedSection, setSelectedSection] = useState<{
    key: string;
    value: FileCabinetSection;
  }>(() => ({
    key: `${room._id}:${requestedSectionKey}:${initialSection}`,
    value: initialSection,
  }));
  const [searchQuery, setSearchQuery] = useState("");

  const [briefRevision, setBriefRevision] = useState(0);

  // MEMORY.md state
  const [memoryInput, setMemoryInput] = useState("");
  const [memoryKind, setMemoryKind] = useState<MemoryKind>("client_fact");
  const [savingMemory, setSavingMemory] = useState(false);
  const [showRetiredMemories, setShowRetiredMemories] = useState(false);
  const [memoryViewMode, setMemoryViewMode] = useState<"cards" | "markdown">("cards");

  // Custom folder CRUD state
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [creatingFolderBusy, setCreatingFolderBusy] = useState(false);
  const [renamingSlug, setRenamingSlug] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");

  // Folder upload / note / link state
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [addingNote, setAddingNote] = useState(false);
  const [noteTitle, setNoteTitle] = useState("");
  const [noteBody, setNoteBody] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [addingLink, setAddingLink] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkTitle, setLinkTitle] = useState("");
  const [savingLink, setSavingLink] = useState(false);

  // Preview & Blueprint deploy state
  const [internalPreviewDocId, setInternalPreviewDocId] = useState<Id<"projectDocs"> | null>(null);
  const previewDocId = selectedDocId !== undefined ? selectedDocId : internalPreviewDocId;
  const setPreviewDocId = (nextId: Id<"projectDocs"> | null) => {
    if (onSelectDocId) onSelectDocId(nextId);
    else setInternalPreviewDocId(nextId);
  };
  const [downloadingInlineDoc, setDownloadingInlineDoc] = useState(false);
  const previewDoc = useQuery(
    api.projects.getDoc,
    previewDocId ? { docId: previewDocId } : "skip",
  );
  const [deployDoc, setDeployDoc] = useState<{
    title: string;
    bundleJson: string;
  } | null>(null);
  const [deployWorkspaceId, setDeployWorkspaceId] = useState<string>("");
  const [deploying, setDeploying] = useState(false);
  const [importingDocId, setImportingDocId] = useState<Id<"projectDocs"> | null>(null);

  // Vault copy/save state
  const [copiedVaultId, setCopiedVaultId] = useState<string | null>(null);
  const [savingVaultId, setSavingVaultId] = useState<string | null>(null);

  const sectionRequestKey = `${room._id}:${requestedSectionKey}:${initialSection}`;
  const rawActiveSection =
    selectedSection.key === sectionRequestKey ? selectedSection.value : initialSection;

  const folderOptions = useMemo<CabinetFolderDescriptor[]>(() => {
    const custom: CabinetFolderDescriptor[] = (brain?.customFolders ?? []).map((f) => ({
      slug: f.slug,
      name: f.name,
      builtin: false,
      tone: "custom",
    }));
    return [...CABINET_BUILTIN_FOLDERS, ...custom];
  }, [brain?.customFolders]);

  const isSystemOrVault =
    rawActiveSection === "room-md" ||
    rawActiveSection === "memory-md" ||
    rawActiveSection === "knowledge-md" ||
    (isMeeting && rawActiveSection === "vault");
  const activeSection =
    !isSystemOrVault && brain && !folderOptions.some((f) => f.slug === rawActiveSection)
      ? FILE_CABINET_FOLDERS.sourceDocs
      : rawActiveSection;

  const selectSection = (next: FileCabinetSection) => {
    setSelectedSection({ key: sectionRequestKey, value: next });
    setAddingNote(false);
    setAddingLink(false);
  };

  const isIsolated = brain?.isolationMode === "isolated_client";
  const isInternal = !isMeeting && (brain?.ownerType === "internal" || room.ownerType === "internal");
  const {
    editorValue: briefDraft,
    dirty: briefDirty,
    saving: savingBrief,
    saveError: briefSaveError,
    getLatest: getLatestBrief,
    handleChange: handleBriefEditorChange,
    flushSave: flushBriefSave,
    handleBlurCapture: handleBriefBlurCapture,
  } = useExitAutosave({
    serverValue: brain?.roomBriefMarkdown ?? "",
    entityKey: `${room._id}:room-md:${briefRevision}`,
    disabled: isArchived || brain === undefined,
    saveErrorMessage: "Could not save ROOM.md",
    onSave: async (nextMarkdown) => {
      await updateRoomBrief({ roomId: room._id, roomBriefMarkdown: nextMarkdown });
    },
  });

  const {
    editorValue: knowledgeDraft,
    dirty: knowledgeDirty,
    saving: savingKnowledge,
    saveError: knowledgeSaveError,
    getLatest: getLatestKnowledge,
    handleChange: handleKnowledgeEditorChange,
    flushSave: flushKnowledgeSave,
    handleBlurCapture: handleKnowledgeBlurCapture,
  } = useExitAutosave({
    serverValue: brain?.roomKnowledgeMarkdown ?? "",
    entityKey: `${room._id}:knowledge-md`,
    disabled: isArchived || brain === undefined,
    saveErrorMessage: "Could not save KNOWLEDGE.md",
    onSave: async (nextMarkdown) => {
      await updateRoomKnowledge({ roomId: room._id, roomKnowledgeMarkdown: nextMarkdown });
    },
  });
  const activeMemories = useMemo(() => brain?.memories ?? [], [brain?.memories]);
  const retiredMemories = useMemo(
    () => brain?.supersededMemories ?? [],
    [brain?.supersededMemories],
  );
  const pendingRules = brain?.pendingRuleProposals ?? [];

  const folderCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of docs ?? []) {
      const f = d.folder ?? FILE_CABINET_FOLDERS.sourceDocs;
      counts.set(f, (counts.get(f) ?? 0) + 1);
    }
    return counts;
  }, [docs]);

  const activeFolderDescriptor = folderOptions.find((f) => f.slug === activeSection) ?? null;
  const targetUploadFolder = activeFolderDescriptor
    ? activeFolderDescriptor.slug
    : FILE_CABINET_FOLDERS.sourceDocs;

  const queryLower = searchQuery.trim().toLowerCase();

  const visibleFolderDocs = useMemo(() => {
    const inFolder = (docs ?? []).filter(
      (d) => (d.folder ?? FILE_CABINET_FOLDERS.sourceDocs) === activeSection,
    );
    if (!queryLower) return inFolder;
    return inFolder.filter(
      (d) =>
        d.title.toLowerCase().includes(queryLower) ||
        (d.fileName ?? "").toLowerCase().includes(queryLower) ||
        (d.sourceUrl ?? "").toLowerCase().includes(queryLower) ||
        (d.summary ?? "").toLowerCase().includes(queryLower),
    );
  }, [docs, activeSection, queryLower]);

  const visibleActiveMemories = useMemo(() => {
    if (!queryLower) return activeMemories;
    return activeMemories.filter((m) => m.text.toLowerCase().includes(queryLower));
  }, [activeMemories, queryLower]);

  const visibleRetiredMemories = useMemo(() => {
    if (!queryLower) return retiredMemories;
    return retiredMemories.filter((m) => m.text.toLowerCase().includes(queryLower));
  }, [retiredMemories, queryLower]);

  const visibleVaultEntries = useMemo(() => {
    if (!queryLower) return meetingVault;
    return meetingVault.filter(
      (v) =>
        v.title.toLowerCase().includes(queryLower) ||
        v.notesMarkdown.toLowerCase().includes(queryLower) ||
        v.excerptSummary.toLowerCase().includes(queryLower),
    );
  }, [meetingVault, queryLower]);

  const memoryMarkdownDoc = useMemo(
    () => buildMemoryMarkdownDocument(room.name, activeMemories, retiredMemories),
    [room.name, activeMemories, retiredMemories],
  );

  // Handlers
  const handleToggleIsolation = async () => {
    if (!brain || isArchived) return;
    const next = isIsolated ? "hub" : "isolated_client";
    try {
      await updateRoomBrief({
        roomId: room._id,
        roomBriefMarkdown: getLatestBrief(),
        isolationMode: next,
      });
      toast.success(
        next === "isolated_client"
          ? "Isolated Client Fence enabled — other clients' data stays strictly blocked."
          : "Switched to Internal Company Hub mode.",
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update room isolation mode"));
    }
  };

  const handleRuleDecision = async (proposalId: string, accept: boolean) => {
    try {
      await flushBriefSave();
      await acceptOrDismissRule({ roomId: room._id, proposalId, accept });
      if (accept) {
        setBriefRevision((n) => n + 1);
      }
      toast.success(accept ? "Added rule to ROOM.md" : "Dismissed rule suggestion");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update rule suggestion"));
    }
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = memoryInput.trim();
    if (!trimmed || isArchived || savingMemory) return;
    setSavingMemory(true);
    try {
      await addMemory({ roomId: room._id, text: trimmed, kind: memoryKind });
      setMemoryInput("");
      toast.success("Saved to MEMORY.md");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save memory"));
    } finally {
      setSavingMemory(false);
    }
  };

  const handlePromoteMemoryDirect = async (memoryId: Id<"projectMemories">) => {
    try {
      const res = await promoteMemoryToCompany({ memoryId });
      toast.success(
        res.alreadyExists ? "Already saved in Company Vault" : "Promoted to Company Vault",
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not promote memory"));
    }
  };

  const handleCreateFolder = async () => {
    const trimmed = newFolderName.trim();
    if (!trimmed || creatingFolderBusy || isArchived) return;
    setCreatingFolderBusy(true);
    try {
      const created = await createRoomFolder({ roomId: room._id, name: trimmed });
      setNewFolderName("");
      setCreatingFolder(false);
      selectSection(created.slug);
      toast.success(`Created folder "${created.name}"`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not create folder"));
    } finally {
      setCreatingFolderBusy(false);
    }
  };

  const handleRenameFolder = async (slug: string) => {
    const trimmed = renameDraft.trim();
    if (!trimmed || isArchived) {
      setRenamingSlug(null);
      return;
    }
    try {
      await renameRoomFolder({ roomId: room._id, slug, name: trimmed });
      setRenamingSlug(null);
      toast.success("Folder renamed");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not rename folder"));
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || isArchived) return;
    setUploadingFile(true);
    try {
      const uploaded = await parseAndUploadDocument(file, () => generateUploadUrl());
      await addDoc({
        roomId: room._id,
        title: uploaded.title.slice(0, PROJECT_LIMITS.docTitle),
        body: uploaded.body.slice(0, PROJECT_LIMITS.docBody),
        storageId: uploaded.storageId as Id<"_storage">,
        fileName: uploaded.fileName,
        mimeType: uploaded.mimeType,
        fileSize: uploaded.fileSize,
        folder: targetUploadFolder,
        itemKind: "source_doc",
      });
      if (!activeFolderDescriptor) {
        selectSection(targetUploadFolder);
      }
      const folderLabel =
        folderOptions.find((f) => f.slug === targetUploadFolder)?.name ?? "Source Docs";
      toast.success(`Uploaded "${file.name}" to ${folderLabel}`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not upload document"));
    } finally {
      setUploadingFile(false);
    }
  };

  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteBody.trim() || savingNote || isArchived) return;
    setSavingNote(true);
    try {
      await addDoc({
        roomId: room._id,
        title: noteTitle.trim(),
        body: noteBody,
        folder: targetUploadFolder,
        itemKind: "source_doc",
      });
      setNoteTitle("");
      setNoteBody("");
      setAddingNote(false);
      toast.success("Note saved");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save note"));
    } finally {
      setSavingNote(false);
    }
  };

  const handleAddLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawUrl = linkUrl.trim();
    if (!rawUrl || savingLink || isArchived) return;
    let parsed: URL;
    try {
      parsed = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new Error("Invalid protocol");
      }
    } catch {
      toast.error("Enter a valid http:// or https:// web address");
      return;
    }

    setSavingLink(true);
    try {
      const normalizedUrl = parsed.toString();
      let extractedTitle = linkTitle.trim();
      let extractedBody = `Saved web link: ${normalizedUrl}`;
      try {
        const res = await readWeb({ roomId: room._id, url: normalizedUrl });
        if (res.ok && res.text.trim()) {
          extractedBody = res.text;
          if (!extractedTitle && res.title) {
            extractedTitle = res.title;
          }
        }
      } catch {
        // Keep bookmark fallback when site cannot be scraped
      }

      const finalTitle = (extractedTitle || hostnameFromUrl(normalizedUrl)).slice(
        0,
        PROJECT_LIMITS.docTitle,
      );
      await addDoc({
        roomId: room._id,
        title: finalTitle,
        body: extractedBody.slice(0, PROJECT_LIMITS.docBody),
        sourceUrl: normalizedUrl,
        folder: targetUploadFolder,
        itemKind: "web_snapshot",
      });
      setLinkUrl("");
      setLinkTitle("");
      setAddingLink(false);
      toast.success(`Saved link "${finalTitle}"`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save web link"));
    } finally {
      setSavingLink(false);
    }
  };

  const handleDeployBlueprint = async () => {
    if (!deployDoc || !deployWorkspaceId || deploying) return;
    setDeploying(true);
    try {
      const res = await importBundleJson({
        targetWorkspaceId: deployWorkspaceId as Id<"workspaces">,
        bundleJson: deployDoc.bundleJson,
      });
      const wsName =
        targetWorkspaces?.find((w) => w._id === deployWorkspaceId)?.name ?? "workspace";
      toast.success(
        res.updated
          ? `Updated agent in "${wsName}"`
          : `Deployed "${deployDoc.title}" to "${wsName}"`,
      );
      setDeployDoc(null);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not deploy blueprint"));
    } finally {
      setDeploying(false);
    }
  };

  const handleCopyVault = async (entry: MeetingVaultEntry) => {
    const text = [
      `# ${entry.title} (${new Date(entry.archivedAt).toLocaleString()})`,
      entry.groundingPrompt ? `Grounding: ${entry.groundingPrompt}` : "",
      entry.notesMarkdown ? `## Notes\n${entry.notesMarkdown}` : "",
      entry.excerptSummary ? `## Excerpt\n${entry.excerptSummary}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedVaultId(entry._id);
      setTimeout(() => setCopiedVaultId(null), 1500);
    } catch {
      toast.error("Could not copy vault entry");
    }
  };

  const handleSaveVaultToDocs = async (entry: MeetingVaultEntry) => {
    if (isArchived || savingVaultId) return;
    setSavingVaultId(entry._id);
    try {
      const body = [
        entry.groundingPrompt ? `Grounding: ${entry.groundingPrompt}` : "",
        entry.notesMarkdown ? `## Meeting Notes\n${entry.notesMarkdown}` : "",
        entry.excerptSummary ? `## Excerpt\n${entry.excerptSummary}` : "",
      ]
        .filter(Boolean)
        .join("\n\n");
      await addDoc({
        roomId: room._id,
        title: (entry.title || "Archived Meeting Notes").slice(0, PROJECT_LIMITS.docTitle),
        body: (body || entry.title || "Archived meeting session").slice(
          0,
          PROJECT_LIMITS.docBody,
        ),
        folder: FILE_CABINET_FOLDERS.sourceDocs,
        itemKind: "source_doc",
      });
      toast.success(`Saved "${entry.title}" to Source Docs`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save vault entry"));
    } finally {
      setSavingVaultId(null);
    }
  };

  const handleInlineDownloadDoc = async () => {
    if (!previewDoc) return;
    setDownloadingInlineDoc(true);
    const {
      generateTextDocumentPdf,
      sanitizePdfFilename,
      triggerPdfDownload,
    } = await import("@/lib/export-business-doc-pdf.ts");
    const filename = sanitizePdfFilename(previewDoc.title || previewDoc.fileName);
    const isPdf = Boolean(
      previewDoc.fileUrl &&
        (previewDoc.mimeType?.toLowerCase().includes("pdf") ||
          previewDoc.fileName?.toLowerCase().endsWith(".pdf")),
    );
    try {
      if (isPdf && previewDoc.fileUrl) {
        const res = await fetch(previewDoc.fileUrl);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        triggerPdfDownload(new Uint8Array(await res.arrayBuffer()), filename);
        toast.success(`Downloaded ${filename}`);
        return;
      }
      const bytes = await generateTextDocumentPdf({
        title: previewDoc.title,
        subtitle: previewDoc.fileName ?? room.name,
        summary: previewDoc.summary,
        body: previewDoc.body,
      });
      triggerPdfDownload(bytes, filename);
      toast.success(`Downloaded ${filename}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to download PDF");
    } finally {
      setDownloadingInlineDoc(false);
    }
  };

  const isSourceOrCustomFolder =
    activeSection === FILE_CABINET_FOLDERS.sourceDocs ||
    Boolean(activeFolderDescriptor && !activeFolderDescriptor.builtin);

  return (
    <div
      className={
        hideSidebar
          ? "flex min-h-0 flex-1 flex-col overflow-hidden"
          : "mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-5 md:px-6"
      }
    >
      {/* Header bar */}
      {!hideSidebar && (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <FolderOpen className="size-5 text-primary" />
            <h1 className="font-serif text-xl font-semibold tracking-tight md:text-2xl">
              File Cabinet
            </h1>
            <Badge variant="secondary" className="max-w-[200px] truncate text-[11px]">
              {room.name}
            </Badge>
          </div>
          <p className="pt-0.5 text-xs text-muted-foreground">
            Room brain files, source documents, exports, and portable agent blueprints.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isArchived && (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={uploadingFile}
                onClick={() => uploadInputRef.current?.click()}
                className="h-8 cursor-pointer gap-1.5 text-xs"
              >
                {uploadingFile ? <Spinner className="size-3.5" /> : <Upload className="size-3.5" />}
                Upload File
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setCreatingFolder(true)}
                className="h-8 cursor-pointer gap-1.5 text-xs"
              >
                <FolderPlus className="size-3.5" />
                New Folder
              </Button>
            </>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onClose}
            className="h-8 cursor-pointer gap-1.5 text-xs"
          >
            <ArrowLeft className="size-3.5" />
            {isMeeting ? "Back to Screen" : "Back to Canvas"}
          </Button>
          <input
            ref={uploadInputRef}
            type="file"
            accept={ACCEPTED_DOCUMENT_EXTENSIONS}
            className="hidden"
            onChange={(e) => void handleUploadFile(e)}
          />
        </div>
      </div>
      )}

      {/* Windows Explorer-style 2-pane shell */}
      <div
        className={
          hideSidebar
            ? "flex min-h-0 flex-1 flex-col overflow-hidden bg-background"
            : "grid min-h-[540px] grid-cols-1 overflow-hidden rounded-xl border bg-card shadow-xs md:grid-cols-[240px_minmax(0,1fr)]"
        }
      >
        {/* Left Directory Tree Sidebar */}
        {!hideSidebar && (
        <aside className="flex flex-col border-b bg-muted/20 md:border-r md:border-b-0">
          <div className="border-b p-2.5">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter files & folders..."
                aria-label="Filter files and folders"
                className="h-8 bg-background pl-8 text-xs"
              />
            </div>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-2.5">
            {/* System Files */}
            <div className="space-y-1">
              <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                System Files
              </p>
              <button
                type="button"
                onClick={() => selectSection("room-md")}
                className={cn(
                  "flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors",
                  activeSection === "room-md"
                    ? "bg-primary/10 font-medium text-primary"
                    : "text-foreground/85 hover:bg-muted",
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {isIsolated ? (
                    <Lock className="size-3.5 shrink-0 text-amber-500" />
                  ) : (
                    <FileText className="size-3.5 shrink-0 text-primary" />
                  )}
                  <span className="truncate font-mono text-[11px]">ROOM.md</span>
                </span>
                {pendingRules.length > 0 && (
                  <Badge className="h-4 px-1.5 text-[10px]">{pendingRules.length}</Badge>
                )}
              </button>

              <button
                type="button"
                onClick={() => selectSection("memory-md")}
                className={cn(
                  "flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors",
                  activeSection === "memory-md"
                    ? "bg-primary/10 font-medium text-primary"
                    : "text-foreground/85 hover:bg-muted",
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Brain className="size-3.5 shrink-0 text-primary" />
                  <span className="truncate font-mono text-[11px]">MEMORY.md</span>
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {activeMemories.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => selectSection("knowledge-md")}
                className={cn(
                  "flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors",
                  activeSection === "knowledge-md"
                    ? "bg-primary/10 font-medium text-primary"
                    : "text-foreground/85 hover:bg-muted",
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <BookOpen className="size-3.5 shrink-0 text-primary" />
                  <span className="truncate font-mono text-[11px]">KNOWLEDGE.md</span>
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {brain?.roomKnowledgeMarkdown?.trim()
                    ? brain.roomKnowledgeMarkdown.trim().length.toLocaleString()
                    : 0}
                </span>
              </button>
            </div>

            {/* Folders */}
            <div className="space-y-1">
              <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Folders
              </p>

              {folderOptions.map((f) => {
                const selected = activeSection === f.slug;
                const count = folderCounts.get(f.slug) ?? 0;
                const isRenaming = renamingSlug === f.slug;

                if (isRenaming) {
                  return (
                    <div key={f.slug} className="flex items-center gap-1 px-1 py-0.5">
                      <Input
                        value={renameDraft}
                        maxLength={PROJECT_LIMITS.folderName}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        className="h-7 text-xs"
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleRenameFolder(f.slug);
                          } else if (e.key === "Escape") {
                            setRenamingSlug(null);
                          }
                        }}
                      />
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="size-6 shrink-0"
                        onClick={() => void handleRenameFolder(f.slug)}
                        aria-label="Save folder name"
                      >
                        <Check className="size-3" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="size-6 shrink-0"
                        onClick={() => setRenamingSlug(null)}
                        aria-label="Cancel rename"
                      >
                        <X className="size-3" />
                      </Button>
                    </div>
                  );
                }

                return (
                  <div
                    key={f.slug}
                    className={cn(
                      "group flex items-center justify-between gap-1 rounded-md px-2 py-1.5 text-xs transition-colors",
                      selected
                        ? "bg-primary/10 font-medium text-primary"
                        : "text-foreground/85 hover:bg-muted",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => selectSection(f.slug)}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                    >
                      {selected ? (
                        <FolderOpen
                          className={cn("size-3.5 shrink-0", FOLDER_TONE_CLASSES[f.tone])}
                        />
                      ) : (
                        <Folder
                          className={cn("size-3.5 shrink-0", FOLDER_TONE_CLASSES[f.tone])}
                        />
                      )}
                      <span className="truncate">{f.name}</span>
                    </button>

                    <div className="flex shrink-0 items-center gap-0.5">
                      {!f.builtin && !isArchived && (
                        <div
                          className={cn(
                            "flex items-center gap-0.5",
                            selected ? "opacity-100" : "opacity-0 group-hover:opacity-100",
                          )}
                        >
                          <button
                            type="button"
                            aria-label={`Rename ${f.name}`}
                            title="Rename folder"
                            onClick={() => {
                              setRenamingSlug(f.slug);
                              setRenameDraft(f.name);
                            }}
                            className="cursor-pointer rounded p-0.5 text-muted-foreground hover:text-foreground"
                          >
                            <Pencil className="size-3" />
                          </button>
                          <ConfirmDeleteButton
                            itemName={f.name}
                            itemType="folder"
                            title={`Delete "${f.name}"?`}
                            description="Deleting this folder moves its files safely to Source Docs."
                            className="size-5 cursor-pointer text-muted-foreground hover:text-destructive"
                            onConfirm={async () => {
                              await deleteRoomFolder({ roomId: room._id, slug: f.slug });
                              if (activeSection === f.slug) {
                                selectSection(FILE_CABINET_FOLDERS.sourceDocs);
                              }
                              toast.success("Folder deleted; files moved to Source Docs");
                            }}
                          >
                            <Trash2 className="size-3" />
                          </ConfirmDeleteButton>
                        </div>
                      )}
                      <span className="min-w-[16px] text-right text-[11px] text-muted-foreground">
                        {count}
                      </span>
                    </div>
                  </div>
                );
              })}

              {isMeeting && (
                <button
                  type="button"
                  onClick={() => selectSection("vault")}
                  className={cn(
                    "flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors",
                    activeSection === "vault"
                      ? "bg-primary/10 font-medium text-primary"
                      : "text-foreground/85 hover:bg-muted",
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Archive className="size-3.5 shrink-0 text-primary" />
                    <span className="truncate">Session Vault</span>
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {meetingVault.length}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Bottom + New Folder inline creator */}
          {!isArchived && (
            <div className="border-t p-2.5">
              {creatingFolder ? (
                <div className="space-y-1.5">
                  <Input
                    value={newFolderName}
                    maxLength={PROJECT_LIMITS.folderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    placeholder="Folder name..."
                    className="h-7 bg-background text-xs"
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleCreateFolder();
                      } else if (e.key === "Escape") {
                        setCreatingFolder(false);
                        setNewFolderName("");
                      }
                    }}
                  />
                  <div className="flex justify-end gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-6 px-2 text-[11px]"
                      onClick={() => {
                        setCreatingFolder(false);
                        setNewFolderName("");
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!newFolderName.trim() || creatingFolderBusy}
                      onClick={() => void handleCreateFolder()}
                      className="h-6 cursor-pointer px-2 text-[11px]"
                    >
                      {creatingFolderBusy ? <Spinner className="size-3" /> : "Add"}
                    </Button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setCreatingFolder(true)}
                  className="flex w-full cursor-pointer items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <FolderPlus className="size-3.5" />
                  <span>New Folder</span>
                </button>
              )}
            </div>
          )}
        </aside>
        )}

    <section
      className={cn(
        "flex min-w-0 flex-1 flex-col bg-background",
        hideSidebar ? "overflow-y-auto p-4 md:p-6" : "p-4 md:p-5",
      )}
    >
      {hideSidebar && previewDocId !== null ? (
        <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
            <div className="flex min-w-0 items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setPreviewDocId(null)}
                className="h-7 cursor-pointer gap-1 px-2 text-xs"
              >
                <ArrowLeft className="size-3.5" />
                Back to Folder
              </Button>
              <span className="truncate text-sm font-semibold text-foreground">
                {previewDoc?.title ?? "Loading document..."}
              </span>
              {previewDoc?.fileSize && (
                <Badge variant="secondary" className="text-[10px]">
                  {formatFileSize(previewDoc.fileSize)}
                </Badge>
              )}
            </div>
            {previewDoc && (
              <div className="flex items-center gap-1.5">
                {onOpenCanvasItem && !isArchived && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      void openDocInCanvas({ docId: previewDoc._id }).then((res) => {
                        onOpenCanvasItem(res.itemId);
                      });
                    }}
                    className="h-7 cursor-pointer gap-1.5 text-xs"
                  >
                    <ExternalLink className="size-3.5" />
                    Open in Canvas
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={downloadingInlineDoc}
                  onClick={() => void handleInlineDownloadDoc()}
                  className="h-7 cursor-pointer gap-1.5 text-xs"
                >
                  <Download className="size-3.5" />
                  {downloadingInlineDoc ? "Downloading..." : "Download PDF"}
                </Button>
              </div>
            )}
          </div>
          {!previewDoc ? (
            <div className="space-y-3">
              <Skeleton className="h-8 w-1/3" />
              <Skeleton className="h-72 w-full" />
            </div>
          ) : previewDoc.fileUrl &&
            (previewDoc.mimeType?.toLowerCase().includes("pdf") ||
              previewDoc.fileName?.toLowerCase().endsWith(".pdf")) ? (
            <div className="flex min-h-[560px] flex-1 overflow-hidden rounded-xl border bg-muted/20">
              <iframe
                src={previewDoc.fileUrl}
                title={previewDoc.title}
                className="min-h-[560px] w-full flex-1 border-0 bg-white"
              />
            </div>
          ) : (
            <div className="space-y-4">
              {previewDoc.summary && (
                <div className="rounded-lg border border-primary/25 bg-primary/5 p-3 text-xs">
                  <div className="mb-1 flex items-center gap-1.5 font-semibold text-primary">
                    <Sparkles className="size-3.5" />
                    <span>AI Summary</span>
                  </div>
                  <p className="leading-relaxed text-muted-foreground">{previewDoc.summary}</p>
                </div>
              )}
              <div className="rounded-xl border bg-card p-5">
                <MarkdownContent text={previewDoc.body} />
              </div>
            </div>
          )}
        </div>
      ) : !brain ? (
            <div className="space-y-3">
              <Skeleton className="h-8 w-1/3" />
              <Skeleton className="h-32 w-full" />
              <Skeleton className="h-40 w-full" />
            </div>
          ) : activeSection === "room-md" ? (
            /* ROOM.md View */
            <RoomBrainMarkdownEditor
              editorKey={`${room._id}:room-md:${briefRevision}`}
              filename="ROOM.md"
              downloadFilename={`${slugifyName(room.name)}-ROOM.md`}
              description={`Scoped rules, tone, ICP, and playbook active whenever you chat in ${room.name}.`}
              headerBadge={
                <button
                  type="button"
                  disabled={isArchived}
                  onClick={() => void handleToggleIsolation()}
                  title={
                    isIsolated
                      ? "Isolated Client Fence ON — other client facts cannot enter this room. Click to toggle."
                      : "Internal Company Hub — shares workspace context safely. Click to enable strict client fence."
                  }
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium transition",
                    isIsolated
                      ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                      : "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                  )}
                >
                  {isIsolated ? <Lock className="size-3" /> : <ShieldCheck className="size-3" />}
                  <span>{isIsolated ? "Client Isolated" : "Company Hub"}</span>
                </button>
              }
              bannerSlot={
                pendingRules.length > 0 ? (
                  <div className="space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                      <Sparkles className="size-3.5" />
                      <span>AI Librarian Suggested Rules ({pendingRules.length})</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Captured from recent instructions in this room. Approve to add permanently to ROOM.md.
                    </p>
                    <div className="space-y-2">
                      {pendingRules.map((p) => (
                        <div
                          key={p.id}
                          className="space-y-1.5 rounded-md border bg-background p-2.5 text-xs"
                        >
                          <div className="font-medium">{p.title}</div>
                          <p className="text-muted-foreground">{p.ruleMarkdown}</p>
                          {p.reason && (
                            <p className="text-[11px] italic text-muted-foreground/80">
                              Why: {p.reason}
                            </p>
                          )}
                          {!isArchived && (
                            <div className="flex items-center gap-1.5 pt-1">
                              <Button
                                type="button"
                                size="sm"
                                variant="default"
                                className="h-6 cursor-pointer gap-1 px-2 text-[11px]"
                                onClick={() => void handleRuleDecision(p.id, true)}
                              >
                                <Check className="size-3" />
                                Accept into ROOM.md
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-6 cursor-pointer gap-1 px-2 text-[11px] text-muted-foreground"
                                onClick={() => void handleRuleDecision(p.id, false)}
                              >
                                <X className="size-3" />
                                Dismiss
                              </Button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : undefined
              }
              value={briefDraft}
              getDownloadText={getLatestBrief}
              disabled={isArchived}
              loading={brain === undefined}
              saving={savingBrief}
              dirty={briefDirty}
              saveError={briefSaveError}
              onRetrySave={() => void flushBriefSave()}
              onSaveNow={() => void flushBriefSave()}
              onBlurCapture={handleBriefBlurCapture}
              onChange={handleBriefEditorChange}
            />
          ) : activeSection === "knowledge-md" ? (
            /* KNOWLEDGE.md View */
            <RoomBrainMarkdownEditor
              editorKey={`${room._id}:knowledge-md`}
              filename="KNOWLEDGE.md"
              downloadFilename={`${slugifyName(room.name)}-KNOWLEDGE.md`}
              description={`Living project knowledge base for ${room.name} — standing facts, specs, and saved screen blocks.`}
              icon={<BookOpen className="size-4 text-primary" />}
              value={knowledgeDraft}
              getDownloadText={getLatestKnowledge}
              disabled={isArchived}
              loading={brain === undefined}
              saving={savingKnowledge}
              dirty={knowledgeDirty}
              saveError={knowledgeSaveError}
              onRetrySave={() => void flushKnowledgeSave()}
              onSaveNow={() => void flushKnowledgeSave()}
              onBlurCapture={handleKnowledgeBlurCapture}
              onChange={handleKnowledgeEditorChange}
            />
          ) : activeSection === "memory-md" ? (
            /* MEMORY.md View */
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3">
                <div>
                  <h2 className="font-mono text-sm font-semibold">MEMORY.md</h2>
                  <p className="pt-0.5 text-xs text-muted-foreground">
                    Decisions, client facts, preferences, and constraints learned in {room.name}.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="flex items-center rounded-md border bg-muted/40 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setMemoryViewMode("cards")}
                      className={cn(
                        "cursor-pointer rounded px-2 py-1 font-medium",
                        memoryViewMode === "cards"
                          ? "bg-background text-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      Smart Cards
                    </button>
                    <button
                      type="button"
                      onClick={() => setMemoryViewMode("markdown")}
                      className={cn(
                        "cursor-pointer rounded px-2 py-1 font-medium",
                        memoryViewMode === "markdown"
                          ? "bg-background text-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      Markdown .md
                    </button>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      downloadTextBlob(
                        memoryMarkdownDoc,
                        `${slugifyName(room.name)}-MEMORY.md`,
                      )
                    }
                    className="h-7 cursor-pointer gap-1.5 text-xs"
                  >
                    <Download className="size-3.5" />
                    Download
                  </Button>
                  {!isArchived && activeMemories.length + retiredMemories.length > 0 && (
                    <ConfirmDeleteButton
                      itemName={`all ${activeMemories.length + retiredMemories.length} memories`}
                      itemType="room memories"
                      confirmLabel="Clear all"
                      variant="ghost"
                      size="sm"
                      className="h-7 cursor-pointer px-2 text-xs text-muted-foreground hover:text-destructive"
                      onConfirm={async () => {
                        await clearMemories({ roomId: room._id });
                        toast.success("Cleared room memories");
                      }}
                    >
                      Clear all
                    </ConfirmDeleteButton>
                  )}
                </div>
              </div>

              {isInternal && (
                <div className="rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">
                    Internal project inheritance active:
                  </span>{" "}
                  Agents inherit approved Company Memories automatically. Promote valuable
                  decisions below to share them company-wide.
                </div>
              )}

              {isInternal &&
                promotions &&
                promotions.some((p) => p.status === "pending") && (
                  <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
                    <p className="text-xs font-semibold">Pending Company Approvals</p>
                    {promotions
                      .filter((p) => p.status === "pending")
                      .map((req) => (
                        <div
                          key={req._id}
                          className="flex items-center justify-between gap-2 rounded-md border bg-background px-2.5 py-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium">
                              [{req.kind === "doc" ? "Doc" : "Memory"}] {req.title}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              Requested by {req.requestedByName}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 cursor-pointer gap-1 px-2 text-[11px]"
                              onClick={async () => {
                                try {
                                  await reviewPromotion({
                                    requestId: req._id,
                                    decision: "approved",
                                  });
                                  toast.success("Approved into Company Memory & Knowledge.");
                                } catch (error) {
                                  toast.error(getErrorMessage(error, "Could not approve request"));
                                }
                              }}
                            >
                              <Check className="size-3" /> Approve
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              aria-label="Reject promotion"
                              className="size-7 cursor-pointer text-muted-foreground hover:text-destructive"
                              onClick={async () => {
                                try {
                                  await reviewPromotion({
                                    requestId: req._id,
                                    decision: "rejected",
                                  });
                                  toast.success("Promotion request rejected.");
                                } catch (error) {
                                  toast.error(getErrorMessage(error, "Could not reject request"));
                                }
                              }}
                            >
                              <X className="size-3.5" />
                            </Button>
                          </div>
                        </div>
                      ))}
                  </div>
                )}

              {!isArchived && (
                <form
                  onSubmit={(e) => void handleAddMemory(e)}
                  className="flex flex-wrap gap-1.5 rounded-lg border bg-muted/20 p-2.5"
                >
                  <select
                    aria-label="Memory category"
                    value={memoryKind}
                    onChange={(e) => setMemoryKind(e.target.value as MemoryKind)}
                    className="h-8 cursor-pointer rounded-md border border-input bg-background px-2 text-xs outline-none focus:ring-1 focus:ring-ring"
                  >
                    {MEMORY_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {MEMORY_KIND_LABELS[k]}
                      </option>
                    ))}
                  </select>
                  <Input
                    placeholder="Add decision, client fact, preference, or constraint..."
                    value={memoryInput}
                    maxLength={PROJECT_LIMITS.memoryText}
                    onChange={(e) => setMemoryInput(e.target.value)}
                    className="h-8 min-w-[180px] flex-1 bg-background text-xs"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!memoryInput.trim() || savingMemory}
                    className="h-8 shrink-0 cursor-pointer gap-1 text-xs"
                  >
                    {savingMemory ? <Spinner className="size-3" /> : <Plus className="size-3.5" />}
                    Add
                  </Button>
                </form>
              )}

              {memoryViewMode === "markdown" ? (
                <div className="rounded-lg border bg-muted/15 p-4">
                  <MarkdownContent text={memoryMarkdownDoc} compact />
                </div>
              ) : visibleActiveMemories.length === 0 && visibleRetiredMemories.length === 0 ? (
                <div className="rounded-lg border border-dashed p-8 text-center text-xs text-muted-foreground">
                  {queryLower
                    ? "No memories match your filter."
                    : `No facts learned in ${room.name} yet. Chat naturally or add facts above — the AI Librarian logs lasting facts here automatically.`}
                </div>
              ) : (
                <div className="space-y-2">
                  {visibleActiveMemories.map((mem) => {
                    const promo = promotions?.find(
                      (p) => p.kind === "memory" && p.sourceId === mem._id,
                    );
                    return (
                      <div
                        key={mem._id}
                        className="flex items-start justify-between gap-2 rounded-lg border bg-card p-3 text-xs"
                      >
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <p className="leading-relaxed whitespace-pre-wrap">{mem.text}</p>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {mem.kind && (
                              <Badge variant="outline" className="h-5 px-1.5 text-[10px]">
                                {MEMORY_KIND_LABELS[mem.kind]}
                              </Badge>
                            )}
                            <Badge
                              variant="secondary"
                              className={cn(
                                "h-5 gap-1 px-1.5 text-[10px] font-normal",
                                mem.source === "auto" && "bg-primary/10 text-primary",
                              )}
                            >
                              {mem.source === "auto" ? (
                                <>
                                  <Sparkles className="size-2.5" />
                                  Auto Librarian
                                </>
                              ) : mem.source === "agent" ? (
                                <>
                                  <Bot className="size-2.5" />
                                  {mem.agentName ? `Agent: ${mem.agentName}` : "Agent"}
                                </>
                              ) : (
                                <>
                                  <User className="size-2.5" />
                                  Manual
                                </>
                              )}
                            </Badge>
                            <span className="text-[10px] text-muted-foreground">
                              {formatShortDate(mem.updatedAt ?? mem._creationTime)}
                            </span>
                          </div>
                        </div>

                        {!isArchived && (
                          <div className="flex shrink-0 items-center gap-1">
                            {isInternal ? (
                              promo?.status === "approved" ? (
                                <Badge variant="secondary" className="text-[10px]">
                                  In Company
                                </Badge>
                              ) : promo?.status === "pending" ? (
                                <Badge variant="outline" className="text-[10px]">
                                  Pending
                                </Badge>
                              ) : (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-7 cursor-pointer gap-1 px-2 text-[11px]"
                                  onClick={async () => {
                                    try {
                                      await requestPromotion({
                                        roomId: room._id,
                                        kind: "memory",
                                        sourceId: mem._id,
                                      });
                                      toast.success("Sent decision/memory for Company approval.");
                                    } catch (error) {
                                      toast.error(
                                        getErrorMessage(error, "Could not request promotion"),
                                      );
                                    }
                                  }}
                                >
                                  <ArrowUpRight className="size-3" /> Promote
                                </Button>
                              )
                            ) : (
                              !isIsolated && (
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  title="Promote to Company Vault (all workspace rooms)"
                                  aria-label="Promote to Company Vault"
                                  className="size-7 cursor-pointer text-muted-foreground hover:text-primary"
                                  onClick={() => void handlePromoteMemoryDirect(mem._id)}
                                >
                                  <ArrowUpRight className="size-3.5" />
                                </Button>
                              )
                            )}

                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="size-7 cursor-pointer text-muted-foreground hover:text-foreground"
                              title="Mark outdated"
                              aria-label="Mark outdated"
                              onClick={() =>
                                void setMemorySuperseded({
                                  memoryId: mem._id,
                                  superseded: true,
                                })
                              }
                            >
                              <Clock className="size-3.5" />
                            </Button>

                            <ConfirmDeleteButton
                              itemName={mem.text.slice(0, 60)}
                              itemType="memory fact"
                              ariaLabel="Delete memory"
                              className="size-7 cursor-pointer text-muted-foreground hover:text-destructive"
                              onConfirm={() => void removeMemory({ memoryId: mem._id })}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {visibleRetiredMemories.length > 0 && (
                    <div className="space-y-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowRetiredMemories((v) => !v)}
                        className="flex cursor-pointer items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                      >
                        {showRetiredMemories ? (
                          <ChevronDown className="size-3.5" />
                        ) : (
                          <ChevronRight className="size-3.5" />
                        )}
                        <span>
                          {showRetiredMemories
                            ? "Hide retired"
                            : `Show retired (${visibleRetiredMemories.length})`}
                        </span>
                      </button>

                      {showRetiredMemories &&
                        visibleRetiredMemories.map((mem) => (
                          <div
                            key={mem._id}
                            className="flex items-start justify-between gap-2 rounded-lg border border-dashed bg-muted/30 p-2.5 text-xs opacity-75"
                          >
                            <p className="min-w-0 flex-1 leading-relaxed line-through whitespace-pre-wrap">
                              {mem.text}
                            </p>
                            {!isArchived && (
                              <div className="flex shrink-0 items-center gap-0.5">
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="size-7 cursor-pointer text-muted-foreground hover:text-foreground"
                                  title="Restore memory"
                                  aria-label="Restore memory"
                                  onClick={() =>
                                    void setMemorySuperseded({
                                      memoryId: mem._id,
                                      superseded: false,
                                    })
                                  }
                                >
                                  <RotateCcw className="size-3.5" />
                                </Button>
                                <ConfirmDeleteButton
                                  itemName={mem.text.slice(0, 60)}
                                  itemType="memory fact"
                                  ariaLabel="Delete memory"
                                  className="size-7 cursor-pointer text-muted-foreground hover:text-destructive"
                                  onConfirm={() => void removeMemory({ memoryId: mem._id })}
                                />
                              </div>
                            )}
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : activeSection === "vault" && isMeeting ? (
            /* Session Vault View */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <Archive className="size-4 text-primary" />
                    Session Vault
                  </h2>
                  <p className="pt-0.5 text-xs text-muted-foreground">
                    Past meeting notes and board excerpts archived when the Meeting Room is reset.
                  </p>
                </div>
                <Badge variant="secondary" className="text-[11px]">
                  {visibleVaultEntries.length}{" "}
                  {visibleVaultEntries.length === 1 ? "session" : "sessions"}
                </Badge>
              </div>

              {visibleVaultEntries.length === 0 ? (
                <div className="rounded-xl border border-dashed p-8 text-center text-xs text-muted-foreground">
                  {queryLower
                    ? "No archived sessions match your filter."
                    : "No archived meetings yet. When you reset the Meeting Room, your notes and meeting excerpt are saved here automatically."}
                </div>
              ) : (
                <div className="space-y-3">
                  {visibleVaultEntries.map((entry) => (
                    <div
                      key={entry._id}
                      className="space-y-3 rounded-xl border bg-card p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-semibold">{entry.title}</h3>
                          <p className="text-[11px] text-muted-foreground">
                            {new Date(entry.archivedAt).toLocaleString()} · {entry.blockCount}{" "}
                            board blocks · {entry.messageCount} messages
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          {!isArchived && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={savingVaultId === entry._id}
                              onClick={() => void handleSaveVaultToDocs(entry)}
                              className="h-7 cursor-pointer gap-1 px-2 text-[11px]"
                            >
                              {savingVaultId === entry._id ? (
                                <Spinner className="size-3" />
                              ) : (
                                <FolderPlus className="size-3" />
                              )}
                              Save to Source Docs
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-7 cursor-pointer"
                            onClick={() => void handleCopyVault(entry)}
                            title="Copy notes & excerpt"
                            aria-label="Copy vault entry"
                          >
                            {copiedVaultId === entry._id ? (
                              <Check className="size-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="size-3.5" />
                            )}
                          </Button>
                          {onDeleteVaultEntry && (
                            <ConfirmDeleteButton
                              itemName={entry.title || "vault entry"}
                              itemType="vault entry"
                              ariaLabel="Delete from Vault"
                              onConfirm={() => onDeleteVaultEntry(entry._id)}
                              className="size-7 cursor-pointer text-muted-foreground hover:text-destructive"
                            />
                          )}
                        </div>
                      </div>

                      {entry.participantNames.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {entry.participantNames.map((name) => (
                            <Badge
                              key={name}
                              variant="secondary"
                              className="text-[10px] font-normal"
                            >
                              {name}
                            </Badge>
                          ))}
                        </div>
                      )}

                      {entry.groundingPrompt && (
                        <div className="rounded-lg bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                          <span className="font-semibold text-foreground">Grounding:</span>{" "}
                          {entry.groundingPrompt}
                        </div>
                      )}

                      {entry.notesMarkdown && (
                        <div className="rounded-lg border bg-background p-3">
                          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                            Meeting Notes
                          </p>
                          <MarkdownContent text={entry.notesMarkdown} compact />
                        </div>
                      )}

                      {entry.excerptSummary && (
                        <div className="rounded-lg bg-muted/25 p-3">
                          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                            Board &amp; Chat Excerpt
                          </p>
                          <pre className="whitespace-pre-wrap font-sans text-xs text-muted-foreground">
                            {entry.excerptSummary}
                          </pre>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* Folder View */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                <div className="flex items-center gap-2">
                  <FolderOpen
                    className={cn(
                      "size-4",
                      FOLDER_TONE_CLASSES[activeFolderDescriptor?.tone ?? "amber"],
                    )}
                  />
                  <h2 className="text-sm font-semibold">
                    {activeFolderDescriptor?.name ?? "Source Docs"}
                  </h2>
                  <Badge variant="secondary" className="text-[11px]">
                    {visibleFolderDocs.length}{" "}
                    {visibleFolderDocs.length === 1 ? "file" : "files"}
                  </Badge>
                </div>

                {!isArchived && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={uploadingFile}
                      onClick={() => uploadInputRef.current?.click()}
                      className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
                    >
                      {uploadingFile ? (
                        <Spinner className="size-3" />
                      ) : (
                        <Upload className="size-3" />
                      )}
                      Upload File
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={addingNote ? "secondary" : "outline"}
                      onClick={() => {
                        setAddingNote((v) => !v);
                        setAddingLink(false);
                      }}
                      className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
                    >
                      <Plus className="size-3" />
                      Add Note
                    </Button>
                    {isSourceOrCustomFolder && (
                      <Button
                        type="button"
                        size="sm"
                        variant={addingLink ? "secondary" : "outline"}
                        onClick={() => {
                          setAddingLink((v) => !v);
                          setAddingNote(false);
                        }}
                        className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
                      >
                        <Link2 className="size-3" />
                        Add Link
                      </Button>
                    )}
                  </div>
                )}
              </div>

              {isInternal && (
                <div className="rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">
                    Internal project inheritance active:
                  </span>{" "}
                  Agents here inherit main Company Knowledge. Click{" "}
                  <span className="font-medium text-foreground">Promote</span> on any document
                  to send it for Company Knowledge approval.
                </div>
              )}

              {addingNote && !isArchived && (
                <form
                  onSubmit={(e) => void handleCreateNote(e)}
                  className="space-y-2 rounded-lg border bg-muted/20 p-3"
                >
                  <Input
                    placeholder="Document title (e.g. Client Brief)"
                    value={noteTitle}
                    maxLength={PROJECT_LIMITS.docTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    className="h-8 bg-background text-xs"
                  />
                  <Textarea
                    rows={4}
                    placeholder="Paste client specs, meeting notes, or reference text..."
                    value={noteBody}
                    onChange={(e) => setNoteBody(e.target.value)}
                    className="bg-background text-xs"
                  />
                  <div className="flex justify-end gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs"
                      onClick={() => setAddingNote(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={!noteTitle.trim() || !noteBody.trim() || savingNote}
                      className="h-7 cursor-pointer text-xs"
                    >
                      {savingNote && <Spinner className="size-3" />}
                      Save Note
                    </Button>
                  </div>
                </form>
              )}

              {addingLink && !isArchived && (
                <form
                  onSubmit={(e) => void handleAddLink(e)}
                  className="space-y-2 rounded-lg border bg-muted/20 p-3"
                >
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input
                      placeholder="https://example.com/article"
                      value={linkUrl}
                      onChange={(e) => setLinkUrl(e.target.value)}
                      className="h-8 bg-background text-xs"
                      required
                    />
                    <Input
                      placeholder="Optional title (auto-detected if blank)"
                      value={linkTitle}
                      maxLength={PROJECT_LIMITS.docTitle}
                      onChange={(e) => setLinkTitle(e.target.value)}
                      className="h-8 bg-background text-xs"
                    />
                  </div>
                  <div className="flex justify-end gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs"
                      onClick={() => setAddingLink(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={!linkUrl.trim() || savingLink}
                      className="h-7 cursor-pointer text-xs"
                    >
                      {savingLink && <Spinner className="size-3" />}
                      Save Link
                    </Button>
                  </div>
                </form>
              )}

              {docs === undefined ? (
                <div className="flex justify-center py-8">
                  <Spinner />
                </div>
              ) : visibleFolderDocs.length === 0 ? (
                <div className="rounded-lg border border-dashed p-8 text-center text-xs text-muted-foreground">
                  {queryLower
                    ? "No files in this folder match your filter."
                    : activeSection === FILE_CABINET_FOLDERS.exports
                      ? "No saved canvas exports yet. Use Send to File Cabinet from any Document, Browser, Code preview, or Interactive Screen."
                      : activeSection === FILE_CABINET_FOLDERS.agents
                        ? "No saved agent blueprints yet. Use Save to File Cabinet from the Project Agent Factory."
                        : "This folder is empty. Upload a file, add a note, or save a web link."}
                </div>
              ) : (
                <div className="divide-y rounded-lg border">
                  {visibleFolderDocs.map((doc) => {
                    const meta = getDocVisualMeta(doc);
                    const TypeIcon = meta.Icon;
                    const sizeText = formatFileSize(doc.fileSize);
                    const isBlueprint =
                      doc.itemKind === "agent_blueprint" && Boolean(doc.agentBundleJson);
                    const promo = promotions?.find(
                      (p) => p.kind === "doc" && p.sourceId === doc._id,
                    );

                    return (
                      <div
                        key={doc._id}
                        className="flex flex-col justify-between gap-2.5 p-3 text-xs transition-colors hover:bg-muted/30 sm:flex-row sm:items-center"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-2.5">
                          <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md border bg-muted/40">
                            <TypeIcon className="size-4 text-primary" />
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate font-medium text-foreground">
                                {doc.title}
                              </span>
                              <Badge
                                variant="outline"
                                className={cn("h-4 px-1.5 text-[9px] font-semibold", meta.badgeClass)}
                              >
                                {meta.label}
                              </Badge>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-muted-foreground">
                              {sizeText && <span>{sizeText}</span>}
                              <span>{doc.charCount.toLocaleString()} chars</span>
                              <span>{formatShortDate(doc.createdAt)}</span>
                              {doc.sourceUrl && (
                                <a
                                  href={doc.sourceUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-primary hover:underline"
                                >
                                  {hostnameFromUrl(doc.sourceUrl)}
                                  <ExternalLink className="size-2.5" />
                                </a>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-7 cursor-pointer gap-1 px-2 text-[11px]"
                            onClick={() => setPreviewDocId(doc._id)}
                          >
                            <Eye className="size-3" /> Preview
                          </Button>

                          {!isArchived && folderOptions.length > 1 && (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 cursor-pointer gap-1 px-2 text-[11px]"
                                  title="Move to folder"
                                >
                                  <FolderInput className="size-3" /> Move
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-44">
                                {folderOptions
                                  .filter((opt) => opt.slug !== (doc.folder ?? FILE_CABINET_FOLDERS.sourceDocs))
                                  .map((opt) => (
                                    <DropdownMenuItem
                                      key={opt.slug}
                                      className="cursor-pointer text-xs"
                                      onSelect={async () => {
                                        try {
                                          await moveDocToFolder({
                                            docId: doc._id,
                                            folder: opt.slug,
                                          });
                                          toast.success(`Moved "${doc.title}" to ${opt.name}`);
                                        } catch (error) {
                                          toast.error(
                                            getErrorMessage(error, "Could not move file"),
                                          );
                                        }
                                      }}
                                    >
                                      {opt.name}
                                    </DropdownMenuItem>
                                  ))}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          )}

                          {!isArchived && onOpenCanvasItem && !isBlueprint && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 cursor-pointer gap-1 px-2 text-[11px]"
                              onClick={async () => {
                                try {
                                  const res = await openDocInCanvas({ docId: doc._id });
                                  const label =
                                    res.kind === "code"
                                      ? "Code & Preview"
                                      : res.kind === "web"
                                        ? "Web Reference"
                                        : "Document";
                                  toast.success(
                                    res.reused
                                      ? `Switched to "${doc.title}" in ${label}`
                                      : `Opened "${doc.title}" in ${label}`,
                                  );
                                  onOpenCanvasItem(res.itemId);
                                } catch (error) {
                                  toast.error(
                                    getErrorMessage(error, "Could not open in Canvas"),
                                  );
                                }
                              }}
                            >
                              <ArrowUpRight className="size-3" /> Open in Canvas
                            </Button>
                          )}

                          {isBlueprint && doc.agentBundleJson && (
                            <>
                              {!isArchived && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={importingDocId === doc._id}
                                  className="h-7 cursor-pointer gap-1 px-2 text-[11px]"
                                  onClick={async () => {
                                    setImportingDocId(doc._id);
                                    try {
                                      const res = await importBundleToProjectRoom({
                                        roomId: room._id,
                                        bundleJson: doc.agentBundleJson!,
                                      });
                                      toast.success(
                                        `Imported "${res.agentName}" to Room Factory`,
                                      );
                                      onAgentImported?.(res.agentId);
                                    } catch (error) {
                                      toast.error(
                                        getErrorMessage(
                                          error,
                                          "Could not import blueprint",
                                        ),
                                      );
                                    } finally {
                                      setImportingDocId(null);
                                    }
                                  }}
                                >
                                  {importingDocId === doc._id ? (
                                    <Spinner className="size-3" />
                                  ) : (
                                    <Bot className="size-3" />
                                  )}
                                  Import to Factory
                                </Button>
                              )}
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 cursor-pointer gap-1 px-2 text-[11px]"
                                onClick={() => {
                                  setDeployDoc({
                                    title: doc.title,
                                    bundleJson: doc.agentBundleJson!,
                                  });
                                  setDeployWorkspaceId(
                                    targetWorkspaces?.[0]?._id ?? "",
                                  );
                                }}
                              >
                                <Rocket className="size-3" /> Deploy
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                title="Download .json blueprint"
                                aria-label="Download blueprint JSON"
                                className="size-7 cursor-pointer text-muted-foreground hover:text-foreground"
                                onClick={() =>
                                  downloadTextBlob(
                                    doc.agentBundleJson!,
                                    doc.fileName || `${slugifyName(doc.title)}.agent.json`,
                                    "application/json",
                                  )
                                }
                              >
                                <Download className="size-3.5" />
                              </Button>
                            </>
                          )}

                          {isInternal && !isArchived && (
                            promo?.status === "approved" ? (
                              <Badge variant="secondary" className="text-[10px]">
                                In Company
                              </Badge>
                            ) : promo?.status === "pending" ? (
                              <Badge variant="outline" className="text-[10px]">
                                Pending approval
                              </Badge>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 cursor-pointer gap-1 px-2 text-[11px]"
                                onClick={async () => {
                                  try {
                                    await requestPromotion({
                                      roomId: room._id,
                                      kind: "doc",
                                      sourceId: doc._id,
                                    });
                                    toast.success(
                                      "Sent document to Company Knowledge for approval.",
                                    );
                                  } catch (error) {
                                    toast.error(
                                      getErrorMessage(error, "Could not request promotion"),
                                    );
                                  }
                                }}
                              >
                                <ArrowUpRight className="size-3" /> Promote
                              </Button>
                            )
                          )}

                          {!isArchived && (
                            <ConfirmDeleteButton
                              itemName={doc.title}
                              itemType="file"
                              className="size-7 shrink-0 text-muted-foreground hover:text-destructive"
                              onConfirm={async () => {
                                await removeDoc({ docId: doc._id });
                                toast.success(`Deleted "${doc.title}"`);
                              }}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Document / PDF / Markdown Preview */}
      {!hideSidebar && (
        <DocumentPreviewDialog
          open={previewDocId !== null}
          onOpenChange={(open) => !open && setPreviewDocId(null)}
          loading={previewDocId !== null && previewDoc === undefined}
          doc={previewDoc}
          subtitle={`${room.name} · File Cabinet`}
        />
      )}

      {/* Deploy Agent Blueprint to Workspace */}
      <Dialog
        open={deployDoc !== null}
        onOpenChange={(open) => !deploying && !open && setDeployDoc(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Rocket className="size-4 text-primary" />
              Deploy Agent Blueprint
            </DialogTitle>
            <DialogDescription className="text-xs">
              Install <strong>{deployDoc?.title}</strong> directly into a workspace&apos;s active
              workforce.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-1">
            {targetWorkspaces === undefined ? (
              <Skeleton className="h-9 w-full" />
            ) : targetWorkspaces.length === 0 ? (
              <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
                No workspaces with edit access were found.
              </p>
            ) : (
              <Select value={deployWorkspaceId} onValueChange={setDeployWorkspaceId}>
                <SelectTrigger className="h-9 w-full text-xs">
                  <SelectValue placeholder="Select target workspace" />
                </SelectTrigger>
                <SelectContent>
                  {targetWorkspaces.map((ws) => (
                    <SelectItem key={ws._id} value={ws._id} className="text-xs">
                      {ws.name} ({ws.role})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={deploying}
              onClick={() => setDeployDoc(null)}
              className="cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!deployWorkspaceId || deploying}
              onClick={() => void handleDeployBlueprint()}
              className="cursor-pointer gap-1.5"
            >
              {deploying && <Spinner className="size-3.5" />}
              {deploying ? "Deploying..." : "Deploy to Workspace"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
