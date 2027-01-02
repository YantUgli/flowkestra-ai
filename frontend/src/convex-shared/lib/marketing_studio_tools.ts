import type { ToolDefinition } from "./gateway";
import {
  sanitizeGoogleFonts,
  sanitizeLandingCss,
  sanitizeLandingHtml,
  sanitizeSafePublicUrl,
} from "./landing_html_sanitize";

export type SocialPatchPlatform = "instagram" | "tiktok" | "facebook" | "linkedin";
export type SocialPatchFormat = "single" | "carousel" | "reel_cover" | "story";
export type SocialPatchAspectRatio = "1:1" | "4:5" | "9:16" | "16:9";
export type SocialPatchStatus = "idea" | "draft" | "scheduled" | "published";
export type SocialPatchLayoutStyle =
  | "editorial_split"
  | "bold_center"
  | "luxury_frame"
  | "stat_hero"
  | "quote_card"
  | "checklist_card"
  | "photo_overlay"
  | "minimal_top";

export type SocialSlidePatchInput = {
  eyebrow?: string;
  headline?: string;
  body?: string;
  cta?: string;
  imageStorageId?: string;
  imageUrl?: string | null;
  backgroundColor?: string;
  textColor?: string;
  accentColor?: string;
  layout?: SocialPatchLayoutStyle;
};

export type SocialPostPatchPayload = {
  summary?: string;
  title?: string;
  platform?: SocialPatchPlatform;
  format?: SocialPatchFormat;
  aspectRatio?: SocialPatchAspectRatio;
  status?: SocialPatchStatus;
  scheduledAt?: string;
  brandHandle?: string;
  templateId?: string;
  caption?: string;
  hashtags?: string[];
  videoScript?: string;
  slides?: SocialSlidePatchInput[];
  updateActiveSlide?: SocialSlidePatchInput;
  saveDraft?: boolean;
};

export type WebsiteChatbotPatchPayload = {
  summary?: string;
  studioTab?: "setup" | "appearance" | "install";
  name?: string;
  slug?: string;
  status?: "active" | "paused";
  welcomeMessage?: string;
  proactiveGreeting?: string;
  proactiveDelaySeconds?: 0 | 3 | 8 | -1;
  starterPrompts?: string[];
  leadCaptureEnabled?: boolean;
  whatsappHandoffPhone?: string;
  design?: {
    avatarCharacter?: "nova" | "aria" | "koda" | "pulse" | "pixel" | "upload";
    avatarStorageId?: string;
    avatarPreviewUrl?: string | null;
    animateAvatar?: boolean;
    brandName?: string;
    subtitle?: string;
    accentColor?: string;
    surfaceTone?: "light" | "warm" | "dark";
    position?: "bottom_right" | "bottom_left";
    showOnlineDot?: boolean;
  };
  saveDraft?: boolean;
};

export type WhatsappLinkPatchPayload = {
  summary?: string;
  studioTab?: "links" | "widget" | "rotator";
  name?: string;
  slug?: string;
  mode?: "round_robin" | "random" | "sequential";
  status?: "active" | "paused";
  companyPhone?: string;
  messageTemplate?: string;
  widgetDesign?: {
    embedStyle?: "floating_bubble" | "inline_card";
    position?: "bottom_right" | "bottom_left";
    avatarType?: "preset" | "upload";
    avatarPreset?: "concierge" | "whatsapp" | "headset" | "sparkles";
    avatarStorageId?: string;
    avatarPreviewUrl?: string | null;
    brandName?: string;
    greetingTitle?: string;
    greetingMessage?: string;
    ctaLabel?: string;
    accentColor?: string;
    surfaceTone?: "light" | "dark" | "warm";
    showOnlineDot?: boolean;
    showOperatorAvatars?: boolean;
    bubbleLayout?: "single" | "team_stack";
    showRepLabels?: boolean;
    bubbleAnimation?: "none" | "pulse_ring" | "float" | "soft_glow";
    useCustomCode?: boolean;
    customBubbleHtml?: string;
    customHtml?: string;
    customCss?: string;
  };
  saveDraft?: boolean;
};

export type LandingSectionBlueprintKind =
  | "hero"
  | "services"
  | "proof"
  | "pricing"
  | "faq"
  | "contact";

export type LandingPageSectionPatchInput = {
  id?: string;
  name?: string;
  blueprint?: LandingSectionBlueprintKind;
  eyebrow?: string;
  headline?: string;
  subheadline?: string;
  body?: string;
  ctaLabel?: string;
  ctaHref?: string;
  backgroundColor?: string;
  backgroundGradient?: string;
  textColor?: string;
  accentColor?: string;
  backgroundImageStorageId?: string;
  backgroundImageUrl?: string | null;
  items?: Array<{ title: string; description: string; price?: string }>;
  faqItems?: Array<{ q: string; a: string }>;
  formSlug?: string;
  whatsappSlug?: string;
};

export type HtmlDomMutation = {
  selector: string;
  setText?: string;
  setHtml?: string;
  setAttrs?: Record<string, string>;
  removeAttrs?: string[];
  addClass?: string;
  removeClass?: string;
  setStyle?: Record<string, string>;
};

export type HtmlSectionLayoutOp = {
  sectionId: string;
  gridSelector?: string;
  columns?: "1" | "50-50" | "60-40" | "40-60" | "3-col";
  paddingY?: "compact" | "comfortable" | "spacious";
  gap?: "sm" | "md" | "lg";
  surface?: "inherit" | "elevated" | "muted" | "dark" | "accent";
  radius?: "sharp" | "rounded" | "soft";
};

export type LandingPagePatchPayload = {
  summary?: string;
  renderMode?: "html" | "canva";
  title?: string;
  slug?: string;
  seoTitle?: string;
  seoDescription?: string;
  accentColor?: string;
  showNavigation?: boolean;
  resizeInMobile?: boolean;
  floatingChatbotSlug?: string;
  floatingWhatsappSlug?: string;
  htmlContent?: string;
  cssContent?: string;
  cssAppend?: string;
  replaceFullCss?: boolean;
  googleFonts?: string[];
  referenceUrl?: string;
  referenceMode?: "style" | "clone";
  replaceSectionHtml?: {
    sectionId: string;
    html: string;
    cssAppend?: string;
  };
  appendSectionHtml?: {
    html: string;
    cssAppend?: string;
    afterSectionId?: string;
  };
  domMutations?: HtmlDomMutation[];
  sectionLayoutOps?: HtmlSectionLayoutOp[];
  generatedImage?: {
    storageId: string;
    url: string;
    title?: string;
  };
  sections?: LandingPageSectionPatchInput[];
  updateActiveSection?: LandingPageSectionPatchInput;
  saveDraft?: boolean;
};

const VALID_SOCIAL_PLATFORMS = new Set<SocialPatchPlatform>([
  "instagram",
  "tiktok",
  "facebook",
  "linkedin",
]);
const VALID_SOCIAL_FORMATS = new Set<SocialPatchFormat>([
  "single",
  "carousel",
  "reel_cover",
  "story",
]);
const VALID_SOCIAL_RATIOS = new Set<SocialPatchAspectRatio>(["1:1", "4:5", "9:16", "16:9"]);
const VALID_SOCIAL_STATUSES = new Set<SocialPatchStatus>([
  "idea",
  "draft",
  "scheduled",
  "published",
]);
const VALID_SOCIAL_LAYOUTS = new Set<SocialPatchLayoutStyle>([
  "editorial_split",
  "bold_center",
  "luxury_frame",
  "stat_hero",
  "quote_card",
  "checklist_card",
  "photo_overlay",
  "minimal_top",
]);

