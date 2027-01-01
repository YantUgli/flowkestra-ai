import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  DEFAULT_ROTATOR_WIDGET_DESIGN,
  type RotatorAvatarPreset,
  type RotatorAvatarType,
  type RotatorBubbleAnimation,
  type RotatorBubbleLayout,
  type RotatorEmbedStyle,
  type RotatorPosition,
  type RotatorSurfaceTone,
  type RotatorWidgetDesign,
} from "@/components/rotator-widget-card.tsx";
import { slugify } from "../crm-shared-helpers.ts";
import {
  createDefaultTrackingState,
  trackingStateToMutationArg,
  type EditableTrackingState,
} from "../form-studio-types.ts";

export type RotatorMode = "round_robin" | "random" | "sequential";
export type IntakeStatus = "active" | "paused";
export type StudioTab = "links" | "widget" | "rotator";

export type RotatorLinkItem = FunctionReturnType<
  typeof api.crm_intake.listRotatorLinks
>[number];

export type WorkspaceChannelItem = FunctionReturnType<
  typeof api.channels.listWorkspaceChannels
>["channels"][number];

export type WorkspaceMemberItem = FunctionReturnType<
  typeof api.members.list
>["members"][number];

export type EditableOperator = {
  id: string;
  userId?: string;
  name: string;
  phone: string;
  active: boolean;
  weight: string;
  roleLabel: string;
  avatarStorageId?: string;
  avatarPreviewUrl?: string | null;
};

export type EditableWidgetDesign = {
  embedStyle: RotatorEmbedStyle;
  position: RotatorPosition;
  avatarType: RotatorAvatarType;
  avatarPreset: RotatorAvatarPreset;
  avatarStorageId?: string;
  avatarPreviewUrl?: string | null;
  brandName: string;
  greetingTitle: string;
  greetingMessage: string;
  ctaLabel: string;
  accentColor: string;
  surfaceTone: RotatorSurfaceTone;
  showOnlineDot: boolean;
  showOperatorAvatars: boolean;
  bubbleLayout: RotatorBubbleLayout;
  showRepLabels: boolean;
  bubbleAnimation: RotatorBubbleAnimation;
  useCustomCode: boolean;
  customBubbleHtml: string;
  customHtml: string;
  customCss: string;
};

export type RotatorDesignCopilotDraft = {
  id: string;
  useCustomCode?: boolean;
  customBubbleHtml?: string;
  customHtml?: string;
  customCss?: string;
  embedStyle?: RotatorEmbedStyle;
  position?: RotatorPosition;
  brandName?: string;
  greetingTitle?: string;
  greetingMessage?: string;
  ctaLabel?: string;
  accentColor?: string;
  surfaceTone?: RotatorSurfaceTone;
  bubbleLayout?: RotatorBubbleLayout;
  showRepLabels?: boolean;
  bubbleAnimation?: RotatorBubbleAnimation;
};

export type RotatorFormState = {
  name: string;
  slug: string;
  mode: RotatorMode;
  status: IntakeStatus;
  companyChannelId: string;
  companyPhone: string;
  operators: EditableOperator[];
  messageTemplate: string;
  widgetDesign: EditableWidgetDesign;
  tracking: EditableTrackingState;
  embedAutoResize: boolean;
};

export type ActiveOpDistributionItem = {
  id: string;
  name: string;
  pct: number;
  color: string;
};

export const CLICKABLE_CARD_CLASSES =
  "w-full min-w-0 cursor-pointer rounded-xl border border-border/80 bg-card text-left transition-colors hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export const MODE_LABELS: Record<RotatorMode, string> = {
  round_robin: "Take turns equally",
  random: "Random mix",
  sequential: "Send more to top reps",
};

export const STUDIO_TAB_LABELS: Record<StudioTab, string> = {
  links: "Link & Message",
  widget: "Website Button",
  rotator: "Team Sharing",
};

export type LinkStarterTemplate = {
  slug: string;
  title: string;
  summary: string;
  defaultName: string;
  defaultSlug: string;
  messageTemplate: string;
  initialTab: StudioTab;
  recommendedStart?: boolean;
  startWithTeam?: boolean;
};

