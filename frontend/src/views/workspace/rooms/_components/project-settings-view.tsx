import { useState } from "react";
import { useMutation } from "convex/react";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowUpRight,
  Compass,
  FolderOpen,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  PROJECT_LIMITS,
  type ProjectOwnerType,
  type ProjectStage,
} from "@/convex/lib/project_context.ts";
import { ROOM_LIMITS } from "@/convex/lib/room_limits.ts";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";

type RoomSettingsTarget = {
  _id: Id<"rooms">;
  roomKind?: "project" | "meeting" | "lounge" | "app";
  name: string;
  description?: string;
  agenda?: string;
  participantsNote?: string;
  groundingPrompt?: string;
  ownerType?: ProjectOwnerType;
  department?: string;
  clientName?: string;
  primaryContact?: string;
  stage?: ProjectStage;
  linkedSopIds?: Id<"sops">[];
  participantAgentIds: Id<"agents">[];
  status?: "active" | "archived";
};

function OverviewForm({
  room,
  archived,
  archiving,
  onToggleArchive,
  onOpenProjectBrief,
  onRequestDelete,
  onConvertToProject,
  converting = false,
  onResetMeeting,
}: {
  room: RoomSettingsTarget;
  archived: boolean;
  archiving: boolean;
  onToggleArchive: () => void;
  onOpenProjectBrief?: () => void;
  onRequestDelete: () => void;
  onConvertToProject?: () => void;
  converting?: boolean;
  onResetMeeting?: () => void;
}) {
  const updateRoom = useMutation(api.rooms.update);
  const isMeeting = room.roomKind === "meeting";

  const [name, setName] = useState(room.name);
  const [projectOwner, setProjectOwner] = useState(
    room.clientName?.trim() || room.department?.trim() || "",
  );
  const [pic, setPic] = useState(room.primaryContact ?? "");
  const [description, setDescription] = useState(room.description ?? "");
  const [agenda, setAgenda] = useState(room.agenda ?? "");
  const [participantsNote, setParticipantsNote] = useState(room.participantsNote ?? "");
  const [groundingPrompt, setGroundingPrompt] = useState(room.groundingPrompt ?? "");
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (archived || !name.trim()) return;
    setSaving(true);
    try {
      await updateRoom({
        roomId: room._id,
        name,
        description,
        agenda,
        participantsNote,
        groundingPrompt,
        ownerType: room.ownerType ?? "client",
        department: room.department ?? "",
        clientName: projectOwner.trim(),
        primaryContact: pic.trim(),
        stage: room.stage,
        linkedSopIds: room.linkedSopIds ?? [],
        participantAgentIds: room.participantAgentIds,
      });
      toast.success(isMeeting ? "Meeting settings saved" : "Project settings saved");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save settings"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSave} className="space-y-4 rounded-xl border bg-card p-5">
        <div className="space-y-1.5">
          <Label htmlFor="settings-room-name">
            {isMeeting ? "Meeting Name" : "Project name"}
          </Label>
          <Input
            id="settings-room-name"
            disabled={archived}
            maxLength={ROOM_LIMITS.nameLength}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        {isMeeting ? (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="settings-meeting-agenda">Agenda / Goals</Label>
              <Textarea
                id="settings-meeting-agenda"
                rows={2}
                placeholder="What do we want to decide or align on today?"
                value={agenda}
                onChange={(e) => setAgenda(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="settings-meeting-participants">Participants (Virtual &amp; In-Room)</Label>
              <Textarea
                id="settings-meeting-participants"
                rows={2}
                placeholder="Note who is joining (online or in-person), e.g. Alex (Lead), Jordan (Client), Sam"
                value={participantsNote}
                onChange={(e) => setParticipantsNote(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="settings-meeting-grounding">Context / Grounding Prompt</Label>
              <Textarea
                id="settings-meeting-grounding"
                rows={4}
                placeholder="Temporary instructions or background context for all AI agents in this meeting..."
                value={groundingPrompt}
                onChange={(e) => setGroundingPrompt(e.target.value)}
              />
            </div>
          </>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="settings-room-owner">Project Owner</Label>
                <Input
                  id="settings-room-owner"
                  disabled={archived}
                  maxLength={PROJECT_LIMITS.clientName}
                  placeholder="e.g. Acme Corp, or Internal / Marketing"
                  value={projectOwner}
                  onChange={(e) => setProjectOwner(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="settings-room-pic">PIC</Label>
                <Input
                  id="settings-room-pic"
                  disabled={archived}
                  maxLength={PROJECT_LIMITS.primaryContact}
                  placeholder="e.g. Jordan Lee"
                  value={pic}
                  onChange={(e) => setPic(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="settings-room-brief">Project Brief</Label>
              <p className="text-xs text-muted-foreground">
                Stores initial discovery details about this project or client so all AI agents start aligned.
              </p>
              <Textarea
                id="settings-room-brief"
                rows={8}
                disabled={archived}
                maxLength={PROJECT_LIMITS.briefLength}
                placeholder="Scope, key deliverables, client preferences, or deadlines..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            {onOpenProjectBrief && !archived && (
              <div className="pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={onOpenProjectBrief}
                  className="cursor-pointer gap-1.5 text-xs"
                >
                  <Compass className="size-3.5 text-primary" />
                  Run AI Project Discovery
                </Button>
              </div>
            )}
          </>
        )}

        {!archived && (
          <div className="flex justify-end border-t pt-4">
            <Button
              type="submit"
              size="sm"
              disabled={!name.trim() || saving}
              className="cursor-pointer"
            >
              {saving && <Spinner />}
              Save changes
            </Button>
          </div>
        )}
      </form>

      {/* Lifecycle & Danger Zone */}
      {isMeeting ? (
        <div className="space-y-3 rounded-xl border bg-card p-5">
          <h3 className="text-sm font-semibold">Project Status</h3>
          {onConvertToProject && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-sm font-medium">Convert to Project Suite</p>
                <p className="text-xs text-muted-foreground">
                  Graduate this meeting&apos;s Interactive Screen, docs, memory, and chats into a persistent Project Suite.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                disabled={converting}
                onClick={onConvertToProject}
                className="cursor-pointer gap-1.5"
              >
                <ArrowUpRight className="size-3.5" />
                {converting ? "Converting..." : "Convert to Project Suite"}
              </Button>
            </div>
          )}
          {onResetMeeting && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-destructive">Reset Meeting Room</p>
                <p className="text-xs text-muted-foreground">
                  Archives notes &amp; excerpt to the Vault and clears boards, docs, memory, and chats.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                onClick={onResetMeeting}
                className="cursor-pointer gap-1.5"
              >
                <RotateCcw className="size-3.5" /> Reset Meeting
              </Button>
            </div>
          )}
        </div>
      ) : (
      <div className="space-y-3 rounded-xl border bg-card p-5">
        <h3 className="text-sm font-semibold">Status &amp; Delete</h3>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-sm font-medium">
              {archived ? "Restore project" : "Archive project"}
            </p>
            <p className="text-xs text-muted-foreground">
              {archived
                ? "Makes chat, canvas, docs, and memory editable again."
                : "Preserves chat, canvas, docs, and memory read-only."}
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant={archived ? "default" : "outline"}
            disabled={archiving}
            onClick={onToggleArchive}
            className="cursor-pointer gap-1.5"
          >
            {archived ? <ArchiveRestore className="size-3.5" /> : <Archive className="size-3.5" />}
            {archived ? "Restore project" : "Archive project"}
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-destructive">Delete project</p>
            <p className="text-xs text-muted-foreground">
              Permanently deletes all chats, canvas tabs, docs, and memories.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="destructive"
            onClick={onRequestDelete}
            className="cursor-pointer gap-1.5"
          >
            <Trash2 className="size-3.5" /> Delete project
          </Button>
        </div>
      </div>
      )}
    </div>
  );
}

export default function ProjectSettingsView({
  room,
  archived,
  archiving,
  onToggleArchive,
  onOpenProjectBrief,
  onOpenFileCabinet,
  onDeleted,
  onClose,
  onConvertToProject,
  converting = false,
  onResetMeeting,
}: {
  room: RoomSettingsTarget;
  archived: boolean;
  archiving: boolean;
  onToggleArchive: () => void;
  onOpenProjectBrief?: () => void;
  onOpenFileCabinet?: () => void;
  onDeleted: () => void;
  onClose: () => void;
  onConvertToProject?: () => void;
  converting?: boolean;
  onResetMeeting?: () => void;
}) {
  const removeRoom = useMutation(api.rooms.remove);
  const isMeeting = room.roomKind === "meeting";
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleDelete = async () => {
    try {
      await removeRoom({ roomId: room._id });
      onDeleted();
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not delete the project"));
    }
  };

  const formKey = [
    room._id,
    room.name,
    room.description ?? "",
    room.ownerType ?? "client",
    room.department ?? "",
    room.clientName ?? "",
    room.primaryContact ?? "",
    room.stage ?? "",
    (room.linkedSopIds ?? []).join(","),
    room.participantAgentIds.join(","),
  ].join("|");

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6 md:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-primary">
            {isMeeting ? "Meeting discovery & configuration" : "Project discovery & configuration"}
          </p>
          <h1 className="pt-0.5 font-serif text-2xl font-semibold tracking-tight">
            {isMeeting ? "Meeting Settings" : "Project Settings"}
          </h1>
          <p className="pt-1 text-xs text-muted-foreground">
            {isMeeting
              ? "Agenda, participants, and initial context that guide AI agents in this session"
              : "Initial project discovery, brief, and lifecycle settings"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenFileCabinet && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onOpenFileCabinet}
              className="cursor-pointer gap-1.5"
            >
              <FolderOpen className="size-3.5 text-primary" /> Open Library
            </Button>
          )}
          <Button type="button" size="sm" variant="outline" onClick={onClose} className="cursor-pointer gap-1.5">
            <ArrowLeft className="size-3.5" /> {isMeeting ? "Back to Screen" : "Back to Canvas"}
          </Button>
        </div>
      </div>

      <OverviewForm
        key={formKey}
        room={room}
        archived={archived}
        archiving={archiving}
        onToggleArchive={onToggleArchive}
        onOpenProjectBrief={onOpenProjectBrief}
        onRequestDelete={() => setConfirmDelete(true)}
        onConvertToProject={onConvertToProject}
        converting={converting}
        onResetMeeting={onResetMeeting}
      />

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this project?</AlertDialogTitle>
            <AlertDialogDescription>
              Its chat history, canvas tabs, source documents, and project memories will be permanently removed. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleDelete()}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
