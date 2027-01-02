import { useEffect, useRef, useState } from "react";
import { Bot, ChevronDown, Plus, Sparkles, UserPlus, X } from "lucide-react";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Button } from "@/components/ui/button.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover.tsx";
import {
  getAgentBadgeClasses,
  getBadgeInitials,
  getHumanBadgeClasses,
} from "@/lib/badge-styles.ts";
import { cn } from "@/lib/utils.ts";

export type ParticipantHuman = {
  userId: Id<"users">;
  name: string;
  email?: string;
  role: string;
  isOnline: boolean;
};

export type ParticipantAgent = {
  _id: Id<"agents">;
  name: string;
  color?: string;
  systemRole?: string | null;
  description?: string;
};

export type PresenterActor =
  | { type: "user"; userId: Id<"users">; name: string }
  | { type: "agent"; agentId: Id<"agents">; name: string }
  | undefined;

function InvitePickerLists({
  humans,
  agents,
  invitedUserIds,
  invitedAgentIds,
  onInviteUser,
  onInviteAgent,
}: {
  humans: ParticipantHuman[];
  agents: ParticipantAgent[];
  invitedUserIds: Id<"users">[];
  invitedAgentIds: Id<"agents">[];
  onInviteUser: (userId: Id<"users">) => void;
  onInviteAgent: (agentId: Id<"agents">) => void;
}) {
  return (
    <div className="space-y-2.5">
      <div>
        <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Tim yang daring ({humans.filter((h) => h.isOnline).length})
        </p>
        <div className="max-h-36 space-y-0.5 overflow-y-auto">
          {humans.map((h) => {
            const alreadyIn = invitedUserIds.includes(h.userId);
            return (
              <button
                key={h.userId}
                type="button"
                disabled={alreadyIn}
                onClick={() => onInviteUser(h.userId)}
                className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs hover:bg-muted disabled:opacity-55"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={cn(
                      "size-2 shrink-0 rounded-full",
                      h.isOnline ? "bg-emerald-500" : "bg-muted-foreground/40",
                    )}
                  />
                  <span className="truncate font-medium">{h.name}</span>
                </div>
                <span className="text-[10px] text-muted-foreground">
                  {alreadyIn ? "Sudah ikut" : h.isOnline ? "Daring" : "Luring"}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="border-t border-border pt-2">
        <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Asisten AI
        </p>
        <div className="max-h-40 space-y-0.5 overflow-y-auto">
          {agents.map((a) => {
            const alreadyIn = invitedAgentIds.includes(a._id);
            return (
              <button
                key={a._id}
                type="button"
                disabled={alreadyIn}
                onClick={() => onInviteAgent(a._id)}
                className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs hover:bg-muted disabled:opacity-55"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <Bot className="size-3.5 shrink-0 text-primary" />
                  <span className="truncate font-medium">{a.name}</span>
                </div>
                <span className="text-[10px] text-muted-foreground">
                  {alreadyIn ? "Sudah ikut" : "Undang"}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function ParticipantBadgesBar({
  humans,
  agents,
  invitedUserIds,
  invitedAgentIds,
  currentUserId,
  currentPresenter,
  variant = "pills",
  onToggleFloor,
  onMentionAgent,
  onInviteUser,
  onInviteAgent,
  onDismissUser,
  onDismissAgent,
}: {
  humans: ParticipantHuman[];
  agents: ParticipantAgent[];
  invitedUserIds: Id<"users">[];
  invitedAgentIds: Id<"agents">[];
  currentUserId?: Id<"users">;
  currentPresenter?: PresenterActor;
  variant?: "pills" | "stack";
  onToggleFloor: (takeFloor: boolean) => void;
  onMentionAgent: (name: string) => void;
  onInviteUser: (userId: Id<"users">) => void;
  onInviteAgent: (agentId: Id<"agents">) => void;
  onDismissUser: (userId: Id<"users">) => void;
  onDismissAgent: (agentId: Id<"agents">) => void;
}) {
  const [inviteOpen, setInviteOpen] = useState(false);
  const [showInvitePicker, setShowInvitePicker] = useState(false);
  const inviteButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onOpenInvite = () => {
      const btn = inviteButtonRef.current;
      if (!btn) return;
      if (btn.closest('[aria-hidden="true"]')) return;
      const presentationStage = document.querySelector('[data-presentation-stage="true"]');
      if (presentationStage && !btn.closest('[data-presentation-stage="true"]')) {
        return;
      }
      const rect = btn.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      setInviteOpen(true);
      setShowInvitePicker(true);
    };
    window.addEventListener("omni:onboarding-open-invite", onOpenInvite);
    return () => window.removeEventListener("omni:onboarding-open-invite", onOpenInvite);
  }, []);

  const invitedHumans = humans.filter((h) => invitedUserIds.includes(h.userId));
  const invitedAgents = agents.filter((a) => invitedAgentIds.includes(a._id));

  if (variant === "stack") {
    const totalCount = invitedHumans.length + invitedAgents.length;
    const stackItems: Array<
      | { kind: "human"; human: ParticipantHuman }
      | { kind: "agent"; agent: ParticipantAgent }
    > = [
      ...invitedHumans.map((human) => ({ kind: "human" as const, human })),
      ...invitedAgents.map((agent) => ({ kind: "agent" as const, agent })),
    ].slice(0, 4);
    const invitePickerExpanded = showInvitePicker || totalCount === 0;

    return (
      <Popover
        open={inviteOpen}
        onOpenChange={(next) => {
          setInviteOpen(next);
          if (!next) setShowInvitePicker(false);
        }}
      >
        <PopoverTrigger asChild>
          {totalCount === 0 ? (
            <Button
              ref={inviteButtonRef}
              type="button"
              size="sm"
              variant="ghost"
              data-onboarding-invite=""
              title="Undang rekan atau asisten AI"
              className="h-7 gap-1 rounded-full px-2 text-[11px] text-muted-foreground hover:text-foreground"
            >
              <UserPlus className="size-3.5" />
              <span>Undang</span>
            </Button>
          ) : (
            <button
              ref={inviteButtonRef}
              type="button"
              data-onboarding-invite=""
              title={`${totalCount} peserta. Klik untuk melihat atau mengundang`}
              aria-label={`${totalCount} peserta. Buka daftar peserta`}
              className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full px-1.5 transition hover:bg-muted/80 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span className="flex items-center -space-x-1.5">
                {stackItems.map((item) => {
                  if (item.kind === "human") {
                    const h = item.human;
                    return (
                      <span
                        key={`h-${h.userId}`}
                        className={cn(
                          "inline-flex size-5 items-center justify-center rounded-full border text-[9px] font-semibold ring-2 ring-background",
                          getHumanBadgeClasses(h.name),
                        )}
                      >
                        {getBadgeInitials(h.name)}
                      </span>
                    );
                  }
                  const a = item.agent;
                  const isGia = a.systemRole === "gia";
                  return (
                    <span
                      key={`a-${a._id}`}
                      className={cn(
                        "inline-flex size-5 items-center justify-center rounded-md border text-[9px] font-semibold ring-2 ring-background",
                        getAgentBadgeClasses(a.color, isGia),
                      )}
                    >
                      {isGia ? <Sparkles className="size-2.5" /> : getBadgeInitials(a.name)}
                    </span>
                  );
                })}
              </span>
              <span className="text-[11px] font-medium tabular-nums text-muted-foreground">
                {totalCount}
              </span>
              <ChevronDown className="size-3 text-muted-foreground" />
            </button>
          )}
        </PopoverTrigger>
        <PopoverContent
          align="end"
          side="bottom"
          collisionPadding={12}
          className="z-[80] w-72 border-border bg-white p-2 text-neutral-900 shadow-2xl dark:bg-neutral-900 dark:text-neutral-100"
        >
          <div className="space-y-2.5">
            {invitedHumans.length > 0 && (
              <div>
                <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Orang
                </p>
                <div className="max-h-36 space-y-0.5 overflow-y-auto">
                  {invitedHumans.map((h) => {
                    const isSelf = currentUserId === h.userId;
                    const isOnFloor =
                      currentPresenter?.type === "user" && currentPresenter.userId === h.userId;
                    return (
                      <div
                        key={h.userId}
                        className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-muted/70"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <span className="relative flex size-2 shrink-0 items-center justify-center">
                            {isOnFloor && (
                              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                            )}
                            <span
                              className={cn(
                                "relative inline-flex size-2 rounded-full",
                                isOnFloor || h.isOnline
                                  ? "bg-emerald-500"
                                  : "bg-muted-foreground/40",
                              )}
                            />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium">{h.name}</p>
                            <p className="truncate text-[10px] capitalize text-muted-foreground">
                              {h.role}
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {isSelf && (
                            <button
                              type="button"
                              onClick={() => onToggleFloor(!isOnFloor)}
                              className={cn(
                                "cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-medium transition",
                                isOnFloor
                                  ? "bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-300"
                                  : "bg-muted text-muted-foreground hover:text-foreground",
                              )}
                            >
                              {isOnFloor ? "Selesai bicara" : "Ambil giliran bicara"}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDismissUser(h.userId)}
                            title={`Keluarkan ${h.name}`}
                            aria-label={`Keluarkan ${h.name}`}
                            className="cursor-pointer rounded p-0.5 text-muted-foreground transition hover:bg-black/10 hover:text-foreground dark:hover:bg-white/10"
                          >
                            <X className="size-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {invitedAgents.length > 0 && (
              <div className={cn(invitedHumans.length > 0 && "border-t border-border pt-2")}>
                <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Asisten AI
                </p>
                <div className="max-h-36 space-y-0.5 overflow-y-auto">
                  {invitedAgents.map((a) => {
                    const isGia = a.systemRole === "gia";
                    return (
                      <div
                        key={a._id}
                        className="group/row flex items-center justify-between gap-1 rounded-md px-1 py-0.5 text-xs hover:bg-muted/70"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onMentionAgent(a.name);
                            setInviteOpen(false);
                          }}
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded px-1 py-1 text-left"
                        >
                          <span
                            className={cn(
                              "inline-flex size-5 shrink-0 items-center justify-center rounded-md border text-[9px] font-semibold",
                              getAgentBadgeClasses(a.color, isGia),
                            )}
                          >
                            {isGia ? (
                              <Sparkles className="size-2.5" />
                            ) : (
                              <Bot className="size-2.5" />
                            )}
                          </span>
                          <span className="truncate font-medium">{a.name}</span>
                          <span className="ml-auto shrink-0 text-[10px] text-muted-foreground opacity-0 transition group-hover/row:opacity-100">
                            panggil
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDismissAgent(a._id)}
                          title={`Keluarkan ${a.name}`}
                          aria-label={`Keluarkan ${a.name}`}
                          className="mr-1 shrink-0 cursor-pointer rounded p-0.5 text-muted-foreground transition hover:bg-black/10 hover:text-foreground dark:hover:bg-white/10"
                        >
                          <X className="size-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className={cn(totalCount > 0 && "border-t border-border pt-2")}>
              {totalCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowInvitePicker((prev) => !prev)}
                  className="flex w-full cursor-pointer items-center justify-between rounded-md px-2 py-1.5 text-xs font-medium text-foreground transition hover:bg-muted"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Plus className="size-3.5 text-primary" />
                    Undang orang atau AI
                  </span>
                  <ChevronDown
                    className={cn(
                      "size-3.5 text-muted-foreground transition-transform",
                      invitePickerExpanded && "rotate-180",
                    )}
                  />
                </button>
              )}
              {invitePickerExpanded && (
                <div className={cn(totalCount > 0 && "pt-2")}>
                  <InvitePickerLists
                    humans={humans}
                    agents={agents}
                    invitedUserIds={invitedUserIds}
                    invitedAgentIds={invitedAgentIds}
                    onInviteUser={onInviteUser}
                    onInviteAgent={onInviteAgent}
                  />
                </div>
              )}
            </div>
          </div>
        </PopoverContent>
      </Popover>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {invitedHumans.map((h) => {
        const isSelf = currentUserId === h.userId;
        const isOnFloor =
          currentPresenter?.type === "user" && currentPresenter.userId === h.userId;

        return (
          <div
            key={h.userId}
            title={
              isSelf
                ? `${h.name}. Klik untuk ${isOnFloor ? "melepas" : "mengambil"} giliran bicara`
                : `${h.name} · ${h.isOnline ? "Daring" : "Luring"}`
            }
            className={cn(
              "inline-flex items-center gap-1 rounded-full border py-0.5 pl-2 pr-1 text-[11px] font-semibold backdrop-blur-sm transition",
              getHumanBadgeClasses(h.name),
              isOnFloor && "ring-1 ring-current/50 shadow-sm",
            )}
          >
            <button
              type="button"
              disabled={!isSelf}
              onClick={() => isSelf && onToggleFloor(!isOnFloor)}
              className={cn(
                "inline-flex items-center gap-1.5",
                isSelf ? "cursor-pointer" : "cursor-default",
              )}
            >
              <span className="relative flex size-2 items-center justify-center">
                {isOnFloor && (
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                )}
                <span
                  className={cn(
                    "relative inline-flex size-1.5 rounded-full",
                    isOnFloor || h.isOnline ? "bg-emerald-500" : "bg-muted-foreground/40",
                  )}
                />
              </span>
              <span>{getBadgeInitials(h.name)}</span>
            </button>
            <button
              type="button"
              onClick={() => onDismissUser(h.userId)}
              title={`Keluarkan ${h.name}`}
              className="rounded-full p-0.5 opacity-75 transition hover:bg-black/15 hover:opacity-100 dark:hover:bg-white/15"
            >
              <X className="size-2.5" />
            </button>
          </div>
        );
      })}

      {invitedAgents.map((a) => {
        const isAgentOnFloor =
          currentPresenter?.type === "agent" && currentPresenter.agentId === a._id;
        const isGia = a.systemRole === "gia";

        return (
          <div
            key={a._id}
            title={`${a.name} (asisten AI). Klik untuk memanggil`}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border py-0.5 pl-2 pr-1 text-[11px] font-semibold backdrop-blur-sm transition hover:brightness-110",
              getAgentBadgeClasses(a.color, isGia),
              isAgentOnFloor && "ring-1 ring-current/50 shadow-sm",
            )}
          >
            <button
              type="button"
              onClick={() => onMentionAgent(a.name)}
              className="inline-flex cursor-pointer items-center gap-1"
            >
              {isGia && <Sparkles className="size-3" />}
              <span>{getBadgeInitials(a.name)}</span>
            </button>
            <button
              type="button"
              onClick={() => onDismissAgent(a._id)}
              title={`Keluarkan ${a.name}`}
              className="rounded-full p-0.5 opacity-75 transition hover:bg-black/15 hover:opacity-100 dark:hover:bg-white/15"
            >
              <X className="size-2.5" />
            </button>
          </div>
        );
      })}

      <Popover open={inviteOpen} onOpenChange={setInviteOpen}>
        <PopoverTrigger asChild>
          <Button
            ref={inviteButtonRef}
            type="button"
            size="sm"
            variant="outline"
            data-onboarding-invite=""
            title="Undang rekan atau asisten AI"
            className="h-6 gap-1 rounded-full px-2 text-[11px]"
          >
            <UserPlus className="size-3" />
            Undang
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          side="top"
          collisionPadding={12}
          className="z-[80] w-72 border-border bg-white p-2 text-neutral-900 shadow-2xl dark:bg-neutral-900 dark:text-neutral-100"
        >
          <InvitePickerLists
            humans={humans}
            agents={agents}
            invitedUserIds={invitedUserIds}
            invitedAgentIds={invitedAgentIds}
            onInviteUser={onInviteUser}
            onInviteAgent={onInviteAgent}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}
