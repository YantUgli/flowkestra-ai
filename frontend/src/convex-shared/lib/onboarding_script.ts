import type { ToolDefinition } from "./gateway";

export const ADMIN_ONBOARDING_QUESTIONS = [
  {
    id: "q1_business",
    question:
      "Do you have a company website I can read? Or in 1–2 sentences, what does your business do and who are your main customers (businesses, individuals, or both)?",
    why: "If they share a URL, scan it automatically. Otherwise capture what the company actually does in their own words.",
  },
  {
    id: "q2_offerings",
    question:
      "What are the main products, services, or packages people ask you about most?",
    why: "Skip automatically if already clear from the website. Powers tailored sample data, drafts, and replies.",
  },
  {
    id: "q3_goal",
    question:
      "What's your #1 goal or biggest bottleneck to solve over the next 90 days?",
    why: "Sets the Primary Company Goal so GIA prioritizes the right screens and workflows.",
  },
  {
    id: "q4_voice_guardrails",
    question:
      "How should your team sound (tone and language)? And is there anything AI should never do without your approval — like quoting custom discounts, making legal commitments, or messaging clients directly?",
    why: "Creates Brand Voice & Guardrails in Company Vault → Rules & Brand Voice.",
  },
] as const;

export const MEMBER_ONBOARDING_QUESTIONS = [
  {
    id: "m1_role",
    question:
      "Welcome to [Company]! What's your role here, and what kind of day-to-day work do you handle?",
    why: "Captures the team member's role for Personal Preferences.",
  },
  {
    id: "m2_style",
    question:
      "How do you prefer AI teammates to communicate with you—short bullets or detailed explanations, and in which language?",
    why: "Captures communication style and language preferences privately.",
  },
] as const;

function formatGiaIntro(giaName?: string): string {
  const name = giaName?.trim();
  if (!name || name.toLowerCase() === "gia") {
    return "I'm **GIA**, your Growth Intelligent Assistant";
  }
  return `I'm **${name}**, your Growth Intelligent Assistant`;
}

export function buildAdminGreeting(companyName: string, giaName?: string): string {
  return [
    `Hi! Welcome to **${companyName}** — ${formatGiaIntro(giaName)}. Let's get your workspace tailored to your business with 4 quick questions.`,
    "",
    `**Question 1 of 4:** ${ADMIN_ONBOARDING_QUESTIONS[0].question}`,
  ].join("\n");
}

export function buildCompanyInterviewGreeting(companyName: string, giaName?: string): string {
  return [
    `Welcome to **${companyName}**! ${formatGiaIntro(giaName)}.`,
    "",
    "Let's spend 2 minutes on **4 quick questions** so I can tailor your workspace, Knowledge Vault, and suggestions to how your business really works.",
    "",
    `**Question 1 of 4:** ${ADMIN_ONBOARDING_QUESTIONS[0].question}`,
  ].join("\n");
}

export function buildWorkspaceReadyGreeting(
  companyName: string,
  giaName?: string,
  hasSampleData = true,
): string {
  const setupLine = hasSampleData
    ? `I've set up **${companyName}** with your company profile, Knowledge Vault, starter AI teammate, and tailored sample data so you can explore right away.`
    : `I've set up **${companyName}** with your company profile, Knowledge Vault, and starter AI teammate — ready for your real data.`;
  return [
    `Welcome to **${companyName}**! ${formatGiaIntro(giaName)}.`,
    "",
    setupLine,
    "",
    "Here are a few easy places to start:",
    "- Open **Sales & Operations** to explore your Inbox, Pipeline, and Booking Calendar — ask me anytime to rename tabs or adjust stages to fit your team.",
    `- Head to **Settings → Company Defaults** whenever you're ready to connect WhatsApp & Google${hasSampleData ? " or clear sample data in one click" : ""}.`,
    "- Ask me right here anytime for a quick tour, a marketing campaign, or to hire your next AI teammate.",
  ].join("\n");
}

export function buildMemberGreeting(companyName: string, giaName?: string): string {
  const firstQ = MEMBER_ONBOARDING_QUESTIONS[0].question.replace("[Company]", companyName);
  return [
    `Hi! ${formatGiaIntro(giaName)}. Your Admin has already set up **${companyName}**'s shared knowledge and rules, so we'll just take a minute to personalize your workspace.`,
    "",
    `**Question 1 of 2:** ${firstQ}`,
  ].join("\n");
}

export type TourCursorWaypoint = {
  textMatch: string;
  thought: string;
};

