import type { Doc, Id } from "../_generated/dataModel";

export type FunnelStageId = "attract" | "capture" | "nurture" | "convert";

export type FunnelAssetKind =
  | "social_post"
  | "landing_page"
  | "lead_form"
  | "rotator_link"
  | "broadcast"
  | "chatbot"
  | "quiet_capture"
  | "pipeline"
  | "external_ad";

export type FunnelCardStatus = "not_started" | "draft" | "brief_sent" | "live";

export type FunnelCardAssetMode = "live_shared" | "campaign_owned" | "external";

export interface CampaignMasterBrief {
  goal: string;
  audience: string;
  offer: string;
  guardrails: string;
  timeline: string;
  budget: string;
  owner: string;
  dueDate: string;
  briefStatus: "draft" | "sent";
  briefSentAt?: string;
  linkedBriefId?: Id<"marketingBriefs">;
}

export interface FunnelCard {
  id: string;
  code: string;
  title: string;
  assetKind: FunnelAssetKind;
  toolLabel: string;
  status: FunnelCardStatus;
  goal: string;
  hook: string;
  draftBrief: string;
  cta: string;
  owner: string;
  dueDate: string;
  briefSentAt?: string;
  linkedBriefId?: Id<"marketingBriefs">;
  linkedAssetId?: string;
  linkedAssetTitle?: string;
  linkedAssetSlug?: string;
  linkedAssetMode?: FunnelCardAssetMode;
  externalUrl?: string;
  wiredToCardId?: string;
  wiredUrl?: string;
}

export interface FunnelStage {
  id: FunnelStageId;
  label: string;
  cards: FunnelCard[];
}

export interface FunnelBlueprintDef {
  key: string;
  title: string;
  summary: string;
  popular?: boolean;
  defaultGoal: string;
  defaultOffer: string;
  defaultAudience: string;
  stages: ReadonlyArray<{
    id: FunnelStageId;
    label: string;
    cards: ReadonlyArray<{
      id: string;
      code: string;
      title: string;
      assetKind: FunnelAssetKind;
      toolLabel: string;
      goal: string;
      hook: string;
      draftBrief: string;
      cta: string;
    }>;
  }>;
}

export const FUNNEL_STAGE_LABELS: Record<FunnelStageId, string> = {
  attract: "1. Attract",
  capture: "2. Capture",
  nurture: "3. Nurture",
  convert: "4. Convert",
};

export const FUNNEL_ASSET_TOOL_META: Record<
  FunnelAssetKind,
  {
    code: string;
    toolLabel: string;
    linkable: boolean;
    section: "marketing" | "creative_social" | "sales_ops" | "external";
    tab?: string;
  }
> = {
  social_post: {
    code: "IG",
    toolLabel: "Media Studio",
    linkable: true,
    section: "creative_social",
    tab: "social",
  },
  landing_page: {
    code: "LP",
    toolLabel: "Landing Pages",
    linkable: true,
    section: "creative_social",
    tab: "landing",
  },
  lead_form: {
    code: "FM",
    toolLabel: "Forms",
    linkable: true,
    section: "marketing",
    tab: "forms",
  },
  rotator_link: {
    code: "WA",
    toolLabel: "Links",
    linkable: true,
    section: "marketing",
    tab: "links",
  },
  broadcast: {
    code: "BC",
    toolLabel: "Broadcasts",
    linkable: true,
    section: "marketing",
    tab: "broadcasts",
  },
  chatbot: {
    code: "BT",
    toolLabel: "AI Chatbot",
    linkable: true,
    section: "marketing",
    tab: "chatbots",
  },
  quiet_capture: {
    code: "QC",
    toolLabel: "Quiet Capture",
    linkable: false,
    section: "sales_ops",
    tab: "settings",
  },
  pipeline: {
    code: "$$",
    toolLabel: "Pipeline",
    linkable: false,
    section: "sales_ops",
    tab: "pipeline",
  },
  external_ad: {
    code: "AD",
    toolLabel: "Meta Ads (External)",
    linkable: false,
    section: "external",
  },
};

