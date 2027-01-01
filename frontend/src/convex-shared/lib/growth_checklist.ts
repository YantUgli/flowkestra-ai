export type GrowthPillarId =
  | "groundworks"
  | "reach"
  | "acquisition"
  | "conversion"
  | "expansion";

export type GrowthScopeTag = "evergreen" | "campaign" | "hybrid";
export type GrowthSegmentTag = "all" | "b2b" | "b2c";
export type GrowthPhaseTag = "groundwork" | "strategy" | "tactics" | "evaluation";
export type GrowthChecklistStatus = "todo" | "in_progress" | "done" | "na";

export interface GrowthPillarDef {
  id: GrowthPillarId;
  letter: "G" | "R" | "A" | "C" | "E";
  title: string;
  tagline: string;
  evaluationQuestion: string;
}

export interface GrowthChecklistSectionDef {
  id: string;
  pillar: GrowthPillarId;
  title: string;
  phase: GrowthPhaseTag;
}

export interface GrowthChecklistItemDef {
  id: string;
  pillar: GrowthPillarId;
  sectionId: string;
  title: string;
  description: string;
  scope: GrowthScopeTag;
  segment: GrowthSegmentTag;
  phase: GrowthPhaseTag;
}

export const GROWTH_PILLARS: readonly GrowthPillarDef[] = [
  {
    id: "groundworks",
    letter: "G",
    title: "Groundworks",
    tagline: "Foundation, Positioning & Offer",
    evaluationQuestion:
      "Can a prospect tell in 10 seconds who this is for, what problem it solves, why it's safer/better than alternatives, and what to do next?",
  },
  {
    id: "reach",
    letter: "R",
    title: "Reach",
    tagline: "Awareness, Demand Gen & Traffic",
    evaluationQuestion:
      "Which channels and creative angles are bringing qualified, ICP-fit traffic at an acceptable cost—and which ones should be paused or scaled?",
  },
  {
    id: "acquisition",
    letter: "A",
    title: "Acquisition",
    tagline: "Lead Capture, CRM Ops & Outreach",
    evaluationQuestion:
      "What is our speed-to-lead, form/chat opt-in rate, and Lead-to-Qualified-Opportunity (%)—and where are leads stalling before an offer?",
  },
  {
    id: "conversion",
    letter: "C",
    title: "Conversion",
    tagline: "Closing, Onboarding, Retention & Advocacy",
    evaluationQuestion:
      "What is our Proposal-to-Close win rate, days to first customer value (TTV), repeat/retention rate, and % of leads coming from referrals?",
  },
  {
    id: "expansion",
    letter: "E",
    title: "Expansion",
    tagline: "Analytics, Experimentation & Growth Ops",
    evaluationQuestion:
      "Do we trust our attribution end-to-end, what single funnel experiment gave the biggest lift, and which manual step should we automate next?",
  },
] as const;

export const GROWTH_CHECKLIST_SECTIONS: readonly GrowthChecklistSectionDef[] = [
  { id: "gw_discovery", pillar: "groundworks", title: "1.1 Business Discovery & Baseline", phase: "groundwork" },
  { id: "gw_diagnostic", pillar: "groundworks", title: "1.2 Growth Diagnostic & Goal Alignment", phase: "strategy" },
  { id: "gw_positioning", pillar: "groundworks", title: "1.3 Core Positioning & Brand Identity", phase: "groundwork" },
  { id: "gw_pmf_offer", pillar: "groundworks", title: "1.4 ICP, Offer & Validation", phase: "strategy" },

  { id: "rc_inbound", pillar: "reach", title: "2.1 Inbound Marketing & Organic Discovery", phase: "tactics" },
  { id: "rc_paid", pillar: "reach", title: "2.2 Paid Media, Outbound Ads & Creators", phase: "tactics" },
  { id: "rc_pr_events", pillar: "reach", title: "2.3 PR, Events & Brand Experiences", phase: "tactics" },

  { id: "aq_revops", pillar: "acquisition", title: "3.1 Lead Capture, Scoring & CRM Ops", phase: "groundwork" },
  { id: "aq_sales", pillar: "acquisition", title: "3.2 Outbound Outreach & Lead Qualification", phase: "tactics" },

  { id: "cv_closing", pillar: "conversion", title: "4.1 Sales Closing & Commercial Execution", phase: "tactics" },
  { id: "cv_onboarding", pillar: "conversion", title: "4.2 Customer Onboarding & Time-to-Value", phase: "groundwork" },
  { id: "cv_retention", pillar: "conversion", title: "4.3 Account Management & Retention", phase: "evaluation" },
  { id: "cv_advocacy", pillar: "conversion", title: "4.4 Advocacy, Social Proof & Referrals", phase: "tactics" },

  { id: "ex_analytics", pillar: "expansion", title: "5.1 Growth Analytics, Attribution & Reporting", phase: "evaluation" },
  { id: "ex_cro", pillar: "expansion", title: "5.2 Experimentation & Conversion Optimization", phase: "evaluation" },
  { id: "ex_ops", pillar: "expansion", title: "5.3 Growth Tech Stack & Data Governance", phase: "groundwork" },
] as const;

