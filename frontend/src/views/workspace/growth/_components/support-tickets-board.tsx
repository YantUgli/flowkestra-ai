import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  Bot,
  Check,
  CheckCircle2,
  LifeBuoy,
  MessageSquare,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteDialog } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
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
import { getErrorMessage } from "@/lib/errors.ts";
import {
  CALM_CARD_CLASS,
  CALM_INTERACTIVE_CARD_CLASS,
  ContactAvatar,
} from "./crm-shared-ui.tsx";
import {
  CalmFilterPopoverButton,
  CalmSearchPopover,
  CalmToolbarHeader,
  CalmTooltipIconButton,
  CalmViewModeSwitch,
} from "./crm-toolbar-controls.tsx";
import CreateTicketDialog from "./create-ticket-dialog.tsx";
import TicketResolveDialog, {
  type ResolveTicketTarget,
} from "./ticket-resolve-dialog.tsx";
import {
  TICKET_CATEGORY_META,
  TICKET_PRIORITY_META,
  TICKET_STAGES,
  TicketCategoryBadge,
  TicketPriorityBadge,
  TicketSlaBadge,
  TicketSourceChip,
  TicketStagePill,
  formatResolutionDuration,
  type TicketCategory,
  type TicketPriority,
  type TicketStage,
} from "./ticket-shared-ui.tsx";