export const CAMPAIGN_FUNNEL_BLUEPRINTS: readonly FunnelBlueprintDef[] = [
  {
    key: "ig_wa_bridge",
    title: "IG / FB → WhatsApp",
    summary:
      "Reel hook or Comment-to-DM → Landing page / Quote form → Quiet GIA reply → Deal won.",
    popular: true,
    defaultGoal:
      "Turn social viewers into qualified WhatsApp conversations and closed deals without flooding the main Inbox.",
    defaultOffer:
      "Free 60-second instant quote or quick consultation when replying with the promo word.",
    defaultAudience:
      "Warm followers and SME decision-makers who discover us on Instagram Reels or Facebook.",
    stages: [
      {
        id: "attract",
        label: "1. Attract",
        cards: [
          {
            id: "reel_hook",
            code: "IG",
            title: "Reel / Carousel Hook Post",
            assetKind: "social_post",
            toolLabel: "Media Studio",
            goal: "Stop scrollers in 2 seconds and drive keyword comments or bio-link taps.",
            hook: "Still replying to every lead manually at night? Try this 60-second flow instead.",
            draftBrief:
              "Format: 30s vertical Reel (9:16) or 5-slide carousel.\n• Opening: Show the everyday frustration.\n• Middle: Show the quick win or before/after result.\n• End CTA: Ask viewers to comment a short trigger word or tap the bio link.",
            cta: "Comment PROMO or tap link in bio",
          },
          {
            id: "launch_ad",
            code: "AD",
            title: "Launch Ad / Boost Slot",
            assetKind: "external_ad",
            toolLabel: "Meta Ads (External)",
            goal: "Retarget engagers and warm followers with a clear limited-time offer.",
            hook: "Get your tailored quote directly on WhatsApp in under a minute.",
            draftBrief:
              "Ad type: Click-to-WhatsApp or link click ad.\nAudience: 30-day IG/FB engagers + lookalike.\nDeliverables: 1 static card + 1 short Reel cutdown.\nPaste the live Meta Ads preview link once ready.",
            cta: "Send WhatsApp Message",
          },
        ],
      },
      {
        id: "capture",
        label: "2. Capture",
        cards: [
          {
            id: "landing_page",
            code: "LP",
            title: "Offer Landing Page",
            assetKind: "landing_page",
            toolLabel: "Landing Pages",
            goal: "Explain the offer cleanly on mobile and route visitors straight to the form or WhatsApp.",
            hook: "Get a clear answer in 60 seconds — no long sales call required.",
            draftBrief:
              "Keep hero short with one obvious button above the fold.\nInclude 3 quick proof points, a short customer quote, and a calm FAQ section.",
            cta: "Get My Instant Quote →",
          },
          {
            id: "quote_form",
            code: "FM",
            title: "Quote Form / WA Link",
            assetKind: "lead_form",
            toolLabel: "Forms",
            goal: "Capture name, WhatsApp number, and key intent with zero friction.",
            hook: "3 quick questions so we can send your tailored reply.",
            draftBrief:
              "Keep fields short: Name, WhatsApp number, what they need, and preferred timeline.\nAfter submit: send straight to WhatsApp with a pre-filled summary.",
            cta: "Send to My WhatsApp",
          },
        ],
      },
      {
        id: "nurture",
        label: "3. Nurture",
        cards: [
          {
            id: "quiet_capture",
            code: "QC",
            title: "Quiet Campaign Capture + GIA",
            assetKind: "quiet_capture",
            toolLabel: "Quiet Capture",
            goal: "Handle short promo replies quietly without cluttering Inbox or Chat Insights.",
            hook: "Instant welcome + 2 quick-reply buttons (See Pricing / Ask a Question).",
            draftBrief:
              "Keep 1-word replies (YES, INFO, PROMO, PRICE) out of the main Inbox.\nGIA replies silently with quick buttons and promotes the chat to Inbox the moment they ask a real question.",
            cta: "Buttons: See Pricing · Talk to Team",
          },
          {
            id: "follow_up_broadcast",
            code: "BC",
            title: "Follow-Up Broadcast",
            assetKind: "broadcast",
            toolLabel: "Broadcasts",
            goal: "Follow up warm leads who checked pricing but did not book within 48 hours.",
            hook: "Quick check-in: still comparing options for this month?",
            draftBrief:
              "Send 1 friendly reminder inside the free window or with an approved template.\nOffer a quick 10-minute Q&A or tailored quote update.",
            cta: "Reply READY to lock your slot",
          },
        ],
      },
      {
        id: "convert",
        label: "4. Convert",
        cards: [
          {
            id: "pipeline_revenue",
            code: "$$",
            title: "Pipeline & Won Revenue",
            assetKind: "pipeline",
            toolLabel: "Pipeline",
            goal: "Track every deal and closed-won revenue tied to this campaign UTM automatically.",
            hook: "Live revenue scoreboard — no spreadsheet guessing.",
            draftBrief:
              "Contacts, open deals, and won revenue tagged with this campaign UTM roll up automatically here.",
            cta: "Open Pipeline →",
          },
        ],
      },
    ],
  },
  {
    key: "quote_calculator",
    title: "Quote Calculator",
    summary:
      "Social post → Landing page → Instant quote form → WA follow-up → Proposal.",
    defaultGoal:
      "Qualify high-intent buyers with an interactive instant estimate and convert them via WhatsApp.",
    defaultOffer:
      "Transparent instant price estimate delivered in under 60 seconds.",
    defaultAudience:
      "Buyers actively comparing options and pricing before booking a call.",
    stages: [
      {
        id: "attract",
        label: "1. Attract",
        cards: [
          {
            id: "teaser_post",
            code: "IG",
            title: "Pricing Breakdown Post",
            assetKind: "social_post",
            toolLabel: "Media Studio",
            goal: "Draw curious buyers who want a realistic price range right away.",
            hook: "Wondering what it actually costs? Use our 60-second estimate tool.",
            draftBrief:
              "Share 3 honest factors that drive pricing, then invite viewers to try the instant calculator.",
            cta: "Tap link for instant estimate",
          },
        ],
      },
      {
        id: "capture",
        label: "2. Capture",
        cards: [
          {
            id: "calc_page",
            code: "LP",
            title: "Estimate Landing Page",
            assetKind: "landing_page",
            toolLabel: "Landing Pages",
            goal: "Frame the calculator value and send visitors straight to the form.",
            hook: "Calculate your project estimate in 3 simple clicks.",
            draftBrief:
              "Highlight speed, transparency, and zero obligation. Wire the main button straight to the Quote Calculator form.",
            cta: "Start Estimate →",
          },
          {
            id: "calc_form",
            code: "FM",
            title: "Instant Quote Form",
            assetKind: "lead_form",
            toolLabel: "Forms",
            goal: "Score scope & budget and capture WhatsApp contact details.",
            hook: "Select your package & scope to see an instant estimate.",
            draftBrief:
              "Add option prices/multipliers in Forms → Questions. Send completed estimates straight to Sales Pipeline.",
            cta: "Show My Estimate",
          },
        ],
      },
      {
        id: "nurture",
        label: "3. Nurture",
        cards: [
          {
            id: "wa_followup",
            code: "BC",
            title: "Quote Follow-Up Broadcast",
            assetKind: "broadcast",
            toolLabel: "Broadcasts",
            goal: "Reconnect with prospects who completed an estimate without replying.",
            hook: "Want us to fine-tune the estimate you generated?",
            draftBrief:
              "Friendly 2-line nudge offering to adjust scope or share a comparable case study.",
            cta: "Reply with your questions",
          },
        ],
      },
      {
        id: "convert",
        label: "4. Convert",
        cards: [
          {
            id: "pipeline_revenue",
            code: "$$",
            title: "Pipeline & Won Revenue",
            assetKind: "pipeline",
            toolLabel: "Pipeline",
            goal: "Track quote-to-won conversion rate for this UTM.",
            hook: "Every estimate moves straight into your sales board.",
            draftBrief:
              "Review deal values and won revenue generated from this calculator funnel.",
            cta: "Open Pipeline →",
          },
        ],
      },
    ],
  },
  {
    key: "ctwa_express",
    title: "Click-to-WA Ad",
    summary:
      "Paid IG/FB ad → 72h free WA window → Quick buttons → Sales handoff.",
    defaultGoal:
      "Start high-intent WhatsApp chats straight from paid ads inside the 72h free reply window.",
    defaultOffer:
      "Fast personal reply with clear options and pricing directly on WhatsApp.",
    defaultAudience:
      "High-intent mobile prospects ready to chat instead of browsing long pages.",
    stages: [
      {
        id: "attract",
        label: "1. Attract",
        cards: [
          {
            id: "ctwa_ad",
            code: "AD",
            title: "Click-to-WhatsApp Ad",
            assetKind: "external_ad",
            toolLabel: "Meta Ads (External)",
            goal: "Drive direct message taps at low cost per conversation.",
            hook: "Questions before booking? Message us right on WhatsApp.",
            draftBrief:
              "Short benefit-first visual, pre-filled greeting message for tracking, clear CTA button.",
            cta: "Send WhatsApp Message",
          },
        ],
      },
      {
        id: "capture",
        label: "2. Capture",
        cards: [
          {
            id: "wa_rotator",
            code: "WA",
            title: "Tracked WhatsApp Link",
            assetKind: "rotator_link",
            toolLabel: "Links",
            goal: "Route clicks smoothly across your team with UTM tracking.",
            hook: "Tap to chat with the right specialist instantly.",
            draftBrief:
              "Use round-robin or primary CRM line with a pre-filled campaign trigger message.",
            cta: "Chat on WhatsApp →",
          },
        ],
      },
      {
        id: "nurture",
        label: "3. Nurture",
        cards: [
          {
            id: "quiet_capture",
            code: "QC",
            title: "Quick-Button Welcome + GIA",
            assetKind: "quiet_capture",
            toolLabel: "Quiet Capture",
            goal: "Greet instantly inside the 72h free window and qualify with quick buttons.",
            hook: "Hi! What can we help you check today?",
            draftBrief:
              "Offer 2–3 quick buttons: Pricing, Book a Call, Talk to Team. Auto-escalate human requests.",
            cta: "Buttons: Pricing · Book · Team",
          },
          {
            id: "reminder_bc",
            code: "BC",
            title: "24h Window Reminder",
            assetKind: "broadcast",
            toolLabel: "Broadcasts",
            goal: "Check in while the reply window is still free.",
            hook: "Still have questions before slots close?",
            draftBrief:
              "Keep it brief, helpful, and easy to reply to with one word.",
            cta: "Reply to continue",
          },
        ],
      },
      {
        id: "convert",
        label: "4. Convert",
        cards: [
          {
            id: "pipeline_revenue",
            code: "$$",
            title: "Pipeline & Won Revenue",
            assetKind: "pipeline",
            toolLabel: "Pipeline",
            goal: "Measure ad-to-deal and won revenue automatically.",
            hook: "See exact return from your Click-to-WA ads.",
            draftBrief:
              "Tracks all contacts and closed deals carrying this campaign UTM.",
            cta: "Open Pipeline →",
          },
        ],
      },
    ],
  },
  {
    key: "free_guide_nurture",
    title: "Free Guide Nurture",
    summary:
      "Bio link / Post → Landing page form → Auto PDF → Broadcast → Call booked.",
    defaultGoal:
      "Build trust with a helpful free guide and nurture readers into booked consultations.",
    defaultOffer:
      "Free practical PDF guide / checklist tailored to our ideal buyer's top problem.",
    defaultAudience:
      "Early-stage researchers who want proof and clarity before talking to sales.",
    stages: [
      {
        id: "attract",
        label: "1. Attract",
        cards: [
          {
            id: "guide_post",
            code: "IG",
            title: "Guide Teaser Post",
            assetKind: "social_post",
            toolLabel: "Media Studio",
            goal: "Earn saves, shares, and taps for the free guide.",
            hook: "We packed our exact checklist into a free 2-page PDF.",
            draftBrief:
              "Show 1 real page preview of the guide and one clear takeaway before the CTA.",
            cta: "Grab the free guide",
          },
        ],
      },
      {
        id: "capture",
        label: "2. Capture",
        cards: [
          {
            id: "optin_page",
            code: "LP",
            title: "Guide Opt-In Page",
            assetKind: "landing_page",
            toolLabel: "Landing Pages",
            goal: "Convert curious readers into email/WhatsApp leads.",
            hook: "Get the free guide sent straight to you.",
            draftBrief:
              "List 3 bullet takeaways, clean mockup preview, and 1 obvious opt-in button.",
            cta: "Send Me the Guide →",
          },
          {
            id: "optin_form",
            code: "FM",
            title: "Guide Request Form",
            assetKind: "lead_form",
            toolLabel: "Forms",
            goal: "Capture contact info with minimal fields.",
            hook: "Where should we send your copy?",
            draftBrief:
              "Ask only Name + WhatsApp (or Email) to maximize sign-ups.",
            cta: "Get Instant Access",
          },
        ],
      },
      {
        id: "nurture",
        label: "3. Nurture",
        cards: [
          {
            id: "nurture_bc",
            code: "BC",
            title: "Follow-Up Value Broadcast",
            assetKind: "broadcast",
            toolLabel: "Broadcasts",
            goal: "Check if they read the guide and invite them to a quick call.",
            hook: "Did page 2 spark any questions for your team?",
            draftBrief:
              "Share one bonus tip and invite warm readers to book a 15-minute review.",
            cta: "Reply CALL for open times",
          },
        ],
      },
      {
        id: "convert",
        label: "4. Convert",
        cards: [
          {
            id: "pipeline_revenue",
            code: "$$",
            title: "Pipeline & Won Revenue",
            assetKind: "pipeline",
            toolLabel: "Pipeline",
            goal: "Track which readers become paying clients.",
            hook: "Every booked call and won deal ties back here.",
            draftBrief:
              "Monitors contacts, deals, and revenue attributed to this guide UTM.",
            cta: "Open Pipeline →",
          },
        ],
      },
    ],
  },
] as const;

