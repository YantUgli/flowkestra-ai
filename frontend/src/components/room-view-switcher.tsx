import { useRef, useState } from "react";
import {
  Bot,
  Check,
  FileText,
  FolderOpen,
  Globe,
  Link2,
  MoreVertical,
  Plus,
  Presentation,
  RotateCcw,
  Settings,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { ConfirmDeleteDialog } from "@/components/confirm-delete.tsx";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { cn } from "@/lib/utils.ts";

export type UnifiedViewItem = {
  id: string;
  kind: "board" | "doc" | "web" | "code";
  title: string;
  /** When false (cloud-linked Library file or blank untouched tab), X closes directly with no prompt. */
  needsSaveOnClose?: boolean;
};

function ViewIcon({ kind }: { kind: UnifiedViewItem["kind"] }) {
  if (kind === "board") {
    return <Presentation className="size-3.5 shrink-0 text-primary" strokeWidth={1.75} />;
  }
  if (kind === "web" || kind === "code") {
    return <Globe className="size-3.5 shrink-0 text-sky-500" strokeWidth={1.75} />;
  }
  return <FileText className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={1.75} />;
}

export function RoomViewTabs({
  views,
  activeViewId,
  active = true,
  onSelectView,
  onAddView,
  onRenameView,
  onCloseView,
  onSaveAndCloseView,
  onRequestSaveAndCloseView,
  disabled = false,
  allowBoard = true,
}: {
  views: UnifiedViewItem[];
  activeViewId: string | null;
  active?: boolean;
  onSelectView: (id: string) => void;
  onAddView: (kind: "board" | "doc" | "web") => void;
  onRenameView?: (id: string, nextTitle: string) => void | Promise<void>;
  onCloseView?: (id: string) => void | Promise<void>;
  onSaveAndCloseView?: (id: string) => void | Promise<void>;
  onRequestSaveAndCloseView?: (id: string) => void | Promise<void>;
  disabled?: boolean;
  allowBoard?: boolean;
}) {
  const [pendingCloseView, setPendingCloseView] = useState<UnifiedViewItem | null>(null);
  const [closeBusy, setCloseBusy] = useState<"save" | "discard" | null>(null);
  const [editingViewId, setEditingViewId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState("");
  const cancelRenameRef = useRef(false);

  const visibleViews = allowBoard ? views : views.filter((v) => v.kind !== "board");
  const activeView = visibleViews.find((v) => v.id === activeViewId) ?? visibleViews[0];

  const startEditing = (view: UnifiedViewItem) => {
    if (disabled || !onRenameView) return;
    cancelRenameRef.current = false;
    setEditingViewId(view.id);
    setEditingValue(view.title);
  };

  const commitEditing = (view: UnifiedViewItem) => {
    if (cancelRenameRef.current) {
      cancelRenameRef.current = false;
      setEditingViewId(null);
      return;
    }
    const trimmed = editingValue.trim();
    setEditingViewId(null);
    if (!trimmed || trimmed === view.title || !onRenameView) return;
    void onRenameView(view.id, trimmed);
  };

  return (
    <div className="flex h-full min-w-0 flex-1 items-center gap-1.5">
      <div className="folder-tabs-rail min-w-0 items-center py-0">
        {visibleViews.map((view) => {
        const isActive = active && view.id === activeView?.id;
        const isEditing = editingViewId === view.id;
        return (
          <div
            key={view.id}
            data-state={isActive ? "active" : "inactive"}
            className={cn(
              "folder-tab group",
              isEditing ? "max-w-[230px]" : "max-w-[200px]",
            )}
          >
            {isEditing ? (
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <ViewIcon kind={view.kind} />
                <input
                  type="text"
                  autoFocus
                  value={editingValue}
                  maxLength={120}
                  aria-label={`Rename ${view.title}`}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => setEditingValue(e.target.value)}
                  onBlur={() => commitEditing(view)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      e.currentTarget.blur();
                    } else if (e.key === "Escape") {
                      e.preventDefault();
                      cancelRenameRef.current = true;
                      setEditingViewId(null);
                    }
                  }}
                  className="w-32 min-w-[72px] bg-transparent text-xs font-medium text-foreground outline-none"
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (isActive && onRenameView && !disabled) {
                    startEditing(view);
                  } else {
                    onSelectView(view.id);
                  }
                }}
                onDoubleClick={() => startEditing(view)}
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left"
                title={
                  onRenameView && !disabled
                    ? `${view.title} (${isActive ? "Click or double-click to rename" : "Double-click to rename"})`
                    : view.title
                }
              >
                <ViewIcon kind={view.kind} />
                <span className="truncate">{view.title}</span>
              </button>
            )}
            {onCloseView && !disabled && visibleViews.length > 1 && !isEditing && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const shouldPrompt =
                    Boolean(onRequestSaveAndCloseView || onSaveAndCloseView) &&
                    view.needsSaveOnClose !== false;
                  if (!shouldPrompt && (onRequestSaveAndCloseView || onSaveAndCloseView)) {
                    void onCloseView(view.id);
                    return;
                  }
                  setPendingCloseView(view);
                }}
                title={`Close ${view.title}`}
                aria-label={`Close ${view.title}`}
                className="shrink-0 rounded p-0.5 text-muted-foreground opacity-60 transition hover:bg-muted hover:text-destructive group-hover:opacity-100"
              >
                <X className="size-3" strokeWidth={1.75} />
              </button>
            )}
          </div>
        );
      })}
      </div>

      {!disabled && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              data-testid="add-view-menu-trigger"
              title="Add view"
              className="h-7 shrink-0 cursor-pointer gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
            >
              <Plus className="size-3.5" />
              <span>New</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-48 bg-background">
            {allowBoard && (
              <DropdownMenuItem className="cursor-pointer gap-2 text-xs" onSelect={() => onAddView("board")}>
                <Presentation className="size-3.5 text-primary" />
                Interactive Screen
              </DropdownMenuItem>
            )}
            <DropdownMenuItem className="cursor-pointer gap-2 text-xs" onSelect={() => onAddView("doc")}>
              <FileText className="size-3.5" />
              Document
            </DropdownMenuItem>
            <DropdownMenuItem className="cursor-pointer gap-2 text-xs" onSelect={() => onAddView("web")}>
              <Globe className="size-3.5 text-sky-500" />
              Browser
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      {onRequestSaveAndCloseView || onSaveAndCloseView ? (
        <AlertDialog
          open={pendingCloseView !== null}
          onOpenChange={(open) => {
            if (!open && closeBusy === null) setPendingCloseView(null);
          }}
        >
          <AlertDialogContent className="gap-4 p-5 sm:max-w-[390px]">
            <AlertDialogHeader className="space-y-1 text-left">
              <AlertDialogTitle className="text-sm font-semibold leading-snug">
                Save changes to &ldquo;{pendingCloseView?.title ?? "file"}&rdquo; before closing?
              </AlertDialogTitle>
              <AlertDialogDescription className="text-xs leading-relaxed text-muted-foreground">
                Your unfiled changes will be lost if you close without saving to the Project Library.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className="flex-row items-center justify-between gap-2 pt-1 sm:justify-between">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={closeBusy !== null}
                className="h-8 cursor-pointer px-2.5 text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                onClick={() => {
                  if (!pendingCloseView || !onCloseView) return;
                  setCloseBusy("discard");
                  void Promise.resolve(onCloseView(pendingCloseView.id))
                    .then(() => {
                      setPendingCloseView(null);
                    })
                    .finally(() => {
                      setCloseBusy(null);
                    });
                }}
              >
                {closeBusy === "discard" && <Spinner className="mr-1.5 size-3" />}
                Don&apos;t Save
              </Button>
              <div className="flex items-center gap-2">
                <AlertDialogCancel
                  disabled={closeBusy !== null}
                  className="mt-0 h-8 cursor-pointer px-3 text-xs"
                >
                  Cancel
                </AlertDialogCancel>
                <Button
                  type="button"
                  size="sm"
                  disabled={closeBusy !== null}
                  className="h-8 cursor-pointer px-3.5 text-xs"
                  onClick={() => {
                    if (!pendingCloseView) return;
                    if (onRequestSaveAndCloseView) {
                      const targetId = pendingCloseView.id;
                      setPendingCloseView(null);
                      void onRequestSaveAndCloseView(targetId);
                      return;
                    }
                    if (!onSaveAndCloseView) return;
                    setCloseBusy("save");
                    void Promise.resolve(onSaveAndCloseView(pendingCloseView.id))
                      .then(() => {
                        setPendingCloseView(null);
                      })
                      .catch(() => {
                        // Keep dialog open so the user doesn't lose work if saving failed.
                      })
                      .finally(() => {
                        setCloseBusy(null);
                      });
                  }}
                >
                  {closeBusy === "save" && <Spinner className="mr-1.5 size-3" />}
                  Save
                </Button>
              </div>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : (
        <ConfirmDeleteDialog
          open={pendingCloseView !== null}
          onOpenChange={(open) => {
            if (!open) setPendingCloseView(null);
          }}
          title={`Remove "${pendingCloseView?.title ?? "view"}"?`}
          description="This permanently removes this view and its content."
          confirmLabel="Remove"
          onConfirm={() => {
            if (pendingCloseView && onCloseView) {
              void onCloseView(pendingCloseView.id);
            }
            setPendingCloseView(null);
          }}
        />
      )}
    </div>
  );
}

