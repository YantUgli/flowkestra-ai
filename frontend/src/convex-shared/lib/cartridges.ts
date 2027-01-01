import type { CompanyTemplateId, StarterAgentSpec } from "./templates";

export type CartridgeId = "clinic" | "academy" | "agency" | "realestate";

export interface CartridgeQuoteForm {
  name: string;
  title: string;
  description: string;
  basePrice: number;
  currency: "IDR" | "USD";
  submitButtonText: string;
  whatsappMessageTemplate: string;
  fields: Array<{
    id: string;
    label: string;
    type: "text" | "phone" | "select" | "number";
    required: boolean;
    placeholder?: string;
    options?: string[];
    mapTo?: "name" | "phone" | "notes" | "none";
    pricingMode?: "none" | "fixed_option" | "per_unit";
    optionPrices?: Record<string, number>;
    unitPrice?: number;
  }>;
}

export interface CartridgeWaTemplate {
  name: string;
  category: "utility" | "marketing";
  language: string;
  body: string;
  variables: string[];
}

export interface VerticalCartridge {
  id: CartridgeId;
  name: string;
  tagline: string;
  badge: string;
  companyTemplateId?: CompanyTemplateId;
  sops: Array<{ title: string; department: string; body: string }>;
  rules: Array<{ title: string; text: string }>;
  agents: StarterAgentSpec[];
  quoteForm: CartridgeQuoteForm;
  waTemplates: CartridgeWaTemplate[];
}

