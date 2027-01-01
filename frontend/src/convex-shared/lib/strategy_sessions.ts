export type MarketingCycleStage =
  | "research"
  | "strategy"
  | "creation"
  | "execution"
  | "reporting";

export type StrategySessionSchedule = "manual" | "weekly" | "monthly" | "quarterly";
export type StrategySessionScope = "company" | "campaign";
export type StrategyTemplateKind = "framework" | "review";
export type StrategyShelf = "research" | "planning" | "reporting";
export type StrategyCardMemoryKind = "decision" | "client_fact" | "preference" | "constraint";
export type StrategyCardSegment = "all" | "b2b" | "b2c";

export interface StrategyTemplateCardSpec {
  cardId: string;
  title: string;
  hint: string;
  placeholder?: string;
  foundationCardKey?: string;
  memoryKind?: StrategyCardMemoryKind;
  segment?: StrategyCardSegment;
}

export interface StrategyTemplateGroupSpec {
  heading: string;
  hint: string;
  cards: StrategyTemplateCardSpec[];
}

export interface StrategySessionCard extends StrategyTemplateCardSpec {
  content: string;
  status: "draft" | "synced";
  prefilledFromFoundation?: boolean;
}

export interface StrategySessionGroup {
  heading: string;
  hint: string;
  cards: StrategySessionCard[];
}

export interface BuiltInStrategyTemplate {
  slug: string;
  title: string;
  summary: string;
  rationale: string;
  kind: StrategyTemplateKind;
  shelf: StrategyShelf;
  recommendedStart?: boolean;
  cycleStage: MarketingCycleStage;
  scope: StrategySessionScope;
  defaultSchedule: StrategySessionSchedule;
  speedLabel: string;
  groups: StrategyTemplateGroupSpec[];
}

export function resolveTemplateShelf(tpl: {
  shelf?: StrategyShelf;
  kind?: StrategyTemplateKind;
  cycleStage: MarketingCycleStage;
}): StrategyShelf {
  if (tpl.shelf) return tpl.shelf;
  if (tpl.kind === "review" || tpl.cycleStage === "reporting") return "reporting";
  if (tpl.cycleStage === "research") return "research";
  return "planning";
}

export interface MarketingCycleStageMeta {
  id: MarketingCycleStage;
  number: number;
  title: string;
  hint: string;
  plannedButtons: readonly string[];
}

export const MARKETING_CYCLE_STAGES: readonly MarketingCycleStageMeta[] = [
  {
    id: "research",
    number: 1,
    title: "1. Research",
    hint: "Map real competitors, buyer language, your offer-market fit, and quarterly reality before spending.",
    plannedButtons: [
      "Competitor & Positioning Map",
      "Voice of Customer & Objections",
      "ICP & Offer-Market Snapshot",
      "Quarterly Reality Check (SWOT)",
    ],
  },
  {
    id: "strategy",
    number: 2,
    title: "2. Planning",
    hint: "Turn research into a 90-day roadmap, channel & budget mix, testable hooks, and monthly content rhythm.",
    plannedButtons: [
      "90-Day Growth Roadmap",
      "Channel, Funnel & Budget Mix",
      "Offer & Messaging Angle Matrix",
      "Monthly Content Pillars & Rhythm",
    ],
  },
  {
    id: "creation",
    number: 3,
    title: "3. Creation & Setup",
    hint: "Build what customers see and verify tracking before launching.",
    plannedButtons: ["Creative Asset Brief", "Pre-Launch QA Checklist"],
  },
  {
    id: "execution",
    number: 4,
    title: "4. Execution & Optimization",
    hint: "Launch live and improve performance while campaigns run.",
    plannedButtons: ["Campaign Post-Mortem", "Creative & Funnel Experiment Log"],
  },
  {
    id: "reporting",
    number: 5,
    title: "5. Reporting",
    hint: "Review live numbers weekly and monthly, audit campaigns, and feed lessons back to Brand Memory.",
    plannedButtons: [
      "Weekly Growth Pulse",
      "Monthly Growth & ROI Review",
      "Campaign Post-Mortem",
      "Creative & Funnel Experiment Log",
    ],
  },
] as const;

export const CYCLE_STAGE_LABELS: Readonly<Record<MarketingCycleStage, string>> = {
  research: "Research",
  strategy: "Planning",
  creation: "Creation & Setup",
  execution: "Execution & Optimization",
  reporting: "Reporting",
};

export const SCHEDULE_LABELS: Readonly<Record<StrategySessionSchedule, string>> = {
  manual: "One-time",
  weekly: "Weekly",
  monthly: "Monthly",
  quarterly: "Quarterly",
};

/**
 * Built-in 1-click Strategy Room frameworks & reviews organized into 3 shelves:
 * 1) Research: competitor_map, voice_of_customer, icp_offer_snapshot (Start here), swot
 * 2) Planning: growth_roadmap_90d (Start here), channel_budget_mix, messaging_angle_matrix, content_pillars_rhythm
 * 3) Reporting: weekly_report, monthly_review, campaign_post_mortem, experiment_log
 */