export const LINK_STARTER_TEMPLATES: readonly LinkStarterTemplate[] = [
  {
    slug: "sales_inquiry",
    title: "Sales Inquiry",
    summary: "Short link & QR for prospects asking about pricing or packages.",
    defaultName: "Sales Inquiry",
    defaultSlug: "sales-inquiry",
    messageTemplate: "Hi! Could you share your latest pricing and packages?",
    initialTab: "links",
    recommendedStart: true,
  },
  {
    slug: "promo_ad",
    title: "Promo / Ad Click",
    summary: "Campaign-ready link for ads, broadcasts, and special offers.",
    defaultName: "Promo Offer",
    defaultSlug: "promo-offer",
    messageTemplate: "Hi! I saw your offer and would like to claim this promo.",
    initialTab: "links",
  },
  {
    slug: "instagram_bio",
    title: "Website Chat Button",
    summary: "Floating WhatsApp bubble ready to paste on your website.",
    defaultName: "Website Chat",
    defaultSlug: "website-chat",
    messageTemplate: "Hi! I visited your website and have a quick question.",
    initialTab: "widget",
  },
  {
    slug: "team_desk",
    title: "Team Inquiry Desk",
    summary: "Share incoming WhatsApp chats fairly across your sales reps.",
    defaultName: "Sales Team Desk",
    defaultSlug: "sales-team",
    messageTemplate: "Hi! I'd like to talk with a member of your team.",
    initialTab: "rotator",
    startWithTeam: true,
  },
] as const;

export const COUNTRY_DIAL_CODES = [
  { code: "62", label: "+62 ID" },
  { code: "65", label: "+65 SG" },
  { code: "60", label: "+60 MY" },
  { code: "61", label: "+61 AU" },
  { code: "44", label: "+44 UK" },
  { code: "1", label: "+1 US" },
] as const;

export const DISTRIBUTION_COLORS = [
  "#16a34a",
  "#0ea5e9",
  "#0d9488",
  "#f59e0b",
  "#ec4899",
  "#14b8a6",
];

export const STARTER_MESSAGE_CHIPS = [
  {
    label: "Ask for Pricing",
    text: "Hi! Could you share your latest pricing and packages?",
  },
  {
    label: "Book Consultation",
    text: "Hi! I'd like to schedule a quick consultation with your team.",
  },
  {
    label: "Claim Promo",
    text: "Hi! I saw your offer and would like to claim this promo.",
  },
  {
    label: "Customer Support",
    text: "Hi! I need a hand with my order or account.",
  },
] as const;

export const TEMPLATE_VARIABLES = [
  { token: "[oname]", label: "Assigned Rep Name" },
  { token: "[company_number]", label: "Company WhatsApp Number" },
  { token: "[utm_source]", label: "UTM Source" },
  { token: "[utm_medium]", label: "UTM Medium" },
  { token: "[utm_campaign]", label: "UTM Campaign" },
];

export function splitPhoneNumber(
  rawPhone: string,
  fallbackDialCode = "62",
): { dialCode: string; localDigits: string } {
  const digits = rawPhone.replace(/\D/g, "");
  if (!digits) {
    return { dialCode: fallbackDialCode, localDigits: "" };
  }
  const sortedCodes = ["62", "65", "60", "61", "44", "1"];
  for (const code of sortedCodes) {
    if (digits.startsWith(code) && digits.length > code.length + 3) {
      return { dialCode: code, localDigits: digits.slice(code.length) };
    }
  }
  return { dialCode: "custom", localDigits: digits };
}

export function combinePhoneNumber(dialCode: string, localInput: string): string {
  const cleaned = localInput.replace(/\D/g, "");
  if (!cleaned) return "";
  if (dialCode === "custom") return cleaned;
  // Strip accidental leading 0 (e.g., Indonesian 0812 -> 812) or accidental duplicate dial code
  const withoutZero = cleaned.replace(/^0+/, "");
  if (!withoutZero) return "";
  if (
    withoutZero.startsWith(dialCode) &&
    withoutZero.length > dialCode.length + 5
  ) {
    return withoutZero;
  }
  return `${dialCode}${withoutZero}`;
}

