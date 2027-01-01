import { useState } from "react";
import {
  ArrowRight,
  Clock,
  Compass,
  FileText,
  Images,
  LayoutTemplate,
  Megaphone,
  Presentation,
  Sparkles,
  Trash2,
  Video,
} from "lucide-react";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  BRIEF_FORMAT_LABELS,
  type MarketingBriefType,
} from "@/convex/lib/brief_templates.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { cn } from "@/lib/utils.ts";
import {
  CUSTOMER_FOCUS_LABELS,
  formatShortRelativeTime,
  type BriefLauncherData,
  type BriefLauncherTemplate,
} from "./brief-types.ts";

const QUICK_TRY_PROMPTS = [
  {
    label: "Launch page for our main offer",
    goal: "Create a crisp Landing Page brief for our main offer — headline, buyer problem, offer flow, proof placeholders, and clear call to action.",
  },
  {
    label: "4 Instagram carousel posts",
    goal: "Draft a Social Posts brief for 4 Instagram carousel posts — scroll-stopping hooks, slide-by-slide beats, captions, and visual cues.",
  },
  {
    label: "Promo WhatsApp broadcast",
    goal: "Build a Campaign / Broadcast brief for a short promo WhatsApp sequence — teaser, main offer message, reminder, and reply CTA.",
  },
] as const;

const BRIEF_FORMAT_ICONS: Readonly<Record<MarketingBriefType, typeof LayoutTemplate>> = {
  landing_page: LayoutTemplate,
  pitch_deck: Presentation,
  social_posts: Images,
  blog_article: FileText,
  youtube_script: Video,
  campaign_broadcast: Megaphone,
  custom: Sparkles,
};

export type BriefLauncherProps = {
  launcherData: BriefLauncherData;
  canEdit: boolean;
  launchingSlug: string | null;
  onOpenStrategyRoom: () => void;
  onLaunchTemplate: (templateSlug: string) => Promise<void>;
  onBuildCustomBrief: (goal: string) => void;
  onOpenBrief: (briefId: Id<"marketingBriefs">) => void;
  onDeleteBrief: (briefId: Id<"marketingBriefs">) => Promise<void>;
  onDeleteTemplate: (templateId: Id<"briefTemplates">) => Promise<void>;
};

function BriefTemplateCard({
  tpl,
  canEdit,
  launchingSlug,
  onLaunchTemplate,
  onDeleteTemplate,
}: {
  tpl: BriefLauncherTemplate;
  canEdit: boolean;
  launchingSlug: string | null;
  onLaunchTemplate: (templateSlug: string) => Promise<void>;
  onDeleteTemplate: (templateId: Id<"briefTemplates">) => Promise<void>;
}) {
  const isLaunching = launchingSlug === tpl.slug;
  const Icon = BRIEF_FORMAT_ICONS[tpl.briefType] ?? FileText;
  const deletableId = tpl.templateId;
  const showSpeedPill =
    Boolean(tpl.speedLabel) &&
    !(tpl.recommendedStart && tpl.speedLabel.toLowerCase() === "start here") &&
    tpl.isBuiltIn;

  return (
    <div
      className={cn(
        "group relative flex flex-col justify-between rounded-xl border border-border/80 bg-card transition-colors hover:border-primary/60",
        tpl.recommendedStart && "shadow-[inset_2.5px_0_0_var(--primary)]",
      )}
    >
      {!tpl.isBuiltIn && deletableId && canEdit && (
        <div className="absolute top-3 right-3 z-10 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
          <ConfirmDeleteButton
            itemName={tpl.title}
            itemType="saved brief format"
            size="icon"
            className="size-7 cursor-pointer rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            onConfirm={() => onDeleteTemplate(deletableId)}
          >
            <Trash2 className="size-3.5" />
          </ConfirmDeleteButton>
        </div>
      )}

      <button
        type="button"
        disabled={!canEdit || launchingSlug !== null}
        onClick={() => void onLaunchTemplate(tpl.slug)}
        className="flex h-full w-full cursor-pointer flex-col justify-between gap-3 rounded-xl p-4 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-70"
      >
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5 pr-6 text-[11px]">
            <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-foreground/[0.04] text-muted-foreground transition-colors group-hover:bg-primary/10 group-hover:text-primary">
              <Icon className="size-3.5" />
            </span>
            {tpl.recommendedStart && (
              <span className="rounded-full bg-primary/12 px-2 py-0.5 font-medium text-primary">
                Start here
              </span>
            )}
            {showSpeedPill && (
              <span className="rounded-full border border-border/70 bg-background px-2 py-0.5 text-muted-foreground">
                {tpl.speedLabel}
              </span>
            )}
            {!tpl.isBuiltIn && (
              <>
                <span className="rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">
                  Saved
                </span>
                <span className="rounded-full border border-border/70 bg-background px-2 py-0.5 text-muted-foreground">
                  {BRIEF_FORMAT_LABELS[tpl.briefType]}
                </span>
              </>
            )}
          </div>

          <div className="space-y-1">
            <h3 className="text-sm font-semibold tracking-tight text-foreground">
              {tpl.title}
            </h3>
            <p className="text-xs leading-snug text-muted-foreground">
              {tpl.summary}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-border/50 pt-2.5 text-xs font-medium text-primary">
          <span className="inline-flex items-center gap-1.5">
            {isLaunching ? (
              <>
                <Spinner className="size-3" />
                <span>Opening brief…</span>
              </>
            ) : (
              <>
                <span>Start Brief</span>
                <ArrowRight className="size-3" />
              </>
            )}
          </span>
        </div>
      </button>
    </div>
  );
}