export const BUILT_IN_STRATEGY_TEMPLATES: readonly BuiltInStrategyTemplate[] = [
  // ── Shelf 1: Research ──────────────────────────────────────────────
  {
    slug: "competitor_map",
    title: "Competitor & Positioning Map",
    summary:
      "Top 3–5 real rivals, offers/pricing/messaging, repeated ad angles, weak spots, and your sharpest wedge.",
    rationale:
      "Gives your team and GIA clear ground truth on real alternatives so every offer, landing page, and ad stands apart instead of echoing competitors.",
    kind: "framework",
    shelf: "research",
    cycleStage: "research",
    scope: "company",
    defaultSchedule: "quarterly",
    speedLabel: "Quarterly",
    groups: [
      {
        heading: "1. Market & Rivals",
        hint: "Who buyers actually compare you with and what those rivals promise",
        cards: [
          {
            cardId: "comp_market",
            title: "Market Snapshot & Alternatives",
            hint: "Main market trends and the real options buyers choose (including agencies, software, or DIY).",
            placeholder: "Summarize how buyers currently solve this problem and what is shifting...",
            foundationCardKey: "gw_market_snapshot",
            memoryKind: "client_fact",
            segment: "all",
          },
          {
            cardId: "comp_rivals",
            title: "Top 3–5 Real Rivals (Offers, Pricing & Messaging)",
            hint: "Name real competitors with their main package, approximate pricing, and core claim.",
            placeholder: "1. Rival A — Offer, pricing, main message\n2. Rival B — ...",
            memoryKind: "client_fact",
            segment: "all",
          },
          {
            cardId: "comp_angles",
            title: "Repeated Ad Angles & Proof They Use",
            hint: "Hooks, guarantees, or social proof competitors keep running across ads and landing pages.",
            placeholder: "List the headline angles and proof points rivals repeat most...",
            memoryKind: "client_fact",
            segment: "all",
          },
        ],
      },
      {
        heading: "2. Weak Spots & Your Wedge",
        hint: "Where rivals frustrate buyers and the clearest opening you can own",
        cards: [
          {
            cardId: "comp_weak_spots",
            title: "Weak Spots & Buyer Complaints",
            hint: "Gaps from reviews, comments, or lost deals where competitors fall short.",
            placeholder: "Slow reply times, hidden fees, stiff templates, confusing onboarding...",
            memoryKind: "client_fact",
            segment: "all",
          },
          {
            cardId: "comp_wedge",
            title: "Your Sharpest Wedge",
            hint: "The single positioning angle you can win cleanly — paired with Brand Memory.",
            placeholder: "State the clear gap we own and why buyers should pick us first...",
            foundationCardKey: "gw_competitor_matrix",
            memoryKind: "decision",
            segment: "all",
          },
        ],
      },
    ],
  },
  {
    slug: "voice_of_customer",
    title: "Voice of Customer & Objections",
    summary:
      "Real buyer phrases, purchase triggers, top 5 objections, and the trust proof buyers need before saying yes.",
    rationale:
      "Auto-mines recent inbound customer chats and submitted form answers so your hooks, FAQs, and WhatsApp replies speak your buyer's exact words.",
    kind: "framework",
    shelf: "research",
    cycleStage: "research",
    scope: "company",
    defaultSchedule: "manual",
    speedLabel: "Living Doc",
    groups: [
      {
        heading: "1. Real Buyer Language",
        hint: "Exact phrases prospects use and the moments that push them to look for help",
        cards: [
          {
            cardId: "voc_phrases",
            title: "Real Buyer Phrases & Questions",
            hint: "Pre-filled from recent inbound chats and submitted form answers — refine with top quotes.",
            placeholder: "Paste exact sentences buyers write when asking for help or pricing...",
            memoryKind: "client_fact",
            segment: "all",
          },
          {
            cardId: "voc_triggers",
            title: "Purchase Triggers & Urgency",
            hint: 'Fill in: "When [situation], my buyer wants [goal], so they can [outcome]."',
            placeholder: "What event makes buyers stop waiting and message us today?",
            foundationCardKey: "gw_jtbd_map",
            memoryKind: "client_fact",
            segment: "all",
          },
        ],
      },
      {
        heading: "2. Objections & Trust Proof",
        hint: "What makes buyers hesitate and the proof that unlocks a confident yes",
        cards: [
          {
            cardId: "voc_objections",
            title: "Top 5 Objections & Doubts",
            hint: "The real hesitations heard before closing — one objection per line.",
            placeholder: "1. Price / budget\n2. Timing\n3. Will this work for us?\n4. ...\n5. ...",
            foundationCardKey: "gw_focus_interviews",
            memoryKind: "client_fact",
            segment: "all",
          },
          {
            cardId: "voc_proof",
            title: "Trust Proof Needed",
            hint: "Case studies, guarantees, samples, or credentials that kill the objections above.",
            placeholder: "List the proof assets and risk reversals that reassure buyers fastest...",
            foundationCardKey: "gw_risk_reversal",
            memoryKind: "decision",
            segment: "all",
          },
        ],
      },
    ],
  },
  {
    slug: "icp_offer_snapshot",
    title: "ICP & Offer-Market Snapshot",
    summary:
      "Upgraded Lean Canvas: who buys / who to exclude, core pain → promised outcome, offer ladder (entry/core/premium), channels, and unit economics sanity check.",
    rationale:
      "Replaces the old static Lean Canvas with a sharper growth-ops snapshot linked 2-way to Brand Memory so every campaign targets the right buyer with healthy margins.",
    kind: "framework",
    shelf: "research",
    recommendedStart: true,
    cycleStage: "research",
    scope: "company",
    defaultSchedule: "manual",
    speedLabel: "Baseline",
    groups: [
      {
        heading: "1. Ideal Buyer & Core Pain",
        hint: "Who buys fastest, who to exclude, and the shift you promise",
        cards: [
          {
            cardId: "icp_who_buys",
            title: "Who Buys (Ideal Customer)",
            hint: "Best-fit profile: industry, size, role, budget level, or location — paired with Brand Memory.",
            placeholder: "Describe the buyers who convert fastest and stay longest...",
            foundationCardKey: "gw_icp_firmographic",
            memoryKind: "client_fact",
            segment: "all",
          },
          {
            cardId: "icp_who_exclude",
            title: "Who to Exclude",
            hint: "Bad-fit inquiries we intentionally skip so ad spend and sales time stay focused.",
            placeholder: "List deal-breakers (too small, wrong region, bargain hunters, low urgency)...",
            memoryKind: "constraint",
            segment: "all",
          },
          {
            cardId: "icp_pain_outcome",
            title: "Core Pain → Promised Outcome",
            hint: "The costly frustration today and the clear result after buying — paired with Brand Memory.",
            placeholder: "Pain today: ...\nPromised outcome: ...",
            foundationCardKey: "gw_icp_psychographic",
            memoryKind: "client_fact",
            segment: "all",
          },
        ],
      },
      {
        heading: "2. Offer Ladder & Edge",
        hint: "One sharp promise, your entry/core/premium ladder, and what makes you hard to copy",
        cards: [
          {
            cardId: "icp_promise",
            title: "One-Line Promise (Value Proposition)",
            hint: "Single headline promise explaining why buyers should care right now.",
            placeholder: "Write one sharp sentence explaining what they get and why it matters...",
            foundationCardKey: "gw_value_proposition",
            memoryKind: "decision",
            segment: "all",
          },
          {
            cardId: "icp_offer_ladder",
            title: "Offer Ladder (Entry · Core · Premium)",
            hint: "How buyers start small, upgrade to your core package, and expand into premium.",
            placeholder: "Entry offer: ...\nCore offer: ...\nPremium / retainer: ...",
            foundationCardKey: "gw_offer_snapshot",
            memoryKind: "client_fact",
            segment: "all",
          },
          {
            cardId: "icp_edge",
            title: "Hard-to-Copy Edge (USP)",
            hint: "Why choose us over rivals — process, proof, speed, or specialization.",
            placeholder: "What makes your approach clearly better or safer?",
            foundationCardKey: "gw_moat_strategy",
            memoryKind: "decision",
            segment: "all",
          },
        ],
      },
      {
        heading: "3. Channels & Unit Economics",
        hint: "How buyers reach you, pricing model, and whether acquisition math works",
        cards: [
          {
            cardId: "icp_channels",
            title: "Primary Acquisition Channels",
            hint: "Top routes buyers use to discover, message, and book with you.",
            placeholder: "e.g., Organic social, landing pages, paid ads, WhatsApp links, referrals...",
            foundationCardKey: "aq_forms_rotators",
            memoryKind: "decision",
            segment: "all",
          },
          {
            cardId: "icp_pricing",
            title: "Pricing & Revenue Model",
            hint: "Flat fee, subscription, retainer, or packages — paired with Brand Memory.",
            placeholder: "List base pricing tiers, average deal value, and payment terms...",
            foundationCardKey: "gw_core_pricing",
            memoryKind: "client_fact",
            segment: "all",
          },
          {
            cardId: "icp_unit_econ",
            title: "Unit Economics Sanity Check",
            hint: "Rough margin, target cost per lead/sale (CPL/CAC), and payback window.",
            placeholder: "Avg deal value · Gross margin · Max CPL/CAC · Payback target...",
            foundationCardKey: "gw_kpi_targets",
            memoryKind: "constraint",
            segment: "all",
          },
        ],
      },
    ],
  },
  {
    slug: "swot",
    title: "Quarterly Reality Check (SWOT)",
    summary:
      "Strengths, Weaknesses, Opportunities, and Threats tied to real recent win/loss numbers.",
    rationale:
      "Quarterly reality check grounding internal strengths & gaps alongside external openings & risks. Marking this doc Active supersedes older SWOT takeaways automatically.",
    kind: "framework",
    shelf: "research",
    cycleStage: "research",
    scope: "company",
    defaultSchedule: "quarterly",
    speedLabel: "Quarterly",
    groups: [
      {
        heading: "Internal View",
        hint: "What your recent win/loss numbers show you do well and where friction slows sales",
        cards: [
          {
            cardId: "swot_strengths",
            title: "Strengths",
            hint: "Where we already win — backed by recent conversions, speed, or customer praise.",
            placeholder: "List the core advantages proven by recent wins...",
            memoryKind: "client_fact",
            segment: "all",
          },
          {
            cardId: "swot_weaknesses",
            title: "Weaknesses",
            hint: "Internal bottlenecks — unclear pages, slow follow-up, or missing proof.",
            placeholder: "List internal gaps slowing down leads, conversions, or delivery...",
            memoryKind: "constraint",
            segment: "all",
          },
        ],
      },
      {
        heading: "External View",
        hint: "Market shifts, openings, and risks happening outside your business",
        cards: [
          {
            cardId: "swot_opportunities",
            title: "Opportunities (Biggest Opening)",
            hint: "Where we can stand out that rivals are missing — paired with Brand Memory.",
            placeholder: "Where is demand growing or where are competitors falling short?",
            foundationCardKey: "gw_competitor_matrix",
            memoryKind: "decision",
            segment: "all",
          },
          {
            cardId: "swot_threats",
            title: "Threats",
            hint: "Competitor moves, rising ad costs, price pressure, or industry shifts to watch.",
            placeholder: "What external changes could hurt demand or margins?",
            memoryKind: "constraint",
            segment: "all",
          },
        ],
      },
    ],
  },

  // ── Shelf 2: Planning ──────────────────────────────────────────────
  {
    slug: "growth_roadmap_90d",
    title: "90-Day Growth Roadmap",
    summary:
      "1 North Star goal, 3 prioritized growth bets (Impact vs Effort), monthly milestones, and What We Will NOT Do.",
    rationale:
      "Turns research into an executable quarter with ruthless focus so your team executes 3 winning bets instead of spreading thin across 15 half-finished ideas.",
    kind: "framework",
    shelf: "planning",
    recommendedStart: true,
    cycleStage: "strategy",
    scope: "company",
    defaultSchedule: "quarterly",
    speedLabel: "90 Days",
    groups: [
      {
        heading: "1. Focus & Prioritized Bets",
        hint: "One measurable 90-day target and the 3 bets most likely to move it",
        cards: [
          {
            cardId: "rm_north_star",
            title: "1 North Star Goal (90 Days)",
            hint: "Single clear outcome for the next 90 days — paired with Brand Memory.",
            placeholder: "e.g., 120 qualified leads and 18 closed deals in 90 days...",
            foundationCardKey: "gw_priority_focus",
            memoryKind: "decision",
            segment: "all",
          },
          {
            cardId: "rm_bets",
            title: "Top 3 Growth Bets (Impact vs Effort)",
            hint: "Pick 3 concrete moves ranked by expected lift vs work required.",
            placeholder: "1. High impact / low effort: ...\n2. ...\n3. ...",
            memoryKind: "decision",
            segment: "all",
          },
        ],
      },
      {
        heading: "2. Milestones & Guardrails",
        hint: "Monthly checkpoints and what stays parked so nothing distracts the quarter",
        cards: [
          {
            cardId: "rm_milestones",
            title: "Monthly Milestones (M1 · M2 · M3)",
            hint: "Concrete deliverables and target numbers at days 30, 60, and 90.",
            placeholder: "Month 1: ...\nMonth 2: ...\nMonth 3: ...",
            foundationCardKey: "gw_kpi_targets",
            memoryKind: "decision",
            segment: "all",
          },
          {
            cardId: "rm_not_doing",
            title: "What We Will NOT Do",
            hint: "Channels, custom projects, or distractions explicitly paused for the next 90 days.",
            placeholder: "List tempting ideas we are saying NO to until next quarter...",
            memoryKind: "constraint",
            segment: "all",
          },
        ],
      },
    ],
  },
  {
    slug: "channel_budget_mix",
    title: "Channel, Funnel & Budget Mix",
    summary:
      "Organic Social, Paid Ads, Landing Pages, WhatsApp/DM, and Email/Broadcasts allocation, target CPL & conversion assumptions, and monthly caps.",
    rationale:
      "Aligns effort, ad spend, and conversion math across every Growth Agent channel before launching campaigns.",
    kind: "framework",
    shelf: "planning",
    cycleStage: "strategy",
    scope: "company",
    defaultSchedule: "quarterly",
    speedLabel: "Quarterly",
    groups: [
      {
        heading: "1. Channel Allocation",
        hint: "Where effort and budget go across organic, paid, landing pages, and messaging",
        cards: [
          {
            cardId: "cb_organic_social",
            title: "Organic Social & Landing Pages",
            hint: "Weekly output, conversion pages, and which offer each page pushes.",
            placeholder: "Posting focus, landing page priorities, and lead capture paths...",
            memoryKind: "decision",
            segment: "all",
          },
          {
            cardId: "cb_paid_ads",
            title: "Paid Ads Allocation & Target CPL",
            hint: "Monthly ad budget split, test budget %, and maximum cost per qualified lead.",
            placeholder: "Platforms, monthly spend, target CPL, and stop-loss rule...",
            memoryKind: "decision",
            segment: "all",
          },
          {
            cardId: "cb_dm_broadcasts",
            title: "WhatsApp / DM & Email / Broadcasts",
            hint: "How leads get captured, warmed up, and followed up — paired with Brand Memory.",
            placeholder: "Tracking links, quiet promo capture, welcome replies, broadcast cadence...",
            foundationCardKey: "aq_forms_rotators",
            memoryKind: "decision",
            segment: "all",
          },
        ],
      },
      {
        heading: "2. Conversion Math & Caps",
        hint: "Clear baseline assumptions and spend limits to protect margins",
        cards: [
          {
            cardId: "cb_assumptions",
            title: "Conversion Assumptions & Monthly Caps",
            hint: "Expected click→lead, lead→chat, and chat→sale rates plus hard monthly spend caps.",
            placeholder: "Click→Lead %, Lead→Qualified %, Close %, Monthly cap...",
            memoryKind: "constraint",
            segment: "all",
          },
        ],
      },
    ],
  },
  {
    slug: "messaging_angle_matrix",
    title: "Offer & Messaging Angle Matrix",
    summary:
      "3–5 testable hooks/angles paired with proof points, objections killed, and CTA type.",
    rationale:
      "Gives Creative & Social Media and Campaigns ready-to-test messaging variations instead of repeating one generic headline.",
    kind: "framework",
    shelf: "planning",
    cycleStage: "strategy",
    scope: "company",
    defaultSchedule: "manual",
    speedLabel: "Per Offer",
    groups: [
      {
        heading: "1. Hooks & Proof",
        hint: "Testable angles backed by believable evidence",
        cards: [
          {
            cardId: "ma_hooks",
            title: "3–5 Testable Hooks & Angles",
            hint: "Pair each angle (pain, speed, proof, myth-buster, offer) with a sharp opening line.",
            placeholder: "1. Pain angle: ...\n2. Speed angle: ...\n3. Proof angle: ...",
            foundationCardKey: "gw_value_proposition",
            memoryKind: "decision",
            segment: "all",
          },
          {
            cardId: "ma_proof",
            title: "Proof Points Paired With Each Angle",
            hint: "Real customer results, demos, numbers, or guarantees supporting each hook.",
            placeholder: "Match real evidence to each hook above (mark missing proof clearly)...",
            memoryKind: "client_fact",
            segment: "all",
          },
        ],
      },
      {
        heading: "2. Objections & CTAs",
        hint: "Disarm hesitation right inside the message and guide one clear next step",
        cards: [
          {
            cardId: "ma_objections",
            title: "Objections Killed",
            hint: "Which buyer doubt each angle removes before the buyer clicks.",
            placeholder: "e.g., Angle 1 removes 'takes too long'; Angle 2 removes 'hard to trust'...",
            foundationCardKey: "gw_focus_interviews",
            memoryKind: "client_fact",
            segment: "all",
          },
          {
            cardId: "ma_ctas",
            title: "CTA Type & Next Step",
            hint: "Low-friction CTA per angle (comment keyword, WhatsApp chat, quote form, or demo).",
            placeholder: "List the exact button or keyword CTA for each angle...",
            memoryKind: "decision",
            segment: "all",
          },
        ],
      },
    ],
  },
  {
    slug: "content_pillars_rhythm",
    title: "Monthly Content Pillars & Rhythm",
    summary:
      "3–4 repeatable pillars (Teach, Proof, Offer, Behind-the-Scenes), weekly posting cadence, and format mix.",
    rationale:
      "Keeps your Posting Calendar steady and balanced every month so content builds authority and drives inquiries without last-minute guesswork.",
    kind: "framework",
    shelf: "planning",
    cycleStage: "strategy",
    scope: "company",
    defaultSchedule: "monthly",
    speedLabel: "Monthly",
    groups: [
      {
        heading: "1. Pillars & Voice",
        hint: "Core themes worth repeating and the tone every post should keep",
        cards: [
          {
            cardId: "cp_pillars",
            title: "3–4 Repeatable Pillars (Teach · Proof · Offer · BTS)",
            hint: "Define what each pillar covers and the role it plays — paired with Brand Memory.",
            placeholder: "Teach (40%): ...\nProof (25%): ...\nOffer (20%): ...\nBehind-the-Scenes (15%): ...",
            foundationCardKey: "rc_topic_clusters",
            memoryKind: "decision",
            segment: "all",
          },
          {
            cardId: "cp_voice",
            title: "Brand Voice & Phrases to Keep / Avoid",
            hint: "Tone rules so every caption and script sounds like your brand.",
            placeholder: "Keep: clear, helpful, human...\nAvoid: stiff jargon, hype promises...",
            foundationCardKey: "gw_brand_voice",
            memoryKind: "preference",
            segment: "all",
          },
        ],
      },
      {
        heading: "2. Cadence & Format Mix",
        hint: "Realistic weekly rhythm your team can sustain",
        cards: [
          {
            cardId: "cp_cadence",
            title: "Weekly Posting Cadence",
            hint: "Days per week, primary platforms, and best-time slots for this month.",
            placeholder: "Mon: Teach carousel · Wed: Proof Reel · Fri: Offer post...",
            memoryKind: "decision",
            segment: "all",
          },
          {
            cardId: "cp_formats",
            title: "Format Mix & Repurposing Loop",
            hint: "Balance short videos, carousels, static proof graphics, and stories.",
            placeholder: "e.g., 1 core video → 1 carousel + 2 story prompts + 1 broadcast tip...",
            memoryKind: "decision",
            segment: "all",
          },
        ],
      },
    ],
  },

  // ── Shelf 3: Reporting ─────────────────────────────────────────────
  {
    slug: "weekly_report",
    title: "Weekly Growth Pulse",
    summary:
      "Live 7-day pulse — leads, Quick Replies vs Real Chats, forms, tracking links, stalled deals, and Top 3 actions.",
    rationale:
      "Turns this week's live leads, Quick Replies vs Real Chats, pipeline movement, and stalled deals into next week's top 3 actions.",
    kind: "review",
    shelf: "reporting",
    cycleStage: "reporting",
    scope: "company",
    defaultSchedule: "weekly",
    speedLabel: "Weekly",
    groups: [
      {
        heading: "Real Numbers & Funnel Pulse",
        hint: "Pre-filled from your live workspace data — review and lock next week's actions",
        cards: [
          {
            cardId: "rep_snapshot",
            title: "This Week's Snapshot",
            hint: "Live leads, Quick Replies vs Real Chats, forms, tracking links, stalled deals, and won revenue (7 days).",
            placeholder: "Live workspace numbers appear here automatically when launched...",
            memoryKind: "client_fact",
            segment: "all",
          },
          {
            cardId: "rep_wins",
            title: "What Worked Best",
            hint: "Top channel, campaign, or message bringing qualified buyers this week.",
            placeholder: "Note which channels, forms, or offers brought the strongest leads...",
            memoryKind: "client_fact",
            segment: "all",
          },
          {
            cardId: "rep_friction",
            title: "Stalled Deals & Drop-Offs",
            hint: "Where leads stalled, Quick Replies stayed quiet, or follow-ups lagged.",
            placeholder: "Note unanswered chats, stalled deals, or underperforming ads...",
            memoryKind: "constraint",
            segment: "all",
          },
          {
            cardId: "rep_next_moves",
            title: "Top 3 Actions for Next Week",
            hint: "Concrete fixes or tests to run right away.",
            placeholder: "1. ...\n2. ...\n3. ...",
            memoryKind: "decision",
            segment: "all",
          },
        ],
      },
    ],
  },
  {
    slug: "monthly_review",
    title: "Monthly Growth & ROI Review",
    summary:
      "Live 30-day revenue by campaign/channel, conversion trend, Keep/Fix/Kill decisions, and next month's budget shift.",
    rationale:
      "Executive monthly review combining live 30-day workspace metrics with channel ROI insights, Keep/Fix/Kill calls, and next month's budget shift.",
    kind: "review",
    shelf: "reporting",
    cycleStage: "reporting",
    scope: "company",
    defaultSchedule: "monthly",
    speedLabel: "Monthly",
    groups: [
      {
        heading: "1. 30-Day Revenue & Funnel Trend",
        hint: "Pre-filled from your live workspace CRM, Forms, Tracking Links, and Campaigns",
        cards: [
          {
            cardId: "rep_snapshot",
            title: "30-Day Live Scorecard",
            hint: "New leads, Quick Replies vs Real Chats, form submissions, clicks, stalled deals, and won revenue (30 days).",
            placeholder: "Live 30-day workspace numbers appear here automatically when started...",
            memoryKind: "client_fact",
            segment: "all",
          },
          {
            cardId: "mbr_winners",
            title: "Revenue by Campaign & Channel",
            hint: "Which campaigns, channels, or offers drove real won revenue and best lead quality.",
            placeholder: "Break down top-performing campaigns, landing pages, and referral sources...",
            memoryKind: "client_fact",
            segment: "all",
          },
          {
            cardId: "mbr_bottlenecks",
            title: "Conversion Trend & Bottlenecks",
            hint: "Where conversion rates dipped, deals stalled, or acquisition costs climbed.",
            placeholder: "Note the biggest friction points between first click and closed deal...",
            memoryKind: "constraint",
            segment: "all",
          },
        ],
      },
      {
        heading: "2. Decisions & Budget Shift",
        hint: "Turn this month's numbers into clear Keep/Fix/Kill calls and resource shifts",
        cards: [
          {
            cardId: "mbr_budget",
            title: "Keep / Fix / Kill & Next Month's Budget Shift",
            hint: "What to scale, what to fix, what to pause, and where budget moves next month.",
            placeholder: "Keep: ...\nFix: ...\nKill: ...\nBudget shift: ...",
            memoryKind: "decision",
            segment: "all",
          },
          {
            cardId: "mbr_priorities",
            title: "Top 3 Priorities for Next Month",
            hint: "Key initiatives, owners, and measurable targets for the next 30 days.",
            placeholder: "1. ...\n2. ...\n3. ...",
            memoryKind: "decision",
            segment: "all",
          },
        ],
      },
    ],
  },
  {
    slug: "campaign_post_mortem",
    title: "Campaign Post-Mortem",
    summary:
      "Target vs actual results, winning hook/creative, biggest drop-off step, audience objections learned, and 1 lesson saved back to Brand Memory.",
    rationale:
      "Closes the learning loop after every campaign so winning creative and real objections feed directly into future launches and Brand Memory.",
    kind: "review",
    shelf: "reporting",
    cycleStage: "reporting",
    scope: "campaign",
    defaultSchedule: "manual",
    speedLabel: "Per Campaign",
    groups: [
      {
        heading: "1. Results & Drop-Off",
        hint: "Pre-filled from the selected campaign's live funnel stats when available",
        cards: [
          {
            cardId: "pm_results",
            title: "Target vs Actual Results",
            hint: "Campaign goal vs landing views, form completions, Quick Replies vs Real Chats, and won revenue.",
            placeholder: "Pick a campaign when launching to auto-fill live numbers here...",
            memoryKind: "client_fact",
            segment: "all",
          },
          {
            cardId: "pm_winner",
            title: "Winning Hook / Creative",
            hint: "Which post, ad angle, headline, or broadcast message drove the best response.",
            placeholder: "Paste the exact hook, visual format, or CTA that outperformed...",
            memoryKind: "client_fact",
            segment: "all",
          },
          {
            cardId: "pm_dropoff",
            title: "Biggest Drop-Off Step",
            hint: "Exact funnel step where prospects left (view → form, form → chat, or chat → close).",
            placeholder: "Note the biggest leak and your best guess why buyers dropped...",
            memoryKind: "constraint",
            segment: "all",
          },
        ],
      },
      {
        heading: "2. Lessons & Brand Memory",
        hint: "Capture what buyers actually objected to and 1 repeatable lesson for next time",
        cards: [
          {
            cardId: "pm_objections",
            title: "Audience Objections Learned",
            hint: "New questions, pricing doubts, or trust gaps surfaced during this campaign.",
            placeholder: "List the top objections prospects raised in replies or calls...",
            memoryKind: "client_fact",
            segment: "all",
          },
          {
            cardId: "pm_lesson",
            title: "1 Lesson Saved Back to Brand Memory",
            hint: "One sharp rule we should keep for every future campaign.",
            placeholder: "In one clear sentence: what will we always repeat or avoid next time?",
            memoryKind: "decision",
            segment: "all",
          },
        ],
      },
    ],
  },
  {
    slug: "experiment_log",
    title: "Creative & Funnel Experiment Log",
    summary:
      "Hypothesis → What we changed → Metric → Winner / Next Test.",
    rationale:
      "Keeps creative, landing page, and WhatsApp follow-up experiments disciplined so your team stacks proven wins instead of guessing.",
    kind: "review",
    shelf: "reporting",
    cycleStage: "reporting",
    scope: "company",
    defaultSchedule: "manual",
    speedLabel: "Ongoing",
    groups: [
      {
        heading: "Experiment Card",
        hint: "Log one clean test cycle — duplicate or update after each result",
        cards: [
          {
            cardId: "exp_hypothesis",
            title: "Hypothesis",
            hint: "What you believe will improve conversion and why.",
            placeholder: "If we [change], then [metric] will improve because [reason]...",
            memoryKind: "decision",
            segment: "all",
          },
          {
            cardId: "exp_change",
            title: "What We Changed",
            hint: "Specific hook, visual, form field, pricing order, or follow-up timing tested.",
            placeholder: "Control (A): ...\nVariant (B): ...",
            memoryKind: "client_fact",
            segment: "all",
          },
          {
            cardId: "exp_metric",
            title: "Metric & Result",
            hint: "Primary number watched, sample size, and actual A vs B outcome.",
            placeholder: "Metric: ... | Control: ... | Variant: ... | Period: ...",
            memoryKind: "client_fact",
            segment: "all",
          },
          {
            cardId: "exp_winner",
            title: "Winner / Next Test",
            hint: "Decide whether to Roll Out, Iterate, or Kill — plus the very next test idea.",
            placeholder: "Decision: ...\nNext test: ...",
            memoryKind: "decision",
            segment: "all",
          },
        ],
      },
    ],
  },
] as const;