export function createEmptyOperator(index: number): EditableOperator {
  return {
    id: `op_${Date.now()}_${index}`,
    name: "",
    phone: "",
    active: true,
    weight: "1",
    roleLabel: "",
    avatarStorageId: undefined,
    avatarPreviewUrl: null,
  };
}

export function createDefaultWidgetDesign(): EditableWidgetDesign {
  return {
    embedStyle: DEFAULT_ROTATOR_WIDGET_DESIGN.embedStyle,
    position: DEFAULT_ROTATOR_WIDGET_DESIGN.position,
    avatarType: DEFAULT_ROTATOR_WIDGET_DESIGN.avatarType,
    avatarPreset: DEFAULT_ROTATOR_WIDGET_DESIGN.avatarPreset,
    avatarStorageId: undefined,
    avatarPreviewUrl: null,
    brandName: DEFAULT_ROTATOR_WIDGET_DESIGN.brandName,
    greetingTitle: DEFAULT_ROTATOR_WIDGET_DESIGN.greetingTitle,
    greetingMessage: DEFAULT_ROTATOR_WIDGET_DESIGN.greetingMessage,
    ctaLabel: DEFAULT_ROTATOR_WIDGET_DESIGN.ctaLabel,
    accentColor: DEFAULT_ROTATOR_WIDGET_DESIGN.accentColor,
    surfaceTone: DEFAULT_ROTATOR_WIDGET_DESIGN.surfaceTone,
    showOnlineDot: DEFAULT_ROTATOR_WIDGET_DESIGN.showOnlineDot,
    showOperatorAvatars: DEFAULT_ROTATOR_WIDGET_DESIGN.showOperatorAvatars,
    bubbleLayout: DEFAULT_ROTATOR_WIDGET_DESIGN.bubbleLayout,
    showRepLabels: DEFAULT_ROTATOR_WIDGET_DESIGN.showRepLabels,
    bubbleAnimation: DEFAULT_ROTATOR_WIDGET_DESIGN.bubbleAnimation,
    useCustomCode: false,
    customBubbleHtml: "",
    customHtml: "",
    customCss: "",
  };
}

