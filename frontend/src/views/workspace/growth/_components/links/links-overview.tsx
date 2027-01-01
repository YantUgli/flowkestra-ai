import { useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  Code2,
  Copy,
  LayoutTemplate,
  Link2,
  MessageSquare,
  Plus,
  QrCode,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { WhatsAppLogoSvg } from "@/components/rotator-widget-card.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { cn } from "@/lib/utils.ts";
import { WaQrCodeCard } from "../wa-link-preview-pane.tsx";
import {
  LINK_STARTER_TEMPLATES,
  MODE_LABELS,
  type LinkStarterTemplate,
  type RotatorLinkItem,
  type StudioTab,
} from "./links-types.ts";

type StatusFilter = "all" | "active" | "paused";

type HomeView =
  | { kind: "overview" }
  | { kind: "templates" }
  | { kind: "link"; linkId: Id<"crmRotatorLinks"> };

const GIA_USE_CASES: readonly {
  label: string;
  prompt: string;
  targetTab: StudioTab;
  fallbackTemplateSlug: string;
}[] = [
  {
    label: "Website button that directs leads across my sales team",
    prompt:
      "Help me step by step create a WhatsApp website widget/button that connects to our team's inbox and directs incoming leads across my sales team. Draft it live in the editor first, then guide me through missing details, adding team reps, and pasting it onto my website.",
    targetTab: "widget",
    fallbackTemplateSlug: "team_desk",
  },
  {
    label: "QR code on a flyer to claim a promo offer",
    prompt:
      "Help me step by step create a WhatsApp link and QR code for a flyer so customers can claim a promo offer with a friendly pre-filled message. Draft it live in the editor first, then guide me through missing details and downloading the print-ready QR code.",
    targetTab: "links",
    fallbackTemplateSlug: "promo_ad",
  },
] as const;

const TEMPLATE_KIND_LABELS: Readonly<Record<StudioTab, string>> = {
  links: "Link & QR",
  widget: "Website button",
  rotator: "Team sharing",
};

export function LinksOverview({
  links,
  origin,
  highlightLabel,
  onOpenCreateStudio,
  onLaunchStarterTemplate,
  onOpenEditStudio,
  onCopyLink,
  onOpenQrModal,
  onDeleteLink,
  onAskGia,
}: {
  links: RotatorLinkItem[] | undefined;
  origin: string;
  highlightLabel?: string | null;
  onOpenCreateStudio: (initialTab: StudioTab) => void;
  onLaunchStarterTemplate: (template: LinkStarterTemplate) => void;
  onOpenEditStudio: (link: RotatorLinkItem, initialTab: StudioTab) => void;
  onCopyLink: (url: string) => void;
  onOpenQrModal: (link: RotatorLinkItem) => void;
  onDeleteLink: (rotatorId: Id<"crmRotatorLinks">) => Promise<void>;
  onAskGia?: (prompt: string, targetTab?: StudioTab) => void;
}) {
  const [homeView, setHomeView] = useState<HomeView>({ kind: "overview" });
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [giaPrompt, setGiaPrompt] = useState("");
  const [expandedSlug, setExpandedSlug] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const stats = useMemo(() => {
    const items = links ?? [];
    let activeCount = 0;
    let pausedCount = 0;
    let totalClicks = 0;
    let topLink: RotatorLinkItem | null = null;

    for (const item of items) {
      if (item.status === "active") activeCount += 1;
      else pausedCount += 1;
      const clicks = item.clicks ?? 0;
      totalClicks += clicks;
      if (!topLink || clicks > (topLink.clicks ?? 0)) {
        topLink = item;
      }
    }

    return {
      total: items.length,
      activeCount,
      pausedCount,
      totalClicks,
      topLink,
    };
  }, [links]);

  const filteredLinks = useMemo(() => {
    if (!links) return [];
    const q = searchQuery.trim().toLowerCase();
    return links.filter((link) => {
      if (statusFilter !== "all" && link.status !== statusFilter) return false;
      if (!q) return true;
      return (
        link.name.toLowerCase().includes(q) ||
        link.slug.toLowerCase().includes(q)
      );
    });
  }, [links, statusFilter, searchQuery]);

  const selectedLink = useMemo(() => {
    if (homeView.kind !== "link" || !links) return null;
    return links.find((l) => l._id === homeView.linkId) ?? null;
  }, [homeView, links]);

  const handleToggleSearch = () => {
    if (searchOpen) {
      setSearchQuery("");
      setSearchOpen(false);
    } else {
      setSearchOpen(true);
      window.requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  };

  const handleAskGiaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = giaPrompt.trim();
    if (!clean) return;
    if (onAskGia) {
      onAskGia(clean);
      setGiaPrompt("");
    } else {
      onOpenCreateStudio("links");
    }
  };

  const handleUseCaseClick = (useCase: (typeof GIA_USE_CASES)[number]) => {
    if (onAskGia) {
      onAskGia(useCase.prompt, useCase.targetTab);
      return;
    }
    const matchingTemplate = LINK_STARTER_TEMPLATES.find(
      (tpl) => tpl.slug === useCase.fallbackTemplateSlug,
    );
    if (matchingTemplate) {
      onLaunchStarterTemplate(matchingTemplate);
    } else {
      onOpenCreateStudio("links");
    }
  };

  const handleDelete = async (rotatorId: Id<"crmRotatorLinks">) => {
    await onDeleteLink(rotatorId);
    setHomeView((prev) =>
      prev.kind === "link" && prev.linkId === rotatorId
        ? { kind: "overview" }
        : prev,
    );
  };

  return (
    <div className="@container h-full min-h-0 overflow-hidden">
      <div className="flex h-full min-h-0 flex-col @[480px]:flex-row">
        {/* LEFT COLUMN — Shaded Navigation & Saved Links */}
        <aside
          aria-label="WhatsApp Links navigation"
          className="flex max-h-72 w-full shrink-0 flex-col gap-3 overflow-y-auto border-b bg-muted/15 p-3 @[480px]:max-h-none @[480px]:w-[308px] @[680px]:w-[336px] @[880px]:w-[352px] @[480px]:border-r @[480px]:border-b-0"
        >
          {/* Top Cards: Links Overview & Starter Templates */}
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
                <Link2 className="size-3.5" />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="truncate text-xs font-semibold text-foreground">
                  Links Overview
                </div>
                <p className="truncate text-[11px] text-muted-foreground">
                  Create with GIA &amp; stats
                </p>
              </div>
            </button>
          </div>

          <div className="space-y-1.5 border-t border-border/60 pt-2.5">
            <button
              type="button"
              onClick={() => setHomeView({ kind: "templates" })}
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
                  Starter Templates
                </div>
                <p className="truncate text-[11px] text-muted-foreground">
                  {LINK_STARTER_TEMPLATES.length} quick link presets
                </p>
              </div>
            </button>
          </div>

          {/* Your Links List */}
          <div className="space-y-2 border-t border-border/60 pt-2.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-[11px] font-semibold text-muted-foreground">
                  Your Links
                </span>
                <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground tabular-nums">
                  {links === undefined ? "…" : filteredLinks.length}
                </span>
              </div>
              <button
                type="button"
                onClick={handleToggleSearch}
                aria-label={searchOpen ? "Close search" : "Search links"}
                title={searchOpen ? "Close search" : "Search links"}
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
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Find link…"
                aria-label="Search WhatsApp links"
                className="h-7 rounded-lg bg-background text-xs"
              />
            )}

            {/* Compact 3-word filter strip */}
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
                  onClick={() => setStatusFilter(item.key)}
                  className={cn(
                    "h-6 flex-1 cursor-pointer rounded-md px-1 text-[11px] transition-colors",
                    statusFilter === item.key
                      ? "bg-card font-semibold text-foreground shadow-[inset_0_0_0_1px_var(--border)]"
                      : "text-muted-foreground hover:bg-accent/40 hover:text-foreground",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {links === undefined ? (
              <div className="space-y-1.5 pt-0.5">
                <Skeleton className="h-12 w-full rounded-xl" />
                <Skeleton className="h-12 w-full rounded-xl" />
                <Skeleton className="h-12 w-full rounded-xl" />
              </div>
            ) : filteredLinks.length === 0 ? (
              <p className="px-2 py-4 text-center text-[11px] text-muted-foreground">
                {links.length === 0 ? "No links yet." : "No links match."}
              </p>
            ) : (
              <div className="space-y-1.5">
                {filteredLinks.map((link) => {
                  const isActive = link.status === "active";
                  const clicks = link.clicks ?? 0;
                  const isSelected =
                    homeView.kind === "link" && homeView.linkId === link._id;
                  const isHighlighted = Boolean(
                    !isSelected &&
                      highlightLabel &&
                      link.name
                        .toLowerCase()
                        .includes(highlightLabel.toLowerCase()),
                  );

                  return (
                    <div
                      key={link._id}
                      role="button"
                      tabIndex={0}
                      onClick={() =>
                        setHomeView({ kind: "link", linkId: link._id })
                      }
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setHomeView({ kind: "link", linkId: link._id });
                        }
                      }}
                      className={cn(
                        "group flex w-full min-w-0 cursor-pointer items-start gap-2 rounded-xl border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                        isSelected
                          ? "border-primary/50 bg-primary/10 text-foreground shadow-[inset_2.5px_0_0_var(--primary)] ring-1 ring-primary/15"
                          : isHighlighted
                            ? "border-primary/40 bg-card/60 shadow-[inset_2px_0_0_var(--primary)] hover:bg-accent/50"
                            : "border-border/40 bg-card/50 hover:bg-accent/50",
                      )}
                    >
                      <span
                        className={cn(
                          "mt-1.5 size-2 shrink-0 rounded-full",
                          isActive
                            ? "bg-emerald-500"
                            : "bg-muted-foreground/45",
                        )}
                        title={isActive ? "Active" : "Paused"}
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="truncate text-xs font-semibold text-foreground">
                          {link.name}
                        </div>
                        <p className="truncate text-[11px] text-muted-foreground tabular-nums">
                          {clicks} {clicks === 1 ? "click" : "clicks"} · /wa/
                          {link.slug}
                        </p>
                      </div>
                      <div
                        className="shrink-0 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <ConfirmDeleteButton
                          itemName={link.name}
                          itemType="WhatsApp link"
                          onConfirm={() => handleDelete(link._id)}
                          variant="ghost"
                          size="icon"
                          className="size-6 cursor-pointer text-muted-foreground hover:text-destructive"
                          ariaLabel={`Delete ${link.name}`}
                        >
                          <Trash2 className="size-3" />
                        </ConfirmDeleteButton>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* RIGHT COLUMN — Calm Dark Open Canvas */}
        <main className="min-w-0 flex-1 overflow-y-auto bg-background p-5 sm:p-8">
          {homeView.kind === "link" && selectedLink ? (
            /* C. LINK PREVIEW (before opening editor) */
            (() => {
              const isActive = selectedLink.status === "active";
              const clicks = selectedLink.clicks ?? 0;
              const publicUrl = `${origin}/wa/${selectedLink.slug}`;
              const hasCustomTeam = !(
                selectedLink.operators.length === 1 &&
                selectedLink.operators[0]?.id === "op_default"
              );
              const previewMessage =
                selectedLink.messageTemplate?.trim() ||
                "Hi! I'd like to ask about your products and pricing.";

              return (
                <div className="mx-auto max-w-2xl space-y-6">
                  {/* Calm Header */}
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-4">
                    <div className="flex min-w-0 flex-1 items-start gap-3.5">
                      <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/60 text-emerald-500">
                        <WhatsAppLogoSvg className="size-5" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <h1 className="truncate text-xl font-semibold tracking-tight text-foreground">
                          {selectedLink.name}
                        </h1>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <span className="min-w-0 font-mono [overflow-wrap:anywhere]">
                            /wa/{selectedLink.slug}
                          </span>
                          <button
                            type="button"
                            onClick={() => onCopyLink(publicUrl)}
                            title="Copy full WhatsApp link"
                            aria-label={`Copy link for ${selectedLink.name}`}
                            className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
                          >
                            <Copy className="size-3" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border/70 bg-card/60 px-3 text-xs">
                        <span
                          className={cn(
                            "size-2 rounded-full",
                            isActive
                              ? "bg-emerald-500"
                              : "bg-muted-foreground/45",
                          )}
                        />
                        <span>{isActive ? "Active" : "Paused"}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenEditStudio(selectedLink, "links")}
                        title="Open link editor"
                        aria-label={`Edit ${selectedLink.name}`}
                        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-primary/50 bg-primary/10 px-3 text-xs font-medium text-primary transition-colors hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        <span>Edit</span>
                        <ArrowUpRight className="size-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Compact 3-stat pulse */}
                  <div className="@container">
                    <div className="grid grid-cols-1 gap-2.5 @[420px]:grid-cols-3">
                      <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                        <div className="text-xl font-semibold text-foreground tabular-nums">
                          {clicks}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Total clicks
                        </div>
                      </div>
                      <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                        <div className="text-sm font-semibold leading-snug text-foreground [overflow-wrap:anywhere]">
                          {hasCustomTeam
                            ? MODE_LABELS[selectedLink.mode] ??
                              selectedLink.mode
                            : "Single number"}
                        </div>
                        <div className="mt-0.5 text-[11px] text-muted-foreground">
                          {hasCustomTeam
                            ? `Routing · ${selectedLink.operators.length} reps`
                            : "Routing mode"}
                        </div>
                      </div>
                      <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                        <div
                          className={cn(
                            "text-xl font-semibold",
                            isActive ? "text-emerald-500" : "text-foreground",
                          )}
                        >
                          {isActive ? "Active" : "Paused"}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Status
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Clean Live Preview: QR Card + Pre-filled Message */}
                  <div className="@container">
                    <div className="grid grid-cols-1 items-start gap-4 @[640px]:grid-cols-2">
                      <WaQrCodeCard
                        url={publicUrl}
                        slug={selectedLink.slug}
                        isSaved
                        compact
                        onCopyLink={() => onCopyLink(publicUrl)}
                      />

                      <div className="min-w-0 space-y-3 rounded-xl border border-border/70 bg-card/50 p-4">
                        <div className="flex items-center gap-1.5">
                          <MessageSquare className="size-3.5 text-emerald-500" />
                          <p className="text-xs font-semibold text-foreground">
                            Pre-filled message preview
                          </p>
                        </div>
                        <p className="text-[11px] leading-relaxed text-muted-foreground">
                          When a customer taps your link or scans the QR code,
                          this message opens ready to send in WhatsApp:
                        </p>
                        <div className="rounded-xl rounded-tr-xs border border-emerald-500/20 bg-emerald-500/10 px-3 py-2.5 text-xs leading-relaxed text-foreground whitespace-pre-wrap [overflow-wrap:anywhere]">
                          {previewMessage}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Calm secondary actions */}
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onOpenEditStudio(selectedLink, "widget")}
                      className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/60 text-xs font-medium text-foreground hover:bg-accent"
                    >
                      <Code2 className="size-3.5 text-primary" />
                      <span>Website Chat Button</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onOpenQrModal(selectedLink)}
                      className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/60 text-xs font-medium text-foreground hover:bg-accent"
                    >
                      <QrCode className="size-3.5 text-primary" />
                      <span>Open QR Popup</span>
                    </Button>
                  </div>
                </div>
              );
            })()
          ) : homeView.kind === "templates" ? (
            /* B. STARTER TEMPLATES (Single-open calm accordion) */
            <div className="mx-auto max-w-2xl space-y-6">
              <div className="flex items-start gap-3.5 border-b border-border/60 pb-4">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/60 text-primary">
                  <LayoutTemplate className="size-5" />
                </div>
                <div className="min-w-0 space-y-1">
                  <h1 className="text-xl font-semibold tracking-tight text-foreground">
                    Starter Templates
                  </h1>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Pick a ready-made preset to launch a short link, QR code,
                    website button, or team desk in seconds.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                {LINK_STARTER_TEMPLATES.map((tpl) => {
                  const isExpanded = expandedSlug === tpl.slug;
                  return (
                    <div
                      key={tpl.slug}
                      className={cn(
                        "rounded-xl border transition-colors",
                        isExpanded
                          ? "border-primary/50 bg-card/60 shadow-[inset_2.5px_0_0_var(--primary)] ring-1 ring-primary/15"
                          : "border-border/50 bg-card/40 hover:bg-accent/40",
                      )}
                    >
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() =>
                          setExpandedSlug((prev) =>
                            prev === tpl.slug ? null : tpl.slug,
                          )
                        }
                        className="flex w-full cursor-pointer flex-col gap-1.5 p-3.5 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="min-w-0 truncate text-xs font-semibold text-foreground">
                            {tpl.title}
                          </span>
                          <div className="flex shrink-0 items-center gap-2 text-[11px] text-muted-foreground">
                            <span>
                              {tpl.recommendedStart ? "Start here · " : ""}
                              {TEMPLATE_KIND_LABELS[tpl.initialTab]}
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
                          {tpl.summary}
                        </p>
                      </button>

                      {isExpanded && (
                        <div className="space-y-3.5 border-t border-border/60 px-3.5 pt-3.5 pb-4">
                          <div className="space-y-1.5 rounded-xl border border-border/50 bg-background/60 p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <span className="font-semibold text-foreground">
                                Default pre-filled message
                              </span>
                              <span className="font-mono text-muted-foreground">
                                /wa/{tpl.defaultSlug}
                              </span>
                            </div>
                            <p className="text-xs leading-relaxed text-foreground/90 whitespace-pre-wrap [overflow-wrap:anywhere]">
                              &ldquo;{tpl.messageTemplate}&rdquo;
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-3.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => onLaunchStarterTemplate(tpl)}
                              className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/80 px-3.5 text-xs font-medium text-foreground hover:bg-accent"
                            >
                              <ArrowRight className="size-3.5" />
                              <span>Use Template</span>
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* A. LINKS OVERVIEW (Default) */
            <div className="mx-auto max-w-2xl space-y-6">
              {/* Calm Header */}
              <div className="space-y-4 border-b border-border/60 pb-5">
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/60 text-emerald-500">
                    <WhatsAppLogoSvg className="size-5" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <h1 className="text-xl font-semibold tracking-tight text-foreground">
                      WhatsApp Links
                    </h1>
                    <p className="text-xs text-muted-foreground">
                      Connect customers straight to your team&apos;s inbox.
                    </p>
                  </div>
                </div>

                <div className="space-y-2 text-xs leading-relaxed text-muted-foreground">
                  <p>
                    Create a WhatsApp link that connects directly to your
                    team&apos;s inbox. Customers can reach you from a widget or
                    button on your website, by scanning a QR code on printed
                    flyers, or by tapping the link in your social media bio.
                  </p>
                  <p>
                    GIA can help you step by step with both creation and
                    implementation — from writing a friendly pre-filled message
                    and setting up team routing, to getting your link, QR code,
                    or button live.
                  </p>
                </div>

                <div className="space-y-2 pt-1">
                  <div className="text-[11px] font-medium text-muted-foreground">
                    Example use cases
                  </div>
                  <ul className="space-y-2">
                    {GIA_USE_CASES.map((useCase) => (
                      <li
                        key={useCase.label}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/50 bg-card/30 px-3 py-2"
                      >
                        <span className="min-w-0 flex-1 text-xs leading-snug text-foreground/90">
                          {useCase.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUseCaseClick(useCase)}
                          className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-border/70 bg-background/80 px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        >
                          <Plus className="size-3 text-primary" />
                          <span>Try with GIA</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* GIA Front-and-Center Launcher */}
              <section
                aria-label="Build a WhatsApp link with GIA"
                className="space-y-3 rounded-2xl border border-border/70 bg-card/40 p-4 sm:p-5"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <Sparkles className="size-3.5 text-primary" />
                  <span>Tell GIA what link you want to create</span>
                </div>

                <div className="@container">
                  <form
                    onSubmit={handleAskGiaSubmit}
                    className="flex flex-col gap-2 @[460px]:flex-row @[460px]:items-center"
                  >
                    <Input
                      value={giaPrompt}
                      onChange={(e) => setGiaPrompt(e.target.value)}
                      placeholder="e.g. Promo link with a friendly message…"
                      aria-label="Describe the WhatsApp link you want GIA to build"
                      className="h-9 min-w-0 flex-1 rounded-xl border-border/70 bg-background text-xs focus-visible:border-primary/60"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      variant="outline"
                      disabled={giaPrompt.trim().length === 0}
                      className="h-9 shrink-0 cursor-pointer gap-1.5 rounded-xl border-border/80 bg-card/80 px-3.5 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-45"
                    >
                      <Sparkles className="size-3.5 text-primary" />
                      <span>Build with GIA</span>
                    </Button>
                  </form>
                </div>

                <p className="text-[11px] leading-snug text-muted-foreground">
                  GIA opens the editor, drafts your setup live, and walks you
                  step by step to put it live.
                </p>
              </section>

              {/* Compact 3-number live pulse */}
              <div className="@container">
                <div className="grid grid-cols-1 gap-3 @[420px]:grid-cols-3">
                  <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                    <div className="text-xl font-semibold text-foreground tabular-nums">
                      {links === undefined ? "—" : stats.activeCount}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Active links
                    </div>
                  </div>
                  <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                    <div className="text-xl font-semibold text-foreground tabular-nums">
                      {links === undefined ? "—" : stats.totalClicks}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Total clicks
                    </div>
                  </div>
                  <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                    <div className="line-clamp-2 min-h-[1.75rem] text-[13px] font-semibold leading-snug text-foreground">
                      {links === undefined
                        ? "—"
                        : stats.topLink
                          ? stats.topLink.name
                          : "—"}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-muted-foreground tabular-nums">
                      {stats.topLink
                        ? `Top link · ${stats.topLink.clicks ?? 0} ${(stats.topLink.clicks ?? 0) === 1 ? "click" : "clicks"}`
                        : "Top link"}
                    </div>
                  </div>
                </div>
              </div>

              {/* Quiet quick action buttons */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setHomeView({ kind: "templates" })}
                  className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/60 text-xs font-medium text-foreground hover:bg-accent"
                >
                  <LayoutTemplate className="size-3.5 text-primary" />
                  <span>Starter Templates</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onOpenCreateStudio("links")}
                  className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/60 text-xs font-medium text-foreground hover:bg-accent"
                >
                  <Plus className="size-3.5" />
                  <span>Blank Link</span>
                </Button>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
