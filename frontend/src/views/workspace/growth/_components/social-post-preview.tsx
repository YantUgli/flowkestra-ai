/* eslint-disable react-refresh/only-export-components */
import { useEffect, useRef, useState } from "react";
import {
  Bookmark,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Globe,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Music2,
  Repeat2,
  Send,
  Share2,
  ThumbsUp,
} from "lucide-react";
import { cn } from "@/lib/utils.ts";
import type {
  EditableSocialSlide,
  SocialAspectRatio,
  SocialPlatform,
} from "./social-templates.ts";

import type { SocialCanvasElement } from "./social-canvas-types.ts";

const ASPECT_CLASS_MAP: Record<SocialAspectRatio, string> = {
  "1:1": "aspect-square",
  "4:5": "aspect-[4/5]",
  "9:16": "aspect-[9/16]",
  "16:9": "aspect-video",
};

export function renderCanvaLayerContent(
  el: SocialCanvasElement,
  fontScale: number,
) {
  if (el.kind === "shape") {
    if (el.shapeType === "line") {
      return (
        <div className="flex size-full items-center">
          <div
            className="w-full rounded-full"
            style={{
              height: `${Math.max(2, 5 * fontScale)}px`,
              backgroundColor: el.backgroundColor || el.borderColor || "#ffffff",
            }}
          />
        </div>
      );
    }
    return (
      <div
        className="size-full"
        style={{
          backgroundColor: el.backgroundColor || "transparent",
          border: el.borderColor
            ? `${Math.max(1, 3 * fontScale)}px solid ${el.borderColor}`
            : undefined,
          borderRadius:
            el.shapeType === "circle"
              ? "9999px"
              : `${(el.borderRadius ?? 0) * fontScale}px`,
        }}
      />
    );
  }

  if (el.kind === "image") {
    return el.imageUrl ? (
      <img
        src={el.imageUrl}
        alt={el.text || "Canvas graphic"}
        draggable={false}
        className="size-full object-cover"
        style={{
          borderRadius: `${(el.borderRadius ?? 0) * fontScale}px`,
        }}
      />
    ) : (
      <div
        className="flex size-full items-center justify-center border border-dashed border-white/40 bg-white/10 text-[10px] text-white/70"
        style={{ borderRadius: `${(el.borderRadius ?? 0) * fontScale}px` }}
      >
        Image
      </div>
    );
  }

  if (el.kind === "pill") {
    const fSize = Math.max(6, (el.fontSize ?? 24) * fontScale);
    const padX = Math.max(4, 10 * fontScale);
    return (
      <div
        className="flex size-full items-center justify-center text-center leading-tight"
        style={{
          backgroundColor: el.backgroundColor || "#16a34a",
          borderRadius: `${(el.borderRadius ?? 999) * fontScale}px`,
          paddingInline: `${padX}px`,
          color: el.color || "#ffffff",
          fontFamily: `"${el.fontFamily || "Poppins"}", Inter, system-ui, sans-serif`,
          fontSize: `${fSize}px`,
          fontWeight: el.fontWeight || "700",
          fontStyle: el.fontStyle || "normal",
          textDecoration: el.textDecoration || "none",
          textTransform: el.uppercase ? "uppercase" : "none",
          textAlign: el.textAlign || "center",
        }}
      >
        <span className="w-full break-words text-center leading-tight">
          {el.text ?? ""}
        </span>
      </div>
    );
  }

  const fSize = Math.max(7, (el.fontSize ?? 48) * fontScale);
  return (
    <div
      className="size-full overflow-hidden break-words whitespace-pre-wrap"
      style={{
        color: el.color || "#ffffff",
        fontFamily: `"${el.fontFamily || "Poppins"}", Inter, system-ui, sans-serif`,
        fontSize: `${fSize}px`,
        fontWeight: el.fontWeight || "700",
        fontStyle: el.fontStyle || "normal",
        textDecoration: el.textDecoration || "none",
        textTransform: el.uppercase ? "uppercase" : "none",
        textAlign: el.textAlign || "left",
        lineHeight: 1.18,
      }}
    >
      {el.text ?? ""}
    </div>
  );
}

