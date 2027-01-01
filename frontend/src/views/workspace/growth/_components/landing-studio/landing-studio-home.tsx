import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  CalendarClock,
  Check,
  ChevronDown,
  Copy,
  CopyPlus,
  ExternalLink,
  FileCode2,
  FileText,
  Globe,
  LayoutTemplate,
  MessageSquareHeart,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { cn } from "@/lib/utils.ts";
import type {
  LandingBrandKit,
  LandingCanvasElement,
} from "../landing-page-types.ts";
import { renderLandingElementContent } from "../landing-page-renderer.tsx";
import {
  LANDING_CALM_TAB_ACTIVE,
  LANDING_CALM_TAB_BASE,
  LANDING_CALM_TAB_INACTIVE,
  LANDING_QUICK_STARTERS,
  buildHeroLandingPrompt,
  formatRelativeUpdated,
  normalizeWebsiteUrlInput,
  type LandingHomeFilter,
  type LandingQuickStarter,
} from "./landing-studio-types.ts";

export type LandingHubPageRow = {
  _id: Id<"landingPages">;
  title: string;
  slug: string;
  status: "draft" | "published";
  renderMode?: "canva" | "html";
  htmlContent?: string;
  cssContent?: string;
  accentColor: string;
  campaignId?: Id<"marketingCampaigns">;
  referenceUrl?: string;
  viewsCount?: number;
  updatedAt?: string;
  sections: Array<{
    backgroundColor: string;
    backgroundGradient?: string;
    elements: unknown[];
  }>;
  ogImageUrl?: string | null;
};

export type ImportableCanvasHtmlDraft = {
  itemId: Id<"projectCanvasItems">;
  roomId: Id<"rooms">;
  roomName: string;
  roomCategory: string;
  title: string;
  content: string;
  updatedAt: string;
};

type CreatorMode = "idea" | "website";

const FILTER_OPTIONS: ReadonlyArray<{ id: LandingHomeFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "published", label: "Live" },
  { id: "draft", label: "Drafts" },
];

const GIA_PILL_OPTIONS: ReadonlyArray<{
  starterId: LandingQuickStarter["id"];
  label: string;
}> = [
  {
    starterId: "lead_capture",
    label: "Lead Capture Page (with inquiry form)",
  },
  {
    starterId: "offer_launch",
    label: "Product / Offer Launch (highlights & FAQ)",
  },
  {
    starterId: "whatsapp_inquiry",
    label: "WhatsApp Inquiry Page (mobile-first)",
  },
];

function safeAccentHex(raw?: string | null): string {
  if (raw && /^#[0-9a-fA-F]{6}$/.test(raw.trim())) {
    return raw.trim();
  }
  return "#2563eb";
}

function safeExternalUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function isCanvasElement(value: unknown): value is LandingCanvasElement {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    "kind" in value &&
    "x" in value &&
    "y" in value &&
    "width" in value &&
    "height" in value
  );
}

function getStarterIcon(starterId: LandingQuickStarter["id"]) {
  if (starterId === "lead_capture") return FileText;
  if (starterId === "offer_launch") return Sparkles;
  if (starterId === "whatsapp_inquiry") return MessageSquareHeart;
  return CalendarClock;
}

function HtmlMiniThumbnail({
  title,
  accentColor,
}: {
  title: string;
  accentColor: string;
}) {
  const accent = safeAccentHex(accentColor);
  return (
    <div
      className="flex size-full flex-col justify-between overflow-hidden p-5 text-left sm:p-6"
      style={{
        background: `radial-gradient(circle at 86% 14%, ${accent}22, transparent 58%), linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)`,
      }}
    >
      {/* Subtle miniature nav */}
      <div className="flex items-center justify-between gap-2">
        <span
          aria-hidden="true"
          className="h-2.5 w-14 rounded-full"
          style={{ backgroundColor: accent }}
        />
        <div aria-hidden="true" className="flex items-center gap-2">
          <span className="h-2 w-8 rounded-full bg-slate-300/80" />
          <span className="h-2 w-8 rounded-full bg-slate-300/80" />
          <span className="h-2 w-10 rounded-full bg-slate-900/15" />
        </div>
      </div>

      {/* Miniature hero content */}
      <div className="my-auto space-y-2.5 py-3">
        <p className="line-clamp-2 max-w-[82%] text-base font-semibold leading-snug tracking-tight text-slate-900 sm:text-lg">
          {title}
        </p>
        <div aria-hidden="true" className="space-y-1.5">
          <div className="h-2 w-2/3 rounded-full bg-slate-400/45" />
          <div className="h-2 w-1/2 rounded-full bg-slate-300/60" />
        </div>
        <div aria-hidden="true" className="flex items-center gap-2 pt-1.5">
          <span
            className="h-6 w-24 rounded-full shadow-xs"
            style={{ backgroundColor: accent }}
          />
          <span className="h-6 w-16 rounded-full border border-slate-300/80 bg-white/80" />
        </div>
      </div>

      {/* Subtle section cadence bars */}
      <div aria-hidden="true" className="grid grid-cols-3 gap-2">
        <span className="h-6 rounded-md bg-slate-200/80" />
        <span className="h-6 rounded-md bg-slate-200/80" />
        <span className="h-6 rounded-md bg-slate-200/80" />
      </div>
    </div>
  );
}

