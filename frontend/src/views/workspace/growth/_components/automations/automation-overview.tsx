import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Bot,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  LayoutGrid,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { cn } from "@/lib/utils.ts";
import { formatRelativeTime } from "../crm-shared-helpers.ts";
import { CALM_INK_BTN_CLASS } from "../crm-shared-ui.tsx";
import {
  AUTOMATION_TEMPLATES,
  formatTriggerSummary,
  type AutomationStarterTemplate,
  type CrmAutomationDoc,
  type CrmAutomationPendingApproval,
  type CrmAutomationRunDoc,
} from "../automation-studio-types.ts";
import { RunHistorySection, RunStatusBadge } from "./automation-run-history.tsx";

type StatusFilter = "all" | "active" | "paused";

const GIA_USE_CASE_PILLS = [
  {
    label: "Daily morning sales summary",
    prompt:
      "Create a daily 9 AM automation that summarizes hot leads, stalled deals, and today's follow-up priorities.",
  },
  {
    label: "Follow up quiet leads after 24h",
    prompt:
      "Create an automation that drafts a polite WhatsApp follow-up whenever a lead has had no reply for 24 hours, asking for my approval before sending.",
  },
  {
    label: "Draft a quote on hot stage",
    prompt:
      "Create an automation that prepares a quotation draft for my approval whenever a lead moves into a hot stage or asks for pricing.",
  },
] as const;

export interface AutomationOverviewProps {
  automations: CrmAutomationDoc[] | undefined;
  runs: CrmAutomationRunDoc[] | undefined;
  totalPendingApprovalCount?: number | undefined;
  selectedAutomationId: string | null;
  onSelectAutomationId: (id: string | null) => void;
  agentNameMap: Map<string, string>;
  stageNameMap: Map<string, string>;
  runFilterId: string;
  onRunFilterChange: (id: string) => void;
  busyToggleId: string | null;
  busyRunId: string | null;
  busyApprovalKey: string | null;
  onCreateBlank: () => void;
  onSelectTemplate: (tpl: AutomationStarterTemplate) => void;
  onAskGia: (prompt?: string) => void;
  onEdit: (doc: CrmAutomationDoc) => void;
  onToggle: (doc: CrmAutomationDoc, enabled: boolean) => Promise<void>;
  onDelete: (doc: CrmAutomationDoc) => Promise<void>;
  onRunNow: (doc: CrmAutomationDoc) => Promise<void>;
  onResolveApproval: (
    runId: string,
    approval: CrmAutomationPendingApproval,
    decision: "approved" | "dismissed",
  ) => Promise<void>;
  onOpenApprovals: () => void;
  canDedupe: boolean;
  deduping: boolean;
  onDedupePendingRuns: () => Promise<void>;
}

