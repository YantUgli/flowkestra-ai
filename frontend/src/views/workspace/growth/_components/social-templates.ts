import {
  CANVAS_DIMENSIONS,
  type SocialCanvasElement,
} from "./social-canvas-types.ts";

export type SocialPlatform = "instagram" | "tiktok" | "facebook" | "linkedin";
export type SocialFormat = "single" | "carousel" | "reel_cover" | "story";
export type SocialStatus =
  | "idea"
  | "draft"
  | "needs_review"
  | "approved"
  | "scheduled"
  | "failed"
  | "published";
export type SocialAspectRatio = "1:1" | "4:5" | "9:16" | "16:9";

export type SocialLayoutStyle =
  | "editorial_split"
  | "bold_center"
  | "luxury_frame"
  | "stat_hero"
  | "quote_card"
  | "checklist_card"
  | "photo_overlay"
  | "minimal_top";

export type SocialTemplateCategory =
  | "Promo & Offer"
  | "Educational Carousel"
  | "Quote & Thought Leadership"
  | "Product Showcase"
  | "Social Proof & Stats"
  | "TikTok & Reels Cover";

export type BuiltInSocialTemplate = {
  id: string;
  name: string;
  category: SocialTemplateCategory;
  vibe: string;
  layout: SocialLayoutStyle;
  aspectRatio: SocialAspectRatio;
  backgroundColor: string;
  textColor: string;
  accentColor: string;
  sampleEyebrow: string;
  sampleHeadline: string;
  sampleBody: string;
  sampleCta: string;
};

export type EditableSocialSlide = {
  id: string;
  eyebrow: string;
  headline: string;
  body: string;
  cta: string;
  imageStorageId?: string;
  imageUrl?: string | null;
  backgroundColor: string;
  textColor: string;
  accentColor: string;
  layout: string;
  overlayOpacity?: number;
  elements?: SocialCanvasElement[];
};

export const SOCIAL_TEMPLATE_CATEGORIES: SocialTemplateCategory[] = [
  "Promo & Offer",
  "Educational Carousel",
  "Quote & Thought Leadership",
  "Product Showcase",
  "Social Proof & Stats",
  "TikTok & Reels Cover",
];

