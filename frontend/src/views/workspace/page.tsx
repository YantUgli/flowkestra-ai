import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useParams } from "react-router-dom";
import { Bot, FileUp, Plus, Search, Sparkles, Trash2, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import AgentAvatar from "@/components/agent-avatar.tsx";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import { HireSpecialistShelf } from "./agent/_components/ai-team-shelves.tsx";
import GiaBriefingCard from "./agent/_components/gia-briefing-card.tsx";
import ImportBundleDialog from "./agent/_components/import-bundle-dialog.tsx";
import TopBar from "./_components/top-bar.tsx";
import { useOpenAgentBrief } from "./_lib/use-open-agent-brief.ts";
import { useStartGuidedAgentCreation } from "./_lib/use-start-guided-agent-creation.ts";

type HomeView = { kind: "overview" } | { kind: "hire" };
type AgentFilter = "all" | "active" | "paused";

export default function WorkspaceHome() {
  const { workspaceId } = useParams();
  const wsId = workspaceId as Id<"workspaces">;
  const agents = useQuery(api.agents.list, { workspaceId: wsId });
  const briefing = useQuery(api.workforce_advisor.listBriefing, { workspaceId: wsId });
  const removeAgent = useMutation(api.agents.remove);
  const resetRosterGreeting = useMutation(api.agent_wizard.resetRosterGreeting);
  const { openAgentBrief, openingAgentId } = useOpenAgentBrief(wsId);
  const { startGuidedHire, starting: startingGuidedHire } = useStartGuidedAgentCreation(wsId);

  const [homeView, setHomeView] = useState<HomeView>({ kind: "overview" });
  const [filter, setFilter] = useState<AgentFilter>("all");
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [quickHireInput, setQuickHireInput] = useState("");
  const [importing, setImporting] = useState(false);

  const resetRef = useRef<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!wsId || resetRef.current === wsId) return;
    resetRef.current = wsId;
    void resetRosterGreeting({ workspaceId: wsId }).catch(() => {
      resetRef.current = null;
    });
  }, [wsId, resetRosterGreeting]);

  const gia = (agents ?? []).find((a) => a.systemRole === "gia");
  const giaName = gia?.name ?? "GIA";
  const activeCount = (agents ?? []).filter((a) => a.enabled).length;
  const pausedCount = (agents ?? []).filter((a) => !a.enabled).length;
  const needsReviewCount = briefing?.openItems.length ?? 0;

  const filteredAgents = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (agents ?? []).filter((item) => {
      if (filter === "active" && !item.enabled) return false;
      if (filter === "paused" && item.enabled) return false;
      if (!query) return true;
      const haystack = `${item.name} ${item.roleTitle} ${item.description}`.toLowerCase();
      return haystack.includes(query);
    });
  }, [agents, filter, search]);

  const handleToggleSearch = () => {
    setSearchOpen((prev) => {
      const next = !prev;
      if (next) {
        window.setTimeout(() => searchInputRef.current?.focus(), 0);
      } else {
        setSearch("");
      }
      return next;
    });
  };

  const handleDeleteAgent = async (agentId: Id<"agents">, name: string) => {
    try {
      await removeAgent({ agentId });
      toast.success(`Removed ${name} from your AI Team.`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not delete teammate"));
    }
  };

  const handleSubmitQuickHire = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickHireInput.trim();
    if (!cleaned || startingGuidedHire) return;
    void startGuidedHire({
      initialPrompt: `I'd like to hire a new AI teammate to handle: "${cleaned}". Please draft the role, pick the best Company Vault docs and channels, and save them as Paused so I can review and test first.`,
    });
    setQuickHireInput("");
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <TopBar title="AI Team">
        <Button
          type="button"
          size="sm"
          disabled={startingGuidedHire}
          onClick={() => void startGuidedHire()}
          className="h-7 shrink-0 cursor-pointer gap-1 px-2.5 text-xs"
        >
          {startingGuidedHire ? <Spinner className="size-3.5" /> : <Plus className="size-3.5" />}
          <span>Hire New Agent</span>
        </Button>
      </TopBar>

      <div className="@container flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden @[480px]:flex-row">
          {/* LEFT COLUMN — Shaded Navigation, Hire Shelf & Your AI Team List */}
          <aside
            aria-label="AI Team navigation"
            className="flex max-h-72 w-full shrink-0 flex-col gap-3 overflow-y-auto border-b bg-muted/15 p-3 @[480px]:max-h-none @[480px]:w-[308px] @[680px]:w-[336px] @[880px]:w-[352px] @[480px]:border-r @[480px]:border-b-0"
          >
            {/* Top card: Overview & Briefing */}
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
                    Overview &amp; Briefing
                  </div>
                  <p className="truncate text-[11px] text-muted-foreground">
                    Health checks &amp; quick hire
                  </p>
                </div>
              </button>
            </div>

            {/* Hire Shelf + Quiet Import Agent Link */}
            <div className="space-y-1.5 border-t border-border/60 pt-2.5">
              <button
                type="button"
                onClick={() => setHomeView({ kind: "hire" })}
                className={cn(
                  "flex w-full min-w-0 cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  homeView.kind === "hire"
                    ? "border-primary/50 bg-primary/10 text-foreground shadow-[inset_2.5px_0_0_var(--primary)] ring-1 ring-primary/15"
                    : "border-border/40 bg-card/50 text-foreground/90 hover:bg-accent/50",
                )}
              >
                <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-primary">
                  <UserPlus className="size-3.5" />
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="truncate text-xs font-semibold text-foreground">
                    Hire a Specialist
                  </div>
                  <p className="truncate text-[11px] text-muted-foreground">
                    5 ready roles or custom
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setImporting(true)}
                className="flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border border-transparent px-2.5 py-2 text-left text-foreground/85 transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <div className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-background/60 text-muted-foreground">
                  <FileUp className="size-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-medium text-foreground/90">
                    Import Agent
                  </div>
                  <p className="truncate text-[11px] text-muted-foreground">
                    Upload a saved agent file
                  </p>
                </div>
              </button>
            </div>

            {/* Your AI Team List */}
            <div className="space-y-2 border-t border-border/60 pt-2.5">
              <div className="flex items-center justify-between gap-2 px-1">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate text-[11px] font-semibold text-muted-foreground">
                    Your AI Team
                  </span>
                  <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground tabular-nums">
                    {agents === undefined ? "…" : filteredAgents.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleToggleSearch}
                  aria-label={searchOpen ? "Close search" : "Search teammates"}
                  title={searchOpen ? "Close search" : "Search teammates"}
                  className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
                >
                  {searchOpen ? <X className="size-3.5" /> : <Search className="size-3.5" />}
                </button>
              </div>

              {searchOpen && (
                <Input
                  ref={searchInputRef}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Find teammate…"
                  aria-label="Search teammates"
                  className="h-7 rounded-lg bg-background text-xs"
                />
              )}

              <div className="flex items-center gap-1 px-0.5">
                {(
                  [
                    { key: "all", label: "All" },
                    { key: "active", label: "Active" },
                    { key: "paused", label: "Paused" },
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

              {agents === undefined ? (
                <div className="space-y-1.5 px-1" aria-busy="true">
                  {Array.from({ length: 3 }).map((_, idx) => (
                    <div key={idx} className="flex items-center gap-2.5 rounded-xl p-2">
                      <Skeleton className="size-8 shrink-0 rounded-md" />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <Skeleton className="h-3 w-2/3" />
                        <Skeleton className="h-2.5 w-4/5" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredAgents.length === 0 ? (
                <p className="px-2 py-4 text-center text-[11px] text-muted-foreground">
                  {agents.length === 0 ? "No teammates yet." : "No teammates match."}
                </p>
              ) : (
                <div className="space-y-1.5">
                  {filteredAgents.map((item) => {
                    const isGia = item.systemRole === "gia";
                    const roleText = item.roleTitle.trim();
                    const subtitle =
                      (roleText && roleText.toLowerCase() !== item.name.trim().toLowerCase()
                        ? roleText
                        : item.description.trim()) || "AI teammate";
                    const statusLabel = item.enabled ? "Active" : "Paused";

                    return (
                      <div
                        key={item._id}
                        role="button"
                        tabIndex={0}
                        onClick={() => void openAgentBrief(item._id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            void openAgentBrief(item._id);
                          }
                        }}
                        className={cn(
                          "group flex w-full min-w-0 cursor-pointer items-start gap-2.5 rounded-xl border border-border/40 bg-card/50 p-2.5 text-left transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                          openingAgentId === item._id && "opacity-70",
                        )}
                      >
                        <AgentAvatar
                          name={item.name}
                          color={item.color}
                          size="md"
                          isGia={isGia}
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-semibold text-foreground">
                              {item.name}
                            </span>
                            <span
                              className={cn(
                                "size-1.5 shrink-0 rounded-full",
                                item.enabled ? "bg-emerald-500" : "bg-muted-foreground/45",
                              )}
                              title={statusLabel}
                            />
                          </div>
                          <p className="truncate text-[11px] text-muted-foreground">{subtitle}</p>
                        </div>
                        {!isGia && (
                          <div
                            className="shrink-0 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <ConfirmDeleteButton
                              itemName={item.name}
                              itemType="AI teammate"
                              onConfirm={() => handleDeleteAgent(item._id, item.name)}
                              variant="ghost"
                              size="icon"
                              className="size-6 cursor-pointer text-muted-foreground hover:text-destructive"
                              ariaLabel={`Delete ${item.name}`}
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

          {/* RIGHT COLUMN — Calm Open Canvas */}
          <div className="min-w-0 flex-1 overflow-y-auto bg-background p-5 sm:p-8">
            {homeView.kind === "hire" ? (
              <HireSpecialistShelf
                startingHire={startingGuidedHire}
                onStartGuidedHire={(initialPrompt) =>
                  void startGuidedHire(initialPrompt ? { initialPrompt } : undefined)
                }
              />
            ) : (
              <div className="mx-auto max-w-2xl space-y-6">
                {/* Calm Header */}
                <div className="space-y-2.5 border-b border-border/60 pb-5">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/60 text-primary">
                        <Bot className="size-5" />
                      </div>
                      <h1 className="truncate text-xl font-semibold tracking-tight text-foreground">
                        AI Team
                      </h1>
                    </div>
                    {agents !== undefined && (
                      <span className="shrink-0 rounded-full border border-border/70 bg-card/60 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                        {agents.length} {agents.length === 1 ? "teammate" : "teammates"}
                      </span>
                    )}
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Check {giaName}&apos;s daily health briefing, click any teammate on the left
                    to open their Job Description, or hire a new specialist ready to review before
                    going live.
                  </p>
                </div>

                {/* 1. GIA's Briefing (Top focus) */}
                <GiaBriefingCard
                  workspaceId={wsId}
                  giaName={giaName}
                  onOpenAgent={(id) => void openAgentBrief(id)}
                />

                {/* 2. Compact 3-stat pulse */}
                <div className="@container">
                  <div className="grid grid-cols-1 gap-3 @[420px]:grid-cols-3">
                    <div className="rounded-xl border border-border/60 bg-card/40 p-3.5">
                      <div className="text-xl font-semibold text-foreground tabular-nums">
                        {agents === undefined ? "—" : activeCount}
                      </div>
                      <div className="text-[11px] text-muted-foreground">Active</div>
                    </div>
                    <div className="rounded-xl border border-border/60 bg-card/40 p-3.5">
                      <div className="text-xl font-semibold text-foreground tabular-nums">
                        {agents === undefined ? "—" : pausedCount}
                      </div>
                      <div className="text-[11px] text-muted-foreground">Paused</div>
                    </div>
                    <div className="rounded-xl border border-border/60 bg-card/40 p-3.5">
                      <div
                        className={cn(
                          "text-xl font-semibold tabular-nums",
                          needsReviewCount > 0 ? "text-amber-500" : "text-foreground",
                        )}
                      >
                        {briefing === undefined ? "—" : needsReviewCount}
                      </div>
                      <div className="text-[11px] text-muted-foreground">Needs Review</div>
                    </div>
                  </div>
                </div>

                {/* 3. Quick-Hire Box */}
                <section
                  aria-label="Quick-Hire"
                  className="space-y-3 rounded-xl border border-border/60 bg-card/50 p-4 sm:p-5"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                      <Sparkles className="size-4 text-primary" />
                      <span>Quick-Hire with {giaName}</span>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Describe one job you want off your plate. {giaName} will draft the role,
                      pick matching docs and channels, and save it as Paused so you can review
                      first.
                    </p>
                  </div>
                  <form onSubmit={handleSubmitQuickHire} className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      value={quickHireInput}
                      onChange={(e) => setQuickHireInput(e.target.value)}
                      disabled={startingGuidedHire}
                      placeholder="e.g. Reply to WhatsApp pricing questions and book intro calls"
                      aria-label="Describe the AI teammate you want to hire"
                      className="h-9 min-w-0 flex-1 rounded-xl border-border/70 bg-background text-xs focus-visible:border-primary/60"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      disabled={startingGuidedHire || quickHireInput.trim().length === 0}
                      className="h-9 shrink-0 cursor-pointer gap-1.5 rounded-xl px-4 text-xs"
                    >
                      {startingGuidedHire ? (
                        <Spinner className="size-3.5" />
                      ) : (
                        <Sparkles className="size-3.5" />
                      )}
                      <span>Draft with {giaName}</span>
                    </Button>
                  </form>
                </section>
              </div>
            )}
          </div>
        </div>
      </div>

      <ImportBundleDialog workspaceId={wsId} open={importing} onOpenChange={setImporting} />
    </div>
  );
}