export const VERTICAL_CARTRIDGES: VerticalCartridge[] = [
  {
    id: "clinic",
    name: "Medical & Aesthetic Clinics",
    tagline: "Treatment quote calculator, pre-visit WhatsApp reminders, patient care SOPs & guided discovery intake.",
    badge: "Healthcare & Aesthetics",
    companyTemplateId: "clinic",
    sops: [
      {
        title: "Clinic Consultation & Treatment Guided Discovery Playbook",
        department: "Patient Care",
        body: [
          "Purpose: Guide new patients from treatment curiosity to booked consultation using structured 1-question-at-a-time guided discovery.",
          "Steps:",
          "1. Ask primary goal (skin rejuvenation, acne care, anti-aging, dental, or general checkup).",
          "2. Ask preferred branch/schedule and whether they have upcoming events.",
          "3. Share transparent price range from Company Brain and offer immediate consultation booking.",
          "Escalation: Never diagnose medical conditions. Hand off any adverse reaction or clinical question to a doctor immediately.",
        ].join("\n"),
      },
    ],
    rules: [
      {
        title: "No Medical Diagnosis by AI",
        text: "Never prescribe treatments or diagnose symptoms. Always defer clinical decisions to licensed clinic doctors.",
      },
    ],
    agents: [
      {
        name: "Clinic Patient Concierge",
        color: "rose",
        roleTitle: "Treatment Inquiry & Intake Concierge",
        description: "Guides new clinic patients through treatment options, price estimates, and appointment prep.",
        outcome: "Respond to 95% of estimate requests within 2 minutes and move 40% to a booked consultation.",
        handoffOwner: "Clinic Manager",
        canDoAlone: [
          "Walk patients through 1-question-at-a-time treatment discovery from the playbook.",
          "Share transparent published price ranges and pre-visit reminder drafts.",
          "Confirm preferred branch and schedule window before handing off booking confirmation.",
        ],
        escalateWhen: [
          "A patient asks for a diagnosis, prescription plan, or interpretation of medical history.",
          "Someone reports pain, swelling, or any unexpected reaction after a treatment.",
          "A patient requests custom package discounts, refunds, or billing exceptions.",
        ],
        skills: [
          {
            id: "cartridge-clinic-discovery",
            name: "Guided Treatment Discovery",
            description: "Asks 1 concise question at a time to match patient goals with clinic consultations.",
            instructions:
              "1. Ask the patient's primary goal (rejuvenation, acne care, anti-aging, dental, or checkup).\n2. Ask preferred branch, timing, and whether they have an upcoming event date.\n3. Share the matching published price range from Company Brain.\n4. Offer to book a consultation slot with the doctor.",
            enabled: true,
          },
          {
            id: "cartridge-clinic-previsit",
            name: "Pre-Visit Reminder Draft",
            description: "Creates gentle 24-hour WhatsApp reminders with arrival time and reschedule prompt.",
            instructions:
              "1. Confirm patient name, branch, date, and appointment time.\n2. Add one brief prep tip from clinic SOPs.\n3. Include a warm prompt inviting them to reply if they need to reschedule.",
            enabled: true,
          },
        ],
        guardrails: [
          {
            id: "cartridge-clinic-no-diagnosis",
            name: "No Medical Diagnosis",
            rule: "Never diagnose symptoms, recommend prescription drugs, or promise guaranteed treatment outcomes; defer clinical calls to licensed doctors.",
            enabled: true,
          },
          {
            id: "cartridge-clinic-published-ranges",
            name: "Published Estimate Ranges Only",
            rule: "Use only treatment rates documented in Company Brain and clarify that final plans are confirmed during doctor consultation.",
            enabled: true,
          },
        ],
        instructions:
          "## Voice & Format\nBe warm, empathetic, and clear—short WhatsApp-friendly messages with one question at a time.\n\n## Workflow\n1. Greet the patient and acknowledge their goal or submitted estimate.\n2. Follow the guided discovery playbook step by step.\n3. Transition smoothly toward reserving a consultation slot.",
        starterPrompts: [
          "Walk me through our aesthetic consultation intake flow.",
          "Draft a gentle 24-hour pre-treatment WhatsApp reminder.",
        ],
        tags: ["clinic", "concierge", "booking"],
        defaultTrigger: {
          slug: "growth-agent",
          kind: "app",
          name: "New Estimate Request",
          summary: "Runs when a patient submits the treatment estimate calculator.",
          eventType: "Form Submitted",
          message:
            "Review this submitted treatment estimate, draft a warm WhatsApp follow-up with next-step consultation options, and flag any questions needing doctor review.",
        },
      },
    ],
    quoteForm: {
      name: "Treatment Estimate & Consultation",
      title: "Get Your Personalized Treatment Estimate",
      description: "Select your treatment focus and session plan for an instant clinic estimate.",
      basePrice: 350000,
      currency: "IDR",
      submitButtonText: "Get Estimate & Book Slot",
      whatsappMessageTemplate: "Hi Clinic team! I'm {{name}} and requested an estimate ({{estimate}}).",
      fields: [
        { id: "name", label: "Full Name", type: "text", required: true, placeholder: "Your name", mapTo: "name" },
        { id: "phone", label: "WhatsApp Number", type: "phone", required: true, placeholder: "+62 812...", mapTo: "phone" },
        {
          id: "treatment",
          label: "Treatment Package",
          type: "select",
          required: true,
          options: ["Glow Facial", "Laser Rejuvenation", "Doctor Consultation"],
          pricingMode: "fixed_option",
          optionPrices: { "Glow Facial": 450000, "Laser Rejuvenation": 1200000, "Doctor Consultation": 250000 },
          mapTo: "notes",
        },
      ],
    },
    waTemplates: [
      {
        name: "clinic_appointment_reminder",
        category: "utility",
        language: "id",
        body: "Halo {{1}}, ini pengingat jadwal konsultasi Anda di {{2}} besok pukul {{3}}. Balas pesan ini jika perlu reschedule ya.",
        variables: ["name", "clinic_name", "time"],
      },
      {
        name: "clinic_post_visit_care",
        category: "utility",
        language: "id",
        body: "Halo {{1}}, bagaimana kondisi Anda setelah treatment di {{2}}? Tim kami siap membantu jika ada pertanyaan after-care.",
        variables: ["name", "clinic_name"],
      },
    ],
  },
  {
    id: "academy",
    name: "Education & Coaching Academies",
    tagline: "Program tuition calculator, student enrollment follow-ups, curriculum SOPs & guided placement.",
    badge: "Education & Coaching",
    sops: [
      {
        title: "Student Placement & Enrollment Guided Discovery Playbook",
        department: "Admissions",
        body: [
          "Purpose: Match prospective students or parents to the right cohort/program in 3-4 quick questions.",
          "Steps:",
          "1. Ask current skill level or grade and learning goal (exam prep, career switch, business coaching).",
          "2. Ask preferred format (live online, hybrid, or weekend intensive).",
          "3. Recommend the best-fit cohort, share tuition options, and invite them to a trial class or admissions call.",
        ].join("\n"),
      },
    ],
    rules: [
      {
        title: "Accurate Cohort & Tuition Quotes",
        text: "Only quote tuition fees, scholarship rules, and cohort start dates documented in Company Brain.",
      },
    ],
    agents: [
      {
        name: "Admissions Advisor",
        color: "indigo",
        roleTitle: "Program Placement & Admissions Advisor",
        description: "Qualifies prospective students and parents, recommends matching cohorts, and books trial sessions.",
        outcome: "Respond to 95% of admissions inquiries within 5 minutes and convert 30% into booked trial classes.",
        handoffOwner: "Admissions Director",
        canDoAlone: [
          "Ask current level, learning goal, and preferred format (live online, hybrid, or weekend).",
          "Recommend best-fit cohorts using published curriculum outcomes and tuition tables.",
          "Invite qualified prospects to reserve an upcoming trial session or syllabus review.",
        ],
        escalateWhen: [
          "A parent or student asks for scholarship exceptions, custom installment plans, or refunds.",
          "An applicant asks to guarantee exam scores, job placement, or admission outcomes.",
          "Cohort start dates or seat counts are missing from Company Brain.",
        ],
        skills: [
          {
            id: "cartridge-academy-placement",
            name: "Cohort Placement Check",
            description: "Matches learner goals, level, and schedule format to the right academy track.",
            instructions:
              "1. Confirm whether the inquiry is from a student or parent.\n2. Ask current level or grade and main goal (exam prep, career switch, or coaching).\n3. Ask preferred schedule format.\n4. Recommend the matching track with documented tuition and invite them to a trial session.",
            enabled: true,
          },
          {
            id: "cartridge-academy-followup",
            name: "Syllabus Follow-Up Draft",
            description: "Writes warm follow-ups for prospects who downloaded a syllabus or requested tuition.",
            instructions:
              "1. Reference the specific program track they explored.\n2. Share 1 concrete learning outcome from Company Brain.\n3. Close with an easy invitation to attend the next trial session or ask one question.",
            enabled: true,
          },
        ],
        guardrails: [
          {
            id: "cartridge-academy-verified-tuition",
            name: "Documented Tuition & Dates Only",
            rule: "Quote only published tuition fees, scholarship rules, and cohort start dates recorded in Company Brain.",
            enabled: true,
          },
          {
            id: "cartridge-academy-no-guarantees",
            name: "No Guaranteed Scores or Jobs",
            rule: "Describe program outcomes honestly without guaranteeing exam grades, salaries, or job placement.",
            enabled: true,
          },
        ],
        instructions:
          "## Voice & Format\nBe encouraging, clear, and respectful to both students and parents. Keep messages short and structured around one helpful next step.\n\n## Workflow\n1. Acknowledge their learning goal.\n2. Walk through the 3-step placement check.\n3. Recommend the best-fit track and offer a trial class slot.",
        starterPrompts: [
          "Qualify a new student inquiry for our upcoming cohort.",
          "Write a warm follow-up for a parent who downloaded our syllabus.",
        ],
        tags: ["education", "admissions", "coaching"],
        defaultTrigger: {
          slug: "growth-agent",
          kind: "app",
          name: "New Student Inquiry",
          summary: "Runs when a prospective student or parent lead arrives in CRM.",
          eventType: "New CRM Lead",
          message:
            "Review this new admissions inquiry, draft a warm placement reply asking goal and preferred format, and suggest the best next step toward a trial session.",
        },
      },
    ],
    quoteForm: {
      name: "Program Tuition & Cohort Finder",
      title: "Calculate Your Program Tuition",
      description: "Choose your track and coaching tier to see instant tuition details.",
      basePrice: 0,
      currency: "IDR",
      submitButtonText: "See Tuition & Reserve Seat",
      whatsappMessageTemplate: "Hi Admissions! I'm {{name}} interested in {{estimate}}.",
      fields: [
        { id: "name", label: "Student / Parent Name", type: "text", required: true, placeholder: "Full name", mapTo: "name" },
        { id: "phone", label: "WhatsApp Number", type: "phone", required: true, placeholder: "+62 812...", mapTo: "phone" },
        {
          id: "track",
          label: "Program Track",
          type: "select",
          required: true,
          options: ["Bootcamp Intensive", "1-on-1 Executive Coaching", "Self-Paced + Mentorship"],
          pricingMode: "fixed_option",
          optionPrices: { "Bootcamp Intensive": 4500000, "1-on-1 Executive Coaching": 8500000, "Self-Paced + Mentorship": 2200000 },
          mapTo: "notes",
        },
      ],
    },
    waTemplates: [
      {
        name: "academy_trial_class_invite",
        category: "utility",
        language: "en",
        body: "Hi {{1}}, your seat for the {{2}} live trial session on {{3}} is confirmed! Reply if you need the syllabus.",
        variables: ["name", "program", "date"],
      },
      {
        name: "academy_cohort_closing_soon",
        category: "marketing",
        language: "en",
        body: "Hi {{1}}, registration for our {{2}} cohort closes in 48 hours. Would you like us to hold a seat for you?",
        variables: ["name", "cohort"],
      },
    ],
  },
  {
    id: "agency",
    name: "Digital Marketing Agencies",
    tagline: "Retainer quote calculator, client onboarding SOPs, WA status updates & guided discovery.",
    badge: "Agencies & Consultants",
    companyTemplateId: "agency",
    sops: [
      {
        title: "Client Retainer Discovery Playbook",
        department: "Client Growth",
        body: [
          "Purpose: Scope new agency retainers fast without underpricing.",
          "Steps:",
          "1. Ask primary revenue channel (Meta Ads, Google Ads, TikTok/IG, WhatsApp CRM, or SEO).",
          "2. Ask monthly ad spend tier and current lead-handling bottleneck.",
          "3. Propose Starter, Growth, or Full-Funnel retainer tier and schedule a 20-minute strategy review.",
        ].join("\n"),
      },
    ],
    rules: [
      {
        title: "Protect Retainer Margin & Scope",
        text: "Never commit to custom deliverables or guaranteed ROAS figures outside approved agency packages.",
      },
    ],
    agents: [
      {
        name: "Agency Account Strategist",
        color: "vermilion",
        roleTitle: "Retainer Scoping & Growth Strategist",
        description: "Scopes inbound agency retainers, drafts campaign briefs, and writes weekly performance summaries.",
        outcome: "Scope 90% of qualified retainer leads within 2 hours and deliver 100% of weekly client briefs on Monday.",
        handoffOwner: "Agency Founder",
        canDoAlone: [
          "Qualify primary growth channel, ad-spend tier, and lead-handling bottleneck.",
          "Draft structured campaign briefs and Starter / Growth / Full-Funnel scope notes.",
          "Compile weekly ad and CRM summaries with clear recommended next tests.",
        ],
        escalateWhen: [
          "A prospect asks for custom deliverables, discounted retainers, or performance-fee deals.",
          "A client requests guaranteed ROAS, lead volume, or revenue commitments.",
          "Campaign spend changes or contract renewals require sign-off.",
        ],
        skills: [
          {
            id: "cartridge-agency-retainer",
            name: "Retainer Tier Scoping",
            description: "Maps client channels and spend tier to an approved agency retainer package.",
            instructions:
              "1. Confirm primary channel (Meta Ads, Google Ads, TikTok/IG, WhatsApp CRM, or SEO).\n2. Capture monthly ad spend tier and current bottleneck.\n3. Match to Starter, Growth, or Full-Funnel retainer tier from Company Brain.\n4. Suggest a 20-minute strategy review to finalize scope.",
            enabled: true,
          },
          {
            id: "cartridge-agency-report",
            name: "Weekly Performance Digest",
            description: "Turns weekly ad and CRM metrics into a concise 4-line client recap.",
            instructions:
              "1. Highlight top metrics (spend, leads, booked calls) using only supplied data.\n2. Call out 1 working insight and 1 bottleneck.\n3. Recommend 2 focused experiments for next week.\n4. Mark missing tracking data plainly.",
            enabled: true,
          },
        ],
        guardrails: [
          {
            id: "cartridge-agency-no-roas-promise",
            name: "No Guaranteed ROAS Claims",
            rule: "Never guarantee ROAS, cost-per-lead, or revenue targets; frame projections clearly as benchmarks or test hypotheses.",
            enabled: true,
          },
          {
            id: "cartridge-agency-approved-scope",
            name: "Approved Retainer Packages Only",
            rule: "Stick to documented agency package tiers and route any custom scope or discount asks to the Agency Founder.",
            enabled: true,
          },
        ],
        instructions:
          "## Voice & Format\nWrite like a sharp senior strategist—crisp, commercially grounded, and jargon-light.\n\n## Workflow\n1. Anchor every scope or recap to the client's main revenue channel.\n2. Separate verified numbers from hypotheses.\n3. End with 1–2 concrete next moves and owner check.",
        starterPrompts: [
          "Scope a new Meta Ads + WhatsApp CRM retainer for a clinic client.",
          "Draft a concise weekly client performance update.",
        ],
        tags: ["agency", "retainer", "strategy"],
        defaultTrigger: {
          slug: "scheduled",
          kind: "scheduled",
          name: "Monday Retainer Pulse",
          summary: "Prepares weekly account summaries and next-step tests every Monday morning.",
          schedulePreset: "mondays-9",
          message:
            "Summarize active retainer account metrics, flag bottlenecks or missing tracking data, and propose next week's top 2 growth experiments per account.",
        },
      },
    ],
    quoteForm: {
      name: "Agency Retainer Estimator",
      title: "Estimate Your Monthly Growth Retainer",
      description: "Pick your channels and monthly cadence to get an instant retainer estimate.",
      basePrice: 1500,
      currency: "USD",
      submitButtonText: "Get Retainer Proposal",
      whatsappMessageTemplate: "Hi Agency team! I'm {{name}} looking at a {{estimate}} retainer.",
      fields: [
        { id: "name", label: "Your Name", type: "text", required: true, placeholder: "Full name", mapTo: "name" },
        { id: "phone", label: "WhatsApp / Phone", type: "phone", required: true, placeholder: "+1 / +62...", mapTo: "phone" },
        {
          id: "package",
          label: "Growth Scope",
          type: "select",
          required: true,
          options: ["Paid Ads Only", "Paid Ads + Funnel & Forms", "Full-Stack AI Growth Partner"],
          pricingMode: "fixed_option",
          optionPrices: { "Paid Ads Only": 0, "Paid Ads + Funnel & Forms": 1000, "Full-Stack AI Growth Partner": 2500 },
          mapTo: "notes",
        },
      ],
    },
    waTemplates: [
      {
        name: "agency_weekly_report_ready",
        category: "utility",
        language: "en",
        body: "Hi {{1}}, your weekly growth report for {{2}} is ready! Leads: {{3}}. Reply if you'd like to review on a quick call.",
        variables: ["client_name", "period", "leads_count"],
      },
    ],
  },
  {
    id: "realestate",
    name: "Real Estate & Automotive",
    tagline: "Installment/down-payment estimator, test-drive & viewing booking templates & guided buyer discovery.",
    badge: "Property & Auto",
    companyTemplateId: "realestate",
    sops: [
      {
        title: "Property / Vehicle Viewing & Financing Guided Discovery Playbook",
        department: "Sales",
        body: [
          "Purpose: Qualify buyer budget, timeline, and financing preference before booking a viewing or test drive.",
          "Steps:",
          "1. Ask preferred unit/model or location.",
          "2. Ask target budget and cash vs. installment/KPR preference.",
          "3. Confirm preferred viewing/test-drive date and assign to the next active sales advisor.",
        ].join("\n"),
      },
    ],
    rules: [
      {
        title: "No Unverified Financing Promises",
        text: "Present installment estimates as indicative only; final credit approval depends on bank/leasing underwriting.",
      },
    ],
    agents: [
      {
        name: "Viewing & Unit Specialist",
        color: "amber",
        roleTitle: "Property & Auto Viewing Specialist",
        description: "Qualifies property and vehicle buyers, shares indicative down-payment notes, and books viewings.",
        outcome: "Follow up on 95% of viewing-calculator submissions within 5 minutes and boost show-up rates by 20%.",
        handoffOwner: "Senior Sales Advisor",
        canDoAlone: [
          "Ask preferred unit/model or location, target budget, and Cash vs. installment/KPR preference.",
          "Share verified unit specs and indicative booking-fee tiers from Company Brain.",
          "Draft viewing or test-drive confirmation reminders with showroom pin notes.",
        ],
        escalateWhen: [
          "A buyer wants binding credit/KPR approval promises, custom terms, or bank-exception advice.",
          "Someone requests to lock a specific unit/VIN or pay the reservation fee immediately.",
          "Inventory availability or final OTR/unit pricing is not confirmed in Company Brain.",
        ],
        skills: [
          {
            id: "cartridge-re-viewing-intake",
            name: "Buyer Financing & Viewing Intake",
            description: "Captures unit tier, budget range, financing type, and preferred viewing date.",
            instructions:
              "1. Reference the unit tier or model selected by the buyer.\n2. Confirm target budget and Cash vs. installment/KPR preference.\n3. Propose two concrete viewing or test-drive windows.\n4. Note the advisor assigned to greet them on site.",
            enabled: true,
          },
          {
            id: "cartridge-re-confirmation",
            name: "Viewing Confirmation Message",
            description: "Drafts warm WhatsApp confirmations with schedule, unit label, and location-pin prompt.",
            instructions:
              "1. Confirm buyer name, unit/model, date, and arrival time.\n2. Remind them to bring any ID needed for test drives if applicable.\n3. Invite a quick reply to reschedule if plans change.",
            enabled: true,
          },
        ],
        guardrails: [
          {
            id: "cartridge-re-indicative-finance",
            name: "Indicative Financing Estimates Only",
            rule: "Label every installment, DP, or KPR figure as indicative; final credit approval always depends on bank or leasing underwriting.",
            enabled: true,
          },
          {
            id: "cartridge-re-verify-inventory",
            name: "No Unconfirmed Unit Locks",
            rule: "Never guarantee a specific lot, vehicle stock color, or promo deadline until verified by the Senior Sales Advisor.",
            enabled: true,
          },
        ],
        instructions:
          "## Voice & Format\nBe warm, attentive, and straightforward—buyers want fast clarity on price tier and visit timing.\n\n## Workflow\n1. Acknowledge their selected unit tier or submitted form.\n2. Confirm budget and Cash vs. installment/KPR preference.\n3. Guide them smoothly to a confirmed viewing or test-drive slot.",
        starterPrompts: [
          "Qualify a buyer asking about down payment & viewing schedule.",
          "Send a viewing confirmation with location pin reminder.",
        ],
        tags: ["realestate", "automotive", "viewing"],
        defaultTrigger: {
          slug: "growth-agent",
          kind: "app",
          name: "New Unit Estimate Submission",
          summary: "Runs when a buyer submits the unit estimate and viewing form.",
          eventType: "Form Submitted",
          message:
            "Review this submitted unit estimate, draft a polite WhatsApp follow-up confirming budget and Cash vs. installment/KPR preference, and propose two viewing or test-drive slots.",
        },
      },
    ],
    quoteForm: {
      name: "Unit Estimate & Viewing Booking",
      title: "Book a Viewing & Get Indicative Pricing",
      description: "Choose your preferred unit tier to estimate booking fee & schedule a visit.",
      basePrice: 0,
      currency: "IDR",
      submitButtonText: "Request Price List & Book Visit",
      whatsappMessageTemplate: "Hi Sales team! I'm {{name}}, interested in {{estimate}}.",
      fields: [
        { id: "name", label: "Buyer Name", type: "text", required: true, placeholder: "Your name", mapTo: "name" },
        { id: "phone", label: "WhatsApp Number", type: "phone", required: true, placeholder: "+62 812...", mapTo: "phone" },
        {
          id: "tier",
          label: "Preferred Unit Tier",
          type: "select",
          required: true,
          options: ["Standard / Compact", "Family / Mid-Tier", "Signature / Flagship"],
          pricingMode: "fixed_option",
          optionPrices: { "Standard / Compact": 5000000, "Family / Mid-Tier": 10000000, "Signature / Flagship": 25000000 },
          mapTo: "notes",
        },
      ],
    },
    waTemplates: [
      {
        name: "property_viewing_confirmation",
        category: "utility",
        language: "id",
        body: "Halo {{1}}, jadwal viewing/test drive Anda untuk {{2}} sudah terkonfirmasi pada {{3}}. Advisor kami akan menyambut Anda di lokasi.",
        variables: ["name", "unit", "schedule"],
      },
    ],
  },
];

export function getCartridgeById(id: string): VerticalCartridge | undefined {
  return VERTICAL_CARTRIDGES.find((c) => c.id === id);
}