export type OnboardingTryActionKind =
  | "scan_business"
  | "billing_act_demo"
  | "meeting_text_block"
  | "invite_highlight"
  | "ga_html_card"
  | "present_demo";

export type TourStopDef = {
  key: string;
  pageKey?: TourPageKey;
  route: string;
  targetBillingRoute?: string;
  label: string;
  blurb: string;
  chatCopy: string;
  navigationSummary: string;
  cursorWaypoints: TourCursorWaypoint[];
  tryActionKind?: OnboardingTryActionKind;
  tryLabel?: string;
  samplePrompt?: string;
  speakerRole?: "gia";
  isFinal?: boolean;
};

export const ADMIN_GUIDED_TOUR_STOPS: ReadonlyArray<TourStopDef> = [
  {
    key: "sales_ops",
    pageKey: "sales_ops",
    route: "/sales-ops?tab=inbox",
    label: "Sales & Operations",
    speakerRole: "gia",
    blurb: [
      "Welcome aboard! I'm **GIA**, and I'll walk you through your workspace in 7 quick stops.",
      "First up is **Sales & Operations** — your home for customer WhatsApp chats in **Inbox**, deals in **Pipeline**, **Contacts**, **Booking Calendar**, **Catalog**, and **Automations**.",
      "Ask me in this right pane anytime to rename tabs or adjust your Pipeline stages to fit your team!",
    ].join("\n"),
    chatCopy: [
      "Welcome aboard! I'm **GIA**, and I'll walk you through your workspace in 7 quick stops.",
      "First up is **Sales & Operations** — your home for customer WhatsApp chats in **Inbox**, deals in **Pipeline**, **Contacts**, **Booking Calendar**, **Catalog**, and **Automations**.",
      "Ask me in this right pane anytime to rename tabs or adjust your Pipeline stages to fit your team!",
    ].join("\n"),
    navigationSummary:
      "Manage customer WhatsApp chats in **Inbox**, track deals in **Pipeline**, and schedule sessions in **Booking Calendar**.",
    cursorWaypoints: [
      {
        textMatch: "Pipeline",
        thought: "Track leads and deals across your custom stages in Pipeline.",
      },
    ],
  },
  {
    key: "marketing",
    pageKey: "marketing",
    route: "/marketing?tab=overview",
    label: "Marketing",
    speakerRole: "gia",
    blurb: [
      "Next is **Marketing** — where your growth plan turns into real leads.",
      "Use **Strategy Room** for research & plans, **Campaigns** to build 4-step funnels, plus **Forms**, **Links**, **AI Chatbot**, and **Broadcasts**.",
      "Everything flows straight into **Sales & Operations** automatically!",
    ].join("\n"),
    chatCopy: [
      "Next is **Marketing** — where your growth plan turns into real leads.",
      "Use **Strategy Room** for research & plans, **Campaigns** to build 4-step funnels, plus **Forms**, **Links**, **AI Chatbot**, and **Broadcasts**.",
      "Everything flows straight into **Sales & Operations** automatically!",
    ].join("\n"),
    navigationSummary:
      "Plan in **Strategy Room**, launch funnels in **Campaigns**, and capture leads with **Forms**, **Links**, and **AI Chatbot**.",
    cursorWaypoints: [
      {
        textMatch: "Campaigns",
        thought: "Build complete 4-step marketing funnels with GIA in Campaigns.",
      },
    ],
  },
  {
    key: "creative_social",
    pageKey: "creative_social",
    route: "/creative-social?tab=landing",
    label: "Creative & Social Media",
    speakerRole: "gia",
    blurb: [
      "Here is **Creative & Social Media** — your brand studio.",
      "Build **Landing Pages** matched to your brand, design posts and carousels in **Media Studio**, and schedule them on your **Posting Calendar**.",
      "Just tell me your offer on the right and I'll draft pages or posts live for you!",
    ].join("\n"),
    chatCopy: [
      "Here is **Creative & Social Media** — your brand studio.",
      "Build **Landing Pages** matched to your brand, design posts and carousels in **Media Studio**, and schedule them on your **Posting Calendar**.",
      "Just tell me your offer on the right and I'll draft pages or posts live for you!",
    ].join("\n"),
    navigationSummary:
      "Design **Landing Pages**, create posts in **Media Studio**, and schedule your week in **Posting Calendar**.",
    cursorWaypoints: [
      {
        textMatch: "Media Studio",
        thought: "Create brand-matched social posts and carousels in Media Studio.",
      },
    ],
  },
  {
    key: "agents_roster",
    pageKey: "agents_roster",
    route: "/agents",
    label: "AI Team",
    speakerRole: "gia",
    blurb: [
      "Welcome to your **AI Team** — headquarters for every AI specialist working with you.",
      "Check **GIA's Briefing** for daily health tips, click any teammate to adjust their job, or click **Hire New Agent** whenever you want to add a new specialist.",
      "New teammates always start **Paused** so you can test them first before turning them on!",
    ].join("\n"),
    chatCopy: [
      "Welcome to your **AI Team** — headquarters for every AI specialist working with you.",
      "Check **GIA's Briefing** for daily health tips, click any teammate to adjust their job, or click **Hire New Agent** whenever you want to add a new specialist.",
      "New teammates always start **Paused** so you can test them first before turning them on!",
    ].join("\n"),
    navigationSummary:
      "Click **Hire New Agent** to add a specialist, or select any teammate to adjust their Job Description and rules.",
    cursorWaypoints: [
      {
        textMatch: "Hire New Agent",
        thought: "Click Hire New Agent to add a new AI specialist anytime.",
      },
    ],
  },
  {
    key: "company_brain",
    pageKey: "company_brain",
    route: "/knowledge",
    label: "Company Vault",
    speakerRole: "gia",
    blurb: [
      "This is your **Company Vault** — the shared Knowledge Base for your entire AI team.",
      "Upload brochures, price lists, and templates under **Docs & Templates**, set tone and approval limits under **Rules & Brand Voice**, and review saved facts in **Memory**.",
      "Everything stored here keeps every AI reply accurate and on-brand!",
    ].join("\n"),
    chatCopy: [
      "This is your **Company Vault** — the shared Knowledge Base for your entire AI team.",
      "Upload brochures, price lists, and templates under **Docs & Templates**, set tone and approval limits under **Rules & Brand Voice**, and review saved facts in **Memory**.",
      "Everything stored here keeps every AI reply accurate and on-brand!",
    ].join("\n"),
    navigationSummary:
      "Keep AI replies accurate using **Docs & Templates**, **Active Knowledge**, **Rules & Brand Voice**, and **Memory**.",
    cursorWaypoints: [
      {
        textMatch: "Rules & Brand Voice",
        thought: "Set your brand voice and human-approval rules here.",
      },
    ],
  },
  {
    key: "company_defaults",
    pageKey: "company_defaults",
    route: "/settings?tab=defaults",
    label: "Settings · Ready to Go Live",
    speakerRole: "gia",
    blurb: [
      "Here in **Settings → Company Defaults**, **Ready to Go Live** keeps your launch steps in one place.",
      "Connect **WhatsApp & Google**, click **Scan Website / Upload Docs** anytime your offers change, or clear **Sample Data** in one click when you're ready for real customers.",
      "You can also toggle sidebar departments under **Workspace Modules**.",
    ].join("\n"),
    chatCopy: [
      "Here in **Settings → Company Defaults**, **Ready to Go Live** keeps your launch steps in one place.",
      "Connect **WhatsApp & Google**, click **Scan Website / Upload Docs** anytime your offers change, or clear **Sample Data** in one click when you're ready for real customers.",
      "You can also toggle sidebar departments under **Workspace Modules**.",
    ].join("\n"),
    navigationSummary:
      "Connect WhatsApp & Google, refresh your company info with **Scan Website / Upload Docs**, or clear **Sample Data** anytime.",
    tryActionKind: "scan_business",
    tryLabel: "Scan Website / Upload Docs",
    cursorWaypoints: [
      {
        textMatch: "Scan Website / Upload Docs",
        thought: "Refresh your company info from your website or brochures anytime.",
      },
    ],
  },
  {
    key: "business_overview",
    pageKey: "business_overview",
    route: "",
    label: "Business Overview",
    speakerRole: "gia",
    isFinal: true,
    blurb: [
      "And finally — **Business Overview**, your daily home screen!",
      "Check live pipeline numbers, items needing your attention, and 1-click approvals at a glance.",
      "You're all set — click **Finish Onboarding** below whenever you're ready to dive in!",
    ].join("\n"),
    chatCopy: [
      "And finally — **Business Overview**, your daily home screen!",
      "Check live pipeline numbers, items needing your attention, and 1-click approvals at a glance.",
      "You're all set — click **Finish Onboarding** below whenever you're ready to dive in!",
    ].join("\n"),
    navigationSummary:
      "Check live KPIs, **Needs Attention** alerts, and quick launch actions from your home screen.",
    cursorWaypoints: [
      {
        textMatch: "Open Sales & Ops",
        thought: "Jump straight into Sales & Operations from your daily home screen.",
      },
    ],
  },
];

