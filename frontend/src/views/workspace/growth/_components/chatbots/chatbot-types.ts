import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api.js";
import type { BotAvatarCharacter } from "@/components/animated-bot-avatar.tsx";
import type {
  ChatbotPosition,
  ChatbotSurfaceTone,
} from "@/components/chatbot-widget-card.tsx";

export type StudioTab = "setup" | "appearance" | "install";
export type IntakeStatus = "active" | "paused";

export type ChatbotItem = FunctionReturnType<
  typeof api.chatbots.listChatbots
>[number];

export type ChatbotFormState = {
  name: string;
  slug: string;
  agentId: string;
  status: IntakeStatus;
  welcomeMessage: string;
  proactiveGreeting: string;
  proactiveDelaySeconds: number;
  starterPrompts: string[];
  leadCaptureEnabled: boolean;
  whatsappHandoffPhone: string;
  design: {
    avatarCharacter: BotAvatarCharacter;
    avatarStorageId?: string;
    avatarPreviewUrl?: string | null;
    animateAvatar: boolean;
    brandName: string;
    subtitle: string;
    accentColor: string;
    surfaceTone: ChatbotSurfaceTone;
    position: ChatbotPosition;
    showOnlineDot: boolean;
  };
};

/** Calm, flat clickable card styling aligned with Links, Forms, Briefs & Strategy Room. */
export const CLICKABLE_CARD_CLASSES =
  "w-full min-w-0 cursor-pointer rounded-xl border border-border/80 bg-card text-left transition-colors hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Calm Left Blue-Strip Pill tab styling for horizontal menus. */
export const CALM_PILL_TAB_BASE =
  "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
export const CALM_PILL_TAB_ACTIVE =
  "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]";
export const CALM_PILL_TAB_INACTIVE =
  "font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground";

export const STUDIO_TAB_LABELS: Record<StudioTab, string> = {
  setup: "Agent & Greeting",
  appearance: "Look & Avatar",
  install: "Embed & Chats",
};

export const ACCENT_SWATCHES = [
  "#16a34a",
  "#0ea5e9",
  "#6366f1",
  "#0d9488",
  "#f59e0b",
  "#ec4899",
  "#18181b",
] as const;

export const SURFACE_TONES: ReadonlyArray<{
  id: ChatbotSurfaceTone;
  label: string;
}> = [
  { id: "light", label: "Light" },
  { id: "warm", label: "Warm" },
  { id: "dark", label: "Dark" },
];

export const PROACTIVE_DELAY_OPTIONS = [
  { value: "0", label: "Instant" },
  { value: "3", label: "After 3 sec" },
  { value: "8", label: "After 8 sec" },
  { value: "-1", label: "Off" },
] as const;

export type ChatbotStarterTemplate = {
  id: string;
  title: string;
  summary: string;
  name: string;
  slug: string;
  welcomeMessage: string;
  proactiveGreeting: string;
  proactiveDelaySeconds: number;
  starterPrompts: string[];
  leadCaptureEnabled: boolean;
  accentColor: string;
  surfaceTone: ChatbotSurfaceTone;
  avatarCharacter: Exclude<BotAvatarCharacter, "upload">;
  subtitle: string;
  recommendedStart?: boolean;
};

