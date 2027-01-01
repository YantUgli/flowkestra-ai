import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  generateDefaultElementsForSlide,
  type SocialCanvasElement,
} from "../social-canvas-types.ts";
import {
  renderSlideToPngDataUrl,
  type EditableSocialSlide,
  type SocialAspectRatio,
  type SocialFormat,
  type SocialLayoutStyle,
  type SocialPlatform,
  type SocialStatus,
} from "../social-templates.ts";

export type MediaStudioView = "home" | "studio";
export type MediaEditorMode = "simple" | "finetune";
export type MediaInspectorTab = "slide" | "look" | "caption";

export type MediaBrandIdentity = {
  businessName: string;
  handle: string;
  accentColor: string;
  logoUrl: string;
  tagline: string;
};

export type MediaPostFormState = {
  title: string;
  platform: SocialPlatform;
  format: SocialFormat;
  status: SocialStatus;
  scheduledAt: string;
  campaignId?: string;
  templateId: string;
  customTemplateId?: string;
  styleRefId?: string;
  caption: string;
  hashtagsText: string;
  videoScript: string;
  brandHandle: string;
  aspectRatio: SocialAspectRatio;
  carouselFlow: boolean;
  slides: EditableSocialSlide[];
};

export type MediaMoodPreset = {
  id: string;
  label: string;
  subtitle: string;
  backgroundColor: string;
  textColor: string;
  accentColor: string;
  altBackgroundColor: string;
  altTextColor: string;
};

export type MediaLayoutArchetype = {
  id: SocialLayoutStyle;
  label: string;
  description: string;
};

export type MediaQuickStart = {
  id: string;
  label: string;
  description: string;
  platform: SocialPlatform;
  format: SocialFormat;
  aspectRatio: SocialAspectRatio;
  slideCount: number;
  defaultLayout: SocialLayoutStyle;
  samplePrompt: string;
};

export const CLICKABLE_CARD_CLASSES =
  "cursor-pointer rounded-xl border border-border/70 bg-card transition-colors hover:border-border hover:bg-foreground/[0.03] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

export const CALM_PILL_TAB_BASE =
  "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs transition-colors";
export const CALM_PILL_TAB_ACTIVE =
  "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]";
export const CALM_PILL_TAB_INACTIVE =
  "font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground";

export const PLATFORM_DEFAULT_RATIO: Record<SocialPlatform, SocialAspectRatio> = {
  instagram: "4:5",
  tiktok: "9:16",
  facebook: "1:1",
  linkedin: "4:5",
};

export const PLATFORM_LABELS: Record<SocialPlatform, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  facebook: "Facebook",
  linkedin: "LinkedIn",
};

export const MEDIA_STATUS_LABELS: Record<SocialStatus, string> = {
  idea: "Idea",
  draft: "Draft",
  needs_review: "Needs Review",
  approved: "Approved",
  scheduled: "Scheduled",
  failed: "Failed",
  published: "Published",
};

export const MEDIA_BEST_TIMES: Record<SocialPlatform, string[]> = {
  instagram: ["09:00", "12:00", "19:00"],
  tiktok: ["11:00", "18:00", "21:00"],
  linkedin: ["08:30", "12:00", "17:00"],
  facebook: ["09:00", "13:00", "19:00"],
};

export const MEDIA_LAYOUT_ARCHETYPES: MediaLayoutArchetype[] = [
  {
    id: "editorial_split",
    label: "Editorial Split",
    description: "Clean top-to-bottom rhythm with accent rule",
  },
  {
    id: "bold_center",
    label: "Bold Center",
    description: "High-impact statement hook or cover",
  },
  {
    id: "luxury_frame",
    label: "Framed Card",
    description: "Polished hairline frame with breathing room",
  },
  {
    id: "stat_hero",
    label: "Big Stat",
    description: "Oversized number or proof point",
  },
  {
    id: "quote_card",
    label: "Quote",
    description: "Founder note, insight, or testimonial",
  },
  {
    id: "checklist_card",
    label: "Checklist",
    description: "Scannable steps or practical takeaways",
  },
];

