import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  Archive,
  ArchiveRestore,
  MoreVertical,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { useMultiSelectIds } from "@/hooks/use-multi-select-ids.ts";
import { cn } from "@/lib/utils.ts";
import { ConfirmDeleteDialog } from "@/components/confirm-delete.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import { getErrorMessage } from "@/lib/errors.ts";

type ProjectThreadListProps = {
  roomId: Id<"rooms">;
  activeThreadId: Id<"projectThreads"> | undefined;
  onSelectThread: (threadId: Id<"projectThreads"> | undefined) => void;
  onCreateFreshThread?: () => Promise<Id<"projectThreads"> | undefined>;
  archivedProject?: boolean;
  compact?: boolean;
};

export default function ProjectThreadList({
  roomId,
  activeThreadId,
  onSelectThread,
  onCreateFreshThread,
  archivedProject = false,
  compact = false,
}: ProjectThreadListProps) {
  const threads = useQuery(api.projects.listThreads, { roomId });
  const createThread = useMutation(api.projects.createThread);
  const renameThread = useMutation(api.projects.renameThread);
  const setThreadPinned = useMutation(api.projects.setThreadPinned);
  const setThreadArchived = useMutation(api.projects.setThreadArchived);
  const deleteThread = useMutation(api.projects.deleteThread);
  const deleteThreads = useMutation(api.projects.deleteThreads);

  const [tab, setTab] = useState<"active" | "archived">("active");
  const [editingId, setEditingId] = useState<Id<"projectThreads"> | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [deletingThread, setDeletingThread] = useState<{ id: Id<"projectThreads">; title: string } | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  const { activeThreads, archivedThreads } = useMemo(() => {
    const all = threads ?? [];
    return {
      activeThreads: all.filter((t) => t.status === "active"),
      archivedThreads: all.filter((t) => t.status === "archived"),
    };
  }, [threads]);

  const handleNewChat = async () => {
    if (archivedProject || creating) return;
    setCreating(true);
    try {
      const nextId = onCreateFreshThread
        ? await onCreateFreshThread()
        : await createThread({ roomId });
      setTab("active");
      if (nextId) onSelectThread(nextId);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not create chat"));
    } finally {
      setCreating(false);
    }
  };

  const startRename = (threadId: Id<"projectThreads">, currentTitle: string) => {
    setEditingId(threadId);
    setDraftTitle(currentTitle);
  };

  const commitRename = async () => {
    if (!editingId) return;
    const id = editingId;
    const trimmed = draftTitle.trim();
    setEditingId(null);
    if (!trimmed) return;
    try {
      await renameThread({ threadId: id, title: trimmed });
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not rename chat"));
    }
  };

  const handleTogglePin = async (threadId: Id<"projectThreads">, nextPinned: boolean) => {
    try {
      await setThreadPinned({ threadId, pinned: nextPinned });
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update pin"));
    }
  };

  const handleToggleArchive = async (threadId: Id<"projectThreads">, nextArchived: boolean) => {
    try {
      await setThreadArchived({ threadId, archived: nextArchived });
      if (nextArchived && activeThreadId === threadId) {
        onSelectThread(undefined);
      }
      toast.success(nextArchived ? "Chat archived" : "Chat restored");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update chat"));
    }
  };

  const handleDelete = async (threadId: Id<"projectThreads">) => {
    try {
      await deleteThread({ threadId });
      if (activeThreadId === threadId) {
        onSelectThread(undefined);
      }
      toast.success("Chat deleted");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not delete chat"));
    }
  };

  const { pinnedThreads, regularThreads, displayOrderedIds, visibleCount } = useMemo(() => {
    const visible = tab === "active" ? activeThreads : archivedThreads;
    const pinned = visible.filter((t) => Boolean(t.pinned));
    const regular = visible.filter((t) => !t.pinned);
    return {
      pinnedThreads: pinned,
      regularThreads: regular,
      displayOrderedIds: [...pinned, ...regular].map((t) => t._id),
      visibleCount: visible.length,
    };
  }, [tab, activeThreads, archivedThreads]);
  const multi = useMultiSelectIds(displayOrderedIds);
  const { hasSelection, clearSelection } = multi;

  useEffect(() => {
    if (!hasSelection || confirmBulkDelete || deletingThread || editingId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        clearSelection();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hasSelection, clearSelection, confirmBulkDelete, deletingThread, editingId]);

  const handleBulkDelete = async () => {
    const targetIds = multi.selectedList;
    if (targetIds.length === 0) return;
    try {
      const res = await deleteThreads({ threadIds: targetIds });
      if (activeThreadId && targetIds.includes(activeThreadId)) {
        onSelectThread(undefined);
      }
      multi.clearSelection();
      toast.success(`Deleted ${res.deleted} chat${res.deleted === 1 ? "" : "s"}`);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not delete selected chats"));
    }
  };

  const renderThreadRow = (t: (typeof activeThreads)[number]) => {
    const isSelected = t._id === activeThreadId;
    const isMultiSelected = multi.selectedIds.has(t._id);
    const isPinned = Boolean(t.pinned);
    const isArchived = t.status === "archived";

    if (editingId === t._id) {
      return (
        <div key={t._id} className="px-1 py-0.5">
          <input
            autoFocus
            value={draftTitle}
            maxLength={80}
            onChange={(e) => setDraftTitle(e.target.value)}
            onBlur={() => void commitRename()}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void commitRename();
              } else if (e.key === "Escape") {
                setEditingId(null);
              }
            }}
            className="h-7 w-full rounded-md border border-blue-500 bg-background px-2 text-xs text-foreground outline-none"
          />
        </div>
      );
    }

    return (
      <div
        key={t._id}
        data-multi-selected={isMultiSelected ? "true" : undefined}
        className={cn(
          "group flex select-none items-center gap-1.5 rounded-lg px-2 py-1.5 transition",
          isMultiSelected
            ? "bg-primary/20 font-medium text-foreground ring-1 ring-primary/50"
            : isSelected
              ? "bg-primary/15 font-medium text-foreground ring-1 ring-primary/30"
              : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
        )}
      >
        <Checkbox
          checked={isMultiSelected}
          aria-label={`Select ${t.title}`}
          onClick={(e) => {
            e.stopPropagation();
            if (e.shiftKey) {
              multi.handleItemClick(t._id, e, activeThreadId);
            } else {
              multi.toggleId(t._id);
            }
          }}
          className={cn(
            "size-3.5 shrink-0 cursor-pointer border-muted-foreground/45 transition",
            !isMultiSelected &&
              !multi.hasSelection &&
              "border-muted-foreground/40 group-hover:border-muted-foreground/70",
          )}
        />
        <button
          type="button"
          onMouseDown={(e) => {
            if (e.shiftKey || e.ctrlKey || e.metaKey) {
              e.preventDefault();
            }
          }}
          onClick={(e) => {
            if (multi.handleItemClick(t._id, e, activeThreadId)) {
              return;
            }
            onSelectThread(t._id);
          }}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left"
        >
          {isPinned && <Pin className="size-3 shrink-0 text-blue-500" />}
          <span className="truncate">{t.title}</span>
        </button>

        <div className="flex shrink-0 items-center gap-0.5 opacity-80 transition group-hover:opacity-100">
          <button
            type="button"
            title={isPinned ? "Unpin chat" : "Pin chat"}
            aria-label={isPinned ? `Unpin ${t.title}` : `Pin ${t.title}`}
            onClick={() => void handleTogglePin(t._id, !isPinned)}
            className={cn(
              "hidden rounded p-1 transition group-hover:inline-flex hover:bg-background/80",
              isPinned && "inline-flex text-blue-500",
            )}
          >
            {isPinned ? <PinOff className="size-3" /> : <Pin className="size-3" />}
          </button>
          <button
            type="button"
            title={isArchived ? "Restore chat" : "Archive chat"}
            aria-label={isArchived ? `Restore ${t.title}` : `Archive ${t.title}`}
            onClick={() => void handleToggleArchive(t._id, !isArchived)}
            className="hidden rounded p-1 transition group-hover:inline-flex hover:bg-background/80"
          >
            {isArchived ? <ArchiveRestore className="size-3" /> : <Archive className="size-3" />}
          </button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                title="Chat options"
                aria-label={`Options for ${t.title}`}
                className="inline-flex rounded p-1 transition hover:bg-background/80"
              >
                <MoreVertical className="size-3.5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40 text-xs">
              <DropdownMenuItem onClick={() => startRename(t._id, t.title)}>
                <Pencil className="size-3.5" /> Rename
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => void handleTogglePin(t._id, !isPinned)}>
                {isPinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />}
                {isPinned ? "Unpin" : "Pin"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => void handleToggleArchive(t._id, !isArchived)}>
                {isArchived ? (
                  <ArchiveRestore className="size-3.5" />
                ) : (
                  <Archive className="size-3.5" />
                )}
                {isArchived ? "Restore" : "Archive"}
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                onClick={() => setDeletingThread({ id: t._id, title: t.title })}
              >
                <Trash2 className="size-3.5" /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col text-xs">
      {/* Header: Active / Archived filter + New Chat */}
      <div className={cn("flex items-center justify-between gap-2 border-b", compact ? "px-2 py-1.5" : "p-3")}>
        <Tabs
          value={tab}
          onValueChange={(v) => {
            setTab(v as "active" | "archived");
            multi.clearSelection();
          }}
        >
          <TabsList variant="segmented">
            <TabsTrigger value="active" className="px-2 py-0.5 text-[11px]">
              Active ({activeThreads.length})
            </TabsTrigger>
            <TabsTrigger value="archived" className="px-2 py-0.5 text-[11px]">
              Archived ({archivedThreads.length})
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {!archivedProject && (
          <button
            type="button"
            disabled={creating}
            onClick={() => void handleNewChat()}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-blue-600 px-2 py-1 text-[11px] font-medium text-white transition hover:bg-blue-500 disabled:opacity-50"
          >
            <Plus className="size-3" />
            New chat
          </button>
        )}
      </div>

      {multi.hasSelection && (
        <div
          role="region"
          aria-label="Multi-select actions"
          className="flex flex-wrap items-center justify-between gap-1.5 border-b bg-primary/8 px-2.5 py-1.5 text-[11px]"
        >
          <span className="font-medium text-foreground">
            {multi.selectedCount} selected
          </span>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() =>
                multi.selectedCount === displayOrderedIds.length
                  ? multi.clearSelection()
                  : multi.selectAll()
              }
              className="h-6 cursor-pointer px-2 text-[11px]"
            >
              {multi.selectedCount === displayOrderedIds.length
                ? "Clear"
                : "Select all"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              onClick={() => setConfirmBulkDelete(true)}
              className="h-6 cursor-pointer gap-1 px-2 text-[11px]"
            >
              <Trash2 className="size-3" />
              Delete ({multi.selectedCount})
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-label="Cancel selection"
              onClick={() => multi.clearSelection()}
              className="h-6 cursor-pointer px-2 text-[11px] text-muted-foreground hover:text-foreground"
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* Pinned chats first, then regular chats newest first */}
      <div className={cn("space-y-0.5 overflow-y-auto", compact ? "p-1.5" : "p-2")}>
        {pinnedThreads.map(renderThreadRow)}

        {regularThreads.map(renderThreadRow)}

        {visibleCount >= 2 && !multi.hasSelection && (
          <p className="px-2 pt-1.5 text-[10px] text-muted-foreground/75">
            Tip: Click checkboxes, Ctrl/Cmd+Click, or Shift+Click to multi-select (Esc to cancel).
          </p>
        )}

        {tab === "active" && activeThreads.length === 0 && (
          <p className="px-2 py-4 text-center text-[11px] text-muted-foreground">
            No active chats yet.
          </p>
        )}

        {tab === "archived" && archivedThreads.length === 0 && (
          <p className="px-2 py-4 text-center text-[11px] text-muted-foreground">
            No archived chats yet.
          </p>
        )}
      </div>

      <ConfirmDeleteDialog
        open={deletingThread !== null}
        onOpenChange={(open) => !open && setDeletingThread(null)}
        title="Delete chat thread?"
        description={
          deletingThread
            ? `Are you sure you want to delete "${deletingThread.title}" and its messages? This cannot be undone.`
            : undefined
        }
        onConfirm={() =>
          deletingThread ? handleDelete(deletingThread.id) : Promise.resolve()
        }
      />
      <ConfirmDeleteDialog
        open={confirmBulkDelete}
        onOpenChange={(open) => !open && setConfirmBulkDelete(false)}
        title={`Delete ${multi.selectedCount} selected chat${multi.selectedCount === 1 ? "" : "s"}?`}
        description={`Are you sure you want to permanently delete ${multi.selectedCount} selected chat thread${multi.selectedCount === 1 ? "" : "s"} and their messages? This cannot be undone.`}
        onConfirm={handleBulkDelete}
      />
    </div>
  );
}
