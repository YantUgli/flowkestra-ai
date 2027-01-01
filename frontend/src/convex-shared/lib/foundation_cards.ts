export type FoundationCustomerType = "b2b" | "b2c" | "both";
export type FoundationCardSegment = "all" | "b2b" | "b2c";
export type FoundationCardStatus = "draft" | "synced";
export type FoundationCardSourceKind =
  | "manual"
  | "strategy_room"
  | "ai_framework"
  | "vault_migration";

export type StrategySectionKeyLite =
  | "businessSummary"
  | "marketCompetitors"
  | "icpOffer"
  | "canvas"
  | "channelsQuickWins";

export type FoundationStrategyLink =
  | { section: "businessSummary"; field: "headline" | "coreOffer" | "standoutAngle" }
  | { section: "businessSummary"; field: "brandVoiceTags"; format: "comma_list" }
  | { section: "marketCompetitors"; field: "marketSnapshot" | "biggestOpportunity" }
  | { section: "icpOffer"; field: "primaryBuyer" | "mainPain" | "dreamOutcome" | "corePromise" }
  | { section: "icpOffer"; field: "objections"; format: "line_list" }
  | { section: "canvas"; field: "revenueStreams" | "channels" | "customerRelationships" };

export interface FoundationCardDef {
  cardKey: string;
  stageId: string;
  title: string;
  hint: string;
  placeholder: string;
  segment: FoundationCardSegment;
  strategyLink?: FoundationStrategyLink;
}

/**
 * Single source of truth for Marketing Foundations structured cards across all 14 stages.
 * Plain-English titles keep common business terms and pair each one with a short explanation.
 * Strategy links are strictly 1-to-1 so two-way live sync stays predictable and conflict-free.
 */