export const MEMBER_GUIDED_TOUR_STOPS: ReadonlyArray<TourStopDef> = [
  {
    key: "meeting_intro",
    pageKey: "meeting_room",
    route: "/meeting/live",
    label: "The Meeting Room",
    speakerRole: "gia",
    blurb: [
      "Welcome to **The Meeting Room**!",
      "Ask any AI teammate in this right panel to draft ideas or build cards onto the **Interactive Screen**.",
      "Toggle **Act** ON at the top whenever you want AI to take hands-on actions for you!",
    ].join("\n"),
    chatCopy: [
      "Welcome to **The Meeting Room**!",
      "Ask any AI teammate in this right panel to draft ideas or build cards onto the **Interactive Screen**.",
      "Toggle **Act** ON at the top whenever you want AI to take hands-on actions for you!",
    ].join("\n"),
    navigationSummary:
      "Type a request in the **right-hand AI panel** to create boards or drafts on the **Interactive Screen**.",
    cursorWaypoints: [
      { textMatch: "Act", thought: "Turn Act ON for live AI actions and screen building." },
      { textMatch: "Interactive Screen", thought: "Interactive Screen — shared visual workspace." },
    ],
  },
  {
    key: "company_brain",
    pageKey: "company_brain",
    route: "/knowledge",
    label: "Company Vault",
    speakerRole: "gia",
    blurb: [
      "This is your **Company Vault** — your team's shared Knowledge Base.",
      "Browse approved docs, brand templates, and saved company facts anytime.",
      "It keeps every AI answer grounded in your company's verified info!",
    ].join("\n"),
    chatCopy: [
      "This is your **Company Vault** — your team's shared Knowledge Base.",
      "Browse approved docs, brand templates, and saved company facts anytime.",
      "It keeps every AI answer grounded in your company's verified info!",
    ].join("\n"),
    navigationSummary:
      "Browse **Docs & Templates**, **Active Knowledge**, **Rules & Brand Voice**, and **Memory** for verified company info.",
    cursorWaypoints: [
      { textMatch: "Docs & Templates", thought: "Verified company brochures & guides." },
      { textMatch: "Rules & Brand Voice", thought: "Company tone & guidelines." },
    ],
  },
  {
    key: "personal_settings",
    pageKey: "personal_settings",
    route: "/account",
    label: "Personal Settings",
    speakerRole: "gia",
    isFinal: true,
    blurb: [
      "Finally, **Personal Settings** stores your private briefing style and preferred language.",
      "Only you can see or edit these preferences, and your AI team follows them everywhere.",
      "Click **Finish Onboarding** below whenever you're ready to roll!",
    ].join("\n"),
    chatCopy: [
      "Finally, **Personal Settings** stores your private briefing style and preferred language.",
      "Only you can see or edit these preferences, and your AI team follows them everywhere.",
      "Click **Finish Onboarding** below whenever you're ready to roll!",
    ].join("\n"),
    navigationSummary:
      "Review or edit your private briefing style and preferred language anytime.",
    cursorWaypoints: [
      { textMatch: "Personal Settings", thought: "Personal Settings — private briefing & language preferences." },
    ],
  },
];