export const CAMPAIGN_FUNNEL_BLUEPRINT_MAP = new Map<string, FunnelBlueprintDef>(
  CAMPAIGN_FUNNEL_BLUEPRINTS.map((bp) => [bp.key, bp]),
);

export function getBlueprintLabel(blueprintKey?: string | null): string {
  if (!blueprintKey || blueprintKey === "custom") return "Custom Funnel";
  return CAMPAIGN_FUNNEL_BLUEPRINT_MAP.get(blueprintKey)?.title ?? "Custom Funnel";
}

export function buildInitialFunnelState({
  blueprintKey,
  campaignName,
  goal,
  offer,
  utmSlug,
}: {
  blueprintKey: string;
  campaignName: string;
  goal?: string;
  offer?: string;
  utmSlug: string;
}): {
  funnelBlueprint: string;
  masterBrief: CampaignMasterBrief;
  funnelSteps: FunnelStage[];
} {
  const bp = CAMPAIGN_FUNNEL_BLUEPRINT_MAP.get(blueprintKey);

  if (bp) {
    return {
      funnelBlueprint: bp.key,
      masterBrief: {
        goal: goal?.trim() || bp.defaultGoal,
        audience: bp.defaultAudience,
        offer: offer?.trim() || bp.defaultOffer,
        guardrails:
          "Plain-English, helpful tone with zero hype. Keep short promo replies quiet in Campaign Capture until a prospect asks a real question.",
        timeline: "This month",
        budget: "To be confirmed",
        owner: "In-house",
        dueDate: "",
        briefStatus: "draft",
      },
      funnelSteps: bp.stages.map((stage) => ({
        id: stage.id,
        label: stage.label,
        cards: stage.cards.map((card) => ({
          id: card.id,
          code: card.code,
          title: card.title,
          assetKind: card.assetKind,
          toolLabel: card.toolLabel,
          status: card.assetKind === "pipeline" ? "live" : "not_started",
          goal: card.goal,
          hook: card.hook,
          draftBrief: card.draftBrief,
          cta: card.cta.includes("utm") ? card.cta : card.cta,
          owner:
            card.assetKind === "quiet_capture"
              ? "GIA (Auto)"
              : card.assetKind === "pipeline"
                ? "Sales Team"
                : "Unassigned",
          dueDate: "",
          ...(card.assetKind === "pipeline"
            ? {
                linkedAssetTitle: `Tracking utm: ${utmSlug}`,
                linkedAssetMode: "campaign_owned" as const,
              }
            : {}),
        })),
      })),
    };
  }

  return {
    funnelBlueprint: "custom",
    masterBrief: {
      goal:
        goal?.trim() ||
        `Plan, build, and track results for ${campaignName.trim() || "this campaign"}.`,
      audience: "Define who this campaign is speaking to.",
      offer: offer?.trim() || "Describe the main offer or call-to-action.",
      guardrails:
        "Clear, friendly plain-English tone aligned with our Brand Voice.",
      timeline: "This month",
      budget: "To be confirmed",
      owner: "In-house",
      dueDate: "",
      briefStatus: "draft",
    },
    funnelSteps: [
      {
        id: "attract",
        label: FUNNEL_STAGE_LABELS.attract,
        cards: [
          {
            id: "hook_post",
            code: "IG",
            title: "Main Traffic Post",
            assetKind: "social_post",
            toolLabel: "Media Studio",
            status: "not_started",
            goal: "Bring attention and clicks into the funnel.",
            hook: "",
            draftBrief: "",
            cta: "",
            owner: "Unassigned",
            dueDate: "",
          },
        ],
      },
      {
        id: "capture",
        label: FUNNEL_STAGE_LABELS.capture,
        cards: [
          {
            id: "capture_page",
            code: "LP",
            title: "Offer Landing Page",
            assetKind: "landing_page",
            toolLabel: "Landing Pages",
            status: "not_started",
            goal: "Explain the offer and collect leads.",
            hook: "",
            draftBrief: "",
            cta: "",
            owner: "Unassigned",
            dueDate: "",
          },
        ],
      },
      {
        id: "nurture",
        label: FUNNEL_STAGE_LABELS.nurture,
        cards: [
          {
            id: "nurture_followup",
            code: "BC",
            title: "Follow-Up Message",
            assetKind: "broadcast",
            toolLabel: "Broadcasts",
            status: "not_started",
            goal: "Follow up warm leads and answer questions.",
            hook: "",
            draftBrief: "",
            cta: "",
            owner: "Unassigned",
            dueDate: "",
          },
        ],
      },
      {
        id: "convert",
        label: FUNNEL_STAGE_LABELS.convert,
        cards: [
          {
            id: "pipeline_revenue",
            code: "$$",
            title: "Pipeline & Won Revenue",
            assetKind: "pipeline",
            toolLabel: "Pipeline",
            status: "live",
            goal: "Track deals and closed-won revenue for this campaign UTM.",
            hook: "Live revenue scoreboard — no spreadsheet guessing.",
            draftBrief:
              "All leads and won deals carrying this campaign UTM roll up automatically.",
            cta: "Open Pipeline →",
            owner: "Sales Team",
            dueDate: "",
            linkedAssetTitle: `Tracking utm: ${utmSlug}`,
            linkedAssetMode: "campaign_owned",
          },
        ],
      },
    ],
  };
}