export function AutomationOverview({
  automations,
  runs,
  totalPendingApprovalCount,
  selectedAutomationId,
  onSelectAutomationId,
  agentNameMap,
  stageNameMap,
  runFilterId,
  onRunFilterChange,
  busyToggleId,
  busyRunId,
  busyApprovalKey,
  onCreateBlank,
  onSelectTemplate,
  onAskGia,
  onEdit,
  onToggle,
  onDelete,
  onRunNow,
  onResolveApproval,
  onOpenApprovals,
  canDedupe,
  deduping,
  onDedupePendingRuns,
}: AutomationOverviewProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [giaDraftPrompt, setGiaDraftPrompt] = useState("");
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (searchOpen) {
      searchInputRef.current?.focus();
    }
  }, [searchOpen]);

  useEffect(() => {
    if (
      automations !== undefined &&
      selectedAutomationId !== null &&
      !automations.some((a) => a._id === selectedAutomationId)
    ) {
      onSelectAutomationId(null);
    }
  }, [automations, selectedAutomationId, onSelectAutomationId]);

  const selectedAutomation = useMemo(() => {
    if (!selectedAutomationId || !automations) return null;
    return automations.find((a) => a._id === selectedAutomationId) ?? null;
  }, [automations, selectedAutomationId]);

  const activeCount = useMemo(
    () => (automations ?? []).filter((a) => a.enabled).length,
    [automations],
  );

  const visiblePendingApprovalCount = useMemo(() => {
    let count = 0;
    for (const run of runs ?? []) {
      for (const approval of run.pendingApprovals ?? []) {
        if (approval.status === "pending") count += 1;
      }
    }
    return count;
  }, [runs]);

  const overallPendingCount =
    totalPendingApprovalCount !== undefined
      ? totalPendingApprovalCount
      : runs === undefined
        ? undefined
        : visiblePendingApprovalCount;

  const filteredAutomations = useMemo(() => {
    if (!automations) return [];
    const q = searchQuery.trim().toLowerCase();
    return automations.filter((doc) => {
      if (statusFilter === "active" && !doc.enabled) return false;
      if (statusFilter === "paused" && doc.enabled) return false;
      if (!q) return true;
      const triggerText = formatTriggerSummary(doc, stageNameMap).toLowerCase();
      const agentText = doc.agentId
        ? (agentNameMap.get(doc.agentId) ?? "").toLowerCase()
        : "";
      return (
        doc.name.toLowerCase().includes(q) ||
        triggerText.includes(q) ||
        agentText.includes(q)
      );
    });
  }, [automations, statusFilter, searchQuery, stageNameMap, agentNameMap]);

  const handleToggleSearch = () => {
    setSearchOpen((prev) => {
      if (prev) {
        setSearchQuery("");
      }
      return !prev;
    });
  };

  const handleAskGiaSubmit = () => {
    const trimmed = giaDraftPrompt.trim();
    onAskGia(trimmed || undefined);
  };

  const handleUseCasePill = (prompt: string) => {
    setGiaDraftPrompt(prompt);
    onAskGia(prompt);
  };

  const hasActiveFilters =
    statusFilter !== "all" || searchQuery.trim().length > 0;

  return (
    <div className="@container flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden @[480px]:flex-row">
        {/* Standard Left Shaded Rail */}
        <aside
          aria-label="Automations navigation"
          className="flex max-h-72 w-full shrink-0 flex-col gap-2.5 overflow-y-auto border-b border-border/70 bg-muted/25 p-3 @[480px]:max-h-none @[480px]:w-[308px] @[480px]:overflow-y-auto @[480px]:border-r @[480px]:border-b-0 @[680px]:w-[336px] @[880px]:w-[352px]"
        >
          {/* Card #1: Automations Overview */}
          <button
            type="button"
            onClick={() => onSelectAutomationId(null)}
            className={cn(
              "flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors",
              selectedAutomation === null
                ? "border-border/80 bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                : "border-border/60 bg-card/50 text-foreground hover:bg-foreground/5",
            )}
          >
            <span
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/60",
                selectedAutomation === null
                  ? "text-sidebar-accent-foreground"
                  : "text-muted-foreground",
              )}
            >
              <LayoutGrid className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">
                Automations Overview
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-muted-foreground tabular-nums">
                <span
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    activeCount > 0 ? "bg-emerald-500" : "bg-zinc-400",
                  )}
                />
                <span>
                  {automations === undefined ? "—" : activeCount} active ·{" "}
                  {overallPendingCount === undefined ? "—" : overallPendingCount}{" "}
                  waiting approval
                </span>
              </p>
            </div>
          </button>

          {/* Divider right below Card #1 */}
          <div className="space-y-3 border-t border-border/60 pt-2.5">
            {/* Collapsible Starter Templates (default collapsed) */}
            <section aria-label="Starter Templates" className="space-y-1.5">
              <button
                type="button"
                onClick={() => setTemplatesOpen((prev) => !prev)}
                aria-expanded={templatesOpen}
                className="group flex w-full cursor-pointer items-center justify-between rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-foreground/5"
              >
                <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground group-hover:text-foreground">
                  {templatesOpen ? (
                    <ChevronDown className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
                  ) : (
                    <ChevronRight className="size-3.5" />
                  )}
                  <span>Starter Templates</span>
                </span>
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-foreground/[0.06] px-1.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                  {AUTOMATION_TEMPLATES.length}
                </span>
              </button>

              {templatesOpen && (
                <div className="space-y-1.5 pt-0.5">
                  {AUTOMATION_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => onSelectTemplate(tpl)}
                      className="group flex w-full cursor-pointer flex-col gap-0.5 rounded-xl border border-border/60 bg-card/45 px-3 py-2 text-left transition-colors hover:border-border/80 hover:bg-foreground/5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-medium text-foreground">
                          {tpl.title}
                        </span>
                        <Plus className="size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
                      </div>
                      <span className="truncate text-[11px] text-muted-foreground">
                        {tpl.badge}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* Your Automations */}
            <section aria-label="Your Automations" className="space-y-2">
              <div className="flex items-center justify-between gap-2 px-1.5">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate text-xs font-medium text-muted-foreground">
                    Your Automations
                  </span>
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-foreground/[0.06] px-1.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                    {automations === undefined ? "—" : automations.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleToggleSearch}
                  aria-label={
                    searchOpen ? "Close search" : "Search automations"
                  }
                  aria-pressed={searchOpen}
                  className={cn(
                    "inline-flex size-6 cursor-pointer items-center justify-center rounded-md transition-colors",
                    searchOpen
                      ? "bg-foreground/10 text-foreground"
                      : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                  )}
                >
                  {searchOpen ? (
                    <X className="size-3.5" />
                  ) : (
                    <Search className="size-3.5" />
                  )}
                </button>
              </div>

              {searchOpen && (
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    ref={searchInputRef}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter rules..."
                    aria-label="Filter automations"
                    className="h-8 rounded-lg border-border/70 bg-background pr-7 pl-8 text-xs focus-visible:border-primary/60 focus-visible:ring-0"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Clear search"
                      className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded p-0.5 text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
                    >
                      <X className="size-3" />
                    </button>
                  )}
                </div>
              )}

              {/* Calm Filter Pills */}
              <div
                role="tablist"
                aria-label="Filter automations by status"
                className="flex items-center gap-1"
              >
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "active", label: "Active" },
                    { id: "paused", label: "Paused" },
                  ] as const
                ).map((tab) => {
                  const active = statusFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setStatusFilter(tab.id)}
                      className={cn(
                        "h-7 cursor-pointer rounded-lg px-2.5 text-xs transition-colors",
                        active
                          ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                          : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                      )}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* Rule Cards */}
              {automations === undefined ? (
                <div className="space-y-2 pt-0.5">
                  <Skeleton className="h-14 w-full rounded-xl" />
                  <Skeleton className="h-14 w-full rounded-xl" />
                  <Skeleton className="h-14 w-full rounded-xl" />
                </div>
              ) : automations.length === 0 ? (
                <p className="px-1.5 py-3 text-xs text-muted-foreground">
                  No automations yet. Ask GIA or click{" "}
                  <span className="font-medium text-foreground">
                    + New Automation
                  </span>
                  .
                </p>
              ) : filteredAutomations.length === 0 ? (
                <div className="space-y-1.5 px-1.5 py-3">
                  <p className="text-xs text-muted-foreground">
                    No matching automations.
                  </p>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setStatusFilter("all");
                        setSearchQuery("");
                      }}
                      className="cursor-pointer text-xs font-medium text-primary hover:underline"
                    >
                      Clear filters
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5 pt-0.5">
                  {filteredAutomations.map((doc) => {
                    const selected = selectedAutomation?._id === doc._id;
                    const triggerLabel = formatTriggerSummary(doc, stageNameMap);
                    return (
                      <button
                        key={doc._id}
                        type="button"
                        onClick={() => onSelectAutomationId(doc._id)}
                        className={cn(
                          "flex w-full cursor-pointer flex-col gap-1 rounded-xl border px-3 py-2.5 text-left transition-colors",
                          selected
                            ? "border-border/80 bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                            : "border-border/60 bg-card/45 text-foreground hover:border-border/80 hover:bg-foreground/5",
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className={cn(
                                "size-2 shrink-0 rounded-full",
                                doc.enabled
                                  ? "bg-emerald-500"
                                  : "bg-zinc-400 dark:bg-zinc-500",
                              )}
                            />
                            <span className="truncate text-xs font-medium">
                              {doc.name}
                            </span>
                          </div>
                          <span
                            className={cn(
                              "shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-medium leading-none",
                              doc.enabled
                                ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                : "border-border/70 bg-muted/60 text-muted-foreground",
                            )}
                          >
                            {doc.enabled ? "On" : "Off"}
                          </span>
                        </div>
                        <p className="truncate pl-4 text-[11px] text-muted-foreground">
                          {triggerLabel}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </aside>

        {/* Right Calm Stage */}
        <main className="min-w-0 flex-1 overflow-auto p-5 sm:p-6">
          <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
            {selectedAutomation === null ? (
              <>
                {/* Calm Overview Header */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border/70 bg-muted/40 text-foreground">
                      <Zap className="size-4" />
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <h1 className="text-lg font-semibold tracking-tight text-foreground">
                        Automations
                      </h1>
                      <p className="text-xs text-muted-foreground">
                        Run scheduled briefings or automatic follow-ups with
                        1-click safety approvals.
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={onCreateBlank}
                    className={`h-8 text-xs ${CALM_INK_BTN_CLASS}`}
                  >
                    <Plus className="size-3.5" />
                    <span>New Automation</span>
                  </Button>
                </div>

                {/* Ask GIA Starter Card */}
                <section
                  aria-labelledby="ask-gia-automation-heading"
                  className="space-y-3.5 rounded-2xl border border-border/70 bg-card p-5"
                >
                  <div className="space-y-0.5">
                    <h2
                      id="ask-gia-automation-heading"
                      className="flex items-center gap-1.5 text-sm font-semibold text-foreground"
                    >
                      <Sparkles className="size-4 text-primary" />
                      <span>What should run automatically?</span>
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Describe a rule in plain English and GIA will draft the
                      trigger, steps, and safety check for you.
                    </p>
                  </div>

                  <Textarea
                    value={giaDraftPrompt}
                    onChange={(e) => setGiaDraftPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                        e.preventDefault();
                        handleAskGiaSubmit();
                      }
                    }}
                    placeholder="e.g. Every morning at 9 AM, summarize hot leads and draft follow-ups for quiet chats..."
                    aria-label="Describe an automation for GIA"
                    className="min-h-[76px] resize-none rounded-xl border-border/70 bg-background text-sm focus-visible:border-primary/60 focus-visible:ring-0"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleAskGiaSubmit}
                      className="h-8 cursor-pointer gap-1.5 rounded-lg text-xs font-medium"
                    >
                      <Sparkles className="size-3.5" />
                      <span>Create with GIA</span>
                    </Button>
                    {GIA_USE_CASE_PILLS.map((pill) => (
                      <button
                        key={pill.label}
                        type="button"
                        onClick={() => handleUseCasePill(pill.prompt)}
                        className="inline-flex h-8 cursor-pointer items-center rounded-full border border-border/70 bg-muted/35 px-3 text-xs text-muted-foreground transition-colors hover:border-border hover:bg-foreground/5 hover:text-foreground"
                      >
                        {pill.label}
                      </button>
                    ))}
                  </div>
                </section>

                {/* Compact 3-Stat Row */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-border/70 bg-card/60 px-4 py-3">
                    <p className="text-xs text-muted-foreground">Total Rules</p>
                    {automations === undefined ? (
                      <Skeleton className="mt-1.5 h-6 w-10 rounded" />
                    ) : (
                      <p className="mt-1 text-xl font-semibold text-foreground tabular-nums">
                        {automations.length}
                      </p>
                    )}
                  </div>
                  <div className="rounded-xl border border-border/70 bg-card/60 px-4 py-3">
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="size-1.5 rounded-full bg-emerald-500" />
                      <span>Active</span>
                    </p>
                    {automations === undefined ? (
                      <Skeleton className="mt-1.5 h-6 w-10 rounded" />
                    ) : (
                      <p className="mt-1 text-xl font-semibold text-foreground tabular-nums">
                        {activeCount}
                      </p>
                    )}
                  </div>
                  <div className="rounded-xl border border-border/70 bg-card/60 px-4 py-3">
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span
                        className={cn(
                          "size-1.5 rounded-full",
                          (overallPendingCount ?? 0) > 0
                            ? "bg-amber-500"
                            : "bg-zinc-400",
                        )}
                      />
                      <span>Waiting Approval</span>
                    </p>
                    {overallPendingCount === undefined ? (
                      <Skeleton className="mt-1.5 h-6 w-10 rounded" />
                    ) : (
                      <p className="mt-1 text-xl font-semibold text-foreground tabular-nums">
                        {overallPendingCount}
                      </p>
                    )}
                  </div>
                </div>

                {automations !== undefined && automations.length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    Want a quick starting point?{" "}
                    <button
                      type="button"
                      onClick={() => setTemplatesOpen(true)}
                      className="cursor-pointer font-medium text-primary hover:underline"
                    >
                      Open Starter Templates
                    </button>{" "}
                    in the left rail.
                  </p>
                )}

                {/* Full Run History & 1-Click Approvals */}
                <RunHistorySection
                  automations={automations ?? []}
                  runs={runs}
                  runFilterId={runFilterId}
                  onRunFilterChange={onRunFilterChange}
                  pendingApprovalCount={visiblePendingApprovalCount}
                  busyApprovalKey={busyApprovalKey}
                  onResolveApproval={onResolveApproval}
                  onOpenApprovals={onOpenApprovals}
                  canDedupe={canDedupe}
                  deduping={deduping}
                  onDedupePendingRuns={onDedupePendingRuns}
                />
              </>
            ) : (
              (() => {
                const doc = selectedAutomation;
                const agentName = doc.agentId
                  ? (agentNameMap.get(doc.agentId) ?? "Assigned Agent")
                  : "Default CRM Agent";
                const triggerLabel = formatTriggerSummary(doc, stageNameMap);
                const toggling = busyToggleId === doc._id;
                const runningNow =
                  busyRunId === doc._id || doc.lastRunStatus === "running";

                return (
                  <>
                    {/* Selected Rule Header */}
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => onSelectAutomationId(null)}
                        className="inline-flex cursor-pointer items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
                      >
                        <ArrowLeft className="size-3.5" />
                        <span>Overview</span>
                      </button>

                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h1 className="truncate text-lg font-semibold tracking-tight text-foreground">
                              {doc.name}
                            </h1>
                            <span
                              className={cn(
                                "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium leading-none",
                                doc.enabled
                                  ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                  : "border-border/70 bg-muted/60 text-muted-foreground",
                              )}
                            >
                              {doc.enabled ? "On" : "Paused"}
                            </span>
                            <RunStatusBadge status={doc.lastRunStatus} />
                          </div>
                          {doc.lastRunAt && (
                            <p className="text-xs text-muted-foreground tabular-nums">
                              Last run {formatRelativeTime(doc.lastRunAt)} ·{" "}
                              {doc.runCount} run{doc.runCount === 1 ? "" : "s"}
                            </p>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-2.5">
                          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                            <Switch
                              checked={doc.enabled}
                              disabled={toggling}
                              aria-label={`Toggle ${doc.name}`}
                              onCheckedChange={(checked) =>
                                void onToggle(doc, checked)
                              }
                            />
                            <span className="font-medium text-foreground">
                              {doc.enabled ? "On" : "Off"}
                            </span>
                          </label>
                          <button
                            type="button"
                            onClick={() => onEdit(doc)}
                            className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-primary/50 bg-primary/10 px-3 text-xs font-medium text-primary transition-colors hover:bg-primary/15"
                          >
                            <span>Edit</span>
                            <ArrowUpRight className="size-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* 3 Calm Summary Tiles */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="rounded-xl border border-border/70 bg-card/60 px-4 py-3">
                        <p className="text-xs text-muted-foreground">Trigger</p>
                        <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-foreground">
                          <CalendarClock className="size-3.5 shrink-0 text-teal-500" />
                          <span className="truncate">{triggerLabel}</span>
                        </p>
                      </div>
                      <div className="rounded-xl border border-border/70 bg-card/60 px-4 py-3">
                        <p className="text-xs text-muted-foreground">
                          Assigned Agent
                        </p>
                        <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-foreground">
                          <Bot className="size-3.5 shrink-0 text-muted-foreground" />
                          <span className="truncate">{agentName}</span>
                        </p>
                      </div>
                      <div className="rounded-xl border border-border/70 bg-card/60 px-4 py-3">
                        <p className="text-xs text-muted-foreground">
                          Safety Mode
                        </p>
                        <p
                          className={cn(
                            "mt-1 flex items-center gap-1.5 text-sm font-medium",
                            doc.safetyMode === "approval"
                              ? "text-amber-700 dark:text-amber-300"
                              : "text-emerald-700 dark:text-emerald-300",
                          )}
                        >
                          {doc.safetyMode === "approval" ? (
                            <>
                              <ShieldCheck className="size-3.5 shrink-0" />
                              <span>Ask Approval</span>
                            </>
                          ) : (
                            <>
                              <Zap className="size-3.5 shrink-0" />
                              <span>Auto-Execute</span>
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    {/* Instructions Card */}
                    <section
                      aria-labelledby="selected-rule-instructions-heading"
                      className="space-y-3 rounded-xl border border-border/70 bg-card/60 p-4"
                    >
                      <h2
                        id="selected-rule-instructions-heading"
                        className="text-xs font-medium text-muted-foreground"
                      >
                        Instructions
                      </h2>
                      {doc.instructions.trim() ? (
                        <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                          {doc.instructions}
                        </p>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          No instructions yet — click Edit to add steps.
                        </p>
                      )}

                      {doc.lastRunSummary && (
                        <div className="space-y-1 border-t border-border/60 pt-3">
                          <p className="text-xs font-medium text-muted-foreground">
                            Latest run summary
                          </p>
                          <p className="text-xs leading-relaxed text-foreground/85">
                            {doc.lastRunSummary}
                          </p>
                        </div>
                      )}
                    </section>

                    {/* Calm Action Row */}
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={runningNow}
                        onClick={() => void onRunNow(doc)}
                        className="h-8 cursor-pointer gap-1.5 text-xs"
                      >
                        {runningNow ? (
                          <Spinner className="size-3" />
                        ) : (
                          <Play className="size-3" />
                        )}
                        <span>Run Now</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          onAskGia(
                            `Help me review and tweak the "${doc.name}" automation (ID: ${doc._id}, currently ${doc.enabled ? "on" : "paused"}, trigger: ${triggerLabel}).`,
                          )
                        }
                        className="h-8 cursor-pointer gap-1.5 text-xs"
                      >
                        <Sparkles className="size-3.5 text-primary" />
                        <span>Ask GIA to tweak</span>
                      </Button>
                      <ConfirmDeleteButton
                        itemType="automation"
                        itemName={doc.name}
                        size="sm"
                        variant="ghost"
                        className="h-8 cursor-pointer gap-1.5 text-xs text-muted-foreground hover:text-destructive"
                        onConfirm={() => onDelete(doc)}
                      >
                        <Trash2 className="size-3.5" />
                        <span>Delete</span>
                      </ConfirmDeleteButton>
                    </div>

                    {/* Scoped Run History */}
                    <RunHistorySection
                      automations={[doc]}
                      runs={runs}
                      runFilterId={doc._id}
                      onRunFilterChange={(id) => {
                        onRunFilterChange(id);
                        if (id === "all") {
                          onSelectAutomationId(null);
                        }
                      }}
                      pendingApprovalCount={visiblePendingApprovalCount}
                      busyApprovalKey={busyApprovalKey}
                      onResolveApproval={onResolveApproval}
                      onOpenApprovals={onOpenApprovals}
                      canDedupe={canDedupe}
                      deduping={deduping}
                      onDedupePendingRuns={onDedupePendingRuns}
                    />
                  </>
                );
              })()
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
