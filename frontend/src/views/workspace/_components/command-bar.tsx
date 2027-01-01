import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "convex/react";
import { useNavigate } from "react-router-dom";
import {
  BookOpen,
  Bot,
  Brain,
  Briefcase,
  Calendar,
  CalendarDays,
  CheckSquare,
  Coffee,
  Compass,
  CornerDownLeft,
  CreditCard,
  FileSignature,
  FileText,
  FolderKanban,
  Globe,
  HelpCircle,
  Home,
  Inbox,
  Kanban,
  Layers,
  LifeBuoy,
  Link2,
  Megaphone,
  MessageSquare,
  Plug,
  Presentation,
  Radio,
  Receipt,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  User,
  Users,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  isModuleEffectivelyVisible,
  isTabEnabled,
  type PartialWorkspaceEnabledTabs,
  type WorkspaceEnabledModules,
} from "@/convex/lib/workspace_settings.ts";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { cn } from "@/lib/utils.ts";

type CommandItem = {
  id: string;
  group: string;
  label: string;
  subtitle?: string;
  to: string;
  icon: LucideIcon;
  keywords: string;
  statusDot?: "active" | "paused";
};

export type WorkspaceCommandBarProps = {
  workspaceId: Id<"workspaces">;
  enabledModules?: Partial<WorkspaceEnabledModules>;
  enabledTabs?: PartialWorkspaceEnabledTabs;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onNavigate?: () => void;
};