export function RoomToolsMenu({
  roomActions,
}: {
  roomActions: {
    onOpenLibrary?: () => void;
    libraryActive?: boolean;
    pendingRuleProposalsCount?: number;
    onOpenSettings?: () => void;
    settingsActive?: boolean;
    onResetMeeting?: () => void;
    resetDisabled?: boolean;
    disabled?: boolean;
  };
}) {
  const hasPendingProposals = (roomActions.pendingRuleProposalsCount ?? 0) > 0;

  const handleCopyLink = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(window.location.href).then(() => {
        toast.success("Page link copied");
      });
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          data-testid="room-more-menu-trigger"
          title="Room tools"
          aria-label="Room tools"
          className="relative size-8 cursor-pointer"
        >
          <MoreVertical className="size-4" />
          {hasPendingProposals && (
            <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-primary" />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56 bg-background">
        <DropdownMenuLabel className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Room Tools
        </DropdownMenuLabel>
        {roomActions.onOpenLibrary && (
          <DropdownMenuItem
            className="cursor-pointer gap-2 text-xs"
            onSelect={roomActions.onOpenLibrary}
          >
            <FolderOpen className="size-3.5" />
            <span className="flex-1">Library</span>
            {hasPendingProposals && <span className="size-1.5 rounded-full bg-primary" />}
            {roomActions.libraryActive && <Check className="size-3.5 shrink-0 text-primary" />}
          </DropdownMenuItem>
        )}
        {roomActions.onOpenSettings && (
          <DropdownMenuItem
            disabled={roomActions.disabled}
            className="cursor-pointer gap-2 text-xs"
            onSelect={roomActions.onOpenSettings}
          >
            <Settings className="size-3.5" />
            <span className="flex-1">Settings</span>
            {roomActions.settingsActive && <Check className="size-3.5 shrink-0 text-primary" />}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem className="cursor-pointer gap-2 text-xs" onSelect={handleCopyLink}>
          <Link2 className="size-3.5" />
          <span>Copy Page Link</span>
        </DropdownMenuItem>
        {roomActions.onResetMeeting && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={roomActions.resetDisabled}
              className="cursor-pointer gap-2 text-xs text-destructive focus:text-destructive"
              onSelect={roomActions.onResetMeeting}
            >
              <RotateCcw className="size-3.5" />
              <span>Clear / Reset Meeting</span>
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default function RoomViewSwitcher({
  views,
  activeViewId,
  onSelectView,
  onAddView,
  onCloseView,
  disabled = false,
  allowBoard = true,
  agentFactory,
  roomActions,
}: {
  views: UnifiedViewItem[];
  activeViewId: string | null;
  onSelectView: (id: string) => void;
  onAddView: (kind: "board" | "doc" | "web") => void;
  onCloseView?: (id: string) => void;
  disabled?: boolean;
  allowBoard?: boolean;
  agentFactory?: {
    active: boolean;
    count?: number;
    onOpen: () => void;
  };
  roomActions?: {
    onOpenFiles?: () => void;
    filesActive?: boolean;
    pendingRuleProposalsCount?: number;
    onOpenSettings?: () => void;
    settingsActive?: boolean;
    onResetMeeting?: () => void;
    resetDisabled?: boolean;
    disabled?: boolean;
  };
}) {
  const [pendingCloseView, setPendingCloseView] = useState<UnifiedViewItem | null>(null);
  const visibleViews = allowBoard ? views : views.filter((v) => v.kind !== "board");
  const activeView = visibleViews.find((v) => v.id === activeViewId) ?? visibleViews[0];
  const hasPendingProposals = (roomActions?.pendingRuleProposalsCount ?? 0) > 0;

  return (
    <div className="flex items-center">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            disabled={disabled && !roomActions}
            data-testid="room-more-menu-trigger"
            title="Views, File Cabinet & Settings"
            aria-label="Views, File Cabinet & Settings"
            className="relative size-8 cursor-pointer"
          >
            <MoreVertical className="size-4" />
            {hasPendingProposals && (
              <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-primary" />
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60 bg-background">
          <DropdownMenuLabel className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Open Views ({visibleViews.length})
          </DropdownMenuLabel>
          {visibleViews.map((view) => {
            const isActive = !agentFactory?.active && view.id === activeView?.id;
            return (
              <div
                key={view.id}
                className={cn(
                  "flex items-center justify-between gap-1 rounded-sm px-2 py-1.5 text-xs hover:bg-muted",
                  isActive && "bg-muted/70 font-medium",
                )}
              >
                <button
                  type="button"
                  onClick={() => onSelectView(view.id)}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                >
                  <ViewIcon kind={view.kind} />
                  <span className="truncate">{view.title}</span>
                  {isActive && <Check className="ml-auto size-3.5 shrink-0 text-primary" />}
                </button>
                {onCloseView && !disabled && visibleViews.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPendingCloseView(view);
                    }}
                    title={`Close ${view.title}`}
                    aria-label={`Close ${view.title}`}
                    className="rounded p-0.5 text-muted-foreground hover:bg-background hover:text-destructive"
                  >
                    <X className="size-3" />
                  </button>
                )}
              </div>
            );
          })}

          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Add View
          </DropdownMenuLabel>
          {allowBoard && (
            <DropdownMenuItem disabled={disabled} className="cursor-pointer gap-2 text-xs" onSelect={() => onAddView("board")}>
              <Plus className="size-3.5 text-primary" />
              <Presentation className="size-3.5" />
              Interactive Screen
            </DropdownMenuItem>
          )}
          <DropdownMenuItem disabled={disabled} className="cursor-pointer gap-2 text-xs" onSelect={() => onAddView("doc")}>
            <Plus className="size-3.5 text-primary" />
            <FileText className="size-3.5" />
            Document
          </DropdownMenuItem>
          <DropdownMenuItem disabled={disabled} className="cursor-pointer gap-2 text-xs" onSelect={() => onAddView("web")}>
            <Plus className="size-3.5 text-primary" />
            <Globe className="size-3.5" />
            Browser
          </DropdownMenuItem>
          {agentFactory && (
            <DropdownMenuItem
              disabled={disabled}
              className="cursor-pointer gap-2 text-xs"
              onSelect={agentFactory.onOpen}
            >
              <Plus className="size-3.5 text-primary" />
              <Bot className="size-3.5 text-primary" />
              <span className="flex-1">Agent Factory</span>
              {(agentFactory.count ?? 0) > 0 && (
                <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                  {agentFactory.count}
                </Badge>
              )}
              {agentFactory.active && <Check className="size-3.5 shrink-0 text-primary" />}
            </DropdownMenuItem>
          )}
          {roomActions && (roomActions.onOpenFiles || roomActions.onOpenSettings || roomActions.onResetMeeting) && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Room Tools
              </DropdownMenuLabel>
              {roomActions.onOpenFiles && (
                <DropdownMenuItem
                  disabled={roomActions.disabled}
                  className="cursor-pointer gap-2 text-xs"
                  onSelect={roomActions.onOpenFiles}
                >
                  <FolderOpen className="size-3.5" />
                  <span className="flex-1">File Cabinet</span>
                  {hasPendingProposals && (
                    <span className="size-1.5 rounded-full bg-primary" />
                  )}
                  {roomActions.filesActive && <Check className="size-3.5 shrink-0 text-primary" />}
                </DropdownMenuItem>
              )}
              {roomActions.onOpenSettings && (
                <DropdownMenuItem
                  disabled={roomActions.disabled}
                  className="cursor-pointer gap-2 text-xs"
                  onSelect={roomActions.onOpenSettings}
                >
                  <Settings className="size-3.5" />
                  <span className="flex-1">Settings</span>
                  {roomActions.settingsActive && <Check className="size-3.5 shrink-0 text-primary" />}
                </DropdownMenuItem>
              )}
              {roomActions.onResetMeeting && (
                <DropdownMenuItem
                  disabled={roomActions.resetDisabled}
                  className="cursor-pointer gap-2 text-xs text-destructive focus:text-destructive"
                  onSelect={roomActions.onResetMeeting}
                >
                  <RotateCcw className="size-3.5" />
                  <span>Clear / Reset Meeting</span>
                </DropdownMenuItem>
              )}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDeleteDialog
        open={pendingCloseView !== null}
        onOpenChange={(open) => {
          if (!open) setPendingCloseView(null);
        }}
        title={`Remove "${pendingCloseView?.title ?? "view"}"?`}
        description="This permanently removes this view and its content."
        confirmLabel="Remove"
        onConfirm={() => {
          if (pendingCloseView && onCloseView) {
            void onCloseView(pendingCloseView.id);
          }
          setPendingCloseView(null);
        }}
      />
    </div>
  );
}