function strOrUndef(val: unknown, maxLen: number): string | undefined {
  if (typeof val !== "string") return undefined;
  return val.trim().slice(0, maxLen);
}

function nonEmptyStr(val: unknown, maxLen: number): string | undefined {
  const s = strOrUndef(val, maxLen);
  return s && s.length > 0 ? s : undefined;
}

function safeSlug(val: unknown): string | undefined {
  const raw = nonEmptyStr(val, 80);
  if (!raw) return undefined;
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned.length >= 2 ? cleaned : undefined;
}

function safeColor(val: unknown): string | undefined {
  const raw = nonEmptyStr(val, 24);
  if (!raw) return undefined;
  return /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(raw) ? raw : undefined;
}

function stripScriptTags(val: unknown, maxLen: number): string | undefined {
  const raw = strOrUndef(val, maxLen);
  if (raw === undefined) return undefined;
  return raw.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "").replace(/\bon\w+\s*=/gi, "");
}

function sanitizeSlideInput(raw: unknown): SocialSlidePatchInput | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const out: SocialSlidePatchInput = {};
  const eyebrow = strOrUndef(r.eyebrow, 80);
  const headline = strOrUndef(r.headline, 160);
  const body = strOrUndef(r.body, 500);
  const cta = strOrUndef(r.cta, 80);
  const backgroundColor = safeColor(r.backgroundColor);
  const textColor = safeColor(r.textColor);
  const accentColor = safeColor(r.accentColor);
  const rawLayout = nonEmptyStr(r.layout, 40) as SocialPatchLayoutStyle | undefined;

  if (eyebrow !== undefined) out.eyebrow = eyebrow;
  if (headline !== undefined) out.headline = headline;
  if (body !== undefined) out.body = body;
  if (cta !== undefined) out.cta = cta;
  if (backgroundColor) out.backgroundColor = backgroundColor;
  if (textColor) out.textColor = textColor;
  if (accentColor) out.accentColor = accentColor;
  if (rawLayout && VALID_SOCIAL_LAYOUTS.has(rawLayout)) out.layout = rawLayout;

  return Object.keys(out).length > 0 ? out : null;
}

