import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  MoreHorizontal,
  Sparkles,
  Trash2,
} from "lucide-react";
import { StudioUndoRedoControls } from "@/components/studio-ui.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { cn } from "@/lib/utils.ts";
import type { IntakeStatus, StudioTab } from "./chatbot-types.ts";

export function ChatbotStudioHeader({
  botName,
  effectiveSlug,
  publicUrl,
  status,
  editorTab,
  isSaved,
  formDirty,
  saving,
  canUndo,
  canRedo,
  aiUndoHighlight,
  onBack,
  onToggleStatus,
  onCopyLink,
  onUndo,
  onRedo,
  onFocusCopilot,
  onRequestDelete,
  onRequestDiscard,
}: {
  botName: string;
  effectiveSlug: string;
  publicUrl: string;
  status: IntakeStatus;
  editorTab: StudioTab;
  isSaved: boolean;
  formDirty: boolean;
  saving: boolean;
  canUndo: boolean;
  canRedo: boolean;
  aiUndoHighlight: boolean;
  onBack: () => void;
  onToggleStatus: (nextActive: boolean) => void;
  onCopyLink: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onFocusCopilot?: (prompt?: string) => void;
  onRequestDelete: () => void;
  onRequestDiscard: () => void;
}) {
  const isActive = status === "active";
  const showSavedState = isSaved && !formDirty;
  const saveButtonLabel = !isSaved
    ? "Create"
    : showSavedState
      ? "Saved"
      : "Save";
  const statusText = saving
    ? "Saving…"
    : formDirty
      ? "Unsaved"
      : isSaved
        ? "Saved"
        : "Draft";

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border/70 bg-background px-3 md:px-4">
      {/* Left: Back, Status Pill & Quiet Save State */}
      <div className="flex min-w-0 items-center gap-1.5">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={saving}
          onClick={onBack}
          title="Back to Chatbots"
          aria-label="Back to Chatbots"
          className="h-7 shrink-0 cursor-pointer gap-1 rounded-lg px-1.5 text-xs text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          <span className="hidden @[460px]:inline">Chatbots</span>
        </Button>

        <button
          type="button"
          role="switch"
          aria-checked={isActive}
          aria-label={`Toggle chatbot status (currently ${isActive ? "Active" : "Paused"})`}
          onClick={() => onToggleStatus(!isActive)}
          title={
            effectiveSlug
              ? `Toggle whether /chat/${effectiveSlug} accepts visitor messages`
              : "Toggle whether this chatbot accepts visitor messages"
          }
          className="inline-flex h-6 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-border/80 bg-card px-2.5 text-[11px] font-medium whitespace-nowrap text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <span
            className={cn(
              "size-1.5 rounded-full",
              isActive
                ? "bg-emerald-500"
                : "border-[1.5px] border-muted-foreground/60 bg-transparent",
            )}
          />
          <span>{isActive ? "Active" : "Paused"}</span>
        </button>

        <span className="hidden shrink-0 text-[11px] whitespace-nowrap text-muted-foreground @[760px]:inline">
          {statusText}
        </span>
      </div>

      {/* Right: Optional Undo/Redo, Ask GIA, Create/Save & Overflow Menu */}
      <div className="flex shrink-0 items-center gap-1">
        {(canUndo || canRedo) && (
          <StudioUndoRedoControls
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={onUndo}
            onRedo={onRedo}
            highlightUndo={aiUndoHighlight}
            className="gap-0.5 [&>button]:h-7 [&>button]:rounded-lg [&>button:first-child]:px-2 [&>button:first-child>span]:hidden @[600px]:[&>button:first-child>span]:inline [&>button:last-child]:w-7"
          />
        )}

        {onFocusCopilot && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            title="Ask GIA"
            aria-label="Ask GIA"
            className="h-7 shrink-0 cursor-pointer gap-1 rounded-lg px-2 text-xs whitespace-nowrap"
            onClick={() =>
              onFocusCopilot(
                editorTab === "appearance"
                  ? `Help me customize the AI Chatbot appearance${botName ? ` for "${botName}"` : ""} (animated character, colors, surface tone, and greeting) without saving over my draft yet.`
                  : `Help me configure my Website AI Chatbot${botName ? ` "${botName}"` : ""} — suggest a warm welcome message, proactive greeting bubble, and 3 helpful starter prompts.`,
              )
            }
          >
            <Sparkles className="size-3.5 text-primary" />
            <span className="hidden @[560px]:inline">Ask GIA</span>
          </Button>
        )}

        <Button
          type="submit"
          size="sm"
          variant={showSavedState ? "outline" : "default"}
          disabled={saving}
          className="h-7 shrink-0 cursor-pointer gap-1 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap"
        >
          {saving ? (
            <Spinner className="size-3" />
          ) : showSavedState ? (
            <Check className="size-3 text-emerald-500" />
          ) : null}
          <span>{saveButtonLabel}</span>
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-7 shrink-0 cursor-pointer rounded-lg text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
              aria-label="More chatbot actions"
              title="More chatbot actions"
            >
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            {isSaved ? (
              <DropdownMenuItem asChild className="cursor-pointer gap-2 text-xs">
                <a href={publicUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="size-3.5" />
                  <span>Test live ↗</span>
                </a>
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem disabled className="gap-2 text-xs">
                <ExternalLink className="size-3.5" />
                <span>Test live (save first)</span>
              </DropdownMenuItem>
            )}

            <DropdownMenuItem
              className="cursor-pointer gap-2 text-xs"
              onSelect={onCopyLink}
            >
              <Copy className="size-3.5" />
              <span>Copy public link</span>
            </DropdownMenuItem>

            <DropdownMenuSeparator />

            {isSaved ? (
              <DropdownMenuItem
                variant="destructive"
                className="cursor-pointer gap-2 text-xs"
                onSelect={onRequestDelete}
              >
                <Trash2 className="size-3.5" />
                <span>Delete chatbot</span>
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem
                variant="destructive"
                className="cursor-pointer gap-2 text-xs"
                onSelect={onRequestDiscard}
              >
                <Trash2 className="size-3.5" />
                <span>Discard draft</span>
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
