import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Check, Pencil, Plus, Tag, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { Input } from "@/components/ui/input.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import { TAG_COLORS, TagBadge, buildTagColorMap } from "./crm-shared-ui.tsx";

export default function TagManagerDialog({
  workspaceId,
  open,
  onOpenChange,
}: {
  workspaceId: Id<"workspaces">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const tagsData = useQuery(
    api.crm.listWorkspaceTags,
    open ? { workspaceId } : "skip",
  );
  const upsertWorkspaceTag = useMutation(api.crm.upsertWorkspaceTag);
  const deleteWorkspaceTag = useMutation(api.crm.deleteWorkspaceTag);

  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState("blue");
  const [creating, setCreating] = useState(false);

  const [editingOriginalName, setEditingOriginalName] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState("slate");
  const [savingEdit, setSavingEdit] = useState(false);

  const tags = useMemo(() => tagsData?.tags ?? [], [tagsData?.tags]);
  const colorMap = useMemo(() => buildTagColorMap(tags), [tags]);

  const handleCreateTag = async () => {
    const clean = newName.trim().slice(0, 40);
    if (!clean || creating) return;
    setCreating(true);
    try {
      await upsertWorkspaceTag({
        workspaceId,
        name: clean,
        color: newColor,
      });
      setNewName("");
      toast.success(`Tag "${clean}" saved`);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not create tag"));
    } finally {
      setCreating(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!editingOriginalName || savingEdit) return;
    const clean = editName.trim().slice(0, 40);
    if (!clean) {
      toast.error("Tag name cannot be empty");
      return;
    }
    setSavingEdit(true);
    try {
      await upsertWorkspaceTag({
        workspaceId,
        name: clean,
        color: editColor,
        previousName: editingOriginalName,
      });
      setEditingOriginalName(null);
      toast.success(`Updated tag "${clean}"`);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update tag"));
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Tag className="size-4 text-primary" />
            <span>Manage Workspace Tags</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            Create, rename, recolor, or remove shared CRM tags. Changes apply across
            Inbox, Pipeline, Contacts 360°, and AI Co-Pilot.
          </DialogDescription>
        </DialogHeader>

        {/* Create New Tag */}
        <div className="space-y-2.5 rounded-xl border bg-muted/25 p-3">
          <div className="flex items-center gap-2">
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleCreateTag();
                }
              }}
              placeholder="New tag name (e.g. Hot Lead, Wholesale)"
              className="h-8 bg-background text-xs"
              maxLength={40}
            />
            <Button
              type="button"
              size="sm"
              disabled={creating || !newName.trim()}
              onClick={() => void handleCreateTag()}
              className="h-8 shrink-0 cursor-pointer gap-1.5 px-3 text-xs"
            >
              <Plus className="size-3.5" />
              <span>Add Tag</span>
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
              Color
            </span>
            {Object.entries(TAG_COLORS).map(([colorKey, meta]) => {
              const selected = newColor === colorKey;
              return (
                <button
                  key={colorKey}
                  type="button"
                  title={meta.label}
                  aria-label={`Select color ${meta.label}`}
                  onClick={() => setNewColor(colorKey)}
                  className={cn(
                    "flex size-5 cursor-pointer items-center justify-center rounded-full border transition-transform hover:scale-110",
                    selected
                      ? "border-foreground ring-2 ring-primary/40"
                      : "border-transparent",
                  )}
                >
                  <span className={cn("size-3.5 rounded-full", meta.dotClass)} />
                </button>
              );
            })}
          </div>
        </div>

        {/* Tag List */}
        <div className="max-h-72 space-y-1.5 overflow-y-auto pr-0.5">
          {tags.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">
              No workspace tags yet. Add one above.
            </p>
          ) : (
            tags.map((t) => {
              const isEditing = editingOriginalName === t.name;
              if (isEditing) {
                return (
                  <div
                    key={t.name}
                    className="space-y-2 rounded-xl border border-primary/40 bg-primary/[0.04] p-2.5"
                  >
                    <div className="flex items-center gap-1.5">
                      <Input
                        autoFocus
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleSaveEdit();
                          } else if (e.key === "Escape") {
                            setEditingOriginalName(null);
                          }
                        }}
                        className="h-7 bg-background text-xs"
                        maxLength={40}
                      />
                      <Button
                        type="button"
                        size="sm"
                        disabled={savingEdit || !editName.trim()}
                        onClick={() => void handleSaveEdit()}
                        className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
                      >
                        <Check className="size-3" />
                        <span>Save</span>
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => setEditingOriginalName(null)}
                        aria-label="Cancel editing tag"
                        className="size-7 cursor-pointer"
                      >
                        <X className="size-3.5" />
                      </Button>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {Object.entries(TAG_COLORS).map(([colorKey, meta]) => {
                        const selected = editColor === colorKey;
                        return (
                          <button
                            key={colorKey}
                            type="button"
                            title={meta.label}
                            onClick={() => setEditColor(colorKey)}
                            className={cn(
                              "flex size-5 cursor-pointer items-center justify-center rounded-full border transition-transform hover:scale-110",
                              selected
                                ? "border-foreground ring-2 ring-primary/40"
                                : "border-transparent",
                            )}
                          >
                            <span
                              className={cn("size-3.5 rounded-full", meta.dotClass)}
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={t.name}
                  className="flex items-center justify-between gap-2 rounded-xl border bg-background px-3 py-2 text-xs transition-colors hover:bg-muted/20"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <TagBadge name={t.name} colorByTagLower={colorMap} />
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      {t.count} {t.count === 1 ? "contact" : "contacts"}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      title={`Edit "${t.name}"`}
                      aria-label={`Edit tag ${t.name}`}
                      onClick={() => {
                        setEditingOriginalName(t.name);
                        setEditName(t.name);
                        setEditColor(t.color);
                      }}
                      className="size-7 cursor-pointer text-muted-foreground hover:text-foreground"
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    <ConfirmDeleteButton
                      itemType="tag"
                      itemName={t.name}
                      title={`Delete tag "${t.name}"?`}
                      description={`This removes "${t.name}" from your workspace tags and from ${t.count} contact(s).`}
                      size="icon"
                      variant="ghost"
                      className="size-7 cursor-pointer text-muted-foreground hover:text-destructive"
                      onConfirm={async () => {
                        await deleteWorkspaceTag({
                          workspaceId,
                          name: t.name,
                          removeFromContacts: true,
                        });
                        toast.success(`Deleted tag "${t.name}"`);
                      }}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