export const MEDIA_QUICK_STARTS: MediaQuickStart[] = [
  {
    id: "single_post",
    label: "Single Post",
    description: "One sharp visual & caption for Instagram or Facebook.",
    platform: "instagram",
    format: "single",
    aspectRatio: "4:5",
    slideCount: 1,
    defaultLayout: "editorial_split",
    samplePrompt: "Highlight our signature offer and invite people to book a quick chat.",
  },
  {
    id: "carousel",
    label: "Swipe Carousel",
    description: "4-slide story flow designed to earn saves and shares.",
    platform: "instagram",
    format: "carousel",
    aspectRatio: "4:5",
    slideCount: 4,
    defaultLayout: "bold_center",
    samplePrompt: "Share 3 practical mistakes our customers make and how to fix each one.",
  },
  {
    id: "story_reel",
    label: "Story / Reel Cover",
    description: "Tall 9:16 cover built to stop the scroll on mobile.",
    platform: "tiktok",
    format: "reel_cover",
    aspectRatio: "9:16",
    slideCount: 1,
    defaultLayout: "bold_center",
    samplePrompt: "A bold 3-second hook cover explaining our newest tip.",
  },
  {
    id: "linkedin",
    label: "LinkedIn Post",
    description: "Clear 3-slide insight deck built for B2B authority.",
    platform: "linkedin",
    format: "carousel",
    aspectRatio: "4:5",
    slideCount: 3,
    defaultLayout: "luxury_frame",
    samplePrompt: "Explain one lesson we learned helping clients save time this month.",
  },
];

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export function normalizeHex(raw: string | undefined, fallback = "#2563eb"): string {
  const clean = (raw ?? "").trim();
  return HEX_RE.test(clean) ? clean.toLowerCase() : fallback;
}