export const CHATBOT_STARTER_TEMPLATES: readonly ChatbotStarterTemplate[] = [
  {
    id: "sales_assistant",
    title: "Sales Assistant",
    summary: "Answers pricing questions and saves warm leads to your CRM.",
    name: "Sales Assistant",
    slug: "sales-assistant",
    welcomeMessage:
      "Hi there! Ask me about our packages, pricing, or how to get started.",
    proactiveGreeting: "Need pricing or a quick quote?",
    proactiveDelaySeconds: 3,
    starterPrompts: [
      "What are your packages & pricing?",
      "Which plan fits my business best?",
      "Can I get a custom quote?",
    ],
    leadCaptureEnabled: true,
    accentColor: "#16a34a",
    surfaceTone: "light",
    avatarCharacter: "nova",
    subtitle: "Replies instantly with AI",
    recommendedStart: true,
  },
  {
    id: "faq_helper",
    title: "FAQ Helper",
    summary: "Gives instant answers on hours, shipping, returns, and policies.",
    name: "FAQ Helper",
    slug: "faq-helper",
    welcomeMessage:
      "Hello! I can quickly answer common questions about our products, delivery, and policies.",
    proactiveGreeting: "Have a quick question?",
    proactiveDelaySeconds: 8,
    starterPrompts: [
      "What are your opening hours?",
      "How does shipping or delivery work?",
      "What is your return policy?",
    ],
    leadCaptureEnabled: false,
    accentColor: "#6366f1",
    surfaceTone: "light",
    avatarCharacter: "pixel",
    subtitle: "Instant answers 24/7",
  },
  {
    id: "booking_concierge",
    title: "Booking Concierge",
    summary: "Helps visitors pick a time and leave details for appointments.",
    name: "Booking Concierge",
    slug: "booking-concierge",
    welcomeMessage:
      "Welcome! Tell me what you would like to book and your preferred day or time.",
    proactiveGreeting: "Want to book a quick session?",
    proactiveDelaySeconds: 3,
    starterPrompts: [
      "Can I book a consultation?",
      "What times are available this week?",
      "How do I reschedule my booking?",
    ],
    leadCaptureEnabled: true,
    accentColor: "#0d9488",
    surfaceTone: "warm",
    avatarCharacter: "aria",
    subtitle: "Personal booking assistant",
  },
  {
    id: "support_triage",
    title: "Support Triage",
    summary: "Solves routine issues first and hands complex cases to WhatsApp.",
    name: "Support Triage",
    slug: "support-triage",
    welcomeMessage:
      "Hi! Tell me what you need help with and I will do my best to sort it out right away.",
    proactiveGreeting: "Need a hand with something?",
    proactiveDelaySeconds: 3,
    starterPrompts: [
      "I need help with an existing order",
      "Something is not working properly",
      "Connect me with a human specialist",
    ],
    leadCaptureEnabled: true,
    accentColor: "#0ea5e9",
    surfaceTone: "dark",
    avatarCharacter: "pulse",
    subtitle: "24/7 customer support",
  },
] as const;

export function createInitialChatbotFormState(
  bot?: ChatbotItem | null,
  fallbackAgentId?: string,
): ChatbotFormState {
  if (!bot) {
    return {
      name: "",
      slug: "",
      agentId: fallbackAgentId ?? "",
      status: "active",
      welcomeMessage:
        "Hi there! Ask me anything about our products, pricing, or availability.",
      proactiveGreeting: "Hi! Have a quick question?",
      proactiveDelaySeconds: 3,
      starterPrompts: [
        "What are your packages & pricing?",
        "Can I book a consultation?",
      ],
      leadCaptureEnabled: true,
      whatsappHandoffPhone: "",
      design: {
        avatarCharacter: "nova",
        avatarStorageId: undefined,
        avatarPreviewUrl: null,
        animateAvatar: true,
        brandName: "AI Concierge",
        subtitle: "Replies instantly with AI",
        accentColor: "#16a34a",
        surfaceTone: "light",
        position: "bottom_right",
        showOnlineDot: true,
      },
    };
  }

  return {
    name: bot.name,
    slug: bot.slug,
    agentId: bot.agentId ?? "",
    status: bot.status,
    welcomeMessage: bot.welcomeMessage,
    proactiveGreeting: bot.proactiveGreeting ?? "",
    proactiveDelaySeconds: bot.proactiveDelaySeconds ?? 3,
    starterPrompts: bot.starterPrompts ?? [],
    leadCaptureEnabled: bot.leadCaptureEnabled,
    whatsappHandoffPhone: bot.whatsappHandoffPhone ?? "",
    design: {
      avatarCharacter: bot.design.avatarCharacter,
      avatarStorageId: bot.design.avatarStorageId,
      avatarPreviewUrl: bot.avatarUrl ?? null,
      animateAvatar: bot.design.animateAvatar,
      brandName: bot.design.brandName ?? bot.name,
      subtitle: bot.design.subtitle ?? "",
      accentColor: bot.design.accentColor,
      surfaceTone: bot.design.surfaceTone,
      position: bot.design.position,
      showOnlineDot: bot.design.showOnlineDot,
    },
  };
}

