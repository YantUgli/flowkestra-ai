import type { Id } from "@/convex/_generated/dataModel.d.ts";
import type { SocialAspectRatio, SocialLayoutStyle } from "./social-templates.ts";

export type SocialCanvasElementKind = "text" | "pill" | "shape" | "image";

export type SocialCanvasRole =
  | "eyebrow"
  | "headline"
  | "body"
  | "cta"
  | "handle"
  | "custom";

export type SocialCanvasShapeType = "rect" | "circle" | "line";

export type SocialCanvasElement = {
  id: string;
  kind: SocialCanvasElementKind;
  role?: SocialCanvasRole;
  /** Position & size as percentage (0-100) of artboard dimensions. */
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  opacity?: number;
  locked?: boolean;
  text?: string;
  /** CSS font family name (e.g. "Poppins", "Playfair Display"). */
  fontFamily?: string;
  /** Design-space font size relative to 1080px short edge. */
  fontSize?: number;
  fontWeight?: string;
  fontStyle?: string;
  textDecoration?: string;
  uppercase?: boolean;
  textAlign?: "left" | "center" | "right";
  color?: string;
  backgroundColor?: string;
  borderColor?: string;
  /** Corner radius in 1080px design pixels. */
  borderRadius?: number;
  shapeType?: SocialCanvasShapeType;
  imageStorageId?: Id<"_storage"> | string;
  imageUrl?: string | null;
};

export const CANVAS_DIMENSIONS: Record<
  SocialAspectRatio,
  { width: number; height: number }
> = {
  "1:1": { width: 1080, height: 1080 },
  "4:5": { width: 1080, height: 1350 },
  "9:16": { width: 1080, height: 1920 },
  "16:9": { width: 1920, height: 1080 },
};

export const CANVA_FONT_OPTIONS: Array<{
  label: string;
  family: string;
  category: "Sans" | "Display" | "Serif";
}> = [
  { label: "Poppins", family: "Poppins", category: "Sans" },
  { label: "Plus Jakarta Sans", family: "Plus Jakarta Sans", category: "Sans" },
  { label: "Montserrat", family: "Montserrat", category: "Sans" },
  { label: "Inter", family: "Inter", category: "Sans" },
  { label: "DM Sans", family: "DM Sans", category: "Sans" },
  { label: "Space Grotesk", family: "Space Grotesk", category: "Display" },
  { label: "Bebas Neue", family: "Bebas Neue", category: "Display" },
  { label: "Oswald", family: "Oswald", category: "Display" },
  { label: "Playfair Display", family: "Playfair Display", category: "Serif" },
  { label: "Merriweather", family: "Merriweather", category: "Serif" },
];

export type SlideElementSeedInput = {
  id: string;
  eyebrow: string;
  headline: string;
  body: string;
  cta: string;
  imageUrl?: string | null;
  backgroundColor: string;
  textColor: string;
  accentColor: string;
  layout: string;
};

/**
 * Generates editable Canva layers from a slide's layout style, copy, colors, and brand handle.
 * Used when picking any of the 24 templates or initializing a fresh slide.
 */
export function generateDefaultElementsForSlide(
  slide: SlideElementSeedInput,
  brandHandle = "@yourbrand",
): SocialCanvasElement[] {
  const layout = (slide.layout || "editorial_split") as SocialLayoutStyle;
  const centered =
    layout === "bold_center" || layout === "stat_hero" || layout === "quote_card";
  const minimalTop = layout === "minimal_top";
  const hasBg = Boolean(slide.imageUrl);
  const fgColor = hasBg ? "#ffffff" : slide.textColor || "#ffffff";
  const accent = slide.accentColor || "#16a34a";

  const align: "left" | "center" = centered ? "center" : "left";
  const xStart = centered ? 10 : 8;
  const contentWidth = centered ? 80 : 84;
  const uid = slide.id.replace(/[^a-zA-Z0-9_-]/g, "") || "s1";

  const headlineFont =
    layout === "quote_card" || layout === "luxury_frame"
      ? "Playfair Display"
      : layout === "stat_hero" || layout === "bold_center"
        ? "Montserrat"
        : "Poppins";

  const elements: SocialCanvasElement[] = [];

  if (layout === "luxury_frame") {
    elements.push({
      id: `${uid}_frame`,
      kind: "shape",
      role: "custom",
      shapeType: "rect",
      x: 4,
      y: 3.5,
      width: 92,
      height: 93,
      rotation: 0,
      opacity: 0.75,
      backgroundColor: "transparent",
      borderColor: accent,
      borderRadius: 24,
    });
  }

  let cursorY = minimalTop ? 10 : centered ? 16 : 18;

  if (slide.eyebrow.trim()) {
    elements.push({
      id: `${uid}_eyebrow`,
      kind: "pill",
      role: "eyebrow",
      x: centered ? 26 : xStart,
      y: cursorY,
      width: centered ? 48 : 42,
      height: 6,
      rotation: 0,
      opacity: 1,
      text: slide.eyebrow.trim(),
      fontFamily: "Plus Jakarta Sans",
      fontSize: 22,
      fontWeight: "700",
      uppercase: true,
      textAlign: "center",
      color: hasBg ? "#ffffff" : accent,
      backgroundColor: hasBg ? "#1e293b" : `${accent}26`,
      borderRadius: 999,
    });
    cursorY += 10;
  }

  elements.push({
    id: `${uid}_headline`,
    kind: "text",
    role: "headline",
    x: xStart,
    y: cursorY,
    width: contentWidth,
    height: layout === "stat_hero" ? 26 : 24,
    rotation: 0,
    opacity: 1,
    text: slide.headline.trim() || "Your Headline Goes Here",
    fontFamily: headlineFont,
    fontSize: layout === "stat_hero" ? 84 : 68,
    fontWeight: "800",
    textAlign: align,
    color: fgColor,
  });
  cursorY += layout === "stat_hero" ? 28 : 26;

  if (slide.body.trim()) {
    elements.push({
      id: `${uid}_body`,
      kind: "text",
      role: "body",
      x: xStart,
      y: cursorY,
      width: contentWidth,
      height: 18,
      rotation: 0,
      opacity: 0.9,
      text: slide.body.trim(),
      fontFamily: "Inter",
      fontSize: 32,
      fontWeight: "500",
      textAlign: align,
      color: fgColor,
    });
    cursorY += 21;
  }

  if (slide.cta.trim()) {
    elements.push({
      id: `${uid}_cta`,
      kind: "pill",
      role: "cta",
      x: centered ? 24 : xStart,
      y: Math.min(76, Math.max(cursorY + 2, 66)),
      width: centered ? 52 : 46,
      height: 8.5,
      rotation: 0,
      opacity: 1,
      text: slide.cta.trim(),
      fontFamily: "Poppins",
      fontSize: 28,
      fontWeight: "700",
      textAlign: "center",
      color: "#ffffff",
      backgroundColor: accent,
      borderRadius: 999,
    });
  }

  if (brandHandle.trim()) {
    elements.push({
      id: `${uid}_handle`,
      kind: "text",
      role: "handle",
      x: 8,
      y: 90,
      width: 50,
      height: 5.5,
      rotation: 0,
      opacity: 0.72,
      text: brandHandle.trim(),
      fontFamily: "Inter",
      fontSize: 24,
      fontWeight: "600",
      textAlign: "left",
      color: fgColor,
    });
  }

  return elements;
}

