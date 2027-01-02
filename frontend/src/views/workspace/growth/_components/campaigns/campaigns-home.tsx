import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  LayoutTemplate,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { FunnelIcon } from "@/components/funnel-icon.tsx";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  CAMPAIGN_FUNNEL_BLUEPRINTS,
  type FunnelBlueprintDef,
} from "@/convex/lib/campaign_funnel.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";

type HomeView =
  | { kind: "overview" }
  | { kind: "templates" }
  | { kind: "campaign"; roomId: Id<"rooms"> };
type FilterStatus = "all" | "active" | "draft" | "completed";

const BLANK_PREVIEW: {
  key: "custom";
  title: string;
  summary: string;
  stages: Array<{ id: string; label: string; cards: string[] }>;
} = {
  key: "custom",
  title: "Blank Campaign",
  summary:
    "Start with one clean starter card per stage so you can build your exact funnel from scratch.",
  stages: [
    { id: "attract", label: "1. Attract", cards: ["Main Traffic Post"] },
    { id: "capture", label: "2. Capture", cards: ["Offer Landing Page"] },
    { id: "nurture", label: "3. Nurture", cards: ["Follow-Up Message"] },
    { id: "convert", label: "4. Convert", cards: ["Pipeline & Won Revenue"] },
  ],
};