export const GROWTH_CHECKLIST_ITEMS: readonly GrowthChecklistItemDef[] = [
  // 1.1 Business Discovery & Baseline
  {
    id: "gw_company_profile",
    pillar: "groundworks",
    sectionId: "gw_discovery",
    title: "Company & Team Profile",
    description: "Document core business identity, key stakeholders, contact channels, and team ownership.",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },
  {
    id: "gw_offer_snapshot",
    pillar: "groundworks",
    sectionId: "gw_discovery",
    title: "Offer & Revenue Snapshot",
    description: "List primary products/services, core pricing, and active revenue streams.",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },
  {
    id: "gw_market_snapshot",
    pillar: "groundworks",
    sectionId: "gw_discovery",
    title: "Market & Competitor Landscape",
    description: "Map target customer segments, direct/indirect alternatives, and industry dynamics.",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },
  {
    id: "gw_b2c_buying_journey",
    pillar: "groundworks",
    sectionId: "gw_discovery",
    title: "Consumer Buying Triggers & Journey",
    description: "Identify emotional drivers, purchase triggers, and impulse vs. considered buying habits.",
    scope: "evergreen",
    segment: "b2c",
    phase: "groundwork",
  },

  // 1.2 Growth Diagnostic & Goal Alignment
  {
    id: "gw_baseline_audit",
    pillar: "groundworks",
    sectionId: "gw_diagnostic",
    title: "Baseline Performance Audit",
    description: "Record current lead volume, conversion rates, CAC, and revenue baseline.",
    scope: "evergreen",
    segment: "all",
    phase: "evaluation",
  },
  {
    id: "gw_bottleneck_diagnosis",
    pillar: "groundworks",
    sectionId: "gw_diagnostic",
    title: "Funnel Bottleneck Diagnosis",
    description: "Pinpoint exact drop-off points and sales friction—quarterly for business and per campaign.",
    scope: "hybrid",
    segment: "all",
    phase: "evaluation",
  },
  {
    id: "gw_priority_focus",
    pillar: "groundworks",
    sectionId: "gw_diagnostic",
    title: "Priority Growth Focus",
    description: "Lock in the #1 90-day business objective or specific campaign goal.",
    scope: "hybrid",
    segment: "all",
    phase: "strategy",
  },
  {
    id: "gw_kpi_targets",
    pillar: "groundworks",
    sectionId: "gw_diagnostic",
    title: "Success Metrics & KPI Targets",
    description: "Define clear numeric targets (leads, qualified pipeline, ROAS, or revenue) before launch.",
    scope: "hybrid",
    segment: "all",
    phase: "strategy",
  },

  // 1.3 Core Positioning & Brand Identity
  {
    id: "gw_category_design",
    pillar: "groundworks",
    sectionId: "gw_positioning",
    title: "Market Category & Competitive Frame",
    description: "Define the market category you compete in (or reframe) so buyers immediately get your space.",
    scope: "evergreen",
    segment: "all",
    phase: "strategy",
  },
  {
    id: "gw_value_proposition",
    pillar: "groundworks",
    sectionId: "gw_positioning",
    title: "Value Proposition & Messaging Hook",
    description: "Maintain one clear company-wide promise and adapt sharp hooks per campaign audience/offer.",
    scope: "hybrid",
    segment: "all",
    phase: "strategy",
  },
  {
    id: "gw_moat_strategy",
    pillar: "groundworks",
    sectionId: "gw_positioning",
    title: "Defensibility & Moat Strategy",
    description: "Articulate why competitors cannot easily copy you (switching costs, workflow, data, trust).",
    scope: "evergreen",
    segment: "all",
    phase: "strategy",
  },
  {
    id: "gw_buying_committee",
    pillar: "groundworks",
    sectionId: "gw_positioning",
    title: "Buying Committee & Decision Map",
    description: "Map economic buyers, champions, technical evaluators, and procurement sign-off steps.",
    scope: "evergreen",
    segment: "b2b",
    phase: "strategy",
  },
  {
    id: "gw_visual_identity",
    pillar: "groundworks",
    sectionId: "gw_positioning",
    title: "Visual Identity System",
    description: "Standardize primary/secondary logos, color palette, typography, and letterhead templates.",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },
  {
    id: "gw_brand_voice",
    pillar: "groundworks",
    sectionId: "gw_positioning",
    title: "Brand Voice & Messaging Guardrails",
    description: "Define tone of voice, preferred language, proof claims, and phrases to avoid.",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },
  {
    id: "gw_brand_book",
    pillar: "groundworks",
    sectionId: "gw_positioning",
    title: "Internal Brand Book",
    description: "Publish a single reference guide so every teammate and AI agent executes consistently.",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },

  // 1.4 ICP, Offer & Validation
  {
    id: "gw_icp_firmographic",
    pillar: "groundworks",
    sectionId: "gw_pmf_offer",
    title: "Firmographic & Demographic Targeting",
    description: "Define ideal customer criteria (industry, company size, location, revenue tier, role).",
    scope: "evergreen",
    segment: "all",
    phase: "strategy",
  },
  {
    id: "gw_icp_psychographic",
    pillar: "groundworks",
    sectionId: "gw_pmf_offer",
    title: "Psychographic & Behavioral Profile",
    description: "Map customer motivations, daily tools, buying fears, and decision habits.",
    scope: "evergreen",
    segment: "all",
    phase: "strategy",
  },
  {
    id: "gw_jtbd_map",
    pillar: "groundworks",
    sectionId: "gw_pmf_offer",
    title: "Jobs-To-Be-Done (JTBD) Map",
    description: "Capture the functional and emotional outcomes customers hire your solution to achieve.",
    scope: "evergreen",
    segment: "all",
    phase: "strategy",
  },
  {
    id: "gw_core_pricing",
    pillar: "groundworks",
    sectionId: "gw_pmf_offer",
    title: "Core Pricing & Monetization Model",
    description: "Structure base pricing tiers (subscription, flat-fee, retainer, or usage-based).",
    scope: "evergreen",
    segment: "all",
    phase: "strategy",
  },
  {
    id: "gw_value_bundling",
    pillar: "groundworks",
    sectionId: "gw_pmf_offer",
    title: "Value-Tier Packaging & Promo Bundles",
    description: "Keep core packages stable while crafting seasonal bundles or launch offers per promotion.",
    scope: "hybrid",
    segment: "all",
    phase: "strategy",
  },
  {
    id: "gw_risk_reversal",
    pillar: "groundworks",
    sectionId: "gw_pmf_offer",
    title: "Risk Reversal & Guarantees",
    description: "Reduce buyer hesitation with free trials, warranties, pilot terms, or guarantees.",
    scope: "hybrid",
    segment: "all",
    phase: "strategy",
  },
  {
    id: "gw_b2c_promo_offers",
    pillar: "groundworks",
    sectionId: "gw_pmf_offer",
    title: "Promotional, Retail & Loyalty Offers",
    description: "Structure limited-time discounts, voucher tiers, channel margins, and repeat-buyer perks.",
    scope: "campaign",
    segment: "b2c",
    phase: "strategy",
  },
  {
    id: "gw_focus_interviews",
    pillar: "groundworks",
    sectionId: "gw_pmf_offer",
    title: "Qualitative Customer Interviews",
    description: "Run customer interviews to validate real language, objections, and new offer concepts.",
    scope: "hybrid",
    segment: "all",
    phase: "evaluation",
  },
  {
    id: "gw_demand_surveys",
    pillar: "groundworks",
    sectionId: "gw_pmf_offer",
    title: "Demand & Pricing Surveys",
    description: "Validate willingness-to-pay and market appetite with structured customer surveys.",
    scope: "hybrid",
    segment: "all",
    phase: "evaluation",
  },
  {
    id: "gw_competitor_matrix",
    pillar: "groundworks",
    sectionId: "gw_pmf_offer",
    title: "Competitor Feature & Offer Matrix",
    description: "Audit competitor strengths, pricing gaps, and unserved customer complaints.",
    scope: "evergreen",
    segment: "all",
    phase: "strategy",
  },

  // 2.1 Inbound Marketing & Organic Discovery
  {
    id: "rc_search_intent",
    pillar: "reach",
    sectionId: "rc_inbound",
    title: "Search Intent & Keyword Map",
    description: "Group buyer search terms by informational, comparison, and high-intent buying stages.",
    scope: "evergreen",
    segment: "all",
    phase: "strategy",
  },
  {
    id: "rc_onpage_seo",
    pillar: "reach",
    sectionId: "rc_inbound",
    title: "On-Page SEO & Meta Optimization",
    description: "Optimize page titles, headings, and meta descriptions on core and campaign landing pages.",
    scope: "hybrid",
    segment: "all",
    phase: "tactics",
  },
  {
    id: "rc_technical_seo",
    pillar: "reach",
    sectionId: "rc_inbound",
    title: "Technical SEO & Site Health",
    description: "Keep page load speeds fast, mobile UX clean, and sitemaps/schema markup valid.",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },
  {
    id: "rc_digital_pr_links",
    pillar: "reach",
    sectionId: "rc_inbound",
    title: "Digital PR & Authority Backlinks",
    description: "Earn high-credibility mentions, guest features, and backlinks around launches or research.",
    scope: "campaign",
    segment: "all",
    phase: "tactics",
  },
  {
    id: "rc_topic_clusters",
    pillar: "reach",
    sectionId: "rc_inbound",
    title: "Pillar & Topic Cluster Architecture",
    description: "Organize always-on educational articles and resources around your core expertise pillars.",
    scope: "evergreen",
    segment: "all",
    phase: "strategy",
  },
  {
    id: "rc_multimedia_content",
    pillar: "reach",
    sectionId: "rc_inbound",
    title: "Multimedia Content Production",
    description: "Script and publish campaign articles, videos, carousels, infographics, or podcasts.",
    scope: "campaign",
    segment: "all",
    phase: "tactics",
  },
  {
    id: "rc_lead_magnets",
    pillar: "reach",
    sectionId: "rc_inbound",
    title: "Lead Magnets & Diagnostic Assets",
    description: "Create high-value checklists, calculators, or assessments that trade value for contact details.",
    scope: "campaign",
    segment: "all",
    phase: "tactics",
  },
  {
    id: "rc_social_calendar",
    pillar: "reach",
    sectionId: "rc_inbound",
    title: "Social Media Content Calendar",
    description: "Plan and schedule platform-native posts across LinkedIn, Meta, TikTok, YouTube, or X.",
    scope: "campaign",
    segment: "all",
    phase: "tactics",
  },
  {
    id: "rc_short_video",
    pillar: "reach",
    sectionId: "rc_inbound",
    title: "Short-Form Vertical Video",
    description: "Produce punchy Reels, Shorts, and TikTok clips built around strong 3-second hooks.",
    scope: "campaign",
    segment: "all",
    phase: "tactics",
  },
  {
    id: "rc_social_listening",
    pillar: "reach",
    sectionId: "rc_inbound",
    title: "Social Listening & Trend Participation",
    description: "Monitor brand mentions, industry debates, and timely trends for organic engagement.",
    scope: "evergreen",
    segment: "all",
    phase: "tactics",
  },

  // 2.2 Paid Media, Outbound Ads & Creators
  {
    id: "rc_ppc_copy",
    pillar: "reach",
    sectionId: "rc_paid",
    title: "Search Ad Copy & Keyword Testing (PPC)",
    description: "Test responsive search headlines and intent-matched landing pages.",
    scope: "campaign",
    segment: "all",
    phase: "tactics",
  },
  {
    id: "rc_bid_optimization",
    pillar: "reach",
    sectionId: "rc_paid",
    title: "Bid Strategy & CPA/ROAS Targets",
    description: "Align ad platform bidding to target cost-per-lead, CPA, or return on ad spend (ROAS).",
    scope: "campaign",
    segment: "all",
    phase: "tactics",
  },
  {
    id: "rc_negative_keywords",
    pillar: "reach",
    sectionId: "rc_paid",
    title: "Negative Keyword & Placement Hygiene",
    description: "Continuously block wasted ad spend on irrelevant search terms and low-quality placements.",
    scope: "evergreen",
    segment: "all",
    phase: "evaluation",
  },
  {
    id: "rc_shopping_feeds",
    pillar: "reach",
    sectionId: "rc_paid",
    title: "Shopping Feed & Marketplace Ads",
    description: "Optimize product titles, images, and promotions across Google Shopping and marketplaces.",
    scope: "campaign",
    segment: "b2c",
    phase: "tactics",
  },
  {
    id: "rc_lookalike_audiences",
    pillar: "reach",
    sectionId: "rc_paid",
    title: "Lookalike & Retargeting Audiences",
    description: "Build high-intent custom audiences from best customers, site visitors, and engaged leads.",
    scope: "campaign",
    segment: "all",
    phase: "tactics",
  },
  {
    id: "rc_micro_targeting",
    pillar: "reach",
    sectionId: "rc_paid",
    title: "Role, Interest & Behavior Targeting",
    description: "Narrow paid social delivery to qualified buyer segments and geographies.",
    scope: "campaign",
    segment: "all",
    phase: "tactics",
  },
  {
    id: "rc_creative_matrix",
    pillar: "reach",
    sectionId: "rc_paid",
    title: "Ad Creative Matrix Testing",
    description: "Systematically test multiple hooks, visuals, formats, and offer angles to beat fatigue.",
    scope: "campaign",
    segment: "all",
    phase: "tactics",
  },
  {
    id: "rc_influencers",
    pillar: "reach",
    sectionId: "rc_paid",
    title: "Creator, Influencer & Affiliate Campaigns",
    description: "Partner with creators and affiliates using tracked links, promo codes, and deliverables.",
    scope: "campaign",
    segment: "b2c",
    phase: "tactics",
  },
  {
    id: "rc_abm_tal",
    pillar: "reach",
    sectionId: "rc_paid",
    title: "Target Account List (ABM)",
    description: "Curate a named list of high-value target companies for coordinated marketing + sales outreach.",
    scope: "campaign",
    segment: "b2b",
    phase: "strategy",
  },
  {
    id: "rc_direct_mail",
    pillar: "reach",
    sectionId: "rc_paid",
    title: "Executive Direct Mail & Gifting",
    description: "Send personalized physical kits or letters to break through to key decision-makers.",
    scope: "campaign",
    segment: "b2b",
    phase: "tactics",
  },
  {
    id: "rc_ip_ads",
    pillar: "reach",
    sectionId: "rc_paid",
    title: "Account-Targeted Ads",
    description: "Run tailored display/LinkedIn ads aimed specifically at target accounts and buying committees.",
    scope: "campaign",
    segment: "b2b",
    phase: "tactics",
  },

  // 2.3 PR, Events & Brand Experiences
  {
    id: "rc_press_kit",
    pillar: "reach",
    sectionId: "rc_pr_events",
    title: "Press Kit & Executive Bios",
    description: "Keep updated company fact sheets, founder bios, logos, and product screenshots ready.",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },
  {
    id: "rc_media_relations",
    pillar: "reach",
    sectionId: "rc_pr_events",
    title: "Media & Industry Relationships",
    description: "Nurture ongoing relationships with editors, podcast hosts, and community leaders.",
    scope: "evergreen",
    segment: "all",
    phase: "tactics",
  },
  {
    id: "rc_press_releases",
    pillar: "reach",
    sectionId: "rc_pr_events",
    title: "Press Releases & Launch Announcements",
    description: "Distribute major product, partnership, or milestone news across relevant outlets.",
    scope: "campaign",
    segment: "all",
    phase: "tactics",
  },
  {
    id: "rc_webinars",
    pillar: "reach",
    sectionId: "rc_pr_events",
    title: "Webinars & Virtual Workshops",
    description: "Run registration pages, live teaching decks, Q&A, and post-event follow-up offers.",
    scope: "campaign",
    segment: "all",
    phase: "tactics",
  },
  {
    id: "rc_trade_shows",
    pillar: "reach",
    sectionId: "rc_pr_events",
    title: "Trade Shows & Industry Conferences",
    description: "Coordinate booth visuals, lead-capture QR flows, and same-week sales follow-up.",
    scope: "campaign",
    segment: "all",
    phase: "tactics",
  },
  {
    id: "rc_popups",
    pillar: "reach",
    sectionId: "rc_pr_events",
    title: "Pop-Up & Offline Activations",
    description: "Host physical retail pop-ups, sampling, or community events that capture digital leads.",
    scope: "campaign",
    segment: "b2c",
    phase: "tactics",
  },

  // 3.1 Lead Capture, Scoring & CRM Ops
  {
    id: "aq_forms_rotators",
    pillar: "acquisition",
    sectionId: "aq_revops",
    title: "High-Converting Lead Forms & Rotators",
    description: "Keep friction low on core business-wide inquiry forms/WhatsApp rotators and campaign landing forms.",
    scope: "hybrid",
    segment: "all",
    phase: "groundwork",
  },
  {
    id: "aq_lead_scoring",
    pillar: "acquisition",
    sectionId: "aq_revops",
    title: "Automated Lead Scoring",
    description: "Rank incoming leads automatically by fit (profile) and intent (source, page, action).",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },
  {
    id: "aq_lead_routing",
    pillar: "acquisition",
    sectionId: "aq_revops",
    title: "Instant Lead Routing & Assignment",
    description: "Route new inquiries automatically to the right rep or operator (round-robin, region, product).",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },
  {
    id: "aq_pipeline_stages",
    pillar: "acquisition",
    sectionId: "aq_revops",
    title: "CRM Pipeline Stages & SLAs",
    description: "Maintain clear deal stages (New → Qualified → Proposal → Negotiation → Won/Lost) with SLAs.",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },
  {
    id: "aq_enrichment",
    pillar: "acquisition",
    sectionId: "aq_revops",
    title: "Contact & Account Enrichment",
    description: "Fill in missing company, role, and channel context on new leads automatically.",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },
  {
    id: "aq_activity_logging",
    pillar: "acquisition",
    sectionId: "aq_revops",
    title: "Automatic Conversation & Activity Logging",
    description: "Record WhatsApp chats, emails, calls, notes, and tasks centrally on each CRM contact.",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },

  // 3.2 Outbound Outreach & Lead Qualification
  {
    id: "aq_cold_email",
    pillar: "acquisition",
    sectionId: "aq_sales",
    title: "Outbound Email Sequences",
    description: "Write concise, personalized multi-step email sequences tied to a clear problem and CTA.",
    scope: "campaign",
    segment: "all",
    phase: "tactics",
  },
  {
    id: "aq_call_scripts",
    pillar: "acquisition",
    sectionId: "aq_sales",
    title: "Discovery & Phone Outreach Scripts",
    description: "Maintain a core consultative call guide with campaign-specific opening hooks.",
    scope: "hybrid",
    segment: "all",
    phase: "tactics",
  },
  {
    id: "aq_social_selling",
    pillar: "acquisition",
    sectionId: "aq_sales",
    title: "Social Selling & Warm Outreach",
    description: "Engage target buyers on LinkedIn with helpful insights before asking for a meeting.",
    scope: "hybrid",
    segment: "b2b",
    phase: "tactics",
  },
  {
    id: "aq_direct_messaging",
    pillar: "acquisition",
    sectionId: "aq_sales",
    title: "Direct WhatsApp, SMS & Chat Outreach",
    description: "Run opt-in promotional broadcasts, reminders, and conversational follow-ups with cooldowns.",
    scope: "campaign",
    segment: "b2c",
    phase: "tactics",
  },
  {
    id: "aq_qualification",
    pillar: "acquisition",
    sectionId: "aq_sales",
    title: "Qualification Framework (BANT / MEDDPICC)",
    description: "Verify budget, decision authority, core need, timeline, and buying criteria consistently.",
    scope: "evergreen",
    segment: "b2b",
    phase: "strategy",
  },
  {
    id: "aq_pain_discovery",
    pillar: "acquisition",
    sectionId: "aq_sales",
    title: "Pain-Point Diagnostic Conversations",
    description: "Uncover the prospect's real operational or revenue cost of doing nothing.",
    scope: "evergreen",
    segment: "all",
    phase: "tactics",
  },
  {
    id: "aq_tech_fit",
    pillar: "acquisition",
    sectionId: "aq_sales",
    title: "Technical & Operational Fit Check",
    description: "Confirm early that your solution fits the client's workflow, team capacity, and tools.",
    scope: "evergreen",
    segment: "b2b",
    phase: "tactics",
  },

  // 4.1 Sales Closing & Commercial Execution
  {
    id: "cv_tailored_demo",
    pillar: "conversion",
    sectionId: "cv_closing",
    title: "Tailored Demo / Solution Walkthrough",
    description: "Show the product or service mapped directly to the buyer's stated pain points.",
    scope: "evergreen",
    segment: "b2b",
    phase: "tactics",
  },
  {
    id: "cv_roi_calc",
    pillar: "conversion",
    sectionId: "cv_closing",
    title: "ROI & Business Case Calculator",
    description: "Quantify expected revenue lift, time saved, or cost reduction to justify the investment.",
    scope: "evergreen",
    segment: "b2b",
    phase: "tactics",
  },
  {
    id: "cv_map_alignment",
    pillar: "conversion",
    sectionId: "cv_closing",
    title: "Mutual Action Plan (MAP)",
    description: "Agree on a shared step-by-step timeline with the buyer from proposal to launch date.",
    scope: "evergreen",
    segment: "b2b",
    phase: "tactics",
  },
  {
    id: "cv_proposals_slas",
    pillar: "conversion",
    sectionId: "cv_closing",
    title: "Proposal, Quotation & Contract Review",
    description: "Standardize branded quotation/invoice templates, SLAs, and commercial approval rules.",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },
  {
    id: "cv_esignature",
    pillar: "conversion",
    sectionId: "cv_closing",
    title: "Digital Approval & E-Signature Flow",
    description: "Make quote sign-off and payment confirmation fast and trackable.",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },
  {
    id: "cv_checkout_recovery",
    pillar: "conversion",
    sectionId: "cv_closing",
    title: "Frictionless Checkout & Cart Recovery",
    description: "Keep payment methods effortless and run abandoned-cart/pending-payment follow-ups.",
    scope: "hybrid",
    segment: "b2c",
    phase: "tactics",
  },

  // 4.2 Customer Onboarding & Time-to-Value
  {
    id: "cv_sales_cs_handoff",
    pillar: "conversion",
    sectionId: "cv_onboarding",
    title: "Sales-to-Delivery Handoff",
    description: "Pass customer goals, promised scope, and discovery notes cleanly to operations/delivery.",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },
  {
    id: "cv_kickoff",
    pillar: "conversion",
    sectionId: "cv_onboarding",
    title: "Kickoff & First-Win Milestones",
    description: "Align with new clients on immediate quick wins and a clear onboarding checklist.",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },
  {
    id: "cv_integrations",
    pillar: "conversion",
    sectionId: "cv_onboarding",
    title: "Setup, Integrations & Data Migration",
    description: "Help customers connect channels, import records, and go live without technical friction.",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },
  {
    id: "cv_self_serve_kb",
    pillar: "conversion",
    sectionId: "cv_onboarding",
    title: "Self-Serve Knowledge Base & Tutorials",
    description: "Maintain clear how-to docs, short videos, and FAQs for common questions.",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },
  {
    id: "cv_live_training",
    pillar: "conversion",
    sectionId: "cv_onboarding",
    title: "Live Customer Training & Cohort Workshops",
    description: "Host live onboarding or feature-adoption sessions for customer teams.",
    scope: "hybrid",
    segment: "all",
    phase: "tactics",
  },
  {
    id: "cv_inapp_tours",
    pillar: "conversion",
    sectionId: "cv_onboarding",
    title: "In-App Guided Tours",
    description: "Guide new users step-by-step to their first 'aha!' outcome inside the product.",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },
  {
    id: "cv_unboxing",
    pillar: "conversion",
    sectionId: "cv_onboarding",
    title: "Unboxing & First-Use Experience",
    description: "Design memorable packaging, welcome messages, and first-use instructions.",
    scope: "evergreen",
    segment: "b2c",
    phase: "groundwork",
  },

  // 4.3 Account Management & Retention
  {
    id: "cv_health_tracking",
    pillar: "conversion",
    sectionId: "cv_retention",
    title: "Adoption & Customer Health Tracking",
    description: "Monitor active usage, engagement drops, and milestone completion proactively.",
    scope: "evergreen",
    segment: "all",
    phase: "evaluation",
  },
  {
    id: "cv_qbrs",
    pillar: "conversion",
    sectionId: "cv_retention",
    title: "Executive Check-Ins & QBRs",
    description: "Review delivered outcomes and ROI quarterly with decision-makers ahead of renewal.",
    scope: "evergreen",
    segment: "b2b",
    phase: "evaluation",
  },
  {
    id: "cv_renewals",
    pillar: "conversion",
    sectionId: "cv_retention",
    title: "Automated Renewal Workflows",
    description: "Trigger renewal reminders and health reviews 30–90 days before subscription expiry.",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },
  {
    id: "cv_upsell_cross_sell",
    pillar: "conversion",
    sectionId: "cv_retention",
    title: "Cross-Sell, Add-On & Upgrade Playbooks",
    description: "Offer relevant add-ons, higher tiers, or more seats when customers hit growth milestones.",
    scope: "hybrid",
    segment: "all",
    phase: "tactics",
  },
  {
    id: "cv_replenishment",
    pillar: "conversion",
    sectionId: "cv_retention",
    title: "Repeat Purchase, Replenishment & VIP Perks",
    description: "Automate reorder reminders, subscription perks, and seasonal VIP offers.",
    scope: "hybrid",
    segment: "b2c",
    phase: "tactics",
  },
  {
    id: "cv_churn_alerts",
    pillar: "conversion",
    sectionId: "cv_retention",
    title: "Early Churn-Risk Alerts",
    description: "Flag accounts with declining activity, overdue invoices, or unresolved support friction.",
    scope: "evergreen",
    segment: "all",
    phase: "evaluation",
  },
  {
    id: "cv_save_playbook",
    pillar: "conversion",
    sectionId: "cv_retention",
    title: "Customer Save & Recovery Playbook",
    description: "Intervene fast with targeted help, pause/recovery options, or commercial restructuring.",
    scope: "evergreen",
    segment: "all",
    phase: "tactics",
  },
  {
    id: "cv_exit_interviews",
    pillar: "conversion",
    sectionId: "cv_retention",
    title: "Churn Exit Interviews",
    description: "Capture honest reasons when customers leave and feed patterns into product & positioning.",
    scope: "evergreen",
    segment: "all",
    phase: "evaluation",
  },

  // 4.4 Advocacy, Social Proof & Referrals
  {
    id: "cv_case_studies",
    pillar: "conversion",
    sectionId: "cv_advocacy",
    title: "Case Studies & Transformation Stories",
    description: "Turn measurable customer wins into proof assets for your site, sales decks, and ads.",
    scope: "hybrid",
    segment: "all",
    phase: "tactics",
  },
  {
    id: "cv_testimonials",
    pillar: "conversion",
    sectionId: "cv_advocacy",
    title: "Video & Written Testimonials",
    description: "Collect short customer quotes and video clips right after a customer achieves a milestone.",
    scope: "hybrid",
    segment: "all",
    phase: "tactics",
  },
  {
    id: "cv_review_campaigns",
    pillar: "conversion",
    sectionId: "cv_advocacy",
    title: "Public Review Campaigns",
    description: "Run periodic pushes inviting happy customers to review you on Google, G2, or marketplaces.",
    scope: "campaign",
    segment: "all",
    phase: "tactics",
  },
  {
    id: "cv_cab",
    pillar: "conversion",
    sectionId: "cv_advocacy",
    title: "Customer Advisory Board (CAB)",
    description: "Gather top customers periodically to co-shape roadmap priorities and deepen loyalty.",
    scope: "evergreen",
    segment: "b2b",
    phase: "strategy",
  },
  {
    id: "cv_ambassadors",
    pillar: "conversion",
    sectionId: "cv_advocacy",
    title: "Brand Ambassador & Community Perks",
    description: "Reward vocal customers with spotlight features, early access, or partner perks.",
    scope: "evergreen",
    segment: "all",
    phase: "tactics",
  },
  {
    id: "cv_referrals",
    pillar: "conversion",
    sectionId: "cv_advocacy",
    title: "Two-Sided Referral Program",
    description: "Give existing customers a simple referral link/reward that benefits both referrer and friend.",
    scope: "hybrid",
    segment: "all",
    phase: "tactics",
  },
  {
    id: "cv_shared_branding",
    pillar: "conversion",
    sectionId: "cv_advocacy",
    title: "Organic Shared-Output Branding",
    description: "Include subtle 'Powered by' attribution on public forms, links, or documents shared.",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },

  // 5.1 Growth Analytics, Attribution & Reporting
  {
    id: "ex_tags_utms",
    pillar: "expansion",
    sectionId: "ex_analytics",
    title: "Tracking Tags, Pixels & UTM Discipline",
    description: "Install base analytics/ad pixels once and enforce strict UTM naming on every campaign link.",
    scope: "hybrid",
    segment: "all",
    phase: "groundwork",
  },
  {
    id: "ex_web_crm_sync",
    pillar: "expansion",
    sectionId: "ex_analytics",
    title: "Unified Web-to-CRM Data Sync",
    description: "Connect ad/link clicks and form submissions directly to CRM contacts, deals, and revenue.",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },
  {
    id: "ex_product_analytics",
    pillar: "expansion",
    sectionId: "ex_analytics",
    title: "Funnel & Product Journey Analytics",
    description: "Track step-by-step conversion from first visit/click through activation and repeat usage.",
    scope: "evergreen",
    segment: "all",
    phase: "evaluation",
  },
  {
    id: "ex_attribution",
    pillar: "expansion",
    sectionId: "ex_analytics",
    title: "Multi-Touch Attribution Tracking",
    description: "Record both first-touch discovery source and last-touch conversion campaign on deals.",
    scope: "evergreen",
    segment: "all",
    phase: "evaluation",
  },
  {
    id: "ex_channel_roi",
    pillar: "expansion",
    sectionId: "ex_analytics",
    title: "Channel ROI & Budget Allocation Review",
    description: "Evaluate true cost-per-qualified-deal and revenue contribution across paid and organic.",
    scope: "hybrid",
    segment: "all",
    phase: "evaluation",
  },
  {
    id: "ex_exec_dashboard",
    pillar: "expansion",
    sectionId: "ex_analytics",
    title: "Executive Growth Dashboard",
    description: "Track core north-star metrics in one place (Leads, Win Rate, CAC, LTV, MRR/ARR, ROAS).",
    scope: "evergreen",
    segment: "all",
    phase: "evaluation",
  },
  {
    id: "ex_cohort_retention",
    pillar: "expansion",
    sectionId: "ex_analytics",
    title: "Cohort Retention & Payback Analysis",
    description: "Measure how long customers stay and how quickly acquisition spend pays back by cohort.",
    scope: "evergreen",
    segment: "all",
    phase: "evaluation",
  },

  // 5.2 Experimentation & Conversion Optimization
  {
    id: "ex_ab_headlines",
    pillar: "expansion",
    sectionId: "ex_cro",
    title: "Headline & Messaging A/B Tests",
    description: "Test distinct value angles and hooks on landing pages, forms, and outreach.",
    scope: "campaign",
    segment: "all",
    phase: "evaluation",
  },
  {
    id: "ex_layout_tests",
    pillar: "expansion",
    sectionId: "ex_cro",
    title: "Page, Form & Checkout Layout Tests",
    description: "Experiment with page structure, form length, social proof placement, and CTA clarity.",
    scope: "campaign",
    segment: "all",
    phase: "evaluation",
  },
  {
    id: "ex_pricing_tests",
    pillar: "expansion",
    sectionId: "ex_cro",
    title: "Pricing & Offer Framing Experiments",
    description: "Test annual vs. monthly framing, bundle anchors, and trial/guarantee presentation.",
    scope: "campaign",
    segment: "all",
    phase: "evaluation",
  },
  {
    id: "ex_heatmaps",
    pillar: "expansion",
    sectionId: "ex_cro",
    title: "Heatmap, Scroll & Click Audits",
    description: "Inspect where visitors hesitate, stop scrolling, or rage-click on key pages.",
    scope: "hybrid",
    segment: "all",
    phase: "evaluation",
  },
  {
    id: "ex_session_audits",
    pillar: "expansion",
    sectionId: "ex_cro",
    title: "User Session & Onboarding Drop-Off Audits",
    description: "Review real user journeys to eliminate confusing steps in signup or checkout.",
    scope: "hybrid",
    segment: "all",
    phase: "evaluation",
  },
  {
    id: "ex_mvt",
    pillar: "expansion",
    sectionId: "ex_cro",
    title: "Multivariate Testing on High-Traffic Pages",
    description: "Test combinations of hero visuals, headlines, and CTAs when traffic volume supports it.",
    scope: "campaign",
    segment: "all",
    phase: "evaluation",
  },

  // 5.3 Growth Tech Stack & Data Governance
  {
    id: "ex_deduplication",
    pillar: "expansion",
    sectionId: "ex_ops",
    title: "Routine CRM Deduplication & Data Hygiene",
    description: "Merge duplicate contacts/phones and clean stale records on a regular schedule.",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },
  {
    id: "ex_privacy_consent",
    pillar: "expansion",
    sectionId: "ex_ops",
    title: "Privacy, Consent & Messaging Compliance",
    description: "Enforce opt-in consent, unsubscribe handling, and data-protection rules (UU PDP / GDPR).",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },
  {
    id: "ex_field_mapping",
    pillar: "expansion",
    sectionId: "ex_ops",
    title: "Standardized Field Mapping",
    description: "Keep statuses, tags, and custom fields aligned across forms, campaigns, CRM, and Back Office.",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },
  {
    id: "ex_api_sync",
    pillar: "expansion",
    sectionId: "ex_ops",
    title: "Cross-Tool Automation & API Sync",
    description: "Automate repetitive handoffs across CRM, accounting/invoicing, booking, and notifications.",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },
  {
    id: "ex_webhooks_alerts",
    pillar: "expansion",
    sectionId: "ex_ops",
    title: "Real-Time Buyer-Intent Alerts (Webhooks)",
    description: "Trigger instant team notifications when high-value prospects book or request a quote.",
    scope: "evergreen",
    segment: "all",
    phase: "groundwork",
  },
] as const;