export const BUILT_IN_SOCIAL_TEMPLATES: BuiltInSocialTemplate[] = [
  // 1. Promo & Offer (4)
  {
    id: "tpl_01",
    name: "Midnight Flash Offer",
    category: "Promo & Offer",
    vibe: "Luxury Dark",
    layout: "luxury_frame",
    aspectRatio: "4:5",
    backgroundColor: "#0f172a",
    textColor: "#ffffff",
    accentColor: "#10b981",
    sampleEyebrow: "LIMITED TIME OFFER",
    sampleHeadline: "Unlock 30% Off Your Annual Plan",
    sampleBody: "Save more and launch your entire growth workflow before Friday midnight.",
    sampleCta: "Claim Offer Now",
  },
  {
    id: "tpl_02",
    name: "Amber Energy Drop",
    category: "Promo & Offer",
    vibe: "Bold Promo",
    layout: "bold_center",
    aspectRatio: "1:1",
    backgroundColor: "#18181b",
    textColor: "#fafafa",
    accentColor: "#f59e0b",
    sampleEyebrow: "WEEKEND SPECIAL",
    sampleHeadline: "Buy 1 Get 1 Free Bundle",
    sampleBody: "Available exclusively for subscribers who book before Sunday.",
    sampleCta: "Grab Bundle",
  },
  {
    id: "tpl_03",
    name: "Clean SaaS Launch",
    category: "Promo & Offer",
    vibe: "Clean Corporate",
    layout: "editorial_split",
    aspectRatio: "4:5",
    backgroundColor: "#f8fafc",
    textColor: "#0f172a",
    accentColor: "#2563eb",
    sampleEyebrow: "EARLY ACCESS",
    sampleHeadline: "Try Our 2027 Studio Free for 14 Days",
    sampleBody: "No setup fees. Ready in 5 minutes with guided onboarding.",
    sampleCta: "Start Free Trial",
  },
  {
    id: "tpl_04",
    name: "Warm Boutique Sale",
    category: "Promo & Offer",
    vibe: "Warm Lifestyle",
    layout: "minimal_top",
    aspectRatio: "4:5",
    backgroundColor: "#faf6f0",
    textColor: "#1c1917",
    accentColor: "#c2410c",
    sampleEyebrow: "SEASONAL EDIT",
    sampleHeadline: "25% Off Signature Packages",
    sampleBody: "Curated essentials designed for discerning customers.",
    sampleCta: "Shop Collection",
  },

  // 2. Educational Carousel (4)
  {
    id: "tpl_05",
    name: "5-Step Framework Slide",
    category: "Educational Carousel",
    vibe: "Minimal Editorial",
    layout: "checklist_card",
    aspectRatio: "4:5",
    backgroundColor: "#ffffff",
    textColor: "#111827",
    accentColor: "#16a34a",
    sampleEyebrow: "STEP 01 · PLAYBOOK",
    sampleHeadline: "Stop Guessing Your Weekly Content",
    sampleBody: "Anchor every campaign around one clear customer pain point and one measurable CTA.",
    sampleCta: "Swipe for Step 2 ->",
  },
  {
    id: "tpl_06",
    name: "Cobalt Authority Deck",
    category: "Educational Carousel",
    vibe: "Clean Corporate",
    layout: "editorial_split",
    aspectRatio: "4:5",
    backgroundColor: "#0b192f",
    textColor: "#f8fafc",
    accentColor: "#38bdf8",
    sampleEyebrow: "B2B GROWTH GUIDE",
    sampleHeadline: "3 Funnel Leaks Costing You Demos",
    sampleBody: "Fix slow follow-ups, vague CTAs, and unsegmented leads in one afternoon.",
    sampleCta: "Read Breakdown",
  },
  {
    id: "tpl_07",
    name: "Sage Playbook Card",
    category: "Educational Carousel",
    vibe: "Warm Lifestyle",
    layout: "minimal_top",
    aspectRatio: "4:5",
    backgroundColor: "#ecfdf5",
    textColor: "#064e3b",
    accentColor: "#059669",
    sampleEyebrow: "HOW-TO CHECKLIST",
    sampleHeadline: "Audit Your Landing Page in 60s",
    sampleBody: "Check headline clarity, social proof above the fold, and WhatsApp click speed.",
    sampleCta: "Save Checklist",
  },
  {
    id: "tpl_08",
    name: "Creator Notes Linen",
    category: "Educational Carousel",
    vibe: "Minimal Editorial",
    layout: "checklist_card",
    aspectRatio: "1:1",
    backgroundColor: "#f5f5f4",
    textColor: "#1c1917",
    accentColor: "#7c3aed",
    sampleEyebrow: "SAVE THIS POST",
    sampleHeadline: "How High-Converting Brands Write Hooks",
    sampleBody: "Lead with an unexpected result, name the specific audience, then tease the payoff.",
    sampleCta: "Swipe ->",
  },

  // 3. Quote & Thought Leadership (4)
  {
    id: "tpl_09",
    name: "Founder Serif Quote",
    category: "Quote & Thought Leadership",
    vibe: "Minimal Editorial",
    layout: "quote_card",
    aspectRatio: "1:1",
    backgroundColor: "#faf6f0",
    textColor: "#18181b",
    accentColor: "#0d9488",
    sampleEyebrow: "FOUNDER NOTE",
    sampleHeadline: "Clarity converts faster than cleverness.",
    sampleBody: "When customers understand what you solve in 3 seconds, your ads get cheaper overnight.",
    sampleCta: "@yourbrand",
  },
  {
    id: "tpl_10",
    name: "Noir Manifesto Quote",
    category: "Quote & Thought Leadership",
    vibe: "Luxury Dark",
    layout: "quote_card",
    aspectRatio: "4:5",
    backgroundColor: "#09090b",
    textColor: "#fafafa",
    accentColor: "#a855f7",
    sampleEyebrow: "INDUSTRY TRUTH",
    sampleHeadline: "Great service is your loudest marketing channel.",
    sampleBody: "Every fast reply builds word-of-mouth your competitors cannot outbid.",
    sampleCta: "Share Thoughts",
  },
  {
    id: "tpl_11",
    name: "LinkedIn Insight Slate",
    category: "Quote & Thought Leadership",
    vibe: "Clean Corporate",
    layout: "luxury_frame",
    aspectRatio: "16:9",
    backgroundColor: "#1e293b",
    textColor: "#f8fafc",
    accentColor: "#38bdf8",
    sampleEyebrow: "EXECUTIVE TAKE",
    sampleHeadline: "Speed-to-Lead Beats Ad Spend Every Time",
    sampleBody: "Replying within 5 minutes increases conversion odds dramatically across B2B & B2C.",
    sampleCta: "Read Full Post",
  },
  {
    id: "tpl_12",
    name: "Rosy Community Note",
    category: "Quote & Thought Leadership",
    vibe: "Warm Lifestyle",
    layout: "bold_center",
    aspectRatio: "1:1",
    backgroundColor: "#fff1f2",
    textColor: "#4c0519",
    accentColor: "#e11d48",
    sampleEyebrow: "DAILY REMINDER",
    sampleHeadline: "Build for Real People, Not Algorithms",
    sampleBody: "Teach something genuinely useful today and watch the right audience stick around.",
    sampleCta: "Tag a Teammate",
  },

  // 4. Product Showcase (4)
  {
    id: "tpl_13",
    name: "Glass Overlay Hero",
    category: "Product Showcase",
    vibe: "Luxury Dark",
    layout: "photo_overlay",
    aspectRatio: "4:5",
    backgroundColor: "#111827",
    textColor: "#ffffff",
    accentColor: "#22c55e",
    sampleEyebrow: "NEW ARRIVAL",
    sampleHeadline: "Designed to Simplify Your Entire Day",
    sampleBody: "Upload a product photo or generate one with AI for an instant hero card.",
    sampleCta: "Order Now",
  },
  {
    id: "tpl_14",
    name: "Studio White Showcase",
    category: "Product Showcase",
    vibe: "Minimal Editorial",
    layout: "editorial_split",
    aspectRatio: "1:1",
    backgroundColor: "#ffffff",
    textColor: "#0f172a",
    accentColor: "#0f172a",
    sampleEyebrow: "FEATURE SPOTLIGHT",
    sampleHeadline: "Meet Our Bestselling Signature Kit",
    sampleBody: "Crafted with premium materials and backed by a 100% satisfaction guarantee.",
    sampleCta: "See Details",
  },
  {
    id: "tpl_15",
    name: "Coral Retail Pop",
    category: "Product Showcase",
    vibe: "Bold Promo",
    layout: "photo_overlay",
    aspectRatio: "4:5",
    backgroundColor: "#1f2937",
    textColor: "#ffffff",
    accentColor: "#fb7185",
    sampleEyebrow: "BACK IN STOCK",
    sampleHeadline: "The Waitlist Favorite Returns",
    sampleBody: "Limited first-batch quantities available this week only.",
    sampleCta: "Message to Order",
  },
  {
    id: "tpl_16",
    name: "Olive Craft Spotlight",
    category: "Product Showcase",
    vibe: "Warm Lifestyle",
    layout: "luxury_frame",
    aspectRatio: "1:1",
    backgroundColor: "#1a2e05",
    textColor: "#ecfccb",
    accentColor: "#84cc16",
    sampleEyebrow: "HANDCRAFTED QUALITY",
    sampleHeadline: "Naturally Better Performance",
    sampleBody: "Ethically sourced ingredients designed for everyday consistency.",
    sampleCta: "Explore Lineup",
  },

  // 5. Social Proof & Stats (4)
  {
    id: "tpl_17",
    name: "Metric Hero 3.4x",
    category: "Social Proof & Stats",
    vibe: "Clean Corporate",
    layout: "stat_hero",
    aspectRatio: "1:1",
    backgroundColor: "#0f172a",
    textColor: "#ffffff",
    accentColor: "#10b981",
    sampleEyebrow: "CLIENT CASE STUDY",
    sampleHeadline: "3.4x More Qualified Leads in 60 Days",
    sampleBody: "How a local service team turned website clicks into booked appointments.",
    sampleCta: "Read Case Study",
  },
  {
    id: "tpl_18",
    name: "5-Star Customer Love",
    category: "Social Proof & Stats",
    vibe: "Warm Lifestyle",
    layout: "quote_card",
    aspectRatio: "4:5",
    backgroundColor: "#fefce8",
    textColor: "#422006",
    accentColor: "#ca8a04",
    sampleEyebrow: "★★★★★ VERIFIED REVIEW",
    sampleHeadline: "“Best decision we made this year.”",
    sampleBody: "Our team saved 12 hours a week and closed twice as many inquiries.",
    sampleCta: "See More Reviews",
  },
  {
    id: "tpl_19",
    name: "ROI Impact Banner",
    category: "Social Proof & Stats",
    vibe: "Bold Promo",
    layout: "stat_hero",
    aspectRatio: "16:9",
    backgroundColor: "#1e1b4b",
    textColor: "#eef2ff",
    accentColor: "#818cf8",
    sampleEyebrow: "2027 BENCHMARK REPORT",
    sampleHeadline: "92% Faster Lead Response Time",
    sampleBody: "Automated routing + AI pre-qualification keeps every prospect warm.",
    sampleCta: "Download Summary",
  },
  {
    id: "tpl_20",
    name: "Crisp Proof Checklist",
    category: "Social Proof & Stats",
    vibe: "Minimal Editorial",
    layout: "checklist_card",
    aspectRatio: "4:5",
    backgroundColor: "#f8fafc",
    textColor: "#0f172a",
    accentColor: "#0284c7",
    sampleEyebrow: "REAL RESULTS",
    sampleHeadline: "What Changed After Switching",
    sampleBody: "Consistent daily social presence, instant inquiry replies, and higher close rates.",
    sampleCta: "Ask Us How",
  },

  // 6. TikTok & Reels Cover (4)
  {
    id: "tpl_21",
    name: "Vertical Viral Hook",
    category: "TikTok & Reels Cover",
    vibe: "Bold Promo",
    layout: "photo_overlay",
    aspectRatio: "9:16",
    backgroundColor: "#09090b",
    textColor: "#ffffff",
    accentColor: "#ec4899",
    sampleEyebrow: "WATCH BEFORE YOU BUY",
    sampleHeadline: "3 Things Nobody Tells You About Scaling",
    sampleBody: "Tap to watch the full 30-second breakdown.",
    sampleCta: "Watch Reel ▶",
  },
  {
    id: "tpl_22",
    name: "Neon Creator Title",
    category: "TikTok & Reels Cover",
    vibe: "Luxury Dark",
    layout: "bold_center",
    aspectRatio: "9:16",
    backgroundColor: "#020617",
    textColor: "#f8fafc",
    accentColor: "#14b8a6",
    sampleEyebrow: "PART 01 · BEHIND THE SCENES",
    sampleHeadline: "How We Build Campaigns in 15 Minutes",
    sampleBody: "Full workflow + prompt secrets inside.",
    sampleCta: "Follow for Part 2",
  },
  {
    id: "tpl_23",
    name: "Warm Story Takeover",
    category: "TikTok & Reels Cover",
    vibe: "Warm Lifestyle",
    layout: "minimal_top",
    aspectRatio: "9:16",
    backgroundColor: "#faf6f0",
    textColor: "#1c1917",
    accentColor: "#ea580c",
    sampleEyebrow: "DAY IN THE LIFE",
    sampleHeadline: "Packing 40 Morning Orders With Us",
    sampleBody: "Swipe up or comment ORDER for today's menu.",
    sampleCta: "Tap to Watch",
  },
  {
    id: "tpl_24",
    name: "High-Contrast Reel Badge",
    category: "TikTok & Reels Cover",
    vibe: "Clean Corporate",
    layout: "luxury_frame",
    aspectRatio: "9:16",
    backgroundColor: "#172554",
    textColor: "#ffffff",
    accentColor: "#facc15",
    sampleEyebrow: "QUICK TUTORIAL",
    sampleHeadline: "Steal This 3-Line Sales Script",
    sampleBody: "Save this video for your next client call.",
    sampleCta: "Watch Now",
  },
];