function relativeLuminance(hex: string): number {
  const clean = normalizeHex(hex, "#111827").slice(1);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const r = toLinear(parseInt(clean.slice(0, 2), 16));
  const g = toLinear(parseInt(clean.slice(2, 4), 16));
  const b = toLinear(parseInt(clean.slice(4, 6), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/** Guarantees readable dark or crisp light text on any solid background. */
export function getReadableTextColor(backgroundHex: string): string {
  const darkInk = "#0f172a";
  const lightInk = "#f8fafc";
  return getContrastRatio(backgroundHex, lightInk) >=
    getContrastRatio(backgroundHex, darkInk)
    ? lightInk
    : darkInk;
}

/** Keeps user-picked text legible if a background swap destroys contrast (< 4.2:1). */
export function ensureReadableTextColor(
  backgroundHex: string,
  candidateTextHex: string,
): string {
  const safeBg = normalizeHex(backgroundHex, "#ffffff");
  const safeText = normalizeHex(candidateTextHex, "#0f172a");
  if (getContrastRatio(safeBg, safeText) >= 4.2) return safeText;
  return getReadableTextColor(safeBg);
}

export function deriveBrandHandle(
  businessName?: string,
  website?: string,
): string {
  if (website) {
    const cleaned = website
      .replace(/^https?:\/\//i, "")
      .replace(/^www\./i, "")
      .split("/")[0]
      ?.split(".")[0]
      ?.replace(/[^a-zA-Z0-9_]/g, "")
      .toLowerCase();
    if (cleaned && cleaned.length >= 2) return `@${cleaned}`;
  }
  const slug = (businessName ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 22);
  return slug.length >= 2 ? `@${slug}` : "@yourbrand";
}

export function buildBrandMoods(accentRaw?: string): MediaMoodPreset[] {
  const accent = normalizeHex(accentRaw, "#2563eb");
  const onAccent = getReadableTextColor(accent);
  return [
    {
      id: "brand_clean",
      label: "Brand Clean",
      subtitle: "Crisp light canvas",
      backgroundColor: "#ffffff",
      textColor: "#0f172a",
      accentColor: accent,
      altBackgroundColor: "#f1f5f9",
      altTextColor: "#0f172a",
    },
    {
      id: "brand_dark",
      label: "Brand Dark",
      subtitle: "High-contrast slate",
      backgroundColor: "#0f172a",
      textColor: "#f8fafc",
      accentColor: accent,
      altBackgroundColor: "#1e293b",
      altTextColor: "#f8fafc",
    },
    {
      id: "warm_editorial",
      label: "Warm Cream",
      subtitle: "Soft editorial paper",
      backgroundColor: "#faf7f2",
      textColor: "#1c1917",
      accentColor: accent,
      altBackgroundColor: "#f2ece1",
      altTextColor: "#1c1917",
    },
    {
      id: "pure_brand",
      label: "Pure Brand",
      subtitle: "Full brand statement",
      backgroundColor: accent,
      textColor: onAccent,
      accentColor: onAccent === "#f8fafc" ? "#ffffff" : "#0f172a",
      altBackgroundColor: "#ffffff",
      altTextColor: "#0f172a",
    },
  ];
}

export function makeSlideId(prefix = "slide"): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function buildCleanSlide({
  eyebrow = "KEY INSIGHT",
  headline = "Write one clear idea that stops the scroll",
  body = "Keep it concise — one strong thought per slide reads effortlessly on mobile.",
  cta = "Save this for later",
  layout = "editorial_split",
  mood,
  brandHandle = "@yourbrand",
}: {
  eyebrow?: string;
  headline?: string;
  body?: string;
  cta?: string;
  layout?: SocialLayoutStyle;
  mood: MediaMoodPreset;
  brandHandle?: string;
}): EditableSocialSlide {
  const seed: EditableSocialSlide = {
    id: makeSlideId(),
    eyebrow,
    headline,
    body,
    cta,
    backgroundColor: mood.backgroundColor,
    textColor: ensureReadableTextColor(mood.backgroundColor, mood.textColor),
    accentColor: mood.accentColor,
    layout,
    overlayOpacity: 0.48,
  };
  return {
    ...seed,
    elements: generateDefaultElementsForSlide(seed, brandHandle),
  };
}

export function buildBlankPostState({
  quickStart,
  brand,
  scheduledDateKey,
  mood,
}: {
  quickStart: MediaQuickStart;
  brand: MediaBrandIdentity;
  scheduledDateKey?: string;
  mood?: MediaMoodPreset;
}): MediaPostFormState {
  const activeMood = mood ?? buildBrandMoods(brand.accentColor)[0]!;
  const slides: EditableSocialSlide[] =
    quickStart.slideCount > 1
      ? Array.from({ length: quickStart.slideCount }, (_, idx) => {
          const isCover = idx === 0;
          const isEnd = idx === quickStart.slideCount - 1;
          return buildCleanSlide({
            eyebrow: isCover
              ? "START HERE"
              : isEnd
                ? "NEXT STEP"
                : `POINT 0${idx}`,
            headline: isCover
              ? "Your clear, scroll-stopping headline"
              : isEnd
                ? "Ready to take the next step?"
                : `Key takeaway #${idx}`,
            body: isCover
              ? "Swipe through to see the simple breakdown →"
              : isEnd
                ? "Send us a message or save this post for later."
                : "Share one practical point in 1–2 short lines.",
            cta: isEnd ? "Message us" : isCover ? "Swipe →" : "",
            layout: isCover
              ? quickStart.defaultLayout
              : isEnd
                ? "bold_center"
                : "editorial_split",
            mood: activeMood,
            brandHandle: brand.handle,
          });
        })
      : [
          buildCleanSlide({
            eyebrow: brand.businessName ? brand.businessName.toUpperCase() : "FEATURED",
            headline: "One clear message your audience cares about",
            body: "Click directly on the slide or edit the boxes on the right — zero design skills required.",
            cta: "Learn more",
            layout: quickStart.defaultLayout,
            mood: activeMood,
            brandHandle: brand.handle,
          }),
        ];

  const hasFlow = slides.length > 1;
  return {
    title: `New ${quickStart.label}`,
    platform: quickStart.platform,
    format: quickStart.format,
    status: scheduledDateKey ? "scheduled" : "draft",
    scheduledAt: scheduledDateKey ? `${scheduledDateKey}T09:00` : "",
    templateId: `archetype:${quickStart.defaultLayout}`,
    caption: "",
    hashtagsText: "",
    videoScript: "",
    brandHandle: brand.handle,
    aspectRatio: quickStart.aspectRatio,
    carouselFlow: hasFlow,
    slides: hasFlow ? applyCarouselFlow(slides, activeMood, brand.handle) : slides,
  };
}

/**
 * Re-anchors slide text & shapes cleanly when switching aspect ratios
 * so headlines, eyebrows, and handles never stretch or overlap awkwardly.
 */
export function applySmartResize(
  slides: EditableSocialSlide[],
  brandHandle: string,
): EditableSocialSlide[] {
  return slides.map((slide) => ({
    ...slide,
    elements: generateDefaultElementsForSlide(slide, brandHandle),
  }));
}

/**
 * Applies a cohesive cover → airy body → bold CTA visual progression
 * across multi-slide carousels so slides feel designed as one story.
 */
export function applyCarouselFlow(
  slides: EditableSocialSlide[],
  mood: MediaMoodPreset,
  brandHandle: string,
): EditableSocialSlide[] {
  if (slides.length <= 1) return slides;
  return slides.map((slide, idx) => {
    const isCover = idx === 0;
    const isEnd = idx === slides.length - 1;
    const bg = isCover
      ? mood.backgroundColor
      : isEnd
        ? mood.accentColor
        : idx % 2 === 1
          ? mood.altBackgroundColor
          : mood.backgroundColor;
    const text = isEnd
      ? getReadableTextColor(mood.accentColor)
      : ensureReadableTextColor(
          bg,
          idx % 2 === 1 ? mood.altTextColor : mood.textColor,
        );
    const accent = isEnd
      ? text === "#f8fafc"
        ? "#ffffff"
        : "#0f172a"
      : mood.accentColor;

    const updated: EditableSocialSlide = {
      ...slide,
      backgroundColor: bg,
      textColor: text,
      accentColor: accent,
    };
    return {
      ...updated,
      elements: generateDefaultElementsForSlide(updated, brandHandle),
    };
  });
}

export function serializeElementsForMutation(
  els: SocialCanvasElement[] | undefined,
) {
  return els?.map((el) => ({
    id: el.id,
    kind: el.kind,
    ...(el.role ? { role: el.role } : {}),
    x: el.x,
    y: el.y,
    width: el.width,
    height: el.height,
    ...(el.rotation !== undefined ? { rotation: el.rotation } : {}),
    ...(el.opacity !== undefined ? { opacity: el.opacity } : {}),
    ...(el.locked !== undefined ? { locked: el.locked } : {}),
    ...(el.text !== undefined ? { text: el.text } : {}),
    ...(el.fontFamily ? { fontFamily: el.fontFamily } : {}),
    ...(el.fontSize !== undefined ? { fontSize: el.fontSize } : {}),
    ...(el.fontWeight ? { fontWeight: el.fontWeight } : {}),
    ...(el.fontStyle ? { fontStyle: el.fontStyle } : {}),
    ...(el.textDecoration ? { textDecoration: el.textDecoration } : {}),
    ...(el.uppercase !== undefined ? { uppercase: el.uppercase } : {}),
    ...(el.textAlign ? { textAlign: el.textAlign } : {}),
    ...(el.color ? { color: el.color } : {}),
    ...(el.backgroundColor ? { backgroundColor: el.backgroundColor } : {}),
    ...(el.borderColor ? { borderColor: el.borderColor } : {}),
    ...(el.borderRadius !== undefined ? { borderRadius: el.borderRadius } : {}),
    ...(el.shapeType ? { shapeType: el.shapeType } : {}),
    ...(el.imageStorageId
      ? { imageStorageId: el.imageStorageId as Id<"_storage"> }
      : {}),
  }));
}

export function slugifyFilename(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "media-post"
  );
}

export async function downloadSlidesBatchPng(
  slides: EditableSocialSlide[],
  options: {
    aspectRatio: SocialAspectRatio;
    title: string;
    brandHandle?: string;
    onlyIndex?: number;
  },
): Promise<number> {
  const indices =
    options.onlyIndex !== undefined
      ? [options.onlyIndex]
      : slides.map((_, idx) => idx);
  const baseName = slugifyFilename(options.title);
  let exported = 0;

  for (const idx of indices) {
    const slide = slides[idx];
    if (!slide) continue;
    const dataUrl = await renderSlideToPngDataUrl(slide, {
      aspectRatio: options.aspectRatio,
      brandHandle: options.brandHandle,
      slideIndex: idx,
      totalSlides: slides.length,
    });
    const link = document.createElement("a");
    link.href = dataUrl;
    const num = String(idx + 1).padStart(2, "0");
    link.download =
      slides.length === 1 ? `${baseName}.png` : `${baseName}-slide-${num}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    exported += 1;
    if (indices.length > 1) {
      await new Promise((resolve) => window.setTimeout(resolve, 180));
    }
  }
  return exported;
}