/** Unified alias for the 14-stop Admin onboarding flow. */
export const GUIDED_TOUR_STOPS = ADMIN_GUIDED_TOUR_STOPS;

export function getTourStops(isAdmin: boolean): ReadonlyArray<TourStopDef> {
  return isAdmin ? ADMIN_GUIDED_TOUR_STOPS : MEMBER_GUIDED_TOUR_STOPS;
}

export function isMeetingTourRoute(route?: string | null): boolean {
  const normalized = (route ?? "").trim().split("?")[0]?.replace(/\/+$/, "") ?? "";
  return normalized === "/meeting" || normalized === "/meeting/live";
}

function normalizeLegacyTourRoute(route: string): string {
  const trimmed = route.trim();
  if (trimmed === "/meeting") return "/meeting/live";
  if (trimmed === "/sops" || trimmed === "/sops?tab=rules" || trimmed === "/rules") {
    return "/knowledge?tab=rules";
  }
  if (trimmed === "/governance") return "/settings?tab=audits";
  return trimmed;
}

export function findTourStopIndex(
  stops: ReadonlyArray<TourStopDef>,
  routeOrPage: string,
): number {
  const normalized = normalizeLegacyTourRoute(routeOrPage);
  const idx = stops.findIndex(
    (s) => s.key === normalized || s.pageKey === normalized || s.route === normalized,
  );
  return idx >= 0 ? idx : 0;
}