export function extractWidgetDesign(link: {
  name: string;
  widgetAvatarUrl?: string | null;
  widgetDesign?: {
    embedStyle?: RotatorEmbedStyle;
    position?: RotatorPosition;
    avatarType?: RotatorAvatarType;
    avatarPreset?: RotatorAvatarPreset;
    avatarStorageId?: string;
    brandName?: string;
    greetingTitle?: string;
    greetingMessage?: string;
    ctaLabel?: string;
    accentColor?: string;
    surfaceTone?: RotatorSurfaceTone;
    showOnlineDot?: boolean;
    showOperatorAvatars?: boolean;
    bubbleLayout?: RotatorBubbleLayout;
    showRepLabels?: boolean;
    bubbleAnimation?: RotatorBubbleAnimation;
    useCustomCode?: boolean;
    customBubbleHtml?: string;
    customHtml?: string;
    customCss?: string;
  };
}): EditableWidgetDesign {
  const wd = link.widgetDesign;
  return {
    embedStyle: wd?.embedStyle ?? DEFAULT_ROTATOR_WIDGET_DESIGN.embedStyle,
    position: wd?.position ?? DEFAULT_ROTATOR_WIDGET_DESIGN.position,
    avatarType:
      wd?.avatarType ??
      (wd?.avatarStorageId
        ? "upload"
        : DEFAULT_ROTATOR_WIDGET_DESIGN.avatarType),
    avatarPreset:
      wd?.avatarPreset ?? DEFAULT_ROTATOR_WIDGET_DESIGN.avatarPreset,
    avatarStorageId: wd?.avatarStorageId,
    avatarPreviewUrl: link.widgetAvatarUrl ?? null,
    brandName:
      wd?.brandName ?? link.name ?? DEFAULT_ROTATOR_WIDGET_DESIGN.brandName,
    greetingTitle:
      wd?.greetingTitle ?? DEFAULT_ROTATOR_WIDGET_DESIGN.greetingTitle,
    greetingMessage:
      wd?.greetingMessage ?? DEFAULT_ROTATOR_WIDGET_DESIGN.greetingMessage,
    ctaLabel: wd?.ctaLabel ?? DEFAULT_ROTATOR_WIDGET_DESIGN.ctaLabel,
    accentColor: wd?.accentColor ?? DEFAULT_ROTATOR_WIDGET_DESIGN.accentColor,
    surfaceTone: wd?.surfaceTone ?? DEFAULT_ROTATOR_WIDGET_DESIGN.surfaceTone,
    showOnlineDot:
      wd?.showOnlineDot ?? DEFAULT_ROTATOR_WIDGET_DESIGN.showOnlineDot,
    showOperatorAvatars:
      wd?.showOperatorAvatars ??
      DEFAULT_ROTATOR_WIDGET_DESIGN.showOperatorAvatars,
    bubbleLayout:
      wd?.bubbleLayout ?? DEFAULT_ROTATOR_WIDGET_DESIGN.bubbleLayout,
    showRepLabels:
      wd?.showRepLabels ?? DEFAULT_ROTATOR_WIDGET_DESIGN.showRepLabels,
    bubbleAnimation:
      wd?.bubbleAnimation ?? DEFAULT_ROTATOR_WIDGET_DESIGN.bubbleAnimation,
    useCustomCode: Boolean(wd?.useCustomCode),
    customBubbleHtml: wd?.customBubbleHtml ?? "",
    customHtml: wd?.customHtml ?? "",
    customCss: wd?.customCss ?? "",
  };
}

export function createInitialRotatorFormState(
  link?: RotatorLinkItem | null,
  defaultChannelId?: string,
  defaultChannelPhone?: string,
): RotatorFormState {
  if (!link) {
    return {
      name: "",
      slug: "",
      mode: "round_robin",
      status: "active",
      companyChannelId: defaultChannelId ?? "custom",
      companyPhone: defaultChannelPhone ?? "",
      operators: [],
      messageTemplate: "Hi! I'd like to ask about your products and pricing.",
      widgetDesign: createDefaultWidgetDesign(),
      tracking: createDefaultTrackingState(),
      embedAutoResize: true,
    };
  }

  const lt = link.tracking as
    | (Partial<EditableTrackingState> & {
        gtmContainerId?: string;
        metaPixelId?: string;
      })
    | undefined;
  const baseTrack = createDefaultTrackingState();
  const gtmIds =
    lt?.gtmContainerIds ?? (lt?.gtmContainerId ? [lt.gtmContainerId] : []);
  const metaIds =
    lt?.metaPixelIds ?? (lt?.metaPixelId ? [lt.metaPixelId] : []);

  const isDefaultSingleOp =
    link.operators.length === 1 && link.operators[0]?.id === "op_default";

  return {
    name: link.name,
    slug: link.slug,
    mode: link.mode,
    status: link.status,
    companyChannelId:
      link.companyChannelId ??
      (defaultChannelId && !link.companyPhone ? defaultChannelId : "custom"),
    companyPhone: link.companyPhone ?? "",
    operators: isDefaultSingleOp
      ? []
      : link.operators.map((op, idx) => ({
          id: op.id ?? `op_${idx + 1}`,
          userId: op.userId,
          name: op.name,
          phone: op.phone,
          active: op.active ?? true,
          weight: op.weight !== undefined ? String(op.weight) : "1",
          roleLabel: op.roleLabel ?? "",
          avatarStorageId: op.avatarStorageId,
          avatarPreviewUrl: op.avatarUrl ?? null,
        })),
    messageTemplate: link.messageTemplate ?? "",
    widgetDesign: extractWidgetDesign(link),
    tracking: lt
      ? {
          ...baseTrack,
          enabled: Boolean(lt.enabled),
          triggerEvent: lt.triggerEvent ?? "Lead",
          gtmContainerIds: gtmIds,
          metaPixelIds: metaIds,
          metaAccessToken: "",
          hasMetaAccessToken: Boolean(lt.hasMetaAccessToken),
          testEventCode: lt.testEventCode ?? "",
          tiktokPixelIds: lt.tiktokPixelIds ?? [],
          openMetaEvents:
            lt.openMetaEvents ?? (metaIds.length > 0 ? ["PageView"] : []),
          openGtmEnabled: lt.openGtmEnabled ?? gtmIds.length > 0,
          openTiktokEvents: lt.openTiktokEvents ?? [],
          convertMetaEvents: lt.convertMetaEvents ?? [
            lt.triggerEvent ?? "Lead",
          ],
          convertGtmEnabled: lt.convertGtmEnabled ?? gtmIds.length > 0,
          convertTiktokEvents:
            lt.convertTiktokEvents ??
            ((lt.tiktokPixelIds?.length ?? 0) > 0 ? ["SubmitForm"] : []),
        }
      : baseTrack,
    embedAutoResize: true,
  };
}

