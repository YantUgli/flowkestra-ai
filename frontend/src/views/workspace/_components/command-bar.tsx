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
import { MENU_ITEMS } from "@/live/menu.ts";
import { useLiveSession } from "@/live/use-live.ts";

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
  hasLiveSession: boolean,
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

  const items: CommandItem[] = [];

  if (hasLiveSession) {
    items.push(
      {
        id: "live-campaign",
        group: "Menu",
        label: MENU_ITEMS.campaign.label,
        subtitle: "Kelola campaign, brief, dan hasil promo",
        to: `/w/${wsId}${MENU_ITEMS.campaign.path}`,
        icon: Megaphone,
        keywords: "campaign brief promo",
      },
      {
        id: "live-approvals",
        group: "Menu",
        label: MENU_ITEMS.approvals.label,
        subtitle: "Tinjau dan setujui draf yang menunggu keputusan",
        to: `/w/${wsId}${MENU_ITEMS.approvals.path}`,
        icon: ShieldCheck,
        keywords: "approvals persetujuan setujui keputusan",
      },
      {
        id: "live-profile",
        group: "Menu",
        label: MENU_ITEMS.profile.label,
        subtitle: "Info usaha, produk, dan batasan promo",
        to: `/w/${wsId}${MENU_ITEMS.profile.path}`,
        icon: Briefcase,
        keywords: "profil usaha company profile produk",
      },
    );
  }

  items.push(
    // Core & Workrooms
    {
      id: "nav-home",
      group: "Menu",
      label: "Beranda",
      subtitle: "Ringkasan usaha dan daftar perhatian",
      to: `/w/${wsId}`,
      icon: Home,
      keywords: "beranda home overview dashboard summary attention metrics",
    },
    {
      id: "nav-projects",
      group: "Menu",
      label: "Proyek",
      subtitle: "Ruang proyek dan papan kolaborasi",
      to: `/w/${wsId}/rooms`,
      icon: FolderKanban,
      keywords: "proyek projects rooms suites boards canvases",
    },
    {
      id: "nav-meeting",
      group: "Menu",
      label: "Ruang rapat",
      subtitle: "Rapat langsung bersama asisten AI",
      to: `/w/${wsId}/meeting/live`,
      icon: Presentation,
      keywords: "ruang rapat meeting room live standup facilitation workshop",
    },
  );

  if (showLounge) {
    items.push({
      id: "nav-lounge",
      group: "Menu",
      label: "Ruang santai",
      subtitle: "Diskusi santai bersama Jaxx dan musik lo-fi",
      to: `/w/${wsId}/lounge`,
      icon: Coffee,
      keywords: "ruang santai lounge jaxx barista music lofi hangout brainstorm",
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
        group: "Studio konten",
        label: "Landing Pages",
        subtitle: "Studio konten",
        to: `/w/${wsId}/creative-social?tab=landing`,
        icon: Globe,
        keywords: "studio konten creative social landing pages website builder studio",
      });
    }
    if (isTabEnabled(enabledTabs, "creativeSocial", "social")) {
      items.push({
        id: "cs-social",
        group: "Studio konten",
        label: "Media Studio",
        subtitle: "Studio konten",
        to: `/w/${wsId}/creative-social?tab=social`,
        icon: Share2,
        keywords: "studio konten creative social media studio posts instagram tiktok linkedin",
      });
    }
    if (isTabEnabled(enabledTabs, "creativeSocial", "calendar")) {
      items.push({
        id: "cs-calendar",
        group: "Studio konten",
        label: "Posting Calendar",
        subtitle: "Studio konten",
        to: `/w/${wsId}/creative-social?tab=calendar`,
        icon: CalendarDays,
        keywords: "studio konten creative social posting calendar schedule queue",
      });
    }
    if (isTabEnabled(enabledTabs, "creativeSocial", "documents")) {
      items.push({
        id: "cs-documents",
        group: "Studio konten",
        label: "Documents",
        subtitle: "Studio konten",
        to: `/w/${wsId}/creative-social?tab=documents`,
        icon: FileSignature,
        keywords: "studio konten creative social documents templates quotation invoice proposal letterhead pdf studio",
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
          group: "Penjualan",
          label: "Penjualan · Overview",
          to: `/w/${wsId}/sales-ops?tab=overview`,
          icon: Briefcase,
          keywords: "penjualan sales ops crm overview command center",
        },
      },
      {
        tab: "inbox",
        item: {
          id: "sales-inbox",
          group: "Penjualan",
          label: "Penjualan · Inbox",
          to: `/w/${wsId}/sales-ops?tab=inbox`,
          icon: Inbox,
          keywords: "penjualan sales ops inbox whatsapp conversations chats messages",
        },
      },
      {
        tab: "pipeline",
        item: {
          id: "sales-pipeline",
          group: "Penjualan",
          label: "Penjualan · Sales Pipeline",
          to: `/w/${wsId}/sales-ops?tab=pipeline`,
          icon: Kanban,
          keywords: "penjualan sales ops pipeline deals stages kanban leads",
        },
      },
      {
        tab: "pipeline",
        item: {
          id: "sales-tickets",
          group: "Penjualan",
          label: "Penjualan · Support Tickets",
          to: `/w/${wsId}/sales-ops?tab=pipeline&view=tickets`,
          icon: LifeBuoy,
          keywords: "penjualan sales ops support tickets helpdesk issues sla",
        },
      },
      {
        tab: "contacts",
        item: {
          id: "sales-contacts",
          group: "Penjualan",
          label: "Penjualan · Contacts",
          to: `/w/${wsId}/sales-ops?tab=contacts`,
          icon: Users,
          keywords: "penjualan sales ops contacts customers companies directory leads",
        },
      },
      {
        tab: "bookings",
        item: {
          id: "sales-bookings",
          group: "Penjualan",
          label: "Penjualan · Booking Calendar",
          to: `/w/${wsId}/sales-ops?tab=bookings`,
          icon: Calendar,
          keywords: "penjualan sales ops booking calendar appointments schedule",
        },
      },
      {
        tab: "automations",
        item: {
          id: "sales-automations",
          group: "Penjualan",
          label: "Penjualan · Automations",
          to: `/w/${wsId}/sales-ops?tab=automations`,
          icon: Workflow,
          keywords: "penjualan sales ops automations workflows follow ups triggers",
        },
      },
      {
        tab: "approvals",
        item: {
          id: "sales-approvals",
          group: "Penjualan",
          label: "Penjualan · Approvals",
          to: `/w/${wsId}/sales-ops?tab=approvals`,
          icon: CheckSquare,
          keywords: "penjualan sales ops approvals action inbox hitl pending",
        },
      },
      {
        tab: "catalog",
        item: {
          id: "sales-catalog",
          group: "Penjualan",
          label: "Penjualan · Catalog",
          to: `/w/${wsId}/sales-ops?tab=catalog`,
          icon: ShoppingBag,
          keywords: "penjualan sales ops catalog products services pricing items",
        },
      },
      {
        tab: "settings",
        item: {
          id: "sales-settings",
          group: "Penjualan",
          label: "Penjualan · CRM Settings",
          to: `/w/${wsId}/sales-ops?tab=settings`,
          icon: Settings,
          keywords: "penjualan sales ops crm settings pipeline stages currency edition",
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
      group: "Menu",
      label: "Penawaran & invoice",
      subtitle: "Penawaran, invoice, kuitansi, dan buku dokumen",
      to: `/w/${wsId}/back-office`,
      icon: Receipt,
      keywords: "penawaran invoice back office invoices quotations receipts documents ledger accounting",
    });
  }

  // AI Office & Company Vault
  items.push(
    {
      id: "ai-team",
      group: "Asisten AI",
      label: "Asisten AI",
      subtitle: "Kelola dan tambah asisten AI",
      to: `/w/${wsId}/agents`,
      icon: Bot,
      keywords: "asisten ai team agents roster employees gia growth intelligent assistant hire",
    },
    {
      id: "vault-docs",
      group: "Dokumen & aturan",
      label: "Dokumen & aturan · Docs",
      subtitle: "Dokumen, panduan, dan templat yang diunggah",
      to: `/w/${wsId}/knowledge`,
      icon: Brain,
      keywords: "dokumen aturan company vault knowledge docs documents templates guides sops",
    },
    {
      id: "vault-active",
      group: "Dokumen & aturan",
      label: "Dokumen & aturan · Active Knowledge",
      subtitle: "Strategi marketing dan fondasi usaha yang aktif",
      to: `/w/${wsId}/knowledge?tab=active`,
      icon: Sparkles,
      keywords: "dokumen aturan company vault active knowledge synced strategy foundations",
    },
    {
      id: "vault-rules",
      group: "Dokumen & aturan",
      label: "Dokumen & aturan · Rules & Brand Voice",
      subtitle: "Gaya bahasa dan batasan kerja usaha",
      to: `/w/${wsId}/knowledge?tab=rules`,
      icon: ShieldCheck,
      keywords: "dokumen aturan company vault rules brand voice tone policies guardrails",
    },
    {
      id: "vault-memory",
      group: "Dokumen & aturan",
      label: "Dokumen & aturan · Memory",
      subtitle: "Fakta usaha dan peta keterkaitan tersimpan",
      to: `/w/${wsId}/knowledge?tab=memory`,
      icon: Brain,
      keywords: "dokumen aturan company vault memory facts graph connection map",
    },
  );

  // Settings (all 7 tabs) + Account + Support
  items.push(
    {
      id: "set-defaults",
      group: "Pengaturan",
      label: "Pengaturan · Company Defaults",
      to: `/w/${wsId}/settings?tab=defaults`,
      icon: Settings,
      keywords: "pengaturan settings company defaults profile logo checklist currency demo",
    },
    {
      id: "set-team",
      group: "Pengaturan",
      label: "Pengaturan · Team & Permissions",
      to: `/w/${wsId}/settings?tab=team`,
      icon: Users,
      keywords: "pengaturan settings team members permissions roles invites",
    },
    {
      id: "set-channels",
      group: "Pengaturan",
      label: "Pengaturan · Channels",
      to: `/w/${wsId}/settings?tab=channels`,
      icon: MessageSquare,
      keywords: "pengaturan settings channels whatsapp numbers groups insights messaging line",
    },
    {
      id: "set-integrations",
      group: "Pengaturan",
      label: "Pengaturan · Integrations",
      to: `/w/${wsId}/settings?tab=integrations`,
      icon: Plug,
      keywords: "pengaturan settings integrations google workspace gmail drive calendar connections",
    },
    {
      id: "set-billing",
      group: "Pengaturan",
      label: "Pengaturan · Billing Plan",
      to: `/w/${wsId}/settings?tab=billing`,
      icon: CreditCard,
      keywords: "pengaturan settings billing plan subscription credits upgrade usage",
    },
    {
      id: "set-modules",
      group: "Pengaturan",
      label: "Pengaturan · Workspace Modules",
      to: `/w/${wsId}/settings?tab=modules`,
      icon: Layers,
      keywords: "pengaturan settings workspace modules toggle sidebar visibility creative lounge",
    },
    {
      id: "set-audits",
      group: "Pengaturan",
      label: "Pengaturan · Audits & Privacy",
      to: `/w/${wsId}/settings?tab=audits`,
      icon: ShieldCheck,
      keywords: "pengaturan settings audits privacy compliance governance activity log checks",
    },
    {
      id: "nav-account",
      group: "Pengaturan",
      label: "Akun saya",
      subtitle: "Nama tampilan, email masuk, dan gaya AI pribadi",
      to: `/w/${wsId}/account`,
      icon: User,
      keywords: "akun saya personal settings my account profile email whatsapp memory",
    },
    {
      id: "nav-support",
      group: "Pengaturan",
      label: "Bantuan",
      subtitle: "Panduan, masukan, dan permintaan bantuan",
      to: `/w/${wsId}/support`,
      icon: HelpCircle,
      keywords: "bantuan help support feedback docs bug report contact",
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
  const liveSession = useLiveSession();
  const hasLiveSession = Boolean(liveSession && liveSession.perusahaan.id === workspaceId);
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
    () => buildStaticItems(workspaceId, hasLiveSession, enabledModules, enabledTabs),
    [workspaceId, hasLiveSession, enabledModules, enabledTabs],
  );

  const agentItems = useMemo<CommandItem[]>(() => {
    if (!agents) return [];
    return agents.map((agent) => ({
      id: `agent-${agent._id}`,
      group: "Asisten AI",
      label: agent.name,
      subtitle: agent.roleTitle || agent.description || "Asisten AI",
      to: `/w/${workspaceId}/agents/${agent._id}`,
      icon: Bot,
      keywords: `asisten ai agent teammate ${agent.tags.join(" ")} ${agent.roleTitle} ${agent.description}`,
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
        group: "Dokumen & aturan",
        label: doc.title,
        subtitle:
          doc.fileName || (isActiveMirror ? "Pengetahuan aktif" : "Dokumen usaha"),
        to: `/w/${workspaceId}/knowledge${isActiveMirror ? "?tab=active" : ""}`,
        icon: FileText,
        keywords: `dokumen aturan vault doc document knowledge ${doc.fileName ?? ""} ${doc.summary ?? ""}`,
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
        <DialogTitle className="sr-only">Pencarian cepat</DialogTitle>
        <DialogDescription className="sr-only">
          Cari dan buka halaman, tab, asisten AI, atau dokumen usaha.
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
            placeholder="Cari halaman, tab, asisten AI, atau dokumen..."
            aria-label="Cari di ruang kerja"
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
          aria-label="Hasil pencarian"
          className="max-h-[min(60vh,420px)] overflow-y-auto p-2"
        >
          {filteredItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-1.5 py-10 text-center">
              <Search className="size-5 text-muted-foreground/60" aria-hidden="true" />
              <p className="text-sm font-medium text-foreground">Tidak ada hasil yang cocok</p>
              <p className="text-xs text-muted-foreground">
                Coba cari nama halaman, tab, asisten AI, atau dokumen.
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
                            title={item.statusDot === "active" ? "Aktif" : "Dijeda"}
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
            <span>↑↓ Pilih</span>
            <span>↵ Buka</span>
            <span>Esc Tutup</span>
          </div>
          {isLoadingEntities && <span>Memuat asisten &amp; dokumen...</span>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