export const TOUR_COMPLETION_MESSAGE =
  "Tour complete! You're ready to roll — ask GIA in the right pane anytime you need a hand.";

export function findTourStopIndexByRoute(
  route?: string,
  stops: ReadonlyArray<TourStopDef> = GUIDED_TOUR_STOPS,
): number {
  const normalized = normalizeLegacyTourRoute(route ?? "");
  const idx = stops.findIndex((s) => s.route === normalized);
  return idx >= 0 ? idx : 0;
}

export function findTourStopIndexByPage(
  page: string,
  stops: ReadonlyArray<TourStopDef> = GUIDED_TOUR_STOPS,
): number {
  const idx = stops.findIndex(
    (s) =>
      s.key === page ||
      s.pageKey === page ||
      (page in TOUR_PAGE_ROUTES && s.route === TOUR_PAGE_ROUTES[page as TourPageKey]),
  );
  return idx >= 0 ? idx : -1;
}

export const TOUR_PAGE_ROUTES = {
  company_defaults: "/settings?tab=defaults",
  billing_demo: "/settings?tab=billing",
  meeting_room: "/meeting/live",
  business_overview: "",
  company_brain: "/knowledge",
  playbooks_rules: "/knowledge?tab=rules",
  activity_audits: "/settings?tab=audits",
  project_suites: "/rooms",
  marketing: "/marketing",
  creative_social: "/creative-social",
  sales_ops: "/sales-ops",
  back_office: "/back-office",
  omni_growth: "/sales-ops",
  agents_roster: "/agents",
  team_permissions: "/settings?tab=team",
  settings: "/settings",
  billing: "/settings?tab=billing",
  personal_settings: "/account",
} as const;

export const TOUR_PAGE_LABELS: Record<keyof typeof TOUR_PAGE_ROUTES, string> = {
  company_defaults: "Company Defaults",
  billing_demo: "Billing & Plan",
  meeting_room: "Meeting Room",
  business_overview: "Business Overview",
  company_brain: "Knowledge Base",
  playbooks_rules: "Playbooks & Rules",
  activity_audits: "Activity & Audits",
  project_suites: "Project Suites",
  marketing: "Marketing",
  creative_social: "Creative & Social Media",
  sales_ops: "Sales & Operations",
  back_office: "Back Office",
  omni_growth: "Sales & Operations",
  agents_roster: "Agents Roster",
  team_permissions: "Team & Permissions",
  settings: "Settings",
  billing: "Billing & Plan",
  personal_settings: "Personal Settings",
};

export type TourPageKey = keyof typeof TOUR_PAGE_ROUTES;

export const NAVIGATE_WORKSPACE_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "navigate_workspace",
    description:
      "Jump the user's screen directly to a main workspace page in Follow-Me Mode (and continue onboarding when active).",
    parameters: {
      type: "object",
      properties: {
        page: {
          type: "string",
          enum: [
            "company_defaults",
            "billing_demo",
            "meeting_room",
            "business_overview",
            "company_brain",
            "playbooks_rules",
            "activity_audits",
            "project_suites",
            "marketing",
            "creative_social",
            "sales_ops",
            "back_office",
            "omni_growth",
            "agents_roster",
            "team_permissions",
            "settings",
            "billing",
            "personal_settings",
          ],
          description:
            "Target main workspace page to navigate to. When startTour is true, the tour always begins at Step 1 (Sales & Operations for admins, Meeting Room for members).",
        },
        startTour: {
          type: "boolean",
          description:
            "Set true when starting the live Follow-Me Guided Tour from Step 1 (always begins at the first stop regardless of the current page).",
        },
        finishTour: {
          type: "boolean",
          description:
            "Set true on the final stop (business_overview for admins or personal_settings for members) or when ending onboarding.",
        },
        tourIntro: {
          type: "string",
          description:
            "When startTour is true, a friendly Step 1 welcome message shown inside the right-hand GIA panel upon arrival.",
        },
      },
      required: ["page"],
    },
  },
};