/** Validates and sanitizes raw `design_social_post` tool arguments. */
export function sanitizeDesignSocialPostArgs(
  raw: Record<string, unknown>,
): SocialPostPatchPayload | null {
  const patch: SocialPostPatchPayload = {};
  const summary = nonEmptyStr(raw.summary, 240);
  if (summary) patch.summary = summary;

  const title = nonEmptyStr(raw.title, 140);
  if (title) patch.title = title;

  const platform = nonEmptyStr(raw.platform, 20) as SocialPatchPlatform | undefined;
  if (platform && VALID_SOCIAL_PLATFORMS.has(platform)) patch.platform = platform;

  const format = nonEmptyStr(raw.format, 20) as SocialPatchFormat | undefined;
  if (format && VALID_SOCIAL_FORMATS.has(format)) patch.format = format;

  const aspectRatio = nonEmptyStr(raw.aspectRatio, 10) as SocialPatchAspectRatio | undefined;
  if (aspectRatio && VALID_SOCIAL_RATIOS.has(aspectRatio)) patch.aspectRatio = aspectRatio;

  const status = nonEmptyStr(raw.status, 20) as SocialPatchStatus | undefined;
  if (status && VALID_SOCIAL_STATUSES.has(status)) patch.status = status;

  const scheduledAt = strOrUndef(raw.scheduledAt, 40);
  if (scheduledAt !== undefined) patch.scheduledAt = scheduledAt;

  const brandHandle = nonEmptyStr(raw.brandHandle, 60);
  if (brandHandle) patch.brandHandle = brandHandle;

  const templateId = nonEmptyStr(raw.templateId, 80);
  if (templateId) patch.templateId = templateId;

  const caption = strOrUndef(raw.caption, 2400);
  if (caption !== undefined) patch.caption = caption;

  const videoScript = strOrUndef(raw.videoScript, 2400);
  if (videoScript !== undefined) patch.videoScript = videoScript;

  if (Array.isArray(raw.hashtags)) {
    patch.hashtags = raw.hashtags
      .filter((h): h is string => typeof h === "string")
      .map((h) => h.trim().replace(/^#+/, "").slice(0, 40))
      .filter(Boolean)
      .slice(0, 20);
  } else if (typeof raw.hashtags === "string") {
    patch.hashtags = raw.hashtags
      .split(/[\s,]+/)
      .map((h) => h.trim().replace(/^#+/, "").slice(0, 40))
      .filter(Boolean)
      .slice(0, 20);
  }

  if (Array.isArray(raw.slides)) {
    const cleanSlides = raw.slides
      .map(sanitizeSlideInput)
      .filter((s): s is SocialSlidePatchInput => s !== null)
      .slice(0, 10);
    if (cleanSlides.length > 0) patch.slides = cleanSlides;
  }

  if (raw.updateActiveSlide) {
    const cleanActive = sanitizeSlideInput(raw.updateActiveSlide);
    if (cleanActive) patch.updateActiveSlide = cleanActive;
  }

  if (raw.saveDraft === true) patch.saveDraft = true;

  const meaningfulKeys = Object.keys(patch).filter((k) => k !== "summary");
  return meaningfulKeys.length > 0 ? patch : null;
}

/** Validates and sanitizes raw `design_website_chatbot` tool arguments. */
export function sanitizeDesignWebsiteChatbotArgs(
  raw: Record<string, unknown>,
): WebsiteChatbotPatchPayload | null {
  const patch: WebsiteChatbotPatchPayload = {};
  const summary = nonEmptyStr(raw.summary, 240);
  if (summary) patch.summary = summary;

  if (raw.studioTab === "setup" || raw.studioTab === "appearance" || raw.studioTab === "install") {
    patch.studioTab = raw.studioTab;
  }
  const name = nonEmptyStr(raw.name, 120);
  if (name) patch.name = name;
  const slug = safeSlug(raw.slug);
  if (slug) patch.slug = slug;
  if (raw.status === "active" || raw.status === "paused") patch.status = raw.status;

  const welcomeMessage = strOrUndef(raw.welcomeMessage, 1000);
  if (welcomeMessage !== undefined) patch.welcomeMessage = welcomeMessage;
  const proactiveGreeting = strOrUndef(raw.proactiveGreeting, 400);
  if (proactiveGreeting !== undefined) patch.proactiveGreeting = proactiveGreeting;

  if (
    raw.proactiveDelaySeconds === 0 ||
    raw.proactiveDelaySeconds === 3 ||
    raw.proactiveDelaySeconds === 8 ||
    raw.proactiveDelaySeconds === -1
  ) {
    patch.proactiveDelaySeconds = raw.proactiveDelaySeconds;
  }

  if (Array.isArray(raw.starterPrompts)) {
    patch.starterPrompts = raw.starterPrompts
      .filter((p): p is string => typeof p === "string")
      .map((p) => p.trim().slice(0, 120))
      .filter(Boolean)
      .slice(0, 6);
  }
  if (typeof raw.leadCaptureEnabled === "boolean") patch.leadCaptureEnabled = raw.leadCaptureEnabled;
  const whatsappHandoffPhone = strOrUndef(raw.whatsappHandoffPhone, 30);
  if (whatsappHandoffPhone !== undefined) patch.whatsappHandoffPhone = whatsappHandoffPhone;

  if (raw.design && typeof raw.design === "object" && !Array.isArray(raw.design)) {
    const d = raw.design as Record<string, unknown>;
    const design: NonNullable<WebsiteChatbotPatchPayload["design"]> = {};
    if (
      d.avatarCharacter === "nova" ||
      d.avatarCharacter === "aria" ||
      d.avatarCharacter === "koda" ||
      d.avatarCharacter === "pulse" ||
      d.avatarCharacter === "pixel" ||
      d.avatarCharacter === "upload"
    ) {
      design.avatarCharacter = d.avatarCharacter;
    }
    if (typeof d.animateAvatar === "boolean") design.animateAvatar = d.animateAvatar;
    const brandName = nonEmptyStr(d.brandName, 80);
    if (brandName) design.brandName = brandName;
    const subtitle = strOrUndef(d.subtitle, 100);
    if (subtitle !== undefined) design.subtitle = subtitle;
    const accentColor = safeColor(d.accentColor);
    if (accentColor) design.accentColor = accentColor;
    if (d.surfaceTone === "light" || d.surfaceTone === "warm" || d.surfaceTone === "dark") {
      design.surfaceTone = d.surfaceTone;
    }
    if (d.position === "bottom_right" || d.position === "bottom_left") design.position = d.position;
    if (typeof d.showOnlineDot === "boolean") design.showOnlineDot = d.showOnlineDot;
    if (Object.keys(design).length > 0) patch.design = design;
  }

  if (raw.saveDraft === true) patch.saveDraft = true;

  const meaningfulKeys = Object.keys(patch).filter((k) => k !== "summary");
  return meaningfulKeys.length > 0 ? patch : null;
}

/** Validates and sanitizes raw `design_whatsapp_link` tool arguments. */
export function sanitizeDesignWhatsappLinkArgs(
  raw: Record<string, unknown>,
): WhatsappLinkPatchPayload | null {
  const patch: WhatsappLinkPatchPayload = {};
  const summary = nonEmptyStr(raw.summary, 240);
  if (summary) patch.summary = summary;

  if (raw.studioTab === "links" || raw.studioTab === "widget" || raw.studioTab === "rotator") {
    patch.studioTab = raw.studioTab;
  }
  const name = nonEmptyStr(raw.name, 120);
  if (name) patch.name = name;
  const slug = safeSlug(raw.slug);
  if (slug) patch.slug = slug;
  if (raw.mode === "round_robin" || raw.mode === "random" || raw.mode === "sequential") {
    patch.mode = raw.mode;
  }
  if (raw.status === "active" || raw.status === "paused") patch.status = raw.status;
  const companyPhone = strOrUndef(raw.companyPhone, 30);
  if (companyPhone !== undefined) patch.companyPhone = companyPhone;
  const messageTemplate = strOrUndef(raw.messageTemplate, 1000);
  if (messageTemplate !== undefined) patch.messageTemplate = messageTemplate;

  if (
    raw.widgetDesign &&
    typeof raw.widgetDesign === "object" &&
    !Array.isArray(raw.widgetDesign)
  ) {
    const w = raw.widgetDesign as Record<string, unknown>;
    const wd: NonNullable<WhatsappLinkPatchPayload["widgetDesign"]> = {};
    if (w.embedStyle === "floating_bubble" || w.embedStyle === "inline_card") {
      wd.embedStyle = w.embedStyle;
    }
    if (w.position === "bottom_right" || w.position === "bottom_left") wd.position = w.position;
    if (
      w.avatarPreset === "concierge" ||
      w.avatarPreset === "whatsapp" ||
      w.avatarPreset === "headset" ||
      w.avatarPreset === "sparkles"
    ) {
      wd.avatarPreset = w.avatarPreset;
    }
    const brandName = nonEmptyStr(w.brandName, 80);
    if (brandName) wd.brandName = brandName;
    const greetingTitle = nonEmptyStr(w.greetingTitle, 120);
    if (greetingTitle) wd.greetingTitle = greetingTitle;
    const greetingMessage = strOrUndef(w.greetingMessage, 400);
    if (greetingMessage !== undefined) wd.greetingMessage = greetingMessage;
    const ctaLabel = nonEmptyStr(w.ctaLabel, 60);
    if (ctaLabel) wd.ctaLabel = ctaLabel;
    const accentColor = safeColor(w.accentColor);
    if (accentColor) wd.accentColor = accentColor;
    if (w.surfaceTone === "light" || w.surfaceTone === "dark" || w.surfaceTone === "warm") {
      wd.surfaceTone = w.surfaceTone;
    }
    if (typeof w.showOnlineDot === "boolean") wd.showOnlineDot = w.showOnlineDot;
    if (typeof w.showOperatorAvatars === "boolean") wd.showOperatorAvatars = w.showOperatorAvatars;
    if (w.bubbleLayout === "single" || w.bubbleLayout === "team_stack") {
      wd.bubbleLayout = w.bubbleLayout;
    }
    if (typeof w.showRepLabels === "boolean") wd.showRepLabels = w.showRepLabels;
    if (
      w.bubbleAnimation === "none" ||
      w.bubbleAnimation === "pulse_ring" ||
      w.bubbleAnimation === "float" ||
      w.bubbleAnimation === "soft_glow"
    ) {
      wd.bubbleAnimation = w.bubbleAnimation;
    }
    if (typeof w.useCustomCode === "boolean") wd.useCustomCode = w.useCustomCode;
    const customBubbleHtml = stripScriptTags(w.customBubbleHtml, 10_000);
    if (customBubbleHtml !== undefined) wd.customBubbleHtml = customBubbleHtml;
    const customHtml = stripScriptTags(w.customHtml, 16_000);
    if (customHtml !== undefined) wd.customHtml = customHtml;
    const customCss = stripScriptTags(w.customCss, 8_000);
    if (customCss !== undefined) wd.customCss = customCss;

    if (Object.keys(wd).length > 0) patch.widgetDesign = wd;
  }

  if (raw.saveDraft === true) patch.saveDraft = true;

  const meaningfulKeys = Object.keys(patch).filter((k) => k !== "summary");
  return meaningfulKeys.length > 0 ? patch : null;
}

const SLIDE_ITEM_SCHEMA = {
  type: "object",
  properties: {
    eyebrow: { type: "string", description: "Short uppercase badge/kicker (e.g. WORKFLOW, CASE STUDY)." },
    headline: { type: "string", description: "Bold main visual headline." },
    body: { type: "string", description: "Short supporting copy (1-2 crisp sentences)." },
    cta: { type: "string", description: "Call-to-action pill/footer text." },
    backgroundColor: { type: "string", description: "Hex background color e.g. #0f172a." },
    textColor: { type: "string", description: "Hex text color e.g. #f8fafc." },
    accentColor: { type: "string", description: "Hex accent color e.g. #38bdf8." },
    layout: {
      type: "string",
      enum: [
        "editorial_split",
        "bold_center",
        "luxury_frame",
        "stat_hero",
        "quote_card",
        "checklist_card",
        "photo_overlay",
        "minimal_top",
      ],
    },
  },
};

export const DESIGN_SOCIAL_POST_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "design_social_post",
    description:
      "Design or update the open Media Studio in the center pane immediately (with 1-click Undo). Use this directly instead of clicking DOM fields when changing format (single/carousel/reel_cover/story), platform, title, handle, slide copy/colors/layout, caption, hashtags, video script, or saving a draft.",
    parameters: {
      type: "object",
      properties: {
        summary: { type: "string", description: "Short plain-English summary of the edit." },
        title: { type: "string", description: "Internal post title." },
        platform: { type: "string", enum: ["instagram", "tiktok", "facebook", "linkedin"] },
        format: { type: "string", enum: ["single", "carousel", "reel_cover", "story"] },
        aspectRatio: { type: "string", enum: ["1:1", "4:5", "9:16", "16:9"] },
        status: { type: "string", enum: ["idea", "draft", "scheduled", "published"] },
        scheduledAt: {
          type: "string",
          description: "Optional schedule timestamp YYYY-MM-DDTHH:mm.",
        },
        brandHandle: { type: "string", description: "Account handle shown in preview e.g. @omnicorp." },
        templateId: { type: "string", description: "Optional built-in or custom template ID." },
        caption: { type: "string", description: "Full social caption body." },
        hashtags: {
          type: "array",
          items: { type: "string" },
          description: "List of hashtags (without leading #).",
        },
        videoScript: { type: "string", description: "Optional TikTok/Reels hook + voiceover script." },
        slides: {
          type: "array",
          description:
            "Replace slides (use 1 item when switching to single visual, or 2-8 items for carousels).",
          items: SLIDE_ITEM_SCHEMA,
        },
        updateActiveSlide: {
          ...SLIDE_ITEM_SCHEMA,
          description:
            "Update only the currently active slide without replacing other slides in a carousel.",
        },
        saveDraft: {
          type: "boolean",
          description:
            "ONLY set true when the user explicitly asks to save (e.g. 'save it', 'save draft'). Leave omitted/false by default so the user can review the live preview and click Save or Undo.",
        },
      },
    },
  },
};

export const DESIGN_WEBSITE_CHATBOT_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "design_website_chatbot",
    description:
      "Design or update the live AI Website Chatbot Studio in the center pane immediately (with 1-click Undo). Can configure studioTab ('setup' = Agent & Greeting, 'appearance' = Look & Avatar, 'install' = Embed & Chats), name, slug, status, welcome message, proactive teaser bubble, starter buttons, lead capture, WhatsApp handoff, animated avatar character, colors, tone, and corner position. When guiding a user from scratch, draft sensible live defaults right away with saveDraft omitted/false so the user sees it live in the studio first (never claim it is live or saved until they explicitly save or press Create/Save), then walk them step by step in plain English through: (1) checking/picking the assigned Flowkestra Agent, welcome message, teaser bubble, starter buttons, optional lead capture, and WhatsApp handoff in Agent & Greeting, (2) picking the animated avatar character, colors, tone, and corner in Look & Avatar, and (3) saving and sharing the /chat/<slug> link or pasting the Website Embed Code right before </body> in Embed & Chats.",
    parameters: {
      type: "object",
      properties: {
        summary: { type: "string", description: "Short plain-English summary of the edit." },
        studioTab: { type: "string", enum: ["setup", "appearance", "install"] },
        name: { type: "string" },
        slug: { type: "string" },
        status: { type: "string", enum: ["active", "paused"] },
        welcomeMessage: { type: "string" },
        proactiveGreeting: { type: "string" },
        proactiveDelaySeconds: { type: "number", enum: [0, 3, 8, -1] },
        starterPrompts: { type: "array", items: { type: "string" } },
        leadCaptureEnabled: { type: "boolean" },
        whatsappHandoffPhone: { type: "string" },
        design: {
          type: "object",
          properties: {
            avatarCharacter: {
              type: "string",
              enum: ["nova", "aria", "koda", "pulse", "pixel"],
            },
            animateAvatar: { type: "boolean" },
            brandName: { type: "string" },
            subtitle: { type: "string" },
            accentColor: { type: "string" },
            surfaceTone: { type: "string", enum: ["light", "warm", "dark"] },
            position: { type: "string", enum: ["bottom_right", "bottom_left"] },
            showOnlineDot: { type: "boolean" },
          },
        },
        saveDraft: {
          type: "boolean",
          description:
            "ONLY set true when the user explicitly asks to save (e.g. 'save it', 'save chatbot'). Leave omitted/false by default so the user can review the live preview and click Save or Undo.",
        },
      },
    },
  },
};

