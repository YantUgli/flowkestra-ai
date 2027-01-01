import { useMemo, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckSquare,
  Clock,
  Copy,
  Kanban,
  LifeBuoy,
  MessageSquare,
  Plus,
  Sparkles,
  Trash2,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { normalizeUtmSlug } from "@/convex/lib/campaign_templates.ts";
import { ConfirmDeleteDialog } from "@/components/confirm-delete.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu.tsx";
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
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import {
  CALM_CARD_CLASS,
  CALM_INTERACTIVE_CARD_CLASS,
  ContactAvatar,
  StagePill,
  TagBadge,
  buildTagColorMap,
  formatDealMoney,
  isTaskOverdue,
} from "./crm-shared-ui.tsx";
import { CompanyCombobox, CompanyPillButton } from "./company-combobox.tsx";
import {
  CalmFilterPopoverButton,
  CalmSearchPopover,
  CalmToolbarHeader,
  CalmTooltipIconButton,
  CalmViewModeSwitch,
} from "./crm-toolbar-controls.tsx";
import SupportTicketsBoard from "./support-tickets-board.tsx";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function getStageDurationLabel(iso: string): { label: string; isStuck: boolean } {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return { label: "—", isStuck: false };
  const diffMs = Math.max(0, Date.now() - ts);
  const days = Math.floor(diffMs / (24 * 60 * 60 * 1000));
  if (days >= 1) {
    return { label: `${days}d in stage`, isStuck: diffMs > SEVEN_DAYS_MS };
  }
  const hours = Math.floor(diffMs / (60 * 60 * 1000));
  if (hours >= 1) return { label: `${hours}h in stage`, isStuck: false };
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  return { label: `${mins}m in stage`, isStuck: false };
}

export default function PipelineTab({
  workspaceId,
  onOpenChat,
  onOpenContact360,
  onOpenCompany360,
  onAskCopilot,
  highlightContactId,
  pipelineView = "sales",
  onPipelineViewChange,
  onOpenTicket,
}: {
  workspaceId: Id<"workspaces">;
  onOpenChat: (contactId: Id<"crmContacts">) => void;
  onOpenContact360?: (contactId: Id<"crmContacts">, orderedIds?: Id<"crmContacts">[]) => void;
  onOpenCompany360?: (companyId: Id<"crmCompanies">) => void;
  onAskCopilot?: (prompt: string) => void;
  highlightContactId?: string | null;
  pipelineView?: "sales" | "tickets";
  onPipelineViewChange?: (view: "sales" | "tickets") => void;
  onOpenTicket?: (ticketId: Id<"crmTickets">) => void;
}) {
  const [searchParams] = useSearchParams();
  const urlUtm = searchParams.get("utm")?.trim() || null;
  const urlCampaignName = searchParams.get("campaignName")?.trim() || null;
  const normalizedUrlUtm = useMemo(() => normalizeUtmSlug(urlUtm), [urlUtm]);
  const [dismissedUtm, setDismissedUtm] = useState<string | null>(null);
  const campaignUtmFilterActive = Boolean(
    normalizedUrlUtm && dismissedUtm !== normalizedUrlUtm,
  );

  const [localPipelineView, setLocalPipelineView] = useState<"sales" | "tickets">("sales");
  const activeView = onPipelineViewChange ? pipelineView : localPipelineView;
  const setActiveView = (next: "sales" | "tickets") => {
    if (onPipelineViewChange) onPipelineViewChange(next);
    else setLocalPipelineView(next);
  };

  const ticketSummary = useQuery(api.crm_tickets.getTicketSummary, { workspaceId });
  const pipelines = useQuery(api.crm.listPipelines, { workspaceId });
  const membersData = useQuery(api.members.list, { workspaceId });
  const workspaceTagsData = useQuery(api.crm.listWorkspaceTags, { workspaceId });
  const tagColorMap = useMemo(
    () => buildTagColorMap(workspaceTagsData?.tags),
    [workspaceTagsData?.tags],
  );
  const openTasks = useQuery(api.crm.listTasks, {
    workspaceId,
    includeCompleted: false,
  });
  const pendingSuggestions = useQuery(api.crm.listStageSuggestions, {
    workspaceId,
    status: "pending",
  });

  const [selectedPipelineId, setSelectedPipelineId] =
    useState<Id<"crmPipelines"> | null>(null);
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"board" | "table">("board");
  const [ownerFilter, setOwnerFilter] = useState<string>("all");
  const [tagFilter, setTagFilter] = useState<string>("all");
  const [needsAttentionOnly, setNeedsAttentionOnly] = useState(false);
  const [deleteTargetContact, setDeleteTargetContact] = useState<{
    id: Id<"crmContacts">;
    name: string;
  } | null>(null);
  const [draggedContactId, setDraggedContactId] =
    useState<Id<"crmContacts"> | null>(null);
  const [dragOverStageId, setDragOverStageId] = useState<string | null>(null);
  const [scanningSuggestions, setScanningSuggestions] = useState(false);
  const [resolvingSuggestionId, setResolvingSuggestionId] =
    useState<Id<"crmStageSuggestions"> | null>(null);

  // Add Lead Dialog
  const [addLeadOpen, setAddLeadOpen] = useState(false);
  const [leadName, setLeadName] = useState("");
  const [leadPhone, setLeadPhone] = useState("");
  const [leadEmail, setLeadEmail] = useState("");
  const [leadCompany, setLeadCompany] = useState("");
  const [leadCompanyId, setLeadCompanyId] = useState<Id<"crmCompanies"> | undefined>(
    undefined,
  );
  const [leadStageId, setLeadStageId] = useState("");
  const [leadValue, setLeadValue] = useState("");
  const [leadTags, setLeadTags] = useState("");
  const [leadOwnerId, setLeadOwnerId] = useState<string>("unassigned");
  const [leadNotes, setLeadNotes] = useState("");
  const [savingLead, setSavingLead] = useState(false);

  // Quick Add Task Dialog
  const [taskTargetContact, setTaskTargetContact] = useState<{
    id: Id<"crmContacts">;
    name: string;
  } | null>(null);
  const [quickTaskTitle, setQuickTaskTitle] = useState("");
  const [quickTaskDue, setQuickTaskDue] = useState("");
  const [savingTask, setSavingTask] = useState(false);

  const createContact = useMutation(api.crm.createContact);
  const updateContact = useMutation(api.crm.updateContact);
  const deleteContact = useMutation(api.crm.deleteContact);
  const moveContactStage = useMutation(api.crm.moveContactStage);
  const createTask = useMutation(api.crm.createTask);
  const upsertPipeline = useMutation(api.crm.upsertPipeline);
  const [newPipelineOpen, setNewPipelineOpen] = useState(false);
  const [newPipelineName, setNewPipelineName] = useState("");
  const [savingPipeline, setSavingPipeline] = useState(false);
  const resolveStageSuggestion = useMutation(api.crm.resolveStageSuggestion);
  const scanStageSuggestions = useAction(api.crm_ai.scanStageSuggestions);

  const activePipeline = useMemo(() => {
    if (!pipelines || pipelines.length === 0) return null;
    if (selectedPipelineId) {
      const found = pipelines.find((p) => p._id === selectedPipelineId);
      if (found) return found;
    }
    return pipelines.find((p) => p.isDefault) ?? pipelines[0];
  }, [pipelines, selectedPipelineId]);

  const contacts = useQuery(
    api.crm.listContacts,
    activePipeline
      ? {
          workspaceId,
          pipelineId: activePipeline._id,
          search: search.trim() || undefined,
        }
      : "skip",
  );

  const memberNameMap = useMemo(() => {
    const map = new Map<Id<"users">, string>();
    for (const m of membersData?.members ?? []) {
      map.set(m.userId, m.name || m.email || "Member");
    }
    return map;
  }, [membersData]);

  const taskCountByContact = useMemo(() => {
    const map = new Map<Id<"crmContacts">, number>();
    for (const t of openTasks ?? []) {
      if (!t.contactId) continue;
      map.set(t.contactId, (map.get(t.contactId) ?? 0) + 1);
    }
    return map;
  }, [openTasks]);

  const sortedStages = useMemo(
    () =>
      (activePipeline?.stages ?? []).slice().sort((a, b) => a.order - b.order),
    [activePipeline],
  );

  const stageNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of pipelines ?? []) {
      for (const s of p.stages) {
        if (!map.has(s.id)) {
          map.set(s.id, s.name);
        }
      }
    }
    return map;
  }, [pipelines]);

  const overdueContactIds = useMemo(() => {
    const set = new Set<Id<"crmContacts">>();
    for (const t of openTasks ?? []) {
      if (t.contactId && isTaskOverdue(t.dueAt)) {
        set.add(t.contactId);
      }
    }
    return set;
  }, [openTasks]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const c of contacts ?? []) {
      for (const tag of c.tags) set.add(tag);
    }
    return Array.from(set).sort();
  }, [contacts]);

  const filteredContacts = useMemo(() => {
    return (contacts ?? []).filter((c) => {
      if (campaignUtmFilterActive) {
        if (normalizeUtmSlug(c.utmCampaign) !== normalizedUrlUtm) {
          return false;
        }
      }
      if (ownerFilter === "unassigned" && c.assignedTo) return false;
      if (ownerFilter !== "all" && ownerFilter !== "unassigned" && c.assignedTo !== ownerFilter) {
        return false;
      }
      if (tagFilter !== "all" && !c.tags.includes(tagFilter)) return false;
      if (needsAttentionOnly) {
        const isTerminal = c.stageId === "won" || c.stageId === "lost";
        const isStuck = !isTerminal && getStageDurationLabel(c.updatedAt).isStuck;
        const hasOverdue = overdueContactIds.has(c._id);
        if (!isStuck && !hasOverdue) return false;
      }
      return true;
    });
  }, [
    contacts,
    campaignUtmFilterActive,
    normalizedUrlUtm,
    ownerFilter,
    tagFilter,
    needsAttentionOnly,
    overdueContactIds,
  ]);

  const orderedContactIds = useMemo(
    () => filteredContacts.map((c) => c._id),
    [filteredContacts],
  );

  const stats = useMemo(() => {
    const list = contacts ?? [];
    const total = list.length;
    const wonCount = list.filter((c) => c.stageId === "won").length;
    const conversionPct = total > 0 ? Math.round((wonCount / total) * 100) : 0;
    const openPipelineValue = list
      .filter((c) => c.stageId !== "lost" && c.stageId !== "won")
      .reduce((acc, c) => acc + (c.dealValue ?? 0), 0);
    const wonValue = list
      .filter((c) => c.stageId === "won")
      .reduce((acc, c) => acc + (c.dealValue ?? 0), 0);
    const currency = list.find((c) => c.currency)?.currency ?? "USD";
    const stuckCount = list.filter((c) => {
      if (c.stageId === "won" || c.stageId === "lost") return false;
      return getStageDurationLabel(c.updatedAt).isStuck;
    }).length;
    const overdueCount = (openTasks ?? []).filter((t) =>
      isTaskOverdue(t.dueAt),
    ).length;
    return {
      total,
      conversionPct,
      openPipelineValue,
      wonValue,
      currency,
      stuckCount,
      openTasksCount: (openTasks ?? []).length,
      overdueCount,
    };
  }, [contacts, openTasks]);

  const handleScanChats = async () => {
    setScanningSuggestions(true);
    try {
      const res = await scanStageSuggestions({ workspaceId });
      if (res.created > 0) {
        toast.success(
          `Found ${res.created} stage suggestion${res.created === 1 ? "" : "s"} from ${res.scanned} chat${res.scanned === 1 ? "" : "s"}`,
        );
      } else {
        toast.info(
          `Scanned ${res.scanned} chat${res.scanned === 1 ? "" : "s"} — no new stage changes suggested`,
        );
      }
    } catch (error) {
      toast.error(
        getErrorMessage(error, "Could not scan chats for stage suggestions"),
      );
    } finally {
      setScanningSuggestions(false);
    }
  };

  const handleResolveSuggestion = async (
    suggestionId: Id<"crmStageSuggestions">,
    decision: "approved" | "dismissed",
  ) => {
    setResolvingSuggestionId(suggestionId);
    try {
      await resolveStageSuggestion({ suggestionId, decision, workspaceId });
      toast.success(
        decision === "approved"
          ? "Stage updated from AI suggestion"
          : "Suggestion dismissed",
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not resolve suggestion"));
    } finally {
      setResolvingSuggestionId(null);
    }
  };

  const handleMoveStage = async (
    contactId: Id<"crmContacts">,
    stageId: string,
  ) => {
    if (!activePipeline) return;
    try {
      await moveContactStage({
        contactId,
        stageId,
        pipelineId: activePipeline._id,
        workspaceId,
      });
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not move lead"));
    }
  };

  const handleOpenAddLead = (presetStageId?: string) => {
    setLeadName("");
    setLeadPhone("");
    setLeadEmail("");
    setLeadCompany("");
    setLeadCompanyId(undefined);
    setLeadStageId(presetStageId ?? sortedStages[0]?.id ?? "new_lead");
    setLeadValue("");
    setLeadTags("");
    setLeadOwnerId("unassigned");
    setLeadNotes("");
    setAddLeadOpen(true);
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadName.trim() || !activePipeline) return;
    setSavingLead(true);
    try {
      const parsedValue = leadValue.trim() ? Number(leadValue) : undefined;
      const tags = leadTags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      await createContact({
        workspaceId,
        name: leadName.trim(),
        phone: leadPhone.trim() || undefined,
        email: leadEmail.trim() || undefined,
        company: leadCompany.trim() || undefined,
        companyId: leadCompanyId,
        pipelineId: activePipeline._id,
        stageId: leadStageId || sortedStages[0]?.id,
        dealValue:
          parsedValue !== undefined && Number.isFinite(parsedValue)
            ? parsedValue
            : undefined,
        tags,
        assignedTo:
          leadOwnerId !== "unassigned"
            ? (leadOwnerId as Id<"users">)
            : undefined,
        notes: leadNotes.trim() || undefined,
        source: "manual",
      });
      toast.success("Lead added to pipeline");
      setAddLeadOpen(false);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not add lead"));
    } finally {
      setSavingLead(false);
    }
  };

  const handleCreateQuickTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTargetContact || !quickTaskTitle.trim()) return;
    setSavingTask(true);
    try {
      await createTask({
        workspaceId,
        contactId: taskTargetContact.id,
        title: quickTaskTitle.trim(),
        dueAt: quickTaskDue.trim() || undefined,
      });
      toast.success("Follow-up task added");
      setTaskTargetContact(null);
      setQuickTaskTitle("");
      setQuickTaskDue("");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not add task"));
    } finally {
      setSavingTask(false);
    }
  };

  if (pipelines === undefined) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner className="size-6" />
      </div>
    );
  }

  const pipelineSelectorNode = (
    <Select
      value={
        activeView === "tickets"
          ? "__tickets__"
          : (activePipeline?._id ?? "")
      }
      onValueChange={(val) => {
        if (val === "__new_pipeline__") {
          setNewPipelineOpen(true);
          return;
        }
        if (val === "__tickets__") {
          setActiveView("tickets");
          return;
        }
        setSelectedPipelineId(val as Id<"crmPipelines">);
        setActiveView("sales");
      }}
    >
      <SelectTrigger
        size="sm"
        aria-label="Select pipeline"
        className="h-8 min-w-[175px] border-border/75 bg-card/45 text-xs font-medium hover:border-foreground/25 hover:bg-card/75"
      >
        <SelectValue placeholder="Select pipeline" />
      </SelectTrigger>
      <SelectContent align="start">
        {pipelines.map((p) => (
          <SelectItem key={p._id} value={p._id} className="text-xs">
            <span className="inline-flex items-center gap-2">
              <Kanban className="size-3.5 text-muted-foreground" />
              <span>{p.name}</span>
            </span>
          </SelectItem>
        ))}
        <SelectSeparator />
        <SelectItem value="__tickets__" className="text-xs">
          <span className="inline-flex items-center gap-2">
            <LifeBuoy className="size-3.5 text-muted-foreground" />
            <span>Support Tickets</span>
            {ticketSummary && ticketSummary.openCount > 0 && (
              <span
                className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold tabular-nums ${
                  ticketSummary.needsReviewCount > 0 || ticketSummary.overdueCount > 0
                    ? "bg-amber-500/20 text-amber-600 dark:text-amber-300"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {ticketSummary.openCount}
              </span>
            )}
          </span>
        </SelectItem>
        <SelectSeparator />
        <SelectItem
          value="__new_pipeline__"
          className="text-xs text-muted-foreground focus:text-foreground"
        >
          <span className="inline-flex items-center gap-2">
            <Plus className="size-3.5" />
            <span>Create New Pipeline</span>
          </span>
        </SelectItem>
      </SelectContent>
    </Select>
  );

  const activeDealFilterCount =
    Number(ownerFilter !== "all") +
    Number(tagFilter !== "all") +
    Number(needsAttentionOnly);

  return (
    <div className="flex h-full min-h-0 flex-col">
      {activeView === "tickets" ? (
        <div className="min-h-0 flex-1 overflow-hidden">
          <SupportTicketsBoard
            workspaceId={workspaceId}
            pipelineSelector={pipelineSelectorNode}
            onOpenChat={onOpenChat}
            onOpenContact360={onOpenContact360}
            onOpenTicket={(id) => onOpenTicket?.(id)}
            onAskCopilot={onAskCopilot}
          />
        </div>
      ) : (
        <>
          {/* Unified 1-Row Pipeline Bar */}
          <CalmToolbarHeader
            left={
              <>
                {pipelineSelectorNode}
                {campaignUtmFilterActive && (
                  <span className="inline-flex h-7 max-w-[220px] items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 pl-2.5 pr-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                    <span className="truncate">
                      Funnel: {urlCampaignName || urlUtm}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDismissedUtm(normalizedUrlUtm)}
                      aria-label="Clear campaign funnel filter"
                      title="Show all deals"
                      className="inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-amber-500/20"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                )}
                <div className="hidden items-center gap-2 truncate text-xs text-muted-foreground tabular-nums @3xl:flex">
                  {stats.openPipelineValue > 0 && (
                    <span>
                      Open{" "}
                      <strong className="font-semibold text-foreground">
                        {formatDealMoney(stats.openPipelineValue, stats.currency)}
                      </strong>
                    </span>
                  )}
                  <span>·</span>
                  <span className="text-emerald-600 dark:text-emerald-400">
                    Won {stats.conversionPct}%
                  </span>
                  {stats.overdueCount > 0 && (
                    <>
                      <span>·</span>
                      <span className="text-rose-500 dark:text-rose-400">
                        {stats.overdueCount} overdue
                      </span>
                    </>
                  )}
                </div>
              </>
            }
            right={
              <>
                <CalmViewModeSwitch
                  value={viewMode}
                  onValueChange={setViewMode}
                />

                <CalmTooltipIconButton
                  label={
                    scanningSuggestions
                      ? "Scanning chats..."
                      : "Scan chats for AI stage suggestions"
                  }
                  icon={
                    <Sparkles
                      className={`size-3.5 ${scanningSuggestions ? "animate-pulse" : ""}`}
                    />
                  }
                  disabled={scanningSuggestions}
                  onClick={() => void handleScanChats()}
                />

                <CalmSearchPopover
                  value={search}
                  onChange={setSearch}
                  placeholder="Search deals, contacts, companies..."
                  tooltipLabel="Search deals"
                />

                <CalmFilterPopoverButton
                  activeCount={activeDealFilterCount}
                  tooltipLabel="Filter deals"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">Filter Deals</span>
                    {activeDealFilterCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setOwnerFilter("all");
                          setTagFilter("all");
                          setNeedsAttentionOnly(false);
                        }}
                        className="cursor-pointer text-[11px] text-muted-foreground hover:text-foreground"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[11px] text-muted-foreground">Owner</Label>
                    <Select value={ownerFilter} onValueChange={setOwnerFilter}>
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="All owners" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Owners</SelectItem>
                        <SelectItem value="unassigned">Unassigned</SelectItem>
                        {(membersData?.members ?? []).map((m) => (
                          <SelectItem key={m.userId} value={m.userId}>
                            {m.name || m.email || "Member"}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {allTags.length > 0 && (
                    <div className="space-y-1.5">
                      <Label className="text-[11px] text-muted-foreground">Tag</Label>
                      <Select value={tagFilter} onValueChange={setTagFilter}>
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue placeholder="All tags" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Tags</SelectItem>
                          {allTags.map((t) => (
                            <SelectItem key={t} value={t}>
                              {t}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setNeedsAttentionOnly((v) => !v)}
                    className={`flex w-full cursor-pointer items-center justify-between rounded-md border px-2.5 py-1.5 text-xs transition-colors ${
                      needsAttentionOnly
                        ? "border-amber-500/45 bg-amber-500/10 text-amber-600 dark:text-amber-300"
                        : "border-border/70 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <AlertCircle className="size-3.5" />
                      Needs Attention ({stats.stuckCount})
                    </span>
                    {needsAttentionOnly && <Check className="size-3.5" />}
                  </button>
                </CalmFilterPopoverButton>

                <CalmTooltipIconButton
                  variant="ink"
                  label="Add Lead"
                  icon={<Plus className="size-4" />}
                  onClick={() => handleOpenAddLead()}
                />
              </>
            }
          />

          {/* Quiet AI Stage Suggestions Strip */}
          {pendingSuggestions && pendingSuggestions.length > 0 && (
            <div className="divide-y divide-border/50 border-b border-border/70 bg-card/30">
              {pendingSuggestions.map((s) => {
                const isResolving = resolvingSuggestionId === s._id;
                const fromName = stageNameMap.get(s.fromStageId) ?? s.fromStageId;
                const toName = stageNameMap.get(s.toStageId) ?? s.toStageId;
                return (
                  <div
                    key={s._id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-2 text-xs"
                  >
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="size-1.5 shrink-0 rounded-full bg-sky-400" />
                      <span className="shrink-0 font-medium text-foreground">
                        {s.contact?.name ?? "Unknown contact"}
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-muted-foreground">
                        <span>{fromName}</span>
                        <ArrowRight className="size-3" />
                        <strong className="font-medium text-foreground">{toName}</strong>
                      </span>
                      <span className="min-w-0 truncate text-muted-foreground">
                        — {s.reason}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={isResolving}
                        onClick={() => void handleResolveSuggestion(s._id, "dismissed")}
                        className="h-7 cursor-pointer px-2 text-xs text-muted-foreground hover:text-foreground"
                      >
                        Dismiss
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isResolving}
                        onClick={() => void handleResolveSuggestion(s._id, "approved")}
                        className="h-7 cursor-pointer gap-1 border-border/80 bg-card/60 px-2.5 text-xs hover:bg-muted"
                      >
                        <Check className="size-3" />
                        <span>Approve Move</span>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

      {/* Kanban Columns or Deal Table */}
      <div className="min-h-0 flex-1 overflow-auto p-4">
        {contacts === undefined ? (
          <div className="flex h-full items-center justify-center">
            <Spinner className="size-6" />
          </div>
        ) : viewMode === "table" ? (
          <div className={CALM_CARD_CLASS}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Lead</TableHead>
                  <TableHead>Stage</TableHead>
                  <TableHead>Deal Value</TableHead>
                  <TableHead>Owner</TableHead>
                  <TableHead>Time in Stage</TableHead>
                  <TableHead>Tasks</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredContacts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="py-10 text-center text-xs text-muted-foreground">
                      No matching leads in this pipeline.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredContacts.map((contact) => {
                    const duration = getStageDurationLabel(contact.updatedAt);
                    const isTerminal = contact.stageId === "won" || contact.stageId === "lost";
                    const showStuck = duration.isStuck && !isTerminal;
                    const ownerName =
                      (contact.assignedTo ? memberNameMap.get(contact.assignedTo) : undefined) ??
                      contact.assignedOperatorName;
                    const openTaskCount = taskCountByContact.get(contact._id) ?? 0;
                    const isHighlighted = highlightContactId === contact._id;

                    return (
                      <ContextMenu key={contact._id}>
                        <ContextMenuTrigger asChild>
                          <TableRow
                            onDoubleClick={() => onOpenContact360?.(contact._id, orderedContactIds)}
                            className={`cursor-pointer ${isHighlighted ? "bg-primary/10" : ""}`}
                          >
                            <TableCell>
                              <div className="flex items-center gap-2.5 text-left">
                                <button
                                  type="button"
                                  onClick={() => onOpenContact360?.(contact._id, orderedContactIds)}
                                  className="shrink-0 cursor-pointer"
                                  aria-label={`Open ${contact.name} 360°`}
                                >
                                  <ContactAvatar
                                    name={contact.name}
                                    source={contact.source}
                                    size="sm"
                                  />
                                </button>
                                <div className="min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => onOpenContact360?.(contact._id, orderedContactIds)}
                                    className="block max-w-full cursor-pointer truncate text-left text-sm font-medium hover:underline"
                                  >
                                    {contact.name}
                                  </button>
                                  {(contact.company || contact.phone) && (
                                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                                      {contact.company && (
                                        <CompanyPillButton
                                          name={contact.company}
                                          companyId={contact.companyId}
                                          onOpenCompany={onOpenCompany360}
                                        />
                                      )}
                                      {contact.company && contact.phone && <span>·</span>}
                                      {contact.phone && <span>+{contact.phone}</span>}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </TableCell>
                            <TableCell>
                              <StagePill
                                stageId={contact.stageId}
                                stages={sortedStages}
                                compact
                                onChangeStage={(next) => void handleMoveStage(contact._id, next)}
                              />
                            </TableCell>
                            <TableCell className="text-xs font-medium tabular-nums">
                              {formatDealMoney(contact.dealValue, contact.currency) || "—"}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {ownerName ?? "Unassigned"}
                            </TableCell>
                            <TableCell>
                              <span
                                className={`text-xs tabular-nums ${
                                  showStuck
                                    ? "font-medium text-amber-600 dark:text-amber-400"
                                    : "text-muted-foreground"
                                }`}
                              >
                                {duration.label}
                              </span>
                            </TableCell>
                            <TableCell className="text-xs tabular-nums">
                              {openTaskCount > 0 ? openTaskCount : "—"}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-1">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => onOpenChat(contact._id)}
                                  className="h-7 cursor-pointer gap-1 px-2 text-xs"
                                >
                                  <MessageSquare className="size-3.5" />
                                  Chat
                                </Button>
                                {onOpenContact360 && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      onOpenContact360(contact._id, orderedContactIds)
                                    }
                                    className="h-7 cursor-pointer px-2 text-xs"
                                  >
                                    360°
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        </ContextMenuTrigger>
                        <ContextMenuContent className="w-56">
                          {onOpenContact360 && (
                            <ContextMenuItem
                              onSelect={() => onOpenContact360(contact._id, orderedContactIds)}
                            >
                              <User className="size-3.5" />
                              <span>Open Contact 360°</span>
                              <ContextMenuShortcut>2×Click</ContextMenuShortcut>
                            </ContextMenuItem>
                          )}
                          <ContextMenuItem onSelect={() => onOpenChat(contact._id)}>
                            <MessageSquare className="size-3.5" />
                            <span>Open WhatsApp Chat</span>
                          </ContextMenuItem>
                          <ContextMenuSub>
                            <ContextMenuSubTrigger>
                              <Kanban className="mr-2 size-3.5" />
                              <span>Move to Stage</span>
                            </ContextMenuSubTrigger>
                            <ContextMenuSubContent className="w-44">
                              {sortedStages.map((s) => (
                                <ContextMenuItem
                                  key={s.id}
                                  onSelect={() => void handleMoveStage(contact._id, s.id)}
                                >
                                  <span
                                    className="size-2 rounded-full"
                                    style={{ backgroundColor: s.color }}
                                  />
                                  <span>{s.name}</span>
                                  {contact.stageId === s.id && (
                                    <Check className="ml-auto size-3.5 text-primary" />
                                  )}
                                </ContextMenuItem>
                              ))}
                            </ContextMenuSubContent>
                          </ContextMenuSub>
                          <ContextMenuSub>
                            <ContextMenuSubTrigger>
                              <User className="mr-2 size-3.5" />
                              <span>Assign Owner</span>
                            </ContextMenuSubTrigger>
                            <ContextMenuSubContent className="w-44">
                              <ContextMenuItem
                                onSelect={async () => {
                                  await updateContact({
                                    contactId: contact._id,
                                    workspaceId,
                                    assignedTo: undefined,
                                  });
                                  toast.success("Owner unassigned");
                                }}
                              >
                                <span>Unassigned</span>
                              </ContextMenuItem>
                              {(membersData?.members ?? []).map((m) => (
                                <ContextMenuItem
                                  key={m.userId}
                                  onSelect={async () => {
                                    await updateContact({
                                      contactId: contact._id,
                                      workspaceId,
                                      assignedTo: m.userId,
                                    });
                                    toast.success(
                                      `Assigned to ${m.name || m.email || "Teammate"}`,
                                    );
                                  }}
                                >
                                  <span className="truncate">{m.name || m.email || "Member"}</span>
                                  {contact.assignedTo === m.userId && (
                                    <Check className="ml-auto size-3.5 text-primary" />
                                  )}
                                </ContextMenuItem>
                              ))}
                            </ContextMenuSubContent>
                          </ContextMenuSub>
                          <ContextMenuItem
                            onSelect={() => {
                              setTaskTargetContact({ id: contact._id, name: contact.name });
                              setQuickTaskTitle("");
                              setQuickTaskDue("");
                            }}
                          >
                            <Plus className="size-3.5" />
                            <span>Add Follow-up Task</span>
                          </ContextMenuItem>
                          {contact.phone && (
                            <ContextMenuItem
                              onSelect={() => {
                                void navigator.clipboard.writeText(`+${contact.phone}`);
                                toast.success("Phone copied");
                              }}
                            >
                              <Copy className="size-3.5" />
                              <span>Copy Phone</span>
                            </ContextMenuItem>
                          )}
                          {onAskCopilot && (
                            <ContextMenuItem
                              onSelect={() =>
                                onAskCopilot(
                                  `Review pipeline lead "${contact.name}"${
                                    contact.company ? ` (${contact.company})` : ""
                                  } and suggest the best next sales action.`,
                                )
                              }
                            >
                              <Sparkles className="size-3.5 text-primary" />
                              <span>Ask AI Co-Pilot</span>
                            </ContextMenuItem>
                          )}
                          <ContextMenuSeparator />
                          <ContextMenuItem
                            variant="destructive"
                            onSelect={() =>
                              setDeleteTargetContact({ id: contact._id, name: contact.name })
                            }
                          >
                            <Trash2 className="size-3.5" />
                            <span>Delete Lead</span>
                          </ContextMenuItem>
                        </ContextMenuContent>
                      </ContextMenu>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="flex h-full min-h-0 gap-3">
            {sortedStages.map((stage) => {
              const stageContacts = filteredContacts.filter(
                (c) => c.stageId === stage.id,
              );
              const stageValue = stageContacts.reduce(
                (acc, c) => acc + (c.dealValue ?? 0),
                0,
              );
              const stageCurrency =
                stageContacts.find((c) => c.currency)?.currency ?? stats.currency;
              const isDropTarget = dragOverStageId === stage.id;

              return (
                <div
                  key={stage.id}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragOverStageId !== stage.id) {
                      setDragOverStageId(stage.id);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverStageId === stage.id) {
                      setDragOverStageId(null);
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverStageId(null);
                    const droppedId = (e.dataTransfer.getData("text/plain") ||
                      draggedContactId) as Id<"crmContacts"> | null;
                    setDraggedContactId(null);
                    if (droppedId) {
                      void handleMoveStage(droppedId, stage.id);
                    }
                  }}
                  className={`flex h-full w-[280px] shrink-0 flex-col rounded-xl border border-border/75 bg-card/25 transition-colors ${
                    isDropTarget ? "border-foreground/35 bg-card/55" : ""
                  }`}
                >
                  {/* Stage Header */}
                  <div className="flex items-center justify-between gap-2 border-b border-border/60 px-3 py-2.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: stage.color }}
                      />
                      <span className="truncate text-xs font-semibold text-foreground">
                        {stage.name}
                      </span>
                      <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                        {stageContacts.length}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {stageValue > 0 && (
                        <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                          {formatDealMoney(stageValue, stageCurrency)}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenAddLead(stage.id)}
                        title={`Add lead to ${stage.name}`}
                        className="inline-flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Cards */}
                  <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-2.5">
                    {stageContacts.length === 0 ? (
                      <div className="rounded-lg border border-dashed py-8 text-center text-[11px] text-muted-foreground">
                        Drop leads here
                      </div>
                    ) : (
                      stageContacts.map((contact) => {
                        const duration = getStageDurationLabel(
                          contact.updatedAt,
                        );
                        const isTerminal =
                          stage.id === "won" || stage.id === "lost";
                        const showStuck = duration.isStuck && !isTerminal;
                        const ownerName =
                          (contact.assignedTo
                            ? memberNameMap.get(contact.assignedTo)
                            : undefined) ?? contact.assignedOperatorName;
                        const openTaskCount =
                          taskCountByContact.get(contact._id) ?? 0;

                        const isHighlighted = highlightContactId === contact._id;
                        return (
                          <ContextMenu key={contact._id}>
                            <ContextMenuTrigger asChild>
                              <div
                                draggable
                                onDragStart={(e) => {
                                  setDraggedContactId(contact._id);
                                  e.dataTransfer.setData("text/plain", contact._id);
                                  e.dataTransfer.effectAllowed = "move";
                                }}
                                onDragEnd={() => {
                                  setDraggedContactId(null);
                                  setDragOverStageId(null);
                                }}
                                onDoubleClick={() =>
                                  onOpenContact360?.(contact._id, orderedContactIds)
                                }
                                className={`group cursor-grab space-y-2.5 p-3.5 active:cursor-grabbing ${CALM_INTERACTIVE_CARD_CLASS} ${
                                  isHighlighted
                                    ? "ring-2 ring-foreground/45 bg-card/85"
                                    : ""
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex min-w-0 items-start gap-2.5">
                                    <ContactAvatar
                                      name={contact.name}
                                      source={contact.source}
                                      size="sm"
                                      className="mt-0.5"
                                    />
                                    <div className="min-w-0">
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          onOpenContact360?.(contact._id, orderedContactIds);
                                        }}
                                        className="block max-w-full cursor-pointer truncate text-left text-sm font-medium text-foreground hover:underline"
                                      >
                                        {contact.name}
                                      </button>
                                      {(contact.company || contact.phone) && (
                                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                                          {contact.company && (
                                            <CompanyPillButton
                                              name={contact.company}
                                              companyId={contact.companyId}
                                              onOpenCompany={onOpenCompany360}
                                            />
                                          )}
                                          {contact.company && contact.phone && <span>·</span>}
                                          {contact.phone && (
                                            <span className="truncate">+{contact.phone}</span>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                  {contact.isDemo && (
                                    <span className="shrink-0 text-[10px] font-medium text-muted-foreground/70">
                                      Demo
                                    </span>
                                  )}
                                </div>

                                {contact.tags.length > 0 && (
                                  <div className="flex flex-wrap gap-1">
                                    {contact.tags.slice(0, 2).map((tag) => (
                                      <TagBadge
                                        key={tag}
                                        name={tag}
                                        colorByTagLower={tagColorMap}
                                        compact
                                      />
                                    ))}
                                    {contact.tags.length > 2 && (
                                      <span className="text-[10px] text-muted-foreground">
                                        +{contact.tags.length - 2}
                                      </span>
                                    )}
                                  </div>
                                )}

                                {/* Calm 3-Data-Point Footer + Hover Quick Actions */}
                                <div className="flex items-center justify-between gap-2 pt-0.5 text-xs">
                                  <div className="flex min-w-0 items-center gap-2 tabular-nums">
                                    {contact.dealValue !== undefined && (
                                      <span className="font-semibold text-foreground">
                                        {formatDealMoney(contact.dealValue, contact.currency)}
                                      </span>
                                    )}
                                    <span
                                      className={`truncate text-[11px] ${
                                        showStuck
                                          ? "font-medium text-amber-600 dark:text-amber-400"
                                          : "text-muted-foreground"
                                      }`}
                                    >
                                      {duration.label}
                                      {ownerName ? ` · ${ownerName.split(" ")[0]}` : ""}
                                      {openTaskCount > 0 ? ` · ${openTaskCount}t` : ""}
                                    </span>
                                  </div>

                                  <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      title="Add Task"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setTaskTargetContact({
                                          id: contact._id,
                                          name: contact.name,
                                        });
                                        setQuickTaskTitle("");
                                        setQuickTaskDue("");
                                      }}
                                      className="h-6 cursor-pointer px-1.5 text-[11px] text-muted-foreground hover:text-foreground"
                                    >
                                      <Plus className="size-3" />
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      title="Open WhatsApp Chat"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onOpenChat(contact._id);
                                      }}
                                      className="h-6 cursor-pointer px-1.5 text-[11px] text-muted-foreground hover:text-foreground"
                                    >
                                      <MessageSquare className="size-3" />
                                    </Button>
                                  </div>
                                </div>
                              </div>
                            </ContextMenuTrigger>
                            <ContextMenuContent className="w-56">
                              {onOpenContact360 && (
                                <ContextMenuItem
                                  onSelect={() => onOpenContact360(contact._id, orderedContactIds)}
                                >
                                  <User className="size-3.5" />
                                  <span>Open Contact 360°</span>
                                  <ContextMenuShortcut>2×Click</ContextMenuShortcut>
                                </ContextMenuItem>
                              )}
                              <ContextMenuItem onSelect={() => onOpenChat(contact._id)}>
                                <MessageSquare className="size-3.5" />
                                <span>Open WhatsApp Chat</span>
                              </ContextMenuItem>
                              <ContextMenuSub>
                                <ContextMenuSubTrigger>
                                  <Kanban className="mr-2 size-3.5" />
                                  <span>Move to Stage</span>
                                </ContextMenuSubTrigger>
                                <ContextMenuSubContent className="w-44">
                                  {sortedStages.map((s) => (
                                    <ContextMenuItem
                                      key={s.id}
                                      onSelect={() => void handleMoveStage(contact._id, s.id)}
                                    >
                                      <span
                                        className="size-2 rounded-full"
                                        style={{ backgroundColor: s.color }}
                                      />
                                      <span>{s.name}</span>
                                      {contact.stageId === s.id && (
                                        <Check className="ml-auto size-3.5 text-primary" />
                                      )}
                                    </ContextMenuItem>
                                  ))}
                                </ContextMenuSubContent>
                              </ContextMenuSub>
                              <ContextMenuSub>
                                <ContextMenuSubTrigger>
                                  <User className="mr-2 size-3.5" />
                                  <span>Assign Owner</span>
                                </ContextMenuSubTrigger>
                                <ContextMenuSubContent className="w-44">
                                  <ContextMenuItem
                                    onSelect={async () => {
                                      await updateContact({
                                        contactId: contact._id,
                                        workspaceId,
                                        assignedTo: undefined,
                                      });
                                      toast.success("Owner unassigned");
                                    }}
                                  >
                                    <span>Unassigned</span>
                                  </ContextMenuItem>
                                  {(membersData?.members ?? []).map((m) => (
                                    <ContextMenuItem
                                      key={m.userId}
                                      onSelect={async () => {
                                        await updateContact({
                                          contactId: contact._id,
                                          workspaceId,
                                          assignedTo: m.userId,
                                        });
                                        toast.success(
                                          `Assigned to ${m.name || m.email || "Teammate"}`,
                                        );
                                      }}
                                    >
                                      <span className="truncate">
                                        {m.name || m.email || "Member"}
                                      </span>
                                      {contact.assignedTo === m.userId && (
                                        <Check className="ml-auto size-3.5 text-primary" />
                                      )}
                                    </ContextMenuItem>
                                  ))}
                                </ContextMenuSubContent>
                              </ContextMenuSub>
                              <ContextMenuItem
                                onSelect={() => {
                                  setTaskTargetContact({ id: contact._id, name: contact.name });
                                  setQuickTaskTitle("");
                                  setQuickTaskDue("");
                                }}
                              >
                                <Plus className="size-3.5" />
                                <span>Add Follow-up Task</span>
                              </ContextMenuItem>
                              {contact.phone && (
                                <ContextMenuItem
                                  onSelect={() => {
                                    void navigator.clipboard.writeText(`+${contact.phone}`);
                                    toast.success("Phone copied");
                                  }}
                                >
                                  <Copy className="size-3.5" />
                                  <span>Copy Phone</span>
                                </ContextMenuItem>
                              )}
                              {onAskCopilot && (
                                <ContextMenuItem
                                  onSelect={() =>
                                    onAskCopilot(
                                      `Review pipeline lead "${contact.name}"${
                                        contact.company ? ` (${contact.company})` : ""
                                      } currently in stage "${stage.name}" and suggest the best next sales step.`,
                                    )
                                  }
                                >
                                  <Sparkles className="size-3.5 text-primary" />
                                  <span>Ask AI Co-Pilot</span>
                                </ContextMenuItem>
                              )}
                              <ContextMenuSeparator />
                              <ContextMenuItem
                                variant="destructive"
                                onSelect={() =>
                                  setDeleteTargetContact({ id: contact._id, name: contact.name })
                                }
                              >
                                <Trash2 className="size-3.5" />
                                <span>Delete Lead</span>
                              </ContextMenuItem>
                            </ContextMenuContent>
                          </ContextMenu>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDeleteDialog
        open={deleteTargetContact !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTargetContact(null);
        }}
        title={deleteTargetContact ? `Delete lead "${deleteTargetContact.name}"?` : "Delete lead?"}
        description="Removes this contact, its open tasks, and linked WhatsApp conversation history."
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!deleteTargetContact) return;
          const target = deleteTargetContact;
          await deleteContact({ contactId: target.id, workspaceId });
          setDeleteTargetContact(null);
          toast.success(`Deleted "${target.name}"`);
        }}
      />

      {/* Add Lead Dialog */}
      <Dialog open={addLeadOpen} onOpenChange={setAddLeadOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add New Lead</DialogTitle>
            <DialogDescription>
              Create a contact and place them into your sales pipeline.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreateLead(e)} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="lead-name">Name *</Label>
              <Input
                id="lead-name"
                required
                value={leadName}
                onChange={(e) => setLeadName(e.target.value)}
                placeholder="e.g. Sarah Wijaya"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="lead-phone">Phone / WhatsApp</Label>
                <Input
                  id="lead-phone"
                  value={leadPhone}
                  onChange={(e) => setLeadPhone(e.target.value)}
                  placeholder="628123456789"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lead-company">Company</Label>
                <CompanyCombobox
                  id="lead-company"
                  workspaceId={workspaceId}
                  value={{
                    companyId: leadCompanyId,
                    companyName: leadCompany,
                  }}
                  onChange={(next) => {
                    setLeadCompanyId(next.companyId);
                    setLeadCompany(next.companyName);
                  }}
                  placeholder="Acme Corp"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="lead-email">Email</Label>
                <Input
                  id="lead-email"
                  type="email"
                  value={leadEmail}
                  onChange={(e) => setLeadEmail(e.target.value)}
                  placeholder="sarah@acme.com"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lead-value">Deal Value</Label>
                <Input
                  id="lead-value"
                  type="number"
                  min={0}
                  value={leadValue}
                  onChange={(e) => setLeadValue(e.target.value)}
                  placeholder="2500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Stage</Label>
                <Select value={leadStageId} onValueChange={setLeadStageId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {sortedStages.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Owner</Label>
                <Select value={leadOwnerId} onValueChange={setLeadOwnerId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unassigned">Unassigned</SelectItem>
                    {(membersData?.members ?? []).map((m) => (
                      <SelectItem key={m.userId} value={m.userId}>
                        {m.name || m.email || "Member"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lead-tags">Tags (comma-separated)</Label>
              <Input
                id="lead-tags"
                value={leadTags}
                onChange={(e) => setLeadTags(e.target.value)}
                placeholder="vip, inbound, q4"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lead-notes">Notes</Label>
              <Textarea
                id="lead-notes"
                rows={2}
                value={leadNotes}
                onChange={(e) => setLeadNotes(e.target.value)}
                placeholder="Initial context..."
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAddLeadOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingLead || !leadName.trim()}>
                {savingLead ? "Saving..." : "Add Lead"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Quick Add Task Dialog */}
      <Dialog
        open={Boolean(taskTargetContact)}
        onOpenChange={(open) => !open && setTaskTargetContact(null)}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Add Follow-up Task</DialogTitle>
            <DialogDescription>
              Create a task for {taskTargetContact?.name}.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => void handleCreateQuickTask(e)}
            className="space-y-3"
          >
            <div className="space-y-1.5">
              <Label htmlFor="quick-task-title">Task *</Label>
              <Input
                id="quick-task-title"
                required
                value={quickTaskTitle}
                onChange={(e) => setQuickTaskTitle(e.target.value)}
                placeholder="e.g. Send revised proposal"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="quick-task-due">Due Date &amp; Time (optional)</Label>
              <Input
                id="quick-task-due"
                type="datetime-local"
                value={quickTaskDue}
                onChange={(e) => setQuickTaskDue(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setTaskTargetContact(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={savingTask || !quickTaskTitle.trim()}
              >
                {savingTask ? "Adding..." : "Add Task"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create New Pipeline Dialog */}
      <Dialog open={newPipelineOpen} onOpenChange={setNewPipelineOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>New Pipeline</DialogTitle>
            <DialogDescription>
              Create a separate funnel for a different client, property cluster, or product line.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newPipelineName.trim()) return;
              setSavingPipeline(true);
              try {
                const newId = await upsertPipeline({
                  workspaceId,
                  name: newPipelineName.trim(),
                  stages: [
                    { id: "new_lead", name: "New Lead", color: "#6366f1", order: 0 },
                    { id: "contacted", name: "Contacted", color: "#0ea5e9", order: 1 },
                    { id: "qualified", name: "Qualified", color: "#f59e0b", order: 2 },
                    { id: "proposal", name: "Proposal / Quote", color: "#8b5cf6", order: 3 },
                    { id: "won", name: "Won", color: "#10b981", order: 4 },
                    { id: "lost", name: "Lost", color: "#64748b", order: 5 },
                  ],
                });
                setSelectedPipelineId(newId);
                setNewPipelineName("");
                setNewPipelineOpen(false);
                toast.success("Pipeline created");
              } catch (error) {
                toast.error(getErrorMessage(error, "Could not create pipeline"));
              } finally {
                setSavingPipeline(false);
              }
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="new-pipeline-name">Pipeline Name</Label>
              <Input
                id="new-pipeline-name"
                required
                placeholder="e.g. Cluster Emerald / Client B"
                value={newPipelineName}
                onChange={(e) => setNewPipelineName(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNewPipelineOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingPipeline || !newPipelineName.trim()}>
                {savingPipeline ? "Creating..." : "Create Pipeline"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
        </>
      )}
    </div>
  );
}