export function computeLiveMessagePreview(
  messageTemplate: string,
  operators: EditableOperator[],
  linkName: string,
  destinationPhonePreview: string,
): string {
  const sampleOp =
    operators.find((op) => op.active && op.name.trim()) ?? operators[0];
  const oname = sampleOp?.name.trim() || linkName.trim() || "our team";
  const companyNumber = destinationPhonePreview || "628111000888";

  return messageTemplate
    .replace(/\[oname\]/gi, oname)
    .replace(/\[company_number\]/gi, companyNumber)
    .replace(/\[onumber\]/gi, companyNumber)
    .replace(/\[utm_source\]/gi, "instagram")
    .replace(/\[utm_medium\]/gi, "cpc")
    .replace(/\[utm_campaign\]/gi, "spring_promo")
    .trim();
}

export function buildStudioWidgetDesign(
  widgetDesign: EditableWidgetDesign,
  linkName: string,
): RotatorWidgetDesign {
  return {
    embedStyle: widgetDesign.embedStyle,
    position: widgetDesign.position,
    avatarType: widgetDesign.avatarType,
    avatarPreset: widgetDesign.avatarPreset,
    avatarStorageId: widgetDesign.avatarStorageId,
    avatarUrl: widgetDesign.avatarPreviewUrl,
    brandName:
      widgetDesign.brandName === DEFAULT_ROTATOR_WIDGET_DESIGN.brandName &&
      linkName.trim()
        ? linkName.trim()
        : widgetDesign.brandName,
    greetingTitle: widgetDesign.greetingTitle,
    greetingMessage: widgetDesign.greetingMessage,
    ctaLabel: widgetDesign.ctaLabel,
    accentColor: widgetDesign.accentColor,
    surfaceTone: widgetDesign.surfaceTone,
    showOnlineDot: widgetDesign.showOnlineDot,
    showOperatorAvatars: widgetDesign.showOperatorAvatars,
    bubbleLayout: widgetDesign.bubbleLayout,
    showRepLabels: widgetDesign.showRepLabels,
    bubbleAnimation: widgetDesign.bubbleAnimation,
    useCustomCode: widgetDesign.useCustomCode,
    customBubbleHtml: widgetDesign.customBubbleHtml,
    customHtml: widgetDesign.customHtml,
    customCss: widgetDesign.customCss,
  };
}

export function computeActiveOpsDistribution(
  operators: EditableOperator[],
  mode: RotatorMode,
): ActiveOpDistributionItem[] {
  const activeOps = operators.filter((op) => op.active);
  if (activeOps.length === 0) return [];
  const effectiveWeights = activeOps.map((op) => {
    if (mode !== "sequential") return 1;
    const w = Number(op.weight);
    return Number.isFinite(w) && w > 0 ? w : 1;
  });
  const total = effectiveWeights.reduce((acc, n) => acc + n, 0) || 1;
  return activeOps.map((op, idx) => ({
    id: op.id,
    name: op.name.trim() || `Rep ${idx + 1}`,
    pct: Math.round((effectiveWeights[idx] / total) * 100),
    color: DISTRIBUTION_COLORS[idx % DISTRIBUTION_COLORS.length],
  }));
}

