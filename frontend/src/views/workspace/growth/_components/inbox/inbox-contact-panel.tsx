import { useState, type CSSProperties } from "react";
import { useMutation, useQuery } from "convex/react";
import { PanelRightClose, Plus } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { TagBadge } from "../crm-shared-ui.tsx";
import TagPickerPopover from "../tag-picker-popover.tsx";
import type {
  InboxActiveContact,
  InboxMember,
  InboxPipeline,
  PersistedColumnWidth,
} from "./inbox-helpers.ts";
import { ColumnResizeHandle } from "./resizable-column.tsx";

export function InboxContactPanel({
  workspaceId,
  inspectorColumn,
  activeContact,
  contactPipeline,
  members,
  tagColorMap,
  onClose,
  onRequestRemoveTag,
  onOpenTagManager,
}: {
  workspaceId: Id<"workspaces">;
  inspectorColumn: PersistedColumnWidth;
  activeContact: InboxActiveContact | null;
  contactPipeline: InboxPipeline | null;
  members: InboxMember[];
  tagColorMap: Map<string, string>;
  onClose: () => void;
  onRequestRemoveTag: (tag: string) => void;
  onOpenTagManager: () => void;
}) {
  const [notesDraft, setNotesDraft] = useState("");
  const [notesContactId, setNotesContactId] = useState<Id<"crmContacts"> | null>(null);
  const [savingNotes, setSavingNotes] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [addingTask, setAddingTask] = useState(false);

  const contactTasks = useQuery(
    api.crm.listTasks,
    activeContact ? { workspaceId, contactId: activeContact._id } : "skip",
  );

  const moveContactStage = useMutation(api.crm.moveContactStage);
  const updateContact = useMutation(api.crm.updateContact);
  const toggleContactTag = useMutation(api.crm.toggleContactTag);
  const createTask = useMutation(api.crm.createTask);
  const toggleTask = useMutation(api.crm.toggleTask);
  const deleteTask = useMutation(api.crm.deleteTask);

  // Sync notes draft when selected contact changes without a useEffect.
  const currentNotesContactId = activeContact?._id ?? null;
  if (currentNotesContactId !== notesContactId) {
    setNotesContactId(currentNotesContactId);
    setNotesDraft(activeContact?.notes ?? "");
  }

  const handleStageChange = async (stageId: string) => {
    if (!activeContact) return;
    try {
      await moveContactStage({
        contactId: activeContact._id,
        stageId,
        pipelineId: activeContact.pipelineId,
        workspaceId,
      });
      toast.success("Pipeline stage updated");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update stage"));
    }
  };

  const handleSaveNotes = async () => {
    if (!activeContact) return;
    setSavingNotes(true);
    try {
      await updateContact({
        contactId: activeContact._id,
        workspaceId,
        notes: notesDraft,
      });
      toast.success("Notes saved");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save notes"));
    } finally {
      setSavingNotes(false);
    }
  };

  const handleAddTask = async () => {
    if (!activeContact) return;
    const title = newTaskTitle.trim();
    if (!title) return;
    setAddingTask(true);
    try {
      await createTask({
        workspaceId,
        contactId: activeContact._id,
        title,
      });
      setNewTaskTitle("");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not add task"));
    } finally {
      setAddingTask(false);
    }
  };

  return (
    <div
      data-inbox-inspector
      style={{ "--inspector-width": `${inspectorColumn.width}px` } as CSSProperties}
      className="relative flex w-full shrink-0 flex-col overflow-y-auto border-t bg-background p-3.5 lg:h-full lg:w-[var(--inspector-width)] lg:border-t-0 lg:border-l"
    >
      <ColumnResizeHandle
        ariaLabel="Resize contact details column"
        handleSide="left"
        column={inspectorColumn}
      />

      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
          Contact Info
        </span>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          onClick={onClose}
          title="Collapse contact details"
          aria-label="Collapse contact details"
          className="size-6 cursor-pointer text-muted-foreground hover:text-foreground"
        >
          <PanelRightClose className="size-3.5" />
        </Button>
      </div>

      {!activeContact ? (
        <div className="py-12 text-center text-xs text-muted-foreground">
          Select a conversation to view contact details and follow-up tasks.
        </div>
      ) : (
        <div className="space-y-5">
          {/* Contact Header */}
          <div className="space-y-1">
            <h3 className="text-sm font-semibold">{activeContact.name}</h3>
            {activeContact.company && (
              <p className="text-xs text-muted-foreground">{activeContact.company}</p>
            )}
            {activeContact.phone && (
              <p className="text-xs text-muted-foreground">+{activeContact.phone}</p>
            )}
            {activeContact.email && (
              <p className="text-xs text-muted-foreground">{activeContact.email}</p>
            )}
          </div>

          {/* Pipeline Stage */}
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Pipeline Stage</Label>
            <Select
              value={activeContact.stageId}
              onValueChange={(value) => void handleStageChange(value)}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Select stage" />
              </SelectTrigger>
              <SelectContent>
                {(contactPipeline?.stages ?? [])
                  .slice()
                  .sort((a, b) => a.order - b.order)
                  .map((stage) => (
                    <SelectItem key={stage.id} value={stage.id}>
                      <span className="flex items-center gap-2">
                        <span
                          className="inline-block size-2 rounded-full"
                          style={{ backgroundColor: stage.color }}
                        />
                        <span>{stage.name}</span>
                      </span>
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>

          {/* Lead Owner */}
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Lead Owner</Label>
            <Select
              value={activeContact.assignedTo ?? "unassigned"}
              onValueChange={(val) => {
                if (val === "unassigned") {
                  void updateContact({
                    contactId: activeContact._id,
                    workspaceId,
                    clearAssignedTo: true,
                  });
                } else {
                  void updateContact({
                    contactId: activeContact._id,
                    workspaceId,
                    assignedTo: val as Id<"users">,
                  });
                }
              }}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Select owner" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="unassigned">
                  {activeContact.assignedOperatorName
                    ? `${activeContact.assignedOperatorName} (Rotator)`
                    : "Unassigned"}
                </SelectItem>
                {members.map((m) => (
                  <SelectItem key={m.userId} value={m.userId}>
                    {m.name || m.email || "Team member"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Attribution & Custom Form Fields */}
          {(activeContact.utmSource ||
            activeContact.utmMedium ||
            activeContact.utmCampaign ||
            (activeContact.customFields &&
              Object.keys(activeContact.customFields).length > 0)) && (
            <div className="space-y-2 rounded-lg border bg-muted/20 p-2.5">
              {(activeContact.utmSource ||
                activeContact.utmMedium ||
                activeContact.utmCampaign) && (
                <div className="flex flex-wrap gap-1">
                  {activeContact.utmSource && (
                    <Badge variant="outline" className="text-[10px]">
                      src: {activeContact.utmSource}
                    </Badge>
                  )}
                  {activeContact.utmMedium && (
                    <Badge variant="outline" className="text-[10px]">
                      med: {activeContact.utmMedium}
                    </Badge>
                  )}
                  {activeContact.utmCampaign && (
                    <Badge variant="outline" className="text-[10px]">
                      camp: {activeContact.utmCampaign}
                    </Badge>
                  )}
                </div>
              )}
              {activeContact.customFields &&
                Object.keys(activeContact.customFields).length > 0 && (
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">
                      Form / Custom Fields
                    </Label>
                    <dl className="space-y-1 text-xs">
                      {Object.entries(activeContact.customFields).map(([k, v]) => (
                        <div key={k} className="flex items-baseline justify-between gap-2">
                          <dt className="shrink-0 text-muted-foreground">{k}:</dt>
                          <dd
                            className="truncate text-right font-medium text-foreground"
                            title={v}
                          >
                            {v}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
            </div>
          )}

          {/* Tags */}
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">Tags</Label>
            <div className="flex flex-wrap items-center gap-1.5">
              {activeContact.tags.map((tag) => (
                <TagBadge
                  key={tag}
                  name={tag}
                  colorByTagLower={tagColorMap}
                  onRemove={() => onRequestRemoveTag(tag)}
                />
              ))}
              <TagPickerPopover
                workspaceId={workspaceId}
                selectedTags={activeContact.tags}
                onToggleTag={async (tag) => {
                  await toggleContactTag({
                    contactId: activeContact._id,
                    workspaceId,
                    tag,
                  });
                }}
                onOpenManager={onOpenTagManager}
              />
            </div>
          </div>

          {/* Notes */}
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Notes</Label>
            <Textarea
              rows={3}
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              placeholder="Context, preferences, deal notes..."
              className="text-xs"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={savingNotes}
              onClick={() => void handleSaveNotes()}
              className="h-7 cursor-pointer text-xs"
            >
              {savingNotes ? "Saving..." : "Save Notes"}
            </Button>
          </div>

          {/* Follow-up Tasks */}
          <div className="space-y-2 border-t pt-4">
            <Label className="text-xs text-muted-foreground">Follow-up Tasks</Label>
            <div className="flex gap-1.5">
              <Input
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleAddTask();
                  }
                }}
                placeholder="Add follow-up task..."
                className="h-8 text-xs"
              />
              <Button
                type="button"
                size="icon"
                variant="outline"
                disabled={addingTask || !newTaskTitle.trim()}
                onClick={() => void handleAddTask()}
                aria-label="Add task"
                className="size-8 shrink-0 cursor-pointer"
              >
                <Plus className="size-3.5" />
              </Button>
            </div>

            <div className="space-y-1.5">
              {contactTasks === undefined ? (
                <div className="py-2">
                  <Spinner className="size-4" />
                </div>
              ) : contactTasks.length === 0 ? (
                <p className="text-xs text-muted-foreground">No follow-up tasks.</p>
              ) : (
                contactTasks.map((task) => (
                  <div
                    key={task._id}
                    className="flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs"
                  >
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                      <Checkbox
                        checked={task.completed}
                        onCheckedChange={(checked) =>
                          void toggleTask({
                            taskId: task._id,
                            completed: Boolean(checked),
                            workspaceId,
                          })
                        }
                      />
                      <span
                        className={`truncate ${
                          task.completed ? "text-muted-foreground line-through" : ""
                        }`}
                      >
                        {task.title}
                      </span>
                    </label>
                    <ConfirmDeleteButton
                      itemType="task"
                      itemName={task.title}
                      size="icon"
                      className="size-6 shrink-0 cursor-pointer text-muted-foreground hover:text-destructive"
                      onConfirm={() => deleteTask({ taskId: task._id, workspaceId })}
                    />
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
