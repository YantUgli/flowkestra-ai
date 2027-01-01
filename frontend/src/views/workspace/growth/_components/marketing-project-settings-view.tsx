import { useState } from "react";
import { useMutation } from "convex/react";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  FolderOpen,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { PROJECT_LIMITS } from "@/convex/lib/project_context.ts";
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
import { CALM_CARD_CLASS, CALM_INK_BTN_CLASS } from "./crm-shared-ui.tsx";

export type MarketingRoomTarget = {
  _id: Id<"rooms">;
  marketingKind?: "evergreen" | "campaign";
  name: string;
  description?: string;
  department?: string;
  clientName?: string;
  primaryContact?: string;
  participantAgentIds: Id<"agents">[];
};

export default function MarketingProjectSettingsView({
  room,
  archived,
  archiving,
  onToggleArchive,
  onOpenLibrary,
  onDeleted,
  onClose,
}: {
  room: MarketingRoomTarget;
  archived: boolean;
  archiving: boolean;
  onToggleArchive: () => void;
  onOpenLibrary?: () => void;
  onDeleted: () => void;
  onClose: () => void;
}) {
  const isBusinessWide = room.marketingKind === "evergreen";

  const updateRoom = useMutation(api.rooms.update);
  const removeRoom = useMutation(api.rooms.remove);

  const serverName =
    room.marketingKind === "evergreen" ||
    room.name === "General (Evergreen)" ||
    room.name === "General (Business / Company-Wide)"
      ? "Foundations"
      : room.name;
  const serverOwner = room.clientName ?? room.department ?? "Marketing";
  const serverPic = room.primaryContact ?? "";
  const serverDescription = room.description ?? "";
  const serverSig = `${room._id}|${serverName}|${serverOwner}|${serverPic}|${serverDescription}`;
  const [syncedSig, setSyncedSig] = useState(serverSig);
  const [overviewDirty, setOverviewDirty] = useState(false);

  const [name, setName] = useState(serverName);
  const [owner, setOwner] = useState(serverOwner);
  const [pic, setPic] = useState(serverPic);
  const [description, setDescription] = useState(serverDescription);
  const [savingOverview, setSavingOverview] = useState(false);

  if (syncedSig !== serverSig) {
    setSyncedSig(serverSig);
    if (!overviewDirty || syncedSig.split("|")[0] !== room._id) {
      setName(serverName);
      setOwner(serverOwner);
      setPic(serverPic);
      setDescription(serverDescription);
      setOverviewDirty(false);
    }
  }

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleSaveOverview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || savingOverview || archived) return;
    setSavingOverview(true);
    try {
      await updateRoom({
        roomId: room._id,
        name: name.trim(),
        department: owner.trim() || undefined,
        primaryContact: pic.trim() || undefined,
        description: description.trim() || undefined,
        participantAgentIds: room.participantAgentIds,
      });
      setOverviewDirty(false);
      toast.success("Marketing settings saved");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save settings"));
    } finally {
      setSavingOverview(false);
    }
  };

  const handleDeleteRoom = async () => {
    setDeleting(true);
    try {
      await removeRoom({ roomId: room._id });
      toast.success("Campaign deleted");
      onDeleted();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not delete campaign"));
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6 md:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium tracking-wider uppercase text-primary">
            Marketing Project · Shared Automatically with Company Vault &amp; Sales
          </p>
          <h1 className="pt-0.5 text-2xl font-semibold tracking-tight">
            {isBusinessWide ? "Business / Company-Wide Settings" : "Campaign Settings"}
          </h1>
          <p className="pt-1 text-xs text-muted-foreground">
            {isBusinessWide
              ? "Core business profile, owner, and shared company-wide brief (source docs and memory live in Library)"
              : "Campaign discovery, ownership, brief, and status controls (source docs and memory live in Library)"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenLibrary && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onOpenLibrary}
              className="cursor-pointer gap-1.5 border-border/75 bg-card/45 text-xs"
            >
              <FolderOpen className="size-3.5 text-primary" /> Open Library
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onClose}
            className="cursor-pointer gap-1.5 border-border/75 bg-card/45 text-xs"
          >
            <ArrowLeft className="size-3.5" /> Back
          </Button>
        </div>
      </div>

      <form onSubmit={handleSaveOverview} className={`space-y-4 p-5 ${CALM_CARD_CLASS}`}>
        <div className="space-y-1.5">
          <Label htmlFor="mkt-room-name">
            {isBusinessWide ? "Workspace Name" : "Campaign Name"}
          </Label>
          <Input
            id="mkt-room-name"
            disabled={archived}
            maxLength={ROOM_LIMITS.nameLength}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setOverviewDirty(true);
            }}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="mkt-room-owner">Owner</Label>
            <Input
              id="mkt-room-owner"
              disabled={archived}
              maxLength={PROJECT_LIMITS.clientName}
              value={owner}
              onChange={(e) => {
                setOwner(e.target.value);
                setOverviewDirty(true);
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mkt-room-pic">Point of Contact</Label>
            <Input
              id="mkt-room-pic"
              disabled={archived}
              maxLength={PROJECT_LIMITS.primaryContact}
              placeholder="e.g. Jordan Lee"
              value={pic}
              onChange={(e) => {
                setPic(e.target.value);
                setOverviewDirty(true);
              }}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="mkt-room-brief">
            {isBusinessWide ? "Business Foundations Brief" : "Campaign Brief"}
          </Label>
          <Textarea
            id="mkt-room-brief"
            rows={6}
            disabled={archived}
            maxLength={PROJECT_LIMITS.briefLength}
            placeholder="Auto-fills from your Discovery, Diagnostic, and Positioning documents — or edit anytime."
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              setOverviewDirty(true);
            }}
          />
          <p className="text-[11px] text-muted-foreground">
            Automatically stays updated as you and GIA complete Discovery &amp; Brief documents.
          </p>
        </div>

        {!archived && (
          <div className="flex justify-end border-t border-border/60 pt-4">
            <Button
              type="submit"
              size="sm"
              disabled={!name.trim() || savingOverview}
              className={`h-8 text-xs ${CALM_INK_BTN_CLASS}`}
            >
              {savingOverview && <Spinner />}
              Save changes
            </Button>
          </div>
        )}
      </form>

      {isBusinessWide ? (
        <div className="space-y-1.5 rounded-xl border border-primary/25 bg-primary/5 p-5">
          <h3 className="text-sm font-semibold">Built-in Marketing Foundations</h3>
          <p className="text-xs text-muted-foreground">
            Foundations is built into Marketing as your shared brand
            foundation (Discovery, Positioning, ICP, Core Offer, Messaging) and cannot be
            archived or deleted.
          </p>
        </div>
      ) : (
        <div className={`space-y-3 p-5 ${CALM_CARD_CLASS}`}>
          <h3 className="text-sm font-semibold">Status &amp; Archive</h3>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-sm font-medium">
                {archived ? "Restore campaign" : "Archive campaign"}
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
              {archived ? (
                <ArchiveRestore className="size-3.5" />
              ) : (
                <Archive className="size-3.5" />
              )}
              {archived ? "Restore campaign" : "Archive campaign"}
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3">
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-destructive">Delete campaign</p>
              <p className="text-xs text-muted-foreground">
                Permanently deletes all chats, canvas tabs, docs, and memories.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              onClick={() => setConfirmDelete(true)}
              className="cursor-pointer gap-1.5"
            >
              <Trash2 className="size-3.5" /> Delete campaign
            </Button>
          </div>
        </div>
      )}

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete campaign?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes &ldquo;{room.name}&rdquo;, including its chat history, canvas
              docs, source docs, and memories.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                void handleDeleteRoom();
              }}
            >
              {deleting ? "Deleting..." : "Delete campaign"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