export const GROWTH_CHECKLIST_ITEM_MAP = new Map<string, GrowthChecklistItemDef>(
  GROWTH_CHECKLIST_ITEMS.map((item) => [item.id, item]),
);

export type FoundationCategoryId =
  | "discovery"
  | "core_foundations"
  | "channels_sales"
  | "retention_scale";

export interface FoundationCategoryDef {
  id: FoundationCategoryId;
  order: number;
  title: string;
  badge?: string;
  description: string;
  defaultExpanded: boolean;
}

export const FOUNDATION_CATEGORIES: readonly FoundationCategoryDef[] = [
  {
    id: "discovery",
    order: 1,
    title: "Discovery",
    description: "Understand your business baseline, funnel bottlenecks, and 90-day priority goals.",
    defaultExpanded: true,
  },
  {
    id: "core_foundations",
    order: 2,
    title: "Core Foundations",
    badge: "Campaign Essentials",
    description:
      "Required to run winning, on-brand campaigns — positioning, ICP & offer, lead capture, and tracking.",
    defaultExpanded: true,
  },
  {
    id: "channels_sales",
    order: 3,
    title: "Channels & Sales Playbooks",
    description:
      "Always-on organic reach, PR/events, outreach sequences, and sales closing playbooks.",
    defaultExpanded: false,
  },
  {
    id: "retention_scale",
    order: 4,
    title: "Retention & Scale",
    description:
      "Post-sale onboarding, retention, advocacy/referrals, and clean data governance.",
    defaultExpanded: false,
  },
] as const;