export const BUILT_IN_TEMPLATE_MAP: ReadonlyMap<string, BuiltInStrategyTemplate> = new Map(
  BUILT_IN_STRATEGY_TEMPLATES.map((t) => [t.slug, t]),
);

const DAY_MS = 24 * 60 * 60 * 1000;

export function computeNextScheduleRunAt(
  schedule: StrategySessionSchedule,
  nowMs = Date.now(),
): number | undefined {
  if (schedule === "manual") return undefined;
  if (schedule === "weekly") return nowMs + 7 * DAY_MS;
  if (schedule === "monthly") return nowMs + 30 * DAY_MS;
  return nowMs + 90 * DAY_MS;
}

export function computeSessionProgress(groups: readonly StrategySessionGroup[]): {
  total: number;
  synced: number;
  filled: number;
  status: "draft" | "synced";
} {
  let total = 0;
  let synced = 0;
  let filled = 0;
  for (const g of groups) {
    for (const c of g.cards) {
      total += 1;
      if (c.content.trim().length > 0) filled += 1;
      if (c.status === "synced" && c.content.trim().length > 0) synced += 1;
    }
  }
  return {
    total,
    synced,
    filled,
    status: total > 0 && synced === total ? "synced" : "draft",
  };
}

export function buildStrategySessionMarkdown(
  title: string,
  summary: string,
  groups: readonly StrategySessionGroup[],
  opts?: {
    onlySynced?: boolean;
    standingPlanBanner?: {
      scope: StrategySessionScope;
      updatedDate?: string;
    };
  },
): string {
  const onlySynced = opts?.onlySynced ?? true;
  const blocks: string[] = [];
  for (const g of groups) {
    const cards = g.cards.filter((c) => {
      const hasText = c.content.trim().length > 0;
      return onlySynced ? c.status === "synced" && hasText : hasText;
    });
    if (cards.length === 0) continue;
    const cardBlocks = cards.map(
      (c) => `### ${c.title}\n_${c.hint}_\n\n${c.content.trim()}`,
    );
    blocks.push(`## ${g.heading}\n_${g.hint}_\n\n${cardBlocks.join("\n\n")}`);
  }
  if (blocks.length === 0) return "";
  const banner = opts?.standingPlanBanner
    ? [
        `> **Current Standing Plan / Working Position** (${
          opts.standingPlanBanner.scope === "campaign" ? "Campaign Plan" : "Company Plan"
        } · Updated ${
          opts.standingPlanBanner.updatedDate?.trim() || new Date().toISOString().slice(0, 10)
        })`,
        `> Use this document as the team's current standing plan and working criteria. Do not treat unvalidated or abstract planning ideas inside it as permanent historical company facts.`,
      ].join("\n")
    : "";
  return [`# ${title}`, summary.trim() ? `_${summary.trim()}_` : "", banner, ...blocks]
    .filter(Boolean)
    .join("\n\n");
}