export function hydrateCampaignFunnel(
  campaign: Pick<
    Doc<"marketingCampaigns">,
    "name" | "slug" | "goal" | "offerSummary" | "funnelBlueprint" | "masterBrief" | "funnelSteps"
  >,
): {
  funnelBlueprint: string;
  masterBrief: CampaignMasterBrief;
  funnelSteps: FunnelStage[];
} {
  if (campaign.masterBrief && campaign.funnelSteps && campaign.funnelSteps.length > 0) {
    return {
      funnelBlueprint: campaign.funnelBlueprint ?? "custom",
      masterBrief: campaign.masterBrief,
      funnelSteps: campaign.funnelSteps,
    };
  }
  const initial = buildInitialFunnelState({
    blueprintKey: campaign.funnelBlueprint ?? "ig_wa_bridge",
    campaignName: campaign.name,
    goal: campaign.goal,
    offer: campaign.offerSummary,
    utmSlug: campaign.slug,
  });
  return {
    funnelBlueprint: campaign.funnelBlueprint ?? initial.funnelBlueprint,
    masterBrief: campaign.masterBrief ?? initial.masterBrief,
    funnelSteps:
      campaign.funnelSteps && campaign.funnelSteps.length > 0
        ? campaign.funnelSteps
        : initial.funnelSteps,
  };
}