function buildStaticItems(
  wsId: Id<"workspaces">,
  enabledModules?: Partial<WorkspaceEnabledModules>,
  enabledTabs?: PartialWorkspaceEnabledTabs,
): CommandItem[] {
  const showLounge = isModuleEffectivelyVisible(enabledModules, enabledTabs, "lounge");
  const showMarketing = isModuleEffectivelyVisible(enabledModules, enabledTabs, "marketing");
  const showCreativeSocial = isModuleEffectivelyVisible(
    enabledModules,
    enabledTabs,
    "creativeSocial",
  );
  const showSalesOps = isModuleEffectivelyVisible(enabledModules, enabledTabs, "salesOps");
  const showBackOffice = isModuleEffectivelyVisible(enabledModules, enabledTabs, "backOffice");

  const items: CommandItem[] = [
    // Core & Workrooms
    {
      id: "nav-home",
      group: "Navigation",
      label: "Home Overview",
      subtitle: "Business dashboard and attention queue",
      to: `/w/${wsId}`,
      icon: Home,
      keywords: "home overview dashboard summary attention metrics",
    },
    {
      id: "nav-projects",
      group: "Navigation",
      label: "Projects",
      subtitle: "Project Suites and collaborative workspaces",
      to: `/w/${wsId}/rooms`,
      icon: FolderKanban,
      keywords: "projects rooms suites boards canvases",
    },
    {
      id: "nav-meeting",
      group: "Navigation",
      label: "Meeting Room",
      subtitle: "Live multi-agent meeting room",
      to: `/w/${wsId}/meeting/live`,
      icon: Presentation,
      keywords: "meeting room live standup facilitation workshop",
    },
  ];

  if (showLounge) {
    items.push({
      id: "nav-lounge",
      group: "Navigation",
      label: "The Lounge",
      subtitle: "Casual brainstorming with Jaxx and lo-fi music",
      to: `/w/${wsId}/lounge`,
      icon: Coffee,
      keywords: "lounge jaxx barista music lofi hangout brainstorm",
    });
  }

  // Marketing
  if (showMarketing) {
    const mktItems: Array<{ tab: string; item: CommandItem }> = [
      {
        tab: "overview",
        item: {
          id: "mkt-overview",
          group: "Marketing",
          label: "Marketing · Overview",
          to: `/w/${wsId}/marketing?tab=overview`,
          icon: Megaphone,
          keywords: "marketing overview dashboard roi growth",
        },
      },
      {
        tab: "foundations",
        item: {
          id: "mkt-strategy",
          group: "Marketing",
          label: "Marketing · Strategy Room",
          to: `/w/${wsId}/marketing?tab=foundations`,
          icon: Compass,
          keywords: "marketing strategy room foundations positioning report",
        },
      },
      {
        tab: "foundations",
        item: {
          id: "mkt-playbook",
          group: "Marketing",
          label: "Marketing · Full Playbook",
          to: `/w/${wsId}/marketing?tab=foundations&view=playbook`,
          icon: BookOpen,
          keywords: "marketing full playbook foundations checklist evergreen",
        },
      },
      {
        tab: "briefs",
        item: {
          id: "mkt-briefs",
          group: "Marketing",
          label: "Marketing · Briefs",
          to: `/w/${wsId}/marketing?tab=briefs`,
          icon: FileText,
          keywords: "marketing briefs creative campaign brief",
        },
      },
      {
        tab: "campaigns",
        item: {
          id: "mkt-campaigns",
          group: "Marketing",
          label: "Marketing · Campaigns",
          to: `/w/${wsId}/marketing?tab=campaigns`,
          icon: Sparkles,
          keywords: "marketing campaigns launches projects suite",
        },
      },
      {
        tab: "links",
        item: {
          id: "mkt-links",
          group: "Marketing",
          label: "Marketing · Links",
          to: `/w/${wsId}/marketing?tab=links`,
          icon: Link2,
          keywords: "marketing links whatsapp rotator shortlink tracking",
        },
      },
      {
        tab: "forms",
        item: {
          id: "mkt-forms",
          group: "Marketing",
          label: "Marketing · Forms",
          to: `/w/${wsId}/marketing?tab=forms`,
          icon: CheckSquare,
          keywords: "marketing forms lead capture intake survey",
        },
      },
      {
        tab: "chatbots",
        item: {
          id: "mkt-chatbots",
          group: "Marketing",
          label: "Marketing · AI Chatbot",
          to: `/w/${wsId}/marketing?tab=chatbots`,
          icon: MessageSquare,
          keywords: "marketing ai chatbot widget website chat",
        },
      },
      {
        tab: "broadcasts",
        item: {
          id: "mkt-broadcasts",
          group: "Marketing",
          label: "Marketing · Broadcasts",
          to: `/w/${wsId}/marketing?tab=broadcasts`,
          icon: Radio,
          keywords: "marketing broadcasts whatsapp blast announcement",
        },
      },
    ];
    for (const entry of mktItems) {
      if (isTabEnabled(enabledTabs, "marketing", entry.tab)) {
        items.push(entry.item);
      }
    }
  }

  // Creative & Social Media
  if (showCreativeSocial) {
    if (isTabEnabled(enabledTabs, "creativeSocial", "landing")) {
      items.push({
        id: "cs-landing",
        group: "Creative & Social Media",
        label: "Landing Pages",
        subtitle: "Creative & Social Media",
        to: `/w/${wsId}/creative-social?tab=landing`,
        icon: Globe,
        keywords: "creative social landing pages website builder studio",
      });
    }
    if (isTabEnabled(enabledTabs, "creativeSocial", "social")) {
      items.push({
        id: "cs-social",
        group: "Creative & Social Media",
        label: "Media Studio",
        subtitle: "Creative & Social Media",
        to: `/w/${wsId}/creative-social?tab=social`,
        icon: Share2,
        keywords: "creative social media studio posts instagram tiktok linkedin",
      });
    }
    if (isTabEnabled(enabledTabs, "creativeSocial", "calendar")) {
      items.push({
        id: "cs-calendar",
        group: "Creative & Social Media",
        label: "Posting Calendar",
        subtitle: "Creative & Social Media",
        to: `/w/${wsId}/creative-social?tab=calendar`,
        icon: CalendarDays,
        keywords: "creative social posting calendar schedule queue",
      });
    }
    if (isTabEnabled(enabledTabs, "creativeSocial", "documents")) {
      items.push({
        id: "cs-documents",
        group: "Creative & Social Media",
        label: "Documents",
        subtitle: "Creative & Social Media",
        to: `/w/${wsId}/creative-social?tab=documents`,
        icon: FileSignature,
        keywords: "creative social documents templates quotation invoice proposal letterhead pdf studio",
      });
    }
  }

  // Sales & Ops
  if (showSalesOps) {
    const salesItems: Array<{ tab: string; item: CommandItem }> = [
      {
        tab: "overview",
        item: {
          id: "sales-overview",
          group: "Sales & Ops",
          label: "Sales & Ops · Overview",
          to: `/w/${wsId}/sales-ops?tab=overview`,
          icon: Briefcase,
          keywords: "sales ops crm overview command center",
        },
      },
      {
        tab: "inbox",
        item: {
          id: "sales-inbox",
          group: "Sales & Ops",
          label: "Sales & Ops · Inbox",
          to: `/w/${wsId}/sales-ops?tab=inbox`,
          icon: Inbox,
          keywords: "sales ops inbox whatsapp conversations chats messages",
        },
      },
      {
        tab: "pipeline",
        item: {
          id: "sales-pipeline",
          group: "Sales & Ops",
          label: "Sales & Ops · Sales Pipeline",
          to: `/w/${wsId}/sales-ops?tab=pipeline`,
          icon: Kanban,
          keywords: "sales ops pipeline deals stages kanban leads",
        },
      },
      {
        tab: "pipeline",
        item: {
          id: "sales-tickets",
          group: "Sales & Ops",
          label: "Sales & Ops · Support Tickets",
          to: `/w/${wsId}/sales-ops?tab=pipeline&view=tickets`,
          icon: LifeBuoy,
          keywords: "sales ops support tickets helpdesk issues sla",
        },
      },
      {
        tab: "contacts",
        item: {
          id: "sales-contacts",
          group: "Sales & Ops",
          label: "Sales & Ops · Contacts",
          to: `/w/${wsId}/sales-ops?tab=contacts`,
          icon: Users,
          keywords: "sales ops contacts customers companies directory leads",
        },
      },
      {
        tab: "bookings",
        item: {
          id: "sales-bookings",
          group: "Sales & Ops",
          label: "Sales & Ops · Booking Calendar",
          to: `/w/${wsId}/sales-ops?tab=bookings`,
          icon: Calendar,
          keywords: "sales ops booking calendar appointments schedule",
        },
      },
      {
        tab: "automations",
        item: {
          id: "sales-automations",
          group: "Sales & Ops",
          label: "Sales & Ops · Automations",
          to: `/w/${wsId}/sales-ops?tab=automations`,
          icon: Workflow,
          keywords: "sales ops automations workflows follow ups triggers",
        },
      },
      {
        tab: "approvals",
        item: {
          id: "sales-approvals",
          group: "Sales & Ops",
          label: "Sales & Ops · Approvals",
          to: `/w/${wsId}/sales-ops?tab=approvals`,
          icon: CheckSquare,
          keywords: "sales ops approvals action inbox hitl pending",
        },
      },
      {
        tab: "catalog",
        item: {
          id: "sales-catalog",
          group: "Sales & Ops",
          label: "Sales & Ops · Catalog",
          to: `/w/${wsId}/sales-ops?tab=catalog`,
          icon: ShoppingBag,
          keywords: "sales ops catalog products services pricing items",
        },
      },
      {
        tab: "settings",
        item: {
          id: "sales-settings",
          group: "Sales & Ops",
          label: "Sales & Ops · CRM Settings",
          to: `/w/${wsId}/sales-ops?tab=settings`,
          icon: Settings,
          keywords: "sales ops crm settings pipeline stages currency edition",
        },
      },
    ];
    for (const entry of salesItems) {
      if (isTabEnabled(enabledTabs, "salesOps", entry.tab)) {
        items.push(entry.item);
      }
    }
  }

  // Back Office
  if (showBackOffice) {
    items.push({
      id: "nav-back-office",
      group: "Navigation",
      label: "Back Office",
      subtitle: "Quotes, invoices, receipts, and documents ledger",
      to: `/w/${wsId}/back-office`,
      icon: Receipt,
      keywords: "back office invoices quotations receipts documents ledger accounting",
    });
  }

  // AI Office & Company Vault
  items.push(
    {
      id: "ai-team",
      group: "AI Office",
      label: "AI Team",
      subtitle: "Manage and hire AI employees",
      to: `/w/${wsId}/agents`,
      icon: Bot,
      keywords: "ai team agents roster employees gia growth intelligent assistant hire",
    },
    {
      id: "vault-docs",
      group: "Company Vault",
      label: "Company Vault · Docs",
      subtitle: "Uploaded docs, playbooks, and templates",
      to: `/w/${wsId}/knowledge`,
      icon: Brain,
      keywords: "company vault knowledge docs documents templates guides sops",
    },
    {
      id: "vault-active",
      group: "Company Vault",
      label: "Company Vault · Active Knowledge",
      subtitle: "Live synced marketing strategy and foundations",
      to: `/w/${wsId}/knowledge?tab=active`,
      icon: Sparkles,
      keywords: "company vault active knowledge synced strategy foundations",
    },
    {
      id: "vault-rules",
      group: "Company Vault",
      label: "Company Vault · Rules & Brand Voice",
      subtitle: "Company tone and operating guardrails",
      to: `/w/${wsId}/knowledge?tab=rules`,
      icon: ShieldCheck,
      keywords: "company vault rules brand voice tone policies guardrails",
    },
    {
      id: "vault-memory",
      group: "Company Vault",
      label: "Company Vault · Memory",
      subtitle: "Saved company facts and connection map",
      to: `/w/${wsId}/knowledge?tab=memory`,
      icon: Brain,
      keywords: "company vault memory facts graph connection map",
    },
  );

  // Settings (all 7 tabs) + Account + Support
  items.push(
    {
      id: "set-defaults",
      group: "Settings",
      label: "Settings · Company Defaults",
      to: `/w/${wsId}/settings?tab=defaults`,
      icon: Settings,
      keywords: "settings company defaults profile logo checklist currency demo",
    },
    {
      id: "set-team",
      group: "Settings",
      label: "Settings · Team & Permissions",
      to: `/w/${wsId}/settings?tab=team`,
      icon: Users,
      keywords: "settings team members permissions roles invites",
    },
    {
      id: "set-channels",
      group: "Settings",
      label: "Settings · Channels",
      to: `/w/${wsId}/settings?tab=channels`,
      icon: MessageSquare,
      keywords: "settings channels whatsapp numbers groups insights messaging line",
    },
    {
      id: "set-integrations",
      group: "Settings",
      label: "Settings · Integrations",
      to: `/w/${wsId}/settings?tab=integrations`,
      icon: Plug,
      keywords: "settings integrations google workspace gmail drive calendar connections",
    },
    {
      id: "set-billing",
      group: "Settings",
      label: "Settings · Billing Plan",
      to: `/w/${wsId}/settings?tab=billing`,
      icon: CreditCard,
      keywords: "settings billing plan subscription credits upgrade usage",
    },
    {
      id: "set-modules",
      group: "Settings",
      label: "Settings · Workspace Modules",
      to: `/w/${wsId}/settings?tab=modules`,
      icon: Layers,
      keywords: "settings workspace modules toggle sidebar visibility creative lounge",
    },
    {
      id: "set-audits",
      group: "Settings",
      label: "Settings · Audits & Privacy",
      to: `/w/${wsId}/settings?tab=audits`,
      icon: ShieldCheck,
      keywords: "settings audits privacy compliance governance activity log checks",
    },
    {
      id: "nav-account",
      group: "Settings",
      label: "Personal Settings",
      subtitle: "Display name, login email, and personal AI style",
      to: `/w/${wsId}/account`,
      icon: User,
      keywords: "personal settings my account profile email whatsapp memory",
    },
    {
      id: "nav-support",
      group: "Settings",
      label: "Help & Support",
      subtitle: "Guides, feedback, and support requests",
      to: `/w/${wsId}/support`,
      icon: HelpCircle,
      keywords: "help support feedback docs bug report contact",
    },
  );

  return items;
}