export function LandingStudioHome({
  workspaceId,
  pages,
  campaigns,
  brandKit,
  loading = false,
  onOpenPage,
  onCreateBlank,
  onStartFromIdea,
  onStartGiaGuided,
  onOpenReferenceBrowser,
  onDuplicatePage,
  onDeletePage,
  onCopyLiveUrl,
  copiedSlug,
  importableCanvasDrafts = [],
  onImportCanvasDraft,
  onDeleteCanvasDraft,
  unsavedDraft = null,
  onResumeUnsavedDraft,
  onDiscardUnsavedDraft,
}: {
  workspaceId: Id<"workspaces">;
  pages: LandingHubPageRow[];
  campaigns: Array<{ _id: Id<"marketingCampaigns">; name: string }>;
  brandKit?: LandingBrandKit | null;
  loading?: boolean;
  onOpenPage: (pageId: Id<"landingPages">) => void;
  onCreateBlank: (opts?: { title?: string; slug?: string }) => void;
  onStartFromIdea: (
    prompt: string,
    opts?: { title?: string; referenceUrl?: string },
  ) => void;
  onStartGiaGuided?: (
    prompt: string,
    opts?: { title?: string; referenceUrl?: string },
  ) => void;
  onOpenReferenceBrowser: (url?: string) => void;
  onDuplicatePage: (pageId: Id<"landingPages">) => Promise<void>;
  onDeletePage: (pageId: Id<"landingPages">) => Promise<void>;
  onCopyLiveUrl: (slug: string) => void;
  copiedSlug?: string | null;
  importableCanvasDrafts?: ImportableCanvasHtmlDraft[];
  onImportCanvasDraft?: (draft: ImportableCanvasHtmlDraft) => Promise<void>;
  onDeleteCanvasDraft?: (itemId: Id<"projectCanvasItems">) => Promise<void>;
  unsavedDraft?: {
    pageId?: string;
    title: string;
    slug: string;
    updatedAt: number;
  } | null;
  onResumeUnsavedDraft?: () => void;
  onDiscardUnsavedDraft?: () => Promise<void> | void;
}) {
  const [selectedPageId, setSelectedPageId] =
    useState<Id<"landingPages"> | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [creatorMode, setCreatorMode] = useState<CreatorMode>("idea");
  const [ideaText, setIdeaText] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [websiteNote, setWebsiteNote] = useState("");
  const [urlError, setUrlError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<LandingHomeFilter>("all");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [duplicatingId, setDuplicatingId] = useState<Id<"landingPages"> | null>(
    null,
  );
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [importingId, setImportingId] =
    useState<Id<"projectCanvasItems"> | null>(null);

  const asideRef = useRef<HTMLElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const accentHex = safeAccentHex(brandKit?.accentColor);

  const selectedPage = useMemo(() => {
    if (!selectedPageId) return null;
    return pages.find((p) => p._id === selectedPageId) ?? null;
  }, [pages, selectedPageId]);

  const activeViewKey = selectedPage?._id ?? "overview";
  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [activeViewKey]);

  const campaignNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of campaigns) {
      map.set(c._id, c.name);
    }
    return map;
  }, [campaigns]);

  const stats = useMemo(() => {
    let published = 0;
    let totalViews = 0;
    for (const p of pages) {
      if (p.status === "published") published += 1;
      totalViews += p.viewsCount ?? 0;
    }
    return {
      all: pages.length,
      published,
      draft: pages.length - published,
      totalViews,
    };
  }, [pages]);

  const filteredPages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pages.filter((p) => {
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (!q) return true;
      const camp = p.campaignId
        ? (campaignNameById.get(p.campaignId) ?? "")
        : "";
      return [p.title, p.slug, camp, p.referenceUrl ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [pages, statusFilter, searchQuery, campaignNameById]);

  const triggerGiaDraft = (
    prompt: string,
    opts?: { title?: string; referenceUrl?: string },
  ) => {
    if (onStartGiaGuided) {
      onStartGiaGuided(prompt, opts);
    } else {
      onStartFromIdea(prompt, opts);
    }
  };

  const handleIdeaSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = ideaText.trim();
    if (!cleaned) return;
    const prompt = buildHeroLandingPrompt({
      mode: "idea",
      ideaText: cleaned,
      brandKit,
    });
    triggerGiaDraft(prompt);
    setIdeaText("");
  };

  const handleBuildInspired = (e?: React.FormEvent) => {
    e?.preventDefault();
    const normalized = normalizeWebsiteUrlInput(websiteUrl);
    if (!normalized) {
      const msg = "Please enter a valid website link, like https://example.com";
      setUrlError(msg);
      toast.error(msg);
      return;
    }
    setUrlError(null);
    const prompt = buildHeroLandingPrompt({
      mode: "website",
      ideaText: websiteNote,
      referenceUrl: normalized,
      brandKit,
    });
    triggerGiaDraft(prompt, { referenceUrl: normalized });
    setWebsiteNote("");
  };

  const handleBrowseReference = () => {
    const raw = websiteUrl.trim();
    if (!raw) {
      setUrlError(null);
      onOpenReferenceBrowser();
      return;
    }
    const normalized = normalizeWebsiteUrlInput(raw);
    if (!normalized) {
      const msg = "Please enter a valid website link, like https://example.com";
      setUrlError(msg);
      toast.error(msg);
      return;
    }
    setUrlError(null);
    onOpenReferenceBrowser(normalized);
  };

  const handleToggleSearch = () => {
    if (searchOpen) {
      setSearchQuery("");
      setSearchOpen(false);
    } else {
      setSearchOpen(true);
      window.requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  };

  const handleExpandTemplates = () => {
    setTemplatesOpen(true);
    if (asideRef.current) {
      asideRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleDuplicate = async (pageId: Id<"landingPages">) => {
    setDuplicatingId(pageId);
    try {
      await onDuplicatePage(pageId);
    } finally {
      setDuplicatingId((curr) => (curr === pageId ? null : curr));
    }
  };

  const handleDelete = async (pageId: Id<"landingPages">) => {
    await onDeletePage(pageId);
    setSelectedPageId((prev) => (prev === pageId ? null : prev));
  };

  const origin =
    typeof window !== "undefined" ? window.location.origin : "";

  return (
    <div className="@container flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden @[480px]:flex-row">
        {/* LEFT RAIL — Calm Shaded Navigation, Starter Templates & Saved Page Drafts */}
        <aside
          ref={asideRef}
          aria-label="Landing Pages navigation"
          className="flex max-h-72 shrink-0 flex-col gap-3 overflow-y-auto border-b border-border/70 bg-muted/25 p-3 @[480px]:max-h-none @[480px]:w-[308px] @[480px]:border-r @[480px]:border-b-0 @[680px]:w-[336px] @[880px]:w-[352px]"
        >
          {/* Card #1: Pages Overview */}
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => setSelectedPageId(null)}
              className={cn(
                "flex w-full min-w-0 cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                !selectedPage
                  ? "border-border/80 bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                  : "border-border/40 bg-card/50 text-foreground/90 hover:bg-foreground/5",
              )}
            >
              <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-primary">
                <Globe className="size-3.5" />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="truncate text-xs font-semibold text-foreground">
                  Pages Overview
                </div>
                <p className="truncate text-[11px] text-muted-foreground">
                  Create with GIA &amp; stats
                </p>
              </div>
            </button>
          </div>

          {/* Divider right below Card #1 */}
          <div className="space-y-1.5 border-t border-border/60 pt-2.5">
            {/* Collapsible Starter Templates Accordion (collapsed by default) */}
            <div className="overflow-hidden rounded-xl border border-border/40 bg-card/50">
              <button
                type="button"
                aria-expanded={templatesOpen}
                onClick={() => setTemplatesOpen((prev) => !prev)}
                className="flex w-full min-w-0 cursor-pointer items-center gap-2.5 p-2.5 text-left transition-colors hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-primary">
                  <LayoutTemplate className="size-3.5" />
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="truncate text-xs font-semibold text-foreground">
                    Starter Templates
                  </div>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {LANDING_QUICK_STARTERS.length} ready page layouts
                  </p>
                </div>
                <ChevronDown
                  className={cn(
                    "size-4 shrink-0 text-muted-foreground transition-transform duration-150",
                    templatesOpen && "rotate-180 text-foreground",
                  )}
                />
              </button>

              {templatesOpen && (
                <div className="space-y-1 border-t border-border/50 p-1.5">
                  {LANDING_QUICK_STARTERS.map((starter) => {
                    const Icon = getStarterIcon(starter.id);
                    return (
                      <button
                        key={starter.id}
                        type="button"
                        onClick={() =>
                          triggerGiaDraft(starter.promptSeed, {
                            title: starter.title,
                          })
                        }
                        className="flex w-full min-w-0 cursor-pointer items-start gap-2.5 rounded-lg p-2 text-left transition-colors hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                          <Icon className="size-3.5" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="truncate text-xs font-medium text-foreground">
                              {starter.title}
                            </span>
                            <span className="shrink-0 text-[10px] text-muted-foreground tabular-nums">
                              {starter.suggestedSections.length} parts
                            </span>
                          </div>
                          <p className="line-clamp-1 text-[11px] text-muted-foreground">
                            {starter.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Brand Look Shortcut */}
            <Link
              to={`/w/${workspaceId}/settings?tab=brand`}
              className="flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border border-border/40 bg-card/50 p-2.5 text-left transition-colors hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80">
                <span
                  aria-hidden="true"
                  className="size-3.5 rounded-full border border-black/10 dark:border-white/20"
                  style={{ backgroundColor: accentHex }}
                />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="truncate text-xs font-semibold text-foreground">
                  Brand Look
                </div>
                <p className="truncate text-[11px] text-muted-foreground">
                  Colors, fonts &amp; logo
                </p>
              </div>
            </Link>

            {/* Import from Canvas Shortcut (only shown when drafts exist) */}
            {importableCanvasDrafts.length > 0 && onImportCanvasDraft && (
              <button
                type="button"
                onClick={() => setImportDialogOpen(true)}
                className="flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border border-border/40 bg-card/50 p-2.5 text-left transition-colors hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-primary">
                  <FileCode2 className="size-3.5" />
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="truncate text-xs font-semibold text-foreground">
                    Import from Canvas
                  </div>
                  <p className="truncate text-[11px] text-muted-foreground tabular-nums">
                    {importableCanvasDrafts.length} HTML draft
                    {importableCanvasDrafts.length === 1 ? "" : "s"} ready
                  </p>
                </div>
              </button>
            )}
          </div>

          {/* Your Page Drafts List */}
          <div className="space-y-2 border-t border-border/60 pt-2.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-[11px] font-semibold text-muted-foreground">
                  Your Page Drafts
                </span>
                {!loading && (
                  <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground tabular-nums">
                    {stats.all}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleToggleSearch}
                aria-label={searchOpen ? "Close search" : "Search pages"}
                title={searchOpen ? "Close search" : "Search pages"}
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
                placeholder="Find page…"
                aria-label="Search pages"
                className="h-7 rounded-lg bg-background text-xs"
              />
            )}

            {/* Calm Filter Pills */}
            <div
              role="tablist"
              aria-label="Filter pages by status"
              className="flex flex-wrap items-center gap-1 px-0.5"
            >
              {FILTER_OPTIONS.map((opt) => {
                const active = statusFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setStatusFilter(opt.id)}
                    className={cn(
                      "h-6 cursor-pointer rounded-md px-1.5 text-[11px] whitespace-nowrap transition-colors",
                      active
                        ? "bg-card font-semibold text-foreground shadow-[inset_0_0_0_1px_var(--border)]"
                        : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {unsavedDraft && !unsavedDraft.pageId && onResumeUnsavedDraft && (
              <div
                role="button"
                tabIndex={0}
                onClick={onResumeUnsavedDraft}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onResumeUnsavedDraft();
                  }
                }}
                className="group mb-1.5 flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/[0.07] p-2.5 text-left transition-colors hover:bg-amber-500/[0.12] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span
                  title="Unsaved draft"
                  className="size-2 shrink-0 rounded-full bg-amber-500"
                >
                  <span className="sr-only">Unsaved draft</span>
                </span>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="truncate text-xs font-semibold text-foreground">
                    {unsavedDraft.title}
                  </div>
                  <p className="truncate text-[11px] whitespace-nowrap text-amber-700 dark:text-amber-300">
                    Unsaved · Click to resume
                  </p>
                </div>
                {onDiscardUnsavedDraft && (
                  <div
                    className="shrink-0 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <ConfirmDeleteButton
                      itemName={unsavedDraft.title}
                      itemType="unsaved draft"
                      title={`Discard "${unsavedDraft.title}"?`}
                      description="This permanently discards your unsaved landing page draft from this session. This cannot be undone."
                      size="icon"
                      variant="ghost"
                      ariaLabel={`Discard unsaved draft ${unsavedDraft.title}`}
                      className="size-6 cursor-pointer text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      onConfirm={async () => {
                        await onDiscardUnsavedDraft();
                      }}
                    >
                      <Trash2 className="size-3" />
                    </ConfirmDeleteButton>
                  </div>
                )}
              </div>
            )}

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-6 text-[11px] text-muted-foreground">
                <Spinner className="size-3.5" />
                <span>Loading pages…</span>
              </div>
            ) : pages.length === 0 ? (
              unsavedDraft && !unsavedDraft.pageId ? null : (
                <p className="px-2 py-4 text-center text-[11px] text-muted-foreground">
                  No page drafts yet.
                </p>
              )
            ) : filteredPages.length === 0 ? (
              <p className="px-2 py-4 text-center text-[11px] text-muted-foreground">
                No pages match.
              </p>
            ) : (
              <div className="space-y-1.5">
                {filteredPages.map((p) => {
                  const isLive = p.status === "published";
                  const isSelected = selectedPage?._id === p._id;
                  const hasPendingEdits = unsavedDraft?.pageId === p._id;
                  const metaLine = hasPendingEdits
                    ? `Unsaved edits · /p/${p.slug}`
                    : isLive
                      ? `${(p.viewsCount ?? 0).toLocaleString()} views · /p/${p.slug}`
                      : `Draft · /p/${p.slug}`;

                  return (
                    <div
                      key={p._id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedPageId(p._id)}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedPageId(p._id);
                        }
                      }}
                      className={cn(
                        "group flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                        isSelected
                          ? "border-border/80 bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                          : "border-border/40 bg-card/50 hover:bg-foreground/5",
                      )}
                    >
                      <span
                        title={isLive ? "Live" : "Draft"}
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          isLive ? "bg-emerald-500" : "bg-amber-500",
                        )}
                      >
                        <span className="sr-only">
                          {isLive ? "Live" : "Draft"}
                        </span>
                      </span>

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="truncate text-xs font-semibold text-foreground">
                          {p.title}
                        </div>
                        <p
                          className={cn(
                            "truncate text-[11px] whitespace-nowrap tabular-nums",
                            hasPendingEdits
                              ? "text-amber-700 dark:text-amber-300"
                              : "text-muted-foreground",
                          )}
                        >
                          {metaLine}
                        </p>
                      </div>

                      <div
                        className="shrink-0 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <ConfirmDeleteButton
                          itemName={p.title}
                          itemType="landing page"
                          title={`Delete "${p.title}"?`}
                          description="This permanently removes the landing page and its saved drafts. This cannot be undone."
                          size="icon"
                          variant="ghost"
                          ariaLabel={`Delete ${p.title}`}
                          className="size-6 cursor-pointer text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          onConfirm={() => handleDelete(p._id)}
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

        {/* RIGHT MAIN PANE — Pages Overview or Preview-First Selected Page */}
        <main
          ref={mainRef}
          className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto bg-background p-5 md:p-7"
        >
          {selectedPage ? (
            (() => {
              const p = selectedPage;
              const isLive = p.status === "published";
              const publicPath = `/p/${p.slug}`;
              const fullLiveUrl = `${origin}${publicPath}`;
              const firstSec = p.sections[0];
              const campaignName = p.campaignId
                ? campaignNameById.get(p.campaignId)
                : undefined;
              const updatedLabel = formatRelativeUpdated(p.updatedAt) || "Recently";
              const isDuplicating = duplicatingId === p._id;
              const safeRefUrl = safeExternalUrl(p.referenceUrl);
              const canvasElements = (firstSec?.elements ?? [])
                .slice(0, 7)
                .filter(isCanvasElement);

              return (
                <div className="mx-auto max-w-2xl space-y-6">
                  {/* Preview Header */}
                  <div className="flex items-start justify-between gap-3 border-b border-border/60 pb-4">
                    <div className="flex min-w-0 flex-1 items-start gap-3.5">
                      <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/60 text-primary">
                        <Globe className="size-5" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <h1 className="line-clamp-2 font-serif text-xl font-semibold tracking-tight text-foreground">
                            {p.title}
                          </h1>
                          {campaignName && (
                            <Badge
                              variant="outline"
                              className="max-w-full truncate rounded-full border-border/70 bg-muted/40 text-[10px] font-medium text-muted-foreground"
                            >
                              {campaignName}
                            </Badge>
                          )}
                        </div>
                        <div className="flex max-w-full min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                          <span className="truncate font-mono">{publicPath}</span>
                          <button
                            type="button"
                            onClick={() => onCopyLiveUrl(p.slug)}
                            title={copiedSlug === p.slug ? "Copied" : "Copy page link"}
                            aria-label={`Copy link for ${p.title}`}
                            className="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                          >
                            {copiedSlug === p.slug ? (
                              <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="size-3" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <span
                        className={cn(
                          "inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-xs whitespace-nowrap",
                          isLive
                            ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                            : "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300",
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            "size-1.5 rounded-full",
                            isLive ? "bg-emerald-500" : "bg-amber-500",
                          )}
                        />
                        <span>{isLive ? "Live" : "Draft"}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenPage(p._id)}
                        title="Open this page in the editor"
                        aria-label={`Edit ${p.title}`}
                        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-primary/50 bg-primary/10 px-3 text-xs font-medium text-primary transition-colors hover:bg-primary/15"
                      >
                        <span>Edit</span>
                        <ArrowUpRight className="size-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Resume Unsaved Edits Banner (when this saved page has unsaved changes) */}
                  {unsavedDraft?.pageId === p._id && onResumeUnsavedDraft && (
                    <section
                      aria-label="Unsaved edits ready to resume"
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/[0.06] px-4 py-3"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                          <span
                            aria-hidden="true"
                            className="size-2 shrink-0 rounded-full bg-amber-500"
                          />
                          <span>Unsaved edits ready to resume</span>
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          Last edited{" "}
                          {formatRelativeUpdated(
                            new Date(unsavedDraft.updatedAt).toISOString(),
                          ) || "just now"}{" "}
                          — not saved yet.
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {onDiscardUnsavedDraft && (
                          <ConfirmDeleteButton
                            itemName={unsavedDraft.title}
                            itemType="unsaved edits"
                            title={`Discard unsaved edits to "${unsavedDraft.title}"?`}
                            description="This drops your unsaved changes and reverts to the last saved version."
                            size="sm"
                            variant="ghost"
                            ariaLabel={`Discard unsaved edits for ${unsavedDraft.title}`}
                            className="h-7 cursor-pointer px-2 text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                            onConfirm={async () => {
                              await onDiscardUnsavedDraft();
                            }}
                          >
                            Discard
                          </ConfirmDeleteButton>
                        )}
                        <button
                          type="button"
                          onClick={onResumeUnsavedDraft}
                          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-primary/50 bg-primary/10 px-3 text-xs font-medium text-primary transition-colors hover:bg-primary/15"
                        >
                          <span>Resume</span>
                          <ArrowUpRight className="size-3.5" />
                        </button>
                      </div>
                    </section>
                  )}

                  {/* Preview Thumbnail Card (click opens editor) */}
                  <button
                    type="button"
                    onClick={() => onOpenPage(p._id)}
                    aria-label={`Open ${p.title} in editor`}
                    className="group relative block aspect-[16/9] w-full cursor-pointer overflow-hidden rounded-xl border border-border/70 bg-muted/30 text-left transition-colors hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    style={
                      p.ogImageUrl || p.renderMode === "html"
                        ? undefined
                        : {
                            backgroundColor:
                              firstSec?.backgroundColor ?? "#0f172a",
                            ...(firstSec?.backgroundGradient
                              ? {
                                  backgroundImage:
                                    firstSec.backgroundGradient,
                                }
                              : {}),
                          }
                    }
                  >
                    {p.ogImageUrl ? (
                      <img
                        src={p.ogImageUrl}
                        alt={p.title}
                        className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.015]"
                      />
                    ) : p.renderMode === "html" ? (
                      <HtmlMiniThumbnail
                        title={p.title}
                        accentColor={p.accentColor}
                      />
                    ) : canvasElements.length > 0 ? (
                      canvasElements.map((el) => (
                        <div
                          key={el.id}
                          style={{
                            position: "absolute",
                            left: `${el.x}%`,
                            top: `${el.y}%`,
                            width: `${el.width}%`,
                            height: `${el.height}%`,
                            opacity: el.opacity ?? 1,
                          }}
                        >
                          {renderLandingElementContent(el, 0.44, {
                            accentColor: safeAccentHex(p.accentColor),
                          })}
                        </div>
                      ))
                    ) : (
                      <HtmlMiniThumbnail
                        title={p.title}
                        accentColor={p.accentColor}
                      />
                    )}
                    <span className="pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full border border-border/80 bg-background/95 px-2.5 py-1 text-[11px] font-medium text-foreground opacity-0 shadow-xs transition-opacity group-focus-visible:opacity-100 group-hover:opacity-100">
                      <span>Open in editor</span>
                      <ArrowUpRight className="size-3" />
                    </span>
                  </button>

                  {/* 3 Stat Cards */}
                  <div className="@container">
                    <div className="grid grid-cols-1 gap-2.5 @[420px]:grid-cols-3">
                      <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                        <div className="flex items-center gap-2 text-xl font-semibold text-foreground">
                          <span
                            aria-hidden="true"
                            className={cn(
                              "size-2 shrink-0 rounded-full",
                              isLive ? "bg-emerald-500" : "bg-amber-500",
                            )}
                          />
                          <span>{isLive ? "Live" : "Draft"}</span>
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Status
                        </div>
                      </div>
                      <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                        <div className="text-xl font-semibold text-foreground tabular-nums">
                          {(p.viewsCount ?? 0).toLocaleString()}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Views
                        </div>
                      </div>
                      <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                        <div className="truncate text-xl font-semibold text-foreground">
                          {updatedLabel}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Updated
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Share Link & Actions Card */}
                  <section className="space-y-3.5 rounded-xl border border-border/70 bg-card/50 p-4">
                    <div className="space-y-1.5">
                      <h2 className="text-sm font-semibold text-foreground">
                        Share Link &amp; Actions
                      </h2>
                      <div className="rounded-lg border border-border/70 bg-background px-3 py-2 font-mono text-xs leading-relaxed text-foreground select-all [overflow-wrap:anywhere]">
                        {fullLiveUrl}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => onCopyLiveUrl(p.slug)}
                        className="h-8 cursor-pointer gap-1.5 rounded-lg border-border/80 bg-card/80 text-xs font-medium text-foreground hover:bg-accent"
                      >
                        {copiedSlug === p.slug ? (
                          <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Copy className="size-3.5" />
                        )}
                        <span>
                          {copiedSlug === p.slug ? "Copied" : "Copy Link"}
                        </span>
                      </Button>

                      {isLive && (
                        <Button
                          asChild
                          size="sm"
                          variant="outline"
                          className="h-8 cursor-pointer gap-1.5 rounded-lg border-border/80 bg-card/80 text-xs font-medium text-foreground hover:bg-accent"
                        >
                          <a
                            href={publicPath}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <ExternalLink className="size-3.5" />
                            <span>Open Live</span>
                          </a>
                        </Button>
                      )}

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isDuplicating}
                        onClick={() => void handleDuplicate(p._id)}
                        className="h-8 cursor-pointer gap-1.5 rounded-lg border-border/80 bg-card/80 text-xs font-medium text-foreground hover:bg-accent"
                      >
                        {isDuplicating ? (
                          <Spinner className="size-3.5" />
                        ) : (
                          <CopyPlus className="size-3.5" />
                        )}
                        <span>Duplicate</span>
                      </Button>
                    </div>

                    {safeRefUrl && (
                      <div className="flex items-start justify-between gap-2 border-t border-border/50 pt-3 text-xs">
                        <span className="shrink-0 text-muted-foreground">
                          Reference URL
                        </span>
                        <a
                          href={safeRefUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-w-0 items-center gap-1 text-right text-primary hover:underline [overflow-wrap:anywhere]"
                        >
                          <span className="min-w-0 [overflow-wrap:anywhere]">
                            {safeRefUrl}
                          </span>
                          <ExternalLink className="size-3 shrink-0" />
                        </a>
                      </div>
                    )}
                  </section>
                </div>
              );
            })()
          ) : (
            /* OVERVIEW (Default) */
            <div className="mx-auto max-w-2xl space-y-6">
              {/* Resume Unsaved Draft Banner */}
              {unsavedDraft && onResumeUnsavedDraft && (
                <section
                  aria-label="Resume unsaved landing page draft"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/[0.06] px-4 py-3.5"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="size-2 shrink-0 rounded-full bg-amber-500"
                      />
                      <span className="truncate text-xs font-semibold text-foreground">
                        {unsavedDraft.title}
                      </span>
                      <span className="inline-flex h-5 items-center rounded-full border border-amber-500/35 bg-amber-500/10 px-2 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                        Unsaved
                      </span>
                    </div>
                    <p className="text-[11px] leading-snug text-muted-foreground">
                      {unsavedDraft.pageId
                        ? "You have unsaved edits on this page from your last session."
                        : "Not saved to your permanent drafts yet — pick up right where you left off."}{" "}
                      ·{" "}
                      {formatRelativeUpdated(
                        new Date(unsavedDraft.updatedAt).toISOString(),
                      ) || "just now"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {onDiscardUnsavedDraft && (
                      <ConfirmDeleteButton
                        itemName={unsavedDraft.title}
                        itemType="unsaved draft"
                        title={`Discard "${unsavedDraft.title}"?`}
                        description={
                          unsavedDraft.pageId
                            ? "This drops your unsaved changes and reverts to the last saved version."
                            : "This permanently discards your unsaved landing page draft from this session. This cannot be undone."
                        }
                        size="sm"
                        variant="ghost"
                        ariaLabel={`Discard unsaved draft ${unsavedDraft.title}`}
                        className="h-7 cursor-pointer px-2 text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        onConfirm={async () => {
                          await onDiscardUnsavedDraft();
                        }}
                      >
                        Discard
                      </ConfirmDeleteButton>
                    )}
                    <button
                      type="button"
                      onClick={onResumeUnsavedDraft}
                      className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-primary/50 bg-primary/10 px-3 text-xs font-medium text-primary transition-colors hover:bg-primary/15"
                    >
                      <span>Resume</span>
                      <ArrowUpRight className="size-3.5" />
                    </button>
                  </div>
                </section>
              )}

              {/* Calm Friendly Header */}
              <div className="space-y-4 border-b border-border/60 pb-5">
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/60 text-primary">
                    <Globe className="size-5" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <h1 className="font-serif text-xl font-semibold tracking-tight text-foreground">
                      Landing Pages
                    </h1>
                    <p className="text-xs text-muted-foreground">
                      Turn an idea or reference website into a complete page mockup.
                    </p>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-muted-foreground">
                  Tell GIA your goal — or share a website you like — and GIA
                  prepares a complete page draft with copy, layout, forms, and
                  WhatsApp links ready for your creative team or fast publishing.
                </p>
              </div>

              {/* Calm GIA Launcher Card */}
              <section
                aria-label="Draft a landing page with GIA"
                className="space-y-3.5 rounded-2xl border border-border/70 bg-card/40 p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                    <Sparkles className="size-3.5 text-primary" />
                    <span>Tell GIA what landing page you want</span>
                  </div>

                  {/* Calm Mode Toggle Pills */}
                  <div
                    role="tablist"
                    aria-label="How would you like to start?"
                    className="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-foreground/[0.04] p-0.5"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={creatorMode === "idea"}
                      onClick={() => {
                        setCreatorMode("idea");
                        setUrlError(null);
                      }}
                      className={cn(
                        LANDING_CALM_TAB_BASE,
                        creatorMode === "idea"
                          ? LANDING_CALM_TAB_ACTIVE
                          : LANDING_CALM_TAB_INACTIVE,
                      )}
                    >
                      <Sparkles className="size-3.5" />
                      <span>Draft from Idea</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={creatorMode === "website"}
                      onClick={() => setCreatorMode("website")}
                      className={cn(
                        LANDING_CALM_TAB_BASE,
                        creatorMode === "website"
                          ? LANDING_CALM_TAB_ACTIVE
                          : LANDING_CALM_TAB_INACTIVE,
                      )}
                    >
                      <Globe className="size-3.5" />
                      <span>Reference Website</span>
                    </button>
                  </div>
                </div>

                {creatorMode === "idea" ? (
                  <form onSubmit={handleIdeaSubmit} className="space-y-2.5">
                    <textarea
                      rows={3}
                      value={ideaText}
                      onChange={(e) => setIdeaText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          handleIdeaSubmit();
                        }
                      }}
                      placeholder="e.g. Offer page for our Q1 package with proof points & WhatsApp CTA…"
                      aria-label="Describe the landing page you want GIA to build"
                      className="min-h-[78px] w-full resize-none rounded-xl border border-border/70 bg-background px-3 py-2 text-xs leading-relaxed text-foreground placeholder:text-muted-foreground focus:border-primary/60 focus:ring-1 focus:ring-primary/20 focus:outline-none"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] leading-snug text-muted-foreground">
                        Uses your brand colors &amp; vault facts — opens as an
                        unsaved draft first.
                      </p>
                      <Button
                        type="submit"
                        size="sm"
                        variant="outline"
                        disabled={!ideaText.trim()}
                        className="h-8 shrink-0 cursor-pointer gap-1.5 rounded-xl border-border/80 bg-card/80 px-3.5 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-45"
                      >
                        <Sparkles className="size-3.5 text-primary" />
                        <span>Build with GIA</span>
                      </Button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleBuildInspired} className="space-y-2.5">
                    <div className="space-y-1.5">
                      <div className="relative">
                        <Globe className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          value={websiteUrl}
                          onChange={(e) => {
                            setWebsiteUrl(e.target.value);
                            if (urlError) setUrlError(null);
                          }}
                          placeholder="https://example.com"
                          aria-label="Reference website link"
                          aria-invalid={Boolean(urlError)}
                          className="h-9 rounded-xl bg-background pl-9 text-xs"
                        />
                      </div>
                      {urlError && (
                        <p className="px-1 text-[11px] text-destructive">
                          {urlError}
                        </p>
                      )}
                    </div>

                    <textarea
                      rows={2}
                      value={websiteNote}
                      onChange={(e) => setWebsiteNote(e.target.value)}
                      placeholder="Short notes (e.g. keep the 3-column layout, use our brand photos)…"
                      aria-label="Notes for the draft and creative team"
                      className="min-h-[58px] w-full resize-none rounded-xl border border-border/70 bg-background px-3 py-2 text-xs leading-relaxed text-foreground placeholder:text-muted-foreground focus:border-primary/60 focus:ring-1 focus:ring-primary/20 focus:outline-none"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] leading-snug text-muted-foreground">
                        Borrows layout inspiration only — your Company Vault
                        facts stay untouched.
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={handleBrowseReference}
                          className="h-8 cursor-pointer gap-1.5 rounded-xl border-border/80 bg-card/80 px-3 text-xs font-medium text-foreground hover:bg-accent"
                        >
                          <ExternalLink className="size-3.5" />
                          <span>Browse Live Site</span>
                        </Button>
                        <Button
                          type="submit"
                          size="sm"
                          variant="outline"
                          className="h-8 cursor-pointer gap-1.5 rounded-xl border-border/80 bg-card/80 px-3.5 text-xs font-medium text-foreground hover:bg-accent"
                        >
                          <Sparkles className="size-3.5 text-primary" />
                          <span>Prepare Reference Draft</span>
                        </Button>
                      </div>
                    </div>
                  </form>
                )}

                {/* 3 Clickable + Try with GIA Pills */}
                <div className="space-y-2 border-t border-border/50 pt-3">
                  <div className="text-[11px] font-medium text-muted-foreground">
                    Quick ideas to start with GIA
                  </div>
                  <ul className="space-y-2">
                    {GIA_PILL_OPTIONS.map((pill) => {
                      const starter = LANDING_QUICK_STARTERS.find(
                        (s) => s.id === pill.starterId,
                      );
                      if (!starter) return null;
                      return (
                        <li
                          key={pill.starterId}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/50 bg-background/60 px-3 py-2"
                        >
                          <span className="min-w-0 flex-1 text-xs leading-snug text-foreground/90">
                            {pill.label}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              triggerGiaDraft(starter.promptSeed, {
                                title: starter.title,
                              })
                            }
                            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-border/70 bg-card/80 px-2.5 py-1 text-[11px] font-medium whitespace-nowrap text-foreground transition-colors hover:border-primary/40 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                          >
                            <Plus className="size-3 text-primary" />
                            <span>Try with GIA</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </section>

              {/* 3-Stat Pulse Cards */}
              <div className="@container">
                <div className="grid grid-cols-1 gap-3 @[420px]:grid-cols-3">
                  <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                    <div className="flex items-center gap-2 text-xl font-semibold text-foreground tabular-nums">
                      <span
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          stats.published > 0
                            ? "bg-emerald-500"
                            : "bg-muted-foreground/45",
                        )}
                      />
                      <span>{stats.published}</span>
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Live pages
                    </div>
                  </div>
                  <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                    <div className="flex items-center gap-2 text-xl font-semibold text-foreground tabular-nums">
                      <span
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          stats.draft > 0
                            ? "bg-amber-500"
                            : "bg-muted-foreground/45",
                        )}
                      />
                      <span>{stats.draft}</span>
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Drafts
                    </div>
                  </div>
                  <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                    <div className="text-xl font-semibold text-foreground tabular-nums">
                      {stats.totalViews.toLocaleString()}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Total views
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Buttons Below Stats */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleExpandTemplates}
                  className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/60 text-xs font-medium text-foreground hover:bg-accent"
                >
                  <LayoutTemplate className="size-3.5 text-primary" />
                  <span>Starter Templates</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onCreateBlank()}
                  className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/60 text-xs font-medium text-foreground hover:bg-accent"
                >
                  <Plus className="size-3.5" />
                  <span>Blank Draft</span>
                </Button>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Preserved Import from Canvas Dialog */}
      <Dialog open={importDialogOpen} onOpenChange={setImportDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base">
              Import HTML Draft from Project Canvas
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              Bring an HTML mockup created inside a workspace Canvas directly into
              Landing Page Studio as an editable Draft (it will not be published).
            </DialogDescription>
          </DialogHeader>

          {importableCanvasDrafts.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              No HTML Canvas drafts found in this workspace.
            </p>
          ) : (
            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
              {importableCanvasDrafts.map((draft) => {
                const isBusy = importingId === draft.itemId;
                const updatedLabel = formatRelativeUpdated(draft.updatedAt);
                return (
                  <div
                    key={draft.itemId}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-card p-3"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="truncate text-sm font-medium text-foreground">
                        {draft.title}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {draft.roomName} · {draft.roomCategory}
                        {updatedLabel ? ` · ${updatedLabel}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => {
                          if (!onImportCanvasDraft) return;
                          setImportingId(draft.itemId);
                          void onImportCanvasDraft(draft)
                            .then(() => {
                              setImportDialogOpen(false);
                            })
                            .finally(() => setImportingId(null));
                        }}
                        className="h-7 cursor-pointer rounded-lg px-2.5 text-xs"
                      >
                        {isBusy ? (
                          <Spinner className="size-3.5" />
                        ) : (
                          "Import as Draft"
                        )}
                      </Button>
                      {onDeleteCanvasDraft && (
                        <ConfirmDeleteButton
                          itemName={draft.title}
                          itemType="Project Canvas tab"
                          title={`Delete Canvas tab "${draft.title}"?`}
                          description={`Removes only this HTML tab from "${draft.roomName}" (${draft.roomCategory}). Marketing briefs and Landing Page Studio drafts stay untouched.`}
                          size="icon"
                          variant="ghost"
                          className="size-7 cursor-pointer text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          onConfirm={() => onDeleteCanvasDraft(draft.itemId)}
                        >
                          <Trash2 className="size-3.5" />
                        </ConfirmDeleteButton>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