export const DESIGN_WHATSAPP_LINK_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "design_whatsapp_link",
    description:
      "Design or update the live WhatsApp Links & Widget Studio in the center pane immediately (with 1-click Undo). Can configure studioTab ('links' = Link & Message, 'widget' = Website Button, 'rotator' = Team Sharing), link title, slug, phone, pre-filled message, rotation mode, and floating/inline widget design (or safe custom HTML/CSS). When guiding a user from scratch, draft sensible defaults right away with saveDraft omitted/false, then walk them step by step in plain English through missing inputs and implementation (copy short link, download PNG/SVG QR from the QR preview tab, paste the Website Button Install Code, or add individual sales reps in Team Sharing).",
    parameters: {
      type: "object",
      properties: {
        summary: { type: "string", description: "Short plain-English summary of the edit." },
        studioTab: { type: "string", enum: ["links", "widget", "rotator"] },
        name: { type: "string" },
        slug: { type: "string" },
        mode: { type: "string", enum: ["round_robin", "random", "sequential"] },
        status: { type: "string", enum: ["active", "paused"] },
        companyPhone: { type: "string" },
        messageTemplate: { type: "string" },
        widgetDesign: {
          type: "object",
          properties: {
            embedStyle: { type: "string", enum: ["floating_bubble", "inline_card"] },
            position: { type: "string", enum: ["bottom_right", "bottom_left"] },
            avatarPreset: {
              type: "string",
              enum: ["concierge", "whatsapp", "headset", "sparkles"],
            },
            brandName: { type: "string" },
            greetingTitle: { type: "string" },
            greetingMessage: { type: "string" },
            ctaLabel: { type: "string" },
            accentColor: { type: "string" },
            surfaceTone: { type: "string", enum: ["light", "dark", "warm"] },
            showOnlineDot: { type: "boolean" },
            showOperatorAvatars: { type: "boolean" },
            bubbleLayout: {
              type: "string",
              enum: ["single", "team_stack"],
              description: "Use 'team_stack' to show a vertical stack of up to 4 active sales rep photo bubbles.",
            },
            showRepLabels: {
              type: "boolean",
              description: "Show tiny name tags beside each rep bubble in team_stack layout.",
            },
            bubbleAnimation: {
              type: "string",
              enum: ["none", "pulse_ring", "float", "soft_glow"],
              description: "Ultra-calm attention animation for floating bubble(s). Default is 'pulse_ring'.",
            },
            useCustomCode: { type: "boolean" },
            customBubbleHtml: { type: "string" },
            customHtml: { type: "string" },
            customCss: { type: "string" },
          },
        },
        saveDraft: {
          type: "boolean",
          description:
            "ONLY set true when the user explicitly asks to save (e.g. 'save it', 'save link'). Leave omitted/false by default so the user can review the live preview and click Save or Undo.",
        },
      },
    },
  },
};

const VALID_LANDING_BLUEPRINTS = new Set<LandingSectionBlueprintKind>([
  "hero",
  "services",
  "proof",
  "pricing",
  "faq",
  "contact",
]);