export function applyCopilotDesignDraftToWidgetDesign(
  prev: EditableWidgetDesign,
  draft: RotatorDesignCopilotDraft,
): EditableWidgetDesign {
  return {
    ...prev,
    ...(draft.useCustomCode !== undefined
      ? { useCustomCode: draft.useCustomCode }
      : {}),
    ...(draft.customBubbleHtml !== undefined
      ? { customBubbleHtml: draft.customBubbleHtml }
      : {}),
    ...(draft.customHtml !== undefined ? { customHtml: draft.customHtml } : {}),
    ...(draft.customCss !== undefined ? { customCss: draft.customCss } : {}),
    ...(draft.embedStyle !== undefined ? { embedStyle: draft.embedStyle } : {}),
    ...(draft.position !== undefined ? { position: draft.position } : {}),
    ...(draft.brandName !== undefined ? { brandName: draft.brandName } : {}),
    ...(draft.greetingTitle !== undefined
      ? { greetingTitle: draft.greetingTitle }
      : {}),
    ...(draft.greetingMessage !== undefined
      ? { greetingMessage: draft.greetingMessage }
      : {}),
    ...(draft.ctaLabel !== undefined ? { ctaLabel: draft.ctaLabel } : {}),
    ...(draft.accentColor !== undefined
      ? { accentColor: draft.accentColor }
      : {}),
    ...(draft.surfaceTone !== undefined
      ? { surfaceTone: draft.surfaceTone }
      : {}),
    ...(draft.bubbleLayout !== undefined
      ? { bubbleLayout: draft.bubbleLayout }
      : {}),
    ...(draft.showRepLabels !== undefined
      ? { showRepLabels: draft.showRepLabels }
      : {}),
    ...(draft.bubbleAnimation !== undefined
      ? { bubbleAnimation: draft.bubbleAnimation }
      : {}),
  };
}