export function SocialSlideCanvas({
  slide,
  aspectRatio,
  brandHandle,
  slideIndex,
  totalSlides,
  compact = false,
  hideFooter = false,
  className,
}: {
  slide: EditableSocialSlide;
  aspectRatio: SocialAspectRatio;
  brandHandle?: string;
  slideIndex?: number;
  totalSlides?: number;
  compact?: boolean;
  hideFooter?: boolean;
  className?: string;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [boxSize, setBoxSize] = useState({ w: compact ? 140 : 340, h: compact ? 175 : 425 });

  useEffect(() => {
    const el = hostRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setBoxSize({ w: rect.width, h: rect.height });
      }
    };
    update();
    const obs = new ResizeObserver(update);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const hasElements = Boolean(slide.elements && slide.elements.length > 0);
  const shortSide = Math.min(boxSize.w, boxSize.h);
  const fontScale = Math.max(0.08, shortSide / 1080);
  const overlayAlpha =
    typeof slide.overlayOpacity === "number" ? slide.overlayOpacity : 0.45;

  const centered =
    slide.layout === "bold_center" ||
    slide.layout === "stat_hero" ||
    slide.layout === "quote_card";
  const hasBgImage = Boolean(slide.imageUrl);
  const fgColor = hasBgImage ? "#ffffff" : slide.textColor;

  return (
    <div
      ref={hostRef}
      className={cn(
        "relative flex w-full flex-col justify-between overflow-hidden rounded-xl border select-none",
        ASPECT_CLASS_MAP[aspectRatio] ?? "aspect-[4/5]",
        !hasElements && (compact ? "p-3" : "px-8 py-5"),
        className,
      )}
      style={{
        backgroundColor: slide.backgroundColor,
        color: fgColor,
      }}
    >
      {/* Background Photo / Uploaded Template / AI Visual */}
      {slide.imageUrl && (
        <>
          <img
            src={slide.imageUrl}
            alt={slide.headline || "Slide background"}
            className="absolute inset-0 size-full object-cover"
          />
          {overlayAlpha > 0 && (
            <div
              aria-hidden="true"
              className="absolute inset-0"
              style={{
                background: `linear-gradient(180deg, rgba(10,15,28,${(overlayAlpha * 0.65).toFixed(2)}) 0%, rgba(10,15,28,${Math.min(0.92, overlayAlpha * 1.4).toFixed(2)}) 100%)`,
              }}
            />
          )}
        </>
      )}

      {/* Subtle Ambient Accent Glow */}
      {!hasBgImage && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -right-12 size-44 rounded-full blur-2xl opacity-30"
          style={{ backgroundColor: slide.accentColor }}
        />
      )}

      {hasElements ? (
        <>
          {slide.elements!.map((el) => (
            <div
              key={el.id}
              className="pointer-events-none absolute"
              style={{
                left: `${el.x}%`,
                top: `${el.y}%`,
                width: `${el.width}%`,
                height: `${el.height}%`,
                opacity: el.opacity ?? 1,
                transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
              }}
            >
              {renderCanvaLayerContent(el, fontScale)}
            </div>
          ))}
          {!compact && !hideFooter && totalSlides && totalSlides > 1 && slideIndex !== undefined && (
            <span className="pointer-events-none absolute right-3 bottom-3 z-20 rounded-full bg-black/35 px-2 py-0.5 text-[9px] font-medium text-white backdrop-blur-xs">
              {slideIndex + 1} / {totalSlides}
            </span>
          )}
        </>
      ) : (
        <>

      {/* Decorative Luxury Frame */}
      {slide.layout === "luxury_frame" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2.5 rounded-lg border"
          style={{ borderColor: `${slide.accentColor}80` }}
        />
      )}

      {/* Content Slot */}
      <div
        className={cn(
          "relative z-10 flex flex-1 flex-col",
          slide.layout === "minimal_top" ? "justify-start pt-1" : "justify-center",
          centered ? "items-center text-center" : "items-start text-left",
          compact ? "gap-1.5" : "gap-3",
        )}
      >
        {slide.layout === "quote_card" && !compact && (
          <span
            className="font-serif text-4xl leading-none opacity-65"
            style={{ color: hasBgImage ? "#ffffff" : slide.accentColor }}
          >
            &ldquo;
          </span>
        )}

        {slide.eyebrow.trim() && (
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full font-bold tracking-wider uppercase",
              compact ? "px-2 py-0.5 text-[8px]" : "px-2.5 py-1 text-[10px]",
            )}
            style={{
              backgroundColor: hasBgImage
                ? "rgba(15,23,42,0.68)"
                : `${slide.accentColor}22`,
              color: hasBgImage ? "#ffffff" : slide.accentColor,
            }}
          >
            {slide.layout === "checklist_card" && (
              <CheckSquare className={compact ? "size-2.5" : "size-3"} />
            )}
            {slide.eyebrow}
          </span>
        )}

        <h3
          className={cn(
            "font-extrabold leading-tight tracking-tight",
            compact
              ? "line-clamp-3 text-xs"
              : slide.layout === "stat_hero"
                ? "text-2xl sm:text-[26px]"
                : "text-xl sm:text-[22px]",
          )}
        >
          {slide.headline || "Your Headline Goes Here"}
        </h3>

        {slide.body.trim() && (
          <p
            className={cn(
              "leading-relaxed opacity-85",
              compact ? "line-clamp-2 text-[9px]" : "line-clamp-4 text-xs",
            )}
          >
            {slide.body}
          </p>
        )}

        {slide.cta.trim() && !compact && (
          <span
            className="mt-1 inline-flex items-center rounded-full px-3.5 py-1.5 text-[11px] font-bold text-white shadow-xs"
            style={{ backgroundColor: slide.accentColor }}
          >
            {slide.cta}
          </span>
        )}
      </div>

      {/* Footer Watermark & Slide Counter */}
      {!compact && !hideFooter && (
        <div className="relative z-10 flex items-center justify-between gap-2 pt-2 text-[10px] font-medium opacity-70">
          <span className="truncate">{brandHandle?.trim() || "@yourbrand"}</span>
          {totalSlides && totalSlides > 1 && slideIndex !== undefined && (
            <span className="rounded-full bg-black/25 px-2 py-0.5 text-[9px] text-white backdrop-blur-xs">
              {slideIndex + 1} / {totalSlides}
            </span>
          )}
        </div>
      )}
        </>
      )}
    </div>
  );
}