function safeGradient(val: unknown): string | undefined {
  const s = nonEmptyStr(val, 260);
  if (!s) return undefined;
  if (/url\(|expression\(|[<>;{}]/i.test(s)) return undefined;
  if (!/^(linear-gradient|radial-gradient)\(/i.test(s)) return undefined;
  return s;
}

function safeHref(val: unknown): string | undefined {
  const s = nonEmptyStr(val, 300);
  if (!s) return undefined;
  if (s.startsWith("#")) return s;
  if (/^\/(?:f|wa|book|p|chat)\/[a-z0-9][a-z0-9_-]{0,99}$/i.test(s)) return s;
  if (/^(https?:|mailto:|tel:)/i.test(s)) return s;
  return undefined;
}

function sanitizeLandingSectionInput(raw: unknown): LandingPageSectionPatchInput | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const out: LandingPageSectionPatchInput = {};
  const id = nonEmptyStr(r.id, 60);
  if (id) out.id = id;
  const name = nonEmptyStr(r.name, 60);
  if (name) out.name = name;
  const blueprint = nonEmptyStr(r.blueprint, 24) as LandingSectionBlueprintKind | undefined;
  if (blueprint && VALID_LANDING_BLUEPRINTS.has(blueprint)) out.blueprint = blueprint;
  const eyebrow = strOrUndef(r.eyebrow, 80);
  if (eyebrow !== undefined) out.eyebrow = eyebrow;
  const headline = strOrUndef(r.headline, 180);
  if (headline !== undefined) out.headline = headline;
  const subheadline = strOrUndef(r.subheadline, 360);
  if (subheadline !== undefined) out.subheadline = subheadline;
  const body = strOrUndef(r.body, 800);
  if (body !== undefined) out.body = body;
  const ctaLabel = strOrUndef(r.ctaLabel, 60);
  if (ctaLabel !== undefined) out.ctaLabel = ctaLabel;
  const ctaHref = safeHref(r.ctaHref);
  if (ctaHref) out.ctaHref = ctaHref;
  const backgroundColor = safeColor(r.backgroundColor);
  if (backgroundColor) out.backgroundColor = backgroundColor;
  const backgroundGradient = safeGradient(r.backgroundGradient);
  if (backgroundGradient) out.backgroundGradient = backgroundGradient;
  const textColor = safeColor(r.textColor);
  if (textColor) out.textColor = textColor;
  const accentColor = safeColor(r.accentColor);
  if (accentColor) out.accentColor = accentColor;
  const formSlug = safeSlug(r.formSlug);
  if (formSlug) out.formSlug = formSlug;
  const whatsappSlug = safeSlug(r.whatsappSlug);
  if (whatsappSlug) out.whatsappSlug = whatsappSlug;

  if (Array.isArray(r.items)) {
    const cleanItems = r.items
      .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === "object"))
      .map((it) => ({
        title: (strOrUndef(it.title, 80) ?? "").trim(),
        description: (strOrUndef(it.description, 280) ?? "").trim(),
        ...(nonEmptyStr(it.price, 40) ? { price: nonEmptyStr(it.price, 40) } : {}),
      }))
      .filter((it) => it.title)
      .slice(0, 6);
    if (cleanItems.length > 0) out.items = cleanItems;
  }

  if (Array.isArray(r.faqItems)) {
    const cleanFaqs = r.faqItems
      .filter((fq): fq is Record<string, unknown> => Boolean(fq && typeof fq === "object"))
      .map((fq) => ({
        q: (strOrUndef(fq.q, 160) ?? "").trim(),
        a: (strOrUndef(fq.a, 400) ?? "").trim(),
      }))
      .filter((fq) => fq.q && fq.a)
      .slice(0, 10);
    if (cleanFaqs.length > 0) out.faqItems = cleanFaqs;
  }

  return Object.keys(out).length > 0 ? out : null;
}

const SAFE_ATTR_NAME_RE = /^[a-zA-Z][a-zA-Z0-9:_-]{0,48}$/;
const BLOCKED_ATTR_NAME_RE = /^(?:on.*|srcdoc|style|xmlns)$/i;
const URI_ATTR_NAME_RE = /^(?:href|src|xlink:href|action|formaction|poster|data)$/i;
const DANGEROUS_URI_VALUE_RE = /^\s*(?:javascript|vbscript|data:text\/html)/i;
const SAFE_CLASS_TOKEN_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const SAFE_CSS_PROP_RE = /^[a-zA-Z-]{2,40}$/;
const DANGEROUS_STYLE_VALUE_RE =
  /(?:expression\s*\(|(?<![a-z0-9-])behavior\s*:|@import\b|javascript:|vbscript:|data:text\/html)/i;

function stripCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const fenced = /^```(?:html|css|xml|svg)?\s*\n([\s\S]*?)\n?```\s*$/i.exec(trimmed);
  return fenced ? fenced[1].trim() : trimmed;
}

function extractEmbeddedStyleAndBody(rawHtml: string): {
  html: string;
  extractedCss: string;
} {
  let working = stripCodeFence(rawHtml);
  const styleChunks: string[] = [];
  working = working.replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (_m, css: string) => {
    const cleaned = css.trim();
    if (cleaned) styleChunks.push(cleaned);
    return "";
  });
  const bodyMatch = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(working);
  if (bodyMatch) {
    working = bodyMatch[1];
  }
  return {
    html: working.trim(),
    extractedCss: styleChunks.join("\n\n"),
  };
}

function sanitizeClassTokenList(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const tokens = raw
    .trim()
    .split(/\s+/)
    .filter((tok) => SAFE_CLASS_TOKEN_RE.test(tok))
    .slice(0, 12);
  return tokens.length > 0 ? tokens.join(" ") : undefined;
}

function sanitizeDomMutationInput(raw: unknown): HtmlDomMutation | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const m = raw as Record<string, unknown>;
  const selector = nonEmptyStr(m.selector, 180);
  // Allow standard CSS combinators (including child combinator `>`), while blocking HTML tags and script/rule delimiters.
  if (
    !selector ||
    selector.includes("<") ||
    selector.includes("{") ||
    selector.includes("}") ||
    selector.includes(";") ||
    /javascript\s*:/i.test(selector)
  ) {
    return null;
  }

  const out: HtmlDomMutation = { selector };
  let hasAction = false;

  if (typeof m.setText === "string") {
    out.setText = m.setText.slice(0, 2000);
    hasAction = true;
  }
  if (typeof m.setHtml === "string") {
    const cleanSetHtml = sanitizeLandingHtml(m.setHtml.slice(0, 8000));
    if (cleanSetHtml || m.setHtml.trim() === "") {
      out.setHtml = cleanSetHtml;
      hasAction = true;
    }
  }
  if (m.setAttrs && typeof m.setAttrs === "object" && !Array.isArray(m.setAttrs)) {
    const cleanAttrs: Record<string, string> = {};
    for (const [k, v] of Object.entries(m.setAttrs as Record<string, unknown>).slice(0, 12)) {
      if (!SAFE_ATTR_NAME_RE.test(k) || BLOCKED_ATTR_NAME_RE.test(k)) continue;
      if (typeof v !== "string") continue;
      const trimmedVal = v.slice(0, 500);
      if (URI_ATTR_NAME_RE.test(k) && DANGEROUS_URI_VALUE_RE.test(trimmedVal)) {
        continue;
      }
      cleanAttrs[k] = trimmedVal;
    }
    if (Object.keys(cleanAttrs).length > 0) {
      out.setAttrs = cleanAttrs;
      hasAction = true;
    }
  }
  if (Array.isArray(m.removeAttrs)) {
    const cleanRemove = m.removeAttrs
      .filter((k): k is string => typeof k === "string" && SAFE_ATTR_NAME_RE.test(k) && !BLOCKED_ATTR_NAME_RE.test(k))
      .slice(0, 12);
    if (cleanRemove.length > 0) {
      out.removeAttrs = cleanRemove;
      hasAction = true;
    }
  }
  const addClass = sanitizeClassTokenList(m.addClass);
  if (addClass) {
    out.addClass = addClass;
    hasAction = true;
  }
  const removeClass = sanitizeClassTokenList(m.removeClass);
  if (removeClass) {
    out.removeClass = removeClass;
    hasAction = true;
  }
  if (m.setStyle && typeof m.setStyle === "object" && !Array.isArray(m.setStyle)) {
    const cleanStyle: Record<string, string> = {};
    for (const [prop, val] of Object.entries(m.setStyle as Record<string, unknown>).slice(0, 16)) {
      if (!SAFE_CSS_PROP_RE.test(prop) || typeof val !== "string") continue;
      const trimmedVal = val.trim().slice(0, 240);
      if (!trimmedVal || DANGEROUS_STYLE_VALUE_RE.test(trimmedVal)) continue;
      cleanStyle[prop] = trimmedVal;
    }
    if (Object.keys(cleanStyle).length > 0) {
      out.setStyle = cleanStyle;
      hasAction = true;
    }
  }

  return hasAction ? out : null;
}