export function buildLinksStudioContextSummary({
  studioOpen,
  links,
  editorTab,
  editingLinkId,
  name,
  slug,
  status,
  mode,
  destinationPhone,
  messageTemplate,
  operatorsCount,
  widgetDesign,
}: {
  studioOpen: boolean;
  links: RotatorLinkItem[] | undefined;
  editorTab: StudioTab;
  editingLinkId: Id<"crmRotatorLinks"> | null;
  name: string;
  slug: string;
  status?: IntakeStatus;
  mode?: RotatorMode;
  destinationPhone?: string;
  messageTemplate?: string;
  operatorsCount?: number;
  widgetDesign: EditableWidgetDesign;
}): string {
  const stepGuide = [
    "Guided Step-by-Step Workflow (use plain English — 1 to 2 short questions per turn):",
    "  1. Call `design_whatsapp_link` right away to populate a live, reviewable draft in the editor (title, slug, friendly pre-filled message, studioTab, widget style/copy/colors, rotation mode). Keep `saveDraft` omitted/false unless the user explicitly asks to save.",
    "  2. Step 1 (Link & Message): confirm destination WhatsApp number, link name, and pre-filled customer message (customer sees this ready to send).",
    "  3. Step 2 (Website Button — optional): confirm Floating Bubble vs Inline Card, corner position, greeting title/message, and button label.",
    "  4. Step 3 (Team Sharing — optional): tell the user they can add individual sales reps (name + WhatsApp number) inside Team Sharing and pick how chats rotate (Take turns equally / Random mix / Send more to top reps).",
    "  5. Implementation (getting it live): once saved, guide the user clearly based on their goal — Copy Link (for social bio/ads), click the `QR` tab in Live Preview on the left to download print-ready PNG/SVG (for flyers/menus), copy the Install Code inside Website Button (for WordPress/Webflow/Shopify/HTML), or link it inside a Campaign step.",
    "  6. Never claim a link is live or saved until the user clicks Save (or asks to save and confirms).",
  ].join("\n");

  if (!studioOpen) {
    const savedSummary =
      links && links.length > 0
        ? links
            .slice(0, 8)
            .map(
              (l) => `${l.name} (/wa/${l.slug}, rotatorId="${l._id}", ${l.status})`,
            )
            .join("; ")
        : "none yet";
    return [
      `Active Screen: WhatsApp Links Overview (${links?.length ?? 0} saved: ${savedSummary}).`,
      "If the user wants to create a link, QR code, website button, or team rotator, call `design_whatsapp_link` immediately to open the studio and draft live (with `saveDraft` omitted/false), or guide them to click Blank Link / Starter Templates.",
      stepGuide,
    ].join("\n");
  }

  const rotatorIdLine = editingLinkId
    ? `rotatorId="${editingLinkId}" (saved link)`
    : `new unsaved draft (no rotatorId yet — user must click Save to make /wa/${slug || "..."} live)`;
  const phoneLine =
    destinationPhone && destinationPhone.replace(/\D/g, "").length >= 6
      ? `+${destinationPhone.replace(/\D/g, "")}`
      : "MISSING (ask user for their WhatsApp number or connected channel)";
  const stepLabel =
    editorTab === "widget"
      ? "Website Button"
      : editorTab === "rotator"
        ? "Team Sharing"
        : "Link & Message";

  return [
    `Active Screen: WhatsApp Link & Widget Studio · Step "${stepLabel}" (${rotatorIdLine}).`,
    `Current Draft: Name="${name || "(untitled)"}" | Slug="/wa/${slug || "..."}" | Status="${status ?? "active"}" | Phone=${phoneLine}`,
    `Pre-filled Message: "${(messageTemplate ?? "").trim() || "(empty)"}"`,
    `Team Sharing: ${operatorsCount ?? 0} rep(s) configured | Mode="${mode ?? "round_robin"}"`,
    `Website Button Design: embedStyle="${widgetDesign.embedStyle}", bubbleLayout="${widgetDesign.bubbleLayout}", showRepLabels=${widgetDesign.showRepLabels}, bubbleAnimation="${widgetDesign.bubbleAnimation}", position="${widgetDesign.position}", brandName="${widgetDesign.brandName}", greetingTitle="${widgetDesign.greetingTitle}", ctaLabel="${widgetDesign.ctaLabel}", accentColor="${widgetDesign.accentColor}", surfaceTone="${widgetDesign.surfaceTone}", useCustomCode=${widgetDesign.useCustomCode}.`,
    `Left-Rail Live Preview Tabs: Phone · QR (PNG/SVG download) · Bubble (defaults collapsed) · Card.`,
    stepGuide,
  ].join("\n");
}

