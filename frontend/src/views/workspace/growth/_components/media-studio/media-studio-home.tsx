import { useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ImagePlus,
  LayoutGrid,
  Palette,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { cn } from "@/lib/utils.ts";
import type { SocialPostRecord } from "../social-calendar-view.tsx";
import {
  SocialPlatformPreview,
  SocialSlideCanvas,
} from "../social-post-preview.tsx";
import type {
  EditableSocialSlide,
  SocialAspectRatio,
  SocialStatus,
} from "../social-templates.ts";
import {
  CALM_PILL_TAB_ACTIVE,
  CALM_PILL_TAB_BASE,
  CALM_PILL_TAB_INACTIVE,
  MEDIA_QUICK_STARTS,
  MEDIA_STATUS_LABELS,
  PLATFORM_LABELS,
  normalizeHex,
  type MediaBrandIdentity,
  type MediaQuickStart,
} from "./media-studio-types.ts";

export type MediaCustomTemplateCard = {
  _id: string;
  name: string;
  category: string;
  aspectRatio: SocialAspectRatio;
  imageUrl?: string | null;
  backgroundColor?: string;
  textColor?: string;
  accentColor?: string;
  layout?: string;
};

type PostStatusFilter = "all" | "drafts" | "scheduled" | "published";
import type { MediaStyleReferenceItem } from "./media-studio-dialogs.tsx";

type PreviewViewMode = "canvas" | "feed";
type HomeViewMode = "overview" | "templates" | "post";

const SHORT_FORMAT_PILL_LABELS: Record<string, string> = {
  single_post: "Single",
  carousel: "Carousel",
  story_reel: "Story / Reel",
  linkedin: "LinkedIn",
};

const STATUS_FILTER_OPTIONS: ReadonlyArray<{
  id: PostStatusFilter;
  label: string;
}> = [
  { id: "all", label: "All" },
  { id: "drafts", label: "Drafts" },
  { id: "scheduled", label: "Scheduled" },
  { id: "published", label: "Published" },
];

const PLATFORM_DOT_CLASSES: Record<SocialPostRecord["platform"], string> = {
  instagram: "bg-pink-500",
  tiktok: "bg-cyan-500",
  facebook: "bg-blue-500",
  linkedin: "bg-sky-600",
};

const FORMAT_LABELS: Record<SocialPostRecord["format"], string> = {
  single: "Single",
  carousel: "Carousel",
  reel_cover: "Reel cover",
  story: "Story",
};

const STATUS_PILL_CLASSES: Record<SocialStatus, string> = {
  idea: "border-border/70 bg-muted/40 text-muted-foreground",
  draft: "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  needs_review:
    "border-orange-500/35 bg-orange-500/10 text-orange-700 dark:text-orange-300",
  approved:
    "border-teal-500/35 bg-teal-500/10 text-teal-700 dark:text-teal-300",
  scheduled: "border-primary/35 bg-primary/10 text-primary",
  failed:
    "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  published:
    "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
};

const STATUS_DOT_CLASSES: Record<SocialStatus, string> = {
  idea: "bg-muted-foreground/60",
  draft: "bg-amber-500",
  needs_review: "bg-orange-500",
  approved: "bg-teal-500",
  scheduled: "bg-primary",
  failed: "bg-rose-500",
  published: "bg-emerald-500",
};

const PREVIEW_MAX_WIDTH_BY_RATIO: Record<SocialAspectRatio, string> = {
  "9:16": "max-w-[196px]",
  "4:5": "max-w-[256px]",
  "1:1": "max-w-[264px]",
  "16:9": "max-w-full",
};

const GIA_STARTER_PILLS: ReadonlyArray<{
  label: string;
  quickStartId: string;
  idea: string;
}> = [
  {
    label: "Promo announcement",
    quickStartId: "single_post",
    idea: "Create a clear promo announcement post highlighting our current offer and inviting people to reach out.",
  },
  {
    label: "3-tip swipe carousel",
    quickStartId: "carousel",
    idea: "Create a 3-tip swipe carousel that solves a common problem for our customers and earns saves.",
  },
  {
    label: "Reel cover hook",
    quickStartId: "story_reel",
    idea: "Create a bold 9:16 Story or Reel cover with a scroll-stopping hook for our next short video.",
  },
];

function toEditableSlide(
  slide: SocialPostRecord["slides"][number],
): EditableSocialSlide {
  return {
    id: slide.id,
    eyebrow: slide.eyebrow ?? "",
    headline: slide.headline,
    body: slide.body ?? "",
    cta: slide.cta ?? "",
    imageStorageId: slide.imageStorageId,
    imageUrl: slide.imageUrl,
    backgroundColor: slide.backgroundColor,
    textColor: slide.textColor,
    accentColor: slide.accentColor,
    layout: slide.layout,
    overlayOpacity: slide.overlayOpacity,
    elements: slide.elements,
  };
}

function matchesStatusFilter(
  status: SocialStatus,
  filter: PostStatusFilter,
): boolean {
  if (filter === "all") return true;
  if (filter === "drafts") {
    return (
      status === "idea" ||
      status === "draft" ||
      status === "needs_review" ||
      status === "approved"
    );
  }
  return status === filter;
}

function formatScheduleLabel(raw?: string): string {
  const cleaned = raw?.trim();
  if (!cleaned) return "Unscheduled";
  const parsed = new Date(cleaned);
  if (Number.isNaN(parsed.getTime())) return cleaned;
  return parsed.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function MediaStudioHome({
  workspaceId,
  brand,
  posts,
  customTemplates,
  styleReferences = [],
  styleReferencesCount,
  loading,
  aiCreating,
  onAiCreate,
  onQuickStart,
  onOpenPost,
  onDeletePost,
  onUseBrandTemplate,
  onDeleteBrandTemplate,
  onOpenUploadTemplate,
  onOpenMatchStyle,
  onUseStyle,
  onDeleteStyle,
  onOpenCalendar,
  onStartGiaGuided,
  onExportPost,
}: {
  workspaceId: Id<"workspaces">;
  brand: MediaBrandIdentity;
  posts: SocialPostRecord[];
  customTemplates: MediaCustomTemplateCard[];
  styleReferences?: MediaStyleReferenceItem[];
  styleReferencesCount: number;
  loading: boolean;
  aiCreating: boolean;
  onAiCreate: (input: {
    topic: string;
    quickStart: MediaQuickStart;
    styleRefId?: string;
  }) => Promise<void>;
  onQuickStart: (quickStart: MediaQuickStart) => void;
  onOpenPost: (post: SocialPostRecord) => void;
  onDeletePost: (postId: string) => Promise<void>;
  onUseBrandTemplate: (tplId: string) => void;
  onDeleteBrandTemplate: (tplId: string) => Promise<void>;
  onOpenUploadTemplate: () => void;
  onOpenMatchStyle: () => void;
  onUseStyle?: (styleRef: MediaStyleReferenceItem) => void;
  onDeleteStyle?: (styleRefId: string) => Promise<void>;
  onOpenBrandLook?: () => void;
  onOpenCalendar: () => void;
  onStartGiaGuided?: (prompt: string) => void;
  onExportPost?: (post: SocialPostRecord) => void;
}) {
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [homeView, setHomeView] = useState<HomeViewMode>("overview");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<PostStatusFilter>("all");

  const [topic, setTopic] = useState("");
  const [selectedQuickStartId, setSelectedQuickStartId] = useState(
    MEDIA_QUICK_STARTS[0]?.id ?? "single_post",
  );

  const [previewMode, setPreviewMode] = useState<PreviewViewMode>("canvas");
  const [previewSlideIdx, setPreviewSlideIdx] = useState(0);
  const [copiedPostId, setCopiedPostId] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const copyTimerRef = useRef<number | null>(null);

  const accentHex = normalizeHex(brand.accentColor, "#2563eb");

  const selectedQuickStart = useMemo(
    () =>
      MEDIA_QUICK_STARTS.find((qs) => qs.id === selectedQuickStartId) ??
      MEDIA_QUICK_STARTS[0]!,
    [selectedQuickStartId],
  );

  const selectedPost = useMemo(
    () => posts.find((p) => p._id === selectedPostId) ?? null,
    [posts, selectedPostId],
  );

  const selectedEditableSlides = useMemo(
    () => (selectedPost ? selectedPost.slides.map(toEditableSlide) : []),
    [selectedPost],
  );

  const filterCounts = useMemo(() => {
    const drafts = posts.filter((p) =>
      matchesStatusFilter(p.status, "drafts"),
    ).length;
    const scheduled = posts.filter((p) => p.status === "scheduled").length;
    const published = posts.filter((p) => p.status === "published").length;
    return {
      all: posts.length,
      drafts,
      scheduled,
      published,
    };
  }, [posts]);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((post) => {
      if (!matchesStatusFilter(post.status, statusFilter)) return false;
      if (!q) return true;
      const hay = [
        post.title,
        post.caption,
        post.platform,
        post.slides[0]?.headline ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [posts, searchQuery, statusFilter]);

  const buildGiaPrompt = (idea: string, qs: MediaQuickStart): string => {
    const brandName = brand.businessName?.trim() || "our brand";
    const handleText = brand.handle?.trim() ? ` (${brand.handle.trim()})` : "";
    const slidesWord = qs.slideCount === 1 ? "slide" : "slides";
    return `Help me build a ${qs.label} for ${PLATFORM_LABELS[qs.platform]} (${qs.aspectRatio}, ${qs.slideCount} ${slidesWord}) for ${brandName}${handleText} step by step using our brand colors.\n\nPost idea: ${idea}`;
  };

  const triggerGia = (
    idea: string,
    qs: MediaQuickStart,
    clearComposer = false,
  ) => {
    const cleaned = idea.trim();
    if (!cleaned) return;
    if (onStartGiaGuided) {
      onStartGiaGuided(buildGiaPrompt(cleaned, qs));
      if (clearComposer) setTopic("");
      return;
    }
    if (aiCreating) return;
    void onAiCreate({ topic: cleaned, quickStart: qs });
    if (clearComposer) setTopic("");
  };

  const handleInstantDraft = async () => {
    const cleaned = topic.trim();
    if (!cleaned || aiCreating) return;
    await onAiCreate({
      topic: cleaned,
      quickStart: selectedQuickStart,
    });
    setTopic("");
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

  const handleSelectPost = (postId: string) => {
    setSelectedPostId(postId);
    setHomeView("post");
    setPreviewSlideIdx(0);
  };

  const handleDeletePost = async (postId: string) => {
    await onDeletePost(postId);
    setSelectedPostId((prev) => {
      if (prev === postId) {
        setHomeView("overview");
        return null;
      }
      return prev;
    });
  };

  const handleCopyCaption = async (post: SocialPostRecord) => {
    const hashtagLine = post.hashtags
      .map((h) => `#${h.replace(/^#+/, "")}`)
      .join(" ");
    const fullText = [post.caption.trim(), hashtagLine]
      .filter(Boolean)
      .join("\n\n");
    if (!fullText) return;
    try {
      await navigator.clipboard?.writeText(fullText);
      setCopiedPostId(post._id);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedPostId((curr) => (curr === post._id ? null : curr));
      }, 1800);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const handleAskGiaImprove = (post: SocialPostRecord) => {
    if (!onStartGiaGuided) return;
    const slidesWord = post.slides.length === 1 ? "slide" : "slides";
    const captionSnippet = post.caption.trim()
      ? `\nCurrent caption: "${post.caption.trim().slice(0, 220)}"`
      : "";
    onStartGiaGuided(
      `Help me improve this saved ${PLATFORM_LABELS[post.platform]} ${FORMAT_LABELS[post.format].toLowerCase()} post titled "${post.title}" (${post.aspectRatio}, ${post.slides.length} ${slidesWord}). Suggest stronger hooks, clearer slide flow, and a punchier caption.${captionSnippet}`,
    );
  };

  const primaryQuickStart = MEDIA_QUICK_STARTS[0]!;
  const safeSlideIdx = selectedPost
    ? Math.min(previewSlideIdx, Math.max(0, selectedPost.slides.length - 1))
    : 0;
  const activePreviewSlide = selectedEditableSlides[safeSlideIdx];

  return (
    <div
      data-workspace-id={workspaceId}
      className="@container flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background"
    >
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden @[480px]:flex-row">
        {/* LEFT SHADED RAIL */}
        <aside
          aria-label="Media Studio navigation"
          className="flex max-h-72 shrink-0 flex-col gap-3 overflow-y-auto border-b border-border/70 bg-muted/25 p-3 @[480px]:max-h-none @[480px]:w-[308px] @[480px]:border-r @[480px]:border-b-0 @[680px]:w-[336px] @[880px]:w-[352px]"
        >
          {/* Card #1: Create Post */}
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => {
                setSelectedPostId(null);
                setHomeView("overview");
              }}
              className={cn(
                "flex w-full min-w-0 cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                homeView === "overview" || (!selectedPost && homeView !== "templates")
                  ? "border-border/80 bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                  : "border-border/40 bg-card/50 text-foreground/90 hover:bg-foreground/5",
              )}
            >
              <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-primary">
                <ImagePlus className="size-3.5" />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="truncate text-xs font-semibold text-foreground">
                  Create Post
                </div>
                <p className="truncate text-[11px] text-muted-foreground">
                  Start with GIA or blank
                </p>
              </div>
            </button>
          </div>

          {/* Card #2: Templates (right above Your Posts) */}
          <div className="space-y-1.5 border-t border-border/60 pt-2.5">
            <button
              type="button"
              onClick={() => {
                setSelectedPostId(null);
                setHomeView("templates");
              }}
              className={cn(
                "flex w-full min-w-0 cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                homeView === "templates"
                  ? "border-border/80 bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                  : "border-border/40 bg-card/50 text-foreground/90 hover:bg-foreground/5",
              )}
            >
              <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-primary">
                <LayoutGrid className="size-3.5" />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="truncate text-xs font-semibold text-foreground">
                  Templates
                </div>
                <p className="truncate text-[11px] text-muted-foreground tabular-nums">
                  {customTemplates.length}{" "}
                  {customTemplates.length === 1 ? "template" : "templates"} ·{" "}
                  {styleReferencesCount}{" "}
                  {styleReferencesCount === 1 ? "style" : "styles"}
                </p>
              </div>
            </button>
          </div>

          {/* Your Posts section */}
          <div className="space-y-2 border-t border-border/60 pt-2.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-[11px] font-semibold text-muted-foreground">
                  Your Posts
                </span>
                {!loading && (
                  <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground tabular-nums">
                    {filterCounts.all}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleToggleSearch}
                aria-label={searchOpen ? "Close search" : "Search posts"}
                title={searchOpen ? "Close search" : "Search posts"}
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
                placeholder="Find post…"
                aria-label="Search posts"
                className="h-7 rounded-lg bg-background text-xs"
              />
            )}

            {/* Calm Filter Pills */}
            <div
              role="tablist"
              aria-label="Filter posts by status"
              className="flex flex-wrap items-center gap-1 px-0.5"
            >
              {STATUS_FILTER_OPTIONS.map((opt) => {
                const active = statusFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setStatusFilter(opt.id)}
                    className={cn(
                      CALM_PILL_TAB_BASE,
                      "h-7 px-2 text-[11px] whitespace-nowrap",
                      active ? CALM_PILL_TAB_ACTIVE : CALM_PILL_TAB_INACTIVE,
                    )}
                  >
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {loading ? (
              <div className="space-y-1.5">
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-2.5 rounded-xl border border-border/40 bg-card/50 p-2.5"
                  >
                    <Skeleton className="size-2 shrink-0 rounded-full" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <Skeleton className="h-3 w-3/4" />
                      <Skeleton className="h-2.5 w-1/2" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredPosts.length === 0 ? (
              <div className="space-y-2 px-2 py-4 text-center">
                <p className="text-[11px] text-muted-foreground">
                  {posts.length === 0
                    ? "No posts yet. Start one with GIA on the right."
                    : "No posts match your current filter."}
                </p>
                {posts.length > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSearchQuery("");
                      setStatusFilter("all");
                    }}
                    className="h-7 cursor-pointer rounded-lg px-2.5 text-[11px]"
                  >
                    Clear filters
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                {filteredPosts.map((post) => {
                  const isSelected = selectedPost?._id === post._id;
                  const slideCountLabel = `${post.slides.length} ${post.slides.length === 1 ? "slide" : "slides"}`;
                  return (
                    <div
                      key={post._id}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleSelectPost(post._id)}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleSelectPost(post._id);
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
                        title={MEDIA_STATUS_LABELS[post.status]}
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          STATUS_DOT_CLASSES[post.status],
                        )}
                      >
                        <span className="sr-only">
                          {MEDIA_STATUS_LABELS[post.status]}
                        </span>
                      </span>

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="truncate text-xs font-semibold text-foreground">
                          {post.title}
                        </div>
                        <p className="truncate text-[11px] whitespace-nowrap text-muted-foreground tabular-nums">
                          {PLATFORM_LABELS[post.platform]} · {post.aspectRatio}{" "}
                          · {slideCountLabel}
                        </p>
                      </div>

                      <div
                        className="shrink-0 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <ConfirmDeleteButton
                          itemName={post.title}
                          itemType="post"
                          size="icon"
                          variant="ghost"
                          ariaLabel={`Delete ${post.title}`}
                          className="size-6 cursor-pointer text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          onConfirm={() => handleDeletePost(post._id)}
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

        {/* RIGHT COLUMN */}
        <main className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-background p-4 md:p-6">
          <div className="mx-auto w-full max-w-3xl space-y-5">
            {homeView === "templates" ? (
              /* CASE C — Templates & Match a Style */
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-5">
                  <div className="flex min-w-[200px] flex-1 items-start gap-3.5">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/60 text-primary">
                      <LayoutGrid className="size-5" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h1 className="font-serif text-xl font-semibold tracking-tight text-foreground">
                        Templates
                      </h1>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        Reuse your saved layouts or match a design style to start
                        new posts faster.
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={onOpenUploadTemplate}
                      className="h-8 cursor-pointer gap-1.5 rounded-lg px-3 text-xs font-medium"
                    >
                      <Upload className="size-3.5" />
                      <span>Upload Template</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={onOpenMatchStyle}
                      className="h-8 cursor-pointer gap-1.5 rounded-lg px-3 text-xs font-semibold"
                    >
                      <Palette className="size-3.5" />
                      <span>Match a Style</span>
                    </Button>
                  </div>
                </div>

                {/* Your Saved Templates */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs font-semibold text-foreground">
                      Your Saved Templates
                    </h2>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground tabular-nums">
                      {customTemplates.length}
                    </span>
                  </div>
                  {customTemplates.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed border-border/80 bg-card/40 px-6 py-8 text-center">
                      <p className="text-sm font-medium text-foreground">
                        No saved templates yet
                      </p>
                      <p className="max-w-sm text-xs text-muted-foreground">
                        Save any finished post as a template, upload a layout, or
                        click Match a Style to pull colors and inspiration.
                      </p>
                    </div>
                  ) : (
                    <div className="grid gap-3 @[560px]:grid-cols-2 @[760px]:grid-cols-3">
                      {customTemplates.map((tpl) => {
                        const bg = normalizeHex(tpl.backgroundColor, "#0f172a");
                        const accent = normalizeHex(tpl.accentColor, accentHex);
                        return (
                          <div
                            key={tpl._id}
                            className="group relative flex min-w-0 flex-col overflow-hidden rounded-xl border border-border/70 bg-card transition-colors hover:border-border hover:bg-foreground/[0.03]"
                          >
                            <div className="absolute top-2 right-2 z-10 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
                              <ConfirmDeleteButton
                                itemName={tpl.name}
                                itemType="brand template"
                                size="icon"
                                variant="secondary"
                                ariaLabel={`Delete template ${tpl.name}`}
                                className="size-7 cursor-pointer border border-border/70 bg-background/90 text-muted-foreground shadow-xs hover:text-destructive"
                                onConfirm={() => onDeleteBrandTemplate(tpl._id)}
                              >
                                <Trash2 className="size-3.5" />
                              </ConfirmDeleteButton>
                            </div>
                            <button
                              type="button"
                              onClick={() => onUseBrandTemplate(tpl._id)}
                              className="flex h-full min-w-0 flex-1 cursor-pointer flex-col text-left focus-visible:outline-none"
                            >
                              <div className="flex h-36 w-full items-center justify-center overflow-hidden border-b border-border/60 bg-muted/35">
                                {tpl.imageUrl ? (
                                  <img
                                    src={tpl.imageUrl}
                                    alt={tpl.name}
                                    className="size-full object-cover"
                                  />
                                ) : (
                                  <div
                                    className="flex size-full flex-col justify-between p-4"
                                    style={{ backgroundColor: bg }}
                                  >
                                    <span
                                      className="h-1 w-8 rounded-full"
                                      style={{ backgroundColor: accent }}
                                    />
                                    <span className="h-1 w-full rounded-full bg-white/35" />
                                  </div>
                                )}
                              </div>
                              <div className="space-y-0.5 p-3">
                                <p className="truncate text-xs font-semibold text-foreground">
                                  {tpl.name}
                                </p>
                                <p className="truncate text-[11px] text-muted-foreground tabular-nums">
                                  {tpl.category} · {tpl.aspectRatio}
                                </p>
                              </div>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Saved Styles from Match a Style */}
                {styleReferences.length > 0 && (
                  <section className="space-y-3 border-t border-border/60 pt-5">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-xs font-semibold text-foreground">
                        Saved Styles
                      </h2>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground tabular-nums">
                        {styleReferences.length}
                      </span>
                    </div>
                    <div className="grid gap-3 @[560px]:grid-cols-2">
                      {styleReferences.map((ref) => {
                        const bg = normalizeHex(
                          ref.palette.backgroundColor,
                          "#0f172a",
                        );
                        const fg = normalizeHex(ref.palette.textColor, "#ffffff");
                        const acc = normalizeHex(
                          ref.palette.accentColor,
                          accentHex,
                        );
                        return (
                          <div
                            key={ref._id}
                            className="flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-border/70 bg-card p-3.5"
                          >
                            <div className="space-y-2">
                              <div className="flex items-center gap-1.5">
                                {[bg, fg, acc].map((hex, idx) => (
                                  <span
                                    key={`${ref._id}-dot-${idx}`}
                                    className="size-4 rounded-full border border-border/80"
                                    style={{ backgroundColor: hex }}
                                  />
                                ))}
                              </div>
                              <div>
                                <p className="truncate text-xs font-semibold text-foreground">
                                  {ref.name}
                                </p>
                                <p className="line-clamp-1 text-[11px] text-muted-foreground">
                                  {ref.vibe}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2">
                              {onUseStyle ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => onUseStyle(ref)}
                                  className="h-7 cursor-pointer gap-1.5 rounded-lg text-[11px]"
                                >
                                  <Palette className="size-3" />
                                  <span>Use Style</span>
                                </Button>
                              ) : (
                                <span />
                              )}
                              {onDeleteStyle && (
                                <ConfirmDeleteButton
                                  itemName={ref.name}
                                  itemType="style reference"
                                  size="icon"
                                  variant="ghost"
                                  className="size-7 cursor-pointer text-muted-foreground hover:text-destructive"
                                  onConfirm={() => onDeleteStyle(ref._id)}
                                >
                                  <Trash2 className="size-3.5" />
                                </ConfirmDeleteButton>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
              </>
            ) : selectedPost ? (
              <>
                {/* Header Row */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-4">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border/60 bg-card/60">
                      {selectedPost.slides[0]?.imageUrl ? (
                        <img
                          src={selectedPost.slides[0].imageUrl}
                          alt={selectedPost.title}
                          className="size-full object-cover"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className={cn(
                            "size-3.5 rounded-full",
                            PLATFORM_DOT_CLASSES[selectedPost.platform],
                          )}
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <h1 className="truncate text-lg font-semibold text-foreground">
                        {selectedPost.title}
                      </h1>
                      <p className="truncate text-xs text-muted-foreground tabular-nums">
                        {PLATFORM_LABELS[selectedPost.platform]} ·{" "}
                        {selectedPost.aspectRatio} ·{" "}
                        {selectedPost.slides.length}{" "}
                        {selectedPost.slides.length === 1 ? "slide" : "slides"}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <span
                      className={cn(
                        "inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-xs whitespace-nowrap",
                        STATUS_PILL_CLASSES[selectedPost.status],
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "size-1.5 rounded-full",
                          STATUS_DOT_CLASSES[selectedPost.status],
                        )}
                      />
                      <span>{MEDIA_STATUS_LABELS[selectedPost.status]}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenPost(selectedPost)}
                      aria-label={`Edit ${selectedPost.title}`}
                      className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-primary/50 bg-primary/10 px-3 text-xs font-medium text-primary transition-colors hover:bg-primary/15"
                    >
                      <span>Edit</span>
                      <ArrowUpRight className="size-3.5" />
                    </button>
                  </div>
                </div>

                {/* 3 Compact Info Tiles */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="min-w-0 rounded-xl border border-border/70 bg-card p-3.5">
                    <div className="text-sm font-semibold leading-snug text-foreground @[560px]:text-base">
                      {FORMAT_LABELS[selectedPost.format]}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Format
                    </div>
                  </div>
                  <div className="min-w-0 rounded-xl border border-border/70 bg-card p-3.5">
                    <div className="text-sm font-semibold leading-snug text-foreground tabular-nums @[560px]:text-base">
                      {selectedPost.slides.length}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Slides
                    </div>
                  </div>
                  <div className="min-w-0 rounded-xl border border-border/70 bg-card p-3.5">
                    <div className="text-sm font-semibold leading-snug text-foreground tabular-nums @[560px]:text-base">
                      {formatScheduleLabel(selectedPost.scheduledAt)}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Schedule
                    </div>
                  </div>
                </div>

                {/* Two-column Preview Row */}
                <div className="grid gap-4 @[720px]:grid-cols-2">
                  {/* Live Slide Preview Card */}
                  <section className="space-y-3 rounded-2xl border border-border/70 bg-card p-4">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-xs font-semibold text-foreground">
                        Preview
                      </h2>
                      <div
                        role="tablist"
                        aria-label="Preview display mode"
                        className="inline-flex items-center gap-0.5 rounded-lg bg-foreground/[0.04] p-0.5"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={previewMode === "canvas"}
                          onClick={() => setPreviewMode("canvas")}
                          className={cn(
                            CALM_PILL_TAB_BASE,
                            "h-6 px-2.5 text-[11px]",
                            previewMode === "canvas"
                              ? CALM_PILL_TAB_ACTIVE
                              : CALM_PILL_TAB_INACTIVE,
                          )}
                        >
                          Canvas
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={previewMode === "feed"}
                          onClick={() => setPreviewMode("feed")}
                          className={cn(
                            CALM_PILL_TAB_BASE,
                            "h-6 px-2.5 text-[11px]",
                            previewMode === "feed"
                              ? CALM_PILL_TAB_ACTIVE
                              : CALM_PILL_TAB_INACTIVE,
                          )}
                        >
                          Feed
                        </button>
                      </div>
                    </div>

                    {selectedEditableSlides.length === 0 ||
                    !activePreviewSlide ? (
                      <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-border/70 bg-muted/20 text-xs text-muted-foreground">
                        No slides in this post yet.
                      </div>
                    ) : previewMode === "canvas" ? (
                      <div className="space-y-3">
                        <div className="flex items-center justify-center rounded-xl border border-border/50 bg-muted/25 p-3">
                          <div
                            className={cn(
                              "w-full shadow-sm",
                              PREVIEW_MAX_WIDTH_BY_RATIO[
                                selectedPost.aspectRatio
                              ],
                            )}
                          >
                            <SocialSlideCanvas
                              slide={activePreviewSlide}
                              aspectRatio={selectedPost.aspectRatio}
                              brandHandle={
                                selectedPost.brandHandle ?? brand.handle
                              }
                              slideIndex={safeSlideIdx}
                              totalSlides={selectedEditableSlides.length}
                            />
                          </div>
                        </div>

                        {selectedEditableSlides.length > 1 && (
                          <div className="flex items-center justify-between gap-2">
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              disabled={safeSlideIdx <= 0}
                              aria-label="Previous slide"
                              onClick={() =>
                                setPreviewSlideIdx((i) => Math.max(0, i - 1))
                              }
                              className="size-7 cursor-pointer rounded-lg"
                            >
                              <ChevronLeft className="size-3.5" />
                            </Button>
                            <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                              Slide {safeSlideIdx + 1} of{" "}
                              {selectedEditableSlides.length}
                            </span>
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              disabled={
                                safeSlideIdx >=
                                selectedEditableSlides.length - 1
                              }
                              aria-label="Next slide"
                              onClick={() =>
                                setPreviewSlideIdx((i) =>
                                  Math.min(
                                    selectedEditableSlides.length - 1,
                                    i + 1,
                                  ),
                                )
                              }
                              className="size-7 cursor-pointer rounded-lg"
                            >
                              <ChevronRight className="size-3.5" />
                            </Button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex justify-center overflow-hidden rounded-xl border border-border/50 bg-muted/25 p-3">
                        <div className="w-full max-w-[300px]">
                          <SocialPlatformPreview
                            platform={selectedPost.platform}
                            aspectRatio={selectedPost.aspectRatio}
                            slides={selectedEditableSlides}
                            caption={selectedPost.caption}
                            hashtags={selectedPost.hashtags}
                            brandHandle={
                              selectedPost.brandHandle ?? brand.handle
                            }
                            activeSlideIndex={safeSlideIdx}
                            onSelectSlide={setPreviewSlideIdx}
                          />
                        </div>
                      </div>
                    )}
                  </section>

                  {/* Caption & Hashtags Card */}
                  <section className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-card p-4">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-xs font-semibold text-foreground">
                        Caption &amp; Hashtags
                      </h2>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={
                          !selectedPost.caption.trim() &&
                          selectedPost.hashtags.length === 0
                        }
                        onClick={() => void handleCopyCaption(selectedPost)}
                        className="h-7 cursor-pointer gap-1 rounded-lg px-2.5 text-[11px]"
                      >
                        {copiedPostId === selectedPost._id ? (
                          <>
                            <Check className="size-3 text-emerald-600 dark:text-emerald-400" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="size-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </Button>
                    </div>

                    <div className="flex-1 space-y-3">
                      {selectedPost.caption.trim() ? (
                        <p className="text-xs leading-relaxed break-words whitespace-pre-wrap text-foreground/90">
                          {selectedPost.caption}
                        </p>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          No caption written yet.
                        </p>
                      )}

                      {selectedPost.hashtags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {selectedPost.hashtags.map((tag, idx) => {
                            const cleanTag = tag.replace(/^#+/, "");
                            if (!cleanTag) return null;
                            return (
                              <span
                                key={`${cleanTag}-${idx}`}
                                className="rounded-full border border-border/60 bg-muted/40 px-2.5 py-0.5 text-[11px] text-foreground/80"
                              >
                                #{cleanTag}
                              </span>
                            );
                          })}
                        </div>
                      )}

                      {selectedPost.videoScript?.trim() && (
                        <details className="rounded-xl border border-border/60 bg-background/60 px-3 py-2 text-xs">
                          <summary className="cursor-pointer font-medium text-foreground/90 select-none">
                            Video / Reel Script
                          </summary>
                          <p className="mt-2 leading-relaxed break-words whitespace-pre-wrap text-muted-foreground">
                            {selectedPost.videoScript}
                          </p>
                        </details>
                      )}
                    </div>
                  </section>
                </div>

                {/* Quiet Action Footer */}
                <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={onOpenCalendar}
                    className="h-8 cursor-pointer gap-1.5 rounded-lg text-xs"
                  >
                    <CalendarDays className="size-3.5" />
                    <span>Open in Calendar</span>
                  </Button>

                  {onExportPost && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onExportPost(selectedPost)}
                      className="h-8 cursor-pointer gap-1.5 rounded-lg text-xs"
                    >
                      <Download className="size-3.5" />
                      <span>Export PNG</span>
                    </Button>
                  )}

                  {onStartGiaGuided && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => handleAskGiaImprove(selectedPost)}
                      className="h-8 cursor-pointer gap-1.5 rounded-lg text-xs text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
                    >
                      <Sparkles className="size-3.5 text-primary" />
                      <span>Ask GIA to improve</span>
                    </Button>
                  )}

                  <div className="ml-auto">
                    <ConfirmDeleteButton
                      itemName={selectedPost.title}
                      itemType="post"
                      size="sm"
                      variant="ghost"
                      className="h-8 cursor-pointer gap-1.5 rounded-lg text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      onConfirm={() => handleDeletePost(selectedPost._id)}
                    >
                      <Trash2 className="size-3.5" />
                      <span>Delete</span>
                    </ConfirmDeleteButton>
                  </div>
                </div>
              </>
            ) : (
              /* CASE A — Overview selected */
              <>
                {/* Header Row */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-5">
                  <div className="flex min-w-[200px] flex-1 items-start gap-3.5">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/60 text-primary">
                      <ImagePlus className="size-5" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h1 className="font-serif text-xl font-semibold tracking-tight text-foreground">
                        Media Studio
                      </h1>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        Create on-brand social posts, carousels, and covers —
                        guided step by step by GIA or drafted directly.
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onQuickStart(primaryQuickStart)}
                      className="h-8 cursor-pointer gap-1.5 rounded-lg px-3 text-xs font-medium"
                    >
                      <Plus className="size-3.5" />
                      <span>Blank Post</span>
                    </Button>
                  </div>
                </div>

                {/* Create with GIA Card */}
                <section className="space-y-4 rounded-2xl border border-border/80 bg-card p-5">
                  <div className="space-y-1">
                    <h2 className="text-base font-semibold tracking-tight text-foreground">
                      What do you want to post today?
                    </h2>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Describe your idea or pick a starter below. GIA guides you
                      step by step in your brand colors — or grab an instant
                      draft anytime.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-border/80 bg-background p-3 transition-colors focus-within:border-primary/60">
                    <Textarea
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      onKeyDown={(e) => {
                        if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                          e.preventDefault();
                          triggerGia(topic, selectedQuickStart, true);
                        }
                      }}
                      placeholder="e.g. 3 reasons small clinics lose WhatsApp leads — and how to reply in under 2 minutes"
                      aria-label="Describe what you want to post"
                      className="min-h-[76px] resize-none border-0 bg-transparent px-1 py-1 text-sm shadow-none focus-visible:ring-0"
                    />

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-2.5">
                      <div
                        className="flex flex-wrap items-center gap-1"
                        role="group"
                        aria-label="Choose post format"
                      >
                        {MEDIA_QUICK_STARTS.map((qs) => {
                          const active = qs.id === selectedQuickStart.id;
                          return (
                            <button
                              key={qs.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => setSelectedQuickStartId(qs.id)}
                              className={cn(
                                CALM_PILL_TAB_BASE,
                                active
                                  ? CALM_PILL_TAB_ACTIVE
                                  : CALM_PILL_TAB_INACTIVE,
                              )}
                            >
                              {SHORT_FORMAT_PILL_LABELS[qs.id] ?? qs.label}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={aiCreating || !topic.trim()}
                          onClick={() => void handleInstantDraft()}
                          className="h-8 cursor-pointer gap-1.5 rounded-lg px-3 text-xs font-medium"
                        >
                          {aiCreating ? (
                            <Spinner className="size-3.5" />
                          ) : null}
                          <span>Instant Draft</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={
                            !topic.trim() || (!onStartGiaGuided && aiCreating)
                          }
                          onClick={() =>
                            triggerGia(topic, selectedQuickStart, true)
                          }
                          className="h-8 cursor-pointer gap-1.5 rounded-lg px-3.5 text-xs font-semibold"
                        >
                          {!onStartGiaGuided && aiCreating ? (
                            <Spinner className="size-3.5" />
                          ) : (
                            <Sparkles className="size-3.5" />
                          )}
                          <span>Create with GIA</span>
                        </Button>
                      </div>
                    </div>
                  </div>

                  {/* 3 One-Click GIA Starter Pills */}
                  <div className="flex flex-wrap gap-2">
                    {GIA_STARTER_PILLS.map((pill) => {
                      const qs =
                        MEDIA_QUICK_STARTS.find(
                          (item) => item.id === pill.quickStartId,
                        ) ?? primaryQuickStart;
                      return (
                        <button
                          key={pill.label}
                          type="button"
                          disabled={!onStartGiaGuided && aiCreating}
                          onClick={() => triggerGia(pill.idea, qs, false)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border/70 bg-background px-3 py-1.5 text-xs text-foreground/90 transition-colors hover:border-primary/50 hover:bg-primary/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Plus className="size-3 shrink-0 text-primary" />
                          <span>{pill.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Calm 3-Tile Pulse Row */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="min-w-0 rounded-xl border border-border/70 bg-card p-3.5">
                    <div className="text-xl font-semibold text-foreground tabular-nums">
                      {filterCounts.all}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      All posts
                    </div>
                  </div>
                  <div className="min-w-0 rounded-xl border border-border/70 bg-card p-3.5">
                    <div className="text-xl font-semibold text-foreground tabular-nums">
                      {filterCounts.drafts}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Drafts
                    </div>
                  </div>
                  <div className="min-w-0 rounded-xl border border-border/70 bg-card p-3.5">
                    <div className="text-xl font-semibold text-foreground tabular-nums">
                      {filterCounts.scheduled}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Scheduled
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
