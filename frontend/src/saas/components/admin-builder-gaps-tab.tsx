import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  FlaskConical,
  Plus,
  Search,
  Sparkles,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import type {
  BuilderGapModule,
  BuilderGapSeverity,
  BuilderGapStatus,
} from "@/convex/schema/builder_gaps.ts";
import {
  BUILDER_GAP_MODULES,
  BUILDER_GAP_MODULE_LABELS,
  formatBuilderGapBriefForAgy,
} from "@/convex/lib/builder_gap.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card, CardContent } from "@/components/ui/card.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";

export type BuilderGapStatusFilter = BuilderGapStatus | "all";

type StressTestMission = {
  id: string;
  title: string;
  module: BuilderGapModule;
  subtitle: string;
  pathSuffix: string;
  prompt: string;
};

const STRESS_TEST_MISSIONS: readonly StressTestMission[] = [
  {
    id: "landing-studio",
    title: "Landing Page Studio — Figma Stress-Test",
    module: "landing_page_studio",
    subtitle: "Tests layout edits, CTA links, embedded forms, and styling controls.",
    pathSuffix: "creative-social?tab=landing",
    prompt:
      "Act as an experienced web designer stress-testing Landing Page Studio. Try to: (1) split a section into two balanced columns, (2) connect the hero CTA to an existing WhatsApp link, and (3) embed a live lead form. Do not bluff — for every missing tool, broken control, or workflow limitation you hit, call log_builder_gap immediately with the exact missing capability Agy should build.",
  },
  {
    id: "strategy-room",
    title: "Strategy Room — Executive Workflow QA",
    module: "strategy_room",
    subtitle: "Tests live Settings sync, draft-first polish, Playbook sync, and PDF export.",
    pathSuffix: "marketing?tab=strategy",
    prompt:
      "Act as a CMO stress-testing Strategy Room. Inspect our current workspace Settings & Vault, test drafting or refining a strategy card, check whether Playbook alignment works smoothly, and note any confusing workflow or missing tool. For every genuine tool or UX gap you hit, call log_builder_gap with a concrete spec for Agy.",
  },
  {
    id: "forms-studio",
    title: "Forms & Quote Calculators QA",
    module: "forms_studio",
    subtitle: "Tests multi-step forms, pricing sliders, validation, and CRM lead capture.",
    pathSuffix: "marketing?tab=forms",
    prompt:
      "Act as a conversion specialist stress-testing Forms & Calculators. Try designing a 2-step B2B quote calculator with dynamic pricing and WhatsApp handoff. For every missing form control, formula gap, or preview bug you run into, call log_builder_gap immediately so Agy can build it.",
  },
  {
    id: "crm-automations",
    title: "CRM Inbox & Automations QA",
    module: "automations",
    subtitle: "Tests lead follow-ups, stage triggers, and WhatsApp routing rules.",
    pathSuffix: "sales-ops?tab=automations",
    prompt:
      "Act as a RevOps lead stress-testing Sales & Operations Automations. Try building a follow-up workflow for leads that have not replied in 24 hours, including stage movement and team notification. For any missing trigger, action, or inspection tool you hit, call log_builder_gap right away.",
  },
  {
    id: "social-studio",
    title: "Social Studio — Carousel & Visual QA",
    module: "social_studio",
    subtitle: "Tests slide layout edits, brand consistency, artwork generation, and export.",
    pathSuffix: "creative-social?tab=social",
    prompt:
      "Act as a creative director stress-testing Social Studio. Try creating a 4-slide B2B carousel matched to our Brand Kit and refining slide typography and spacing. Log every missing design control or silent tool limitation via log_builder_gap so Agy can fix it.",
  },
];

function severityBadgeClass(severity: BuilderGapSeverity): string {
  switch (severity) {
    case "critical":
      return "border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-400";
    case "high":
      return "border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-400";
    case "medium":
      return "border-border bg-muted/60 text-muted-foreground";
  }
}