export function buildTourSystemPrompt(args: {
  companyName: string;
  isAdmin: boolean;
  currentRoute?: string;
  stopIndex?: number;
}): string {
  const stops = getTourStops(args.isAdmin);
  const idx =
    typeof args.stopIndex === "number" &&
    args.stopIndex >= 0 &&
    args.stopIndex < stops.length
      ? args.stopIndex
      : findTourStopIndexByRoute(args.currentRoute, stops);
  const currentStop = stops[idx];
  const nextStop = stops[idx + 1];
  const isFinalStop = idx === stops.length - 1;
  const finalPageKey =
    stops[stops.length - 1]?.pageKey ??
    (stops[stops.length - 1]?.key as TourPageKey) ??
    "business_overview";
  const nextPageKey = nextStop?.pageKey ?? (nextStop?.key as TourPageKey | undefined);

  const stopList = stops
    .map(
      (s, i) =>
        `  ${i + 1}. \`${s.key}\` (${s.label})${i === idx ? "  <-- YOU ARE HERE" : ""}`,
    )
    .join("\n");

  return [
    `## Active Onboarding Walkthrough (GIA & Participating Specialists — Strict ${stops.length}-Step Script)`,
    `Company: ${args.companyName} (${args.isAdmin ? "Admin" : "Team Member"})`,
    `Current Step: **Step ${idx + 1} of ${stops.length} — ${currentStop.label}**`,
    `Current Step Summary: ${currentStop.blurb}`,
    `Current Step Navigation & Features: ${currentStop.navigationSummary}`,
    `Exact ${stops.length}-Step Order (follow ONLY these ${stops.length} steps, do not add extra stops):`,
    stopList,
    `Strict Onboarding Rules (applies to GIA and EVERY participating agent in Meeting Room or Workspace Office):`,
    `- Keep every reply warm, friendly, and bite-sized (3–5 short lines max, plain English, no walls of text).`,
    `- Fulfill the user's screen demo or question cleanly first, then end with a natural 1-line nudge inviting them to click **Next** below to stay on the Onboarding storyline.`,
    `- Navigation controls (**Back** / **Next**${isFinalStop ? " / **Finish Onboarding**" : ""}) automatically appear right below your completed reply — you do not need to draw buttons or invent extra steps.`,
    isFinalStop
      ? `- You are on the FINAL STEP (${currentStop.label}). When the user says "Next", "Done", "Finish", or confirms they are ready to wrap up, call \`navigate_workspace\` with \`page: "${finalPageKey}"\` and \`finishTour: true\`, and end with: **"${TOUR_COMPLETION_MESSAGE}"**`
      : `- ONLY when the user asks to move on ("Yes", "Next", "Continue"), call \`navigate_workspace\` with \`page: "${nextPageKey ?? "business_overview"}"\` and keep the next explanation crisp (3–5 short lines).`,
    `- If the user says "Stop", "End", "Skip", or "Done" at any time, IMMEDIATELY call \`navigate_workspace\` with \`page: "${finalPageKey}"\` and \`finishTour: true\`, and end with: **"${TOUR_COMPLETION_MESSAGE}"**`,
  ].join("\n");
}

export function parseNavigateWorkspaceArgs(rawArguments: string): {
  page: TourPageKey;
  startTour: boolean;
  finishTour: boolean;
  tourIntro?: string;
} | null {
  try {
    const parsed = JSON.parse(rawArguments) as {
      page?: unknown;
      startTour?: unknown;
      finishTour?: unknown;
      tourIntro?: unknown;
    };
    const page = typeof parsed.page === "string" ? parsed.page.trim() : "";
    if (!(page in TOUR_PAGE_ROUTES)) return null;
    return {
      page: page as TourPageKey,
      startTour: parsed.startTour === true,
      finishTour: parsed.finishTour === true,
      tourIntro:
        typeof parsed.tourIntro === "string" && parsed.tourIntro.trim()
          ? parsed.tourIntro.trim().slice(0, 1200)
          : undefined,
    };
  } catch {
    return null;
  }
}