/**
 * Updates only the requested role fields inside existing Canva layers while preserving
 * all human-moved coordinates, sizes, rotations, fonts, and custom logos/shapes.
 */
export function syncAiSlideFieldsIntoElements(
  existingElements: SocialCanvasElement[] | undefined,
  updates: {
    eyebrow?: string;
    headline?: string;
    body?: string;
    cta?: string;
    brandHandle?: string;
    textColor?: string;
    accentColor?: string;
    hasImageBg?: boolean;
  },
  fallbackSeed: SlideElementSeedInput,
): SocialCanvasElement[] {
  const base =
    existingElements && existingElements.length > 0
      ? existingElements
      : generateDefaultElementsForSlide(fallbackSeed, updates.brandHandle);

  const hasRole = new Set(base.map((el) => el.role).filter(Boolean));
  const next: SocialCanvasElement[] = base.map((el) => {
    if (
      el.role === "eyebrow" &&
      (updates.eyebrow !== undefined || updates.hasImageBg)
    ) {
      return {
        ...el,
        ...(updates.eyebrow !== undefined ? { text: updates.eyebrow } : {}),
        ...(updates.hasImageBg
          ? { color: "#ffffff", backgroundColor: "rgba(15,23,42,0.68)" }
          : updates.accentColor
            ? {
                color: updates.accentColor,
                backgroundColor: `${updates.accentColor}26`,
              }
            : {}),
      };
    }
    if (el.role === "headline" && updates.headline !== undefined) {
      return {
        ...el,
        text: updates.headline,
        ...(updates.hasImageBg
          ? { color: "#ffffff" }
          : updates.textColor
            ? { color: updates.textColor }
            : {}),
      };
    }
    if (el.role === "body" && updates.body !== undefined) {
      return {
        ...el,
        text: updates.body,
        ...(updates.hasImageBg
          ? { color: "#ffffff" }
          : updates.textColor
            ? { color: updates.textColor }
            : {}),
      };
    }
    if (el.role === "cta" && updates.cta !== undefined) {
      return {
        ...el,
        text: updates.cta,
        ...(updates.accentColor ? { backgroundColor: updates.accentColor } : {}),
      };
    }
    if (el.role === "handle" && updates.brandHandle !== undefined) {
      return { ...el, text: updates.brandHandle };
    }
    // When only adding an image background, ensure white legible default text for role layers
    if (
      updates.hasImageBg &&
      (el.role === "headline" || el.role === "body" || el.role === "handle")
    ) {
      return { ...el, color: "#ffffff" };
    }
    if (updates.accentColor && el.role === "cta") {
      return { ...el, backgroundColor: updates.accentColor };
    }
    if (
      updates.textColor &&
      !updates.hasImageBg &&
      (el.role === "headline" || el.role === "body" || el.role === "handle")
    ) {
      return { ...el, color: updates.textColor };
    }
    return el;
  });

  // Append newly introduced roles cleanly if a slide did not previously have them
  const defaults = generateDefaultElementsForSlide(fallbackSeed, updates.brandHandle);
  const roleValues: Array<[SocialCanvasRole, string | undefined]> = [
    ["eyebrow", updates.eyebrow],
    ["headline", updates.headline],
    ["body", updates.body],
    ["cta", updates.cta],
  ];
  for (const [role, val] of roleValues) {
    if (val && val.trim() && !hasRole.has(role)) {
      const seedEl = defaults.find((d) => d.role === role);
      if (seedEl) next.push(seedEl);
    }
  }

  return next;
}