export const ASPECT_RATIO_DIMENSIONS: Record<
  SocialAspectRatio,
  { width: number; height: number; label: string }
> = {
  "1:1": { ...CANVAS_DIMENSIONS["1:1"], label: "Square (1:1)" },
  "4:5": { ...CANVAS_DIMENSIONS["4:5"], label: "Portrait (4:5)" },
  "9:16": { ...CANVAS_DIMENSIONS["9:16"], label: "Vertical Reel/TikTok (9:16)" },
  "16:9": { ...CANVAS_DIMENSIONS["16:9"], label: "Landscape LinkedIn/FB (16:9)" },
};

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function loadCorsImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

async function drawCanvasLayersToPng(
  ctx: CanvasRenderingContext2D,
  elements: SocialCanvasElement[],
  width: number,
  height: number,
) {
  const shortSide = Math.min(width, height);
  const scale = shortSide / 1080;

  for (const el of elements) {
    const x = (el.x / 100) * width;
    const y = (el.y / 100) * height;
    const w = (el.width / 100) * width;
    const h = (el.height / 100) * height;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const rotRad = ((el.rotation ?? 0) * Math.PI) / 180;

    ctx.save();
    ctx.globalAlpha = el.opacity ?? 1;
    if (rotRad !== 0) {
      ctx.translate(cx, cy);
      ctx.rotate(rotRad);
      ctx.translate(-cx, -cy);
    }

    if (el.kind === "shape") {
      const r = Math.min(w / 2, h / 2, (el.borderRadius ?? 0) * scale);
      if (el.shapeType === "circle") {
        ctx.beginPath();
        ctx.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2);
        if (el.backgroundColor && el.backgroundColor !== "transparent") {
          ctx.fillStyle = el.backgroundColor;
          ctx.fill();
        }
        if (el.borderColor) {
          ctx.strokeStyle = el.borderColor;
          ctx.lineWidth = Math.max(2, 4 * scale);
          ctx.stroke();
        }
      } else if (el.shapeType === "line") {
        ctx.fillStyle = el.backgroundColor || el.borderColor || "#ffffff";
        ctx.fillRect(x, cy - Math.max(2, 3 * scale), w, Math.max(4, 6 * scale));
      } else {
        drawRoundedRect(ctx, x, y, w, h, r);
        if (el.backgroundColor && el.backgroundColor !== "transparent") {
          ctx.fillStyle = el.backgroundColor;
          ctx.fill();
        }
        if (el.borderColor) {
          ctx.strokeStyle = el.borderColor;
          ctx.lineWidth = Math.max(2, 4 * scale);
          ctx.stroke();
        }
      }
      ctx.restore();
      continue;
    }

    if (el.kind === "image" && el.imageUrl) {
      const img = await loadCorsImage(el.imageUrl);
      if (img) {
        const r = Math.min(w / 2, h / 2, (el.borderRadius ?? 0) * scale);
        drawRoundedRect(ctx, x, y, w, h, r);
        ctx.clip();
        const imgScale = Math.max(w / img.width, h / img.height);
        const dw = img.width * imgScale;
        const dh = img.height * imgScale;
        ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
      }
      ctx.restore();
      continue;
    }

    if (el.kind === "pill") {
      const pillRadius = Math.min(w / 2, h / 2, (el.borderRadius ?? 999) * scale);
      if (el.backgroundColor && el.backgroundColor !== "transparent") {
        ctx.fillStyle = el.backgroundColor;
        drawRoundedRect(ctx, x, y, w, h, pillRadius);
        ctx.fill();
      }
      const rawText = (el.text ?? "").trim();
      if (rawText) {
        const display = el.uppercase ? rawText.toUpperCase() : rawText;
        const fSize = Math.round((el.fontSize ?? 24) * scale);
        const fStyle = el.fontStyle === "italic" ? "italic" : "normal";
        const fWeight = el.fontWeight || "700";
        const fFamily = `"${el.fontFamily || "Poppins"}", Inter, system-ui, sans-serif`;
        ctx.font = `${fStyle} ${fWeight} ${fSize}px ${fFamily}`;
        ctx.fillStyle = el.color || "#ffffff";
        ctx.textAlign = el.textAlign || "center";
        ctx.textBaseline = "middle";
        const anchorX =
          ctx.textAlign === "left"
            ? x + 20 * scale
            : ctx.textAlign === "right"
              ? x + w - 20 * scale
              : cx;
        ctx.fillText(display, anchorX, cy, Math.max(40, w - 24 * scale));
      }
      ctx.restore();
      continue;
    }

    if (el.kind === "text") {
      const rawText = (el.text ?? "").trim();
      if (rawText) {
        const display = el.uppercase ? rawText.toUpperCase() : rawText;
        const fSize = Math.round((el.fontSize ?? 48) * scale);
        const fStyle = el.fontStyle === "italic" ? "italic" : "normal";
        const fWeight = el.fontWeight || "700";
        const fFamily = `"${el.fontFamily || "Poppins"}", Inter, system-ui, sans-serif`;
        ctx.font = `${fStyle} ${fWeight} ${fSize}px ${fFamily}`;
        ctx.fillStyle = el.color || "#ffffff";
        const align = el.textAlign || "left";
        ctx.textAlign = align;
        ctx.textBaseline = "top";
        const paragraphs = display.split("\n");
        const lines: string[] = [];
        for (const p of paragraphs) {
          const wrapped = wrapCanvasText(ctx, p, Math.max(40, w));
          lines.push(...(wrapped.length ? wrapped : [""]));
        }
        const lineHeight = Math.round(fSize * 1.2);
        const anchorX = align === "center" ? cx : align === "right" ? x + w : x;
        let lineY = y;
        for (const line of lines) {
          if (lineY > y + h + lineHeight * 0.5) break;
          ctx.fillText(line, anchorX, lineY);
          if (el.textDecoration === "underline") {
            const metrics = ctx.measureText(line);
            const ux =
              align === "center"
                ? anchorX - metrics.width / 2
                : align === "right"
                  ? anchorX - metrics.width
                  : anchorX;
            ctx.fillRect(ux, lineY + fSize * 1.04, metrics.width, Math.max(2, fSize * 0.06));
          }
          lineY += lineHeight;
        }
      }
      ctx.restore();
      continue;
    }

    ctx.restore();
  }
}