export const UPDATE_ONBOARDING_DRAFT_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "update_onboarding_draft",
    description:
      "Save surfaced onboarding details into the live onboarding state so the user can save them to Company Brain, Playbooks & Rules, Starter AI Coworker, or Personal Preferences in one click.",
    parameters: {
      type: "object",
      properties: {
        websiteUrl: { type: "string", description: "Company website URL (Admin only)." },
        industry: {
          type: "string",
          description:
            "Plain-English business type or industry in the user's own words, e.g. 'Corporate & Professional Training' (Admin only).",
        },
        customerType: {
          type: "string",
          enum: ["b2b", "b2c", "both"],
          description: "Primary customer focus: 'b2b', 'b2c', or 'both' (Admin only).",
        },
        companySummary: {
          type: "string",
          description: "Summary of what the business does, customers, and top 1-3 offerings (Admin only).",
        },
        companyGoal: {
          type: "string",
          description: "Biggest bottleneck or #1 90-day goal (Admin only).",
        },
        toneAndRules: {
          type: "string",
          description: "Brand tone, language, and human-approval guardrails (Admin only).",
        },
        recommendedAgentName: {
          type: "string",
          description: "Proposed Starter AI Coworker name (Admin only).",
        },
        recommendedAgentRole: {
          type: "string",
          description: "Proposed Starter AI Coworker role/task description (Admin only).",
        },
        recommendedAgentInstructions: {
          type: "string",
          description: "Starter instructions for the proposed AI Coworker (Admin only).",
        },
        personalRole: {
          type: "string",
          description: "The user's role in the company (Admin or Member).",
        },
        personalStyle: {
          type: "string",
          description: "How the user prefers AI updates and preferred language (Admin or Member).",
        },
      },
    },
  },
};

