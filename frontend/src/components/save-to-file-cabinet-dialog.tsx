import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  BookOpen,
  Bot,
  FileCode2,
  FileText,
  FolderOpen,
  FolderPlus,
  Globe,
  Presentation,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { FILE_CABINET_FOLDERS, PROJECT_LIMITS } from "@/convex/lib/project_context.ts";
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
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import {
  defaultFolderForSource,
  defaultFormatForSource,
  defaultTitleForSource,
  saveCabinetSourceToLibrary,
  type SaveCabinetFormat,
  type SaveCabinetSource,
} from "@/lib/save-cabinet-source.ts";
import { cn } from "@/lib/utils.ts";

export type { SaveCabinetSource };

export type SaveToFileCabinetDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roomId: Id<"rooms">;
  source: SaveCabinetSource | null;
  submitLabel?: string;
  onSaved?: (info: { docId: Id<"projectDocs">; folder: string; title: string }) => void;
};

function SourceKindBadge({ source }: { source: SaveCabinetSource }) {
  if (source.kind === "board") {
    return (
      <Badge variant="secondary" className="gap-1 text-[11px]">
        <Presentation className="size-3 text-primary" />
        Interactive Screen ({source.blocks.length}{" "}
        {source.blocks.length === 1 ? "block" : "blocks"})
      </Badge>
    );
  }
  if (source.kind === "web") {
    return (
      <Badge variant="secondary" className="gap-1 text-[11px]">
        <Globe className="size-3 text-primary" />
        Web Reference
      </Badge>
    );
  }
  if (source.kind === "code") {
    return (
      <Badge variant="secondary" className="gap-1 text-[11px]">
        <FileCode2 className="size-3 text-primary" />
        Code &amp; Preview
      </Badge>
    );
  }
  if (source.kind === "agent") {
    return (
      <Badge variant="secondary" className="gap-1 text-[11px]">
        <Bot className="size-3 text-primary" />
        Agent Blueprint (.json + .md)
      </Badge>
    );
  }
  return (
    <Badge variant="secondary" className="gap-1 text-[11px]">
      <FileText className="size-3 text-primary" />
      Canvas Document
    </Badge>
  );
}