export const FOUNDATION_CARD_DEFS: readonly FoundationCardDef[] = [
  // 1.1 Business Discovery & Baseline (gw_discovery)
  {
    cardKey: "gw_company_profile",
    stageId: "gw_discovery",
    title: "Company & Team Profile",
    hint: "Who you are, what your business does, main contacts, and who owns each area.",
    placeholder: "Summarize your company, team size, key contacts, and main roles...",
    segment: "all",
  },
  {
    cardKey: "gw_offer_snapshot",
    stageId: "gw_discovery",
    title: "Value Proposition & Offer Snapshot",
    hint: "What we offer, main pricing, and how it helps customers.",
    placeholder: "List your main products or services and how customers buy them...",
    segment: "all",
    strategyLink: { section: "businessSummary", field: "coreOffer" },
  },
  {
    cardKey: "gw_market_snapshot",
    stageId: "gw_discovery",
    title: "Market Overview & Competitors",
    hint: "What's happening in your market and who else customers compare you with.",
    placeholder: "Note key industry trends and the main alternatives buyers consider...",
    segment: "all",
    strategyLink: { section: "marketCompetitors", field: "marketSnapshot" },
  },
  {
    cardKey: "gw_b2c_buying_journey", // gitleaks:allow
    stageId: "gw_discovery",
    title: "Consumer Buying Triggers",
    hint: "What sparks everyday shoppers to buy — quick impulse vs. taking time to compare.",
    placeholder: "Describe what triggers a purchase and how shoppers research before buying...",
    segment: "b2c",
  },

  // 1.2 Growth Diagnostic & Goal Alignment (gw_diagnostic)
  {
    cardKey: "gw_baseline_audit",
    stageId: "gw_diagnostic",
    title: "Current Numbers Baseline",
    hint: "Where you stand today — monthly leads, sales conversions, ad spend, and revenue.",
    placeholder: "Write your current baseline numbers (even rough estimates help)...",
    segment: "all",
  },
  {
    cardKey: "gw_bottleneck_diagnosis",
    stageId: "gw_diagnostic",
    title: "Biggest Bottlenecks",
    hint: "Where potential customers get stuck or drop off before buying.",
    placeholder: "List the top friction points slowing down leads or sales...",
    segment: "all",
  },
  {
    cardKey: "gw_priority_focus",
    stageId: "gw_diagnostic",
    title: "Top 90-Day Goal",
    hint: "The single most important business goal for the next 3 months.",
    placeholder: "State your #1 priority for the next 90 days...",
    segment: "all",
  },
  {
    cardKey: "gw_kpi_targets",
    stageId: "gw_diagnostic",
    title: "Success Metrics & Targets",
    hint: "KPIs (key numbers) that prove your plan is working — leads, bookings, or revenue.",
    placeholder: "Add clear targets with numbers and timeframes...",
    segment: "all",
  },

  // 1.3 Core Positioning & Brand Identity (gw_positioning)
  {
    cardKey: "gw_category_design",
    stageId: "gw_positioning",
    title: "Market Category",
    hint: "The simple label customers use to understand what type of business you are.",
    placeholder: "In a few words, what category do buyers put you in?",
    segment: "all",
  },
  {
    cardKey: "gw_value_proposition",
    stageId: "gw_positioning",
    title: "Positioning Statement",
    hint: "In one line: how you want customers to remember you.",
    placeholder: "Write your clear one-line headline promise...",
    segment: "all",
    strategyLink: { section: "businessSummary", field: "headline" },
  },
  {
    cardKey: "gw_moat_strategy",
    stageId: "gw_positioning",
    title: "Unique Selling Point",
    hint: "Why choose us over other options — what's hard for competitors to copy.",
    placeholder: "Explain what sets you apart and keeps customers loyal...",
    segment: "all",
    strategyLink: { section: "businessSummary", field: "standoutAngle" },
  },
  {
    cardKey: "gw_buying_committee",
    stageId: "gw_positioning",
    title: "Decision-Makers & Approvals",
    hint: "Who champions you, who checks the details, and who signs the check.",
    placeholder: "List the roles involved in approving a purchase...",
    segment: "b2b",
  },
  {
    cardKey: "gw_visual_identity",
    stageId: "gw_positioning",
    title: "Visual Brand Style",
    hint: "Your logo, brand colors, fonts, and look across docs and social media.",
    placeholder: "Describe your brand colors, fonts, logo rules, and photo style...",
    segment: "all",
  },
  {
    cardKey: "gw_brand_voice",
    stageId: "gw_positioning",
    title: "Brand Voice",
    hint: "How your brand sounds when speaking to customers — and words to avoid.",
    placeholder: "Example: Warm, clear, helpful, no stiff jargon...",
    segment: "all",
    strategyLink: { section: "businessSummary", field: "brandVoiceTags", format: "comma_list" },
  },
  {
    cardKey: "gw_brand_book",
    stageId: "gw_positioning",
    title: "Team Brand Guide",
    hint: "Quick rules so every teammate and AI agent stays consistent.",
    placeholder: "Capture must-follow brand notes for your team and AI helpers...",
    segment: "all",
  },

  // 1.4 ICP, Offer & Validation (gw_pmf_offer)
  {
    cardKey: "gw_icp_firmographic",
    stageId: "gw_pmf_offer",
    title: "Target Customer Profile",
    hint: "Who buys from you most — company size, industry, budget, age, and location.",
    placeholder: "Describe your ideal buyer's size, industry, role, budget, or location...",
    segment: "all",
    strategyLink: { section: "icpOffer", field: "primaryBuyer" },
  },
  {
    cardKey: "gw_icp_psychographic",
    stageId: "gw_pmf_offer",
    title: "Main Problem & Mindset",
    hint: "What frustrates your customer most, worries them, and shapes buying habits.",
    placeholder: "Describe their biggest frustrations and what drives them to act...",
    segment: "all",
    strategyLink: { section: "icpOffer", field: "mainPain" },
  },
  {
    cardKey: "gw_jtbd_map",
    stageId: "gw_pmf_offer",
    title: "Goal They Want",
    hint: "Jobs-To-Be-Done — the practical and personal result customers hire you for.",
    placeholder: "What does success look like after they work with you?",
    segment: "all",
    strategyLink: { section: "icpOffer", field: "dreamOutcome" },
  },
  {
    cardKey: "gw_core_pricing",
    stageId: "gw_pmf_offer",
    title: "Pricing & Revenue Streams",
    hint: "How we make money — flat fee, subscription, retainer, or per-item prices.",
    placeholder: "Outline your main pricing tiers and how customers pay...",
    segment: "all",
    strategyLink: { section: "canvas", field: "revenueStreams" },
  },
  {
    cardKey: "gw_value_bundling",
    stageId: "gw_pmf_offer",
    title: "Packages & Bundles",
    hint: "Simple tiers or seasonal bundles that make it easy to compare and choose.",
    placeholder: "List your starter, standard, or bundled packages...",
    segment: "all",
  },
  {
    cardKey: "gw_risk_reversal",
    stageId: "gw_pmf_offer",
    title: "Main Promise & Guarantees",
    hint: "The result customers can count on — plus trials or policies that lower hesitation.",
    placeholder: "State your promise and any trial, pilot, refund, or support guarantee...",
    segment: "all",
    strategyLink: { section: "icpOffer", field: "corePromise" },
  },
  {
    cardKey: "gw_b2c_promo_offers", // gitleaks:allow
    stageId: "gw_pmf_offer",
    title: "Promotions, Retail & Loyalty",
    hint: "Limited-time discounts, vouchers, and repeat-buyer rewards for shoppers.",
    placeholder: "Note promo ideas, voucher rules, or loyalty perks...",
    segment: "b2c",
  },
  {
    cardKey: "gw_focus_interviews",
    stageId: "gw_pmf_offer",
    title: "Common Questions & Doubts",
    hint: "Real objections heard in customer chats — one doubt per line.",
    placeholder: "List the top reasons someone might hesitate before buying...",
    segment: "all",
    strategyLink: { section: "icpOffer", field: "objections", format: "line_list" },
  },
  {
    cardKey: "gw_demand_surveys",
    stageId: "gw_pmf_offer",
    title: "Customer Feedback & Surveys",
    hint: "What surveys or polls reveal about pricing comfort and new offer ideas.",
    placeholder: "Summarize survey results or questions you want to test...",
    segment: "all",
  },
  {
    cardKey: "gw_competitor_matrix",
    stageId: "gw_pmf_offer",
    title: "Biggest Opportunity",
    hint: "Where we can stand out that competitors are missing.",
    placeholder: "Describe the biggest gap competitors leave open for you...",
    segment: "all",
    strategyLink: { section: "marketCompetitors", field: "biggestOpportunity" },
  },

  // 2.1 Inbound Marketing & Organic Discovery (rc_inbound)
  {
    cardKey: "rc_search_intent",
    stageId: "rc_inbound",
    title: "Search Topics & Keywords",
    hint: "What buyers type into Google when learning, comparing, or ready to buy.",
    placeholder: "List key questions and search phrases customers use...",
    segment: "all",
  },
  {
    cardKey: "rc_onpage_seo",
    stageId: "rc_inbound",
    title: "Page Titles & SEO Basics",
    hint: "Clear headlines and summaries so your main pages show up nicely in search.",
    placeholder: "Note priority pages to update and target phrases...",
    segment: "all",
  },
  {
    cardKey: "rc_technical_seo",
    stageId: "rc_inbound",
    title: "Website Speed & Health",
    hint: "Keeping pages fast, mobile-friendly, and easy for search engines to read.",
    placeholder: "Track speed fixes, mobile layout issues, or broken links...",
    segment: "all",
  },
  {
    cardKey: "rc_topic_clusters",
    stageId: "rc_inbound",
    title: "Core Content Themes",
    hint: "The 3–5 main topics you post about regularly to build trust.",
    placeholder: "List your recurring educational topics and guides...",
    segment: "all",
  },
  {
    cardKey: "rc_social_listening",
    stageId: "rc_inbound",
    title: "Trends & Mentions",
    hint: "Watching brand mentions and timely industry conversations worth joining.",
    placeholder: "Note hashtags, accounts, groups, or news topics to watch...",
    segment: "all",
  },

  // 2.3 PR, Events & Brand Experiences (rc_pr_events)
  {
    cardKey: "rc_press_kit",
    stageId: "rc_pr_events",
    title: "Press Kit & Founder Bios",
    hint: "Ready-to-share company facts, founder story, logos, and screenshots.",
    placeholder: "Draft your short company bio, founder story, and asset links...",
    segment: "all",
  },
  {
    cardKey: "rc_media_relations",
    stageId: "rc_pr_events",
    title: "Media & Community Contacts",
    hint: "Journalists, podcast hosts, and community leaders worth staying in touch with.",
    placeholder: "List key publications, podcasts, or community partners...",
    segment: "all",
  },

  // 3.1 Lead Capture, Scoring & CRM Ops (aq_revops)
  {
    cardKey: "aq_forms_rotators",
    stageId: "aq_revops",
    title: "Channels & Lead Capture",
    hint: "How customers find and contact you — forms, WhatsApp links, and chat.",
    placeholder: "List your main channels and inquiry forms...",
    segment: "all",
    strategyLink: { section: "canvas", field: "channels" },
  },
  {
    cardKey: "aq_lead_scoring",
    stageId: "aq_revops",
    title: "Lead Priority Rules",
    hint: "How you spot hot leads first based on fit and buying signals.",
    placeholder: "Define what makes a lead high, medium, or low priority...",
    segment: "all",
  },
  {
    cardKey: "aq_lead_routing",
    stageId: "aq_revops",
    title: "Lead Assignment Rules",
    hint: "Who gets each new inquiry so nobody waits too long for a reply.",
    placeholder: "Describe how new leads are routed by team, region, or product...",
    segment: "all",
  },
  {
    cardKey: "aq_pipeline_stages",
    stageId: "aq_revops",
    title: "Sales Pipeline Stages",
    hint: "Simple steps from new lead to won deal, plus target reply times.",
    placeholder: "List your deal stages and expected follow-up speed...",
    segment: "all",
  },
  {
    cardKey: "aq_enrichment",
    stageId: "aq_revops",
    title: "Key Contact Details to Save",
    hint: "The must-have info saved for every new lead (role, company, need, source).",
    placeholder: "Note which contact fields your team should always capture...",
    segment: "all",
  },
  {
    cardKey: "aq_activity_logging",
    stageId: "aq_revops",
    title: "Chat & Call Note Rules",
    hint: "Keeping WhatsApp, email, call notes, and tasks together on each contact.",
    placeholder: "Write your team's simple rule for logging updates...",
    segment: "all",
  },

  // 3.2 Outbound Outreach & Lead Qualification (aq_sales)
  {
    cardKey: "aq_call_scripts",
    stageId: "aq_sales",
    title: "Call & Message Openers",
    hint: "Friendly scripts for first calls or outreach messages.",
    placeholder: "Draft your opening lines and key discovery questions...",
    segment: "all",
  },
  {
    cardKey: "aq_social_selling",
    stageId: "aq_sales",
    title: "Warm Social Outreach",
    hint: "Building relationships on LinkedIn or social media before pitching.",
    placeholder: "Describe who to connect with and how to start helpful chats...",
    segment: "b2b",
  },
  {
    cardKey: "aq_qualification",
    stageId: "aq_sales",
    title: "Buyer Fit Checklist",
    hint: "Checking budget, authority, real need, and timing early.",
    placeholder: "List the must-check questions before sending a custom proposal...",
    segment: "b2b",
  },
  {
    cardKey: "aq_pain_discovery",
    stageId: "aq_sales",
    title: "Problem Discovery Questions",
    hint: "Questions that uncover what doing nothing is really costing the buyer.",
    placeholder: "Write 3–5 simple questions to understand their urgency...",
    segment: "all",
  },
  {
    cardKey: "aq_tech_fit",
    stageId: "aq_sales",
    title: "Setup & Fit Check",
    hint: "Making sure your solution fits the client's workflow, team, and tools.",
    placeholder: "Note technical or team requirements to verify early...",
    segment: "b2b",
  },

  // 4.1 Sales Closing & Commercial Execution (cv_closing)
  {
    cardKey: "cv_tailored_demo",
    stageId: "cv_closing",
    title: "Custom Demo Guide",
    hint: "How to walk a prospect through your offer using their real problem.",
    placeholder: "Outline the flow of a great 20-minute demo or walkthrough...",
    segment: "b2b",
  },
  {
    cardKey: "cv_roi_calc",
    stageId: "cv_closing",
    title: "Value & Payback Estimate",
    hint: "ROI — showing expected time saved, cost cut, or extra revenue.",
    placeholder: "Write simple math or examples that justify your price...",
    segment: "b2b",
  },
  {
    cardKey: "cv_map_alignment",
    stageId: "cv_closing",
    title: "Shared Launch Timeline",
    hint: "Step-by-step dates agreed with the buyer from proposal to kickoff.",
    placeholder: "Draft typical milestones and owners from yes to launch...",
    segment: "b2b",
  },
  {
    cardKey: "cv_proposals_slas",
    stageId: "cv_closing",
    title: "Quotes, Proposals & Approvals",
    hint: "Standard quote templates, terms, and discount approval rules.",
    placeholder: "Note standard payment terms, validity, and approval limits...",
    segment: "all",
  },
  {
    cardKey: "cv_esignature",
    stageId: "cv_closing",
    title: "Fast Sign-Off & Payment",
    hint: "Making it effortless for buyers to say yes, sign, and pay.",
    placeholder: "Outline your sign-off and payment confirmation steps...",
    segment: "all",
  },
  {
    cardKey: "cv_checkout_recovery",
    stageId: "cv_closing",
    title: "Checkout & Payment Follow-Ups",
    hint: "Simple payment options and gentle reminders for unfinished orders.",
    placeholder: "List payment methods and follow-up timing for pending carts...",
    segment: "b2c",
  },

  // 4.2 Customer Onboarding & Time-to-Value (cv_onboarding)
  {
    cardKey: "cv_sales_cs_handoff",
    stageId: "cv_onboarding",
    title: "Sales-to-Delivery Handoff",
    hint: "Passing customer goals and promises cleanly so clients never repeat themselves.",
    placeholder: "List what sales shares with the delivery team on every win...",
    segment: "all",
  },
  {
    cardKey: "cv_kickoff",
    stageId: "cv_onboarding",
    title: "Welcome & First Quick Win",
    hint: "Helping new customers see their first real result fast.",
    placeholder: "Outline your kickoff checklist and first-week milestone...",
    segment: "all",
  },
  {
    cardKey: "cv_integrations",
    stageId: "cv_onboarding",
    title: "Setup & Getting Started",
    hint: "Connecting tools, importing data, and removing tech friction early.",
    placeholder: "Note setup steps or accounts needed to get started...",
    segment: "all",
  },
  {
    cardKey: "cv_self_serve_kb",
    stageId: "cv_onboarding",
    title: "Help Guides & FAQs",
    hint: "Short how-to guides and videos for common customer questions.",
    placeholder: "List the top guides or FAQs customers ask for most...",
    segment: "all",
  },
  {
    cardKey: "cv_live_training",
    stageId: "cv_onboarding",
    title: "Live Training Sessions",
    hint: "Group workshops or kickoff calls that help teams get confident quickly.",
    placeholder: "Describe training format, length, and key topics...",
    segment: "all",
  },
  {
    cardKey: "cv_inapp_tours",
    stageId: "cv_onboarding",
    title: "Guided First Steps",
    hint: "Walking new users step by step toward their first success.",
    placeholder: "List the 3–5 first actions every new user should complete...",
    segment: "all",
  },
  {
    cardKey: "cv_unboxing",
    stageId: "cv_onboarding",
    title: "First-Use & Unboxing Experience",
    hint: "Memorable packaging, welcome notes, and simple first-use instructions.",
    placeholder: "Describe what customers see and feel on day one...",
    segment: "b2c",
  },

  // 4.3 Account Management & Retention (cv_retention)
  {
    cardKey: "cv_health_tracking",
    stageId: "cv_retention",
    title: "Customer Health Check",
    hint: "Spotting active, happy customers vs. accounts slowing down.",
    placeholder: "List simple signs that a customer is getting value (or drifting)...",
    segment: "all",
  },
  {
    cardKey: "cv_qbrs",
    stageId: "cv_retention",
    title: "Quarterly Check-Ins",
    hint: "Reviewing results and next goals with key business clients.",
    placeholder: "Outline what you review every quarter ahead of renewal...",
    segment: "b2b",
  },
  {
    cardKey: "cv_renewals",
    stageId: "cv_retention",
    title: "Customer Relationships & Renewals",
    hint: "How we stay close, earn trust, and follow up before renewals.",
    placeholder: "Describe how you keep in touch and handle upcoming renewals...",
    segment: "all",
    strategyLink: { section: "canvas", field: "customerRelationships" },
  },
  {
    cardKey: "cv_upsell_cross_sell",
    stageId: "cv_retention",
    title: "Upgrades & Add-Ons",
    hint: "Offering helpful extras or higher plans once customers succeed.",
    placeholder: "List natural add-ons or upgrade triggers for happy buyers...",
    segment: "all",
  },
  {
    cardKey: "cv_replenishment",
    stageId: "cv_retention",
    title: "Repeat Orders & VIP Perks",
    hint: "Gentle reorder reminders, subscriptions, and loyal-customer treats.",
    placeholder: "Note reorder timing and perks for returning shoppers...",
    segment: "b2c",
  },
  {
    cardKey: "cv_churn_alerts",
    stageId: "cv_retention",
    title: "Early Warning Signs",
    hint: "Spotting unhappy or quiet customers before they decide to leave.",
    placeholder: "List red flags like unpaid bills, silence, or repeat complaints...",
    segment: "all",
  },
  {
    cardKey: "cv_save_playbook",
    stageId: "cv_retention",
    title: "Customer Recovery Plan",
    hint: "Helpful options (coaching, pause, or adjusted plan) when a buyer hesitates to stay.",
    placeholder: "Write the steps to support and save at-risk customers...",
    segment: "all",
  },
  {
    cardKey: "cv_exit_interviews",
    stageId: "cv_retention",
    title: "Exit Feedback",
    hint: "Learning honest reasons when customers leave so you can keep improving.",
    placeholder: "List 2–3 polite questions to ask when someone cancels...",
    segment: "all",
  },

  // 4.4 Advocacy, Social Proof & Referrals (cv_advocacy)
  {
    cardKey: "cv_case_studies",
    stageId: "cv_advocacy",
    title: "Customer Success Stories",
    hint: "Before-and-after stories showing real results for future buyers.",
    placeholder: "Note best client wins you can turn into short stories...",
    segment: "all",
  },
  {
    cardKey: "cv_testimonials",
    stageId: "cv_advocacy",
    title: "Quotes & Testimonials",
    hint: "Short written or video praise collected right after a customer win.",
    placeholder: "Note when and how you ask happy customers for a quick quote...",
    segment: "all",
  },
  {
    cardKey: "cv_cab",
    stageId: "cv_advocacy",
    title: "Customer Feedback Group",
    hint: "Inviting loyal business clients to help shape what you build next.",
    placeholder: "List who to invite and how often you meet...",
    segment: "b2b",
  },
  {
    cardKey: "cv_ambassadors",
    stageId: "cv_advocacy",
    title: "Superfan & Community Perks",
    hint: "Thanking vocal supporters with early access, shout-outs, or rewards.",
    placeholder: "Describe simple ways to celebrate and reward your biggest fans...",
    segment: "all",
  },
  {
    cardKey: "cv_referrals",
    stageId: "cv_advocacy",
    title: "Referral Program",
    hint: "Easy link or reward when happy customers introduce a friend.",
    placeholder: "Outline what both the referrer and their friend receive...",
    segment: "all",
  },
  {
    cardKey: "cv_shared_branding",
    stageId: "cv_advocacy",
    title: "Subtle Brand Credit",
    hint: "Small 'Powered by' links on shared forms, quotes, or templates.",
    placeholder: "Decide where subtle brand links make sense (and where not to)...",
    segment: "all",
  },

  // 5.1 Growth Analytics, Attribution & Reporting (ex_analytics)
  {
    cardKey: "ex_tags_utms",
    stageId: "ex_analytics",
    title: "Tracking Links & Pixels",
    hint: "Using clean link tags (UTM) and ad pixels so you know where clicks come from.",
    placeholder: "Document your simple naming rule for campaign links...",
    segment: "all",
  },
  {
    cardKey: "ex_web_crm_sync",
    stageId: "ex_analytics",
    title: "Website-to-CRM Connection",
    hint: "Making sure form fills and link clicks show up cleanly on customer records.",
    placeholder: "List which forms, links, or ads feed directly into your CRM...",
    segment: "all",
  },
  {
    cardKey: "ex_product_analytics",
    stageId: "ex_analytics",
    title: "Customer Journey Tracking",
    hint: "Watching each step from first visit to purchase and repeat orders.",
    placeholder: "List the key steps you want to measure across the journey...",
    segment: "all",
  },
  {
    cardKey: "ex_attribution",
    stageId: "ex_analytics",
    title: "Where Sales Come From",
    hint: "Attribution — noting both how a buyer first found you and what closed the deal.",
    placeholder: "Describe how you credit channels for leads and won sales...",
    segment: "all",
  },
  {
    cardKey: "ex_channel_roi",
    stageId: "ex_analytics",
    title: "Channel Return Review",
    hint: "Comparing spend vs. real sales so you double down on what actually works.",
    placeholder: "Note how often you review channel spend and results...",
    segment: "all",
  },
  {
    cardKey: "ex_exec_dashboard",
    stageId: "ex_analytics",
    title: "Weekly Scorecard",
    hint: "One simple view of your main numbers — leads, win rate, cost, and revenue.",
    placeholder: "Pick the 4–6 numbers you want to check every week...",
    segment: "all",
  },
  {
    cardKey: "ex_cohort_retention",
    stageId: "ex_analytics",
    title: "Payback & Repeat Rate",
    hint: "How long customers stick around and how fast marketing spend pays itself back.",
    placeholder: "Record target retention period or payback goals...",
    segment: "all",
  },

  // 5.3 Growth Tech Stack & Data Governance (ex_ops)
  {
    cardKey: "ex_deduplication",
    stageId: "ex_ops",
    title: "Clean Contact Records",
    hint: "Merging duplicate phones/emails regularly so customer history stays tidy.",
    placeholder: "Set a simple routine for keeping contact lists clean...",
    segment: "all",
  },
  {
    cardKey: "ex_privacy_consent",
    stageId: "ex_ops",
    title: "Privacy & Opt-In Rules",
    hint: "Respecting permission, unsubscribe requests, and data-protection rules.",
    placeholder: "Document your consent rules for WhatsApp, email, and forms...",
    segment: "all",
  },
  {
    cardKey: "ex_field_mapping",
    stageId: "ex_ops",
    title: "Shared Statuses & Tags",
    hint: "Using the same tags and status names across forms, CRM, and Back Office.",
    placeholder: "List your standard tags and naming conventions...",
    segment: "all",
  },
  {
    cardKey: "ex_api_sync",
    stageId: "ex_ops",
    title: "Connected Tools & Automation",
    hint: "Automating repetitive handoffs between CRM, invoices, bookings, and alerts.",
    placeholder: "List tools connected together and manual tasks to automate next...",
    segment: "all",
  },
  {
    cardKey: "ex_webhooks_alerts",
    stageId: "ex_ops",
    title: "Instant Buyer Alerts",
    hint: "Alerting your team right away when a high-value lead books or asks for a quote.",
    placeholder: "Note which events should trigger an instant team notification...",
    segment: "all",
  },
] as const;