export const CORE_FOUNDATION_STAGE_IDS = [
  "gw_positioning",
  "gw_pmf_offer",
  "aq_revops",
  "ex_analytics",
] as const;

export interface GrowthStageDef {
  id: string;
  pillar: GrowthPillarId;
  foundationCategory: FoundationCategoryId;
  title: string;
  generalRemarks: string;
  campaignRemarks: string;
  deliverables: string;
  scopes: readonly ("evergreen" | "campaign")[];
  segments: GrowthSegmentTag;
  steps: readonly string[];
  docKeywords: readonly string[];
}

export const GROWTH_STAGES: readonly GrowthStageDef[] = [
  {
    id: "gw_discovery",
    pillar: "groundworks",
    foundationCategory: "discovery",
    title: "Business Discovery & Baseline",
    generalRemarks:
      "Capture company identity, core products/pricing, revenue streams, and market/competitor landscape.",
    campaignRemarks:
      "Confirm which product/offer this campaign promotes and any target-market shifts.",
    deliverables: "Company Snapshot & Market Overview doc",
    scopes: ["evergreen"],
    segments: "all",
    steps: [
      "Company & Team Profile",
      "Offer & Revenue Snapshot",
      "Market & Competitor Landscape",
      "Consumer Buying Triggers & Journey (B2C)",
    ],
    docKeywords: ["foundation", "overview", "discovery", "company", "profile"],
  },
  {
    id: "gw_diagnostic",
    pillar: "groundworks",
    foundationCategory: "discovery",
    title: "Growth Diagnostic & Goal Alignment",
    generalRemarks:
      "Audit current leads, conversion & CAC baselines, pinpoint funnel bottlenecks, and lock the 90-day priority goal.",
    campaignRemarks:
      "Set the campaign's primary goal, target bottleneck, and numeric KPIs (leads, bookings, ROAS, or revenue).",
    deliverables: "90-Day Growth Targets / Campaign KPI Brief",
    scopes: ["evergreen", "campaign"],
    segments: "all",
    steps: [
      "Baseline Performance Audit",
      "Funnel Bottleneck Diagnosis",
      "Priority Growth Focus",
      "Success Metrics & KPI Targets",
    ],
    docKeywords: ["diagnostic", "goal", "kpi", "brief", "target"],
  },
  {
    id: "gw_positioning",
    pillar: "groundworks",
    foundationCategory: "core_foundations",
    title: "Core Positioning & Brand Identity",
    generalRemarks:
      "Define category framing, company value proposition, moat, visual identity, and brand voice guardrails.",
    campaignRemarks:
      "Sharpen the campaign-specific headline hook and angle while staying inside your brand voice.",
    deliverables: "Positioning & Brand Voice Guide",
    scopes: ["evergreen", "campaign"],
    segments: "all",
    steps: [
      "Market Category & Competitive Frame",
      "Value Proposition & Messaging Hook",
      "Defensibility & Moat Strategy",
      "Buying Committee & Decision Map (B2B)",
      "Visual Identity System",
      "Brand Voice & Messaging Guardrails",
      "Internal Brand Book",
    ],
    docKeywords: ["positioning", "brand", "voice", "messaging", "hook"],
  },
  {
    id: "gw_pmf_offer",
    pillar: "groundworks",
    foundationCategory: "core_foundations",
    title: "ICP, Offer & Validation",
    generalRemarks:
      "Define ideal customer profile (ICP), Jobs-To-Be-Done, core pricing tiers, and competitor matrix.",
    campaignRemarks:
      "Design the campaign's promo offer, bundle, discount mechanics, and risk-reversal guarantee.",
    deliverables: "ICP Sheet & Offer / Promo Structure",
    scopes: ["evergreen", "campaign"],
    segments: "all",
    steps: [
      "Firmographic & Demographic Targeting",
      "Psychographic & Behavioral Profile",
      "Jobs-To-Be-Done (JTBD) Map",
      "Core Pricing & Monetization Model",
      "Value-Tier Packaging & Promo Bundles",
      "Risk Reversal & Guarantees",
      "Promotional, Retail & Loyalty Offers (B2C)",
      "Customer Interviews & Demand Surveys",
    ],
    docKeywords: ["icp", "offer", "pricing", "bundle", "promo", "discount"],
  },
  {
    id: "rc_inbound",
    pillar: "reach",
    foundationCategory: "channels_sales",
    title: "Inbound Marketing & Organic Discovery",
    generalRemarks:
      "Build search intent keyword map, technical SEO health, topic clusters, and always-on social listening.",
    campaignRemarks:
      "Plan campaign content calendar, short-form videos/Reels, lead magnets, and launch landing SEO.",
    deliverables: "Content Calendar, Video Scripts & Lead Magnet",
    scopes: ["evergreen", "campaign"],
    segments: "all",
    steps: [
      "Search Intent & Keyword Map",
      "On-Page SEO & Technical Site Health",
      "Pillar & Topic Cluster Architecture",
      "Multimedia Content & Lead Magnets",
      "Social Media Calendar & Short-Form Video",
    ],
    docKeywords: ["content", "seo", "calendar", "video", "magnet", "social"],
  },
  {
    id: "rc_paid",
    pillar: "reach",
    foundationCategory: "channels_sales",
    title: "Paid Media, Outbound Ads & Creators",
    generalRemarks:
      "Maintain negative keyword & placement hygiene across ad accounts to prevent wasted spend.",
    campaignRemarks:
      "Build ad copy variations, creative matrix, retargeting/lookalike audiences, creator promos, or ABM lists.",
    deliverables: "Ad Copy Matrix & Audience Targeting Plan",
    scopes: ["campaign"],
    segments: "all",
    steps: [
      "Search Ad Copy & Keyword Testing (PPC)",
      "Bid Strategy & CPA/ROAS Targets",
      "Lookalike & Retargeting Audiences",
      "Ad Creative Matrix Testing",
      "Creator / Influencer Campaigns (B2C) or ABM Lists (B2B)",
    ],
    docKeywords: ["ad", "ads", "ppc", "creative", "meta", "tiktok", "abm"],
  },
  {
    id: "rc_pr_events",
    pillar: "reach",
    foundationCategory: "channels_sales",
    title: "PR, Events & Brand Experiences",
    generalRemarks:
      "Keep press kit, founder bios, logos, and ongoing media/community relationships up to date.",
    campaignRemarks:
      "Coordinate launch press releases, webinars, workshops, trade shows, or offline pop-up activations.",
    deliverables: "Press Kit / Event & Webinar Runbook",
    scopes: ["evergreen", "campaign"],
    segments: "all",
    steps: [
      "Press Kit & Executive Bios",
      "Media & Industry Relationships",
      "Press Releases & Launch Announcements",
      "Webinars, Trade Shows & Pop-Up Activations",
    ],
    docKeywords: ["press", "webinar", "event", "pr", "launch"],
  },
  {
    id: "aq_revops",
    pillar: "acquisition",
    foundationCategory: "core_foundations",
    title: "Lead Capture, Scoring & CRM Ops",
    generalRemarks:
      "Set up always-on lead forms, WhatsApp rotators, automated routing, and pipeline SLAs.",
    campaignRemarks:
      "Create dedicated campaign lead form, tracking link, and CRM tag routing for incoming prospects.",
    deliverables: "Lead Form, WhatsApp Link & Pipeline Rules",
    scopes: ["evergreen", "campaign"],
    segments: "all",
    steps: [
      "High-Converting Lead Forms & Rotators",
      "Automated Lead Scoring",
      "Instant Lead Routing & Assignment",
      "CRM Pipeline Stages & SLAs",
      "Enrichment & Activity Logging",
    ],
    docKeywords: ["form", "funnel", "crm", "rotator", "pipeline", "lead"],
  },
  {
    id: "aq_sales",
    pillar: "acquisition",
    foundationCategory: "channels_sales",
    title: "Outbound Outreach & Lead Qualification",
    generalRemarks:
      "Standardize discovery call guide, BANT/MEDDPICC qualification checklist, and pain-point questions.",
    campaignRemarks:
      "Draft campaign-specific email, WhatsApp, and DM outreach scripts with anti-spam follow-up cadences.",
    deliverables: "Outreach Scripts, WhatsApp Sequences & Qualification Guide",
    scopes: ["evergreen", "campaign"],
    segments: "all",
    steps: [
      "Outbound Email Sequences",
      "Discovery & Phone Outreach Scripts",
      "Social Selling (B2B) or Direct WhatsApp/SMS (B2C)",
      "Qualification Framework & Pain-Point Discovery",
    ],
    docKeywords: ["whatsapp", "email", "outreach", "script", "sequence", "messaging"],
  },
  {
    id: "cv_closing",
    pillar: "conversion",
    foundationCategory: "channels_sales",
    title: "Sales Closing & Commercial Execution",
    generalRemarks:
      "Standardize demo flow, ROI calculator, branded quote/invoice templates, SLAs, and checkout recovery.",
    campaignRemarks:
      "Configure campaign-specific promo quote template, checkout flow, and pending-payment reminders.",
    deliverables: "Quote / Proposal Template & Checkout Flow",
    scopes: ["evergreen", "campaign"],
    segments: "all",
    steps: [
      "Tailored Demo & ROI Business Case (B2B)",
      "Mutual Action Plan & Contract Review",
      "Proposal, Quotation & E-Signature Flow",
      "Frictionless Checkout & Cart Recovery (B2C)",
    ],
    docKeywords: ["quote", "proposal", "checkout", "closing", "contract"],
  },
  {
    id: "cv_onboarding",
    pillar: "conversion",
    foundationCategory: "retention_scale",
    title: "Customer Onboarding & Time-to-Value",
    generalRemarks:
      "Define sales-to-delivery handoff, kickoff checklist, self-serve tutorials, and fast first-value milestones.",
    campaignRemarks:
      "Prepare welcome sequence or onboarding guide tailored to buyers from this campaign.",
    deliverables: "Customer Onboarding Checklist & Welcome Kit",
    scopes: ["evergreen"],
    segments: "all",
    steps: [
      "Sales-to-Delivery Handoff",
      "Kickoff & First-Win Milestones",
      "Setup, Integrations & Tutorials",
      "Guided Onboarding & First-Use Experience",
    ],
    docKeywords: ["onboarding", "kickoff", "welcome", "handoff"],
  },
  {
    id: "cv_retention",
    pillar: "conversion",
    foundationCategory: "retention_scale",
    title: "Account Management & Retention",
    generalRemarks:
      "Set up adoption health checks, QBRs/renewals, churn-risk alerts, recovery playbooks, and exit interviews.",
    campaignRemarks:
      "Design post-campaign upsell, cross-sell, or repeat-purchase replenishment follow-ups.",
    deliverables: "Retention, Renewal & Upsell Playbook",
    scopes: ["evergreen", "campaign"],
    segments: "all",
    steps: [
      "Adoption & Customer Health Tracking",
      "Executive Check-Ins, QBRs & Renewals",
      "Cross-Sell, Upsell & Repeat Purchase Playbooks",
      "Early Churn-Risk Alerts & Save Playbook",
    ],
    docKeywords: ["retention", "renewal", "upsell", "churn"],
  },
  {
    id: "cv_advocacy",
    pillar: "conversion",
    foundationCategory: "retention_scale",
    title: "Advocacy, Social Proof & Referrals",
    generalRemarks:
      "Build ongoing testimonial capture, case studies, referral program rewards, and subtle shared branding.",
    campaignRemarks:
      "Launch a dedicated customer review push or referral incentive tied to this campaign.",
    deliverables: "Case Study, Testimonial & Referral Brief",
    scopes: ["evergreen", "campaign"],
    segments: "all",
    steps: [
      "Case Studies & Transformation Stories",
      "Video & Written Testimonials",
      "Public Review Campaigns",
      "Two-Sided Referral Program & Shared Branding",
    ],
    docKeywords: ["case study", "testimonial", "review", "referral"],
  },
  {
    id: "ex_analytics",
    pillar: "expansion",
    foundationCategory: "core_foundations",
    title: "Growth Analytics, Attribution & Reporting",
    generalRemarks:
      "Install Meta/GA4/TikTok tags, connect web-to-CRM sync, and set up the executive growth dashboard.",
    campaignRemarks:
      "Verify `utm_campaign` links, pixel events, and post-campaign ROI / ROAS attribution report.",
    deliverables: "Tracking Setup & Campaign ROI Review",
    scopes: ["evergreen", "campaign"],
    segments: "all",
    steps: [
      "Tracking Tags, Pixels & UTM Discipline",
      "Unified Web-to-CRM Data Sync",
      "Multi-Touch Attribution & Channel ROI",
      "Executive Growth Dashboard & Cohorts",
    ],
    docKeywords: ["analytics", "utm", "roi", "tracking", "attribution", "report"],
  },
  {
    id: "ex_cro",
    pillar: "expansion",
    foundationCategory: "retention_scale",
    title: "Experimentation & Conversion Optimization",
    generalRemarks:
      "Schedule periodic heatmap, scroll, and onboarding drop-off audits on core conversion pages.",
    campaignRemarks:
      "Run A/B tests on campaign headlines, form length, pricing framing, and CTA clarity.",
    deliverables: "A/B Experiment Plan & CRO Findings",
    scopes: ["campaign"],
    segments: "all",
    steps: [
      "Headline & Messaging A/B Tests",
      "Page, Form & Checkout Layout Tests",
      "Pricing & Offer Framing Experiments",
      "Heatmap & Session Drop-Off Audits",
    ],
    docKeywords: ["cro", "experiment", "a/b", "test", "optimize"],
  },
  {
    id: "ex_ops",
    pillar: "expansion",
    foundationCategory: "retention_scale",
    title: "Growth Tech Stack & Data Governance",
    generalRemarks:
      "Standardize CRM deduplication, UU PDP/GDPR opt-in consent, field mapping, and real-time webhook alerts.",
    campaignRemarks:
      "Confirm campaign lead data maps cleanly to CRM fields with compliant opt-in consent.",
    deliverables: "Data Hygiene, Consent & Automation Rules",
    scopes: ["evergreen"],
    segments: "all",
    steps: [
      "Routine CRM Deduplication & Data Hygiene",
      "Privacy, Consent & Messaging Compliance",
      "Standardized Field Mapping",
      "Cross-Tool Automation & Webhooks",
    ],
    docKeywords: ["compliance", "privacy", "governance", "automation", "webhook"],
  },
] as const;