function matchesQuery(item: CommandItem, terms: string[]): boolean {
  if (terms.length === 0) return true;
  const haystack = `${item.label} ${item.subtitle ?? ""} ${item.group} ${item.keywords}`.toLowerCase();
  return terms.every((term) => haystack.includes(term));
}

export default function WorkspaceCommandBar({
  workspaceId,
  enabledModules,
  enabledTabs,
  open: controlledOpen,
  onOpenChange,
  onNavigate,
}: WorkspaceCommandBarProps) {
  const navigate = useNavigate();
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = controlledOpen ?? internalOpen;

  const setOpen = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      const resolved = typeof next === "function" ? next(isOpen) : next;
      if (controlledOpen === undefined) {
        setInternalOpen(resolved);
      }
      onOpenChange?.(resolved);
    },
    [controlledOpen, isOpen, onOpenChange],
  );

  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const itemRefs = useRef<Map<number, HTMLButtonElement | null>>(new Map());

  // Zero idle query overhead: only subscribe to live entities while the palette is open.
  const agents = useQuery(
    api.agents.list,
    isOpen && workspaceId ? { workspaceId } : "skip",
  );
  const vaultDocs = useQuery(
    api.knowledge.listDocs,
    isOpen && workspaceId ? { workspaceId } : "skip",
  );

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      setOpen(nextOpen);
      if (!nextOpen) {
        setQuery("");
        setActiveIndex(0);
      }
    },
    [setOpen],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing) return;
      const isCmdK =
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        event.key.toLowerCase() === "k";
      if (!isCmdK) return;
      event.preventDefault();
      handleOpenChange(!isOpen);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleOpenChange, isOpen]);

  const staticItems = useMemo(
    () => buildStaticItems(workspaceId, enabledModules, enabledTabs),
    [workspaceId, enabledModules, enabledTabs],
  );

  const agentItems = useMemo<CommandItem[]>(() => {
    if (!agents) return [];
    return agents.map((agent) => ({
      id: `agent-${agent._id}`,
      group: "AI Team",
      label: agent.name,
      subtitle: agent.roleTitle || agent.description || "AI teammate",
      to: `/w/${workspaceId}/agents/${agent._id}`,
      icon: Bot,
      keywords: `agent ai teammate ${agent.tags.join(" ")} ${agent.roleTitle} ${agent.description}`,
      statusDot: agent.enabled ? "active" : "paused",
    }));
  }, [agents, workspaceId]);

  const docItems = useMemo<CommandItem[]>(() => {
    if (!vaultDocs) return [];
    return vaultDocs.map((doc) => {
      const isActiveMirror =
        doc.sourceKind === "foundation" || doc.sourceKind === "strategy_report";
      return {
        id: `doc-${doc._id}`,
        group: "Company Vault Docs",
        label: doc.title,
        subtitle:
          doc.fileName || (isActiveMirror ? "Active Knowledge" : "Company Vault document"),
        to: `/w/${workspaceId}/knowledge${isActiveMirror ? "?tab=active" : ""}`,
        icon: FileText,
        keywords: `vault doc document knowledge ${doc.fileName ?? ""} ${doc.summary ?? ""}`,
      };
    });
  }, [vaultDocs, workspaceId]);

  const filteredItems = useMemo(() => {
    const terms = query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    const combined = [...staticItems, ...agentItems, ...docItems];
    return combined.filter((item) => matchesQuery(item, terms));
  }, [staticItems, agentItems, docItems, query]);

  const groupedItems = useMemo(() => {
    const groups: { name: string; items: { item: CommandItem; flatIndex: number }[] }[] = [];
    const groupMap = new Map<string, { item: CommandItem; flatIndex: number }[]>();
    filteredItems.forEach((item, flatIndex) => {
      let list = groupMap.get(item.group);
      if (!list) {
        list = [];
        groupMap.set(item.group, list);
        groups.push({ name: item.group, items: list });
      }
      list.push({ item, flatIndex });
    });
    return groups;
  }, [filteredItems]);

  const clampedIndex =
    filteredItems.length === 0 ? 0 : Math.min(activeIndex, filteredItems.length - 1);

  const selectItem = useCallback(
    (item: CommandItem) => {
      handleOpenChange(false);
      onNavigate?.();
      navigate(item.to);
    },
    [handleOpenChange, navigate, onNavigate],
  );

  const scrollItemIntoView = useCallback((index: number) => {
    const el = itemRefs.current.get(index);
    el?.scrollIntoView({ block: "nearest" });
  }, []);

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (filteredItems.length === 0) return;
      const next = (clampedIndex + 1) % filteredItems.length;
      setActiveIndex(next);
      scrollItemIntoView(next);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (filteredItems.length === 0) return;
      const next = (clampedIndex - 1 + filteredItems.length) % filteredItems.length;
      setActiveIndex(next);
      scrollItemIntoView(next);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const target = filteredItems[clampedIndex];
      if (target) {
        selectItem(target);
      }
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      handleOpenChange(false);
    }
  };

  const isLoadingEntities = isOpen && (agents === undefined || vaultDocs === undefined);

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange} modal>
      <DialogContent
        showCloseButton={false}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          inputRef.current?.focus();
        }}
        className="top-[18%] max-w-xl translate-y-0 gap-0 overflow-hidden rounded-xl border border-border/80 bg-popover p-0 shadow-2xl sm:max-w-xl"
      >
        <DialogTitle className="sr-only">Quick Command Bar</DialogTitle>
        <DialogDescription className="sr-only">
          Search and jump to workspace pages, tabs, AI agents, or Company Vault documents.
        </DialogDescription>

        {/* Search Input Header */}
        <div className="flex h-12 items-center gap-2.5 border-b border-border/70 px-3.5">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Jump to any page, tab, AI agent, or Vault doc..."
            aria-label="Search workspace"
            autoComplete="off"
            spellCheck={false}
            className="h-full min-w-0 flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <kbd className="shrink-0 rounded border border-border/70 bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
            Esc
          </kbd>
        </div>

        {/* Results List */}
        <div
          role="listbox"
          aria-label="Search results"
          className="max-h-[min(60vh,420px)] overflow-y-auto p-2"
        >
          {filteredItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-1.5 py-10 text-center">
              <Search className="size-5 text-muted-foreground/60" aria-hidden="true" />
              <p className="text-sm font-medium text-foreground">No matching destinations</p>
              <p className="text-xs text-muted-foreground">
                Try searching for a page, tab, AI agent name, or Vault document.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {groupedItems.map((group) => (
                <div key={group.name} className="space-y-0.5">
                  <div className="px-2.5 py-1 text-[11px] font-medium text-muted-foreground/85">
                    {group.name}
                  </div>
                  {group.items.map(({ item, flatIndex }) => {
                    const Icon = item.icon;
                    const isSelected = flatIndex === clampedIndex;
                    return (
                      <button
                        key={item.id}
                        ref={(el) => {
                          if (el) itemRefs.current.set(flatIndex, el);
                          else itemRefs.current.delete(flatIndex);
                        }}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setActiveIndex(flatIndex)}
                        onClick={() => selectItem(item)}
                        className={cn(
                          "flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors",
                          isSelected
                            ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground shadow-[inset_2px_0_0_var(--primary)]"
                            : "text-foreground/90 hover:bg-foreground/5",
                        )}
                      >
                        <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate leading-tight">{item.label}</span>
                          {item.subtitle && (
                            <span className="block truncate text-[11px] font-normal text-muted-foreground">
                              {item.subtitle}
                            </span>
                          )}
                        </span>
                        {item.statusDot && (
                          <span
                            className={cn(
                              "size-1.5 shrink-0 rounded-full",
                              item.statusDot === "active"
                                ? "bg-emerald-500"
                                : "bg-muted-foreground/45",
                            )}
                            title={item.statusDot === "active" ? "Active" : "Paused"}
                          />
                        )}
                        {isSelected && (
                          <CornerDownLeft
                            className="size-3.5 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quiet Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-border/70 bg-muted/25 px-3.5 py-2 text-[11px] text-muted-foreground">
          <div className="flex items-center gap-3">
            <span>↑↓ Navigate</span>
            <span>↵ Open</span>
            <span>Esc Close</span>
          </div>
          {isLoadingEntities && <span>Loading team &amp; vault...</span>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
