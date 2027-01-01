import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link, Navigate, useLocation, useParams } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import {
  Brain,
  FileText,
  History,
  LayoutGrid,
  MessageSquare,
  Plus,
  Presentation,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ROOM_LIMITS } from "@/convex/lib/room_limits.ts";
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
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import TopBar from "../_components/top-bar.tsx";

export default function MeetingHomePage() {
  const { workspaceId } = useParams();
  const wsId = workspaceId as Id<"workspaces">;
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const shouldAutoEnter = params.has("thread") || params.has("welcome");

  const ensureMeetingRoom = useMutation(api.rooms.ensureMeetingRoom);
  const resetMeetingRoom = useMutation(api.rooms.resetMeetingRoom);
  const deleteVaultEntry = useMutation(api.meeting.deleteVaultEntry);

  const [meetingRoomId, setMeetingRoomId] = useState<Id<"rooms"> | null>(null);
  const [newMeetingOpen, setNewMeetingOpen] = useState(false);
  const [nextTitle, setNextTitle] = useState("");
  const [resetting, setResetting] = useState(false);
  const [lastMeetingOpen, setLastMeetingOpen] = useState(false);
  const ensuredRef = useRef<string | null>(null);

  useEffect(() => {
    if (shouldAutoEnter || !wsId || ensuredRef.current === wsId) return;
    ensuredRef.current = wsId;
    void ensureMeetingRoom({ workspaceId: wsId })
      .then((id) => setMeetingRoomId(id))
      .catch(() => {
        ensuredRef.current = null;
      });
  }, [shouldAutoEnter, wsId, ensureMeetingRoom]);

  const membership = useQuery(
    api.members.getMyMembership,
    !shouldAutoEnter && wsId ? { workspaceId: wsId } : "skip",
  );
  const room = useQuery(
    api.rooms.get,
    !shouldAutoEnter && meetingRoomId ? { roomId: meetingRoomId } : "skip",
  );
  const canvasItems = useQuery(
    api.projects.listCanvasItems,
    !shouldAutoEnter && meetingRoomId ? { roomId: meetingRoomId } : "skip",
  );
  const roomBrain = useQuery(
    api.room_brain.getRoomBrain,
    !shouldAutoEnter && meetingRoomId ? { roomId: meetingRoomId } : "skip",
  );
  const meetingState = useQuery(
    api.meeting.getState,
    !shouldAutoEnter && wsId ? { workspaceId: wsId } : "skip",
  );

  // Preserve deep links carrying a thread or onboarding welcome flag straight into the live room.
  if (shouldAutoEnter) {
    return <Navigate replace to={`/w/${wsId}/meeting/live${location.search}`} />;
  }

  const canEdit = Boolean(membership && membership.role !== "viewer");
  const lastMeeting = meetingState?.vault[0] ?? null;

  const agentCount = room?.participantAgentIds.length ?? 0;
  const tabCount = canvasItems?.length ?? 0;
  const docCount = roomBrain?.docCount ?? 0;
  const memoryCount = roomBrain?.memories.length ?? 0;
  const lastActiveDate = room?.lastMessageAt ? new Date(room.lastMessageAt) : null;
  const hasLastActive = Boolean(lastActiveDate && !Number.isNaN(lastActiveDate.getTime()));

  const handleConfirmReset = async () => {
    if (!meetingRoomId || resetting) return;
    setResetting(true);
    try {
      await resetMeetingRoom({
        roomId: meetingRoomId,
        nextTitle: nextTitle.trim() || "Meeting Room",
      });
      setNewMeetingOpen(false);
      setNextTitle("");
      toast.success("Meeting room cleared — your fresh meeting is ready.");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not clear the meeting room"));
    } finally {
      setResetting(false);
    }
  };

  const handleDeleteLastMeeting = async () => {
    if (!lastMeeting) return;
    try {
      await deleteVaultEntry({ vaultId: lastMeeting._id });
      setLastMeetingOpen(false);
      toast.success("Deleted saved meeting.");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not delete saved meeting"));
    }
  };

  return (
    <div className="flex h-full flex-col">
      <TopBar title="Meeting Room" />
      <div className="flex-1 overflow-auto">
        <div className="mx-auto max-w-3xl px-4 py-8 md:px-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium tracking-widest text-primary uppercase">The Office</p>
              <h1 className="pt-1 font-serif text-3xl font-semibold tracking-tight">Meeting Room</h1>
            </div>
            {canEdit && room && (
              <Button
                size="sm"
                onClick={() => {
                  setNextTitle("");
                  setNewMeetingOpen(true);
                }}
                className="shrink-0 cursor-pointer"
              >
                <Plus className="size-4" /> New Meeting
              </Button>
            )}
          </div>
          <p className="pt-1 pb-6 text-sm text-muted-foreground">
            Your shared room for live team sessions, interactive screens, presentations, and phone coaching.
          </p>

          {!room ? (
            <Skeleton className="h-24 w-full rounded-lg" />
          ) : (
            <div className="space-y-6">
              <section className="space-y-2">
                <p className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                  Current Meeting
                </p>
                <Link
                  to={`/w/${wsId}/meeting/live`}
                  className="flex cursor-pointer items-start gap-3 rounded-lg border bg-card p-4 transition-colors hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <Presentation className="mt-0.5 size-5 shrink-0 text-primary" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-medium">{room.name || "Meeting Room"}</p>
                      <Badge
                        variant="outline"
                        className={
                          room.facilitatorMode
                            ? "shrink-0 border-emerald-500/40 bg-emerald-500/10 text-[10px] text-emerald-700 dark:text-emerald-300"
                            : "shrink-0 text-[10px]"
                        }
                      >
                        {room.facilitatorMode ? "Facilitation ON" : "Ready"}
                      </Badge>
                    </div>
                    <p className="line-clamp-1 text-xs text-muted-foreground">
                      {room.description?.trim() ||
                        "Open to view the interactive screen, docs, presentation mode, and shared meeting chat."}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span>
                        {agentCount} agent{agentCount === 1 ? "" : "s"}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <LayoutGrid className="size-3" />
                        {tabCount} {tabCount === 1 ? "tab" : "tabs"}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <FileText className="size-3" />
                        {docCount} {docCount === 1 ? "doc" : "docs"}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Brain className="size-3" />
                        {memoryCount} {memoryCount === 1 ? "note" : "notes"}
                      </span>
                      {hasLastActive && lastActiveDate && (
                        <span>
                          active {formatDistanceToNow(lastActiveDate, { addSuffix: true })}
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              </section>

              {lastMeeting && (
                <section className="space-y-2">
                  <p className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                    Last Meeting
                  </p>
                  <button
                    type="button"
                    onClick={() => setLastMeetingOpen(true)}
                    className="flex w-full cursor-pointer items-start gap-3 rounded-lg border bg-card/60 p-4 text-left transition-colors hover:border-primary/40 hover:bg-card focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <History className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-medium text-foreground">{lastMeeting.title}</p>
                        <Badge variant="secondary" className="shrink-0 text-[10px]">
                          Saved
                        </Badge>
                      </div>
                      <p className="line-clamp-1 text-xs text-muted-foreground">
                        {lastMeeting.notesMarkdown.trim() ||
                          lastMeeting.excerptSummary.trim() ||
                          "Saved summary from your previous meeting."}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        {lastMeeting.participantNames.length > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <Users className="size-3" />
                            {lastMeeting.participantNames.length}{" "}
                            {lastMeeting.participantNames.length === 1 ? "person" : "people"}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <LayoutGrid className="size-3" />
                          {lastMeeting.blockCount} {lastMeeting.blockCount === 1 ? "block" : "blocks"}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MessageSquare className="size-3" />
                          {lastMeeting.messageCount}{" "}
                          {lastMeeting.messageCount === 1 ? "message" : "messages"}
                        </span>
                        <span>
                          saved {formatDistanceToNow(new Date(lastMeeting.archivedAt), { addSuffix: true })}
                        </span>
                      </div>
                    </div>
                  </button>
                </section>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Clear & Start Fresh Meeting Dialog */}
      <Dialog
        open={newMeetingOpen}
        onOpenChange={(open) => {
          if (!resetting) setNewMeetingOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Clear room &amp; start a fresh meeting?</DialogTitle>
            <DialogDescription>
              Any boards, docs, notes, and chat in the current meeting will be saved under{" "}
              <span className="font-medium text-foreground">Last Meeting</span> (read-only) before
              the room is cleared for a clean start.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void handleConfirmReset();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="new-meeting-name">New meeting name (optional)</Label>
              <Input
                id="new-meeting-name"
                value={nextTitle}
                maxLength={ROOM_LIMITS.nameLength}
                disabled={resetting}
                placeholder="e.g. Q1 Planning Session"
                onChange={(e) => setNextTitle(e.target.value)}
              />
              <p className="text-[11px] text-muted-foreground">
                Leave blank to call it &ldquo;Meeting Room&rdquo;.
              </p>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={resetting}
                onClick={() => setNewMeetingOpen(false)}
                className="cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={resetting}
                className="cursor-pointer gap-1.5"
              >
                {resetting && <Spinner className="size-3.5" />}
                Clear &amp; Start Fresh
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Last Meeting Read-Only Summary Dialog */}
      <Dialog open={lastMeetingOpen && Boolean(lastMeeting)} onOpenChange={setLastMeetingOpen}>
        <DialogContent className="flex max-h-[85vh] flex-col gap-4 sm:max-w-lg">
          {lastMeeting && (
            <>
              <DialogHeader>
                <DialogTitle className="pr-6">{lastMeeting.title}</DialogTitle>
                <DialogDescription>
                  Saved{" "}
                  {new Intl.DateTimeFormat(undefined, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }).format(new Date(lastMeeting.archivedAt))}
                </DialogDescription>
              </DialogHeader>

              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1 text-sm">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  {lastMeeting.participantNames.length > 0 && (
                    <span>
                      <span className="font-medium text-foreground">People:</span>{" "}
                      {lastMeeting.participantNames.join(", ")}
                    </span>
                  )}
                  <span>
                    {lastMeeting.blockCount} {lastMeeting.blockCount === 1 ? "block" : "blocks"}
                  </span>
                  <span>
                    {lastMeeting.messageCount}{" "}
                    {lastMeeting.messageCount === 1 ? "message" : "messages"}
                  </span>
                </div>

                {lastMeeting.notesMarkdown.trim() && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
                      Notes
                    </p>
                    <div className="rounded-lg border bg-muted/30 p-3 text-xs whitespace-pre-line text-foreground">
                      {lastMeeting.notesMarkdown.trim()}
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
                    Summary
                  </p>
                  <div className="rounded-lg border bg-muted/30 p-3 text-xs whitespace-pre-line text-muted-foreground">
                    {lastMeeting.excerptSummary.trim() || "No summary recorded."}
                  </div>
                </div>
              </div>

              <DialogFooter className="flex flex-wrap items-center justify-between gap-2 sm:justify-between">
                {canEdit ? (
                  <ConfirmDeleteButton
                    itemName={lastMeeting.title}
                    itemType="saved meeting"
                    size="sm"
                    variant="ghost"
                    className="cursor-pointer gap-1.5 text-destructive hover:text-destructive"
                    onConfirm={handleDeleteLastMeeting}
                  >
                    <Trash2 className="size-3.5" /> Delete
                  </ConfirmDeleteButton>
                ) : (
                  <span />
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setLastMeetingOpen(false)}
                  className="cursor-pointer"
                >
                  Close
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