export type FocusMismatchSummary = {
  hasMismatch: boolean;
  conflictingSegment: "b2b" | "b2c" | null;
  affectedCardCount: number;
  cardTitles: string[];
};

const B2C_MISMATCH_PATTERNS = [
  /\bb2c\b/i,
  /\bfor\s+(?:everyday\s+)?consumers\b/i,
  /\bconsumer\s+examples?\b/i,
  /\bdirect-to-consumer\b/i,
] as const;

const B2B_MISMATCH_PATTERNS = [
  /\bb2b\b/i,
  /\bfor\s+businesses\b/i,
  /\bbuying\s+committee\b/i,
  /\benterprise\s+buyers?\b/i,
] as const;

function textMatchesAny(text: string | undefined, patterns: readonly RegExp[]): boolean {
  if (!text || !text.trim()) return false;
  return patterns.some((re) => re.test(text));
}

function tidyAdaptedSentence(raw: string): string {
  return raw
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([.,;!?])/g, "$1")
    .replace(/([.;])\s*[.;]+/g, "$1")
    .replace(/,\s*\./g, ".")
    .trim();
}

function adaptTextForCustomerFocus(
  raw: string,
  customerType: "b2b" | "b2c",
): string {
  if (!raw.trim()) return raw;
  let next = raw;

  if (customerType === "b2b") {
    next = next
      .replace(/\bkeep\s+b2b\s*(?:and|&|\/)\s*b2c\s+examples?\s+distinct\b/gi, "Focus strictly on B2B examples")
      .replace(/;\s*for\s+(?:everyday\s+)?consumers[^.;]*(?=[.;]|$)/gi, "")
      .replace(/\bfor\s+(?:everyday\s+)?consumers[^.;]*[.;]\s*/gi, "")
      .replace(/\bb2c\s*:\s*[^.\n]*(?:\.\.\.|[.;])?\s*/gi, "")
      .replace(/\bb2b\s*(?:and|&|\/|or)\s*b2c\b/gi, "B2B")
      .replace(/\bb2c\s*(?:and|&|\/|or)\s*b2b\b/gi, "B2B")
      .replace(/\bdirect-to-consumer\b/gi, "B2B")
      .replace(/\bconsumer\s+examples?\b/gi, "B2B examples")
      .replace(/\bb2c\b/gi, "B2B");
  } else {
    next = next
      .replace(/\bkeep\s+b2b\s*(?:and|&|\/)\s*b2c\s+examples?\s+distinct\b/gi, "Focus strictly on B2C examples")
      .replace(/;\s*for\s+businesses[^.;]*(?=[.;]|$)/gi, "")
      .replace(/\bfor\s+businesses[^.;]*[.;]\s*/gi, "")
      .replace(/\bb2b\s*:\s*[^.\n]*(?:\.\.\.|[.;])?\s*/gi, "")
      .replace(/\bb2b\s*(?:and|&|\/|or)\s*b2c\b/gi, "B2C")
      .replace(/\bb2c\s*(?:and|&|\/|or)\s*b2b\b/gi, "B2C")
      .replace(/\benterprise\s+buyers?\b/gi, "everyday consumers")
      .replace(/\bbuying\s+committee\b/gi, "buyers")
      .replace(/\bb2b\b/gi, "B2C");
  }

  return tidyAdaptedSentence(next);
}

