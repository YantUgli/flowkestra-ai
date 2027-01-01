import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Brain,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileText,
  LayoutTemplate,
  Loader2,
  Megaphone,
  MessageSquareHeart,
  Pause,
  Play,
  Plus,
  Search,
  Sparkles,
  Square,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { cn } from "@/lib/utils.ts";
import {
  BROADCAST_STARTER_TEMPLATES,
  formatBroadcastTime,
  formatDelaySummaryLabel,
  formatResumeAtLabel,
  renderBroadcastMessage,
  resolveStageName,
  type BroadcastHistoryFilter,
  type BroadcastListItem,
  type BroadcastStarterTemplate,
  type PipelineListItem,
  type SequenceEnrollmentItem,
} from "./broadcasts-helpers.ts";

const GIA_USE_CASES: readonly {
  label: string;
  prompt: string;
}[] = [
  {
    label: "Promo Announcement (with 48h follow-up)",
    prompt:
      "Help me step by step write a Promo Announcement WhatsApp broadcast with a friendly 48h no-reply follow-up. Draft it unsaved in the composer using broadcastDraft with {{name}} and {{company}} placeholders, then guide me through checking the audience, pacing, and opt-out line WITHOUT sending anything.",
  },
  {
    label: "Warm Lead Follow-Up (friendly check-in)",
    prompt:
      "Help me step by step write a Warm Lead Follow-Up WhatsApp broadcast that checks in warmly without sounding pushy, plus one optional gentle reminder. Draft it unsaved in the composer using broadcastDraft with {{name}} and {{company}} placeholders, then guide me through reviewing the audience and details WITHOUT sending anything.",
  },
  {
    label: "Event Reminder (before & after note)",
    prompt:
      "Help me step by step write an Event Reminder WhatsApp broadcast with a friendly before-event note and a 24h after-event follow-up for the replay or questions. Draft it unsaved in the composer using broadcastDraft with {{name}} and {{company}} placeholders, then guide me through reviewing every detail WITHOUT sending anything.",
  },
] as const;

const FILTER_OPTIONS: readonly {
  id: BroadcastHistoryFilter;
  label: string;
}[] = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "completed", label: "Completed" },
  { id: "stopped", label: "Stopped" },
  { id: "failed", label: "Failed" },
] as const;

function getStarterIcon(starterId: string) {
  if (starterId === "lead-follow-up") {
    return MessageSquareHeart;
  }
  if (starterId === "event-reminder") {
    return CalendarClock;
  }
  return Megaphone;
}

function isActiveStatus(status: BroadcastListItem["status"]): boolean {
  return status === "sending" || status === "queued" || status === "paused";
}

function getStatusDotClass(status: BroadcastListItem["status"]): string {
  switch (status) {
    case "completed":
      return "bg-emerald-500";
    case "sending":
      return "bg-primary";
    case "queued":
      return "bg-primary/70";
    case "paused":
      return "bg-amber-500";
    case "stopped":
      return "bg-amber-500/75";
    case "failed":
      return "bg-destructive";
    default:
      return "bg-muted-foreground/45";
  }
}