function formatMoney(amount: number, currency = "IDR"): string {
  const code = currency || "IDR";
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${code} ${Math.round(amount).toLocaleString()}`;
  }
}

function getDefaultNameForKey(key: string): string {
  if (key === "custom") return "New Campaign";
  const bp = CAMPAIGN_FUNNEL_BLUEPRINTS.find((b) => b.key === key);
  return bp ? `${bp.title} Campaign` : "New Campaign";
}

function normalizeBlueprintPreview(bp: FunnelBlueprintDef) {
  return {
    key: bp.key,
    title: bp.title,
    summary: bp.summary,
    stages: bp.stages.map((s) => ({
      id: s.id,
      label: s.label,
      cards: s.cards.map((c) => c.title),
    })),
  };
}

const GIA_STARTER_CHIPS: ReadonlyArray<{ label: string; prompt: string }> = [
  {
    label: "Promote an offer on Instagram",
    prompt:
      "I want to promote an offer on Instagram and turn viewers into WhatsApp leads. Run a quick 1-minute interview (3 short plain-English questions max) and then build the campaign funnel for me.",
  },
  {
    label: "Get more WhatsApp quote requests",
    prompt:
      "I want to get more WhatsApp quote requests from prospective customers. Ask me 3 quick plain-English questions about my offer and audience, then build the complete campaign funnel for me.",
  },
  {
    label: "Launch a free guide",
    prompt:
      "I want to launch a free guide or checklist to capture new leads and follow up smoothly. Ask me 3 quick plain-English questions, then build the campaign funnel for me.",
  },
  {
    label: "Re-engage past customers",
    prompt:
      "I want to re-engage past customers with a repeat-order promo via broadcast and WhatsApp. Ask me 3 quick plain-English questions, then build the campaign funnel for me.",
  },
];

export function CampaignsHome({
  workspaceId,
  canEdit,
  onOpenCampaign,
  onAskGiaHome,
}: {
  workspaceId: Id<"workspaces">;
  canEdit: boolean;
  onOpenCampaign: (roomId: Id<"rooms">) => void;
  onAskGiaHome?: (prompt: string) => Promise<void> | void;
}) {
  const data = useQuery(api.campaign_funnels.listFunnelCampaigns, { workspaceId });
  const crmSettings = useQuery(api.crm.getSettings, { workspaceId });
  const launchFunnel = useMutation(api.campaign_funnels.launchFunnelCampaign);
  const archiveRoom = useMutation(api.rooms.setArchived);

  const [homeView, setHomeView] = useState<HomeView>({ kind: "overview" });
  const [filter, setFilter] = useState<FilterStatus>("all");
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [expandedBlueprintKey, setExpandedBlueprintKey] = useState<string | null>(null);
  const [draftName, setDraftName] = useState<string>("");
  const [creating, setCreating] = useState(false);

  const filtered = useMemo(() => {
    const list = data?.campaigns ?? [];
    const q = search.trim().toLowerCase();
    return list.filter((item) => {
      if (filter !== "all" && item.status !== filter) return false;
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !item.slug.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [data?.campaigns, filter, search]);

  const pulse = useMemo(() => {
    const list = data?.campaigns ?? [];
    const activeCount = list.filter((c) => c.status === "active").length;
    const realChats = list.reduce((sum, c) => sum + (c.metrics.realInboxChats ?? 0), 0);
    const wonRevenue = list.reduce((sum, c) => sum + (c.metrics.wonRevenue ?? 0), 0);
    const currency =
      list.find((c) => c.metrics.currency)?.metrics.currency ||
      crmSettings?.defaultCurrency ||
      "IDR";
    return {
      totalCount: list.length,
      activeCount,
      realChats,
      wonRevenue,
      currency,
    };
  }, [data?.campaigns, crmSettings?.defaultCurrency]);

  const blueprintEntries = useMemo(
    () => [
      ...CAMPAIGN_FUNNEL_BLUEPRINTS.map((bp) => ({
        ...normalizeBlueprintPreview(bp),
        popular: Boolean(bp.popular),
        cardCount: bp.stages.reduce((acc, s) => acc + s.cards.length, 0),
        isBlank: false,
      })),
      {
        ...BLANK_PREVIEW,
        popular: false,
        cardCount: 4,
        isBlank: true,
      },
    ],
    [],
  );

  const handleToggleBlueprint = (key: string) => {
    if (expandedBlueprintKey === key) {
      setExpandedBlueprintKey(null);
      return;
    }
    setExpandedBlueprintKey(key);
    setDraftName(getDefaultNameForKey(key));
  };

  const selectedCampaign = useMemo(() => {
    if (homeView.kind !== "campaign") return null;
    return data?.campaigns.find((c) => c.roomId === homeView.roomId) ?? null;
  }, [data?.campaigns, homeView]);

  const handleOpenTemplatePicker = (initialKey?: string) => {
    if (initialKey) {
      setExpandedBlueprintKey(initialKey);
      setDraftName(getDefaultNameForKey(initialKey));
    } else {
      setExpandedBlueprintKey(null);
      setDraftName("");
    }
    setHomeView({ kind: "templates" });
  };

  const handleCreateCampaign = async (blueprintKey: string) => {
    if (!canEdit || creating) return;
    const finalName = draftName.trim() || getDefaultNameForKey(blueprintKey);
    setCreating(true);
    try {
      const res = await launchFunnel({
        workspaceId,
        blueprintKey,
        name: finalName,
      });
      toast.success(`Created ${res.name}`);
      onOpenCampaign(res.roomId);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not create campaign"));
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (roomId: Id<"rooms">, name: string) => {
    try {
      await archiveRoom({ roomId, archived: true });
      setHomeView((prev) =>
        prev.kind === "campaign" && prev.roomId === roomId
          ? { kind: "overview" }
          : prev,
      );
      toast.success(`Removed "${name}"`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not remove campaign"));
    }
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

  if (data === undefined) {
    return (
      <div className="@container h-full min-h-0 overflow-hidden">
        <div className="flex h-full min-h-0 flex-col @[480px]:flex-row">
          <div className="w-full shrink-0 space-y-2.5 border-b bg-muted/15 p-3 @[480px]:w-[308px] @[680px]:w-[336px] @[880px]:w-[352px] @[480px]:border-r @[480px]:border-b-0">
            <Skeleton className="h-14 w-full rounded-xl" />
            <Skeleton className="h-14 w-full rounded-xl" />
            <Skeleton className="mt-4 h-12 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-xl" />
          </div>
          <div className="flex-1 bg-background p-6">
            <Skeleton className="mx-auto h-64 max-w-2xl rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="@container h-full min-h-0 overflow-hidden">
      <div className="flex h-full min-h-0 flex-col @[480px]:flex-row">
      {/* LEFT COLUMN — Mirrors FunnelRail / AI Team Roster Rail */}
      <aside
        aria-label="Campaigns navigation"
        className="flex max-h-72 w-full shrink-0 flex-col gap-3 overflow-y-auto border-b bg-muted/15 p-3 @[480px]:max-h-none @[480px]:w-[308px] @[680px]:w-[336px] @[880px]:w-[352px] @[480px]:border-r @[480px]:border-b-0"
      >
        {/* 1. Campaign Overview (Welcome) */}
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
              <FunnelIcon className="size-3.5" />
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="truncate text-xs font-semibold text-foreground">
                Campaign Overview
              </div>
              <p className="truncate text-[11px] text-muted-foreground">
                Welcome &amp; funnel guide
              </p>
            </div>
          </button>
        </div>

        {/* 2. Pick from Template */}
        <div className="space-y-1.5 border-t border-border/60 pt-2.5">
          <button
            type="button"
            onClick={() => handleOpenTemplatePicker()}
            className={cn(
              "flex w-full min-w-0 cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              homeView.kind === "templates"
                ? "border-primary/50 bg-primary/10 text-foreground shadow-[inset_2.5px_0_0_var(--primary)] ring-1 ring-primary/15"
                : "border-border/40 bg-card/50 text-foreground/90 hover:bg-accent/50",
            )}
          >
            <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-primary">
              <LayoutTemplate className="size-3.5" />
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="truncate text-xs font-semibold text-foreground">
                Pick from Template
              </div>
              <p className="truncate text-[11px] text-muted-foreground">
                4 blueprints + blank
              </p>
            </div>
          </button>
        </div>

        {/* 3. List of Campaigns (All · Live · Draft · Done) */}
        <div className="space-y-2 border-t border-border/60 pt-2.5">
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-[11px] font-semibold text-muted-foreground">
                Your Campaigns
              </span>
              <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                {filtered.length}
              </span>
            </div>
            <button
              type="button"
              onClick={handleToggleSearch}
              aria-label={searchOpen ? "Close search" : "Search campaigns"}
              title={searchOpen ? "Close search" : "Search campaigns"}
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
              placeholder="Find campaign..."
              aria-label="Search campaigns"
              className="h-7 rounded-lg bg-background text-xs"
            />
          )}

          {/* Compact 4-word filter strip */}
          <div className="flex items-center gap-1 px-0.5">
            {(
              [
                { key: "all", label: "All" },
                { key: "active", label: "Live" },
                { key: "draft", label: "Draft" },
                { key: "completed", label: "Done" },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                className={cn(
                  "h-6 flex-1 cursor-pointer rounded-md text-[11px] transition-colors",
                  filter === item.key
                    ? "bg-card font-semibold text-foreground shadow-[inset_0_0_0_1px_var(--border)]"
                    : "text-muted-foreground hover:bg-accent/40 hover:text-foreground",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          {filtered.length === 0 ? (
            <p className="px-2 py-4 text-center text-[11px] text-muted-foreground">
              {data.campaigns.length === 0
                ? "No campaigns yet."
                : "No campaigns match."}
            </p>
          ) : (
            <div className="space-y-1.5">
              {filtered.map((item) => {
                const statusDot =
                  item.status === "active"
                    ? "bg-emerald-500"
                    : item.status === "completed"
                      ? "bg-primary"
                      : "bg-amber-500";
                const statusLabel =
                  item.status === "active"
                    ? "Live"
                    : item.status === "completed"
                      ? "Done"
                      : "Draft";

                const isSelected =
                  homeView.kind === "campaign" && homeView.roomId === item.roomId;

                return (
                  <div
                    key={item.roomId}
                    role="button"
                    tabIndex={0}
                    onClick={() =>
                      setHomeView({ kind: "campaign", roomId: item.roomId })
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setHomeView({ kind: "campaign", roomId: item.roomId });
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
                      className={cn("mt-1.5 size-2 shrink-0 rounded-full", statusDot)}
                      title={statusLabel}
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="truncate text-xs font-semibold text-foreground">
                        {item.name}
                      </div>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {item.readyCards}/{item.totalCards} ready
                        {item.metrics.wonRevenue > 0
                          ? ` · ${formatMoney(item.metrics.wonRevenue, item.metrics.currency)} won`
                          : ` · ${item.blueprintLabel}`}
                      </p>
                    </div>
                    {canEdit && (
                      <div
                        className="shrink-0 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <ConfirmDeleteButton
                          title={`Remove "${item.name}"?`}
                          description="This archives the campaign workspace. Linked landing pages, forms, posts, and contacts stay untouched."
                          confirmLabel="Remove"
                          onConfirm={() => handleDelete(item.roomId, item.name)}
                          variant="ghost"
                          size="icon"
                          className="size-6 text-muted-foreground hover:text-destructive"
                          aria-label={`Remove ${item.name}`}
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
      <main className="@container min-w-0 flex-1 overflow-y-auto bg-background p-5 sm:p-8">
        {homeView.kind === "campaign" && selectedCampaign ? (
          /* CAMPAIGN PERFORMANCE SUMMARY (before opening editor) */
          <div className="mx-auto max-w-2xl space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-4">
              <div className="flex min-w-0 flex-1 items-start gap-3.5">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/60 text-primary">
                  <FunnelIcon className="size-5" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <h1 className="truncate text-xl font-semibold tracking-tight text-foreground">
                    {selectedCampaign.name}
                  </h1>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <span>{selectedCampaign.blueprintLabel}</span>
                    <span>·</span>
                    <span
                      title="Automatically tracks which leads, chats, and sales came from this campaign."
                      className="inline-flex items-center rounded-md border border-border/60 bg-card/60 px-1.5 py-0.5 text-[11px] text-muted-foreground"
                    >
                      Tracking tag: {selectedCampaign.slug}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border/70 bg-card/60 px-3 text-xs">
                  <span
                    className={cn(
                      "size-2 rounded-full",
                      selectedCampaign.status === "active"
                        ? "bg-emerald-500"
                        : selectedCampaign.status === "completed"
                          ? "bg-primary"
                          : "bg-amber-500",
                    )}
                  />
                  <span>
                    {selectedCampaign.status === "active"
                      ? "Live"
                      : selectedCampaign.status === "completed"
                        ? "Done"
                        : "Draft"}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => onOpenCampaign(selectedCampaign.roomId)}
                  title="Edit campaign funnel"
                  aria-label="Edit campaign funnel"
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-primary/50 bg-primary/10 px-3 text-xs font-medium text-primary transition-colors hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <span>Edit</span>
                  <ArrowUpRight className="size-3.5" />
                </button>
              </div>
            </div>

            {/* 4-stat Campaign Performance Pulse */}
            <div className="grid grid-cols-2 gap-2.5 @[460px]:grid-cols-4">
              <div className="rounded-xl border border-border/60 bg-card/40 p-3.5">
                <div className="text-xl font-semibold text-foreground">
                  {selectedCampaign.metrics.viewsOrClicks.toLocaleString()}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Visits / clicks
                </div>
              </div>
              <div className="rounded-xl border border-border/60 bg-card/40 p-3.5">
                <div className="text-xl font-semibold text-foreground">
                  {selectedCampaign.metrics.leadsCount.toLocaleString()}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Leads captured
                </div>
              </div>
              <div
                className="rounded-xl border border-border/60 bg-card/40 p-3.5"
                title="Short promo replies (like YES or INFO) stay in Quiet Capture so they don't clutter your main Inbox."
              >
                <div className="text-xl font-semibold text-foreground">
                  {selectedCampaign.metrics.promoOnlyReplies}{" "}
                  <span className="text-xs font-normal text-muted-foreground">
                    / {selectedCampaign.metrics.realInboxChats}
                  </span>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Quick replies / real chats
                </div>
              </div>
              <div className="rounded-xl border border-border/60 bg-card/40 p-3.5">
                <div className="text-xl font-semibold text-primary">
                  {formatMoney(
                    selectedCampaign.metrics.wonRevenue,
                    selectedCampaign.metrics.currency,
                  )}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Closed won
                </div>
              </div>
            </div>

            {/* Calm Stage-by-Stage Performance Breakdown */}
            <div className="divide-y divide-border/60 text-xs">
              <div className="grid grid-cols-1 gap-1.5 py-3.5 @[420px]:grid-cols-[150px_1fr] @[420px]:gap-4">
                <span className="font-medium text-muted-foreground">1. Attract</span>
                <p className="text-foreground/90">
                  {selectedCampaign.metrics.viewsOrClicks.toLocaleString()} tracked visits &amp; link clicks
                </p>
              </div>
              <div className="grid grid-cols-1 gap-1.5 py-3.5 @[420px]:grid-cols-[150px_1fr] @[420px]:gap-4">
                <span className="font-medium text-muted-foreground">2. Capture</span>
                <p className="text-foreground/90">
                  {selectedCampaign.metrics.landingViews.toLocaleString()} landing page views ·{" "}
                  {selectedCampaign.metrics.formStarts.toLocaleString()} form starts ·{" "}
                  {selectedCampaign.metrics.formSubmissions.toLocaleString()} submitted
                </p>
              </div>
              <div className="grid grid-cols-1 gap-1.5 py-3.5 @[420px]:grid-cols-[150px_1fr] @[420px]:gap-4">
                <span className="font-medium text-muted-foreground">3. Nurture</span>
                <p className="text-foreground/90">
                  {selectedCampaign.metrics.promoOnlyReplies} quick replies ·{" "}
                  {selectedCampaign.metrics.realInboxChats} real Inbox chats ·{" "}
                  {selectedCampaign.metrics.broadcastSent} broadcast sent (
                  {selectedCampaign.metrics.broadcastReplies} replies)
                </p>
              </div>
              <div className="grid grid-cols-1 gap-1.5 py-3.5 @[420px]:grid-cols-[150px_1fr] @[420px]:gap-4">
                <span className="font-medium text-muted-foreground">4. Convert</span>
                <p className="text-foreground/90">
                  {selectedCampaign.metrics.dealsCount} deals ·{" "}
                  {selectedCampaign.metrics.wonCount} won ·{" "}
                  {formatMoney(
                    selectedCampaign.metrics.wonRevenue,
                    selectedCampaign.metrics.currency,
                  )}{" "}
                  revenue
                </p>
              </div>
              <div className="grid grid-cols-1 gap-1.5 py-3.5 @[420px]:grid-cols-[150px_1fr] @[420px]:gap-4">
                <span className="font-medium text-muted-foreground">
                  Funnel Readiness
                </span>
                <p className="text-foreground/90">
                  {selectedCampaign.readyCards} of {selectedCampaign.totalCards} cards ready
                  {selectedCampaign.briefSentCount > 0
                    ? ` · ${selectedCampaign.briefSentCount} briefs sent`
                    : ""}
                </p>
              </div>
            </div>
          </div>
        ) : homeView.kind === "overview" ? (
          <div className="mx-auto max-w-2xl space-y-6">
            {/* Header */}
            <div className="flex items-start gap-3.5 border-b border-border/60 pb-5">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/60 text-primary">
                <FunnelIcon className="size-5" />
              </div>
              <div className="min-w-0 space-y-1">
                <h1 className="text-xl font-semibold tracking-tight text-foreground">
                  Campaigns
                </h1>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Turn social posts, landing pages, forms, and WhatsApp chats into one trackable revenue funnel. Pick a blueprint or click any campaign on the left to open its workspace.
                </p>
              </div>
            </div>

            {/* Compact 3-number live pulse */}
            <div className="grid grid-cols-1 gap-3 @[420px]:grid-cols-3">
              <div className="rounded-xl border border-border/60 bg-card/40 p-3.5">
                <div className="text-xl font-semibold text-foreground">
                  {pulse.activeCount}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Active campaigns
                  {pulse.totalCount > pulse.activeCount
                    ? ` (${pulse.totalCount} total)`
                    : ""}
                </div>
              </div>
              <div className="rounded-xl border border-border/60 bg-card/40 p-3.5">
                <div className="text-xl font-semibold text-foreground">
                  {pulse.realChats.toLocaleString()}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Real chats across funnels
                </div>
              </div>
              <div className="rounded-xl border border-border/60 bg-card/40 p-3.5">
                <div className="text-xl font-semibold text-primary">
                  {formatMoney(pulse.wonRevenue, pulse.currency)}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Won revenue (UTM tracked)
                </div>
              </div>
            </div>

            {/* Quick 3-step funnel guide (calm horizontal rows) */}
            <div className="divide-y divide-border/60 text-xs">
              <div className="grid grid-cols-1 gap-1.5 py-3.5 @[420px]:grid-cols-[150px_1fr] @[420px]:gap-4">
                <span className="font-medium text-muted-foreground">
                  1. Plan &amp; Brief
                </span>
                <p className="leading-relaxed text-foreground/90">
                  Start from a proven funnel blueprint, draft your Master Campaign Brief with GIA, and send ready-to-go step briefs to your team or agency.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-1.5 py-3.5 @[420px]:grid-cols-[150px_1fr] @[420px]:gap-4">
                <span className="font-medium text-muted-foreground">
                  2. Build &amp; Wire
                </span>
                <p className="leading-relaxed text-foreground/90">
                  Open any card in its own tool (Media Studio, Landing Pages, Forms, Links, Broadcasts) or reuse live assets safely with 1-click Auto-Wire.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-1.5 py-3.5 @[420px]:grid-cols-[150px_1fr] @[420px]:gap-4">
                <span className="font-medium text-muted-foreground">
                  3. Track &amp; Present
                </span>
                <p className="leading-relaxed text-foreground/90">
                  Switch to Live Results for real UTM numbers and GIA drop-off checks, or click Present to walk through the funnel on a large screen.
                </p>
              </div>
            </div>

            {/* Quick start buttons + 1-minute GIA starter chips */}
            {canEdit && (
              <div className="space-y-3 pt-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  {onAskGiaHome && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void onAskGiaHome(
                          "Help me build a new marketing campaign in 1 minute. Ask me 3 quick plain-English questions about what I'm promoting, who it's for, and how I want leads to reach me — then create the full campaign funnel for me.",
                        )
                      }
                      className="h-8 cursor-pointer gap-1.5 border-primary/40 bg-card/70 text-xs font-medium text-foreground hover:bg-accent"
                    >
                      <Sparkles className="size-3.5 text-primary" />
                      <span>Build with GIA (1 min)</span>
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleOpenTemplatePicker()}
                    className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/60 text-xs font-medium text-foreground hover:bg-accent"
                  >
                    <LayoutTemplate className="size-3.5 text-primary" />
                    <span>Pick from Template</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleOpenTemplatePicker("custom")}
                    className="h-8 cursor-pointer gap-1.5 text-xs"
                  >
                    <Plus className="size-3.5" />
                    <span>Blank Campaign</span>
                  </Button>
                </div>

                {onAskGiaHome && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] text-muted-foreground">
                      Or tap a quick goal and let GIA build the funnel with you:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {GIA_STARTER_CHIPS.map((chip) => (
                        <button
                          key={chip.label}
                          type="button"
                          onClick={() => void onAskGiaHome(chip.prompt)}
                          className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border border-border/60 bg-card/40 px-2.5 text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:bg-accent/60 hover:text-foreground"
                        >
                          <Sparkles className="size-3 text-primary/80" />
                          <span>{chip.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          /* TEMPLATE CHOOSER — Accordion Cards */
          <div className="mx-auto max-w-2xl space-y-5">
            <div className="flex items-start gap-3.5 border-b border-border/60 pb-4">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/60 text-primary">
                <LayoutTemplate className="size-5" />
              </div>
              <div className="min-w-0 space-y-1">
                <h1 className="text-xl font-semibold tracking-tight text-foreground">
                  Pick a funnel blueprint
                </h1>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Expand any blueprint card to preview its 4 stages, name your campaign, and click Create Campaign.
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              {blueprintEntries.map((entry) => {
                const isExpanded = expandedBlueprintKey === entry.key;
                return (
                  <div
                    key={entry.key}
                    className={cn(
                      "rounded-xl border transition-colors",
                      isExpanded
                        ? "border-primary/50 bg-card/60 shadow-[inset_2.5px_0_0_var(--primary)] ring-1 ring-primary/15"
                        : entry.isBlank
                          ? "border-dashed border-border/60 bg-card/25 hover:bg-accent/40"
                          : "border-border/50 bg-card/40 hover:bg-accent/40",
                    )}
                  >
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => handleToggleBlueprint(entry.key)}
                      className="flex w-full cursor-pointer flex-col gap-1.5 p-3.5 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                          {entry.isBlank && <Plus className="size-3.5" />}
                          <span>{entry.title}</span>
                        </span>
                        <div className="flex shrink-0 items-center gap-2 text-[11px] text-muted-foreground">
                          <span>
                            {entry.popular ? "Popular · " : ""}
                            {entry.cardCount} cards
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
                        {entry.summary}
                      </p>
                    </button>

                    {isExpanded && (
                      <div className="space-y-3.5 border-t border-border/60 px-3.5 pt-3.5 pb-4">
                        <div className="grid grid-cols-1 gap-2 @[480px]:grid-cols-2">
                          {entry.stages.map((stage) => (
                            <div
                              key={stage.id}
                              className="space-y-1.5 rounded-xl border border-border/50 bg-background/60 p-3"
                            >
                              <div className="text-[11px] font-semibold text-foreground">
                                {stage.label}
                              </div>
                              <ul className="space-y-1 text-[11px] text-muted-foreground">
                                {stage.cards.map((title) => (
                                  <li key={title} className="truncate">
                                    · {title}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ))}
                        </div>

                        {canEdit && (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              void handleCreateCampaign(entry.key);
                            }}
                            className="flex flex-col gap-2 border-t border-border/50 pt-3.5 @[420px]:flex-row @[420px]:items-end"
                          >
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <Label
                                htmlFor={`new-campaign-name-${entry.key}`}
                                className="text-xs"
                              >
                                Campaign Name
                              </Label>
                              <Input
                                id={`new-campaign-name-${entry.key}`}
                                value={draftName}
                                onChange={(e) => setDraftName(e.target.value)}
                                placeholder="e.g. Q1 Promo — IG Reel to WhatsApp"
                                className="h-9 rounded-lg bg-background text-xs"
                              />
                            </div>
                            <Button
                              type="submit"
                              size="sm"
                              variant="outline"
                              disabled={creating}
                              className="h-9 shrink-0 cursor-pointer gap-1.5 border-border/80 bg-card/80 px-3.5 text-xs font-medium text-foreground hover:bg-accent"
                            >
                              {creating ? (
                                <Spinner className="size-3.5" />
                              ) : (
                                <ArrowRight className="size-3.5" />
                              )}
                              <span>Create Campaign</span>
                            </Button>
                          </form>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>
      </div>
    </div>
  );
}