export const GROWTH_STAGE_MAP = new Map<string, GrowthStageDef>(
  GROWTH_STAGES.map((stage) => [stage.id, stage]),
);

export function getStagesForScope(
  scopeKind: "evergreen" | "campaign",
  customerType: "b2b" | "b2c" | "both" = "both",
): GrowthStageDef[] {
  return GROWTH_STAGES.filter(
    (s) =>
      s.scopes.includes(scopeKind) &&
      (customerType === "both" || s.segments === "all" || s.segments === customerType),
  );
}

/**
 * Filters a single stage checklist step for the workspace's live Customer Focus (`b2b`, `b2c`, or `both`):
 * - Hybrid steps (`"X (B2C) or Y (B2B)"` / `"X (B2B) or Y (B2C)"`) resolve cleanly to the matching segment half.
 * - Single-segment steps ending with `(B2B)` or `(B2C)` are suppressed for the opposite focus, and have the redundant suffix removed when single-focus.
 */
export function filterStepForCustomerType(
  step: string,
  customerType: "b2b" | "b2c" | "both" = "both",
): string | null {
  const trimmed = step.trim();
  if (!trimmed) return null;
  if (customerType === "both") return trimmed;

  const hybridMatch = /^(.+?)\s*\((B2B|B2C)\)\s+or\s+(.+?)\s*\((B2B|B2C)\)$/i.exec(trimmed);
  if (hybridMatch) {
    const firstText = hybridMatch[1]!.trim();
    const firstTag = hybridMatch[2]!.toLowerCase();
    const secondText = hybridMatch[3]!.trim();
    const secondTag = hybridMatch[4]!.toLowerCase();
    if (firstTag === customerType) return firstText;
    if (secondTag === customerType) return secondText;
    return null;
  }

  const singleTagMatch = /^(.+?)\s*\((B2B|B2C)\)$/i.exec(trimmed);
  if (singleTagMatch) {
    const label = singleTagMatch[1]!.trim();
    const tag = singleTagMatch[2]!.toLowerCase();
    return tag === customerType ? label : null;
  }

  return trimmed;
}