export function createStarterChatbotFormState(
  template: ChatbotStarterTemplate,
  fallbackAgentId?: string,
): ChatbotFormState {
  return {
    name: template.name,
    slug: template.slug,
    agentId: fallbackAgentId ?? "",
    status: "active",
    welcomeMessage: template.welcomeMessage,
    proactiveGreeting: template.proactiveGreeting,
    proactiveDelaySeconds: template.proactiveDelaySeconds,
    starterPrompts: [...template.starterPrompts],
    leadCaptureEnabled: template.leadCaptureEnabled,
    whatsappHandoffPhone: "",
    design: {
      avatarCharacter: template.avatarCharacter,
      avatarStorageId: undefined,
      avatarPreviewUrl: null,
      animateAvatar: true,
      brandName: template.name,
      subtitle: template.subtitle,
      accentColor: template.accentColor,
      surfaceTone: template.surfaceTone,
      position: "bottom_right",
      showOnlineDot: true,
    },
  };
}

export const CHATBOT_STUDIO_STEP_GUIDE = [
  "Guided Step-by-Step Workflow (use plain English — 1 to 2 short questions per turn):",
  "  - Draft first as an unsaved preview: call `design_website_chatbot` with `saveDraft` omitted/false so the owner sees the bot live right away with 1-click Undo. Never claim it is live or saved until they save or click Create/Save.",
  "  1. Agent & Greeting: confirm the assigned Flowkestra Agent, welcome message, teaser bubble & timing, quick starter buttons, optional lead capture, and optional WhatsApp handoff phone.",
  "  2. Look & Avatar: confirm the animated avatar character, brand name/subtitle, accent color, surface tone (light / warm / dark), corner position, and online dot.",
  "  3. Embed & Chats: once saved, share the `/chat/<slug>` link or paste the Website Embed Code right before `</body>` on their site, and monitor visitor chats and captured leads.",
].join("\n");

export type ChatbotsHubSummaryItem = {
  name: string;
  slug: string;
  status: IntakeStatus;
  agentName: string;
  sessionCount: number;
  leadCount: number;
};

function formatChatbotPublicUrl(slug: string, origin?: string): string {
  const cleanSlug = slug.trim();
  const path = cleanSlug ? `/chat/${cleanSlug}` : "/chat/(unset)";
  const base = origin?.trim().replace(/\/+$/, "") ?? "";
  return base && cleanSlug ? `${base}${path}` : path;
}

function formatProactiveDelayLabel(delaySeconds: number): string {
  const match = PROACTIVE_DELAY_OPTIONS.find(
    (opt) => opt.value === String(delaySeconds),
  );
  if (match) return match.label;
  if (delaySeconds < 0) return "Off";
  if (delaySeconds === 0) return "Instant";
  return `After ${delaySeconds} sec`;
}

export function buildChatbotsHubContextSummary(
  items: ReadonlyArray<ChatbotsHubSummaryItem> | undefined,
  origin?: string,
): string {
  const list = items ?? [];
  const activeCount = list.filter((item) => item.status === "active").length;
  const pausedCount = list.length - activeCount;
  const totalChats = list.reduce((sum, item) => sum + (item.sessionCount || 0), 0);
  const totalLeads = list.reduce((sum, item) => sum + (item.leadCount || 0), 0);

  const topSummary =
    list.length > 0
      ? list
          .slice(0, 6)
          .map((item) => {
            const url = formatChatbotPublicUrl(item.slug, origin);
            const agent = item.agentName.trim() || "Unassigned agent";
            return `${item.name || "(untitled)"} (${url}, agent: ${agent}, ${item.status}, ${item.sessionCount} chats, ${item.leadCount} leads)`;
          })
          .join("; ")
      : "none yet";

  return [
    `Active Screen: AI Chatbots Overview (${list.length} total — ${activeCount} active, ${pausedCount} paused; ${totalChats} total chats, ${totalLeads} total leads).`,
    `Top Bots: ${topSummary}.`,
    "The user can ask GIA to create a Sales Assistant, FAQ Helper, or Support & Booking bot with WhatsApp handoff — call `design_website_chatbot` right away to open the studio with sensible unsaved defaults.",
    CHATBOT_STUDIO_STEP_GUIDE,
  ].join("\n");
}