export const FOUNDATION_CARD_MAP: ReadonlyMap<string, FoundationCardDef> = new Map(
  FOUNDATION_CARD_DEFS.map((card) => [card.cardKey, card]),
);

const CARDS_BY_STAGE: ReadonlyMap<string, readonly FoundationCardDef[]> = (() => {
  const map = new Map<string, FoundationCardDef[]>();
  for (const card of FOUNDATION_CARD_DEFS) {
    const list = map.get(card.stageId) ?? [];
    list.push(card);
    map.set(card.stageId, list);
  }
  return map;
})();

export function cardMatchesCustomerFocus(
  card: Pick<FoundationCardDef, "segment">,
  customerType: FoundationCustomerType = "both",
): boolean {
  if (customerType === "both" || card.segment === "all") return true;
  return card.segment === customerType;
}

export function getFoundationCardsForStage(stageId: string): readonly FoundationCardDef[] {
  return CARDS_BY_STAGE.get(stageId) ?? [];
}

export function splitFoundationCardsForFocus(
  stageId: string,
  customerType: FoundationCustomerType = "both",
): { visible: FoundationCardDef[]; hidden: FoundationCardDef[] } {
  const all = getFoundationCardsForStage(stageId);
  const visible: FoundationCardDef[] = [];
  const hidden: FoundationCardDef[] = [];
  for (const card of all) {
    if (cardMatchesCustomerFocus(card, customerType)) {
      visible.push(card);
    } else {
      hidden.push(card);
    }
  }
  return { visible, hidden };
}

