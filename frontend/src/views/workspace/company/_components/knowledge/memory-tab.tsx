import { useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import {
  ArrowRightLeft,
  Brain,
  CalendarClock,
  ChevronDown,
  Clock,
  History,
  Plus,
  Quote,
  RefreshCw,
  Search,
  Settings2,
  Shield,
  User,
  Users,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible.tsx";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import AgentAvatar from "@/components/agent-avatar.tsx";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import {
  COMPANY_SCOPE_OPTIONS,
  MEMORY_KIND_OPTIONS,
  formatRecheckHint,
  formatShortDate,
  getAccessScopeLabel,
  getMemoryKindLabel,
  getMemoryStatusLabel,
  normalizeMemoryView,
  type CompanyMemoryRow,
  type CompanyScopeOption,
  type KnowledgeGovernanceSettings,
  type MemoryConsoleView,
} from "./memory-console-types.ts";
import {
  AddCompanyMemoryDialog,
  RetractMemoryDialog,
  type ReplaceMemoryTarget,
} from "./memory-dialogs.tsx";
import MemoryReviewPanel from "./memory-review-panel.tsx";

const subTabButtonClass = (active: boolean) =>
  cn(
    "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
    active
      ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
      : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
  );

function ScopeIcon({ scope }: { scope?: string }) {
  if (scope === "restricted" || scope === "private") return <Shield className="size-2.5" />;
  if (scope === "team") return <Users className="size-2.5" />;
  return null;
}

function MemoryWhyDetails({ memory }: { memory: CompanyMemoryRow }) {
  const [open, setOpen] = useState(false);
  const startLabel = formatShortDate(memory.validFrom);
  const endLabel = formatShortDate(memory.validUntil);
  const hasDetails = Boolean(
    memory.rationale ||
      (memory.alternatives && memory.alternatives.length > 0) ||
      memory.sourceQuote ||
      memory.sourceRoomName ||
      memory.approvedByName ||
      memory.decidedByName ||
      startLabel ||
      endLabel,
  );
  if (!hasDetails) return null;

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="pt-1">
      <CollapsibleTrigger
        type="button"
        className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <span>Why &amp; Source</span>
        <ChevronDown
          className={cn("size-3 transition-transform duration-150", open && "rotate-180")}
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-2">
        <div className="space-y-1.5 rounded-lg border border-border/60 bg-muted/25 p-2.5 text-xs text-muted-foreground">
          {memory.rationale && (
            <p>
              <span className="font-medium text-foreground">Why:</span> {memory.rationale}
            </p>
          )}
          {memory.alternatives && memory.alternatives.length > 0 && (
            <div className="space-y-0.5">
              <p className="font-medium text-foreground">Options skipped:</p>
              <ul className="list-disc space-y-0.5 pl-4">
                {memory.alternatives.map((alt, i) => (
                  <li key={`${alt.option}-${i}`}>
                    <span className="text-foreground/90">{alt.option}</span>
                    {alt.reasonRejected ? ` — ${alt.reasonRejected}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {memory.sourceQuote && (
            <p className="flex items-start gap-1.5">
              <Quote className="mt-0.5 size-3 shrink-0" />
              <span className="italic">&ldquo;{memory.sourceQuote}&rdquo;</span>
            </p>
          )}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
            {memory.sourceRoomName && <span>From {memory.sourceRoomName}</span>}
            {memory.decidedByName && <span>Decided by {memory.decidedByName}</span>}
            {memory.approvedByName && <span>Approved by {memory.approvedByName}</span>}
            {startLabel && <span>Starts {startLabel}</span>}
            {endLabel && <span>Expires {endLabel}</span>}
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

function MemorySettingsPanel({
  workspaceId,
  settings,
}: {
  workspaceId: Id<"workspaces">;
  settings: KnowledgeGovernanceSettings;
}) {
  const saveSettings = useMutation(api.knowledge.saveSettings);
  const embeddingStats = useQuery(api.knowledge_vectors.getEmbeddingStats, { workspaceId });
  const backfillEmbeddings = useAction(api.knowledge_vectors.backfillWorkspaceEmbeddings);
  const [indexing, setIndexing] = useState(false);
  const [decisionDays, setDecisionDays] = useState(
    String(settings.reviewDaysDecision ?? 180),
  );
  const [factDays, setFactDays] = useState(String(settings.reviewDaysFact ?? 90));
  const [preferenceDays, setPreferenceDays] = useState(
    String(settings.reviewDaysPreference ?? 60),
  );
  const [confidencePct, setConfidencePct] = useState(
    String(Math.round((settings.autoActivateConfidence ?? 0.85) * 100)),
  );
  const [saving, setSaving] = useState(false);

  const clampInt = (raw: string, min: number, max: number, fallback: number) => {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isNaN(parsed)) return fallback;
    return Math.min(max, Math.max(min, parsed));
  };

  const handleToggleMemory = async (memoryEnabled: boolean) => {
    try {
      await saveSettings({
        workspaceId,
        ragEnabled: settings.ragEnabled,
        topK: settings.topK,
        memoryEnabled,
        maxMemories: settings.maxMemories,
        reviewDaysDecision: settings.reviewDaysDecision,
        reviewDaysFact: settings.reviewDaysFact,
        reviewDaysPreference: settings.reviewDaysPreference,
        autoActivateConfidence: settings.autoActivateConfidence,
      });
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update memory setting"));
    }
  };

  const handleSaveDefaults = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const nextDecision = clampInt(decisionDays, 7, 730, 180);
      const nextFact = clampInt(factDays, 7, 730, 90);
      const nextPref = clampInt(preferenceDays, 7, 730, 60);
      const nextConf = clampInt(confidencePct, 50, 100, 85);
      await saveSettings({
        workspaceId,
        ragEnabled: settings.ragEnabled,
        topK: settings.topK,
        memoryEnabled: settings.memoryEnabled,
        maxMemories: settings.maxMemories,
        reviewDaysDecision: nextDecision,
        reviewDaysFact: nextFact,
        reviewDaysPreference: nextPref,
        autoActivateConfidence: nextConf / 100,
      });
      setDecisionDays(String(nextDecision));
      setFactDays(String(nextFact));
      setPreferenceDays(String(nextPref));
      setConfidencePct(String(nextConf));
      toast.success("Saved memory check-in defaults.");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save memory defaults"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 rounded-xl border border-border/80 bg-card p-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <Label htmlFor="memory-enabled" className="text-sm font-semibold">
            Agent persistent memory
          </Label>
          <p className="pt-0.5 text-xs text-muted-foreground">
            Let agents keep short notes between conversations, such as company decisions and client facts.
          </p>
        </div>
        <Switch
          id="memory-enabled"
          checked={settings.memoryEnabled}
          onCheckedChange={(checked) => void handleToggleMemory(checked)}
          className="cursor-pointer"
        />
      </div>

      <form
        onSubmit={(e) => void handleSaveDefaults(e)}
        className="space-y-3 border-t border-border/60 pt-3"
      >
        <p className="text-xs font-medium text-muted-foreground">
          Recheck Defaults &amp; Auto-Save Bar
        </p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="space-y-1">
            <Label htmlFor="recheck-decisions" className="text-[11px] text-muted-foreground">
              Decisions (days)
            </Label>
            <Input
              id="recheck-decisions"
              type="number"
              min={7}
              max={730}
              value={decisionDays}
              onChange={(e) => setDecisionDays(e.target.value)}
              className="h-8 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="recheck-facts" className="text-[11px] text-muted-foreground">
              Facts (days)
            </Label>
            <Input
              id="recheck-facts"
              type="number"
              min={7}
              max={730}
              value={factDays}
              onChange={(e) => setFactDays(e.target.value)}
              className="h-8 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="recheck-preferences" className="text-[11px] text-muted-foreground">
              Preferences (days)
            </Label>
            <Input
              id="recheck-preferences"
              type="number"
              min={7}
              max={730}
              value={preferenceDays}
              onChange={(e) => setPreferenceDays(e.target.value)}
              className="h-8 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="auto-save-confidence" className="text-[11px] text-muted-foreground">
              Auto-Save Confidence %
            </Label>
            <Input
              id="auto-save-confidence"
              type="number"
              min={50}
              max={100}
              value={confidencePct}
              onChange={(e) => setConfidencePct(e.target.value)}
              className="h-8 text-xs"
            />
          </div>
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] text-muted-foreground">
            Agent notes below the confidence bar go to Waiting for Review first.
          </p>
          <Button type="submit" size="sm" variant="outline" disabled={saving} className="h-7 cursor-pointer gap-1.5 text-xs">
            {saving && <Spinner className="size-3" />}
            Save defaults
          </Button>
        </div>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
        <div className="min-w-0 space-y-0.5">
          <p className="text-xs font-medium text-foreground">Smart Meaning Search</p>
          <p className="text-[11px] text-muted-foreground">
            {embeddingStats
              ? `${embeddingStats.indexedChunks}/${embeddingStats.totalChunks} passages · ${embeddingStats.indexedMemories}/${embeddingStats.totalMemories} memories ready (matches similar meanings across English & Bahasa).`
              : "Matches similar meanings across English & Bahasa."}
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={indexing}
          onClick={() => {
            void (async () => {
              setIndexing(true);
              try {
                const res = await backfillEmbeddings({ workspaceId });
                if (!res.configured) {
                  toast.info("Connect an OpenAI key in Settings to turn on Smart Meaning Search.");
                } else if (res.chunksIndexed === 0 && res.memoriesIndexed === 0) {
                  toast.success("Everything is already indexed for Smart Meaning Search!");
                } else {
                  toast.success(
                    `Indexed ${res.chunksIndexed} passages and ${res.memoriesIndexed} memories${res.remainingChunks > 0 ? ` (${res.remainingChunks} more left — click again)` : ""}.`,
                  );
                }
              } catch (error) {
                toast.error(getErrorMessage(error, "Could not index existing content"));
              } finally {
                setIndexing(false);
              }
            })();
          }}
          className="h-7 shrink-0 cursor-pointer gap-1.5 text-xs"
        >
          {indexing && <Spinner className="size-3" />}
          {indexing ? "Indexing..." : "Index Existing"}
        </Button>
      </div>
    </div>
  );
}

function ScopeControl({
  memory,
  isAdmin,
  onChangeScope,
}: {
  memory: CompanyMemoryRow;
  isAdmin: boolean;
  onChangeScope: (next: CompanyScopeOption) => void;
}) {
  const scopeValue = (memory.accessScope ?? "org") as string;
  if (!isAdmin || scopeValue === "private") {
    return (
      <Badge variant="outline" className="h-5 gap-1 px-1.5 text-[10px] font-normal text-muted-foreground">
        <ScopeIcon scope={scopeValue} />
        {getAccessScopeLabel(scopeValue, memory.department)}
      </Badge>
    );
  }

  return (
    <Select
      value={scopeValue}
      onValueChange={(next) => onChangeScope(next as CompanyScopeOption)}
    >
      <SelectTrigger
        size="sm"
        aria-label="Who can see this memory"
        className="h-5 w-auto gap-1 rounded-full border-border/70 bg-transparent px-2 py-0 text-[10px] font-normal text-muted-foreground shadow-none hover:bg-foreground/5 hover:text-foreground data-[size=sm]:h-5 [&_svg]:size-3"
      >
        <ScopeIcon scope={scopeValue} />
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {COMPANY_SCOPE_OPTIONS.map((opt) => (
          <SelectItem key={opt.value} value={opt.value} className="text-xs">
            {opt.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function MemoryCard({
  memory,
  isAdmin,
  showRecheckActions = false,
  onScopeChange,
  onRecheck,
  onReplace,
  onRetire,
}: {
  memory: CompanyMemoryRow;
  isAdmin: boolean;
  showRecheckActions?: boolean;
  onScopeChange: (memory: CompanyMemoryRow, next: CompanyScopeOption) => void;
  onRecheck?: (memory: CompanyMemoryRow) => void;
  onReplace: (memory: CompanyMemoryRow) => void;
  onRetire: (memory: CompanyMemoryRow) => void;
}) {
  const dateHint = formatRecheckHint(memory.reviewAfter, memory.validUntil);
  const startLabel = formatShortDate(memory.validFrom);
  const isFuture = Boolean(memory.validFrom && memory.validFrom > new Date().toISOString());

  return (
    <li className="group/mem rounded-xl border border-border/80 bg-card px-4 py-3 transition-colors hover:border-border">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="text-sm leading-snug text-foreground">{memory.text}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline" className="h-5 px-1.5 text-[10px] font-normal">
              {getMemoryKindLabel(memory.kind)}
            </Badge>
            <ScopeControl
              memory={memory}
              isAdmin={isAdmin}
              onChangeScope={(next) => onScopeChange(memory, next)}
            />
            {isFuture && startLabel ? (
              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                <CalendarClock className="size-3" />
                Starts {startLabel}
              </span>
            ) : dateHint ? (
              <span
                className={cn(
                  "inline-flex items-center gap-1 text-[11px]",
                  dateHint.includes("overdue") ||
                    dateHint.includes("due today") ||
                    dateHint.includes("Expires in") ||
                    dateHint === "Expires tomorrow" ||
                    dateHint === "Expired"
                    ? "text-amber-700 dark:text-amber-300"
                    : "text-muted-foreground",
                )}
              >
                <Clock className="size-3" />
                {dateHint}
              </span>
            ) : null}
          </div>
          <MemoryWhyDetails memory={memory} />
        </div>

        {isAdmin && (
          <div
            className={cn(
              "flex shrink-0 items-center gap-1 transition-opacity",
              !showRecheckActions &&
                "opacity-0 group-focus-within/mem:opacity-100 group-hover/mem:opacity-100",
            )}
          >
            {showRecheckActions && onRecheck && (
              <Button
                size="sm"
                variant="outline"
                className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
                onClick={() => onRecheck(memory)}
              >
                <RefreshCw className="size-3" /> Still True (+90 days)
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              className="h-7 cursor-pointer gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
              onClick={() => onReplace(memory)}
            >
              <ArrowRightLeft className="size-3" /> Replace
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 cursor-pointer px-2 text-xs text-muted-foreground hover:text-foreground"
              onClick={() => onRetire(memory)}
            >
              Retire
            </Button>
          </div>
        )}
      </div>
    </li>
  );
}

export default function MemoryTab({
  workspaceId,
  onOpenConnectionMap,
}: {
  workspaceId: Id<"workspaces">;
  onOpenConnectionMap?: () => void;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeView = normalizeMemoryView(searchParams.get("view"));

  const overview = useQuery(api.knowledge.listCompanyMemoryOverview, { workspaceId });
  const rawSettings = useQuery(api.knowledge.getSettings, { workspaceId });
  const settings = rawSettings as KnowledgeGovernanceSettings | undefined;
  const isAdmin = overview?.isAdmin ?? false;

  const updateScope = useMutation(api.knowledge.updateCompanyMemoryScope);
  const recheckMemory = useMutation(api.knowledge.recheckCompanyMemory);
  const removeCompanyMemory = useMutation(api.knowledge.removeCompanyMemory);

  // Secondary section: per-agent notes
  const [agentNotesOpen, setAgentNotesOpen] = useState(false);
  const agents = useQuery(api.agents.list, agentNotesOpen ? { workspaceId } : "skip");
  const [pickedAgentId, setPickedAgentId] = useState<string | null>(null);
  const agentId = (pickedAgentId ?? agents?.[0]?._id ?? null) as Id<"agents"> | null;
  const agentMemories = useQuery(
    api.knowledge.listMemories,
    agentNotesOpen && agentId ? { agentId } : "skip",
  );
  const removeAgentMemory = useMutation(api.knowledge.removeMemory);
  const clearAgentMemories = useMutation(api.knowledge.clearMemories);

  // Filters & controls
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [kindFilter, setKindFilter] = useState("all");
  const [scopeFilter, setScopeFilter] = useState("all");
  const [scheduledOpen, setScheduledOpen] = useState(false);

  // Dialog state
  const [addOpen, setAddOpen] = useState(false);
  const [replaceTarget, setReplaceTarget] = useState<ReplaceMemoryTarget | null>(null);
  const [retireTarget, setRetireTarget] = useState<CompanyMemoryRow | null>(null);

  const setView = (nextView: MemoryConsoleView) => {
    const next = new URLSearchParams(searchParams);
    next.set("tab", "memory");
    if (nextView === "active") {
      next.delete("view");
    } else {
      next.set("view", nextView);
    }
    setSearchParams(next, { replace: true });
  };

  const openAddDialog = () => {
    setReplaceTarget(null);
    setAddOpen(true);
  };

  const openReplaceDialog = (mem: CompanyMemoryRow) => {
    setReplaceTarget({
      _id: mem._id,
      text: mem.text,
      kind: mem.kind,
      accessScope: mem.accessScope,
      department: mem.department,
    });
    setAddOpen(true);
  };

  const handleScopeChange = async (
    memory: CompanyMemoryRow,
    accessScope: CompanyScopeOption,
  ) => {
    try {
      await updateScope({
        memoryId: memory._id,
        accessScope,
        department: accessScope === "team" ? memory.department : undefined,
      });
      toast.success(`Updated access to ${getAccessScopeLabel(accessScope, memory.department)}.`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update who can see this"));
    }
  };

  const handleRecheck = async (memory: CompanyMemoryRow) => {
    try {
      await recheckMemory({ memoryId: memory._id, extendDays: 90 });
      toast.success("Confirmed as still true for another 90 days.");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not confirm check-in"));
    }
  };

  const activeItems = overview?.active ?? [];
  const scheduledItems = overview?.scheduled ?? [];
  const recheckItems = overview?.needsRecheck ?? [];
  const historyItems = overview?.history ?? [];
  const pendingPromotions = overview?.pendingPromotions ?? [];
  const agentProposed = overview?.agentProposed ?? [];
  const reviewCount = pendingPromotions.length + agentProposed.length;

  const q = searchQuery.trim().toLowerCase();
  const filterRow = (m: CompanyMemoryRow) => {
    if (kindFilter !== "all" && (m.kind ?? "client_fact") !== kindFilter) return false;
    if (scopeFilter !== "all" && (m.accessScope ?? "org") !== scopeFilter) return false;
    if (!q) return true;
    return (
      m.text.toLowerCase().includes(q) ||
      (m.rationale?.toLowerCase().includes(q) ?? false) ||
      (m.sourceRoomName?.toLowerCase().includes(q) ?? false)
    );
  };

  const filteredActive = activeItems.filter(filterRow);
  const filteredScheduled = scheduledItems.filter(filterRow);
  const hasFilters = Boolean(q || kindFilter !== "all" || scopeFilter !== "all");

  const showReviewTab = isAdmin || reviewCount > 0;

  return (
    <div className="space-y-5">
      {/* Quiet personal link + collapsible Memory Settings */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <User className="size-3.5" />
            <span>Personal AI style lives in</span>
            <Link
              to={`/w/${workspaceId}/account`}
              className="font-medium text-foreground hover:underline"
            >
              My Account
            </Link>
          </span>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setSettingsOpen((prev) => !prev)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
            >
              {settings && !settings.memoryEnabled && (
                <span className="size-1.5 rounded-full bg-amber-500" aria-hidden="true" />
              )}
              <Settings2 className="size-3.5" />
              <span>Memory Settings</span>
              <ChevronDown
                className={cn(
                  "size-3 transition-transform duration-150",
                  settingsOpen && "rotate-180",
                )}
              />
            </button>
          )}
        </div>

        {isAdmin && settingsOpen && settings && (
          <MemorySettingsPanel
            key={`${settings.memoryEnabled}-${settings.reviewDaysDecision ?? 180}-${settings.reviewDaysFact ?? 90}-${settings.reviewDaysPreference ?? 60}-${settings.autoActivateConfidence ?? 0.85}`}
            workspaceId={workspaceId}
            settings={settings}
          />
        )}
      </div>

      {/* Calm Left Blue-Strip Pill sub-tabs */}
      <div
        role="tablist"
        aria-label="Company memory views"
        className="flex items-center gap-1 overflow-x-auto border-b border-border/60 pb-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeView === "active"}
          onClick={() => setView("active")}
          className={subTabButtonClass(activeView === "active")}
        >
          <span>Active</span>
          {overview && (
            <span className="rounded-full bg-foreground/8 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
              {activeItems.length}
            </span>
          )}
        </button>

        {showReviewTab && (
          <button
            type="button"
            role="tab"
            aria-selected={activeView === "review"}
            onClick={() => setView("review")}
            className={subTabButtonClass(activeView === "review")}
          >
            <span>Waiting for Review</span>
            {reviewCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                <span className="size-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                {reviewCount}
              </span>
            )}
          </button>
        )}

        <button
          type="button"
          role="tab"
          aria-selected={activeView === "recheck"}
          onClick={() => setView("recheck")}
          className={subTabButtonClass(activeView === "recheck")}
        >
          <span>Needs Recheck</span>
          {recheckItems.length > 0 && (
            <span className="rounded-full bg-foreground/10 px-1.5 py-0.5 text-[10px] font-semibold text-foreground">
              {recheckItems.length}
            </span>
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeView === "history"}
          onClick={() => setView("history")}
          className={subTabButtonClass(activeView === "history")}
        >
          <span>History</span>
          {overview && historyItems.length > 0 && (
            <span className="rounded-full bg-foreground/8 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
              {historyItems.length}
            </span>
          )}
        </button>
      </div>

      {/* View body */}
      {overview === undefined ? (
        <div className="space-y-2.5">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : activeView === "active" ? (
        <div className="space-y-6">
          {/* Calm search + filters + Add CTA */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <div className="relative min-w-36 flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search memories..."
                  aria-label="Search company memory"
                  className="h-8 pl-8 text-xs"
                />
              </div>

              <Select value={kindFilter} onValueChange={setKindFilter}>
                <SelectTrigger className="h-8 w-auto shrink-0 text-xs" aria-label="Filter by type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  {MEMORY_KIND_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={scopeFilter} onValueChange={setScopeFilter}>
                <SelectTrigger className="h-8 w-auto shrink-0 text-xs" aria-label="Filter by who can see this">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All access</SelectItem>
                  {COMPANY_SCOPE_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {isAdmin && (
              <Button size="sm" onClick={openAddDialog} className="h-8 shrink-0 cursor-pointer gap-1.5 text-xs">
                <Plus className="size-3.5" /> Add Decision / Fact
              </Button>
            )}
          </div>

          {/* Active Company Memory cards */}
          {filteredActive.length === 0 ? (
            <Empty className="border border-dashed border-border/70">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Brain />
                </EmptyMedia>
                <EmptyTitle>
                  {hasFilters ? "No matching memories" : "No active company memories yet"}
                </EmptyTitle>
                <EmptyDescription>
                  {hasFilters
                    ? "Try clearing your search or choosing another filter."
                    : "Approved decisions and company facts live here so every AI agent stays aligned."}
                </EmptyDescription>
              </EmptyHeader>
              {isAdmin && !hasFilters && (
                <EmptyContent>
                  <Button size="sm" onClick={openAddDialog} className="cursor-pointer gap-1.5">
                    <Plus className="size-3.5" /> Add Decision / Fact
                  </Button>
                </EmptyContent>
              )}
            </Empty>
          ) : (
            <ul className="space-y-2.5">
              {filteredActive.map((mem) => (
                <MemoryCard
                  key={mem._id}
                  memory={mem}
                  isAdmin={isAdmin}
                  onScopeChange={(m, next) => void handleScopeChange(m, next)}
                  onReplace={openReplaceDialog}
                  onRetire={setRetireTarget}
                />
              ))}
            </ul>
          )}

          {/* Collapsible Scheduled for Later group */}
          {filteredScheduled.length > 0 && (
            <Collapsible
              open={scheduledOpen}
              onOpenChange={setScheduledOpen}
              className="group/sched border-t border-border/60 pt-4"
            >
              <CollapsibleTrigger
                type="button"
                className="flex w-full cursor-pointer items-center justify-between gap-2 py-1 text-left"
              >
                <span className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-foreground">
                    Scheduled for Later
                  </span>
                  <span className="rounded-full bg-foreground/8 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                    {filteredScheduled.length}
                  </span>
                </span>
                <ChevronDown className="size-3.5 text-muted-foreground opacity-70 transition-transform duration-150 group-data-[state=closed]/sched:-rotate-90" />
              </CollapsibleTrigger>
              <CollapsibleContent className="pt-2.5">
                <ul className="space-y-2">
                  {filteredScheduled.map((mem) => (
                    <MemoryCard
                      key={mem._id}
                      memory={mem}
                      isAdmin={isAdmin}
                      onScopeChange={(m, next) => void handleScopeChange(m, next)}
                      onReplace={openReplaceDialog}
                      onRetire={setRetireTarget}
                    />
                  ))}
                </ul>
              </CollapsibleContent>
            </Collapsible>
          )}

          {/* Secondary collapsible section: individual agent notes */}
          <Collapsible
            open={agentNotesOpen}
            onOpenChange={setAgentNotesOpen}
            className="group/agent-notes border-t border-border/60 pt-4"
          >
            <CollapsibleTrigger
              type="button"
              className="flex w-full cursor-pointer items-center justify-between gap-2 py-1 text-left"
            >
              <div className="space-y-0.5">
                <span className="text-sm font-semibold text-foreground">
                  What agents remember
                </span>
                <p className="text-xs text-muted-foreground">
                  Short personal notes saved by each individual agent between chats.
                </p>
              </div>
              <ChevronDown className="size-4 shrink-0 text-muted-foreground opacity-70 transition-transform duration-150 group-data-[state=closed]/agent-notes:-rotate-90" />
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-3 pt-3">
              {agents && agents.length > 0 && agentId && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Select value={agentId} onValueChange={setPickedAgentId}>
                    <SelectTrigger className="h-8 w-52 text-xs" aria-label="Agent">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {agents.map((a) => (
                        <SelectItem key={a._id} value={a._id}>
                          <span className="flex items-center gap-2">
                            <AgentAvatar name={a.name} color={a.color} className="size-4 text-[8px]" />
                            {a.name}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <ConfirmDeleteButton
                    size="sm"
                    variant="ghost"
                    className="h-8 cursor-pointer text-xs text-muted-foreground hover:text-destructive"
                    disabled={!agentMemories || agentMemories.length === 0}
                    title="Clear all agent notes?"
                    description="This will permanently delete all remembered notes for this agent."
                    confirmLabel="Clear all"
                    onConfirm={async () => {
                      try {
                        await clearAgentMemories({ agentId });
                      } catch (error) {
                        toast.error(getErrorMessage(error, "Could not clear notes"));
                      }
                    }}
                  >
                    Clear all
                  </ConfirmDeleteButton>
                </div>
              )}

              {agents === undefined || (agentId && agentMemories === undefined) ? (
                <div className="space-y-2">
                  <Skeleton className="h-11 w-full rounded-lg" />
                  <Skeleton className="h-11 w-full rounded-lg" />
                </div>
              ) : !agentId || !agentMemories || agentMemories.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border/70 px-3 py-5 text-center text-xs text-muted-foreground">
                  {settings?.memoryEnabled ?? true
                    ? "Notes appear here when this agent saves something useful during a chat."
                    : isAdmin
                      ? "Persistent memory is currently off in Memory Settings above."
                      : "An admin can turn on persistent memory in Memory Settings."}
                </p>
              ) : (
                <ul className="space-y-2">
                  {agentMemories.map((m) => (
                    <li
                      key={m._id}
                      className="flex items-center gap-3 rounded-lg border border-border/70 bg-card px-3 py-2.5"
                    >
                      <p className="min-w-0 flex-1 text-sm">{m.text}</p>
                      <ConfirmDeleteButton
                        itemName={m.text.slice(0, 60)}
                        itemType="agent note"
                        ariaLabel="Forget this note"
                        onConfirm={async () => {
                          try {
                            await removeAgentMemory({ memoryId: m._id });
                          } catch (error) {
                            toast.error(getErrorMessage(error, "Could not delete the note"));
                          }
                        }}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </CollapsibleContent>
          </Collapsible>
        </div>
      ) : activeView === "review" ? (
        <MemoryReviewPanel
          pendingPromotions={pendingPromotions}
          agentProposed={agentProposed}
          isAdmin={isAdmin}
        />
      ) : activeView === "recheck" ? (
        recheckItems.length === 0 ? (
          <Empty className="border border-dashed border-border/70">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <RefreshCw />
              </EmptyMedia>
              <EmptyTitle>Everything is up to date</EmptyTitle>
              <EmptyDescription>
                Items past their check-in date or expiring in the next 14 days appear here for a quick confirmation.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="space-y-2.5">
            {recheckItems.map((mem) => (
              <MemoryCard
                key={mem._id}
                memory={mem}
                isAdmin={isAdmin}
                showRecheckActions
                onScopeChange={(m, next) => void handleScopeChange(m, next)}
                onRecheck={(m) => void handleRecheck(m)}
                onReplace={openReplaceDialog}
                onRetire={setRetireTarget}
              />
            ))}
          </ul>
        )
      ) : historyItems.length === 0 ? (
        <Empty className="border border-dashed border-border/70">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <History />
            </EmptyMedia>
            <EmptyTitle>No past changes yet</EmptyTitle>
            <EmptyDescription>
              Replaced, retired, and expired memories stay here so your team can always see what changed.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="space-y-2.5">
          {historyItems.map((mem) => {
            const statusLabel = getMemoryStatusLabel(mem.status);
            const changedDate = formatShortDate(
              mem.supersededAt ?? mem.validUntil ?? mem.reviewedAt ?? mem.createdAt,
            );
            return (
              <li
                key={mem._id}
                className="group/hist rounded-xl border border-border/70 bg-muted/20 px-4 py-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline" className="h-5 px-1.5 text-[10px] font-medium">
                        {statusLabel}
                      </Badge>
                      <Badge variant="secondary" className="h-5 px-1.5 text-[10px] font-normal">
                        {getMemoryKindLabel(mem.kind)}
                      </Badge>
                      {changedDate && (
                        <span className="text-[11px] text-muted-foreground">{changedDate}</span>
                      )}
                      {mem.sourceRoomName && (
                        <span className="text-[11px] text-muted-foreground">
                          · From {mem.sourceRoomName}
                        </span>
                      )}
                    </div>
                    <p className="text-sm leading-snug text-foreground/75">{mem.text}</p>
                    {mem.supersededByText && (
                      <p className="text-xs text-muted-foreground">
                        <span className="font-medium text-foreground/90">Replaced by:</span>{" "}
                        {mem.supersededByText}
                      </p>
                    )}
                    {mem.retractedReason && (
                      <p className="text-xs text-muted-foreground">
                        <span className="font-medium text-foreground/90">Reason:</span>{" "}
                        {mem.retractedReason}
                      </p>
                    )}
                    <MemoryWhyDetails memory={mem} />
                  </div>

                  {isAdmin && (
                    <ConfirmDeleteButton
                      itemName={mem.text.slice(0, 60)}
                      itemType="history record"
                      title="Permanently remove history record?"
                      description="This erases the record for privacy cleanup and cannot be undone."
                      confirmLabel="Remove permanently"
                      ariaLabel="Permanently remove history record"
                      className="size-7 shrink-0 cursor-pointer text-muted-foreground opacity-0 transition-opacity group-focus-within/hist:opacity-100 group-hover/hist:opacity-100 hover:text-destructive"
                      onConfirm={async () => {
                        try {
                          await removeCompanyMemory({ memoryId: mem._id });
                          toast.success("History record removed permanently.");
                        } catch (error) {
                          toast.error(getErrorMessage(error, "Could not remove record"));
                        }
                      }}
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {onOpenConnectionMap && (
        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onOpenConnectionMap}
            className="cursor-pointer text-xs font-medium text-muted-foreground transition-colors hover:text-foreground hover:underline"
          >
            Open Connection Map &rarr;
          </button>
        </div>
      )}

      <AddCompanyMemoryDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        workspaceId={workspaceId}
        replacesMemory={replaceTarget}
      />

      <RetractMemoryDialog
        memory={retireTarget}
        onOpenChange={(open) => !open && setRetireTarget(null)}
      />
    </div>
  );
}