/**
 * Checks whether a Strategy Plan's card instructions or segments still mention
 * the opposite audience (e.g., B2C phrasing when Settings is set to B2B only).
 */
export function detectFocusMismatchInGroups(
  groups: readonly StrategySessionGroup[],
  customerType: "b2b" | "b2c" | "both",
): FocusMismatchSummary {
  if (customerType === "both") {
    return {
      hasMismatch: false,
      conflictingSegment: null,
      affectedCardCount: 0,
      cardTitles: [],
    };
  }

  const patterns = customerType === "b2b" ? B2C_MISMATCH_PATTERNS : B2B_MISMATCH_PATTERNS;
  const oppositeSegment = customerType === "b2b" ? "b2c" : "b2b";
  const cardTitles: string[] = [];

  for (const group of groups) {
    for (const card of group.cards) {
      const hasOppositeSegment = card.segment === oppositeSegment;
      const hasConflictingCopy =
        textMatchesAny(card.hint, patterns) ||
        textMatchesAny(card.placeholder, patterns) ||
        textMatchesAny(card.title, patterns);
      if (hasOppositeSegment || hasConflictingCopy) {
        cardTitles.push(card.title);
      }
    }
  }

  return {
    hasMismatch: cardTitles.length > 0,
    conflictingSegment: cardTitles.length > 0 ? oppositeSegment : null,
    affectedCardCount: cardTitles.length,
    cardTitles,
  };
}