function SaveToFileCabinetForm({
  roomId,
  source,
  saving,
  setSaving,
  submitLabel,
  onClose,
  onSaved,
}: {
  roomId: Id<"rooms">;
  source: SaveCabinetSource;
  saving: boolean;
  setSaving: (v: boolean) => void;
  submitLabel?: string;
  onClose: () => void;
  onSaved?: (info: { docId: Id<"projectDocs">; folder: string; title: string }) => void;
}) {
  const agentBlueprint = useQuery(
    api.handoffs.exportAgentBlueprint,
    source.kind === "agent" ? { agentId: source.agentId } : "skip",
  );

  const addDoc = useMutation(api.projects.addDoc);
  const generateUploadUrl = useMutation(api.knowledge.generateUploadUrl);

  const [title, setTitle] = useState(() => defaultTitleForSource(source));
  const [format, setFormat] = useState<SaveCabinetFormat>(() => defaultFormatForSource(source));
  const [selectedFolder, setSelectedFolder] = useState<string>(() =>
    defaultFolderForSource(source),
  );
  const folder = source.kind === "agent" ? FILE_CABINET_FOLDERS.agents : selectedFolder;
  const isKnowledgeBase = folder === FILE_CABINET_FOLDERS.sourceDocs;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    if (source.kind === "agent" && !agentBlueprint) {
      toast.error("Agent blueprint is still loading");
      return;
    }

    setSaving(true);
    try {
      const saved = await saveCabinetSourceToLibrary({
        roomId,
        source,
        title,
        format,
        folder,
        agentBlueprint,
        addDoc,
        generateUploadUrl,
      });
      const destLabel =
        saved.folder === FILE_CABINET_FOLDERS.sourceDocs
          ? "Knowledge Base"
          : source.kind === "agent"
            ? "Agent Blueprints"
            : "Room Files";
      toast.success(`Saved "${saved.title}" to ${destLabel}`);
      onSaved?.({ docId: saved.docId, folder: saved.folder, title: saved.title });
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save to Library"));
    } finally {
      setSaving(false);
    }
  };

  const agentLoading = source.kind === "agent" && agentBlueprint === undefined;

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SourceKindBadge source={source} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="cabinet-save-title" className="text-xs">
          File Name
        </Label>
        <Input
          id="cabinet-save-title"
          value={title}
          maxLength={PROJECT_LIMITS.docTitle}
          onChange={(e) => setTitle(e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
          autoFocus
          placeholder="Document title"
          className="h-9 text-sm"
          required
        />
      </div>

      {source.kind !== "agent" && (
        <div className="space-y-1.5">
          <Label className="text-xs">Save Location</Label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setSelectedFolder(FILE_CABINET_FOLDERS.exports)}
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-left text-xs transition-colors",
                !isKnowledgeBase
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-input bg-background text-muted-foreground hover:bg-muted/50 hover:text-foreground",
              )}
            >
              <FolderOpen className="size-4 shrink-0" strokeWidth={1.75} />
              <div className="min-w-0">
                <div className="font-medium leading-tight">Room Files</div>
                <div className="truncate text-[10px] opacity-75">Drafts &amp; screens</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setSelectedFolder(FILE_CABINET_FOLDERS.sourceDocs)}
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-left text-xs transition-colors",
                isKnowledgeBase
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-input bg-background text-muted-foreground hover:bg-muted/50 hover:text-foreground",
              )}
            >
              <BookOpen className="size-4 shrink-0" strokeWidth={1.75} />
              <div className="min-w-0">
                <div className="font-medium leading-tight">Knowledge Base</div>
                <div className="truncate text-[10px] opacity-75">Standing facts</div>
              </div>
            </button>
          </div>
        </div>
      )}

      {source.kind !== "agent" ? (
        <div className="space-y-1.5">
          <Label className="text-xs">File Format</Label>
          <div
            className={cn(
              "grid gap-2",
              source.kind === "board" || source.kind === "web" || source.kind === "code"
                ? "grid-cols-1 sm:grid-cols-3"
                : "grid-cols-2",
            )}
          >
            {source.kind === "board" && (
              <button
                type="button"
                onClick={() => setFormat("board_state")}
                className={cn(
                  "flex cursor-pointer items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium transition-colors",
                  format === "board_state"
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-input bg-background text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                )}
              >
                <Presentation className="size-3.5" />
                Live Screen State
              </button>
            )}
            {(source.kind === "web" || source.kind === "code") && (
              <button
                type="button"
                onClick={() => setFormat("browser_state")}
                className={cn(
                  "flex cursor-pointer items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium transition-colors",
                  format === "browser_state"
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-input bg-background text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                )}
              >
                <Globe className="size-3.5" />
                Live Browser State
              </button>
            )}
            <button
              type="button"
              onClick={() => setFormat("doc")}
              className={cn(
                "flex cursor-pointer items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium transition-colors",
                format === "doc"
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-input bg-background text-muted-foreground hover:bg-muted/50 hover:text-foreground",
              )}
            >
              <FileText className="size-3.5" />
              Document (.md)
            </button>
            <button
              type="button"
              onClick={() => setFormat("pdf")}
              className={cn(
                "flex cursor-pointer items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium transition-colors",
                format === "pdf"
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-input bg-background text-muted-foreground hover:bg-muted/50 hover:text-foreground",
              )}
            >
              <Sparkles className="size-3.5" />
              PDF Document (.pdf)
            </button>
          </div>
          {source.kind === "board" && format === "board_state" && (
            <p className="text-[11px] text-muted-foreground">
              Saves all slides, images, PDFs, HTML previews, and markings so you can reopen this Interactive Screen later from Library.
            </p>
          )}
          {(source.kind === "web" || source.kind === "code") && format === "browser_state" && (
            <p className="text-[11px] text-muted-foreground">
              Saves the active URL, rendered HTML preview, and browser state so you can reopen this Browser tab later from Library.
            </p>
          )}
        </div>
      ) : (
        <div className="rounded-lg border bg-muted/30 p-3 text-xs">
          {agentLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-full" />
            </div>
          ) : (
            <div className="space-y-1">
              <p className="font-medium text-foreground">
                Portable Agent Blueprint ready
              </p>
              <p className="text-muted-foreground">
                Includes agent instructions, skills, guardrails, bundled docs, and eval checks
                so you can import or deploy later.
              </p>
            </div>
          )}
        </div>
      )}

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={saving}
          onClick={onClose}
          className="cursor-pointer"
        >
          Cancel
        </Button>
        <Button
          type="submit"
          size="sm"
          disabled={!title.trim() || saving || agentLoading}
          className="cursor-pointer gap-1.5"
        >
          {saving && <Spinner className="size-3.5" />}
          {saving
            ? "Saving..."
            : submitLabel ??
              (isKnowledgeBase
                ? "Save to Knowledge Base"
                : source.kind === "agent"
                  ? "Save Blueprint"
                  : "Save to Room Files")}
        </Button>
      </DialogFooter>
    </form>
  );
}

export default function SaveToFileCabinetDialog({
  open,
  onOpenChange,
  roomId,
  source,
  submitLabel,
  onSaved,
}: SaveToFileCabinetDialogProps) {
  const [saving, setSaving] = useState(false);
  const formKey = source
    ? `${source.kind}:${source.kind === "agent" ? source.agentId : source.title}:${open ? "1" : "0"}`
    : "empty";

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <FolderPlus className="size-4 text-primary" strokeWidth={1.75} />
            Save to Library
          </DialogTitle>
          <DialogDescription className="text-xs">
            Choose a file name, location, and format for your Project Library.
          </DialogDescription>
        </DialogHeader>

        {open && source && (
          <SaveToFileCabinetForm
            key={formKey}
            roomId={roomId}
            source={source}
            saving={saving}
            setSaving={setSaving}
            submitLabel={submitLabel}
            onClose={() => onOpenChange(false)}
            onSaved={onSaved}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