export function SocialPlatformPreview({
  platform,
  aspectRatio,
  slides,
  caption,
  hashtags,
  brandHandle,
  activeSlideIndex,
  onSelectSlide,
}: {
  platform: SocialPlatform;
  aspectRatio: SocialAspectRatio;
  slides: EditableSocialSlide[];
  caption: string;
  hashtags: string[];
  brandHandle: string;
  activeSlideIndex: number;
  onSelectSlide: (idx: number) => void;
}) {
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const safeSlideIndex = Math.min(activeSlideIndex, Math.max(0, slides.length - 1));
  const currentSlide = slides[safeSlideIndex];
  const handle = brandHandle.trim() || "@yourbrand";
  const displayName = handle.replace(/^@/, "") || "YourBrand";
  const hashtagText = hashtags.map((h) => `#${h.replace(/^#+/, "")}`).join(" ");
  const fullCaption = [caption.trim(), hashtagText].filter(Boolean).join("\n\n");

  if (!currentSlide) return null;

  if (platform === "tiktok") {
    return (
      <div className="mx-auto w-full max-w-[300px] overflow-hidden rounded-[26px] border-4 border-zinc-800 bg-black text-white shadow-xl">
        <div className="relative">
          <SocialSlideCanvas
            slide={currentSlide}
            aspectRatio="9:16"
            brandHandle={handle}
            slideIndex={safeSlideIndex}
            totalSlides={slides.length}
            hideFooter
            className="rounded-none border-0"
          />

          {/* TikTok Overlay Action Stack */}
          <div className="pointer-events-none absolute right-2.5 bottom-20 z-20 flex flex-col items-center gap-3 text-white">
            <div className="flex flex-col items-center gap-0.5">
              <div className="flex size-8 items-center justify-center rounded-full bg-black/40">
                <Heart className="size-4 fill-white" />
              </div>
              <span className="text-[9px] font-semibold">1.2k</span>
            </div>
            <div className="flex flex-col items-center gap-0.5">
              <div className="flex size-8 items-center justify-center rounded-full bg-black/40">
                <MessageCircle className="size-4" />
              </div>
              <span className="text-[9px] font-semibold">84</span>
            </div>
            <div className="flex flex-col items-center gap-0.5">
              <div className="flex size-8 items-center justify-center rounded-full bg-black/40">
                <Bookmark className="size-4" />
              </div>
              <span className="text-[9px] font-semibold">310</span>
            </div>
            <div className="flex size-8 items-center justify-center rounded-full bg-black/40">
              <Share2 className="size-4" />
            </div>
          </div>

          {/* TikTok Bottom Caption Strip */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/90 via-black/55 to-transparent p-3 pt-6">
            <p className="text-xs font-bold">{handle}</p>
            <p className="mt-0.5 line-clamp-2 text-[11px] text-white/90">
              {fullCaption || "Add your TikTok caption..."}
            </p>
            <div className="mt-1.5 flex items-center gap-1 text-[10px] text-white/80">
              <Music2 className="size-3" />
              <span>Original sound · {displayName}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[356px] overflow-hidden rounded-2xl border bg-card text-foreground shadow-lg">
      {/* Platform Header */}
      <div className="flex items-center justify-between gap-2 border-b px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
            style={{ backgroundColor: currentSlide.accentColor }}
          >
            {displayName.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold leading-tight">
              {displayName}
            </p>
            <p className="flex items-center gap-1 truncate text-[10px] text-muted-foreground">
              {platform === "linkedin" ? (
                <span>B2B Insights · 1h</span>
              ) : platform === "facebook" ? (
                <>
                  <span>Just now ·</span>
                  <Globe className="size-2.5" />
                </>
              ) : (
                <span>{handle}</span>
              )}
            </p>
          </div>
        </div>
        <MoreHorizontal className="size-4 shrink-0 text-muted-foreground" />
      </div>

      {/* LinkedIn / Facebook place copy above visual */}
      {(platform === "linkedin" || platform === "facebook") && (
        <div className="px-3.5 py-2.5 text-xs leading-relaxed">
          <p className={cn("whitespace-pre-wrap break-words", !captionExpanded && "line-clamp-3")}>
            {fullCaption || "Write your post caption on the left..."}
          </p>
          {fullCaption.length > 130 && (
            <button
              type="button"
              onClick={() => setCaptionExpanded((v) => !v)}
              className="mt-0.5 cursor-pointer text-[11px] font-medium text-muted-foreground hover:underline"
            >
              {captionExpanded ? "Show less" : "...see more"}
            </button>
          )}
        </div>
      )}

      {/* Slide Visual + Carousel Controls */}
      <div className="relative bg-muted/20">
        <SocialSlideCanvas
          slide={currentSlide}
          aspectRatio={aspectRatio}
          brandHandle={handle}
          slideIndex={safeSlideIndex}
          totalSlides={slides.length}
          className="rounded-none border-x-0"
        />

        {slides.length > 1 && (
          <>
            {safeSlideIndex > 0 && (
              <button
                type="button"
                aria-label="Previous slide"
                onClick={() => onSelectSlide(safeSlideIndex - 1)}
                className="absolute top-1/2 left-1 z-20 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs hover:bg-black/75"
              >
                <ChevronLeft className="size-3.5" />
              </button>
            )}
            {safeSlideIndex < slides.length - 1 && (
              <button
                type="button"
                aria-label="Next slide"
                onClick={() => onSelectSlide(safeSlideIndex + 1)}
                className="absolute top-1/2 right-1 z-20 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs hover:bg-black/75"
              >
                <ChevronRight className="size-3.5" />
              </button>
            )}
          </>
        )}
      </div>

      {/* Platform Action Bar + Instagram Caption Below Visual */}
      <div className="space-y-2 px-3.5 py-2.5">
        {slides.length > 1 && (
          <div className="flex items-center justify-center gap-1">
            {slides.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Go to slide ${idx + 1}`}
                onClick={() => onSelectSlide(idx)}
                className={cn(
                  "h-1.5 cursor-pointer rounded-full transition-all",
                  idx === safeSlideIndex
                    ? "w-4 bg-primary"
                    : "w-1.5 bg-muted-foreground/35",
                )}
              />
            ))}
          </div>
        )}

        {platform === "instagram" ? (
          <>
            <div className="flex items-center justify-between text-foreground">
              <div className="flex items-center gap-3">
                <Heart className="size-4" />
                <MessageCircle className="size-4" />
                <Send className="size-4" />
              </div>
              <Bookmark className="size-4" />
            </div>
            <div className="text-xs leading-relaxed">
              <span className="mr-1.5 font-semibold">{displayName}</span>
              <span
                className={cn(
                  "whitespace-pre-wrap break-words",
                  !captionExpanded && "line-clamp-3",
                )}
              >
                {fullCaption || "Add your Instagram caption and hashtags..."}
              </span>
              {fullCaption.length > 120 && (
                <button
                  type="button"
                  onClick={() => setCaptionExpanded((v) => !v)}
                  className="ml-1 cursor-pointer text-[11px] text-muted-foreground hover:underline"
                >
                  {captionExpanded ? "less" : "more"}
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="flex items-center justify-around border-t pt-2 text-[11px] font-medium text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <ThumbsUp className="size-3.5" /> Like
            </span>
            <span className="inline-flex items-center gap-1">
              <MessageCircle className="size-3.5" /> Comment
            </span>
            <span className="inline-flex items-center gap-1">
              <Repeat2 className="size-3.5" /> Repost
            </span>
            <span className="inline-flex items-center gap-1">
              <Send className="size-3.5" /> Send
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