export interface FunnelMetricsSummary {
  viewsOrClicks: number;
  landingViews: number;
  formStarts: number;
  formSubmissions: number;
  promoOnlyReplies: number;
  realInboxChats: number;
  broadcastSent: number;
  broadcastReplies: number;
  leadsCount: number;
  dealsCount: number;
  wonCount: number;
  wonRevenue: number;
  currency: string;
}

export interface FunnelDiagnosis {
  targetCardId: string;
  stageLabel: string;
  title: string;
  summary: string;
  canAutoWire: boolean;
  suggestedPrompt: string;
}

export function computeFunnelDiagnosis({
  stages,
  metrics,
}: {
  stages: readonly FunnelStage[];
  metrics: FunnelMetricsSummary;
}): FunnelDiagnosis | null {
  const captureStage = stages.find((s) => s.id === "capture");
  const landingCard = captureStage?.cards.find((c) => c.assetKind === "landing_page");
  const hasCaptureTarget = Boolean(
    captureStage?.cards.find(
      (c) =>
        (c.assetKind === "lead_form" || c.assetKind === "rotator_link") &&
        c.linkedAssetId,
    ),
  );

  if (landingCard && landingCard.linkedAssetId && hasCaptureTarget && !landingCard.wiredUrl) {
    return {
      targetCardId: landingCard.id,
      stageLabel: captureStage?.label ?? "2. Capture",
      title: `${landingCard.title} is not wired to Step 2 yet`,
      summary:
        "Visitors landing on your page may drop off before reaching your Form or WhatsApp link. Click Auto-Wire to connect the CTA button with campaign UTM tracking.",
      canAutoWire: true,
      suggestedPrompt: `Review "${landingCard.title}" and tighten the above-the-fold CTA copy so more visitors click through to our form.`,
    };
  }

  if (metrics.landingViews >= 20 && metrics.formSubmissions / Math.max(1, metrics.landingViews) < 0.08 && landingCard) {
    return {
      targetCardId: landingCard.id,
      stageLabel: captureStage?.label ?? "2. Capture",
      title: "Low conversion on your Landing Page",
      summary: `${metrics.landingViews} visits produced ${metrics.formSubmissions} form submissions. Consider tightening the headline, offer clarity, and button text.`,
      canAutoWire: false,
      suggestedPrompt: `Our landing page "${landingCard.title}" has ${metrics.landingViews} views but only ${metrics.formSubmissions} submissions. Suggest 3 sharper headlines and a clearer CTA.`,
    };
  }

  if (metrics.promoOnlyReplies >= 15 && metrics.realInboxChats / Math.max(1, metrics.promoOnlyReplies) < 0.1) {
    const nurtureStage = stages.find((s) => s.id === "nurture");
    const nurtureCard =
      nurtureStage?.cards.find((c) => c.assetKind === "quiet_capture") ??
      nurtureStage?.cards[0];
    if (nurtureCard) {
      return {
        targetCardId: nurtureCard.id,
        stageLabel: nurtureStage?.label ?? "3. Nurture",
        title: "Many promo replies are not turning into real chats",
        summary: `${metrics.promoOnlyReplies} quick promo replies led to ${metrics.realInboxChats} real Inbox conversations. Try sharper quick-reply buttons or a warm follow-up nudge.`,
        canAutoWire: false,
        suggestedPrompt: `We got ${metrics.promoOnlyReplies} promo-only replies and ${metrics.realInboxChats} real chats. Rewrite the welcome message and quick-reply buttons to spark more real questions.`,
      };
    }
  }

  return null;
}