export function BriefLauncher({
  launcherData,
  canEdit,
  launchingSlug,
  onOpenStrategyRoom,
  onLaunchTemplate,
  onBuildCustomBrief,
  onOpenBrief,
  onDeleteBrief,
  onDeleteTemplate,
}: BriefLauncherProps) {
  const [goalInput, setGoalInput] = useState("");

  const handleSubmitCustomGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = goalInput.trim();
    if (!clean) return;
    onBuildCustomBrief(clean);
    setGoalInput("");
  };

  const { stats, hasPlaybookContext } = launcherData;
  const statusLabel =
    stats.readyCount > 0
      ? `Briefs · ${stats.readyCount} ready`
      : `Briefs · ${stats.totalBriefs} total`;
  const statusDotClass =
    stats.readyCount > 0 ? "bg-emerald-500" : "bg-muted-foreground/45";
  const statusTooltip = hasPlaybookContext
    ? "New briefs automatically pre-fill matching cards from your Marketing Playbook and Brand Kit."
    : "Start any brief format below — briefs stay cleanly inside Marketing as creative hand-off drafts.";

  return (
    <div className="@container flex h-full flex-col overflow-hidden bg-background">
      {/* Calm Single-Row Top Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border/60 px-4 md:px-6">
        <div
          className="inline-flex min-w-0 items-center gap-2 truncate py-1 text-xs font-medium text-muted-foreground"
          title={statusTooltip}
        >
          <span className={cn("size-1.5 shrink-0 rounded-full", statusDotClass)} />
          <span className="truncate whitespace-nowrap tabular-nums">
            {statusLabel}
          </span>
        </div>

        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={onOpenStrategyRoom}
          className="h-8 shrink-0 cursor-pointer gap-1.5 rounded-lg px-2.5 text-xs whitespace-nowrap text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
        >
          <Compass className="size-3.5" />
          <span>Strategy Room</span>
          <ArrowRight className="size-3" />
        </Button>
      </header>

      {/* Scrollable Briefs Home */}
      <div className="flex-1 overflow-auto p-4 md:p-6">
        <div className="mx-auto max-w-5xl space-y-6">
          {/* Hero: Custom Brief Builder */}
          <section className="space-y-3.5 rounded-2xl border border-border/80 bg-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                <h1 className="font-serif text-xl font-semibold tracking-tight text-foreground">
                  What brief would you like to create today?
                </h1>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Pick a ready-to-use brief format below to open it right away —
                  or describe what you need and GIA will build a
                  tailored brief layout.
                </p>
              </div>

              <span className="shrink-0 rounded-full border border-border/70 bg-background px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                {CUSTOMER_FOCUS_LABELS[launcherData.customerType]}
              </span>
            </div>

            <form
              onSubmit={handleSubmitCustomGoal}
              className="flex flex-wrap items-center gap-2 pt-0.5"
            >
              <Input
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                disabled={!canEdit}
                placeholder="e.g. Launch page for our weekend coffee subscription..."
                aria-label="Describe the brief you want to build"
                className="h-9 min-w-[220px] flex-1 rounded-xl border-border/80 bg-background text-xs focus-visible:border-primary/60"
              />
              <Button
                type="submit"
                size="sm"
                disabled={!canEdit || goalInput.trim().length === 0}
                className="h-9 cursor-pointer gap-1.5 rounded-xl px-3.5 text-xs"
              >
                <Sparkles className="size-3.5" />
                <span>Build Brief</span>
              </Button>
            </form>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-[11px] text-muted-foreground">Try:</span>
              {QUICK_TRY_PROMPTS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => onBuildCustomBrief(chip.goal)}
                  className="cursor-pointer rounded-full border border-border/70 bg-background px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60"
                >
                  &ldquo;{chip.label}&rdquo;
                </button>
              ))}
            </div>
          </section>

          {/* Single 3-Column Grid: All 6 Brief Formats + Saved Templates */}
          <section className="space-y-3" aria-label="Brief Formats">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5">
                <LayoutTemplate className="size-3.5 text-primary/80" />
                <h2 className="text-sm font-semibold tracking-tight text-foreground">
                  Brief Formats
                </h2>
              </div>
              <p className="text-xs text-muted-foreground">
                Open a structured creative hand-off brief in one click
                {hasPlaybookContext
                  ? " — key cards pre-fill automatically from your Marketing Playbook."
                  : " — edit inline or ask AI to polish any section."}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {launcherData.templates.map((tpl) => (
                <BriefTemplateCard
                  key={tpl.templateId ?? tpl.slug}
                  tpl={tpl}
                  canEdit={canEdit}
                  launchingSlug={launchingSlug}
                  onLaunchTemplate={onLaunchTemplate}
                  onDeleteTemplate={onDeleteTemplate}
                />
              ))}
            </div>
          </section>

          {/* Quiet Recent Briefs List */}
          {launcherData.recentBriefs.length > 0 && (
            <section className="space-y-2.5" aria-label="Recent Briefs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold tracking-tight text-foreground">
                  Recent Briefs
                </h2>
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {launcherData.stats.totalBriefs}{" "}
                  {launcherData.stats.totalBriefs === 1 ? "brief" : "briefs"}
                </span>
              </div>

              <div className="divide-y divide-border/60 rounded-xl border border-border/80 bg-card">
                {launcherData.recentBriefs.map((brief) => {
                  const isReady = brief.status === "ready_for_creative";
                  const isSent = brief.status === "sent";
                  const hasFilled = brief.progress.filled > 0;
                  const dotClass = isReady
                    ? "bg-emerald-500"
                    : isSent
                      ? "bg-primary"
                      : hasFilled
                        ? "bg-amber-500"
                        : "border-[1.5px] border-muted-foreground/45 bg-transparent";
                  const statusText = isReady
                    ? "Ready for Creative"
                    : isSent
                      ? "Sent"
                      : "Draft";
                  const relativeTime = formatShortRelativeTime(
                    brief.updatedAt ?? brief.createdAt,
                  );

                  return (
                    <div
                      key={brief._id}
                      className="group flex items-center justify-between gap-2 px-3.5 py-2.5 transition-colors hover:bg-foreground/[0.03]"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenBrief(brief._id)}
                        className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 rounded-lg text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-xs font-medium text-foreground">
                              {brief.title}
                            </span>
                            {brief.sourceKind === "ai_custom" && (
                              <span className="shrink-0 rounded-full bg-primary/10 px-1.5 py-0 text-[10px] font-medium text-primary">
                                Custom Brief
                              </span>
                            )}
                            {brief.sourceKind === "strategy_handoff" && (
                              <span className="shrink-0 rounded-full border border-border/70 bg-background px-1.5 py-0 text-[10px] font-medium text-muted-foreground">
                                From Strategy
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                            <span>{BRIEF_FORMAT_LABELS[brief.briefType]}</span>
                            {relativeTime && (
                              <>
                                <span>·</span>
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="size-3" />
                                  <span>{relativeTime}</span>
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <span
                          className={cn(
                            "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium tabular-nums",
                            isReady
                              ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                              : isSent
                                ? "bg-primary/10 text-primary"
                                : hasFilled
                                  ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                                  : "bg-muted text-muted-foreground",
                          )}
                        >
                          <span className={cn("size-1.5 rounded-full", dotClass)} />
                          <span>
                            {statusText} · {brief.progress.filled}/
                            {brief.progress.total} filled
                          </span>
                        </span>
                      </button>

                      {canEdit && (
                        <div className="shrink-0 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
                          <ConfirmDeleteButton
                            itemName={brief.title}
                            itemType="brief"
                            size="icon"
                            className="size-7 cursor-pointer rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                            onConfirm={() => onDeleteBrief(brief._id)}
                          >
                            <Trash2 className="size-3.5" />
                          </ConfirmDeleteButton>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