const VALID_SECTION_COLS = new Set(["1", "50-50", "60-40", "40-60", "3-col"]);
const VALID_SECTION_PAD = new Set(["compact", "comfortable", "spacious"]);
const VALID_SECTION_GAP = new Set(["sm", "md", "lg"]);
const VALID_SECTION_SURFACE = new Set(["inherit", "elevated", "muted", "dark", "accent"]);
const VALID_SECTION_RADIUS = new Set(["sharp", "rounded", "soft"]);

function sanitizeSectionLayoutOp(raw: unknown): HtmlSectionLayoutOp | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const sectionId = nonEmptyStr(r.sectionId, 80);
  if (!sectionId || /[<>{};]/.test(sectionId)) return null;
  const out: HtmlSectionLayoutOp = { sectionId };
  const rawGridSel = nonEmptyStr(r.gridSelector, 120);
  if (rawGridSel && !/[<>{};]/.test(rawGridSel) && !/\b(?:javascript|expression)\s*:/i.test(rawGridSel)) {
    out.gridSelector = rawGridSel;
  }
  let hasOp = false;
  if (typeof r.columns === "string" && VALID_SECTION_COLS.has(r.columns)) {
    out.columns = r.columns as HtmlSectionLayoutOp["columns"];
    hasOp = true;
  }
  if (typeof r.paddingY === "string" && VALID_SECTION_PAD.has(r.paddingY)) {
    out.paddingY = r.paddingY as HtmlSectionLayoutOp["paddingY"];
    hasOp = true;
  }
  if (typeof r.gap === "string" && VALID_SECTION_GAP.has(r.gap)) {
    out.gap = r.gap as HtmlSectionLayoutOp["gap"];
    hasOp = true;
  }
  if (typeof r.surface === "string" && VALID_SECTION_SURFACE.has(r.surface)) {
    out.surface = r.surface as HtmlSectionLayoutOp["surface"];
    hasOp = true;
  }
  if (typeof r.radius === "string" && VALID_SECTION_RADIUS.has(r.radius)) {
    out.radius = r.radius as HtmlSectionLayoutOp["radius"];
    hasOp = true;
  }
  return hasOp ? out : null;
}

export type DesignLandingPageSanitizeDiagnostics = {
  patch: LandingPagePatchPayload | null;
  droppedDomMutations: number;
  droppedSelectors: string[];
};

/** Validates and sanitizes raw `design_landing_page` tool arguments while tracking dropped DOM mutations. */
export function sanitizeDesignLandingPageArgsWithDiagnostics(
  raw: Record<string, unknown>,
): DesignLandingPageSanitizeDiagnostics {
  const droppedSelectors: string[] = [];
  let droppedDomMutations = 0;
  if (Array.isArray(raw.domMutations)) {
    for (const item of raw.domMutations.slice(0, 30)) {
      if (!sanitizeDomMutationInput(item)) {
        droppedDomMutations += 1;
        if (
          item &&
          typeof item === "object" &&
          !Array.isArray(item) &&
          typeof (item as Record<string, unknown>).selector === "string"
        ) {
          droppedSelectors.push(
            ((item as Record<string, unknown>).selector as string).slice(0, 80),
          );
        }
      }
    }
  }
  return {
    patch: sanitizeDesignLandingPageArgs(raw),
    droppedDomMutations,
    droppedSelectors,
  };
}