export function getFoundationCardStageIds(): string[] {
  return Array.from(CARDS_BY_STAGE.keys());
}

export function getFoundationCardsLinkedToSection(
  section: StrategySectionKeyLite,
): FoundationCardDef[] {
  return FOUNDATION_CARD_DEFS.filter((card) => card.strategyLink?.section === section);
}

/**
 * Formats all Synced cards in a Foundation stage into a clean living playbook document
 * mirrored into Company Vault, Campaigns, Landing Pages, and AI agent context.
 */
export function buildSyncedFoundationMarkdown(
  stageTitle: string,
  cards: readonly { def: FoundationCardDef; content: string }[],
): string {
  const nonEmpty = cards
    .map((c) => ({ def: c.def, content: c.content.trim() }))
    .filter((c) => c.content.length > 0);
  if (nonEmpty.length === 0) return "";
  const sections = nonEmpty.map(
    ({ def, content }) => `## ${def.title}\n_${def.hint}_\n\n${content}`,
  );
  return `# ${stageTitle}\n\n${sections.join("\n\n")}`;
}

export function parseCommaList(raw: string): string[] {
  return raw
    .split(/[,\n]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 12);
}

export function parseLineList(raw: string): string[] {
  return raw
    .split(/\n+/)
    .map((s) => s.replace(/^[-*•\d.)\s]+/, "").trim())
    .filter(Boolean)
    .slice(0, 12);
}

