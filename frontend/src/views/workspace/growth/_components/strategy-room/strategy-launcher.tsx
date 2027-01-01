import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  CalendarClock,
  ChevronDown,
  Map as MapIcon,
  Search,
  SearchCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  SCHEDULE_LABELS,
  computeSessionProgress,
} from "@/convex/lib/strategy_sessions.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { cn } from "@/lib/utils.ts";
import { StrategyQuickSetup } from "./strategy-quick-setup.tsx";
import {
  CUSTOMER_FOCUS_LABELS,
  formatShortRelativeTime,
  type StrategyCampaignOption,
  type StrategyLauncherProps,
  type StrategyLauncherTemplate,
  type StrategySessionDoc,
  type StrategyShelf,
} from "./strategy-types.ts";

export type { StrategyLauncherProps };

type HomeView =
  | { kind: "overview" }
  | { kind: "shelf"; shelf: StrategyShelf }
  | { kind: "session"; sessionId: Id<"strategySessions"> };

type PlanFilter = "all" | "active" | "draft" | "scheduled";

const SHELF_META: Readonly<
  Record<
    StrategyShelf,
    {
      label: string;
      railSubtitle: string;
      heading: string;
      description: string;
      ctaLabel: string;
      openingLabel: string;
      customPlaceholder: string;
      customPromptPrefix: string;
      icon: typeof SearchCheck;
    }
  >
> = {
  research: {
    label: "Research & Study",
    railSubtitle: "Market, rivals & buyers",
    heading: "Research & Study",
    description:
      "Understand your market, spot real competitors, and clarify who buys and why before spending.",
    ctaLabel: "Start Research",
    openingLabel: "Opening research…",
    customPlaceholder: "Describe custom research (e.g. compare 3 rivals)…",
    customPromptPrefix: "Build a tailored Research plan in Strategy Room for",
    icon: SearchCheck,
  },
  planning: {
    label: "Planning",
    railSubtitle: "90-day bets & angles",
    heading: "Planning",
    description:
      "Turn what you know into a focused 90-day roadmap, sharp campaign briefs, and winning angles.",
    ctaLabel: "Start Plan",
    openingLabel: "Opening plan…",
    customPlaceholder: "Describe a custom plan (e.g. Q2 launch)…",
    customPromptPrefix: "Build a tailored Planning plan in Strategy Room for",
    icon: MapIcon,
  },
  reporting: {
    label: "Reporting",
    railSubtitle: "Live pulse & reviews",
    heading: "Reporting",
    description:
      "Check live momentum, run weekly or monthly reviews, and capture lessons from every campaign.",
    ctaLabel: "Start Review",
    openingLabel: "Pulling live numbers…",
    customPlaceholder: "Describe a custom review or scorecard…",
    customPromptPrefix: "Build a tailored Reporting review in Strategy Room for",
    icon: BarChart3,
  },
};

const SHELF_ORDER: readonly StrategyShelf[] = [
  "research",
  "planning",
  "reporting",
];

const SHORT_STAGE_LABELS: Readonly<Record<string, string>> = {
  research: "Research",
  strategy: "Planning",
  creation: "Creation",
  execution: "Launch",
  reporting: "Reporting",
};

function resolveTemplateShelf(tpl: StrategyLauncherTemplate): StrategyShelf {
  if (
    tpl.shelf === "research" ||
    tpl.shelf === "planning" ||
    tpl.shelf === "reporting"
  ) {
    return tpl.shelf;
  }
  if (tpl.kind === "review" || tpl.cycleStage === "reporting") {
    return "reporting";
  }
  if (tpl.cycleStage === "research") {
    return "research";
  }
  return "planning";
}

function isScheduledSession(session: StrategySessionDoc): boolean {
  return (
    session.sourceKind === "scheduled" ||
    (Boolean(session.schedule) && session.schedule !== "manual")
  );
}

function isReviewSession(session: StrategySessionDoc): boolean {
  return session.cycleStage === "reporting" || isScheduledSession(session);
}