export function formatMasterBriefText({
  campaignName,
  blueprintLabel,
  utmSlug,
  masterBrief,
  stages,
}: {
  campaignName: string;
  blueprintLabel: string;
  utmSlug: string;
  masterBrief: CampaignMasterBrief;
  stages: readonly FunnelStage[];
}): string {
  const stepsSummary = stages
    .map(
      (stage) =>
        `${stage.label}\n${stage.cards
          .map(
            (card) =>
              `  • ${card.title} (${formatFunnelStatusLabel(card.status)}) — ${card.owner || "Unassigned"}`,
          )
          .join("\n")}`,
    )
    .join("\n\n");

  return [
    `MASTER CAMPAIGN BRIEF: ${campaignName}`,
    `BLUEPRINT: ${blueprintLabel} · UTM: ${utmSlug}`,
    `LEAD OWNER / AGENCY: ${masterBrief.owner || "In-house"}${masterBrief.dueDate ? ` · KICKOFF: ${masterBrief.dueDate}` : ""}`,
    `TIMELINE: ${masterBrief.timeline || "—"} · BUDGET: ${masterBrief.budget || "—"}`,
    "",
    "CAMPAIGN GOAL:",
    masterBrief.goal || "—",
    "",
    "TARGET AUDIENCE:",
    masterBrief.audience || "—",
    "",
    "CORE OFFER & ANGLE:",
    masterBrief.offer || "—",
    "",
    "TONE & GUARDRAILS:",
    masterBrief.guardrails || "—",
    "",
    "FUNNEL STEPS OVERVIEW:",
    stepsSummary,
  ].join("\n");
}