export function BroadcastsHomeView({
  broadcasts,
  pipelines,
  enrollments,
  templatesCount,
  sentToday,
  dailyLimitEnabled,
  dailyLimit,
  dailyLimitReached,
  highlightLabel,
  onOpenTemplates,
  onNewBroadcast,
  onLaunchStarter,
  onReuseBroadcast,
  onPauseBroadcast,
  onResumeBroadcast,
  onStopBroadcast,
  onSaveRoiToBrain,
  onDeleteBroadcast,
  onStartGiaGuided,
}: {
  broadcasts: BroadcastListItem[];
  pipelines: PipelineListItem[];
  enrollments: SequenceEnrollmentItem[];
  templatesCount: number;
  sentToday: number;
  dailyLimitEnabled: boolean;
  dailyLimit: number;
  dailyLimitReached: boolean;
  highlightLabel?: string | null;
  onOpenTemplates: () => void;
  onNewBroadcast: () => void;
  onLaunchStarter: (starter: BroadcastStarterTemplate) => void;
  onReuseBroadcast: (broadcast: BroadcastListItem) => void;
  onPauseBroadcast: (broadcastId: Id<"crmBroadcasts">) => Promise<void>;
  onResumeBroadcast: (broadcastId: Id<"crmBroadcasts">) => Promise<void>;
  onStopBroadcast: (broadcastId: Id<"crmBroadcasts">) => Promise<void>;
  onSaveRoiToBrain: (broadcastId: Id<"crmBroadcasts">) => Promise<void>;
  onDeleteBroadcast: (broadcastId: Id<"crmBroadcasts">) => Promise<void>;
  onStartGiaGuided?: (prompt: string) => void;
}) {
  const [selectedBroadcastId, setSelectedBroadcastId] =
    useState<Id<"crmBroadcasts"> | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [statusFilter, setStatusFilter] =
    useState<BroadcastHistoryFilter>("all");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [giaPrompt, setGiaPrompt] = useState("");
  const [busyBroadcastId, setBusyBroadcastId] = useState<string | null>(null);
  const [savingRoiId, setSavingRoiId] = useState<string | null>(null);

  const asideRef = useRef<HTMLElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedBroadcast = useMemo(() => {
    if (!selectedBroadcastId) return null;
    return broadcasts.find((b) => b._id === selectedBroadcastId) ?? null;
  }, [broadcasts, selectedBroadcastId]);

  const activeViewKey = selectedBroadcast?._id ?? "overview";
  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [activeViewKey]);

  const stats = useMemo(() => {
    let active = 0;
    let completed = 0;
    let stopped = 0;
    let failed = 0;

    for (const b of broadcasts) {
      if (isActiveStatus(b.status)) active += 1;
      else if (b.status === "completed") completed += 1;
      else if (b.status === "stopped") stopped += 1;
      else if (b.status === "failed") failed += 1;
    }

    return {
      total: broadcasts.length,
      active,
      completed,
      stopped,
      failed,
    };
  }, [broadcasts]);

  const enrollmentsByBroadcast = useMemo(() => {
    const map = new Map<string, { active: number; replied: number }>();
    for (const enr of enrollments) {
      const current = map.get(enr.broadcastId) ?? { active: 0, replied: 0 };
      if (enr.status === "active") current.active += 1;
      if (enr.status === "replied") current.replied += 1;
      map.set(enr.broadcastId, current);
    }
    return map;
  }, [enrollments]);

  const filteredBroadcasts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return broadcasts.filter((b) => {
      if (statusFilter === "active") {
        if (!isActiveStatus(b.status)) return false;
      } else if (statusFilter !== "all" && b.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const stageLabel =
        resolveStageName(pipelines, b.targetStageId)?.toLowerCase() ?? "";
      return (
        b.name.toLowerCase().includes(q) ||
        b.messageTemplate.toLowerCase().includes(q) ||
        (b.targetTag ?? "").toLowerCase().includes(q) ||
        stageLabel.includes(q)
      );
    });
  }, [broadcasts, pipelines, statusFilter, searchQuery]);

  const handleToggleSearch = () => {
    if (searchOpen) {
      setSearchQuery("");
      setSearchOpen(false);
    } else {
      setSearchOpen(true);
      window.requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  };

  const triggerGiaGuided = (prompt: string) => {
    if (onStartGiaGuided) {
      onStartGiaGuided(prompt);
    } else {
      onNewBroadcast();
    }
  };

  const submitGiaPrompt = () => {
    const clean = giaPrompt.trim();
    if (!clean) return;
    triggerGiaGuided(
      `Help me step by step write a WhatsApp broadcast for this goal: ${clean}. Draft it unsaved in the composer using broadcastDraft with {{name}} and {{company}} placeholders, plus optional friendly follow-up steps if helpful, then guide me through reviewing the audience, pacing, and details WITHOUT sending anything.`,
    );
    setGiaPrompt("");
  };

  const handleGiaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitGiaPrompt();
  };

  const handleExpandTemplates = () => {
    setTemplatesOpen(true);
    if (asideRef.current) {
      asideRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const runBroadcastAction = async (
    broadcastId: Id<"crmBroadcasts">,
    action: (id: Id<"crmBroadcasts">) => Promise<void>,
  ) => {
    setBusyBroadcastId(broadcastId);
    try {
      await action(broadcastId);
    } finally {
      setBusyBroadcastId((curr) => (curr === broadcastId ? null : curr));
    }
  };

  const runSaveRoi = async (broadcastId: Id<"crmBroadcasts">) => {
    setSavingRoiId(broadcastId);
    try {
      await onSaveRoiToBrain(broadcastId);
    } finally {
      setSavingRoiId((curr) => (curr === broadcastId ? null : curr));
    }
  };

  const handleDelete = async (broadcastId: Id<"crmBroadcasts">) => {
    await onDeleteBroadcast(broadcastId);
    setSelectedBroadcastId((prev) => (prev === broadcastId ? null : prev));
  };

  const isHighlightedName = (name: string) =>
    Boolean(
      highlightLabel &&
        name.toLowerCase().includes(highlightLabel.toLowerCase()),
    );

  return (
    <div className="@container flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden @[480px]:flex-row">
        {/* LEFT RAIL — Calm Shaded Navigation, Starter Templates & Saved Broadcasts */}
        <aside
          ref={asideRef}
          aria-label="Broadcasts navigation"
          className="flex max-h-72 shrink-0 flex-col gap-3 overflow-y-auto border-b border-border/70 bg-muted/25 p-3 @[480px]:max-h-none @[480px]:w-[308px] @[480px]:border-r @[480px]:border-b-0 @[680px]:w-[336px] @[880px]:w-[352px]"
        >
          {/* Top Cards: Overview, Collapsible Starter Templates & Message Templates Shortcut */}
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => setSelectedBroadcastId(null)}
              className={cn(
                "flex w-full min-w-0 cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                !selectedBroadcast
                  ? "border-border/80 bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                  : "border-border/40 bg-card/50 text-foreground/90 hover:bg-foreground/5",
              )}
            >
              <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-primary">
                <Megaphone className="size-3.5" />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="truncate text-xs font-semibold text-foreground">
                  Broadcasts Overview
                </div>
                <p className="truncate text-[11px] text-muted-foreground">
                  Create with GIA &amp; daily cap
                </p>
              </div>
            </button>
          </div>

          <div className="space-y-1.5 border-t border-border/60 pt-2.5">
            {/* Collapsible Starter Templates Accordion (collapsed by default) */}
            <div className="overflow-hidden rounded-xl border border-border/40 bg-card/50">
              <button
                type="button"
                aria-expanded={templatesOpen}
                onClick={() => setTemplatesOpen((prev) => !prev)}
                className="flex w-full min-w-0 cursor-pointer items-center gap-2.5 p-2.5 text-left transition-colors hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-primary">
                  <LayoutTemplate className="size-3.5" />
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="truncate text-xs font-semibold text-foreground">
                    Starter Templates
                  </div>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {BROADCAST_STARTER_TEMPLATES.length} quick message starters
                  </p>
                </div>
                <ChevronDown
                  className={cn(
                    "size-4 shrink-0 text-muted-foreground transition-transform duration-150",
                    templatesOpen && "rotate-180 text-foreground",
                  )}
                />
              </button>

              {templatesOpen && (
                <div className="space-y-1 border-t border-border/50 p-1.5">
                  {BROADCAST_STARTER_TEMPLATES.map((starter) => {
                    const Icon = getStarterIcon(starter.id);
                    return (
                      <button
                        key={starter.id}
                        type="button"
                        onClick={() => onLaunchStarter(starter)}
                        className="flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-lg p-2 text-left transition-colors hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                          <Icon className="size-3.5" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="truncate text-xs font-medium text-foreground">
                            {starter.title}
                          </div>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {starter.summary}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Message Templates Shortcut */}
            <button
              type="button"
              onClick={onOpenTemplates}
              className="flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border border-border/40 bg-card/50 p-2.5 text-left transition-colors hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-primary">
                <FileText className="size-3.5" />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="truncate text-xs font-semibold text-foreground">
                  Message Templates
                </div>
                <p className="truncate text-[11px] text-muted-foreground tabular-nums">
                  {templatesCount} saved
                </p>
              </div>
            </button>
          </div>

          {/* Your Broadcasts List */}
          <div className="space-y-2 border-t border-border/60 pt-2.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-[11px] font-semibold text-muted-foreground">
                  Your Broadcasts
                </span>
                <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground tabular-nums">
                  {stats.total}
                </span>
              </div>
              <button
                type="button"
                onClick={handleToggleSearch}
                aria-label={searchOpen ? "Close search" : "Search broadcasts"}
                title={searchOpen ? "Close search" : "Search broadcasts"}
                className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
              >
                {searchOpen ? (
                  <X className="size-3.5" />
                ) : (
                  <Search className="size-3.5" />
                )}
              </button>
            </div>

            {searchOpen && (
              <Input
                ref={searchInputRef}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Find broadcast…"
                aria-label="Search broadcasts"
                className="h-7 rounded-lg bg-background text-xs"
              />
            )}

            {/* Calm Filter Pills */}
            <div
              role="tablist"
              aria-label="Filter broadcasts by status"
              className="flex flex-wrap items-center gap-1 px-0.5"
            >
              {FILTER_OPTIONS.map((item) => {
                const active = statusFilter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setStatusFilter(item.id)}
                    className={cn(
                      "h-6 cursor-pointer rounded-md px-1.5 text-[11px] whitespace-nowrap transition-colors",
                      active
                        ? "bg-card font-semibold text-foreground shadow-[inset_0_0_0_1px_var(--border)]"
                        : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {broadcasts.length === 0 ? (
              <p className="px-2 py-4 text-center text-[11px] text-muted-foreground">
                No broadcasts yet.
              </p>
            ) : filteredBroadcasts.length === 0 ? (
              <p className="px-2 py-4 text-center text-[11px] text-muted-foreground">
                No broadcasts match.
              </p>
            ) : (
              <div className="space-y-1.5">
                {filteredBroadcasts.map((b) => {
                  const isSelected = selectedBroadcast?._id === b._id;
                  const isLocked =
                    b.status === "sending" || b.status === "queued";
                  const highlighted = isHighlightedName(b.name);

                  return (
                    <div
                      key={b._id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedBroadcastId(b._id)}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedBroadcastId(b._id);
                        }
                      }}
                      className={cn(
                        "group flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                        isSelected
                          ? "border-border/80 bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                          : highlighted
                            ? "border-primary/45 bg-primary/5 hover:bg-primary/10"
                            : "border-border/40 bg-card/50 hover:bg-foreground/5",
                      )}
                    >
                      <span
                        title={b.status}
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          getStatusDotClass(b.status),
                        )}
                      >
                        <span className="sr-only">{b.status}</span>
                      </span>

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate text-xs font-semibold text-foreground">
                            {b.name}
                          </span>
                          {b.isDemo && (
                            <span className="shrink-0 rounded-full border border-amber-500/40 bg-amber-500/10 px-1.5 py-0 text-[9px] font-medium text-amber-700 dark:text-amber-300">
                              Demo
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[11px] whitespace-nowrap text-muted-foreground tabular-nums">
                          {b.sentCount}/{b.recipientCount} ·{" "}
                          {formatBroadcastTime(b.completedAt ?? b.createdAt)}
                        </p>
                      </div>

                      {!isLocked && (
                        <div
                          className="shrink-0 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <ConfirmDeleteButton
                            itemType="broadcast"
                            itemName={b.name}
                            size="icon"
                            className="size-6 cursor-pointer text-muted-foreground hover:text-destructive"
                            ariaLabel={`Delete ${b.name}`}
                            onConfirm={() => handleDelete(b._id)}
                          >
                            <Trash2 className="size-3" />
                          </ConfirmDeleteButton>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* RIGHT MAIN PANE — Overview or Preview-First Broadcast Card */}
        <main
          ref={mainRef}
          className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto bg-background p-5 md:p-7"
        >
          {selectedBroadcast ? (
            (() => {
              const b = selectedBroadcast;
              const isActive = isActiveStatus(b.status);
              const isPaused = b.status === "paused";
              const isBusy = busyBroadcastId === b._id;
              const canSaveRoi =
                b.status === "completed" || b.status === "stopped";
              const enrStats = enrollmentsByBroadcast.get(b._id);
              const followUpSteps = b.followUpSteps ?? [];
              const resolvedStage = resolveStageName(pipelines, b.targetStageId);
              const audienceParts: string[] = [];
              if (b.targetStageId) {
                audienceParts.push(resolvedStage ?? "Removed stage");
              }
              if (b.targetTag) {
                audienceParts.push(`Tag: ${b.targetTag}`);
              }
              const audienceLabel =
                audienceParts.length > 0
                  ? audienceParts.join(" · ")
                  : "All with Phone";
              const dateLabel = formatBroadcastTime(
                b.completedAt ?? b.createdAt,
              );
              const resumeLabel =
                isPaused && b.resumeAt
                  ? formatResumeAtLabel(b.resumeAt)
                  : null;
              const pct =
                b.recipientCount > 0
                  ? Math.min(
                      100,
                      Math.round((b.sentCount / b.recipientCount) * 100),
                    )
                  : 0;
              const repliedCount =
                enrStats?.replied ?? b.roi?.repliedCount ?? 0;
              const statusNote =
                b.pauseReason === "daily_limit"
                  ? `Daily limit reached · auto-resumes ${formatResumeAtLabel(b.resumeAt)}`
                  : b.pauseReason === "channel_offline"
                    ? "Paused — WhatsApp line went offline. Reconnect and resume."
                    : b.pauseReason === "user"
                      ? "Paused — click Resume whenever you are ready."
                      : "Runs in background — safe to close this tab.";
              const roi = b.roi;
              const hasRoiData =
                b.sentCount > 0 ||
                Boolean(
                  roi &&
                    (roi.repliedCount > 0 ||
                      roi.progressedCount > 0 ||
                      roi.wonDealsCount > 0),
                );
              const sampleRecipient = { name: "Alex", company: "Acme Co" };

              return (
                <div className="mx-auto max-w-2xl space-y-6">
                  {/* Preview Header */}
                  <div className="flex items-start justify-between gap-3 border-b border-border/60 pb-4">
                    <div className="flex min-w-0 flex-1 items-start gap-3.5">
                      <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/60 text-primary">
                        <Megaphone className="size-5" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <h1 className="line-clamp-2 font-serif text-xl font-semibold tracking-tight text-foreground">
                            {b.name}
                          </h1>
                          {b.isDemo && (
                            <Badge
                              variant="outline"
                              className="border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-300"
                            >
                              Demo
                            </Badge>
                          )}
                        </div>
                        <p className="leading-snug text-xs text-muted-foreground tabular-nums">
                          {audienceLabel} · {dateLabel}
                          {resumeLabel ? ` · resumes ${resumeLabel}` : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <span
                        className={cn(
                          "inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-xs capitalize whitespace-nowrap",
                          b.pauseReason === "daily_limit"
                            ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                            : b.status === "failed"
                              ? "border-destructive/40 bg-destructive/10 text-destructive"
                              : "border-border/70 bg-card/60 text-foreground",
                        )}
                      >
                        {b.status === "sending" ? (
                          <Loader2 className="size-3 animate-spin text-primary" />
                        ) : b.status === "completed" ? (
                          <CheckCircle2 className="size-3 text-emerald-500" />
                        ) : b.status === "failed" ? (
                          <XCircle className="size-3" />
                        ) : isPaused ? (
                          <Pause className="size-3 text-amber-500" />
                        ) : b.status === "stopped" ? (
                          <Square className="size-3 text-amber-500" />
                        ) : (
                          <Clock className="size-3 text-primary" />
                        )}
                        <span>{b.status}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => onReuseBroadcast(b)}
                        title="Reuse this broadcast in composer"
                        aria-label={`Reuse ${b.name}`}
                        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-primary/50 bg-primary/10 px-3 text-xs font-medium text-primary transition-colors hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        <span>Reuse</span>
                        <ArrowUpRight className="size-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Active Progress Banner */}
                  {isActive && (
                    <section className="space-y-2.5 rounded-xl border border-border/70 bg-card/50 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-muted-foreground">
                          {statusNote}
                        </span>
                        <span className="font-medium text-foreground tabular-nums">
                          {pct}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className={cn(
                            "h-full rounded-full transition-all duration-300",
                            b.pauseReason === "daily_limit"
                              ? "bg-amber-500"
                              : isPaused
                                ? "bg-muted-foreground/60"
                                : "bg-primary",
                          )}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      {b.lastError && (
                        <p className="text-[11px] text-amber-700 dark:text-amber-300">
                          Last issue: {b.lastError}
                        </p>
                      )}
                    </section>
                  )}

                  {/* 3 Stat Cards */}
                  <div className="@container">
                    <div className="grid grid-cols-1 gap-2.5 @[420px]:grid-cols-3">
                      <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                        <div className="text-xl font-semibold text-foreground tabular-nums">
                          {b.sentCount} / {b.recipientCount}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Recipients
                          {b.failedCount > 0 && (
                            <span className="ml-1.5 text-destructive tabular-nums">
                              · {b.failedCount} failed
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                        <div className="text-xl font-semibold text-foreground tabular-nums">
                          {repliedCount}
                        </div>
                        <div className="text-[11px] text-muted-foreground tabular-nums">
                          Replied
                          {roi && roi.replyRatePct > 0
                            ? ` · ${roi.replyRatePct}%`
                            : ""}
                        </div>
                      </div>
                      <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                        <div className="text-xl font-semibold text-foreground tabular-nums">
                          {followUpSteps.length}
                        </div>
                        <div className="text-[11px] text-muted-foreground tabular-nums">
                          Follow-ups
                          {enrStats && enrStats.active > 0
                            ? ` · ${enrStats.active} active`
                            : ""}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* WhatsApp Message Preview Card */}
                  <section className="space-y-4 rounded-xl border border-border/70 bg-card/50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-sm font-semibold text-foreground">
                        WhatsApp Message Preview
                      </h2>
                      {b.intervalSeconds !== undefined && (
                        <span className="text-[11px] text-muted-foreground">
                          {formatDelaySummaryLabel(
                            b.intervalSeconds,
                            Boolean(b.randomJitter),
                          )}
                        </span>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[11px] text-muted-foreground">
                        Sample preview ({sampleRecipient.name},{" "}
                        {sampleRecipient.company})
                      </div>
                      <div className="max-w-[90%] rounded-2xl rounded-tl-sm border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap text-foreground [overflow-wrap:anywhere]">
                        {renderBroadcastMessage(
                          b.messageTemplate,
                          sampleRecipient,
                        )}
                      </div>
                    </div>

                    {followUpSteps.length > 0 && (
                      <div className="space-y-3 border-t border-border/50 pt-3.5">
                        <div className="text-[11px] font-medium text-muted-foreground">
                          No-reply follow-up sequence
                        </div>
                        <div className="space-y-2.5">
                          {followUpSteps.map((step, idx) => (
                            <div key={`${idx}-${step.delayHours}`} className="space-y-1.5">
                              <span className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-background/80 px-2 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums">
                                <Clock className="size-2.5" />
                                <span>+{step.delayHours}h if no reply</span>
                              </span>
                              <div className="max-w-[90%] rounded-2xl rounded-tl-sm border border-emerald-500/20 bg-emerald-500/5 px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap text-foreground [overflow-wrap:anywhere]">
                                {renderBroadcastMessage(
                                  step.messageTemplate,
                                  sampleRecipient,
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {hasRoiData && roi && (
                      <div className="border-t border-border/50 pt-3 text-[11px] text-muted-foreground tabular-nums">
                        {roi.promoOnlyRepliesCount > 0
                          ? `${roi.promoOnlyRepliesCount} promo · ${roi.realChatsCount} real chat${roi.realChatsCount === 1 ? "" : "s"} · `
                          : ""}
                        Deals moved {roi.progressedCount} · Won {roi.currency}{" "}
                        {roi.wonRevenue.toLocaleString()}
                      </div>
                    )}
                  </section>

                  {/* Contextual Actions */}
                  {(isActive || (canSaveRoi && hasRoiData)) && (
                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      {isActive && (
                        <>
                          {isPaused ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() =>
                                void runBroadcastAction(
                                  b._id,
                                  onResumeBroadcast,
                                )
                              }
                              className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/60 text-xs font-medium text-foreground hover:bg-accent"
                            >
                              {isBusy ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <Play className="size-3.5 text-primary" />
                              )}
                              <span>Resume</span>
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() =>
                                void runBroadcastAction(b._id, onPauseBroadcast)
                              }
                              className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/60 text-xs font-medium text-foreground hover:bg-accent"
                            >
                              {isBusy ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <Pause className="size-3.5" />
                              )}
                              <span>Pause</span>
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() =>
                              void runBroadcastAction(b._id, onStopBroadcast)
                            }
                            className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/60 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-destructive"
                          >
                            {isBusy ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              <Square className="size-3.5" />
                            )}
                            <span>Stop</span>
                          </Button>
                        </>
                      )}

                      {canSaveRoi &&
                        hasRoiData &&
                        (b.roiSavedToBrainAt ? (
                          <Badge
                            variant="secondary"
                            className="h-8 gap-1.5 px-3 text-xs font-normal text-emerald-700 dark:text-emerald-300"
                          >
                            <CheckCircle2 className="size-3.5" />
                            <span>Saved to Brain</span>
                          </Badge>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={savingRoiId === b._id}
                            onClick={() => void runSaveRoi(b._id)}
                            className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/60 text-xs font-medium text-foreground hover:bg-accent"
                          >
                            {savingRoiId === b._id ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              <Brain className="size-3.5 text-primary" />
                            )}
                            <span>
                              {savingRoiId === b._id
                                ? "Saving..."
                                : "Save ROI to Brain"}
                            </span>
                          </Button>
                        ))}
                    </div>
                  )}
                </div>
              );
            })()
          ) : (
            /* OVERVIEW (Default) */
            <div className="mx-auto max-w-2xl space-y-6">
              {/* Calm Friendly Intro */}
              <div className="space-y-4 border-b border-border/60 pb-5">
                <div className="flex min-w-0 items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/60 text-primary">
                      <Megaphone className="size-5" />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <h1 className="font-serif text-xl font-semibold tracking-tight text-foreground">
                        Broadcasts
                      </h1>
                      <p className="text-xs text-muted-foreground">
                        Send targeted WhatsApp updates and friendly follow-ups.
                      </p>
                    </div>
                  </div>
                  {highlightLabel && (
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary">
                      <span className="size-1.5 rounded-full bg-primary" />
                      <span>Highlighting: {highlightLabel}</span>
                    </span>
                  )}
                </div>

                <div className="space-y-2 text-xs leading-relaxed text-muted-foreground">
                  <p>
                    Send targeted WhatsApp updates and friendly no-reply
                    follow-ups to your CRM contacts with built-in pacing and
                    opt-out protection. Nothing sends until you review and
                    confirm every detail.
                  </p>
                </div>
              </div>

              {/* GIA Front-and-Center Launcher Card */}
              <section
                aria-label="Write a broadcast with GIA"
                className="space-y-3.5 rounded-2xl border border-border/70 bg-card/40 p-4 sm:p-5"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <Sparkles className="size-3.5 text-primary" />
                  <span>Tell GIA what broadcast you want to write</span>
                </div>

                <form onSubmit={handleGiaSubmit} className="space-y-2.5">
                  <textarea
                    rows={3}
                    value={giaPrompt}
                    onChange={(e) => setGiaPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        submitGiaPrompt();
                      }
                    }}
                    placeholder="e.g. Promo offer for warm leads with a 48h follow-up…"
                    aria-label="Describe the broadcast you want GIA to write"
                    className="min-h-[78px] w-full resize-none rounded-xl border border-border/70 bg-background px-3 py-2 text-xs leading-relaxed text-foreground placeholder:text-muted-foreground focus:border-primary/60 focus:ring-1 focus:ring-primary/20 focus:outline-none"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] leading-snug text-muted-foreground">
                      GIA drafts it unsaved in the composer first — nothing
                      sends until you review and confirm.
                    </p>
                    <Button
                      type="submit"
                      size="sm"
                      variant="outline"
                      disabled={giaPrompt.trim().length === 0}
                      className="h-8 shrink-0 cursor-pointer gap-1.5 rounded-xl border-border/80 bg-card/80 px-3.5 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-45"
                    >
                      <Sparkles className="size-3.5 text-primary" />
                      <span>Build with GIA</span>
                    </Button>
                  </div>
                </form>

                <div className="space-y-2 border-t border-border/50 pt-3">
                  <div className="text-[11px] font-medium text-muted-foreground">
                    Quick ideas to start with GIA
                  </div>
                  <ul className="space-y-2">
                    {GIA_USE_CASES.map((useCase) => (
                      <li
                        key={useCase.label}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/50 bg-background/60 px-3 py-2"
                      >
                        <span className="min-w-0 flex-1 text-xs leading-snug text-foreground/90">
                          {useCase.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => triggerGiaGuided(useCase.prompt)}
                          className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-border/70 bg-card/80 px-2.5 py-1 text-[11px] font-medium whitespace-nowrap text-foreground transition-colors hover:border-primary/40 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        >
                          <Plus className="size-3 text-primary" />
                          <span>Try with GIA</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>

              {/* 3-Stat Pulse Cards */}
              <div className="@container">
                <div className="grid grid-cols-1 gap-3 @[420px]:grid-cols-3">
                  <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                    <div className="flex items-center gap-2 text-xl font-semibold text-foreground tabular-nums">
                      <span
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          dailyLimitReached
                            ? "bg-amber-500"
                            : sentToday > 0
                              ? "bg-emerald-500"
                              : "bg-muted-foreground/45",
                        )}
                      />
                      <span>
                        {dailyLimitEnabled
                          ? `${sentToday} / ${dailyLimit}`
                          : sentToday}
                      </span>
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Sent today
                      {dailyLimitReached ? " · limit reached" : ""}
                    </div>
                  </div>
                  <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                    <div className="text-xl font-semibold text-foreground tabular-nums">
                      {stats.active}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Active sends
                    </div>
                  </div>
                  <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                    <div className="text-xl font-semibold text-foreground tabular-nums">
                      {stats.total}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Total broadcasts
                    </div>
                  </div>
                </div>
              </div>

              {/* Quiet Action Buttons Below Stats */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleExpandTemplates}
                  className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/60 text-xs font-medium text-foreground hover:bg-accent"
                >
                  <LayoutTemplate className="size-3.5 text-primary" />
                  <span>Starter Templates</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={onNewBroadcast}
                  className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/60 text-xs font-medium text-foreground hover:bg-accent"
                >
                  <Plus className="size-3.5" />
                  <span>Blank Broadcast</span>
                </Button>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
