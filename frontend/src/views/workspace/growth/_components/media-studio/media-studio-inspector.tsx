import { useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Check,
  ChevronRight,
  Copy,
  CopyPlus,
  Download,
  ImagePlus,
  Palette,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { StudioSlider } from "@/components/studio-ui.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { cn } from "@/lib/utils.ts";
import {
  buildLandingBrandLooks,
  type LandingBrandLookPreset,
} from "../landing-studio/landing-studio-types.ts";
import type {
  EditableSocialSlide,
  SocialAspectRatio,
  SocialLayoutStyle,
  SocialPlatform,
} from "../social-templates.ts";
import {
  CALM_PILL_TAB_ACTIVE,
  CALM_PILL_TAB_BASE,
  CALM_PILL_TAB_INACTIVE,
  MEDIA_LAYOUT_ARCHETYPES,
  PLATFORM_LABELS,
  ensureReadableTextColor,
  getReadableTextColor,
  normalizeHex,
  type MediaBrandIdentity,
  type MediaInspectorTab,
  type MediaMoodPreset,
  type MediaPostFormState,
} from "./media-studio-types.ts";

const NO_CAMPAIGN_VALUE = "__none__";

const INSPECTOR_TABS: Array<{ id: MediaInspectorTab; label: string }> = [
  { id: "slide", label: "Slides" },
  { id: "look", label: "Design" },
  { id: "caption", label: "Post & Extras" },
];

const INSPECTOR_SECTION_META: Record<
  MediaInspectorTab,
  { title: string; subtitle: string }
> = {
  slide: {
    title: "Slides & Copy",
    subtitle: "Manage your slides, text, and photo for the selected slide.",
  },
  look: {
    title: "Design & Layout",
    subtitle: "Pick a Brand Look, colors, layout shape, and post size.",
  },
  caption: {
    title: "Post & Extras",
    subtitle: "Write your caption, hashtags, remix, and export options.",
  },
};

function landingLookToMediaMood(
  preset: LandingBrandLookPreset,
): MediaMoodPreset {
  const surface = normalizeHex(preset.surfaceBg, "#ffffff");
  const rawAccent = normalizeHex(preset.accentColor, "#2563eb");
  const text = normalizeHex(preset.textColor, getReadableTextColor(surface));
  const effectiveAccent =
    surface === rawAccent ? getReadableTextColor(surface) : rawAccent;
  const altBySurface: Record<
    LandingBrandLookPreset["sectionSurface"],
    { bg: string; text: string }
  > = {
    dark: { bg: "#1e293b", text: "#f8fafc" },
    elevated: { bg: "#f1f5f9", text: "#0f172a" },
    muted: { bg: "#efe9df", text: "#1c1917" },
    accent: { bg: "#ffffff", text: "#0f172a" },
  };
  const alt = altBySurface[preset.sectionSurface];
  return {
    id: preset.id,
    label: preset.label,
    subtitle: preset.description,
    backgroundColor: surface,
    textColor: text,
    accentColor: effectiveAccent,
    altBackgroundColor: alt.bg,
    altTextColor: alt.text,
  };
}

const ASPECT_RATIO_OPTIONS: Array<{
  ratio: SocialAspectRatio;
  label: string;
  frameClass: string;
}> = [
  { ratio: "1:1", label: "Square", frameClass: "h-4 w-4" },
  { ratio: "4:5", label: "Portrait", frameClass: "h-5 w-4" },
  { ratio: "9:16", label: "Tall", frameClass: "h-5 w-[11px]" },
  { ratio: "16:9", label: "Wide", frameClass: "h-[11px] w-5" },
];

const PLATFORMS_ORDER: SocialPlatform[] = [
  "instagram",
  "tiktok",
  "linkedin",
  "facebook",
];

function LayoutThumbnail({ layout }: { layout: SocialLayoutStyle }) {
  switch (layout) {
    case "editorial_split":
      return (
        <div className="flex h-9 w-8 shrink-0 flex-col justify-between rounded-md border border-border/80 bg-background p-1.5">
          <div className="h-[2px] w-3 rounded-full bg-primary/70" />
          <div className="space-y-1">
            <div className="h-1 w-full rounded-full bg-foreground/65" />
            <div className="h-1 w-3/4 rounded-full bg-foreground/30" />
          </div>
          <div className="h-1 w-2.5 rounded-full bg-primary/55" />
        </div>
      );
    case "bold_center":
      return (
        <div className="flex h-9 w-8 shrink-0 flex-col items-center justify-center gap-1 rounded-md border border-border/80 bg-background p-1.5">
          <div className="h-1.5 w-full rounded-full bg-foreground/70" />
          <div className="h-1 w-4/5 rounded-full bg-foreground/35" />
          <div className="mt-0.5 h-1.5 w-3.5 rounded-full bg-primary/70" />
        </div>
      );
    case "luxury_frame":
      return (
        <div className="flex h-9 w-8 shrink-0 items-center justify-center rounded-md border border-border/80 bg-background p-1">
          <div className="flex size-full flex-col items-center justify-center gap-1 rounded-[3px] border border-primary/45 p-1">
            <div className="h-1 w-3/4 rounded-full bg-foreground/65" />
            <div className="h-[3px] w-1/2 rounded-full bg-foreground/30" />
          </div>
        </div>
      );
    case "stat_hero":
      return (
        <div className="flex h-9 w-8 shrink-0 flex-col justify-center gap-1 rounded-md border border-border/80 bg-background p-1.5">
          <div className="h-2.5 w-4 rounded-[2px] bg-primary/75" />
          <div className="h-1 w-full rounded-full bg-foreground/40" />
          <div className="h-[3px] w-2/3 rounded-full bg-foreground/25" />
        </div>
      );
    case "quote_card":
      return (
        <div className="flex h-9 w-8 shrink-0 flex-col justify-center gap-1 rounded-md border border-border/80 bg-background p-1.5">
          <span className="font-serif text-[11px] leading-none font-bold text-primary/80">
            “
          </span>
          <div className="space-y-0.5">
            <div className="h-1 w-full rounded-full bg-foreground/60" />
            <div className="h-1 w-3/4 rounded-full bg-foreground/30" />
          </div>
        </div>
      );
    case "checklist_card":
      return (
        <div className="flex h-9 w-8 shrink-0 flex-col justify-center gap-1 rounded-md border border-border/80 bg-background p-1.5">
          {[0, 1, 2].map((row) => (
            <div key={row} className="flex items-center gap-1">
              <div className="size-1.5 shrink-0 rounded-full bg-primary/70" />
              <div className="h-1 flex-1 rounded-full bg-foreground/45" />
            </div>
          ))}
        </div>
      );
    default:
      return null;
  }
}

export type MediaStyleReferenceItem = {
  _id: string;
  name: string;
  vibe?: string;
  palette: {
    backgroundColor: string;
    textColor: string;
    accentColor: string;
  };
};

export type MediaStudioInspectorProps = {
  formState: MediaPostFormState;
  activeSlideIndex: number;
  brand: MediaBrandIdentity;
  campaigns: Array<{ id: string; name: string }>;
  inspectorTab: MediaInspectorTab;
  onInspectorTabChange: (tab: MediaInspectorTab) => void;
  hideTabBar?: boolean;
  onClose?: () => void;
  slides?: EditableSocialSlide[];
  onSelectSlide?: (idx: number) => void;
  onAddSlide?: () => void;
  onDuplicateSlide?: (idx: number) => void;
  onDeleteSlide?: (idx: number) => void;
  onMoveSlide?: (idx: number, direction: -1 | 1) => void;
  styleReferences?: MediaStyleReferenceItem[];
  onOpenMatchStyle?: () => void;
  onExportCurrentSlide?: () => void;
  onExportAllSlides?: () => void;
  onSaveAsTemplate?: () => void;
  onUpdateSlide: (patch: Partial<EditableSocialSlide>) => void;
  onUpdatePost: (patch: Partial<MediaPostFormState>) => void;
  onApplyLayout: (layout: SocialLayoutStyle) => void;
  onApplyMood: (mood: MediaMoodPreset) => void;
  onToggleCarouselFlow: (enabled: boolean) => void;
  onSmartResize: (ratio: SocialAspectRatio) => void;
  onUploadPhoto: (file: File) => void;
  onGenerateAiImage: (prompt: string) => void;
  onRemovePhoto: () => void;
  uploadingPhoto: boolean;
  generatingImage: boolean;
  onRemixPlatform: (target: SocialPlatform) => void;
  remixing: boolean;
  onCopyCaption: () => void;
  onOpenCalendar: () => void;
};

export function MediaStudioInspector({
  formState,
  activeSlideIndex,
  brand,
  campaigns,
  inspectorTab,
  onInspectorTabChange,
  hideTabBar = false,
  onClose,
  slides,
  onSelectSlide,
  onAddSlide,
  onDuplicateSlide,
  onDeleteSlide,
  onMoveSlide,
  styleReferences,
  onOpenMatchStyle,
  onExportCurrentSlide,
  onExportAllSlides,
  onSaveAsTemplate,
  onUpdateSlide,
  onUpdatePost,
  onApplyLayout,
  onApplyMood,
  onToggleCarouselFlow,
  onSmartResize,
  onUploadPhoto,
  onGenerateAiImage,
  onRemovePhoto,
  uploadingPhoto,
  generatingImage,
  onRemixPlatform,
  remixing,
  onCopyCaption,
}: MediaStudioInspectorProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [imagePrompt, setImagePrompt] = useState("");
  const [showDesignAiPrompt, setShowDesignAiPrompt] = useState(false);
  const [activeRemixTarget, setActiveRemixTarget] =
    useState<SocialPlatform | null>(null);

  const activeSlide =
    formState.slides[activeSlideIndex] ?? formState.slides[0];
  const brandLooks = useMemo(
    () =>
      buildLandingBrandLooks({
        companyName: brand.businessName || "Your Brand",
        accentColor: normalizeHex(brand.accentColor, "#2563eb"),
        tagline: brand.tagline || undefined,
        logoUrl: brand.logoUrl || undefined,
      }),
    [brand.businessName, brand.accentColor, brand.tagline, brand.logoUrl],
  );

  const hasPhoto = Boolean(
    activeSlide?.imageUrl || activeSlide?.imageStorageId,
  );
  const overlayPercent = Math.round(
    Math.max(0, Math.min(0.85, activeSlide?.overlayOpacity ?? 0.48)) * 100,
  );
  const showScriptByDefault =
    formState.platform === "tiktok" ||
    formState.format === "reel_cover" ||
    formState.format === "story";

  const handleGenerateClick = () => {
    const clean = imagePrompt.trim();
    if (!clean || generatingImage) return;
    onGenerateAiImage(clean);
  };

  const handleRemixClick = (target: SocialPlatform) => {
    if (remixing || target === formState.platform) return;
    setActiveRemixTarget(target);
    onRemixPlatform(target);
  };

  const currentBg = normalizeHex(activeSlide?.backgroundColor, "#ffffff");
  const currentAccent = normalizeHex(activeSlide?.accentColor, "#2563eb");
  const Wrapper = hideTabBar ? "div" : "aside";
  const sectionMeta = INSPECTOR_SECTION_META[inspectorTab];
  const hasExportOrReuse = Boolean(
    onExportCurrentSlide ||
      (onExportAllSlides && formState.slides.length > 1) ||
      onSaveAsTemplate,
  );
  const hasSavedStylesSection = Boolean(
    (styleReferences && styleReferences.length > 0) || onOpenMatchStyle,
  );

  return (
    <Wrapper
      aria-label={hideTabBar ? undefined : "Post Inspector"}
      className={cn(
        "flex h-full min-h-0 flex-col bg-card/90",
        !hideTabBar && "border-l border-border/70",
      )}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            onUploadPhoto(file);
          }
          e.target.value = "";
        }}
      />

      {/* Calm Left Blue-Strip Pill Tab Bar (exact twin of Landing Pages) */}
      {!hideTabBar && (
        <div className="flex shrink-0 items-center justify-between gap-1 border-b border-border/70 px-2.5 py-2">
          <div
            role="tablist"
            aria-label="Inspector sections"
            className="flex min-w-0 items-center gap-0.5 overflow-x-auto"
          >
            {INSPECTOR_TABS.map((tab) => {
              const active = inspectorTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onInspectorTabChange(tab.id)}
                  className={cn(
                    CALM_PILL_TAB_BASE,
                    "px-2",
                    active ? CALM_PILL_TAB_ACTIVE : CALM_PILL_TAB_INACTIVE,
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          {onClose && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label="Close inspector"
              title="Close inspector"
              className="size-7 shrink-0 cursor-pointer text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
            </Button>
          )}
        </div>
      )}

      {/* Scrollable Inspector Body */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div
          className={
            hideTabBar
              ? "mx-auto w-full max-w-2xl px-4 py-5 md:px-6"
              : "px-3.5 py-4"
          }
        >
          {hideTabBar && (
            <div className="mb-5 space-y-1 border-b border-border/60 pb-3.5">
              <h2 className="text-base font-semibold tracking-tight text-foreground">
                {sectionMeta.title}
              </h2>
              <p className="text-xs text-muted-foreground">
                {sectionMeta.subtitle}
              </p>
            </div>
          )}

          {inspectorTab === "slide" && (
            <div className="space-y-5">
              {/* Slides List Card (twin of Landing Pages' Page Outline) */}
              {slides && onSelectSlide && (
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-xs font-semibold text-foreground">
                        Slides
                      </h3>
                      <p className="text-[11px] text-muted-foreground">
                        Click a slide to jump and edit it
                      </p>
                    </div>
                    <span className="rounded-full bg-foreground/5 px-2 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums">
                      {slides.length}
                    </span>
                  </div>

                  <div className="space-y-1">
                    {slides.map((slide, idx) => {
                      const isActive = idx === activeSlideIndex;
                      const snippet = slide.headline.trim() || "Untitled slide";
                      return (
                        <div
                          key={`${slide.id}-${idx}`}
                          className={cn(
                            "group flex items-center gap-1 rounded-lg px-2 py-1.5 transition-colors",
                            isActive
                              ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2px_0_0_var(--primary)]"
                              : "text-foreground/85 hover:bg-foreground/5",
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => onSelectSlide(idx)}
                            className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                          >
                            <span
                              aria-hidden="true"
                              className="size-4 shrink-0 rounded-[4px] border border-black/15"
                              style={{
                                backgroundColor: normalizeHex(
                                  slide.backgroundColor,
                                  "#ffffff",
                                ),
                              }}
                            />
                            <div className="min-w-0 flex-1">
                              <span className="block text-[10px] font-medium text-muted-foreground">
                                Slide {idx + 1}
                              </span>
                              <span className="block truncate text-xs font-medium">
                                {snippet}
                              </span>
                            </div>
                          </button>

                          <div
                            className={cn(
                              "flex shrink-0 items-center gap-0.5 transition-opacity",
                              isActive
                                ? "opacity-100"
                                : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100",
                            )}
                          >
                            {onMoveSlide && (
                              <>
                                <button
                                  type="button"
                                  disabled={idx <= 0}
                                  onClick={() => onMoveSlide(idx, -1)}
                                  title="Move slide up"
                                  aria-label={`Move Slide ${idx + 1} up`}
                                  className="cursor-pointer rounded p-1 text-muted-foreground hover:bg-foreground/10 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
                                >
                                  <ArrowUp className="size-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx >= slides.length - 1}
                                  onClick={() => onMoveSlide(idx, 1)}
                                  title="Move slide down"
                                  aria-label={`Move Slide ${idx + 1} down`}
                                  className="cursor-pointer rounded p-1 text-muted-foreground hover:bg-foreground/10 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
                                >
                                  <ArrowDown className="size-3" />
                                </button>
                              </>
                            )}
                            {onDuplicateSlide && (
                              <button
                                type="button"
                                onClick={() => onDuplicateSlide(idx)}
                                title="Duplicate slide"
                                aria-label={`Duplicate Slide ${idx + 1}`}
                                className="cursor-pointer rounded p-1 text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
                              >
                                <CopyPlus className="size-3" />
                              </button>
                            )}
                            {slides.length > 1 && onDeleteSlide && (
                              <ConfirmDeleteButton
                                itemName={`Slide ${idx + 1}`}
                                itemType="slide"
                                title={`Delete Slide ${idx + 1}?`}
                                description="You can undo this anytime with the top Undo button."
                                ariaLabel={`Delete Slide ${idx + 1}`}
                                onConfirm={() => onDeleteSlide(idx)}
                                size="icon"
                                variant="ghost"
                                className="size-6 cursor-pointer text-muted-foreground hover:text-destructive"
                              />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {onAddSlide && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={onAddSlide}
                      className="h-8 w-full cursor-pointer justify-center gap-1.5 border-dashed text-xs font-medium"
                    >
                      <Plus className="size-3.5 text-primary" />
                      <span>Add Slide</span>
                    </Button>
                  )}
                </section>
              )}

              {!activeSlide ? (
                <p className="text-xs text-muted-foreground">
                  Add a slide to start editing its text and photo.
                </p>
              ) : (
                <>
                  {/* Selected Slide Copy — human-first order */}
                  <section
                    className={cn(
                      "space-y-3.5",
                      slides &&
                        onSelectSlide &&
                        "border-t border-border/60 pt-4",
                    )}
                  >
                    {slides && onSelectSlide && (
                      <div className="space-y-0.5">
                        <h3 className="text-xs font-semibold text-foreground">
                          Slide {activeSlideIndex + 1} Copy
                        </h3>
                        <p className="text-[11px] text-muted-foreground">
                          Edit the headline, message, and button for this slide.
                        </p>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="media-slide-headline"
                        className="text-xs font-medium text-foreground"
                      >
                        Headline
                      </Label>
                      <Textarea
                        id="media-slide-headline"
                        rows={2}
                        value={activeSlide.headline}
                        maxLength={180}
                        placeholder="One clear line that stops the scroll"
                        onChange={(e) =>
                          onUpdateSlide({ headline: e.target.value })
                        }
                        className="min-h-[68px] resize-y rounded-xl border-border/80 bg-background text-sm leading-snug focus-visible:border-primary/60"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="media-slide-body"
                        className="text-xs font-medium text-foreground"
                      >
                        Message{" "}
                        <span className="font-normal text-muted-foreground">
                          (1–2 short lines)
                        </span>
                      </Label>
                      <Textarea
                        id="media-slide-body"
                        rows={3}
                        value={activeSlide.body}
                        maxLength={320}
                        placeholder="Keep it short so it reads easily on a phone."
                        onChange={(e) => onUpdateSlide({ body: e.target.value })}
                        className="min-h-[82px] resize-y rounded-xl border-border/80 bg-background text-xs leading-relaxed focus-visible:border-primary/60"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="media-slide-cta"
                        className="text-xs font-medium text-foreground"
                      >
                        Button / Call to action{" "}
                        <span className="font-normal text-muted-foreground">
                          (optional)
                        </span>
                      </Label>
                      <Input
                        id="media-slide-cta"
                        value={activeSlide.cta}
                        maxLength={80}
                        placeholder="e.g. Save this for later"
                        onChange={(e) => onUpdateSlide({ cta: e.target.value })}
                        className="h-9 rounded-xl border-border/80 bg-background text-xs focus-visible:border-primary/60"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="media-slide-eyebrow"
                        className="text-xs font-medium text-foreground"
                      >
                        Small top tag{" "}
                        <span className="font-normal text-muted-foreground">
                          (optional)
                        </span>
                      </Label>
                      <Input
                        id="media-slide-eyebrow"
                        value={activeSlide.eyebrow}
                        maxLength={80}
                        placeholder="e.g. QUICK TIP"
                        onChange={(e) =>
                          onUpdateSlide({ eyebrow: e.target.value })
                        }
                        className="h-9 rounded-xl border-border/80 bg-background text-xs focus-visible:border-primary/60"
                      />
                    </div>
                  </section>

                  {/* Visual / Photo Card */}
                  <section className="space-y-3 rounded-2xl border border-border/70 bg-background/80 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <h3 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                          <ImagePlus className="size-3.5 text-muted-foreground" />
                          <span>Visual / Photo</span>
                        </h3>
                        <p className="text-[11px] text-muted-foreground">
                          Upload your own photo or generate a clean background.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={uploadingPhoto || generatingImage}
                        onClick={() => fileInputRef.current?.click()}
                        className="h-8 cursor-pointer gap-1.5 rounded-lg text-xs"
                      >
                        {uploadingPhoto ? (
                          <Spinner className="size-3.5" />
                        ) : (
                          <Upload className="size-3.5" />
                        )}
                        <span>
                          {uploadingPhoto ? "Uploading…" : "Upload photo"}
                        </span>
                      </Button>

                      {hasPhoto && (
                        <ConfirmDeleteButton
                          size="sm"
                          variant="ghost"
                          itemType="photo"
                          title="Remove photo?"
                          description="Remove this photo from the current slide? Your text and layout will stay intact."
                          confirmLabel="Remove"
                          onConfirm={onRemovePhoto}
                          className="h-8 cursor-pointer gap-1 rounded-lg px-2 text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" />
                          <span>Remove photo</span>
                        </ConfirmDeleteButton>
                      )}
                    </div>

                    <div className="space-y-2 border-t border-border/60 pt-3">
                      <Label
                        htmlFor="media-ai-image-prompt"
                        className="text-[11px] font-medium text-muted-foreground"
                      >
                        Or create one with AI
                      </Label>
                      <div className="flex flex-col gap-2">
                        <Input
                          id="media-ai-image-prompt"
                          value={imagePrompt}
                          maxLength={280}
                          disabled={generatingImage}
                          placeholder="e.g. Sunlit minimalist coffee shop table"
                          onChange={(e) => setImagePrompt(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleGenerateClick();
                            }
                          }}
                          className="h-9 rounded-xl border-border/80 bg-background text-xs focus-visible:border-primary/60"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={
                            generatingImage ||
                            uploadingPhoto ||
                            imagePrompt.trim().length === 0
                          }
                          onClick={handleGenerateClick}
                          className="h-8 w-full cursor-pointer gap-1.5 rounded-lg text-xs"
                        >
                          {generatingImage ? (
                            <Spinner className="size-3.5" />
                          ) : (
                            <Sparkles className="size-3.5 text-primary" />
                          )}
                          <span>
                            {generatingImage
                              ? "Generating image…"
                              : "Generate image"}
                          </span>
                        </Button>
                      </div>
                    </div>

                    {hasPhoto && (
                      <div className="space-y-1.5 border-t border-border/60 pt-3">
                        <StudioSlider
                          label="Darken"
                          ariaLabel="Photo darkening"
                          min={0}
                          max={85}
                          step={5}
                          value={overlayPercent}
                          showValue
                          valueSuffix="%"
                          onChange={(nextPct) =>
                            onUpdateSlide({ overlayOpacity: nextPct / 100 })
                          }
                        />
                        <p className="text-[11px] text-muted-foreground">
                          Helps your headline stay easy to read over busy photos.
                        </p>
                      </div>
                    )}
                  </section>
                </>
              )}
            </div>
          )}

          {inspectorTab === "look" && (
            <div className="space-y-5">
              {/* Brand Looks — exact 2x2 visual card twin of Landing Pages */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Palette className="size-3.5 text-primary" />
                      <span>Brand Looks</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      {brand.businessName
                        ? `Matched to ${brand.businessName}`
                        : "One-click color & surface feel"}
                    </p>
                  </div>
                  <span
                    className="size-4 shrink-0 rounded-full border border-border"
                    style={{
                      backgroundColor: normalizeHex(
                        brand.accentColor,
                        "#2563eb",
                      ),
                    }}
                    title={`Active accent ${normalizeHex(brand.accentColor, "#2563eb")}`}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {brandLooks.map((preset) => {
                    const moodPreset = landingLookToMediaMood(preset);
                    const isActive =
                      activeSlide !== undefined &&
                      currentBg === normalizeHex(moodPreset.backgroundColor) &&
                      currentAccent === normalizeHex(moodPreset.accentColor);
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onApplyMood(moodPreset)}
                        className={cn(
                          "flex cursor-pointer flex-col gap-1.5 rounded-xl border p-2 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                          isActive
                            ? "border-primary bg-sidebar-accent ring-1 ring-primary/40"
                            : "border-border bg-background hover:bg-foreground/5",
                        )}
                      >
                        <div
                          className="flex h-11 w-full flex-col justify-between rounded-lg border border-black/10 p-2"
                          style={{
                            backgroundColor: preset.surfaceBg,
                            color: preset.textColor,
                          }}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className="truncate text-[11px] font-bold leading-none"
                              style={{
                                fontFamily: `"${preset.headingFont}", sans-serif`,
                              }}
                            >
                              Aa
                            </span>
                            <span
                              className="size-2.5 shrink-0 rounded-full border border-white/40"
                              style={{ backgroundColor: preset.accentColor }}
                            />
                          </div>
                          <span
                            className="truncate text-[9px] leading-none opacity-80"
                            style={{
                              fontFamily: `"${preset.bodyFont}", sans-serif`,
                            }}
                          >
                            {preset.headingFont}
                          </span>
                        </div>
                        <span className="truncate text-[11px] font-semibold text-foreground">
                          {preset.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Saved Styles (styleReferences + Match a Style) */}
              {hasSavedStylesSection && (
                <section className="space-y-2 border-t border-border/60 pt-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-foreground">
                      Saved Styles
                    </h3>
                    {onOpenMatchStyle && (
                      <button
                        type="button"
                        onClick={onOpenMatchStyle}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-primary transition-colors hover:bg-primary/10"
                      >
                        <Plus className="size-3" />
                        <span>Match a Style</span>
                      </button>
                    )}
                  </div>

                  {styleReferences && styleReferences.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {styleReferences.map((ref) => {
                        const refBg = normalizeHex(
                          ref.palette.backgroundColor,
                          "#ffffff",
                        );
                        const refAccent = normalizeHex(
                          ref.palette.accentColor,
                          "#2563eb",
                        );
                        const refText = normalizeHex(
                          ref.palette.textColor,
                          getReadableTextColor(refBg),
                        );
                        const isActive =
                          formState.styleRefId === ref._id ||
                          (currentBg === refBg && currentAccent === refAccent);
                        return (
                          <button
                            key={ref._id}
                            type="button"
                            title={ref.vibe || ref.name}
                            onClick={() =>
                              onApplyMood({
                                id: ref._id,
                                label: ref.name,
                                subtitle: ref.vibe || "Saved style",
                                backgroundColor: refBg,
                                textColor: ensureReadableTextColor(
                                  refBg,
                                  refText,
                                ),
                                accentColor:
                                  refBg === refAccent
                                    ? getReadableTextColor(refBg)
                                    : refAccent,
                                altBackgroundColor: refBg,
                                altTextColor: ensureReadableTextColor(
                                  refBg,
                                  refText,
                                ),
                              })
                            }
                            className={cn(
                              "inline-flex h-7 max-w-full cursor-pointer items-center gap-1.5 rounded-full border px-2 text-[11px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                              isActive
                                ? "border-primary bg-sidebar-accent text-sidebar-accent-foreground ring-1 ring-primary/40"
                                : "border-border bg-background text-foreground hover:bg-foreground/5",
                            )}
                          >
                            <span
                              aria-hidden="true"
                              className="flex shrink-0 items-center -space-x-1"
                            >
                              <span
                                className="size-3 rounded-full border border-black/15"
                                style={{ backgroundColor: refBg }}
                              />
                              <span
                                className="size-3 rounded-full border border-black/15"
                                style={{ backgroundColor: refAccent }}
                              />
                              <span
                                className="size-3 rounded-full border border-black/15"
                                style={{ backgroundColor: refText }}
                              />
                            </span>
                            <span className="truncate">{ref.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              {/* Selected Slide (twin of Landing Pages' Selected Section) */}
              <section className="space-y-3.5 border-t border-border/60 pt-4">
                <div>
                  <h3 className="text-xs font-semibold text-foreground">
                    Selected Slide
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    {activeSlide ? (
                      <>
                        Customizing{" "}
                        <span className="font-medium text-foreground">
                          Slide {activeSlideIndex + 1}
                        </span>
                      </>
                    ) : (
                      "Select a slide to customize its look."
                    )}
                  </p>
                </div>

                {activeSlide && (
                  <div className="space-y-3.5">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label
                          htmlFor="media-slide-bg-color"
                          className="text-[11px] text-muted-foreground"
                        >
                          Background Color
                        </Label>
                        <input
                          id="media-slide-bg-color"
                          type="color"
                          aria-label="Slide background color"
                          value={currentBg}
                          onChange={(e) => {
                            const nextBg = e.target.value;
                            onUpdateSlide({
                              backgroundColor: nextBg,
                              textColor: ensureReadableTextColor(
                                nextBg,
                                activeSlide.textColor,
                              ),
                            });
                          }}
                          className="h-6 w-9 cursor-pointer rounded border bg-background p-0.5"
                        />
                      </div>

                      <div className="flex gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={uploadingPhoto || generatingImage}
                          onClick={() => fileInputRef.current?.click()}
                          className="h-7 flex-1 cursor-pointer gap-1 text-[11px]"
                        >
                          {uploadingPhoto ? (
                            <Spinner className="size-3" />
                          ) : (
                            <Upload className="size-3" />
                          )}
                          <span>
                            {uploadingPhoto ? "Uploading…" : "Upload Photo"}
                          </span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={generatingImage}
                          onClick={() =>
                            setShowDesignAiPrompt((prev) => !prev)
                          }
                          className="h-7 flex-1 cursor-pointer gap-1 text-[11px]"
                        >
                          {generatingImage ? (
                            <Spinner className="size-3" />
                          ) : (
                            <Wand2 className="size-3 text-blue-600 dark:text-blue-400" />
                          )}
                          <span>AI Background</span>
                        </Button>
                      </div>

                      {showDesignAiPrompt && (
                        <div className="flex items-center gap-1.5 pt-0.5">
                          <Input
                            value={imagePrompt}
                            maxLength={280}
                            disabled={generatingImage}
                            placeholder="Describe a background…"
                            onChange={(e) => setImagePrompt(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleGenerateClick();
                              }
                            }}
                            className="h-8 flex-1 rounded-lg bg-background text-xs focus-visible:border-primary/60"
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={
                              generatingImage ||
                              uploadingPhoto ||
                              imagePrompt.trim().length === 0
                            }
                            onClick={handleGenerateClick}
                            className="h-8 shrink-0 cursor-pointer gap-1 rounded-lg px-2.5 text-[11px]"
                          >
                            {generatingImage ? (
                              <Spinner className="size-3" />
                            ) : (
                              <Sparkles className="size-3 text-primary" />
                            )}
                            <span>Go</span>
                          </Button>
                        </div>
                      )}

                      {hasPhoto && (
                        <div className="space-y-1.5 pt-1">
                          <StudioSlider
                            label="Darken"
                            ariaLabel="Darken photo"
                            min={0}
                            max={85}
                            step={5}
                            value={overlayPercent}
                            showValue
                            valueSuffix="%"
                            onChange={(nextPct) =>
                              onUpdateSlide({ overlayOpacity: nextPct / 100 })
                            }
                          />
                          <div className="flex justify-end">
                            <ConfirmDeleteButton
                              size="sm"
                              variant="ghost"
                              itemType="photo"
                              title="Remove photo?"
                              description="Remove this photo from the current slide? Your text and layout will stay intact."
                              confirmLabel="Remove"
                              onConfirm={onRemovePhoto}
                              className="h-6 cursor-pointer gap-1 rounded-md px-1.5 text-[11px] text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                            >
                              <Trash2 className="size-3" />
                              <span>Remove photo</span>
                            </ConfirmDeleteButton>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Layout Shape Cards */}
                    <div className="space-y-2">
                      <div className="space-y-0.5">
                        <Label className="text-[11px] font-medium text-muted-foreground">
                          Layout
                        </Label>
                        <p className="text-[10.5px] text-muted-foreground">
                          Your words stay intact when switching shapes.
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {MEDIA_LAYOUT_ARCHETYPES.map((archetype) => {
                          const isActive = activeSlide.layout === archetype.id;
                          return (
                            <button
                              key={archetype.id}
                              type="button"
                              onClick={() => onApplyLayout(archetype.id)}
                              className={cn(
                                "flex cursor-pointer flex-col items-start gap-2 rounded-xl border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                                isActive
                                  ? "border-primary/50 bg-sidebar-accent shadow-[inset_2.5px_0_0_var(--primary)]"
                                  : "border-border/70 bg-background hover:border-border hover:bg-foreground/[0.03]",
                              )}
                            >
                              <div className="flex w-full items-start justify-between gap-1.5">
                                <LayoutThumbnail layout={archetype.id} />
                                {isActive && (
                                  <Check className="size-3.5 shrink-0 text-primary" />
                                )}
                              </div>
                              <div className="min-w-0 space-y-0.5">
                                <p className="truncate text-xs font-semibold text-foreground">
                                  {archetype.label}
                                </p>
                                <p className="line-clamp-2 text-[10.5px] leading-snug text-muted-foreground">
                                  {archetype.description}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Post Size */}
                    <div className="space-y-2">
                      <div className="space-y-0.5">
                        <Label className="text-[11px] font-medium text-muted-foreground">
                          Post Size
                        </Label>
                        <p className="text-[10.5px] text-muted-foreground">
                          Cleanly rearranges text so nothing overlaps.
                        </p>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {ASPECT_RATIO_OPTIONS.map((option) => {
                          const isActive =
                            formState.aspectRatio === option.ratio;
                          return (
                            <button
                              key={option.ratio}
                              type="button"
                              onClick={() => onSmartResize(option.ratio)}
                              className={cn(
                                "flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border px-1.5 py-2.5 transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                                isActive
                                  ? "border-primary/50 bg-sidebar-accent shadow-[inset_2.5px_0_0_var(--primary)]"
                                  : "border-border/70 bg-background hover:border-border hover:bg-foreground/[0.03]",
                              )}
                            >
                              <span className="flex h-5 items-center justify-center">
                                <span
                                  aria-hidden="true"
                                  className={cn(
                                    "rounded-[3px] border",
                                    isActive
                                      ? "border-primary bg-primary/15"
                                      : "border-muted-foreground/50 bg-transparent",
                                    option.frameClass,
                                  )}
                                />
                              </span>
                              <span className="text-[11px] font-semibold tabular-nums text-foreground">
                                {option.ratio}
                              </span>
                              <span className="text-[10px] text-muted-foreground">
                                {option.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Carousel Color Flow Toggle (multi-slide posts only) */}
                    {formState.slides.length > 1 && (
                      <div className="flex items-start justify-between gap-3 rounded-2xl border border-border/70 bg-background/80 p-3">
                        <div className="min-w-0 space-y-0.5">
                          <Label
                            htmlFor="media-carousel-flow"
                            className="cursor-pointer text-xs font-semibold text-foreground"
                          >
                            Carousel color flow
                          </Label>
                          <p className="text-[11px] leading-relaxed text-muted-foreground">
                            Links slide colors into a smooth cover → body →
                            call-to-action story
                          </p>
                        </div>
                        <Switch
                          id="media-carousel-flow"
                          checked={formState.carouselFlow}
                          onCheckedChange={onToggleCarouselFlow}
                          className="mt-0.5 shrink-0 cursor-pointer"
                        />
                      </div>
                    )}

                    {/* Brand Handle */}
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="media-brand-handle"
                        className="text-[11px] font-medium text-muted-foreground"
                      >
                        Brand Handle
                      </Label>
                      <Input
                        id="media-brand-handle"
                        value={formState.brandHandle}
                        maxLength={60}
                        placeholder="@yourbrand"
                        onChange={(e) =>
                          onUpdatePost({ brandHandle: e.target.value })
                        }
                        className="h-9 rounded-xl border-border/80 bg-background text-xs focus-visible:border-primary/60"
                      />
                    </div>
                  </div>
                )}
              </section>
            </div>
          )}

          {inspectorTab === "caption" && (
            <div className="space-y-5">
              {/* Caption & Hashtags */}
              <section className="space-y-3">
                <div className="space-y-1.5">
                  <Label
                    htmlFor="media-post-caption"
                    className="text-xs font-semibold text-foreground"
                  >
                    Caption
                  </Label>
                  <Textarea
                    id="media-post-caption"
                    rows={5}
                    value={formState.caption}
                    maxLength={2200}
                    placeholder="Write your caption — add context, a quick tip, or invite replies."
                    onChange={(e) => onUpdatePost({ caption: e.target.value })}
                    className="min-h-[116px] resize-y rounded-xl border-border/80 bg-background text-xs leading-relaxed focus-visible:border-primary/60"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="media-post-hashtags"
                    className="text-xs font-medium text-foreground"
                  >
                    Hashtags
                  </Label>
                  <Input
                    id="media-post-hashtags"
                    value={formState.hashtagsText}
                    maxLength={400}
                    placeholder="#yourbrand #smallbusiness #tips"
                    onChange={(e) =>
                      onUpdatePost({ hashtagsText: e.target.value })
                    }
                    className="h-9 rounded-xl border-border/80 bg-background text-xs focus-visible:border-primary/60"
                  />
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={
                    !formState.caption.trim() && !formState.hashtagsText.trim()
                  }
                  onClick={onCopyCaption}
                  className="h-8 w-full cursor-pointer gap-1.5 rounded-lg text-xs"
                >
                  <Copy className="size-3.5" />
                  <span>Copy Caption</span>
                </Button>
              </section>

              {/* Remix for Another Platform */}
              <section className="space-y-2.5 border-t border-border/60 pt-4">
                <div className="space-y-0.5">
                  <h3 className="text-xs font-semibold text-foreground">
                    Adapt for Another Platform{" "}
                    <span className="font-normal text-muted-foreground">
                      (Remix)
                    </span>
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    Rewrites caption, tone, and slide size for a different app.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {PLATFORMS_ORDER.map((platform) => {
                    const isCurrent = platform === formState.platform;
                    const isBusy = remixing && activeRemixTarget === platform;
                    return (
                      <button
                        key={platform}
                        type="button"
                        disabled={remixing || isCurrent}
                        onClick={() => handleRemixClick(platform)}
                        className={cn(
                          "inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed",
                          isCurrent
                            ? "border-border/60 bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2px_0_0_var(--primary)]"
                            : "border-border/70 bg-background font-medium text-foreground hover:border-border hover:bg-foreground/[0.04] disabled:opacity-60",
                        )}
                      >
                        {isBusy && <Spinner className="size-3" />}
                        <span>{PLATFORM_LABELS[platform]}</span>
                        {isCurrent && (
                          <span className="text-[10px] font-normal text-muted-foreground">
                            (now)
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Optional Video / Reel Script */}
              <section className="border-t border-border/60 pt-4">
                {showScriptByDefault ? (
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="media-video-script"
                      className="text-xs font-semibold text-foreground"
                    >
                      Video / Reel Script
                    </Label>
                    <Textarea
                      id="media-video-script"
                      rows={4}
                      value={formState.videoScript}
                      maxLength={2500}
                      placeholder="Hook (0–3s), main point, and closing call to action…"
                      onChange={(e) =>
                        onUpdatePost({ videoScript: e.target.value })
                      }
                      className="min-h-[96px] resize-y rounded-xl border-border/80 bg-background text-xs leading-relaxed focus-visible:border-primary/60"
                    />
                  </div>
                ) : (
                  <details
                    open={
                      formState.videoScript.trim().length > 0 ? true : undefined
                    }
                    className="group rounded-xl border border-border/60 bg-background/60"
                  >
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground">
                      <span>Video / Reel Script (optional)</span>
                      <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" />
                    </summary>
                    <div className="px-3 pb-3">
                      <Textarea
                        id="media-video-script"
                        rows={4}
                        value={formState.videoScript}
                        maxLength={2500}
                        placeholder="Hook (0–3s), main point, and closing call to action…"
                        onChange={(e) =>
                          onUpdatePost({ videoScript: e.target.value })
                        }
                        className="min-h-[92px] resize-y rounded-xl border-border/80 bg-background text-xs leading-relaxed focus-visible:border-primary/60"
                      />
                    </div>
                  </details>
                )}
              </section>

              {/* Campaign Tag */}
              <section className="space-y-1.5 border-t border-border/60 pt-4">
                <Label
                  htmlFor="media-campaign-select"
                  className="text-xs font-semibold text-foreground"
                >
                  Campaign Tag
                </Label>
                <Select
                  value={formState.campaignId ?? NO_CAMPAIGN_VALUE}
                  onValueChange={(value) =>
                    onUpdatePost({
                      campaignId:
                        value === NO_CAMPAIGN_VALUE ? undefined : value,
                    })
                  }
                >
                  <SelectTrigger
                    id="media-campaign-select"
                    className="h-9 w-full rounded-xl border-border/80 bg-background text-xs"
                  >
                    <SelectValue placeholder="No campaign" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_CAMPAIGN_VALUE}>
                      No campaign
                    </SelectItem>
                    {campaigns.map((campaign) => (
                      <SelectItem key={campaign.id} value={campaign.id}>
                        {campaign.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </section>

              {/* Scheduling lives in Posting Calendar */}
              <section className="border-t border-border/60 pt-4">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Ready to pick a posting date and time? Click{" "}
                  <span className="font-medium text-foreground">Schedule</span>{" "}
                  in the top bar to send this artwork to{" "}
                  <span className="font-medium text-foreground">
                    Posting Calendar Inbox
                  </span>
                  .
                </p>
              </section>

              {/* Compact Export & Reuse Row */}
              {hasExportOrReuse && (
                <section className="space-y-2 border-t border-border/60 pt-4">
                  <h3 className="text-xs font-semibold text-foreground">
                    Export &amp; Reuse
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {onExportCurrentSlide && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={formState.slides.length === 0}
                        onClick={onExportCurrentSlide}
                        className="h-8 flex-1 cursor-pointer gap-1.5 rounded-lg text-xs whitespace-nowrap"
                      >
                        <Download className="size-3.5" />
                        <span>Export PNG</span>
                      </Button>
                    )}
                    {onExportAllSlides && formState.slides.length > 1 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={onExportAllSlides}
                        className="h-8 flex-1 cursor-pointer gap-1.5 rounded-lg text-xs whitespace-nowrap"
                      >
                        <Download className="size-3.5" />
                        <span>Export all slides</span>
                      </Button>
                    )}
                    {onSaveAsTemplate && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={onSaveAsTemplate}
                        className="h-8 w-full cursor-pointer gap-1.5 rounded-lg text-xs"
                      >
                        <BookmarkPlus className="size-3.5" />
                        <span>Save as Brand Template</span>
                      </Button>
                    )}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      </div>
    </Wrapper>
  );
}