export default function SupportTicketsBoard({
  workspaceId,
  pipelineSelector,
  onOpenChat,
  onOpenContact360,
  onOpenTicket,
  onAskCopilot,
}: {
  workspaceId: Id<"workspaces">;
  pipelineSelector?: ReactNode;
  onOpenChat: (contactId: Id<"crmContacts">) => void;
  onOpenContact360?: (contactId: Id<"crmContacts">) => void;
  onOpenTicket: (ticketId: Id<"crmTickets">) => void;
  onAskCopilot?: (prompt: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [ownerFilter, setOwnerFilter] = useState<string>("all");
  const [needsReviewOnly, setNeedsReviewOnly] = useState(false);
  const [viewMode, setViewMode] = useState<"board" | "table">("board");

  const [createOpen, setCreateOpen] = useState(false);
  const [createDefaultStage, setCreateDefaultStage] =
    useState<TicketStage>("new");
  const [draggedTicketId, setDraggedTicketId] =
    useState<Id<"crmTickets"> | null>(null);
  const [dragOverStageId, setDragOverStageId] = useState<TicketStage | null>(
    null,
  );
  const justDraggedRef = useRef(false);
  const [resolveTarget, setResolveTarget] =
    useState<ResolveTicketTarget | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    id: Id<"crmTickets">;
    ticketNumber: string;
    title: string;
  } | null>(null);
  const [seedingSamples, setSeedingSamples] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const ticketsData = useQuery(api.crm_tickets.listTickets, {
    workspaceId,
    ...(search.trim() ? { search: search.trim() } : {}),
  });
  const membersData = useQuery(api.members.list, { workspaceId });

  const moveTicketStage = useMutation(api.crm_tickets.moveTicketStage);
  const updateTicket = useMutation(api.crm_tickets.updateTicket);
  const approveHumanReview = useMutation(api.crm_tickets.approveHumanReview);
  const deleteTicket = useMutation(api.crm_tickets.deleteTicket);
  const seedDemoTickets = useMutation(api.crm_tickets.seedDemoTickets);

  const tickets = useMemo(
    () => ticketsData?.tickets ?? [],
    [ticketsData?.tickets],
  );
  const summary = ticketsData?.summary ?? {
    openCount: 0,
    needsReviewCount: 0,
    overdueCount: 0,
    resolvedCount: 0,
    avgResolutionMinutes: 0,
  };

  const filteredTickets = useMemo(() => {
    return tickets.filter((t) => {
      if (priorityFilter !== "all" && t.priority !== priorityFilter) {
        return false;
      }
      if (categoryFilter !== "all" && t.category !== categoryFilter) {
        return false;
      }
      if (ownerFilter === "unassigned" && t.assignedTo) return false;
      if (
        ownerFilter !== "all" &&
        ownerFilter !== "unassigned" &&
        String(t.assignedTo) !== ownerFilter
      ) {
        return false;
      }
      if (needsReviewOnly) {
        const isOverdue =
          t.stage !== "resolved" &&
          !Number.isNaN(Date.parse(t.slaDueAt)) &&
          Date.parse(t.slaDueAt) < nowMs;
        if (!t.requiresHumanReview && t.stage !== "escalated_human" && !isOverdue) {
          return false;
        }
      }
      return true;
    });
  }, [tickets, priorityFilter, categoryFilter, ownerFilter, needsReviewOnly, nowMs]);

  const ticketsByStage = useMemo(() => {
    const map = new Map<TicketStage, typeof filteredTickets>();
    for (const s of TICKET_STAGES) {
      map.set(s.id, []);
    }
    for (const t of filteredTickets) {
      const bucket = map.get(t.stage) ?? map.get("new")!;
      bucket.push(t);
    }
    return map;
  }, [filteredTickets]);

  const handleStageChange = async (
    ticket: (typeof tickets)[number],
    nextStage: TicketStage,
  ) => {
    if (ticket.stage === nextStage) return;
    if (nextStage === "resolved") {
      setResolveTarget({
        _id: ticket._id,
        ticketNumber: ticket.ticketNumber,
        title: ticket.title,
        contactName: ticket.contactName,
        conversationId: ticket.resolvedConversationId,
      });
      return;
    }
    try {
      await moveTicketStage({
        workspaceId,
        ticketId: ticket._id,
        stage: nextStage,
      });
      toast.success(`Moved ${ticket.ticketNumber}`);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not move ticket"));
    }
  };

  const handleApproveReview = async (ticket: (typeof tickets)[number]) => {
    try {
      await approveHumanReview({ workspaceId, ticketId: ticket._id });
      toast.success(`Approved review for ${ticket.ticketNumber}`);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not approve human review"));
    }
  };

  const handleLoadSamples = async () => {
    setSeedingSamples(true);
    try {
      const res = await seedDemoTickets({ workspaceId });
      if (res.createdCount > 0) {
        toast.success(`Loaded ${res.createdCount} sample support tickets`);
      } else {
        toast.info(
          "Create at least one contact first (or ask GIA to load sample contacts) to load sample tickets.",
        );
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not load sample tickets"));
    } finally {
      setSeedingSamples(false);
    }
  };

  const renderTicketMenuContent = (ticket: (typeof tickets)[number]) => (
    <ContextMenuContent className="w-60">
      <ContextMenuItem onSelect={() => onOpenTicket(ticket._id)}>
        <LifeBuoy className="mr-2 size-3.5" />
        <span>Open Ticket Details</span>
      </ContextMenuItem>
      {onOpenContact360 && (
        <ContextMenuItem onSelect={() => onOpenContact360(ticket.contactId)}>
          <User className="mr-2 size-3.5" />
          <span>Open Contact 360°</span>
        </ContextMenuItem>
      )}
      <ContextMenuItem onSelect={() => onOpenChat(ticket.contactId)}>
        <MessageSquare className="mr-2 size-3.5" />
        <span>Open WhatsApp Chat</span>
      </ContextMenuItem>

      <ContextMenuSeparator />

      {ticket.requiresHumanReview && ticket.stage !== "resolved" && (
        <ContextMenuItem onSelect={() => void handleApproveReview(ticket)}>
          <ShieldCheck className="mr-2 size-3.5 text-amber-500" />
          <span>Approve &amp; Clear Review</span>
        </ContextMenuItem>
      )}

      <ContextMenuSub>
        <ContextMenuSubTrigger>Move Stage</ContextMenuSubTrigger>
        <ContextMenuSubContent className="w-48">
          {TICKET_STAGES.map((st) => (
            <ContextMenuItem
              key={st.id}
              disabled={st.id === ticket.stage}
              onSelect={() => void handleStageChange(ticket, st.id)}
            >
              <span
                className="mr-2 inline-block size-2 rounded-full"
                style={{ backgroundColor: st.color }}
              />
              <span>{st.name}</span>
            </ContextMenuItem>
          ))}
        </ContextMenuSubContent>
      </ContextMenuSub>

      <ContextMenuSub>
        <ContextMenuSubTrigger>Set Priority</ContextMenuSubTrigger>
        <ContextMenuSubContent className="w-40">
          {(Object.keys(TICKET_PRIORITY_META) as TicketPriority[]).map((p) => (
            <ContextMenuItem
              key={p}
              disabled={p === ticket.priority}
              onSelect={() =>
                void updateTicket({
                  workspaceId,
                  ticketId: ticket._id,
                  priority: p,
                })
              }
            >
              <span>{TICKET_PRIORITY_META[p].label}</span>
            </ContextMenuItem>
          ))}
        </ContextMenuSubContent>
      </ContextMenuSub>

      <ContextMenuSub>
        <ContextMenuSubTrigger>Assign CS Rep</ContextMenuSubTrigger>
        <ContextMenuSubContent className="w-48">
          <ContextMenuItem
            onSelect={() =>
              void updateTicket({
                workspaceId,
                ticketId: ticket._id,
                clearAssignedTo: true,
              })
            }
          >
            <span>Unassigned</span>
          </ContextMenuItem>
          {(membersData?.members ?? []).map((m) => (
            <ContextMenuItem
              key={m.userId}
              onSelect={() =>
                void updateTicket({
                  workspaceId,
                  ticketId: ticket._id,
                  assignedTo: m.userId,
                })
              }
            >
              <span>{m.name || m.email || "Member"}</span>
            </ContextMenuItem>
          ))}
        </ContextMenuSubContent>
      </ContextMenuSub>

      {onAskCopilot && (
        <>
          <ContextMenuSeparator />
          <ContextMenuItem
            onSelect={() =>
              onAskCopilot(
                `Draft a helpful, empathetic WhatsApp resolution reply for ticket ${ticket.ticketNumber} ("${ticket.title}") from ${ticket.contactName}. Do not send automatically — let me review first.`,
              )
            }
          >
            <Sparkles className="mr-2 size-3.5 text-primary" />
            <span>Ask AI Co-Pilot to Draft Reply</span>
          </ContextMenuItem>
        </>
      )}

      {ticket.stage !== "resolved" && (
        <ContextMenuItem
          onSelect={() => void handleStageChange(ticket, "resolved")}
        >
          <CheckCircle2 className="mr-2 size-3.5 text-emerald-500" />
          <span>Mark Resolved</span>
        </ContextMenuItem>
      )}

      <ContextMenuSeparator />

      <ContextMenuItem
        variant="destructive"
        onSelect={() =>
          setDeleteTarget({
            id: ticket._id,
            ticketNumber: ticket.ticketNumber,
            title: ticket.title,
          })
        }
      >
        <Trash2 className="mr-2 size-3.5" />
        <span>Delete Ticket</span>
      </ContextMenuItem>
    </ContextMenuContent>
  );

  const activeTicketFilterCount =
    Number(priorityFilter !== "all") +
    Number(categoryFilter !== "all") +
    Number(ownerFilter !== "all") +
    Number(needsReviewOnly);

  const hasActiveFilters = Boolean(search.trim()) || activeTicketFilterCount > 0;

  return (
    <div className="@container flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
      {/* Unified 1-Row Ticket Bar */}
      <CalmToolbarHeader
        left={
          <>
            {pipelineSelector}
            <div className="hidden items-center gap-2 truncate text-xs text-muted-foreground tabular-nums @3xl:flex">
              <span>
                <strong className="font-semibold text-foreground">{summary.openCount}</strong> open
              </span>
              {summary.needsReviewCount > 0 && (
                <>
                  <span>·</span>
                  <span className="text-amber-600 dark:text-amber-400">
                    {summary.needsReviewCount} review
                  </span>
                </>
              )}
              {summary.overdueCount > 0 && (
                <>
                  <span>·</span>
                  <span className="text-rose-500 dark:text-rose-400">
                    {summary.overdueCount} overdue
                  </span>
                </>
              )}
              <span>·</span>
              <span>Avg {formatResolutionDuration(summary.avgResolutionMinutes)}</span>
            </div>
          </>
        }
        right={
          <>
            <CalmViewModeSwitch value={viewMode} onValueChange={setViewMode} />

            <CalmSearchPopover
              value={search}
              onChange={setSearch}
              placeholder="Search #TK, customer, issue..."
              tooltipLabel="Search tickets"
            />

            <CalmFilterPopoverButton
              activeCount={activeTicketFilterCount}
              tooltipLabel="Filter tickets"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Filter Tickets</span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setPriorityFilter("all");
                      setCategoryFilter("all");
                      setOwnerFilter("all");
                      setNeedsReviewOnly(false);
                    }}
                    className="cursor-pointer text-[11px] text-muted-foreground hover:text-foreground"
                  >
                    Reset
                  </button>
                )}
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] text-muted-foreground">Priority</Label>
                <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="Priority" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Priorities</SelectItem>
                    {(Object.keys(TICKET_PRIORITY_META) as TicketPriority[]).map((p) => (
                      <SelectItem key={p} value={p}>
                        {TICKET_PRIORITY_META[p].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] text-muted-foreground">Category</Label>
                <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="Category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Categories</SelectItem>
                    {(Object.keys(TICKET_CATEGORY_META) as TicketCategory[]).map((c) => (
                      <SelectItem key={c} value={c}>
                        {TICKET_CATEGORY_META[c].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] text-muted-foreground">Assignee</Label>
                <Select value={ownerFilter} onValueChange={setOwnerFilter}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="CS Rep" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Reps</SelectItem>
                    <SelectItem value="unassigned">Unassigned</SelectItem>
                    {(membersData?.members ?? []).map((m) => (
                      <SelectItem key={m.userId} value={m.userId}>
                        {m.name || m.email || "Member"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <button
                type="button"
                onClick={() => setNeedsReviewOnly((v) => !v)}
                className={`flex w-full cursor-pointer items-center justify-between rounded-md border px-2.5 py-1.5 text-xs transition-colors ${
                  needsReviewOnly
                    ? "border-amber-500/45 bg-amber-500/10 text-amber-600 dark:text-amber-300"
                    : "border-border/70 text-muted-foreground hover:text-foreground"
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <ShieldAlert className="size-3.5" />
                  Review / Overdue
                </span>
                {needsReviewOnly && <Check className="size-3.5" />}
              </button>
            </CalmFilterPopoverButton>

            <CalmTooltipIconButton
              variant="ink"
              label="New Ticket"
              icon={<Plus className="size-4" />}
              onClick={() => {
                setCreateDefaultStage("new");
                setCreateOpen(true);
              }}
            />
          </>
        }
      />

      {/* Main Content */}
      {!ticketsData ? (
        <div className="flex flex-1 items-center justify-center">
          <Spinner className="size-6" />
        </div>
      ) : tickets.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl border bg-primary/10 text-primary">
            <LifeBuoy className="size-6" />
          </div>
          <div className="max-w-md space-y-1">
            <h3 className="text-base font-semibold">
              No Support Tickets Yet
            </h3>
            <p className="text-xs text-muted-foreground">
              When customers report issues, delivery delays, or refund requests
              on WhatsApp or your Website AI Chatbot, Flowkestra automatically opens
              a ticket here — and holds refunds &amp; escalations for human
              review.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setCreateDefaultStage("new");
                setCreateOpen(true);
              }}
              className="cursor-pointer gap-1.5"
            >
              <Plus className="size-3.5" />
              <span>Create First Ticket</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={seedingSamples}
              onClick={() => void handleLoadSamples()}
              className="cursor-pointer gap-1.5"
            >
              {seedingSamples ? (
                <Spinner className="size-3.5" />
              ) : (
                <Bot className="size-3.5" />
              )}
              <span>Load Sample Tickets</span>
            </Button>
          </div>
        </div>
      ) : viewMode === "board" ? (
        <div className="min-h-0 min-w-0 flex-1 overflow-x-auto overflow-y-hidden p-3">
          <div className="flex h-full min-h-0 w-max min-w-full gap-3">
          {TICKET_STAGES.map((stage) => {
            const stageTickets = ticketsByStage.get(stage.id) ?? [];
            const isDragOver = dragOverStageId === stage.id;
            return (
              <div
                key={stage.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverStageId(stage.id);
                }}
                onDragLeave={() => {
                  if (dragOverStageId === stage.id) setDragOverStageId(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverStageId(null);
                  const droppedId = (e.dataTransfer.getData("text/plain") ||
                    draggedTicketId) as Id<"crmTickets"> | null;
                  setDraggedTicketId(null);
                  if (!droppedId) return;
                  const ticket = tickets.find((t) => t._id === droppedId);
                  if (ticket) void handleStageChange(ticket, stage.id);
                }}
                className={`flex h-full w-[min(260px,calc(100vw-2rem))] shrink-0 flex-col rounded-xl border border-border/75 bg-card/25 transition-colors @5xl:w-[276px] ${
                  isDragOver ? "border-foreground/35 bg-card/55" : ""
                }`}
              >
                {/* Column Header */}
                <div className="flex shrink-0 items-center justify-between border-b border-border/60 px-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: stage.color }}
                    />
                    <span className="truncate text-xs font-semibold">
                      {stage.name}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {stageTickets.length}
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="ghost"
                    title={`New ticket in ${stage.name}`}
                    onClick={() => {
                      setCreateDefaultStage(stage.id);
                      setCreateOpen(true);
                    }}
                    className="size-6 cursor-pointer"
                  >
                    <Plus className="size-3.5" />
                  </Button>
                </div>

                {/* Column Cards */}
                <div className="min-h-0 flex-1 space-y-2 overflow-x-hidden overflow-y-auto p-2.5">
                  {stageTickets.length === 0 ? (
                    <div className="rounded-lg border border-dashed p-4 text-center text-[11px] text-muted-foreground">
                      {stage.description}
                    </div>
                  ) : (
                    stageTickets.map((ticket) => (
                      <ContextMenu key={ticket._id}>
                        <ContextMenuTrigger asChild>
                          <div
                            draggable
                            onDragStart={(e) => {
                              justDraggedRef.current = true;
                              setDraggedTicketId(ticket._id);
                              e.dataTransfer.setData("text/plain", ticket._id);
                              e.dataTransfer.effectAllowed = "move";
                            }}
                            onDragEnd={() => {
                              setDraggedTicketId(null);
                              setDragOverStageId(null);
                              window.setTimeout(() => {
                                justDraggedRef.current = false;
                              }, 0);
                            }}
                            onClick={() => {
                              if (justDraggedRef.current) return;
                              onOpenTicket(ticket._id);
                            }}
                            className={`group min-w-0 cursor-pointer space-y-2.5 overflow-hidden p-3 ${CALM_INTERACTIVE_CARD_CLASS} ${
                              ticket.requiresHumanReview &&
                              ticket.stage !== "resolved"
                                ? "border-l-2 border-l-amber-500/70"
                                : ""
                            }`}
                          >
                            <div className="flex min-w-0 flex-wrap items-center justify-between gap-1.5">
                              <span className="shrink-0 font-mono text-[10px] font-semibold text-muted-foreground">
                                {ticket.ticketNumber}
                              </span>
                              <TicketSlaBadge
                                slaDueAt={ticket.slaDueAt}
                                resolvedAt={ticket.resolvedAt}
                                compact
                              />
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (justDraggedRef.current) return;
                                onOpenTicket(ticket._id);
                              }}
                              className="line-clamp-2 block w-full cursor-pointer break-words text-left text-xs font-semibold leading-snug hover:text-primary [overflow-wrap:anywhere]"
                            >
                              {ticket.title}
                            </button>

                            <div className="flex flex-wrap items-center gap-1">
                              <TicketPriorityBadge
                                priority={ticket.priority}
                                compact
                              />
                              <TicketCategoryBadge
                                category={ticket.category}
                                compact
                              />
                              {ticket.requiresHumanReview &&
                                ticket.stage !== "resolved" && (
                                  <Badge
                                    variant="outline"
                                    className="gap-1 border-amber-500/40 bg-amber-500/15 px-1.5 py-0 text-[10px] font-medium text-amber-700 dark:text-amber-300"
                                  >
                                    <ShieldAlert className="size-2.5" />
                                    <span>Human Review</span>
                                  </Badge>
                                )}
                            </div>

                            <div className="flex min-w-0 items-center justify-between gap-2 border-t pt-2">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenContact360?.(ticket.contactId);
                                }}
                                className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left hover:underline"
                              >
                                <ContactAvatar
                                  name={ticket.contactName}
                                  size="xs"
                                />
                                <span className="truncate text-[11px] font-medium">
                                  {ticket.contactName}
                                </span>
                              </button>

                              <div className="flex shrink-0 items-center gap-1">
                                <TicketSourceChip
                                  source={ticket.source}
                                  createdByAi={ticket.createdByAi}
                                />
                                <Button
                                  type="button"
                                  size="icon-xs"
                                  variant="ghost"
                                  title="Open WhatsApp Chat"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenChat(ticket.contactId);
                                  }}
                                  className="size-6 cursor-pointer"
                                >
                                  <MessageSquare className="size-3" />
                                </Button>
                              </div>
                            </div>
                          </div>
                        </ContextMenuTrigger>
                        {renderTicketMenuContent(ticket)}
                      </ContextMenu>
                    ))
                  )}
                </div>
              </div>
            );
          })}
          </div>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto p-4">
          <div className={CALM_CARD_CLASS}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-24">Ticket</TableHead>
                  <TableHead>Issue</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Stage</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>SLA</TableHead>
                  <TableHead>Rep</TableHead>
                  <TableHead className="w-20 text-right">Chat</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredTickets.map((ticket) => (
                  <ContextMenu key={ticket._id}>
                    <ContextMenuTrigger asChild>
                      <TableRow
                        onClick={() => onOpenTicket(ticket._id)}
                        className="cursor-pointer"
                      >
                        <TableCell className="font-mono text-xs font-medium">
                          {ticket.ticketNumber}
                        </TableCell>
                        <TableCell className="max-w-xs">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenTicket(ticket._id);
                              }}
                              className="cursor-pointer truncate text-left text-xs font-medium hover:text-primary hover:underline"
                            >
                              {ticket.title}
                            </button>
                            {ticket.requiresHumanReview &&
                              ticket.stage !== "resolved" && (
                                <Badge
                                  variant="outline"
                                  className="shrink-0 border-amber-500/40 bg-amber-500/15 px-1.5 py-0 text-[10px] text-amber-700 dark:text-amber-300"
                                >
                                  Review
                                </Badge>
                              )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenContact360?.(ticket.contactId);
                            }}
                            className="flex cursor-pointer items-center gap-1.5 text-xs hover:underline"
                          >
                            <ContactAvatar
                              name={ticket.contactName}
                              size="xs"
                            />
                            <span className="truncate">
                              {ticket.contactName}
                            </span>
                          </button>
                        </TableCell>
                        <TableCell onClick={(e) => e.stopPropagation()}>
                          <TicketStagePill
                            stage={ticket.stage}
                            compact
                            onChangeStage={(next) =>
                              handleStageChange(ticket, next)
                            }
                          />
                        </TableCell>
                        <TableCell>
                          <TicketPriorityBadge
                            priority={ticket.priority}
                            compact
                          />
                        </TableCell>
                        <TableCell>
                          <TicketCategoryBadge
                            category={ticket.category}
                            compact
                          />
                        </TableCell>
                        <TableCell>
                          <TicketSlaBadge
                            slaDueAt={ticket.slaDueAt}
                            resolvedAt={ticket.resolvedAt}
                            compact
                          />
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {ticket.assignedName ?? "Unassigned"}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenChat(ticket.contactId);
                            }}
                            className="cursor-pointer"
                          >
                            <MessageSquare className="size-3.5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    </ContextMenuTrigger>
                    {renderTicketMenuContent(ticket)}
                  </ContextMenu>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      <CreateTicketDialog
        workspaceId={workspaceId}
        open={createOpen}
        onOpenChange={setCreateOpen}
        defaultStage={createDefaultStage}
      />

      <TicketResolveDialog
        workspaceId={workspaceId}
        target={resolveTarget}
        onClose={() => setResolveTarget(null)}
      />

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.ticketNumber ?? "ticket"}?`}
        description="This removes the support ticket permanently. The customer's CRM contact and chat history remain untouched."
        confirmLabel="Delete Ticket"
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await deleteTicket({ workspaceId, ticketId: deleteTarget.id });
            toast.success(`Deleted ${deleteTarget.ticketNumber}`);
          } catch (err) {
            toast.error(getErrorMessage(err, "Could not delete ticket"));
          }
        }}
      />
    </div>
  );
}