export function readStrategyLinkText(
  report: {
    businessSummary?: {
      headline: string;
      coreOffer: string;
      standoutAngle: string;
      brandVoiceTags: string[];
    };
    marketCompetitors?: {
      marketSnapshot: string;
      biggestOpportunity: string;
    };
    icpOffer?: {
      primaryBuyer: string;
      mainPain: string;
      dreamOutcome: string;
      corePromise: string;
      objections: string[];
    };
    canvas?: {
      revenueStreams: string;
      channels: string;
      customerRelationships: string;
    };
  },
  link: FoundationStrategyLink,
): string | null {
  if (link.section === "businessSummary") {
    const s = report.businessSummary;
    if (!s) return null;
    if (link.field === "brandVoiceTags") {
      return s.brandVoiceTags.length > 0 ? s.brandVoiceTags.join(", ") : "";
    }
    return s[link.field];
  }
  if (link.section === "marketCompetitors") {
    const s = report.marketCompetitors;
    if (!s) return null;
    return s[link.field];
  }
  if (link.section === "icpOffer") {
    const s = report.icpOffer;
    if (!s) return null;
    if (link.field === "objections") {
      return s.objections.length > 0 ? s.objections.join("\n") : "";
    }
    return s[link.field];
  }
  const s = report.canvas;
  if (!s) return null;
  return s[link.field];
}