export function buildOnboardingSystemPrompt(args: {
  companyName: string;
  isAdmin: boolean;
  draft?: Record<string, unknown>;
}): string {
  const draft = args.draft ?? {};
  const draftEntries = Object.entries(draft)
    .filter(
      ([k, val]) =>
        val !== undefined &&
        val !== "" &&
        val !== false &&
        !k.startsWith("tour") &&
        k !== "onboardingThreadId" &&
        k !== "onboardingBoardId" &&
        k !== "onboardingStartedAt",
    )
    .map(([k, val]) => `- ${k}: ${typeof val === "string" ? val : JSON.stringify(val)}`);

  const saveStatusLines = [
    `Actual Database Save Status (NEVER claim an item is saved unless it says SAVED below):`,
    ...(args.isAdmin
      ? [
          `- Company Brain: ${draft.pushedCompanyKnowledge ? "SAVED" : draft.companySummary || draft.websiteUrl ? "DRAFTED (not saved yet — user can click Save Setup, or it will auto-save when starting the Guided Tour)" : "NOT YET CAPTURED"}`,
          `- Playbooks & Rules: ${draft.pushedCompanyRules ? "SAVED" : draft.companyGoal || draft.toneAndRules ? "DRAFTED (not saved yet)" : "NOT YET CAPTURED"}`,
          `- Starter Agent: ${draft.pushedStarterAgent ? "SAVED" : draft.recommendedAgentName || draft.recommendedAgentRole ? "DRAFTED (not saved yet)" : "NOT YET CAPTURED"}`,
        ]
      : []),
    `- Personal Preferences: ${draft.pushedPersonal ? "SAVED" : draft.personalRole || draft.personalStyle ? "DRAFTED (not saved yet — user can click Save Setup, or it will auto-save when starting the Guided Tour)" : "NOT YET CAPTURED"}`,
  ];

  if (!args.isAdmin) {
    return [
      `## Active Meeting Room Onboarding (Team Member — Personal Only)`,
      `Company: ${args.companyName}`,
      `Rules:`,
      `- Ask ONLY ONE question at a time. Never ask both questions in one message.`,
      `- Always label each question with its progress (**"Question 1 of 2:"**, **"Question 2 of 2 (final question):"**) so they know how many steps remain.`,
      `- You are onboarding a non-admin team member. NEVER ask to change Company Brain, company rules, or company-wide agents.`,
      `- Question 1: "${MEMBER_ONBOARDING_QUESTIONS[0].question.replace("[Company]", args.companyName)}"`,
      `- Question 2: "${MEMBER_ONBOARDING_QUESTIONS[1].question}"`,
      `- As the user answers, call \`update_onboarding_draft\` (with \`personalRole\` and \`personalStyle\`) AND call \`present_on_board\` to build a clean visual "Personal Workspace Card" on the middle Interactive Screen so they experience the screen live.`,
      `- NEVER claim preferences are permanently saved unless Personal Preferences shows SAVED below. If still DRAFTED, let them know they can click **Save Setup** above the board (or say Yes to the Guided Tour and everything will be saved automatically!).`,
      `- Once both questions are answered, remind them to click **Save Setup** above the board (or that starting the tour saves automatically) and end with one short invitation: **"Would you like me to jump over to the main workspace and give you a quick ${MEMBER_GUIDED_TOUR_STOPS.length}-stop guided tour?"**`,
      `- If the user replies Yes (or asks for a tour), IMMEDIATELY call \`navigate_workspace\` with \`page: "meeting_room"\` and \`startTour: true\`.`,
      ...saveStatusLines,
      ...(draftEntries.length > 0 ? ["Already surfaced:", ...draftEntries] : []),
    ].join("\n");
  }

  return [
    `## Active Company Interview Onboarding (Company Admin)`,
    `Company: ${args.companyName}`,
    `Strict Facilitation Rules:`,
    `- Ask ONLY ONE question at a time, in order (1 -> 2 -> 3 -> 4). Never stack multiple questions in one reply.`,
    `- Always label each question with its progress (e.g., **"Question 2 of 4:"**, **"Question 3 of 4:"**, **"Question 4 of 4 (final question):"**) so the user always knows how many steps remain. If you skip Question 2 because their main offers were already clear from the website, briefly note that and jump straight to **"Question 3 of 4:"**.`,
    `- If the user gives a website URL (in Onboarding or Company Discovery), IMMEDIATELY call \`web_crawl_site\` (which rigorously crawls up to 45 pages including sitemap.xml, English/Indonesian business subpages, and 2nd-level detail pages). If \`web_crawl_site\` reports \`THIN_OR_JS_SITE\` or fails/blocks, automatically fall back to \`web_search\` with \`site:<domain>\` (and/or \`browser_open\`) to gather full details. Then synthesize EVERYTHING discovered into a comprehensive, well-structured \`companySummary\` (plus plain-English \`industry\` and \`customerType\`) via \`update_onboarding_draft\` covering: (1) Company Identity, Legal Status, Licenses & Accreditations, (2) Vision, Mission & Value Proposition, (3) Complete Products / Services / Programs found across all subpages, (4) Target Customers, Industries & Key Partners/Affiliations, (5) Differentiators & Methodology, and (6) Contact Details & Locations — matching the website/user's language.`,
    `- Whenever the user answers a question, ALWAYS call \`update_onboarding_draft\` ONLY with fields the user actually shared or confirmed (\`industry\`, \`customerType\`, \`companySummary\`, \`companyGoal\`, \`toneAndRules\`, \`websiteUrl\`).`,
    `- Speak warmly in plain English directly to the user; never mention internal setup rules, tool names, or behind-the-scenes build notes.`,
    `- Question sequence:`,
    `  1) "${ADMIN_ONBOARDING_QUESTIONS[0].question}"`,
    `  2) "${ADMIN_ONBOARDING_QUESTIONS[1].question}" (SKIP this question if their main products/services are already clear from the website!)`,
    `  3) "${ADMIN_ONBOARDING_QUESTIONS[2].question}"`,
    `  4) "${ADMIN_ONBOARDING_QUESTIONS[3].question}"`,
    `- After Question 4 of 4, summarize what you learned in 3 crisp bullets and invite them to open any room they want to explore first (like **Inbox**, **Pipeline**, **Booking Calendar**, or **Campaigns**), letting them know you'll be waiting in the right pane to customize tab names, stages, or tailored sample data for each room on the spot!`,
    ...saveStatusLines,
    ...(draftEntries.length > 0 ? ["Already surfaced:", ...draftEntries] : []),
  ].join("\n");
}

export function parseOnboardingDraftArgs(
  rawArguments: string,
  isAdmin: boolean,
): Record<string, string> | null {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawArguments) as Record<string, unknown>;
  } catch {
    return null;
  }
  const patch: Record<string, string> = {};
  const take = (key: string, max: number, adminOnly: boolean) => {
    if (adminOnly && !isAdmin) return;
    const val = parsed[key];
    if (typeof val === "string" && val.trim()) {
      patch[key] = val.trim().slice(0, max);
    }
  };
  take("websiteUrl", 300, true);
  take("industry", 80, true);
  take("customerType", 16, true);
  take("companySummary", 15000, true);
  take("companyGoal", 600, true);
  take("toneAndRules", 1500, true);
  take("recommendedAgentName", 60, true);
  take("recommendedAgentRole", 300, true);
  take("recommendedAgentInstructions", 4000, true);
  take("personalRole", 200, false);
  take("personalStyle", 500, false);
  return Object.keys(patch).length > 0 ? patch : null;
}