export function getStageStepsForFocus(
  stage: Pick<GrowthStageDef, "steps">,
  customerType: "b2b" | "b2c" | "both" = "both",
): string[] {
  if (customerType === "both") return [...stage.steps];
  const out: string[] = [];
  for (const step of stage.steps) {
    const resolved = filterStepForCustomerType(step, customerType);
    if (resolved) out.push(resolved);
  }
  return out;
}

export function getEvergreenStagesByCategory(
  customerType: "b2b" | "b2c" | "both" = "both",
): Array<{
  category: FoundationCategoryDef;
  stages: GrowthStageDef[];
}> {
  const evergreenStages = getStagesForScope("evergreen", customerType);
  return FOUNDATION_CATEGORIES.map((category) => ({
    category,
    stages: evergreenStages.filter((s) => s.foundationCategory === category.id),
  })).filter((group) => group.stages.length > 0);
}

export function isItemInDefaultScope(
  item: GrowthChecklistItemDef,
  scopeKind: "evergreen" | "campaign",
): boolean {
  if (scopeKind === "evergreen") {
    return item.scope === "evergreen" || item.scope === "hybrid";
  }
  return item.scope === "campaign" || item.scope === "hybrid";
}

export function isItemMatchingCustomerType(
  item: GrowthChecklistItemDef,
  customerType: "b2b" | "b2c" | "both" = "both",
): boolean {
  if (customerType === "both" || item.segment === "all") return true;
  return item.segment === customerType;
}