export function formatCardBriefText({
  campaignName,
  stageLabel,
  card,
  masterBrief,
}: {
  campaignName: string;
  stageLabel: string;
  card: FunnelCard;
  masterBrief?: CampaignMasterBrief;
}): string {
  const lines = [
    `CAMPAIGN: ${campaignName}`,
    `STEP: ${stageLabel} — ${card.title}`,
    `TOOL: ${card.toolLabel} · STATUS: ${formatFunnelStatusLabel(card.status)}`,
    `OWNER: ${card.owner || "Unassigned"}${card.dueDate ? ` · DUE: ${card.dueDate}` : ""}`,
    "",
    "GOAL:",
    card.goal || "—",
    "",
    "HOOK / HEADLINE:",
    card.hook || "—",
    "",
    "DRAFT COPY & BRIEF:",
    card.draftBrief || "—",
    "",
    "CTA:",
    card.cta || "—",
  ];
  if (masterBrief?.offer) {
    lines.push("", "MASTER OFFER CONTEXT:", masterBrief.offer);
  }
  if (masterBrief?.guardrails) {
    lines.push("", "TONE & GUARDRAILS:", masterBrief.guardrails);
  }
  if (card.externalUrl) {
    lines.push("", "EXTERNAL LINK:", card.externalUrl);
  }
  return lines.join("\n");
}

export function formatFunnelStatusLabel(status: FunnelCardStatus): string {
  switch (status) {
    case "live":
      return "Live";
    case "draft":
      return "Draft";
    case "brief_sent":
      return "Brief Sent";
    default:
      return "Not Started";
  }
}