/** Validates and sanitizes raw `design_landing_page` tool arguments. */
export function sanitizeDesignLandingPageArgs(
  raw: Record<string, unknown>,
): LandingPagePatchPayload | null {
  const patch: LandingPagePatchPayload = {};
  const summary = nonEmptyStr(raw.summary, 240);
  if (summary) patch.summary = summary;
  if (raw.renderMode === "html" || raw.renderMode === "canva") {
    patch.renderMode = raw.renderMode;
  }
  const title = nonEmptyStr(raw.title, 140);
  if (title) patch.title = title;
  const slug = safeSlug(raw.slug);
  if (slug) patch.slug = slug;
  const seoTitle = strOrUndef(raw.seoTitle, 140);
  if (seoTitle !== undefined) patch.seoTitle = seoTitle;
  const seoDescription = strOrUndef(raw.seoDescription, 260);
  if (seoDescription !== undefined) patch.seoDescription = seoDescription;
  const accentColor = safeColor(raw.accentColor);
  if (accentColor) patch.accentColor = accentColor;
  if (typeof raw.showNavigation === "boolean") patch.showNavigation = raw.showNavigation;
  if (typeof raw.resizeInMobile === "boolean") patch.resizeInMobile = raw.resizeInMobile;
  const floatingChatbotSlug = safeSlug(raw.floatingChatbotSlug);
  if (floatingChatbotSlug) patch.floatingChatbotSlug = floatingChatbotSlug;
  const whatsappSlug = safeSlug(raw.floatingWhatsappSlug);
  if (whatsappSlug) patch.floatingWhatsappSlug = whatsappSlug;

  let extractedEmbeddedCss = "";
  if (typeof raw.htmlContent === "string" && raw.htmlContent.trim()) {
    const { html: unwrappedHtml, extractedCss } = extractEmbeddedStyleAndBody(raw.htmlContent);
    if (extractedCss) extractedEmbeddedCss = extractedCss;
    const cleanHtml = sanitizeLandingHtml(unwrappedHtml);
    if (cleanHtml) {
      patch.htmlContent = cleanHtml;
      if (!patch.renderMode) patch.renderMode = "html";
    }
  }
  const combinedCssInput =
    typeof raw.cssContent === "string" && raw.cssContent.trim()
      ? extractedEmbeddedCss
        ? `${extractedEmbeddedCss}\n\n${stripCodeFence(raw.cssContent)}`
        : stripCodeFence(raw.cssContent)
      : extractedEmbeddedCss;
  if (combinedCssInput.trim()) {
    const cleanCss = sanitizeLandingCss(combinedCssInput);
    if (cleanCss) patch.cssContent = cleanCss;
  }
  if (typeof raw.cssAppend === "string" && raw.cssAppend.trim()) {
    const cleanCssAppend = sanitizeLandingCss(stripCodeFence(raw.cssAppend));
    if (cleanCssAppend) {
      patch.cssAppend = cleanCssAppend;
      if (!patch.renderMode) patch.renderMode = "html";
    }
  }
  if (raw.replaceFullCss === true) {
    patch.replaceFullCss = true;
  }
  const fonts = sanitizeGoogleFonts(raw.googleFonts);
  if (fonts.length > 0) patch.googleFonts = fonts;

  const refUrl = sanitizeSafePublicUrl(
    typeof raw.referenceUrl === "string" ? raw.referenceUrl : undefined,
  );
  if (refUrl) patch.referenceUrl = refUrl;
  if (raw.referenceMode === "style" || raw.referenceMode === "clone") {
    patch.referenceMode = raw.referenceMode;
  }

  if (
    raw.replaceSectionHtml &&
    typeof raw.replaceSectionHtml === "object" &&
    !Array.isArray(raw.replaceSectionHtml)
  ) {
    const r = raw.replaceSectionHtml as Record<string, unknown>;
    const sectionId = nonEmptyStr(r.sectionId, 64);
    const html = typeof r.html === "string" ? sanitizeLandingHtml(r.html) : "";
    const cssAppend =
      typeof r.cssAppend === "string" ? sanitizeLandingCss(r.cssAppend) : undefined;
    if (sectionId && html) {
      patch.replaceSectionHtml = {
        sectionId,
        html,
        ...(cssAppend ? { cssAppend } : {}),
      };
      if (!patch.renderMode) patch.renderMode = "html";
    }
  }

  if (
    raw.appendSectionHtml &&
    typeof raw.appendSectionHtml === "object" &&
    !Array.isArray(raw.appendSectionHtml)
  ) {
    const a = raw.appendSectionHtml as Record<string, unknown>;
    const html = typeof a.html === "string" ? sanitizeLandingHtml(a.html) : "";
    const cssAppend =
      typeof a.cssAppend === "string" ? sanitizeLandingCss(a.cssAppend) : undefined;
    const afterSectionId = nonEmptyStr(a.afterSectionId, 64);
    if (html) {
      patch.appendSectionHtml = {
        html,
        ...(cssAppend ? { cssAppend } : {}),
        ...(afterSectionId ? { afterSectionId } : {}),
      };
      if (!patch.renderMode) patch.renderMode = "html";
    }
  }

  if (Array.isArray(raw.domMutations)) {
    const cleanMutations = raw.domMutations
      .map(sanitizeDomMutationInput)
      .filter((item): item is HtmlDomMutation => item !== null)
      .slice(0, 30);
    if (cleanMutations.length > 0) {
      patch.domMutations = cleanMutations;
      if (!patch.renderMode) patch.renderMode = "html";
    }
  }

  if (Array.isArray(raw.sectionLayoutOps)) {
    const cleanLayoutOps = raw.sectionLayoutOps
      .map(sanitizeSectionLayoutOp)
      .filter((item): item is HtmlSectionLayoutOp => item !== null)
      .slice(0, 12);
    if (cleanLayoutOps.length > 0) {
      patch.sectionLayoutOps = cleanLayoutOps;
      if (!patch.renderMode) patch.renderMode = "html";
    }
  }

  if (Array.isArray(raw.sections)) {
    const cleanSections = raw.sections
      .map(sanitizeLandingSectionInput)
      .filter((s): s is LandingPageSectionPatchInput => s !== null)
      .slice(0, 10);
    if (cleanSections.length > 0) patch.sections = cleanSections;
  }

  if (raw.updateActiveSection) {
    const cleanActive = sanitizeLandingSectionInput(raw.updateActiveSection);
    if (cleanActive) patch.updateActiveSection = cleanActive;
  }

  if (raw.saveDraft === true) patch.saveDraft = true;
  const meaningfulKeys = Object.keys(patch).filter((k) => k !== "summary");
  return meaningfulKeys.length > 0 ? patch : null;
}

const LANDING_SECTION_SCHEMA = {
  type: "object",
  properties: {
    name: { type: "string", description: "Short nav label e.g. Home, Services, Pricing, FAQs, Contact." },
    blueprint: {
      type: "string",
      enum: ["hero", "services", "proof", "pricing", "faq", "contact"],
    },
    eyebrow: { type: "string" },
    headline: { type: "string" },
    subheadline: { type: "string" },
    body: { type: "string" },
    ctaLabel: { type: "string" },
    ctaHref: { type: "string", description: "Optional anchor like #contact or https:// URL." },
    backgroundColor: { type: "string", description: "Hex background color e.g. #0b1120." },
    backgroundGradient: { type: "string", description: "Optional CSS gradient e.g. linear-gradient(160deg,#020617 30%,#1d4ed8 100%)." },
    textColor: { type: "string", description: "Hex text color e.g. #ffffff." },
    accentColor: { type: "string", description: "Hex accent color e.g. #38bdf8." },
    items: {
      type: "array",
      description: "Up to 3-4 service/benefit/proof/pricing cards.",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          description: { type: "string" },
          price: { type: "string" },
        },
        required: ["title", "description"],
      },
    },
    faqItems: {
      type: "array",
      description: "Up to 6 Q&A pairs for FAQ sections.",
      items: {
        type: "object",
        properties: {
          q: { type: "string" },
          a: { type: "string" },
        },
        required: ["q", "a"],
      },
    },
    formSlug: { type: "string", description: "Exact slug of an existing Flowkestra Lead Form to embed in Contact section." },
    whatsappSlug: { type: "string", description: "Exact slug of an existing Flowkestra WhatsApp link for CTA." },
  },
};