export interface PillarProgressSummary {
  pillar: GrowthPillarId;
  total: number;
  applicable: number;
  done: number;
  inProgress: number;
  na: number;
  todo: number;
  pct: number;
}

export function computePillarProgress(
  items: readonly GrowthChecklistItemDef[],
  statusById: Record<string, GrowthChecklistStatus>,
): Record<GrowthPillarId, PillarProgressSummary> {
  const result = {} as Record<GrowthPillarId, PillarProgressSummary>;
  for (const p of GROWTH_PILLARS) {
    result[p.id] = {
      pillar: p.id,
      total: 0,
      applicable: 0,
      done: 0,
      inProgress: 0,
      na: 0,
      todo: 0,
      pct: 0,
    };
  }
  for (const item of items) {
    const bucket = result[item.pillar];
    const st = statusById[item.id] ?? "todo";
    bucket.total += 1;
    if (st === "na") bucket.na += 1;
    else if (st === "done") bucket.done += 1;
    else if (st === "in_progress") bucket.inProgress += 1;
    else bucket.todo += 1;
  }
  for (const p of GROWTH_PILLARS) {
    const b = result[p.id];
    b.applicable = b.total - b.na;
    b.pct = b.applicable === 0 ? (b.total > 0 ? 100 : 0) : Math.round((b.done / b.applicable) * 100);
  }
  return result;
}