function formatRelativeDate(ms: number): string {
  return new Date(ms).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function nextStatusAction(status: BuilderGapStatus): {
  next: BuilderGapStatus;
  label: string;
} | null {
  switch (status) {
    case "open":
      return { next: "planned", label: "Mark Planned" };
    case "planned":
      return { next: "built", label: "Mark Built" };
    case "built":
      return { next: "verified", label: "Mark Verified" };
    default:
      return null;
  }
}

export function AdminBuilderGapsTab({
  statusFilter,
}: {
  statusFilter: BuilderGapStatusFilter;
}) {
  const [moduleFilter, setModuleFilter] = useState<BuilderGapModule | "all">("all");
  const [severityFilter, setSeverityFilter] = useState<BuilderGapSeverity | "all">("all");
  const [search, setSearch] = useState("");
  const [missionsOpen, setMissionsOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const [copiedMissionId, setCopiedMissionId] = useState<string | null>(null);
  const [busyTicketId, setBusyTicketId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [copyFallbackBrief, setCopyFallbackBrief] = useState<{
    title: string;
    text: string;
  } | null>(null);
  const [notesDraftById, setNotesDraftById] = useState<Record<string, string>>({});
  const [savingNotesId, setSavingNotesId] = useState<string | null>(null);

  const [manualForm, setManualForm] = useState({
    title: "",
    module: "landing_page_studio" as BuilderGapModule,
    severity: "high" as BuilderGapSeverity,
    screenPath: "",
    userGoal: "",
    whatAgentTried: "",
    missingCapability: "",
    suggestedFix: "",
  });
  const [creating, setCreating] = useState(false);

  const data = useQuery(api.builder_gaps.list, {
    status: statusFilter,
    module: moduleFilter,
    severity: severityFilter,
  });
  const myWorkspaces = useQuery(api.workspaces.listMine);
  const defaultWorkspaceId = myWorkspaces?.[0]?._id;

  const createManual = useMutation(api.builder_gaps.createManual);
  const updateTicket = useMutation(api.builder_gaps.updateTicket);
  const bulkUpdateStatus = useMutation(api.builder_gaps.bulkUpdateStatus);
  const removeTicket = useMutation(api.builder_gaps.remove);

  const filteredItems = useMemo(() => {
    const items = data?.items ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const haystack = [
        item.title,
        item.userGoal,
        item.whatAgentTried,
        item.missingCapability,
        item.suggestedFix ?? "",
        item.devNotes ?? "",
        item.reportedByAgentName,
        item.screenPath ?? "",
        BUILDER_GAP_MODULE_LABELS[item.module] ?? item.module,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [data?.items, search]);

  const standingItems = useMemo(() => data?.standingItems ?? [], [data?.standingItems]);
  const visibleIdSet = useMemo(() => new Set(filteredItems.map((item) => item._id)), [filteredItems]);
  const activeSelectedIds = useMemo(
    () => selectedIds.filter((id) => visibleIdSet.has(id as Id<"builderGapTickets">)),
    [selectedIds, visibleIdSet],
  );
  const selectedIdSet = useMemo(() => new Set(activeSelectedIds), [activeSelectedIds]);
  const selectedItems = useMemo(
    () => filteredItems.filter((item) => selectedIdSet.has(item._id)),
    [filteredItems, selectedIdSet],
  );
  const allVisibleSelected =
    filteredItems.length > 0 && activeSelectedIds.length === filteredItems.length;

  const toggleSelectTicket = (ticketId: string) => {
    setSelectedIds((prev) =>
      prev.includes(ticketId) ? prev.filter((id) => id !== ticketId) : [...prev, ticketId],
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredItems.map((item) => item._id));
    }
  };

  const copyTextWithFallback = async (
    text: string,
    opts: { successMessage: string; fallbackTitle: string; onSuccess?: () => void },
  ) => {
    try {
      await navigator.clipboard.writeText(text);
      opts.onSuccess?.();
      toast.success(opts.successMessage);
    } catch {
      setCopyFallbackBrief({ title: opts.fallbackTitle, text });
      toast.info("Clipboard blocked — copy the ready brief from the box");
    }
  };

  const handleBulkCopyForAgy = async () => {
    const sourceOrigin = typeof window !== "undefined" ? window.location.origin : undefined;
    if (selectedItems.length > 0) {
      const brief = formatBuilderGapBriefForAgy(selectedItems, {
        sourceOrigin,
        scopeLabel: `${selectedItems.length} selected ticket${selectedItems.length === 1 ? "" : "s"}`,
      });
      await copyTextWithFallback(brief, {
        successMessage: `Copied ${selectedItems.length} selected ticket${selectedItems.length === 1 ? "" : "s"} for Agy`,
        fallbackTitle: `Copy ${selectedItems.length} Selected Ticket${selectedItems.length === 1 ? "" : "s"}`,
        onSuccess: () => {
          setCopiedAll(true);
          window.setTimeout(() => setCopiedAll(false), 1800);
        },
      });
      return;
    }

    const targets = standingItems.length > 0 ? standingItems : filteredItems;
    if (targets.length === 0) {
      toast.info("No standing tickets to copy");
      return;
    }
    const isStandingScope = standingItems.length > 0;
    const brief = formatBuilderGapBriefForAgy(targets, {
      sourceOrigin,
      scopeLabel: isStandingScope
        ? "All standing tickets (Open + Planned + Built)"
        : `Current view (${statusFilter})`,
    });
    await copyTextWithFallback(brief, {
      successMessage: isStandingScope
        ? `Copied all ${targets.length} standing ticket${targets.length === 1 ? "" : "s"} for Agy`
        : `Copied ${targets.length} ticket${targets.length === 1 ? "" : "s"} for Agy`,
      fallbackTitle: isStandingScope
        ? `All Standing Builder Gaps (${targets.length})`
        : `Builder Gap Brief (${targets.length})`,
      onSuccess: () => {
        setCopiedAll(true);
        window.setTimeout(() => setCopiedAll(false), 1800);
      },
    });
  };

  const handleBulkStatusUpdate = async (status: BuilderGapStatus) => {
    if (selectedItems.length === 0) return;
    setBulkBusy(true);
    try {
      const res = await bulkUpdateStatus({
        ticketIds: selectedItems.map((item) => item._id),
        status,
      });
      setSelectedIds([]);
      toast.success(
        `Marked ${res.updatedCount} ticket${res.updatedCount === 1 ? "" : "s"} as ${status}`,
      );
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update selected tickets"));
    } finally {
      setBulkBusy(false);
    }
  };

  const handleCopyOne = async (ticket: (typeof filteredItems)[number]) => {
    const sourceOrigin = typeof window !== "undefined" ? window.location.origin : undefined;
    const brief = formatBuilderGapBriefForAgy([ticket], { sourceOrigin });
    await copyTextWithFallback(brief, {
      successMessage: "Copied handoff brief for Agy",
      fallbackTitle: ticket.title,
      onSuccess: () => {
        setCopiedId(ticket._id);
        window.setTimeout(
          () => setCopiedId((prev) => (prev === ticket._id ? null : prev)),
          1800,
        );
      },
    });
  };

  const handleCopyMission = async (mission: StressTestMission) => {
    try {
      await navigator.clipboard.writeText(mission.prompt);
      setCopiedMissionId(mission.id);
      toast.success("Stress-test prompt copied — paste it in GIA!");
      window.setTimeout(
        () => setCopiedMissionId((prev) => (prev === mission.id ? null : prev)),
        2000,
      );
    } catch {
      toast.error("Could not copy prompt");
    }
  };

  const handleStatusChange = async (
    ticketId: Id<"builderGapTickets">,
    status: BuilderGapStatus,
  ) => {
    setBusyTicketId(ticketId);
    try {
      await updateTicket({ ticketId, status });
      toast.success(`Status updated to ${status}`);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update ticket status"));
    } finally {
      setBusyTicketId(null);
    }
  };

  const handleSaveNotes = async (ticketId: Id<"builderGapTickets">, value: string) => {
    setSavingNotesId(ticketId);
    try {
      await updateTicket({ ticketId, devNotes: value });
      setNotesDraftById((prev) => {
        const next = { ...prev };
        delete next[ticketId];
        return next;
      });
      toast.success("Notes saved");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save notes"));
    } finally {
      setSavingNotesId(null);
    }
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await createManual({
        title: manualForm.title,
        module: manualForm.module,
        severity: manualForm.severity,
        ...(manualForm.screenPath.trim() ? { screenPath: manualForm.screenPath.trim() } : {}),
        userGoal: manualForm.userGoal,
        whatAgentTried: manualForm.whatAgentTried,
        missingCapability: manualForm.missingCapability,
        ...(manualForm.suggestedFix.trim()
          ? { suggestedFix: manualForm.suggestedFix.trim() }
          : {}),
        ...(defaultWorkspaceId ? { workspaceId: defaultWorkspaceId } : {}),
      });
      toast.success("Builder gap logged");
      setCreateOpen(false);
      setManualForm({
        title: "",
        module: "landing_page_studio",
        severity: "high",
        screenPath: "",
        userGoal: "",
        whatAgentTried: "",
        missingCapability: "",
        suggestedFix: "",
      });
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not log builder gap"));
    } finally {
      setCreating(false);
    }
  };

  if (data === undefined) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-44 w-full rounded-xl" />
        <Skeleton className="h-44 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Calm Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold tracking-tight">Builder Gap Inbox</h2>
            <Badge variant="outline" className="text-[10px] font-medium">
              Dev / Admin Only
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Capability gaps logged automatically by in-app AI agents when they hit missing tools or
            controls. Copy a brief or simply ask Agy to inspect this inbox and build the fixes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setMissionsOpen(true)}
            className="h-8 cursor-pointer gap-1.5 text-xs"
          >
            <FlaskConical className="size-3.5" />
            Stress-Test Missions
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setCreateOpen(true)}
            className="h-8 cursor-pointer gap-1.5 text-xs"
          >
            <Plus className="size-3.5" />
            Log Gap
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={
              selectedItems.length === 0 &&
              standingItems.length === 0 &&
              filteredItems.length === 0
            }
            onClick={() => void handleBulkCopyForAgy()}
            className="h-8 cursor-pointer gap-1.5 text-xs"
          >
            {copiedAll ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
            {copiedAll
              ? "Copied for Agy"
              : selectedItems.length > 0
                ? `Copy Selected (${selectedItems.length})`
                : standingItems.length > 0
                  ? `Copy All Standing (${standingItems.length})`
                  : `Copy View (${filteredItems.length})`}
          </Button>
        </div>
      </div>

      {/* Calm Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {filteredItems.length > 0 && (
          <label className="flex h-8 cursor-pointer items-center gap-2 rounded-md border border-border/70 px-2.5 text-xs text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground">
            <Checkbox
              checked={allVisibleSelected}
              onCheckedChange={toggleSelectAllVisible}
              aria-label="Select all visible tickets"
            />
            <span className="select-none">Select all</span>
          </label>
        )}

        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search gaps, tools, screens, or agents..."
            className="h-8 pl-8 text-xs"
          />
        </div>

        <Select
          value={moduleFilter}
          onValueChange={(v) => setModuleFilter(v as BuilderGapModule | "all")}
        >
          <SelectTrigger className="h-8 w-44 text-xs">
            <SelectValue placeholder="All Modules" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Modules</SelectItem>
            {BUILDER_GAP_MODULES.map((m) => (
              <SelectItem key={m.value} value={m.value}>
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={severityFilter}
          onValueChange={(v) => setSeverityFilter(v as BuilderGapSeverity | "all")}
        >
          <SelectTrigger className="h-8 w-36 text-xs">
            <SelectValue placeholder="All Severities" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Severities</SelectItem>
            <SelectItem value="critical">Critical</SelectItem>
            <SelectItem value="high">High</SelectItem>
            <SelectItem value="medium">Medium</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Calm Selection Bar (only visible when tickets are checked) */}
      {selectedItems.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/80 bg-muted/35 px-3 py-2 text-xs">
          <span className="font-medium text-foreground">
            {selectedItems.length} ticket{selectedItems.length === 1 ? "" : "s"} selected
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={bulkBusy}
              onClick={() => void handleBulkCopyForAgy()}
              className="h-7 cursor-pointer gap-1.5 text-xs"
            >
              <Copy className="size-3" />
              Copy Selected for Agy
            </Button>
            {statusFilter !== "planned" && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={bulkBusy}
                onClick={() => void handleBulkStatusUpdate("planned")}
                className="h-7 cursor-pointer text-xs"
              >
                Mark Planned
              </Button>
            )}
            {statusFilter !== "verified" && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={bulkBusy}
                onClick={() => void handleBulkStatusUpdate("verified")}
                className="h-7 cursor-pointer text-xs"
              >
                Mark Verified
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={bulkBusy}
              onClick={() => setSelectedIds([])}
              className="h-7 cursor-pointer text-xs text-muted-foreground"
            >
              Clear
            </Button>
          </div>
        </div>
      )}

      {/* Ticket List */}
      {filteredItems.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
            <div className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Wrench className="size-4" />
            </div>
            <div className="max-w-md space-y-1">
              <p className="text-sm font-medium text-foreground">
                No {statusFilter === "all" ? "" : `${statusFilter} `}builder gaps here
              </p>
              <p className="text-xs text-muted-foreground">
                Ask any in-app agent (like GIA) to stress-test a studio or try a tough
                workflow — whenever it hits a missing tool, it logs a structured ticket straight
                here for Agy.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setMissionsOpen(true)}
                className="h-8 cursor-pointer gap-1.5 text-xs"
              >
                <Sparkles className="size-3.5" />
                Pick a Stress-Test Mission
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setCreateOpen(true)}
                className="h-8 cursor-pointer gap-1.5 text-xs"
              >
                <Plus className="size-3.5" />
                Log Gap Manually
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((ticket) => {
            const modLabel = BUILDER_GAP_MODULE_LABELS[ticket.module] ?? ticket.module;
            const nextStep = nextStatusAction(ticket.status);
            const hasNotesDraft = Object.prototype.hasOwnProperty.call(
              notesDraftById,
              ticket._id,
            );
            const notesValue = hasNotesDraft
              ? notesDraftById[ticket._id]!
              : (ticket.devNotes ?? "");
            const notesDirty = hasNotesDraft && notesValue !== (ticket.devNotes ?? "");

            return (
              <Card
                key={ticket._id}
                className={`overflow-hidden border-border/80 transition-colors ${
                  selectedIdSet.has(ticket._id)
                    ? "border-primary/50 bg-primary/[0.02]"
                    : ""
                }`}
              >
                <CardContent className="space-y-3 p-4">
                  {/* Top metadata row */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <Checkbox
                        checked={selectedIdSet.has(ticket._id)}
                        onCheckedChange={() => toggleSelectTicket(ticket._id)}
                        aria-label={`Select ticket ${ticket.title}`}
                        className="mt-1"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            variant="outline"
                            className={`text-[10px] capitalize ${severityBadgeClass(ticket.severity)}`}
                          >
                            {ticket.severity}
                          </Badge>
                          <Badge variant="secondary" className="text-[10px] font-normal">
                            {modLabel}
                          </Badge>
                          <span className="text-[11px] text-muted-foreground">
                            by <span className="font-medium text-foreground/80">{ticket.reportedByAgentName}</span>
                            {" · "}
                            {formatRelativeDate(ticket.createdAt)}
                          </span>
                        </div>
                        <h3 className="text-sm font-semibold text-foreground">{ticket.title}</h3>
                        {(ticket.screenTitle || ticket.screenPath || ticket.workspaceName) && (
                          <p className="text-[11px] text-muted-foreground">
                            {[ticket.workspaceName, ticket.screenTitle, ticket.screenPath]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <Select
                        value={ticket.status}
                        disabled={busyTicketId === ticket._id}
                        onValueChange={(v) =>
                          void handleStatusChange(ticket._id, v as BuilderGapStatus)
                        }
                      >
                        <SelectTrigger className="h-7 w-28 text-xs capitalize">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="open">Open</SelectItem>
                          <SelectItem value="planned">Planned</SelectItem>
                          <SelectItem value="built">Built</SelectItem>
                          <SelectItem value="verified">Verified</SelectItem>
                          <SelectItem value="dismissed">Dismissed</SelectItem>
                        </SelectContent>
                      </Select>

                      <ConfirmDeleteButton
                        itemName={ticket.title}
                        itemType="builder gap ticket"
                        onConfirm={async () => {
                          await removeTicket({ ticketId: ticket._id });
                          toast.success("Builder gap ticket deleted");
                        }}
                        className="size-7 cursor-pointer text-muted-foreground hover:text-destructive"
                      />
                    </div>
                  </div>

                  {/* Structured Spec Grid */}
                  <div className="grid gap-2.5 rounded-lg border border-border/60 bg-muted/25 p-3 text-xs md:grid-cols-2">
                    <div className="space-y-0.5">
                      <p className="text-[11px] font-medium text-muted-foreground">Goal</p>
                      <p className="leading-relaxed text-foreground/90 whitespace-pre-wrap">
                        {ticket.userGoal}
                      </p>
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-[11px] font-medium text-muted-foreground">
                        What was tried
                      </p>
                      <p className="leading-relaxed text-foreground/90 whitespace-pre-wrap">
                        {ticket.whatAgentTried}
                      </p>
                    </div>
                    <div className="space-y-0.5 md:col-span-2">
                      <p className="text-[11px] font-medium text-primary">
                        Missing capability (for Agy)
                      </p>
                      <p className="leading-relaxed font-medium text-foreground whitespace-pre-wrap">
                        {ticket.missingCapability}
                      </p>
                    </div>
                    {ticket.suggestedFix && (
                      <div className="space-y-0.5 md:col-span-2">
                        <p className="text-[11px] font-medium text-muted-foreground">
                          Suggested fix
                        </p>
                        <p className="leading-relaxed text-foreground/85 whitespace-pre-wrap">
                          {ticket.suggestedFix}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Dev / Agy Notes + Actions */}
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div className="min-w-60 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <Label
                          htmlFor={`notes-${ticket._id}`}
                          className="text-[11px] font-medium text-muted-foreground"
                        >
                          Builder / Agy Notes
                        </Label>
                        {notesDirty && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={savingNotesId === ticket._id}
                            onClick={() => void handleSaveNotes(ticket._id, notesValue)}
                            className="h-5 cursor-pointer px-1.5 text-[11px] text-primary"
                          >
                            {savingNotesId === ticket._id ? (
                              <Spinner className="mr-1 size-3" />
                            ) : null}
                            Save notes
                          </Button>
                        )}
                      </div>
                      <Input
                        id={`notes-${ticket._id}`}
                        value={notesValue}
                        onChange={(e) =>
                          setNotesDraftById((prev) => ({
                            ...prev,
                            [ticket._id]: e.target.value,
                          }))
                        }
                        onBlur={() => {
                          if (notesDirty) {
                            void handleSaveNotes(ticket._id, notesValue);
                          }
                        }}
                        placeholder="Add decision, commit hash, or verification notes..."
                        className="h-8 text-xs"
                      />
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleCopyOne(ticket)}
                        className="h-8 cursor-pointer gap-1.5 text-xs"
                      >
                        {copiedId === ticket._id ? (
                          <Check className="size-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="size-3.5" />
                        )}
                        {copiedId === ticket._id ? "Copied" : "Copy for Agy"}
                      </Button>
                      {nextStep && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={busyTicketId === ticket._id}
                          onClick={() => void handleStatusChange(ticket._id, nextStep.next)}
                          className="h-8 cursor-pointer gap-1 text-xs"
                        >
                          {nextStep.label}
                          <ArrowRight className="size-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Stress-Test Mission Presets Dialog */}
      <Dialog open={missionsOpen} onOpenChange={setMissionsOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <FlaskConical className="size-4 text-primary" />
              Stress-Test Missions (In-App QA Loop)
            </DialogTitle>
            <DialogDescription className="text-xs">
              Copy a mission prompt, open the studio, and paste it to GIA. Every real
              missing tool or broken control gets logged straight into this inbox for Agy.
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-[60vh] space-y-2.5 overflow-y-auto pr-1">
            {STRESS_TEST_MISSIONS.map((mission) => (
              <div
                key={mission.id}
                className="space-y-2 rounded-xl border border-border/80 bg-muted/20 p-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-foreground">{mission.title}</p>
                    <p className="text-xs text-muted-foreground">{mission.subtitle}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleCopyMission(mission)}
                      className="h-7 cursor-pointer gap-1 text-xs"
                    >
                      {copiedMissionId === mission.id ? (
                        <Check className="size-3 text-emerald-500" />
                      ) : (
                        <Copy className="size-3" />
                      )}
                      {copiedMissionId === mission.id ? "Copied" : "Copy Prompt"}
                    </Button>
                    {defaultWorkspaceId && (
                      <Button asChild size="sm" variant="ghost" className="h-7 gap-1 text-xs">
                        <Link to={`/w/${defaultWorkspaceId}/${mission.pathSuffix}`}>
                          Open Studio
                          <ExternalLink className="size-3" />
                        </Link>
                      </Button>
                    )}
                  </div>
                </div>
                <p className="rounded-lg bg-background/80 px-2.5 py-2 text-[11px] leading-relaxed text-muted-foreground">
                  {mission.prompt}
                </p>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Manual Log Gap Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base">Log Capability Gap for Agy</DialogTitle>
            <DialogDescription className="text-xs">
              Record a missing tool, broken control, or workflow limitation so Agy can build it.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void handleCreateManual(e)} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="gap-title" className="text-xs">
                Title
              </Label>
              <Input
                id="gap-title"
                required
                value={manualForm.title}
                onChange={(e) => setManualForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="e.g. No 2-column split layout control in Landing Page Studio"
                className="h-8 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <Label className="text-xs">Module</Label>
                <Select
                  value={manualForm.module}
                  onValueChange={(v) =>
                    setManualForm((f) => ({ ...f, module: v as BuilderGapModule }))
                  }
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BUILDER_GAP_MODULES.map((m) => (
                      <SelectItem key={m.value} value={m.value}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Severity</Label>
                <Select
                  value={manualForm.severity}
                  onValueChange={(v) =>
                    setManualForm((f) => ({ ...f, severity: v as BuilderGapSeverity }))
                  }
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="critical">Critical</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="gap-goal" className="text-xs">
                User goal
              </Label>
              <Textarea
                id="gap-goal"
                required
                rows={2}
                value={manualForm.userGoal}
                onChange={(e) => setManualForm((f) => ({ ...f, userGoal: e.target.value }))}
                placeholder="What were you or the agent trying to accomplish?"
                className="text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="gap-tried" className="text-xs">
                What was tried
              </Label>
              <Textarea
                id="gap-tried"
                required
                rows={2}
                value={manualForm.whatAgentTried}
                onChange={(e) => setManualForm((f) => ({ ...f, whatAgentTried: e.target.value }))}
                placeholder="Which tool, button, or prompt was tried and how did it fall short?"
                className="text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="gap-missing" className="text-xs">
                Missing capability (exact tool or UI control)
              </Label>
              <Textarea
                id="gap-missing"
                required
                rows={2}
                value={manualForm.missingCapability}
                onChange={(e) =>
                  setManualForm((f) => ({ ...f, missingCapability: e.target.value }))
                }
                placeholder="What exact tool, parameter, or inspector control should Agy build?"
                className="text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="gap-fix" className="text-xs">
                Suggested fix (optional)
              </Label>
              <Input
                id="gap-fix"
                value={manualForm.suggestedFix}
                onChange={(e) => setManualForm((f) => ({ ...f, suggestedFix: e.target.value }))}
                placeholder="Optional UX or implementation hint for Agy"
                className="h-8 text-xs"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={creating}
                onClick={() => setCreateOpen(false)}
                className="cursor-pointer text-xs"
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={creating} className="cursor-pointer text-xs">
                {creating && <Spinner className="mr-1.5 size-3" />}
                Save Gap Ticket
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Clipboard Fallback Copy Dialog */}
      <Dialog
        open={copyFallbackBrief !== null}
        onOpenChange={(open) => {
          if (!open) setCopyFallbackBrief(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-base">
              {copyFallbackBrief?.title ?? "Copy Brief for Agy"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Press Ctrl+A then Ctrl+C (or Cmd+C) and paste straight into Agy chat.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            readOnly
            rows={14}
            value={copyFallbackBrief?.text ?? ""}
            onFocus={(e) => e.currentTarget.select()}
            className="font-mono text-xs"
          />
          <DialogFooter>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setCopyFallbackBrief(null)}
              className="cursor-pointer text-xs"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