export const DESIGN_LANDING_PAGE_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "design_landing_page",
    description:
      "Design, propose, or refine the Landing Page Studio immediately (with 1-click Undo). DEFAULT to HTML-First continuous scrolling mode (`renderMode: 'html'`). When EDITING an existing HTML page: NEVER pass `title` or `slug` unless the user explicitly asked to rename the page or URL. NEVER send a partial CSS snippet in `cssContent` — use `cssAppend` to add/tweak styles, hover effects, colors, or `@keyframes` while preserving existing CSS; use `domMutations` with exact selectors from the live Buttons/CTAs & Sections inventory (CSS child combinators like `>` are supported!) for targeted copy edits, `href` updates, `data-omni-anim` hooks, class toggles, or element styles without rewriting sections; use `replaceSectionHtml` (matching `data-omni-section`) to redesign one section; or use `appendSectionHtml` to insert a new section. Embed existing Flowkestra Lead Forms cleanly using `<div data-omni-form='exact-form-slug'></div>` (hydrated automatically into a live interactive form in Studio preview and `/p/:slug`). Only pass full `htmlContent` + full `cssContent` (with `replaceFullCss: true` when replacing an existing stylesheet) when creating a brand-new page or doing a complete full-page redesign. Wrap major bands in `<section data-omni-section='...' data-omni-name='...'>...</section>`. NEVER include `<script>` tags.",
    parameters: {
      type: "object",
      properties: {
        summary: { type: "string", description: "Short plain-English summary of the page or edit." },
        renderMode: {
          type: "string",
          enum: ["html", "canva"],
          description: "Use 'html' (recommended default) for modern continuous HTML+CSS+Motion pages; 'canva' only for legacy structured blocks.",
        },
        title: { type: "string", description: "Landing page title." },
        slug: { type: "string", description: "URL slug for /p/slug." },
        seoTitle: { type: "string", description: "Optional SEO / browser tab title override." },
        seoDescription: { type: "string" },
        accentColor: { type: "string" },
        showNavigation: { type: "boolean" },
        resizeInMobile: { type: "boolean" },
        floatingChatbotSlug: { type: "string" },
        floatingWhatsappSlug: { type: "string" },
        googleFonts: {
          type: "array",
          description: "Up to 4 Google Font families e.g. ['Plus Jakarta Sans', 'Instrument Serif'].",
          items: { type: "string" },
        },
        htmlContent: {
          type: "string",
          description:
            "Complete continuous-scroll semantic body HTML (`<header data-omni-sticky-morph='light'>`, `<main>` with `<section data-omni-section='...' data-omni-name='...'>` bands, `<footer>`, NO `<script>`). Motion & visual hooks supported: `data-omni-wave-bg` (animated hero silk waves; style with `--omni-wave-a`/`--omni-wave-b`), `data-omni-marquee` (endless scrolling logo strip with hover pause), `data-omni-card-hover` (hover lift + image zoom), `data-omni-float`, `data-omni-glow-pulse`, `data-omni-carousel` (`data-omni-carousel-track`, `data-omni-carousel-prev`, `data-omni-carousel-next`), `data-omni-sticky-morph='light'` (`data-omni-logo-wrap` stays transparent for wordmarks/dark logos; use `data-omni-logo-wrap='light'` ONLY for white/light logo images), `data-omni-anim='fade-up|fade-in|slide-left|slide-right|zoom-in|stagger'`, `data-omni-parallax='0.15'`, `data-omni-counter='1200'`, `data-omni-accordion`/`data-omni-faq-btn`, `data-omni-billing-toggle`. Embed mirrored Flowkestra storage image URLs (`<img>`) directly!",
        },
        cssContent: {
          type: "string",
          description:
            "Complete standalone CSS stylesheet ONLY for brand-new pages or complete full-page redesigns (`replaceFullCss: true`). NEVER pass a partial CSS snippet here when editing an existing page — use `cssAppend` instead.",
        },
        cssAppend: {
          type: "string",
          description:
            "Safe CSS rules to append onto the existing stylesheet (hover effects, custom animations, spacing/color overrides). Preserves all existing page CSS.",
        },
        replaceFullCss: {
          type: "boolean",
          description:
            "Set true ONLY during a complete full-page redesign when `cssContent` replaces the entire existing stylesheet.",
        },
        domMutations: {
          type: "array",
          description:
            "Surgical DOM edits applied directly to matching CSS selectors on the existing HTML page without rewriting content.",
          items: {
            type: "object",
            properties: {
              selector: {
                type: "string",
                description: "CSS selector targeting existing elements (e.g. 'h1.omni-h1', '#features .omni-grid-3', '.omni-card').",
              },
              setText: { type: "string", description: "Replace matched elements' plain text." },
              setHtml: { type: "string", description: "Replace matched elements' sanitized inner HTML." },
              setAttrs: {
                type: "object",
                description: "Attribute key-value map (e.g. { 'data-omni-anim': 'stagger', 'href': '#pricing' }).",
                additionalProperties: { type: "string" },
              },
              removeAttrs: {
                type: "array",
                items: { type: "string" },
              },
              addClass: { type: "string", description: "Space-separated CSS class names to add." },
              removeClass: { type: "string", description: "Space-separated CSS class names to remove." },
              setStyle: {
                type: "object",
                description: "Inline CSS property overrides (e.g. { 'background-color': '#0f172a' }).",
                additionalProperties: { type: "string" },
              },
            },
            required: ["selector"],
          },
        },
        sectionLayoutOps: {
          type: "array",
          description:
            "Apply Figma/Webflow-grade responsive layout controls directly to existing sections by sectionId (`1`, `50-50`, `60-40`, `40-60`, `3-col` columns, vertical padding, grid gap, card surface, and corner radius) without rewriting HTML. For 2-column splits (`60-40`, `40-60`, `50-50`), sections with >2 ungrouped children (e.g., intro + multiple cards) are automatically grouped into 2 clean column tracks; pass optional `gridSelector` to target a specific inner container.",
          items: {
            type: "object",
            properties: {
              sectionId: {
                type: "string",
                description: "Exact `data-omni-section`, `id`, or `data-omni-name` of the target section.",
              },
              gridSelector: {
                type: "string",
                description:
                  "Optional safe CSS selector inside the target section for a specific inner grid/wrapper element.",
              },
              columns: {
                type: "string",
                enum: ["1", "50-50", "60-40", "40-60", "3-col"],
                description: "Responsive column split (automatically collapses to 1 column on mobile).",
              },
              paddingY: {
                type: "string",
                enum: ["compact", "comfortable", "spacious"],
              },
              gap: {
                type: "string",
                enum: ["sm", "md", "lg"],
              },
              surface: {
                type: "string",
                enum: ["inherit", "elevated", "muted", "dark", "accent"],
              },
              radius: {
                type: "string",
                enum: ["sharp", "rounded", "soft"],
              },
            },
            required: ["sectionId"],
          },
        },
        replaceSectionHtml: {
          type: "object",
          description: "Replace ONLY a specific section in the continuous HTML page without rebuilding other sections or wiping CSS.",
          properties: {
            sectionId: { type: "string", description: "Exact `data-omni-section`, `data-omni-id`, or `data-omni-name` of the section to replace." },
            html: { type: "string", description: "Replacement `<section ...>...</section>` HTML." },
            cssAppend: { type: "string", description: "Optional extra CSS rules to append." },
          },
          required: ["sectionId", "html"],
        },
        appendSectionHtml: {
          type: "object",
          description: "Insert a new HTML section band into the existing page without disturbing other sections.",
          properties: {
            html: { type: "string", description: "New `<section data-omni-section='...' data-omni-name='...'>...</section>` HTML." },
            afterSectionId: { type: "string", description: "Optional `data-omni-section` ID to insert immediately after." },
            cssAppend: { type: "string", description: "Optional extra CSS rules to append." },
          },
          required: ["html"],
        },
        referenceUrl: { type: "string" },
        referenceMode: { type: "string", enum: ["style", "clone"] },
        sections: {
          type: "array",
          description: "Legacy structured sections (only for renderMode='canva').",
          items: LANDING_SECTION_SCHEMA,
        },
        updateActiveSection: {
          ...LANDING_SECTION_SCHEMA,
          description: "Legacy active section update (for renderMode='canva').",
        },
        saveDraft: {
          type: "boolean",
          description:
            "ONLY set true when user explicitly says to save. Leave omitted/false by default so the user can Preview/Edit and Save or Undo.",
        },
      },
    },
  },
};

export const GENERATE_ARTWORK_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "generate_artwork",
    description:
      "Generate a real high-resolution artwork, background image, illustration, or custom mascot avatar using Flowkestra's dedicated image model (Pro plan and above). Automatically places backgrounds into Media Studio, avatars into AI Chatbot / WhatsApp Widget studios, or visuals onto the Meeting Room / Project Interactive Screen, AND displays an Artwork Card in chat.",
    parameters: {
      type: "object",
      properties: {
        prompt: {
          type: "string",
          description:
            "Rich visual art direction describing the subject, lighting, mood, color palette, and composition.",
        },
        title: {
          type: "string",
          description: "Short 2-6 word label for this artwork.",
        },
        aspectRatio: {
          type: "string",
          enum: ["1:1", "4:5", "9:16", "16:9"],
          description:
            "Use '4:5' for Instagram, '9:16' for TikTok/Stories, '16:9' for LinkedIn/Presentation Boards, '1:1' for Avatars/Square.",
        },
        purpose: {
          type: "string",
          enum: ["background", "avatar", "illustration", "board_visual"],
          description:
            "Use 'background' for Social slides/heroes (keeps text off image), 'avatar' for Chatbot/Link mascots, 'board_visual' or 'illustration' for Meeting Room/Projects.",
        },
        applyToActiveView: {
          type: "boolean",
          description:
            "Default true: places the artwork straight into the open studio preview or Interactive Board alongside showing the Artwork Card in chat.",
        },
      },
      required: ["prompt"],
    },
  },
};
