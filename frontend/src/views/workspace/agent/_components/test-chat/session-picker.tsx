import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { formatDistanceToNow } from "date-fns";
import { History, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteDialog } from "@/components/confirm-delete.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { useMultiSelectIds } from "@/hooks/use-multi-select-ids.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";

type SessionPickerProps = {
  agentId: Id<"agents">;
  activeId: Id<"testSessions"> | null;
  onSelect: (id: Id<"testSessions"> | null) => void;
};

export default function SessionPicker({ agentId, activeId, onSelect }: SessionPickerProps) {
  const sessions = useQuery(api.test_chat.listSessions, { agentId });
  const remove = useMutation(api.test_chat.deleteSession);
  const removeMany = useMutation(api.test_chat.deleteSessions);
  const [confirmTarget, setConfirmTarget] = useState<{ id: Id<"testSessions">; title: string } | null>(null);
  const [confirmBulkOpen, setConfirmBulkOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const modifierFlagRef = useRef(false);

  const orderedIds = useMemo(
    () => (sessions ?? []).map((s) => s._id),
    [sessions],
  );
  const multi = useMultiSelectIds(orderedIds);

  const handleDelete = async (id: Id<"testSessions">) => {
    try {
      await remove({ sessionId: id });
      if (id === activeId) onSelect(null);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not delete that session"));
    }
  };

  const handleBulkDelete = async () => {
    const ids = multi.selectedList;
    if (ids.length === 0) return;
    try {
      const res = await removeMany({ sessionIds: ids });
      if (activeId && ids.includes(activeId)) {
        onSelect(null);
      }
      multi.clearSelection();
      toast.success(`Deleted ${res.deleted} test session${res.deleted === 1 ? "" : "s"}`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not delete selected sessions"));
    }
  };

  return (
    <>
    <DropdownMenu
      open={menuOpen}
      onOpenChange={(next) => {
        setMenuOpen(next);
        if (!next) modifierFlagRef.current = false;
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button size="icon" variant="ghost" className="size-8" aria-label="Past test sessions">
          <History className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-76"
        onEscapeKeyDown={(e) => {
          if (multi.hasSelection) {
            e.preventDefault();
            multi.clearSelection();
          }
        }}
      >
        <div className="flex items-center justify-between gap-2 px-2 py-1">
          <DropdownMenuLabel className="p-0 text-xs text-muted-foreground">
            Your test sessions
          </DropdownMenuLabel>
          {multi.hasSelection && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => multi.clearSelection()}
                className="cursor-pointer rounded px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setConfirmBulkOpen(true);
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded bg-destructive px-2 py-0.5 text-[11px] font-medium text-destructive-foreground hover:bg-destructive/90"
              >
                <Trash2 className="size-3" />
                Delete ({multi.selectedCount})
              </button>
            </div>
          )}
        </div>
        <DropdownMenuSeparator />
        {sessions === undefined ? (
          <div className="flex justify-center p-3">
            <Spinner />
          </div>
        ) : sessions.length === 0 ? (
          <p className="px-2 py-3 text-center text-xs text-muted-foreground">No sessions yet.</p>
        ) : (
          sessions.map((s) => {
            const isMultiSelected = multi.selectedIds.has(s._id);
            return (
              <DropdownMenuItem
                key={s._id}
                onPointerDown={(e) => {
                  modifierFlagRef.current = Boolean(e.ctrlKey || e.metaKey || e.shiftKey);
                  if (modifierFlagRef.current) {
                    e.preventDefault();
                  }
                }}
                onClick={(e) => {
                  if (e.ctrlKey || e.metaKey || e.shiftKey) {
                    e.preventDefault();
                    e.stopPropagation();
                    multi.handleItemClick(s._id, e, activeId);
                  }
                }}
                onSelect={(e) => {
                  if (modifierFlagRef.current) {
                    e.preventDefault();
                    modifierFlagRef.current = false;
                    return;
                  }
                  multi.clearSelection();
                  onSelect(s._id);
                }}
                className={cn(
                  "group cursor-pointer select-none gap-2",
                  isMultiSelected
                    ? "bg-primary/15 ring-1 ring-primary/40"
                    : s._id === activeId && "bg-accent",
                )}
              >
                <Checkbox
                  checked={isMultiSelected}
                  aria-label={`Select session ${s.title}`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    modifierFlagRef.current = true;
                  }}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    modifierFlagRef.current = false;
                    if (e.shiftKey) {
                      multi.handleItemClick(s._id, e, activeId);
                    } else {
                      multi.toggleId(s._id);
                    }
                  }}
                  className="size-3.5 shrink-0 cursor-pointer border-muted-foreground/45"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{s.title}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {formatDistanceToNow(new Date(s.lastMessageAt), { addSuffix: true })} · {s.messageCount} msgs
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`Delete session ${s.title}`}
                  className="cursor-pointer rounded p-1 text-muted-foreground opacity-0 group-hover:opacity-100 group-focus:opacity-100 hover:text-destructive focus-visible:opacity-100"
                  onClick={(e) => {
                    e.stopPropagation();
                    setConfirmTarget({ id: s._id, title: s.title });
                  }}
                >
                  <Trash2 className="size-3.5" />
                </button>
              </DropdownMenuItem>
            );
          })
        )}
        {sessions && sessions.length >= 2 && !multi.hasSelection && (
          <>
            <DropdownMenuSeparator />
            <p className="px-2 py-1 text-[10px] text-muted-foreground/80">
              Tip: Use checkboxes, Ctrl+Click, or Shift+Click (Esc to cancel).
            </p>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
    <ConfirmDeleteDialog
      open={confirmTarget !== null}
      onOpenChange={(open) => {
        if (!open) setConfirmTarget(null);
      }}
      title="Delete test session?"
      description={
        confirmTarget
          ? `Are you sure you want to delete "${confirmTarget.title}"? This cannot be undone.`
          : "Are you sure you want to delete this test session? This cannot be undone."
      }
      onConfirm={() => {
        if (confirmTarget) return handleDelete(confirmTarget.id);
      }}
    />
    <ConfirmDeleteDialog
      open={confirmBulkOpen}
      onOpenChange={(open) => {
        if (!open) setConfirmBulkOpen(false);
      }}
      title={`Delete ${multi.selectedCount} test session${multi.selectedCount === 1 ? "" : "s"}?`}
      description={`Are you sure you want to delete ${multi.selectedCount} selected test session${multi.selectedCount === 1 ? "" : "s"}? This cannot be undone.`}
      onConfirm={handleBulkDelete}
    />
    </>
  );
}