/**
 * Cleanly adapts Strategy Room card hints, placeholders, and segments to match
 * the workspace's live Customer Focus without touching or deleting user-written card content.
 */
export function adaptGroupsForCustomerFocus<
  TCard extends StrategyTemplateCardSpec & { content?: string; status?: "draft" | "synced"; prefilledFromFoundation?: boolean },
  TGroup extends { heading: string; hint: string; cards: TCard[] },
>(
  groups: readonly TGroup[],
  customerType: "b2b" | "b2c" | "both",
): { groups: TGroup[]; updatedCardCount: number; removedCardCount: number } {
  if (customerType === "both") {
    return {
      groups: groups.map((g) => ({ ...g, cards: [...g.cards] })),
      updatedCardCount: 0,
      removedCardCount: 0,
    };
  }

  const oppositeSegment = customerType === "b2b" ? "b2c" : "b2b";
  let updatedCardCount = 0;
  let removedCardCount = 0;
  const nextGroups: TGroup[] = [];

  for (const group of groups) {
    const nextHeading = adaptTextForCustomerFocus(group.heading, customerType);
    const nextGroupHint = adaptTextForCustomerFocus(group.hint, customerType);
    const nextCards: TCard[] = [];

    for (const card of group.cards) {
      if (card.segment === oppositeSegment) {
        removedCardCount += 1;
        continue;
      }
      const nextHint = adaptTextForCustomerFocus(card.hint, customerType);
      const nextPlaceholder = card.placeholder
        ? adaptTextForCustomerFocus(card.placeholder, customerType)
        : undefined;
      const changed =
        nextHint !== card.hint || (card.placeholder !== undefined && nextPlaceholder !== card.placeholder);
      if (changed) {
        updatedCardCount += 1;
      }
      nextCards.push({
        ...card,
        hint: nextHint,
        ...(nextPlaceholder !== undefined ? { placeholder: nextPlaceholder } : {}),
      });
    }

    if (nextCards.length > 0) {
      nextGroups.push({
        ...group,
        heading: nextHeading,
        hint: nextGroupHint,
        cards: nextCards,
      });
    }
  }

  return { groups: nextGroups, updatedCardCount, removedCardCount };
}