function StrategyFrameworkAccordionItem({
  tpl,
  isExpanded,
  canEdit,
  launchingSlug,
  ctaLabel,
  openingLabel,
  campaigns,
  selectedCampaignRoomId,
  onSelectCampaignRoomId,
  onToggle,
  onLaunchTemplate,
  onDeleteTemplate,
}: {
  tpl: StrategyLauncherTemplate;
  isExpanded: boolean;
  canEdit: boolean;
  launchingSlug: string | null;
  ctaLabel: string;
  openingLabel: string;
  campaigns?: StrategyCampaignOption[];
  selectedCampaignRoomId?: Id<"rooms">;
  onSelectCampaignRoomId?: (roomId: Id<"rooms"> | undefined) => void;
  onToggle: () => void;
  onLaunchTemplate: (
    templateSlug: string,
    opts?: { campaignRoomId?: Id<"rooms"> },
  ) => Promise<void>;
  onDeleteTemplate: (
    templateId: Id<"strategyTemplates">,
    slug: string,
  ) => Promise<void>;
}) {
  const isLaunching = launchingSlug === tpl.slug;
  const isPostMortem = tpl.slug === "campaign_post_mortem";
  const speedText = tpl.speedLabel ?? SCHEDULE_LABELS[tpl.schedule];
  const cardCount = tpl.groups.reduce((acc, g) => acc + g.cards.length, 0);
  const deletableId = tpl.templateId ?? tpl._id;
  const effectiveCta = isPostMortem ? "Start Post-Mortem" : ctaLabel;
  const effectiveOpening = isPostMortem ? "Opening post-mortem…" : openingLabel;

  return (
    <div
      className={cn(
        "rounded-xl border transition-colors",
        isExpanded
          ? "border-primary/50 bg-card/60 shadow-[inset_2.5px_0_0_var(--primary)] ring-1 ring-primary/15"
          : "border-border/50 bg-card/40 hover:bg-accent/40",
      )}
    >
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={onToggle}
        className="flex w-full cursor-pointer flex-col gap-1.5 p-3.5 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="min-w-0 truncate text-xs font-semibold text-foreground">
            {tpl.title}
          </span>
          <div className="flex shrink-0 items-center gap-2 text-[11px] text-muted-foreground">
            <span>
              {tpl.recommendedStart ? "Start here · " : ""}
              {!tpl.isBuiltIn ? "Saved · " : ""}
              {speedText} · {cardCount} {cardCount === 1 ? "card" : "cards"}
            </span>
            <ChevronDown
              className={cn(
                "size-4 transition-transform duration-150",
                isExpanded && "rotate-180 text-foreground",
              )}
            />
          </div>
        </div>
        <p className="pr-6 text-xs leading-snug text-muted-foreground">
          {tpl.summary}
        </p>
      </button>

      {isExpanded && (
        <div className="space-y-3.5 border-t border-border/60 px-3.5 pt-3.5 pb-4">
          <div className="@container">
            <div className="grid grid-cols-1 gap-2 @[480px]:grid-cols-2">
              {tpl.groups.map((group) => (
                <div
                  key={group.heading}
                  className="space-y-1.5 rounded-xl border border-border/50 bg-background/60 p-3"
                >
                  <div className="text-[11px] font-semibold text-foreground">
                    {group.heading}
                  </div>
                  <ul className="space-y-1 text-[11px] text-muted-foreground">
                    {group.cards.map((card) => (
                      <li key={card.cardId} className="truncate">
                        · {card.title}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          {isPostMortem && (
            <div className="space-y-1.5 rounded-xl border border-border/50 bg-background/50 p-3">
              <label
                htmlFor={`post-mortem-campaign-${tpl.slug}`}
                className="block text-[11px] font-medium text-foreground"
              >
                Which campaign do you want to review?
              </label>
              {campaigns && campaigns.length > 0 ? (
                <select
                  id={`post-mortem-campaign-${tpl.slug}`}
                  value={selectedCampaignRoomId ?? ""}
                  disabled={!canEdit || launchingSlug !== null}
                  onChange={(e) =>
                    onSelectCampaignRoomId?.(
                      e.target.value
                        ? (e.target.value as Id<"rooms">)
                        : undefined,
                    )
                  }
                  className="h-8 w-full cursor-pointer rounded-lg border border-border/70 bg-background px-2.5 text-xs text-foreground focus-visible:border-primary/60 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {campaigns.map((camp) => (
                    <option key={camp.roomId} value={camp.roomId}>
                      {camp.name} ({camp.status})
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-[11px] text-muted-foreground">
                  No campaigns yet — you can still start a blank post-mortem and
                  fill it in after your first launch.
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-3.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!canEdit || launchingSlug !== null}
              onClick={() =>
                void onLaunchTemplate(
                  tpl.slug,
                  isPostMortem && selectedCampaignRoomId
                    ? { campaignRoomId: selectedCampaignRoomId }
                    : undefined,
                )
              }
              className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/80 px-3.5 text-xs font-medium text-foreground hover:bg-accent"
            >
              {isLaunching ? (
                <>
                  <Spinner className="size-3.5" />
                  <span>{effectiveOpening}</span>
                </>
              ) : (
                <>
                  <ArrowRight className="size-3.5" />
                  <span>{effectiveCta}</span>
                </>
              )}
            </Button>

            {!tpl.isBuiltIn && deletableId && canEdit && (
              <ConfirmDeleteButton
                itemName={tpl.title}
                itemType="saved framework"
                variant="ghost"
                size="icon"
                ariaLabel={`Delete ${tpl.title}`}
                className="size-7 cursor-pointer rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                onConfirm={() => onDeleteTemplate(deletableId, tpl.slug)}
              >
                <Trash2 className="size-3.5" />
              </ConfirmDeleteButton>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function StrategyLauncher({
  workspaceId,
  launcherData,
  canEdit,
  scanDefaults,
  launchingSlug,
  onOpenFullPlaybook,
  onAskSnapshotReview,
  onLaunchTemplate,
  onBuildCustomCanvas,
  onOpenSession,
  onDeleteSession,
  onDeleteTemplate,
  onQuickSetupComplete,
  onOpenCampaigns,
}: StrategyLauncherProps) {
  const [homeView, setHomeView] = useState<HomeView>({ kind: "overview" });
  const [filter, setFilter] = useState<PlanFilter>("all");
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [expandedSlug, setExpandedSlug] = useState<string | null>(null);
  const [customGoalInput, setCustomGoalInput] = useState("");
  const [selectedCampaignRoomId, setSelectedCampaignRoomId] = useState<
    Id<"rooms"> | undefined
  >(undefined);
  const [dismissedSnapshotAlert, setDismissedSnapshotAlert] = useState(false);

  const campaigns = launcherData.campaigns ?? [];
  const effectiveCampaignRoomId =
    selectedCampaignRoomId &&
    campaigns.some((c) => c.roomId === selectedCampaignRoomId)
      ? selectedCampaignRoomId
      : campaigns[0]?.roomId;

  const templatesByShelf = useMemo(() => {
    const grouped: Record<StrategyShelf, StrategyLauncherTemplate[]> = {
      research: [],
      planning: [],
      reporting: [],
    };
    for (const tpl of launcherData.templates) {
      const shelf = resolveTemplateShelf(tpl);
      grouped[shelf].push(tpl);
    }
    return grouped;
  }, [launcherData.templates]);

  const filteredSessions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return launcherData.recentSessions.filter((session) => {
      if (filter === "active" && session.status !== "synced") return false;
      if (filter === "draft" && session.status !== "draft") return false;
      if (filter === "scheduled" && !isScheduledSession(session)) return false;
      if (q) {
        const stageLabel = (
          SHORT_STAGE_LABELS[session.cycleStage] ?? session.cycleStage
        ).toLowerCase();
        if (
          !session.title.toLowerCase().includes(q) &&
          !stageLabel.includes(q) &&
          !session.summary.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [launcherData.recentSessions, filter, search]);

  const pulse = useMemo(() => {
    let activeCount = 0;
    let draftCount = 0;
    for (const session of launcherData.recentSessions) {
      if (session.status === "synced") {
        activeCount += 1;
      } else if (session.status === "draft") {
        draftCount += 1;
      }
    }
    return {
      activeCount,
      draftCount,
      campaignCount: campaigns.length,
    };
  }, [launcherData.recentSessions, campaigns.length]);

  const selectedSession = useMemo(() => {
    if (homeView.kind !== "session") return null;
    return (
      launcherData.recentSessions.find((s) => s._id === homeView.sessionId) ??
      null
    );
  }, [launcherData.recentSessions, homeView]);

  const selectedSessionHighlights = useMemo(() => {
    if (!selectedSession) return { cards: [], totalCards: 0 };
    const flat: Array<{ id: string; title: string; content: string }> = [];
    for (const group of selectedSession.groups) {
      for (const card of group.cards) {
        flat.push({
          id: `${group.heading}-${card.cardId}`,
          title: card.title,
          content: card.content.trim(),
        });
      }
    }
    return {
      cards: flat.slice(0, 6),
      totalCards: flat.length,
    };
  }, [selectedSession]);

  const primaryScheduledDraft: StrategySessionDoc | undefined =
    launcherData.scheduledDrafts[0];
  const extraScheduledCount = Math.max(
    0,
    launcherData.scheduledDrafts.length - 1,
  );
  const snapshotAlignment = launcherData.snapshotAlignment;
  const showSnapshotDriftBanner = Boolean(
    snapshotAlignment?.hasUnalignedSnapshot && !dismissedSnapshotAlert,
  );

  const handleOpenShelf = (shelf: StrategyShelf) => {
    setExpandedSlug(null);
    setCustomGoalInput("");
    setHomeView({ kind: "shelf", shelf });
  };

  const handleToggleSearch = () => {
    if (searchOpen) {
      setSearch("");
      setSearchOpen(false);
    } else {
      setSearchOpen(true);
      window.requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  };

  const handleSubmitShelfCustomPlan = (
    e: React.FormEvent,
    shelf: StrategyShelf,
  ) => {
    e.preventDefault();
    const clean = customGoalInput.trim();
    if (!clean) return;
    onBuildCustomCanvas(`${SHELF_META[shelf].customPromptPrefix}: "${clean}"`);
    setCustomGoalInput("");
  };

  const handleDeleteSession = async (sessionId: Id<"strategySessions">) => {
    await onDeleteSession(sessionId);
    setHomeView((prev) =>
      prev.kind === "session" && prev.sessionId === sessionId
        ? { kind: "overview" }
        : prev,
    );
  };

  const handleDeleteTemplate = async (
    templateId: Id<"strategyTemplates">,
    slug: string,
  ) => {
    await onDeleteTemplate(templateId);
    setExpandedSlug((prev) => (prev === slug ? null : prev));
  };

  return (
    <div className="@container h-full min-h-0 overflow-hidden">
      <div className="flex h-full min-h-0 flex-col @[480px]:flex-row">
        {/* LEFT COLUMN — Shaded Navigation, 3 Shelves & Saved Plans */}
        <aside
          aria-label="Strategy Room navigation"
          className="flex max-h-72 w-full shrink-0 flex-col gap-3 overflow-y-auto border-b bg-muted/15 p-3 @[480px]:max-h-none @[480px]:w-[308px] @[680px]:w-[336px] @[880px]:w-[352px] @[480px]:border-r @[480px]:border-b-0"
        >
          {/* Top card: Quick Setup & Overview */}
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => setHomeView({ kind: "overview" })}
              className={cn(
                "flex w-full min-w-0 cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                homeView.kind === "overview"
                  ? "border-primary/50 bg-primary/10 text-foreground shadow-[inset_2.5px_0_0_var(--primary)] ring-1 ring-primary/15"
                  : "border-border/40 bg-card/50 text-foreground/90 hover:bg-accent/50",
              )}
            >
              <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-primary">
                <Sparkles className="size-3.5" />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="truncate text-xs font-semibold text-foreground">
                  Quick Setup &amp; Overview
                </div>
                <p className="truncate text-[11px] text-muted-foreground">
                  15-min AI setup &amp; pulse
                </p>
              </div>
            </button>
          </div>

          {/* 3 Modern Shelves: Research · Planning · Reporting */}
          <div className="space-y-1.5 border-t border-border/60 pt-2.5">
            {SHELF_ORDER.map((shelf) => {
              const meta = SHELF_META[shelf];
              const Icon = meta.icon;
              const isSelected =
                homeView.kind === "shelf" && homeView.shelf === shelf;

              return (
                <button
                  key={shelf}
                  type="button"
                  onClick={() => handleOpenShelf(shelf)}
                  className={cn(
                    "flex w-full min-w-0 cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    isSelected
                      ? "border-primary/50 bg-primary/10 text-foreground shadow-[inset_2.5px_0_0_var(--primary)] ring-1 ring-primary/15"
                      : "border-border/40 bg-card/50 text-foreground/90 hover:bg-accent/50",
                  )}
                >
                  <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-primary">
                    <Icon className="size-3.5" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="truncate text-xs font-semibold text-foreground">
                      {meta.label}
                    </div>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {meta.railSubtitle}
                    </p>
                  </div>
                </button>
              );
            })}

            {/* Quiet Brand Memory link (no guilt counter) */}
            <button
              type="button"
              onClick={onOpenFullPlaybook}
              title="Open your Brand Memory — kept updated automatically by GIA."
              className="flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border border-transparent px-2.5 py-2 text-left text-foreground/85 transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <div className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-background/60 text-muted-foreground">
                <BookOpen className="size-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-medium text-foreground/90">
                  Brand Memory
                </div>
                <p className="truncate text-[11px] text-muted-foreground">
                  Auto-updated by GIA
                </p>
              </div>
            </button>
          </div>

          {/* Your Plans List */}
          <div className="space-y-2 border-t border-border/60 pt-2.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-[11px] font-semibold text-muted-foreground">
                  Your Plans
                </span>
                <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground tabular-nums">
                  {filteredSessions.length}
                </span>
              </div>
              <button
                type="button"
                onClick={handleToggleSearch}
                aria-label={searchOpen ? "Close search" : "Search plans"}
                title={searchOpen ? "Close search" : "Search plans"}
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
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Find plan…"
                aria-label="Search plans"
                className="h-7 rounded-lg bg-background text-xs"
              />
            )}

            {/* Compact 4-word filter strip */}
            <div className="flex items-center gap-1 px-0.5">
              {(
                [
                  { key: "all", label: "All" },
                  { key: "active", label: "Active" },
                  { key: "draft", label: "Draft" },
                  { key: "scheduled", label: "Scheduled" },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setFilter(item.key)}
                  className={cn(
                    "h-6 flex-1 cursor-pointer rounded-md px-1 text-[11px] transition-colors",
                    filter === item.key
                      ? "bg-card font-semibold text-foreground shadow-[inset_0_0_0_1px_var(--border)]"
                      : "text-muted-foreground hover:bg-accent/40 hover:text-foreground",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {filteredSessions.length === 0 ? (
              <p className="px-2 py-4 text-center text-[11px] text-muted-foreground">
                {launcherData.recentSessions.length === 0
                  ? "No plans yet."
                  : "No plans match."}
              </p>
            ) : (
              <div className="space-y-1.5">
                {filteredSessions.map((session) => {
                  const progress = computeSessionProgress(session.groups);
                  const isActive = session.status === "synced";
                  const scheduled = isScheduledSession(session);
                  const statusDot = isActive
                    ? "bg-emerald-500"
                    : scheduled || progress.filled > 0
                      ? "bg-amber-500"
                      : "bg-muted-foreground/45";
                  const statusLabel = isActive
                    ? "Active"
                    : scheduled
                      ? "Scheduled"
                      : "Draft";
                  const isSelected =
                    homeView.kind === "session" &&
                    homeView.sessionId === session._id;
                  const stageWord =
                    SHORT_STAGE_LABELS[session.cycleStage] ?? "Plan";

                  return (
                    <div
                      key={session._id}
                      role="button"
                      tabIndex={0}
                      onClick={() =>
                        setHomeView({ kind: "session", sessionId: session._id })
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setHomeView({
                            kind: "session",
                            sessionId: session._id,
                          });
                        }
                      }}
                      className={cn(
                        "group flex w-full min-w-0 cursor-pointer items-start gap-2 rounded-xl border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                        isSelected
                          ? "border-primary/50 bg-primary/10 text-foreground shadow-[inset_2.5px_0_0_var(--primary)] ring-1 ring-primary/15"
                          : "border-border/40 bg-card/50 hover:bg-accent/50",
                      )}
                    >
                      <span
                        className={cn(
                          "mt-1.5 size-2 shrink-0 rounded-full",
                          statusDot,
                        )}
                        title={statusLabel}
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="truncate text-xs font-semibold text-foreground">
                          {session.title}
                        </div>
                        <p className="truncate text-[11px] text-muted-foreground tabular-nums">
                          {statusLabel} · {stageWord}
                        </p>
                      </div>
                      {canEdit && (
                        <div
                          className="shrink-0 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <ConfirmDeleteButton
                            itemName={session.title}
                            itemType="strategy plan"
                            onConfirm={() => handleDeleteSession(session._id)}
                            variant="ghost"
                            size="icon"
                            className="size-6 cursor-pointer text-muted-foreground hover:text-destructive"
                            ariaLabel={`Delete ${session.title}`}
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

        {/* RIGHT COLUMN — Calm Dark Open Canvas */}
        <main className="min-w-0 flex-1 overflow-y-auto bg-background p-5 sm:p-8">
          {homeView.kind === "session" && selectedSession ? (
            /* C. PLAN PREVIEW (before opening editor) */
            (() => {
              const progress = computeSessionProgress(selectedSession.groups);
              const isActive = selectedSession.status === "synced";
              const review = isReviewSession(selectedSession);
              const relativeTime = formatShortRelativeTime(
                selectedSession.updatedAt ?? selectedSession.createdAt,
              );
              const scheduleKey = selectedSession.schedule ?? "manual";
              const stageWord =
                SHORT_STAGE_LABELS[selectedSession.cycleStage] ?? "Plan";

              return (
                <div className="mx-auto max-w-2xl space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-4">
                    <div className="flex min-w-0 flex-1 items-start gap-3.5">
                      <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/60 text-primary">
                        {review ? (
                          <CalendarClock className="size-5" />
                        ) : (
                          <MapIcon className="size-5" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <h1 className="truncate text-xl font-semibold tracking-tight text-foreground">
                          {selectedSession.title}
                        </h1>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <span>{stageWord}</span>
                          {relativeTime && (
                            <>
                              <span>·</span>
                              <span>{relativeTime}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border/70 bg-card/60 px-3 text-xs">
                        <span
                          className={cn(
                            "size-2 rounded-full",
                            isActive
                              ? "bg-emerald-500"
                              : isScheduledSession(selectedSession) ||
                                  progress.filled > 0
                                ? "bg-amber-500"
                                : "bg-muted-foreground/45",
                          )}
                        />
                        <span>{isActive ? "Active" : "Draft"}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenSession(selectedSession._id)}
                        title="Open plan editor"
                        aria-label="Open plan editor"
                        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-primary/50 bg-primary/10 px-3 text-xs font-medium text-primary transition-colors hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        <span>Edit</span>
                        <ArrowUpRight className="size-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Compact 4-stat pulse */}
                  <div className="@container">
                    <div className="grid grid-cols-2 gap-2.5 @[460px]:grid-cols-4">
                      <div className="rounded-xl border border-border/60 bg-card/40 p-3.5">
                        <div className="text-xl font-semibold text-foreground tabular-nums">
                          {progress.filled}/{progress.total}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Filled cards
                        </div>
                      </div>
                      <div className="rounded-xl border border-border/60 bg-card/40 p-3.5">
                        <div className="text-xl font-semibold text-foreground tabular-nums">
                          {selectedSession.groups.length}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Sections
                        </div>
                      </div>
                      <div className="rounded-xl border border-border/60 bg-card/40 p-3.5">
                        <div className="text-xl font-semibold text-foreground">
                          {SCHEDULE_LABELS[scheduleKey]}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Cadence
                        </div>
                      </div>
                      <div className="rounded-xl border border-border/60 bg-card/40 p-3.5">
                        <div
                          className={cn(
                            "text-xl font-semibold",
                            isActive ? "text-primary" : "text-foreground",
                          )}
                        >
                          {isActive ? "Active" : "Draft"}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Status
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Calm horizontal divider rows for key card highlights */}
                  <div className="@container space-y-1">
                    <div className="divide-y divide-border/60 text-xs">
                      {selectedSessionHighlights.cards.map((card) => (
                        <div
                          key={card.id}
                          className="grid grid-cols-1 gap-1.5 py-3.5 @[420px]:grid-cols-[180px_1fr] @[420px]:gap-4"
                        >
                          <span className="font-medium text-muted-foreground">
                            {card.title}
                          </span>
                          {card.content ? (
                            <p className="line-clamp-2 leading-relaxed text-foreground/90">
                              {card.content}
                            </p>
                          ) : (
                            <p className="text-muted-foreground/70 italic">
                              Not written yet
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                    {selectedSessionHighlights.totalCards >
                      selectedSessionHighlights.cards.length && (
                      <p className="pt-1 text-[11px] text-muted-foreground">
                        Showing first {selectedSessionHighlights.cards.length}{" "}
                        of {selectedSessionHighlights.totalCards} cards.
                      </p>
                    )}
                  </div>

                  {/* Footer calm action */}
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onOpenSession(selectedSession._id)}
                      className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/60 text-xs font-medium text-foreground hover:bg-accent"
                    >
                      <span>Open Plan Editor</span>
                      <ArrowUpRight className="size-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })()
          ) : homeView.kind === "shelf" ? (
            /* B. MODERN SHELF VIEW (Research · Planning · Reporting) */
            (() => {
              const shelf = homeView.shelf;
              const meta = SHELF_META[shelf];
              const Icon = meta.icon;
              const shelfTemplates = templatesByShelf[shelf];

              return (
                <div className="mx-auto max-w-2xl space-y-6">
                  <div className="flex items-start gap-3.5 border-b border-border/60 pb-4">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/60 text-primary">
                      <Icon className="size-5" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h1 className="text-xl font-semibold tracking-tight text-foreground">
                        {meta.heading}
                      </h1>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {meta.description}
                      </p>
                    </div>
                  </div>

                  {shelfTemplates.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-border/70 bg-card/30 px-4 py-8 text-center text-xs text-muted-foreground">
                      No ready-made templates on this shelf yet. Describe what
                      you need below and GIA will draft one for you.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {shelfTemplates.map((tpl) => (
                        <StrategyFrameworkAccordionItem
                          key={tpl.templateId ?? tpl._id ?? tpl.slug}
                          tpl={tpl}
                          isExpanded={expandedSlug === tpl.slug}
                          canEdit={canEdit}
                          launchingSlug={launchingSlug}
                          ctaLabel={meta.ctaLabel}
                          openingLabel={meta.openingLabel}
                          campaigns={campaigns}
                          selectedCampaignRoomId={effectiveCampaignRoomId}
                          onSelectCampaignRoomId={setSelectedCampaignRoomId}
                          onToggle={() =>
                            setExpandedSlug((prev) =>
                              prev === tpl.slug ? null : tpl.slug,
                            )
                          }
                          onLaunchTemplate={onLaunchTemplate}
                          onDeleteTemplate={handleDeleteTemplate}
                        />
                      ))}
                    </div>
                  )}

                  {/* Slim Custom Plan with GIA input row */}
                  <form
                    onSubmit={(e) => handleSubmitShelfCustomPlan(e, shelf)}
                    className="flex items-center gap-2 border-t border-border/60 pt-4"
                  >
                    <Input
                      value={customGoalInput}
                      onChange={(e) => setCustomGoalInput(e.target.value)}
                      disabled={!canEdit}
                      placeholder={meta.customPlaceholder}
                      aria-label={`Build a custom ${meta.label} plan with GIA`}
                      className="h-9 min-w-0 flex-1 rounded-xl border-border/70 bg-card/40 text-xs focus-visible:border-primary/60"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      variant="outline"
                      disabled={!canEdit || customGoalInput.trim().length === 0}
                      className="h-9 shrink-0 cursor-pointer gap-1.5 rounded-xl border-border/80 bg-card/60 px-3.5 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-45"
                    >
                      <Sparkles className="size-3.5 text-primary" />
                      <span>Build with GIA</span>
                    </Button>
                  </form>
                </div>
              );
            })()
          ) : (
            /* A. QUICK SETUP & OVERVIEW (Default) */
            <div className="mx-auto max-w-2xl space-y-6">
              {/* Calm Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-5">
                <div className="flex min-w-0 flex-1 items-start gap-3.5">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/60 text-primary">
                    <Sparkles className="size-5" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <h1 className="text-xl font-semibold tracking-tight text-foreground">
                      Strategy Room
                    </h1>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Let GIA draft your Brand Memory and 90-Day Plan in 15
                      minutes, or jump straight into Research, Planning, or
                      Reporting.
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full border border-border/70 bg-card/60 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                  {CUSTOMER_FOCUS_LABELS[launcherData.customerType]}
                </span>
              </div>

              {/* Conditional Snapshot Alignment Notice */}
              {showSnapshotDriftBanner && snapshotAlignment && (
                <div
                  role="status"
                  className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border/70 bg-card/50 px-4 py-3 text-xs shadow-[inset_2.5px_0_0_#f59e0b]"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" />
                    <div className="min-w-0 space-y-1">
                      <p className="font-medium text-foreground">
                        Your brand snapshot has{" "}
                        {snapshotAlignment.totalConflicts}{" "}
                        {snapshotAlignment.totalConflicts === 1
                          ? "detail"
                          : "details"}{" "}
                        that conflict with your live Settings (
                        {CUSTOMER_FOCUS_LABELS[launcherData.customerType]})
                      </p>
                      <p className="text-[11px] leading-snug text-muted-foreground">
                        {snapshotAlignment.sampleConflicts
                          .slice(0, 2)
                          .map(
                            (c) =>
                              `${c.sectionTitle ?? "Snapshot"}: ${c.message}`,
                          )
                          .join(" · ")}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {onAskSnapshotReview && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={onAskSnapshotReview}
                        className="h-7 cursor-pointer gap-1 border-border/80 bg-card/60 px-2.5 text-xs text-foreground hover:bg-accent"
                      >
                        <Sparkles className="size-3 text-primary" />
                        <span>Review with AI</span>
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label="Dismiss snapshot alignment notice"
                      onClick={() => setDismissedSnapshotAlert(true)}
                      className="size-7 cursor-pointer text-muted-foreground hover:text-foreground"
                    >
                      <X className="size-3.5" />
                    </Button>
                  </div>
                </div>
              )}

              {/* Conditional Scheduled Review Ready Alert */}
              {primaryScheduledDraft && (
                <section
                  aria-label="Scheduled review ready"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-card/50 px-4 py-3.5 shadow-[inset_2.5px_0_0_#f59e0b]"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                        <span className="size-2 rounded-full bg-amber-500" />
                        <span>Scheduled Review Ready</span>
                      </span>
                      {primaryScheduledDraft.schedule && (
                        <span className="text-[11px] text-muted-foreground">
                          · {SCHEDULE_LABELS[primaryScheduledDraft.schedule]}{" "}
                          Cadence
                        </span>
                      )}
                      {formatShortRelativeTime(
                        primaryScheduledDraft.createdAt,
                      ) && (
                        <span className="text-[11px] text-muted-foreground">
                          · Prepared{" "}
                          {formatShortRelativeTime(
                            primaryScheduledDraft.createdAt,
                          )}
                        </span>
                      )}
                      {extraScheduledCount > 0 && (
                        <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                          +{extraScheduledCount} more
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      <span className="font-medium text-foreground/90">
                        {primaryScheduledDraft.title}
                      </span>
                      {primaryScheduledDraft.summary
                        ? ` — ${primaryScheduledDraft.summary}`
                        : ""}
                    </p>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onOpenSession(primaryScheduledDraft._id)}
                    className="h-8 shrink-0 cursor-pointer border-border/80 bg-card/60 text-xs text-foreground hover:bg-accent"
                  >
                    Review Draft
                  </Button>
                </section>
              )}

              {/* Embedded 15-Minute Agent Quick Setup */}
              <StrategyQuickSetup
                workspaceId={workspaceId}
                canEdit={canEdit}
                defaultCustomerType={launcherData.customerType}
                scanDefaults={scanDefaults}
                onQuickSetupComplete={onQuickSetupComplete}
                onOpenCampaigns={
                  onOpenCampaigns ? () => onOpenCampaigns() : undefined
                }
                onOpenPlanningShelf={() => handleOpenShelf("planning")}
              />

              {/* Compact 3-number live pulse */}
              <div className="@container">
                <div className="grid grid-cols-1 gap-3 @[420px]:grid-cols-3">
                  <div className="rounded-xl border border-border/60 bg-card/40 p-3.5">
                    <div className="text-xl font-semibold text-foreground tabular-nums">
                      {pulse.activeCount}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Active in Vault
                    </div>
                  </div>
                  <div className="rounded-xl border border-border/60 bg-card/40 p-3.5">
                    <div className="text-xl font-semibold text-foreground tabular-nums">
                      {pulse.draftCount}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Draft plans
                    </div>
                  </div>
                  <div className="rounded-xl border border-border/60 bg-card/40 p-3.5">
                    <div className="text-xl font-semibold text-foreground tabular-nums">
                      {pulse.campaignCount}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Campaigns
                    </div>
                  </div>
                </div>
              </div>

              {/* Calm quick links */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleOpenShelf("research")}
                  className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/60 text-xs font-medium text-foreground hover:bg-accent"
                >
                  <SearchCheck className="size-3.5 text-primary" />
                  <span>Start Research</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleOpenShelf("planning")}
                  className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/60 text-xs font-medium text-foreground hover:bg-accent"
                >
                  <MapIcon className="size-3.5 text-primary" />
                  <span>Start Planning</span>
                </Button>
                {onOpenCampaigns && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onOpenCampaigns()}
                    className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/60 text-xs font-medium text-foreground hover:bg-accent"
                  >
                    <span>Open Campaigns</span>
                    <ArrowRight className="size-3.5" />
                  </Button>
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