export function prepareRotatorMutationPayload({
  workspaceId,
  editingLinkId,
  target,
  targetEditorTab,
  channelPhoneMap,
  primaryChannelPhone,
}: {
  workspaceId: Id<"workspaces">;
  editingLinkId: Id<"crmRotatorLinks"> | null;
  target: RotatorFormState;
  targetEditorTab: StudioTab;
  channelPhoneMap: Map<string, string>;
  primaryChannelPhone?: string;
}) {
  const resolvedName =
    target.name.trim() ||
    (targetEditorTab === "widget" ? target.widgetDesign.brandName.trim() : "") ||
    "WhatsApp Desk";
  const resolvedSlug = target.slug.trim() || slugify(resolvedName);
  if (!resolvedSlug) {
    return {
      ok: false as const,
      error: "Please enter a title and short link URL.",
    };
  }

  const partiallyFilledOp = target.operators.some(
    (op) =>
      (op.name.trim() && !op.phone.trim()) ||
      (!op.name.trim() && op.phone.trim()),
  );
  if (partiallyFilledOp) {
    return {
      ok: false as const,
      error: "Each team rep needs both a name and a WhatsApp number.",
      switchTab: "rotator" as const,
    };
  }

  const customOperators = target.operators.filter(
    (op) => op.name.trim() && op.phone.trim(),
  );
  const channelDigits =
    target.companyChannelId && target.companyChannelId !== "custom"
      ? channelPhoneMap.get(target.companyChannelId) ?? ""
      : "";
  const fallbackDigits = (
    channelDigits ||
    target.companyPhone.replace(/\D/g, "") ||
    primaryChannelPhone?.replace(/\D/g, "") ||
    ""
  ).replace(/\D/g, "");
  if (customOperators.length === 0 && fallbackDigits.length < 6) {
    return {
      ok: false as const,
      error:
        "Please enter a destination WhatsApp number or select a connected channel.",
    };
  }

  const finalOperators =
    customOperators.length > 0
      ? customOperators.map((op) => {
          const parsedWeight = Number(op.weight);
          return {
            id: op.id,
            ...(op.userId ? { userId: op.userId as Id<"users"> } : {}),
            name: op.name,
            phone: op.phone,
            active: op.active,
            weight:
              Number.isFinite(parsedWeight) && parsedWeight > 0
                ? parsedWeight
                : undefined,
            ...(op.roleLabel.trim() ? { roleLabel: op.roleLabel.trim() } : {}),
            ...(op.avatarStorageId
              ? { avatarStorageId: op.avatarStorageId as Id<"_storage"> }
              : {}),
          };
        })
      : [
          {
            id: "op_default",
            name: resolvedName,
            phone: fallbackDigits,
            active: true,
            weight: 1,
          },
        ];

  const selectedChannelId =
    target.companyChannelId && target.companyChannelId !== "custom"
      ? (target.companyChannelId as Id<"whatsappChannels">)
      : undefined;
  const wd = target.widgetDesign;
  const normalizedAccent = /^#[0-9a-fA-F]{6}$/.test(wd.accentColor.trim())
    ? wd.accentColor.trim()
    : DEFAULT_ROTATOR_WIDGET_DESIGN.accentColor;

  const resolvedBrandName =
    wd.brandName.trim() === DEFAULT_ROTATOR_WIDGET_DESIGN.brandName &&
    resolvedName !== DEFAULT_ROTATOR_WIDGET_DESIGN.brandName
      ? resolvedName
      : wd.brandName.trim() || resolvedName;

  return {
    ok: true as const,
    resolvedName,
    resolvedSlug,
    resolvedBrandName,
    normalizedAccent,
    args: {
      workspaceId,
      rotatorId: editingLinkId ?? undefined,
      name: resolvedName,
      slug: resolvedSlug,
      mode: target.mode,
      status: target.status,
      companyChannelId: selectedChannelId,
      companyPhone: (target.companyPhone.trim() || fallbackDigits) || undefined,
      operators: finalOperators,
      messageTemplate: target.messageTemplate.trim() || undefined,
      widgetDesign: {
        embedStyle: wd.embedStyle,
        position: wd.position,
        avatarType: wd.avatarType,
        avatarPreset: wd.avatarPreset,
        ...(wd.avatarStorageId
          ? { avatarStorageId: wd.avatarStorageId as Id<"_storage"> }
          : {}),
        brandName: resolvedBrandName,
        greetingTitle: wd.greetingTitle.trim() || undefined,
        greetingMessage: wd.greetingMessage.trim() || undefined,
        ctaLabel: wd.ctaLabel.trim() || undefined,
        accentColor: normalizedAccent,
        surfaceTone: wd.surfaceTone,
        showOnlineDot: wd.showOnlineDot,
        showOperatorAvatars: wd.showOperatorAvatars,
        bubbleLayout: wd.bubbleLayout,
        showRepLabels: wd.showRepLabels,
        bubbleAnimation: wd.bubbleAnimation,
        useCustomCode: wd.useCustomCode,
        ...(wd.customBubbleHtml.trim()
          ? { customBubbleHtml: wd.customBubbleHtml.trim() }
          : {}),
        ...(wd.customHtml.trim() ? { customHtml: wd.customHtml.trim() } : {}),
        ...(wd.customCss.trim() ? { customCss: wd.customCss.trim() } : {}),
      },
      tracking: trackingStateToMutationArg(target.tracking),
    },
  };
}