const MONTH_SHORT_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/**
 * Appends a clean period stamp to recurring Strategy Room plan titles (weekly,
 * monthly, quarterly) so repeat runs are easy to tell apart without manual renaming.
 */
export function formatRecurringPlanTitle(
  baseTitle: string,
  schedule: StrategySessionSchedule | undefined,
  nowMs: number,
): string {
  const clean = baseTitle.trim();
  if (!clean || !schedule || schedule === "manual") return clean;

  const date = new Date(nowMs);
  const year = date.getUTCFullYear();
  const monthIdx = date.getUTCMonth();
  const month = MONTH_SHORT_NAMES[monthIdx] ?? "Jan";
  const day = date.getUTCDate();

  let stamp = "";
  if (schedule === "weekly") {
    stamp = `${month} ${day}, ${year}`;
  } else if (schedule === "monthly") {
    stamp = `${month} ${year}`;
  } else if (schedule === "quarterly") {
    const quarter = Math.floor(monthIdx / 3) + 1;
    stamp = `Q${quarter} ${year}`;
  }

  if (!stamp) return clean;
  if (clean.endsWith(stamp) || clean.endsWith(`— ${stamp}`) || clean.endsWith(`- ${stamp}`)) {
    return clean;
  }
  return `${clean} — ${stamp}`;
}