export async function renderSlideToPngDataUrl(
  slide: EditableSocialSlide,
  options: {
    aspectRatio: SocialAspectRatio;
    brandHandle?: string;
    slideIndex?: number;
    totalSlides?: number;
  },
): Promise<string> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed cleanly if font readiness check is unavailable.
    }
  }
  const { width, height } =
    ASPECT_RATIO_DIMENSIONS[options.aspectRatio] ?? ASPECT_RATIO_DIMENSIONS["4:5"];
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable");

  // 1. Background Fill
  ctx.fillStyle = slide.backgroundColor || "#0f172a";
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative ambient glow
  const glow = ctx.createRadialGradient(
    width * 0.85,
    height * 0.15,
    width * 0.05,
    width * 0.85,
    height * 0.15,
    width * 0.75,
  );
  glow.addColorStop(0, `${slide.accentColor}40`);
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // 2. Optional Uploaded / AI Background Image + contrast scrim
  if (slide.imageUrl) {
    const img = await loadCorsImage(slide.imageUrl);
    if (img) {
      const scale = Math.max(width / img.width, height / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh);
      const overlayAlpha =
        typeof slide.overlayOpacity === "number" ? slide.overlayOpacity : 0.45;
      if (overlayAlpha > 0) {
        const scrim = ctx.createLinearGradient(0, 0, 0, height);
        scrim.addColorStop(0, `rgba(10, 15, 28, ${(overlayAlpha * 0.65).toFixed(2)})`);
        scrim.addColorStop(1, `rgba(10, 15, 28, ${Math.min(0.92, overlayAlpha * 1.4).toFixed(2)})`);
        ctx.fillStyle = scrim;
        ctx.fillRect(0, 0, width, height);
      }
    }
  }

  // 3. Render explicit Canva layers if defined
  if (slide.elements && slide.elements.length > 0) {
    await drawCanvasLayersToPng(ctx, slide.elements, width, height);
    return canvas.toDataURL("image/png");
  }

  const fgColor = slide.imageUrl ? "#ffffff" : slide.textColor || "#ffffff";
  const padX = Math.round(width * 0.09);
  const padY = Math.round(height * 0.09);
  const maxTextWidth = width - padX * 2;

  // Frame for luxury_frame
  if (slide.layout === "luxury_frame") {
    ctx.strokeStyle = `${slide.accentColor}88`;
    ctx.lineWidth = 4;
    drawRoundedRect(ctx, 36, 36, width - 72, height - 72, 28);
    ctx.stroke();
  }

  let cursorY = padY + 30;
  const centered =
    slide.layout === "bold_center" ||
    slide.layout === "stat_hero" ||
    slide.layout === "quote_card";

  // Eyebrow badge
  if (slide.eyebrow.trim()) {
    ctx.font = "700 26px system-ui, -apple-system, sans-serif";
    const textW = ctx.measureText(slide.eyebrow.toUpperCase()).width;
    const pillW = Math.min(maxTextWidth, textW + 44);
    const pillX = centered ? (width - pillW) / 2 : padX;
    ctx.fillStyle = `${slide.accentColor}2e`;
    drawRoundedRect(ctx, pillX, cursorY, pillW, 50, 25);
    ctx.fill();
    ctx.fillStyle = slide.imageUrl ? "#ffffff" : slide.accentColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(slide.eyebrow.toUpperCase(), pillX + pillW / 2, cursorY + 26);
    cursorY += 105;
  } else {
    cursorY += 40;
  }

  // Headline
  const headlineSize =
    slide.layout === "stat_hero"
      ? Math.round(width * 0.075)
      : Math.round(width * 0.068);
  ctx.font = `800 ${headlineSize}px system-ui, -apple-system, sans-serif`;
  ctx.fillStyle = fgColor;
  ctx.textAlign = centered ? "center" : "left";
  ctx.textBaseline = "top";
  const headlineLines = wrapCanvasText(
    ctx,
    slide.headline || "Social Headline",
    maxTextWidth,
  ).slice(0, 5);
  const headlineLineHeight = Math.round(headlineSize * 1.18);
  const textAnchorX = centered ? width / 2 : padX;

  for (const line of headlineLines) {
    ctx.fillText(line, textAnchorX, cursorY);
    cursorY += headlineLineHeight;
  }
  cursorY += 36;

  // Body
  if (slide.body.trim()) {
    const bodySize = Math.round(width * 0.033);
    ctx.font = `500 ${bodySize}px system-ui, -apple-system, sans-serif`;
    ctx.fillStyle = slide.imageUrl ? "rgba(255,255,255,0.88)" : fgColor;
    ctx.globalAlpha = slide.imageUrl ? 1 : 0.84;
    const bodyLines = wrapCanvasText(ctx, slide.body, maxTextWidth).slice(0, 6);
    for (const line of bodyLines) {
      ctx.fillText(line, textAnchorX, cursorY);
      cursorY += Math.round(bodySize * 1.42);
    }
    ctx.globalAlpha = 1;
    cursorY += 44;
  }

  // Bottom row: CTA button + Brand handle / Slide counter
  const footerY = height - padY - 76;
  if (slide.cta.trim()) {
    ctx.font = "700 28px system-ui, -apple-system, sans-serif";
    const ctaW = Math.min(maxTextWidth, ctx.measureText(slide.cta).width + 72);
    const ctaX = centered ? (width - ctaW) / 2 : padX;
    ctx.fillStyle = slide.accentColor;
    drawRoundedRect(ctx, ctaX, Math.max(cursorY, footerY - 88), ctaW, 68, 34);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      slide.cta,
      ctaX + ctaW / 2,
      Math.max(cursorY, footerY - 88) + 35,
    );
  }

  // Handle + Carousel indicator at very bottom
  ctx.font = "600 24px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = fgColor;
  ctx.globalAlpha = 0.65;
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  if (options.brandHandle?.trim()) {
    ctx.fillText(options.brandHandle.trim(), padX, height - 48);
  }
  if (
    options.totalSlides &&
    options.totalSlides > 1 &&
    options.slideIndex !== undefined
  ) {
    ctx.textAlign = "right";
    ctx.fillText(
      `${options.slideIndex + 1} / ${options.totalSlides}`,
      width - padX,
      height - 48,
    );
  }
  ctx.globalAlpha = 1;

  return canvas.toDataURL("image/png");
}