export function buildChatbotStudioContextSummary(input: {
  formState: ChatbotFormState;
  assignedAgentName: string;
  editorTab: StudioTab;
  isSaved: boolean;
  isDirty: boolean;
  sessionCount?: number;
  leadCount?: number;
  origin?: string;
}): string {
  const {
    formState,
    assignedAgentName,
    editorTab,
    isSaved,
    isDirty,
    sessionCount,
    leadCount,
    origin,
  } = input;

  const stepLabel = STUDIO_TAB_LABELS[editorTab] ?? editorTab;
  const publicUrl = formatChatbotPublicUrl(formState.slug, origin);
  const statusLabel = formState.status === "active" ? "Active" : "Paused";
  const agentLabel = assignedAgentName.trim() || "Not assigned yet";

  const saveStateLine = isSaved
    ? isDirty
      ? `saved bot with unsaved edits (owner must click Save to update ${publicUrl})`
      : `saved (${publicUrl})`
    : `new unsaved draft (owner must click Create/Save before ${publicUrl} is live)`;

  const welcomePreview = formState.welcomeMessage.trim().slice(0, 180) || "(empty)";
  const delayLabel = formatProactiveDelayLabel(formState.proactiveDelaySeconds);
  const teaserText = formState.proactiveGreeting.trim().slice(0, 140);
  const teaserLine =
    formState.proactiveDelaySeconds < 0
      ? "Off"
      : teaserText
        ? `"${teaserText}" (${delayLabel})`
        : `(empty — ${delayLabel})`;

  const prompts = formState.starterPrompts
    .map((prompt) => prompt.trim())
    .filter(Boolean);
  const promptsLine = prompts.length > 0 ? prompts.join(" | ") : "none";

  const handoffPhone = formState.whatsappHandoffPhone.trim();
  const handoffLine = handoffPhone || "not set";
  const cornerLabel =
    formState.design.position === "bottom_left" ? "Bottom left" : "Bottom right";

  const missingDetails: string[] = [];
  if (!formState.name.trim()) missingDetails.push("missing bot name");
  if (!formState.slug.trim()) missingDetails.push("missing URL slug");
  if (!formState.agentId.trim() || !assignedAgentName.trim()) {
    missingDetails.push("missing assigned Flowkestra Agent");
  }
  if (!formState.welcomeMessage.trim()) missingDetails.push("missing welcome message");
  if (prompts.length === 0) missingDetails.push("no starter buttons yet");
  if (!handoffPhone) missingDetails.push("WhatsApp handoff not set (optional)");
  if (!isSaved) missingDetails.push("unsaved draft — not live yet");
  else if (isDirty) missingDetails.push("unsaved edits — click Save to publish updates");

  const lines = [
    `Active Screen: AI Chatbot Studio · Step "${stepLabel}" (${saveStateLine}).`,
    `Bot: Name="${formState.name.trim() || "(untitled)"}" | URL="${publicUrl}" | Status="${statusLabel}" | Assigned Flowkestra Agent="${agentLabel}".`,
    `Greeting: Welcome="${welcomePreview}" | Teaser Bubble=${teaserLine}.`,
    `Starter Buttons (${prompts.length}): ${promptsLine}.`,
    `Leads & Handoff: Lead Capture=${formState.leadCaptureEnabled ? "on" : "off"} | WhatsApp Handoff=${handoffLine}.`,
    `Look & Avatar: character="${formState.design.avatarCharacter}" | animation=${formState.design.animateAvatar ? "on" : "off"} | brandName="${formState.design.brandName.trim() || "(empty)"}" | subtitle="${formState.design.subtitle.trim() || "(empty)"}" | accent="${formState.design.accentColor}" | surfaceTone="${formState.design.surfaceTone}" | corner="${cornerLabel}" | onlineDot=${formState.design.showOnlineDot ? "on" : "off"}.`,
  ];

  if (sessionCount !== undefined || leadCount !== undefined) {
    lines.push(
      `Activity: ${sessionCount ?? 0} chats | ${leadCount ?? 0} captured leads.`,
    );
  }

  lines.push(
    `Checks / Missing Details: ${missingDetails.length > 0 ? missingDetails.join("; ") : "all core details look ready"}.`,
    CHATBOT_STUDIO_STEP_GUIDE,
  );

  return lines.join("\n").slice(0, 4000);
}
