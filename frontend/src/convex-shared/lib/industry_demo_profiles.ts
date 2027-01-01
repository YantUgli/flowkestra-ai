export interface DemoLeadMessage {
  direction: "inbound" | "outbound_ai" | "outbound_human" | "whisper";
  senderName: string;
  content: string;
  minutesAgo: number;
}

export interface DemoLeadSpec {
  name: string;
  phone: string;
  email: string;
  company: string;
  stageId: "new_lead" | "contacted" | "qualified" | "proposal" | "won";
  dealValue: number;
  tags: string[];
  notes: string;
  source: "whatsapp";
  minutesAgo: number;
  mode: "ai" | "manual";
  status: "open" | "needs_human" | "closed";
  unreadCount: number;
  escalationReason?: string;
  aiReview: string;
  messages: DemoLeadMessage[];
  task?: {
    title: string;
    completed: boolean;
    hoursFromNow: number;
  };
}

export interface IndustryDemoProfile {
  id: string;
  label: string;
  whatsappDisplayName: string;
  leads: DemoLeadSpec[];
  catalogItems: Array<{
    name: string;
    category: string;
    price: number;
    currency: string;
    depositPercent: number;
    description: string;
  }>;
  bookingPages: {
    appointment: {
      name: string;
      slugPrefix: string;
      title: string;
      description: string;
      durationMinutes: number;
      locationType: "google_meet" | "in_person";
      locationLabel: string;
      openSlotTitle: string;
      openSlotNotes: string;
    };
    program: {
      name: string;
      slugPrefix: string;
      title: string;
      description: string;
      durationMinutes: number;
      locationType: "google_meet" | "in_person";
      locationLabel: string;
      slotTitle: string;
    };
  };
  automations: Array<{
    name: string;
    triggerType: "keyword" | "stage_change";
    triggerConfig: string;
    actionSummary: string;
  }>;
  marketing: {
    positioningTitle: string;
    positioningBody: string;
    icpTitle: string;
    icpBody: string;
    campaignName: string;
    campaignGoal: string;
    landingTitle: string;
    landingHeadline: string;
    landingSubheadline: string;
    socialPosts: Array<{
      platform: "instagram" | "linkedin";
      caption: string;
      dayOffset: number;
    }>;
  };
  chatbot: {
    name: string;
    welcomeMessage: string;
    quickPrompts: string[];
  };
  backOffice: {
    quoteTitle: string;
    quoteLineItem: string;
    quoteAmountCents: number;
    approvalReason: string;
    invoiceTitle: string;
    invoiceAmountCents: number;
    receiptTitle: string;
    receiptAmountCents: number;
    syncSource: string;
    syncSummary: string;
  };
  projectSuite: {
    name: string;
    description: string;
    boardTitle: string;
    boardHtml: string;
    docTitle: string;
    docContent: string;
    userPrompt: string;
    agentReply: string;
  };
}

function makeSuiteHtml(title: string, bullets: string[]): string {
  const items = bullets
    .map((b) => `<li style="margin:6px 0;color:#cbd5e1;font-size:13px;">${b}</li>`)
    .join("");
  return `<style>html,body{margin:0;padding:12px;background:#18181b;font-family:Inter,ui-sans-serif,system-ui,sans-serif;}</style><div style="background:#131c2e;border:1px solid rgba(148,163,184,0.18);border-radius:14px;padding:20px 22px;"><div style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.06em;color:#60a5fa;">Demo Project Brief</div><h2 style="margin:6px 0 10px;font-size:18px;font-weight:700;color:#f8fafc;">${title}</h2><ul style="margin:0;padding-left:18px;">${items}</ul></div>`;
}

export const INDUSTRY_DEMO_PROFILES: Record<string, IndustryDemoProfile> = {
  clinic: {
    id: "clinic",
    label: "Clinic & Healthcare",
    whatsappDisplayName: "Lumina Aesthetic & Care (Demo)",
    leads: [
      {
        name: "Nadia Permata",
        phone: "6281234567811",
        email: "nadia.permata@example.com",
        company: "Self-Pay Patient",
        stageId: "qualified",
        dealValue: 480,
        tags: ["VIP", "Aesthetic"],
        notes: "Interested in Laser Rejuvenation package + doctor consult.",
        source: "whatsapp",
        minutesAgo: 9,
        mode: "manual",
        status: "needs_human",
        unreadCount: 2,
        escalationReason: "Requested doctor confirmation on sensitive skin",
        aiReview:
          "Patient asking about Laser Rejuvenation ($480) with rosacea history — escalated for nurse/doctor pre-screening.",
        messages: [
          {
            direction: "inbound",
            senderName: "Nadia Permata",
            content: "Hi, I want to book the Pico Laser package this week. How much is a 3-session bundle?",
            minutesAgo: 26,
          },
          {
            direction: "outbound_ai",
            senderName: "Patient Care Receptionist",
            content:
              "Hi Nadia! Our 3-Session Pico Glow Bundle is $480 and includes a complimentary doctor skin assessment. Would you like me to reserve a slot?",
            minutesAgo: 25,
          },
          {
            direction: "inbound",
            senderName: "Nadia Permata",
            content: "Yes, though I have mild rosacea—can a doctor confirm it's safe before I pay the deposit?",
            minutesAgo: 9,
          },
          {
            direction: "whisper",
            senderName: "System Escalation",
            content: "Medical suitability question detected (rosacea). Handed to Clinic Coordinator / Doctor desk.",
            minutesAgo: 9,
          },
        ],
        task: { title: "Confirm rosacea suitability with Dr. Maya for Nadia", completed: false, hoursFromNow: 6 },
      },
      {
        name: "Budi Hartono",
        phone: "6281398765412",
        email: "budi.h@example.com",
        company: "Corporate Wellness",
        stageId: "new_lead",
        dealValue: 220,
        tags: ["Dental", "New"],
        notes: "Asking about dental scaling & whitening weekend hours.",
        source: "whatsapp",
        minutesAgo: 20,
        mode: "ai",
        status: "open",
        unreadCount: 1,
        aiReview: "Weekend dental scaling & whitening inquiry ($220). AI actively guiding to Saturday slots.",
        messages: [
          {
            direction: "inbound",
            senderName: "Budi Hartono",
            content: "Halo, apakah klinik buka hari Sabtu untuk scaling dan whitening gigi?",
            minutesAgo: 22,
          },
          {
            direction: "outbound_ai",
            senderName: "Patient Care Receptionist",
            content:
              "Halo Pak Budi! Betul, kami buka Sabtu jam 09:00–17:00. Paket Scaling + Whitening saat ini $220. Mau kami kirim link pilih jam?",
            minutesAgo: 20,
          },
        ],
        task: { title: "Send Saturday dental slot link to Budi", completed: false, hoursFromNow: 18 },
      },
      {
        name: "Sinta Dewi",
        phone: "6281122334413",
        email: "sinta.dewi@example.com",
        company: "Self-Pay Patient",
        stageId: "proposal",
        dealValue: 850,
        tags: ["Treatment Plan"],
        notes: "Reviewed custom 6-week skin restoration estimate.",
        source: "whatsapp",
        minutesAgo: 70,
        mode: "manual",
        status: "open",
        unreadCount: 0,
        aiReview: "Treatment estimate ($850) sent; awaiting 50% booking deposit.",
        messages: [
          {
            direction: "inbound",
            senderName: "Sinta Dewi",
            content: "Thank you for the consultation! Can you send the itemized quote?",
            minutesAgo: 95,
          },
          {
            direction: "outbound_human",
            senderName: "Clinic Coordinator",
            content: "Hi Sinta, just sent your 6-week restoration estimate ($850). Let us know when you're ready to lock in session 1.",
            minutesAgo: 70,
          },
        ],
      },
      {
        name: "Rizky Pratama",
        phone: "6287899887714",
        email: "rizky.p@example.com",
        company: "Self-Pay Patient",
        stageId: "won",
        dealValue: 350,
        tags: ["Returning Patient"],
        notes: "Completed session 1; scheduled 14-day follow-up.",
        source: "whatsapp",
        minutesAgo: 1440,
        mode: "ai",
        status: "closed",
        unreadCount: 0,
        aiReview: "Completed initial treatment ($350) cleanly. Post-care check-in active.",
        messages: [
          {
            direction: "inbound",
            senderName: "Rizky Pratama",
            content: "Terima kasih pelayanannya tadi sangat nyaman!",
            minutesAgo: 1450,
          },
          {
            direction: "outbound_ai",
            senderName: "Patient Care Receptionist",
            content: "Sama-sama Pak Rizky! Jangan lupa gunakan sunscreen SPF 50 besok pagi ya.",
            minutesAgo: 1440,
          },
        ],
      },
    ],
    catalogItems: [
      {
        name: "[Demo] 3-Session Pico Glow & Doctor Consult",
        category: "Aesthetic Package",
        price: 480,
        currency: "USD",
        depositPercent: 30,
        description: "3x Pico laser toning sessions with doctor skin mapping & post-care kit.",
      },
      {
        name: "[Demo] Executive Dental Scaling & Whitening",
        category: "Dental Care",
        price: 220,
        currency: "USD",
        depositPercent: 50,
        description: "Full ultrasonic scaling, polish, and 45-minute LED whitening session.",
      },
    ],
    bookingPages: {
      appointment: {
        name: "[Demo] 20-Min Doctor Skin Assessment",
        slugPrefix: "demo-skin-consult",
        title: "Book Your Doctor Skin & Treatment Consultation",
        description: "Meet our licensed doctor in-clinic or online before starting your treatment.",
        durationMinutes: 20,
        locationType: "in_person",
        locationLabel: "Main Clinic — Consultation Room 2",
        openSlotTitle: "[Demo] Morning Doctor Consult Window",
        openSlotNotes: "Daily consultation slots for new treatment inquiries.",
      },
      program: {
        name: "[Demo] Saturday Wellness & Checkup Day",
        slugPrefix: "demo-wellness-day",
        title: "Weekend Preventive Health & Skin Screening",
        description: "Reserve a Saturday morning slot for full checkup and treatment planning.",
        durationMinutes: 60,
        locationType: "in_person",
        locationLabel: "Main Clinic — Wellness Wing",
        slotTitle: "[Demo] Saturday Wellness Screening",
      },
    },
    automations: [
      {
        name: "[Demo] Treatment Inquiry → Instant Consult Booking Link",
        triggerType: "keyword",
        triggerConfig: "laser, facial, whitening, booking, harga",
        actionSummary: "Replies with treatment range and sends Doctor Consultation booking link.",
      },
      {
        name: "[Demo] 48-Hour Post-Visit Care Check-In",
        triggerType: "stage_change",
        triggerConfig: "stage=won",
        actionSummary: "Sends gentle recovery checklist 48 hours after treatment completion.",
      },
    ],
    marketing: {
      positioningTitle: "[Demo] Clinic Value Proposition & Patient Trust",
      positioningBody: "Doctor-led aesthetic and preventive care with transparent upfront treatment estimates and calm 1-on-1 follow-ups.",
      icpTitle: "[Demo] Primary Patient Persona",
      icpBody: "Urban professionals aged 26–48 seeking safe, doctor-verified treatments with zero pushy upsells.",
      campaignName: "[Demo] Year-End Glow & Wellness Campaign",
      campaignGoal: "Generate 40 qualified consultation bookings this month via WhatsApp & Instagram.",
      landingTitle: "[Demo] Doctor-Led Skin & Dental Consultation",
      landingHeadline: "Safe, Doctor-Led Treatments Tailored to Your Skin",
      landingSubheadline: "Book a 20-minute assessment and get a transparent treatment plan before you commit.",
      socialPosts: [
        {
          platform: "instagram",
          caption: "Curious which laser or facial fits sensitive skin? Start with a 20-minute doctor assessment—zero guesswork.",
          dayOffset: 2,
        },
        {
          platform: "linkedin",
          caption: "Corporate wellness partnerships: give your team preventive dental & health checkups with priority weekend slots.",
          dayOffset: 5,
        },
      ],
    },
    chatbot: {
      name: "[Demo] Clinic Patient Concierge",
      welcomeMessage: "Hi! Looking for treatment pricing, doctor availability, or post-care tips? Ask me anything.",
      quickPrompts: ["Pico Laser pricing?", "Book doctor consult", "Saturday opening hours"],
    },
    backOffice: {
      quoteTitle: "[Demo] Treatment Estimate — Sinta Dewi (6-Week Plan)",
      quoteLineItem: "6-Week Skin Restoration & Post-Care Kit",
      quoteAmountCents: 85000,
      approvalReason: "Review doctor notes & 10% loyalty package discount before sending.",
      invoiceTitle: "[Demo] Invoice — Nadia Permata (Pico Deposit)",
      invoiceAmountCents: 14400,
      receiptTitle: "[Demo] Receipt — Rizky Pratama (Session 1)",
      receiptAmountCents: 35000,
      syncSource: "Clinic POS / Jurnal",
      syncSummary: "Synced paid treatment receipt ($350) to accounting ledger.",
    },
    projectSuite: {
      name: "[Demo] Q4 Patient Experience Upgrade",
      description: "Streamline pre-visit intake, WhatsApp reminders, and post-care follow-ups.",
      boardTitle: "Patient Journey Priorities",
      boardHtml: makeSuiteHtml("Q4 Patient Experience Priorities", [
        "Instant WhatsApp response under 60 seconds with transparent pricing",
        "Doctor pre-screening escalation for sensitive skin & contraindications",
        "Automated 48-hour post-visit recovery check-in",
      ]),
      docTitle: "Pre-Visit Intake Checklist",
      docContent: "1. Confirm allergies & active skincare.\n2. Collect 50% slot deposit.\n3. Send clinic directions 24h prior.",
      userPrompt: "What should our receptionist check before confirming a Pico Laser booking?",
      agentReply: "Always verify active retinoid use, sunburn/rosacea history, and escalate any medical questions to the duty doctor before taking a deposit.",
    },
  },

  academy: {
    id: "academy",
    label: "Education & Coaching Academies",
    whatsappDisplayName: "Apex Academy Admissions (Demo)",
    leads: [
      {
        name: "Dewi Anggraini",
        phone: "6281234567821",
        email: "dewi.anggraini@example.com",
        company: "Parent — Grade 11",
        stageId: "qualified",
        dealValue: 960,
        tags: ["Parent", "Cohort Q2"],
        notes: "Looking for Intensive IELTS + University Prep track for her son.",
        source: "whatsapp",
        minutesAgo: 10,
        mode: "manual",
        status: "needs_human",
        unreadCount: 2,
        escalationReason: "Requested sibling scholarship / installment plan",
        aiReview:
          "Parent ready to enroll in Intensive IELTS Cohort ($960). Asked for 2-sibling discount & 3x installment — escalated to Admissions Lead.",
        messages: [
          {
            direction: "inbound",
            senderName: "Dewi Anggraini",
            content: "Hi, is there still space in next month's Intensive IELTS Cohort for my son?",
            minutesAgo: 28,
          },
          {
            direction: "outbound_ai",
            senderName: "Admissions Advisor",
            content:
              "Hi Ibu Dewi! Yes, we have 4 seats left in the evening cohort ($960 for 12 weeks, includes 4 mock exams). Would you like to book a free placement check?",
            minutesAgo: 26,
          },
          {
            direction: "inbound",
            senderName: "Dewi Anggraini",
            content: "Great! If I enroll both of my kids, can we get an installment or sibling rate?",
            minutesAgo: 10,
          },
          {
            direction: "whisper",
            senderName: "System Escalation",
            content: "Installment & sibling tuition exception requested. Handed to Admissions Lead.",
            minutesAgo: 10,
          },
        ],
        task: { title: "Send 2-student installment quote to Ibu Dewi", completed: false, hoursFromNow: 8 },
      },
      {
        name: "Kevin Wijaya",
        phone: "6281398765422",
        email: "kevin.w@example.com",
        company: "Product Manager",
        stageId: "new_lead",
        dealValue: 490,
        tags: ["Executive Track"],
        notes: "Interested in AI & Data Analytics weekend bootcamp.",
        source: "whatsapp",
        minutesAgo: 24,
        mode: "ai",
        status: "open",
        unreadCount: 1,
        aiReview: "Working professional exploring Weekend AI Bootcamp ($490). AI answering syllabus questions.",
        messages: [
          {
            direction: "inbound",
            senderName: "Kevin Wijaya",
            content: "Does the Weekend AI Bootcamp require coding experience?",
            minutesAgo: 27,
          },
          {
            direction: "outbound_ai",
            senderName: "Admissions Advisor",
            content:
              "Not at all, Kevin! Week 1 starts from no-code foundations and builds up to real workflow automation. Want to join Thursday's live trial class?",
            minutesAgo: 24,
          },
        ],
        task: { title: "Invite Kevin to Thursday trial class", completed: false, hoursFromNow: 24 },
      },
      {
        name: "Putri Maharani",
        phone: "6281122334423",
        email: "putri.m@example.com",
        company: "HR Manager — PT Maju",
        stageId: "proposal",
        dealValue: 2400,
        tags: ["Corporate Cohort"],
        notes: "Evaluating 6-seat corporate leadership coaching package.",
        source: "whatsapp",
        minutesAgo: 60,
        mode: "manual",
        status: "open",
        unreadCount: 0,
        aiReview: "Corporate tuition quote ($2,400 for 6 managers) sent; waiting for HR approval.",
        messages: [
          {
            direction: "inbound",
            senderName: "Putri Maharani",
            content: "Please share the 6-seat corporate syllabus & invoice terms.",
            minutesAgo: 85,
          },
          {
            direction: "outbound_human",
            senderName: "Admissions Lead",
            content: "Sent over, Bu Putri! Net-14 invoice terms are included in the PDF.",
            minutesAgo: 60,
          },
        ],
      },
      {
        name: "Raka Mahendra",
        phone: "6287899887724",
        email: "raka.m@example.com",
        company: "Enrolled Student",
        stageId: "won",
        dealValue: 490,
        tags: ["Enrolled"],
        notes: "Paid tuition & joined onboarding orientation.",
        source: "whatsapp",
        minutesAgo: 1440,
        mode: "ai",
        status: "closed",
        unreadCount: 0,
        aiReview: "Enrolled cleanly ($490). Class portal credentials delivered.",
        messages: [
          {
            direction: "inbound",
            senderName: "Raka Mahendra",
            content: "Got my student portal login, excited for Saturday!",
            minutesAgo: 1450,
          },
          {
            direction: "outbound_ai",
            senderName: "Admissions Advisor",
            content: "Awesome, Raka! See you at 09:00 AM sharp for orientation.",
            minutesAgo: 1440,
          },
        ],
      },
    ],
    catalogItems: [
      {
        name: "[Demo] 12-Week Intensive Cohort Tuition",
        category: "Core Program",
        price: 960,
        currency: "USD",
        depositPercent: 40,
        description: "Live mentor-led cohort, 2x weekly sessions, graded projects, and completion certificate.",
      },
      {
        name: "[Demo] Weekend Executive Workshop Pass",
        category: "Bootcamp",
        price: 490,
        currency: "USD",
        depositPercent: 100,
        description: "2-day hands-on lab with templates, recordings, and 30-day mentor Q&A.",
      },
    ],
    bookingPages: {
      appointment: {
        name: "[Demo] 15-Min Placement & Level Check",
        slugPrefix: "demo-placement",
        title: "Book Your Free Placement & Program Consultation",
        description: "Match with the right cohort level and get a personalized study roadmap.",
        durationMinutes: 15,
        locationType: "google_meet",
        locationLabel: "Google Meet — Admissions Desk",
        openSlotTitle: "[Demo] Placement Call Window",
        openSlotNotes: "Afternoon slots for students and parents.",
      },
      program: {
        name: "[Demo] Live Trial Class & Open House",
        slugPrefix: "demo-trial-class",
        title: "Join Our Free 60-Min Live Trial Class",
        description: "Experience our teaching style live and ask mentors your questions.",
        durationMinutes: 60,
        locationType: "google_meet",
        locationLabel: "Live Interactive Classroom",
        slotTitle: "[Demo] Thursday Trial Class",
      },
    },
    automations: [
      {
        name: "[Demo] Tuition Inquiry → Send Trial Class Invite",
        triggerType: "keyword",
        triggerConfig: "tuition, syllabus, cohort, trial, fee",
        actionSummary: "Shares program overview and books student into next Live Trial Class.",
      },
      {
        name: "[Demo] Cohort Seat Confirmation & Portal Onboarding",
        triggerType: "stage_change",
        triggerConfig: "stage=won",
        actionSummary: "Sends orientation checklist and student portal access link.",
      },
    ],
    marketing: {
      positioningTitle: "[Demo] Academy Outcomes & Mentor Proof",
      positioningBody: "Small-cohort practical coaching with real mentor feedback and measurable skill outcomes.",
      icpTitle: "[Demo] Ideal Student & Parent Profile",
      icpBody: "Ambitious learners and parents seeking structured, outcome-driven cohorts over passive video courses.",
      campaignName: "[Demo] Q2 Cohort Enrollment Drive",
      campaignGoal: "Fill 30 cohort seats via free placement consultations and Thursday trial classes.",
      landingTitle: "[Demo] Next Cohort Open for Enrollment",
      landingHeadline: "Master Real Skills in Small, Mentor-Led Cohorts",
      landingSubheadline: "Book a 15-minute placement check or join this Thursday's free live trial class.",
      socialPosts: [
        {
          platform: "instagram",
          caption: "Only 4 seats left for next month's evening cohort! Join our free trial class this Thursday to preview the curriculum.",
          dayOffset: 2,
        },
        {
          platform: "linkedin",
          caption: "Upskilling your managers? Our 6-seat corporate coaching track delivers practical workflows in 4 weeks.",
          dayOffset: 4,
        },
      ],
    },
    chatbot: {
      name: "[Demo] Admissions Advisor Bot",
      welcomeMessage: "Hi! Ask me about upcoming cohort dates, tuition fees, or book a free trial class.",
      quickPrompts: ["Upcoming cohort dates?", "Tuition & installments", "Book free trial class"],
    },
    backOffice: {
      quoteTitle: "[Demo] Corporate Tuition Quote — PT Maju (6 Seats)",
      quoteLineItem: "6x Weekend Executive Workshop Passes",
      quoteAmountCents: 240000,
      approvalReason: "Approve 15% corporate bundle pricing and Net-14 terms.",
      invoiceTitle: "[Demo] Invoice — Dewi Anggraini (Cohort Deposit)",
      invoiceAmountCents: 38400,
      receiptTitle: "[Demo] Receipt — Raka Mahendra (Full Tuition)",
      receiptAmountCents: 49000,
      syncSource: "LMS & Accounting",
      syncSummary: "Synced Raka Mahendra tuition ($490) and unlocked LMS cohort access.",
    },
    projectSuite: {
      name: "[Demo] New Cohort Launch Playbook",
      description: "Coordinate open-house ads, trial class reminders, and seat conversions.",
      boardTitle: "Cohort Launch Checklist",
      boardHtml: makeSuiteHtml("Q2 Cohort Launch Checklist", [
        "Publish syllabus & early-bird tuition tier",
        "Route all trial class signups to Admissions WhatsApp",
        "Follow up within 24h after Thursday's live session",
      ]),
      docTitle: "Placement Call Script",
      docContent: "1. Ask current skill level & goal.\n2. Recommend cohort track.\n3. Invite to Thursday trial class.",
      userPrompt: "How should we follow up with students who attended Thursday's trial class?",
      agentReply: "Send a 24-hour personalized recap with the cohort start date, 40% seat deposit link, and a 1-click placement Q&A option.",
    },
  },

  agency: {
    id: "agency",
    label: "Consulting & Agency",
    whatsappDisplayName: "GrowthLab Agency Desk (Demo)",
    leads: [
      {
        name: "Rina Kusuma",
        phone: "6281234567801",
        email: "rina@nusantaratech.co.id",
        company: "PT Nusantara Tech",
        stageId: "qualified",
        dealValue: 3500,
        tags: ["Retainer", "B2B"],
        notes: "Looking for full-funnel Meta + WhatsApp lead-gen retainer.",
        source: "whatsapp",
        minutesAgo: 8,
        mode: "manual",
        status: "needs_human",
        unreadCount: 2,
        escalationReason: "Requested custom scope & partner rate review",
        aiReview:
          "B2B buyer ($3,500/mo retainer) asking for custom creative deliverables & 90-day pilot discount — escalated to Account Director.",
        messages: [
          {
            direction: "inbound",
            senderName: "Rina Kusuma",
            content: "Hi team, we're looking for an agency to run our B2B ads + landing pages. What does your monthly retainer cover?",
            minutesAgo: 25,
          },
          {
            direction: "outbound_ai",
            senderName: "Agency Account Strategist",
            content:
              "Hi Rina! Our Growth Retainer ($3,500/mo) includes ad management, 8 fresh creatives/month, landing page CRO, and weekly KPI reporting. Would you like a 20-min audit call?",
            minutesAgo: 24,
          },
          {
            direction: "inbound",
            senderName: "Rina Kusuma",
            content: "Yes! Can your Account Director join to discuss a 90-day pilot rate?",
            minutesAgo: 8,
          },
          {
            direction: "whisper",
            senderName: "System Escalation",
            content: "Custom pilot pricing requested ($3,500/mo). Handed to Account Director.",
            minutesAgo: 8,
          },
        ],
        task: { title: "Prepare 90-day pilot retainer deck for Rina", completed: false, hoursFromNow: 6 },
      },
      {
        name: "Daniel Tan",
        phone: "6281398765402",
        email: "daniel@urbanbrew.co",
        company: "UrbanBrew Coffee",
        stageId: "new_lead",
        dealValue: 1800,
        tags: ["Audit", "F&B"],
        notes: "Needs brand refresh & launch campaign for 3 new outlets.",
        source: "whatsapp",
        minutesAgo: 18,
        mode: "ai",
        status: "open",
        unreadCount: 1,
        aiReview: "Multi-outlet F&B brand ($1,800 package fit). AI qualifying ad budget and launch date.",
        messages: [
          {
            direction: "inbound",
            senderName: "Daniel Tan",
            content: "Do you handle store-opening ad campaigns for F&B brands?",
            minutesAgo: 21,
          },
          {
            direction: "outbound_ai",
            senderName: "Agency Account Strategist",
            content:
              "Yes! We've launched 15+ F&B openings with geo-targeted Reels + WhatsApp voucher flows. When is your next outlet opening?",
            minutesAgo: 18,
          },
        ],
        task: { title: "Send F&B launch case study to Daniel", completed: false, hoursFromNow: 24 },
      },
      {
        name: "Clara Wijaya",
        phone: "6281122334455",
        email: "clara@studioruang.com",
        company: "Studio Ruang",
        stageId: "proposal",
        dealValue: 2200,
        tags: ["Proposal Sent"],
        notes: "Reviewed Q2 SEO & Content retainer proposal.",
        source: "whatsapp",
        minutesAgo: 65,
        mode: "manual",
        status: "open",
        unreadCount: 0,
        aiReview: "Proposal ($2,200/mo) awaiting partner sign-off.",
        messages: [
          {
            direction: "inbound",
            senderName: "Clara Wijaya",
            content: "Thanks for the updated scope! Reviewing with my co-founder today.",
            minutesAgo: 90,
          },
          {
            direction: "outbound_human",
            senderName: "Account Lead",
            content: "Sounds great Clara! Let me know if you need any tweaks to the deliverables.",
            minutesAgo: 65,
          },
        ],
      },
      {
        name: "Arif Nugroho",
        phone: "6287899887704",
        email: "arif@logistikprima.id",
        company: "Logistik Prima",
        stageId: "won",
        dealValue: 3000,
        tags: ["Active Client"],
        notes: "Kickoff complete; weekly reporting live.",
        source: "whatsapp",
        minutesAgo: 1440,
        mode: "manual",
        status: "closed",
        unreadCount: 0,
        aiReview: "Active retainer client ($3,000/mo). Month 1 ads launched cleanly.",
        messages: [
          {
            direction: "inbound",
            senderName: "Arif Nugroho",
            content: "Week 1 CPL looks solid—thanks team!",
            minutesAgo: 1450,
          },
          {
            direction: "outbound_human",
            senderName: "Account Lead",
            content: "Glad to hear, Pak Arif! Next Friday's optimization report is on track.",
            minutesAgo: 1440,
          },
        ],
      },
    ],
    catalogItems: [
      {
        name: "[Demo] Full-Funnel Growth Retainer (Monthly)",
        category: "Monthly Retainer",
        price: 3500,
        currency: "USD",
        depositPercent: 50,
        description: "Paid ads management, 8 creatives/mo, landing page CRO, and weekly KPI reviews.",
      },
      {
        name: "[Demo] 14-Day Funnel & Ad Account Audit",
        category: "Diagnostic Sprint",
        price: 1200,
        currency: "USD",
        depositPercent: 100,
        description: "Deep-dive tracking, creative, and conversion audit with a 90-day execution roadmap.",
      },
    ],
    bookingPages: {
      appointment: {
        name: "[Demo] 30-Min Growth Strategy & Audit Call",
        slugPrefix: "demo-agency-audit",
        title: "Book Your 30-Minute Growth & Ad Audit Call",
        description: "Review your current funnel metrics and identify your highest-ROI growth levers.",
        durationMinutes: 30,
        locationType: "google_meet",
        locationLabel: "Google Meet — Strategy Desk",
        openSlotTitle: "[Demo] Discovery Call Window",
        openSlotNotes: "Weekday strategy slots for qualified retainers.",
      },
      program: {
        name: "[Demo] Quarterly Client Roadmap Workshop",
        slugPrefix: "demo-qbr-workshop",
        title: "90-Minute QBR & Campaign Planning Session",
        description: "Align creatives, offers, and budget allocation for the next 90 days.",
        durationMinutes: 90,
        locationType: "google_meet",
        locationLabel: "Google Meet — Client Boardroom",
        slotTitle: "[Demo] QBR Planning Block",
      },
    },
    automations: [
      {
        name: "[Demo] Retainer Inquiry → Qualify Budget & Send Audit Link",
        triggerType: "keyword",
        triggerConfig: "retainer, agency, ads, pricing, proposal",
        actionSummary: "Asks monthly ad spend & goals, then shares 30-Min Audit booking link.",
      },
      {
        name: "[Demo] Proposal Follow-Up After 48 Hours",
        triggerType: "stage_change",
        triggerConfig: "stage=proposal",
        actionSummary: "Queues a friendly check-in message if proposal hasn't been signed in 48h.",
      },
    ],
    marketing: {
      positioningTitle: "[Demo] Agency Positioning & ROI Guarantee",
      positioningBody: "Performance creative + conversion systems built for measurable pipeline, not vanity impressions.",
      icpTitle: "[Demo] Ideal Retainer Client",
      icpBody: "Funded B2B and multi-outlet consumer brands spending $3k–$25k/month on paid acquisition.",
      campaignName: "[Demo] B2B Pipeline & Retainer Inbound",
      campaignGoal: "Book 12 qualified strategy calls per month from LinkedIn and case study funnels.",
      landingTitle: "[Demo] Free 30-Min Funnel Audit",
      landingHeadline: "Turn Ad Spend Into Predictable, Tracked Pipeline",
      landingSubheadline: "Book a 30-minute audit call—leave with 3 concrete fixes whether we work together or not.",
      socialPosts: [
        {
          platform: "linkedin",
          caption: "Most ad accounts don't have a targeting problem—they have an offer & follow-up speed problem. Here's how we fixed CPL by 38%.",
          dayOffset: 2,
        },
        {
          platform: "instagram",
          caption: "Behind the scenes of our 14-day Funnel Audit: tracking fixes, hook testing, and WhatsApp lead routing.",
          dayOffset: 5,
        },
      ],
    },
    chatbot: {
      name: "[Demo] Agency New-Biz Concierge",
      welcomeMessage: "Hi! Looking for paid ads, CRO, or a quick funnel audit? Tell me about your goals.",
      quickPrompts: ["Retainer pricing?", "Book 30-min audit", "See case studies"],
    },
    backOffice: {
      quoteTitle: "[Demo] Retainer Proposal — Studio Ruang (Q2 SEO & Content)",
      quoteLineItem: "Q2 Content & Conversion Retainer (Monthly)",
      quoteAmountCents: 220000,
      approvalReason: "Confirm deliverable count (8 articles + 2 landing pages) before sending.",
      invoiceTitle: "[Demo] Invoice — PT Nusantara Tech (Audit Sprint)",
      invoiceAmountCents: 120000,
      receiptTitle: "[Demo] Receipt — Logistik Prima (Month 1 Retainer)",
      receiptAmountCents: 300000,
      syncSource: "Xero / Stripe",
      syncSummary: "Synced Logistik Prima retainer payment ($3,000) to Xero.",
    },
    projectSuite: {
      name: "[Demo] Client Growth Retainer Delivery",
      description: "Standardize client onboarding, creative sprints, and Friday KPI reports.",
      boardTitle: "Retainer Sprint Cadence",
      boardHtml: makeSuiteHtml("Client Retainer Delivery Cadence", [
        "Week 1: Tracking audit, ICP brief, and 4 anchor ad angles",
        "Week 2: Launch creative batch + landing page A/B test",
        "Every Friday: Automated KPI summary & next-week test plan",
      ]),
      docTitle: "Client Kickoff Checklist",
      docContent: "1. Ad account & pixel access.\n2. Brand kit & top 3 offers.\n3. Weekly Slack/WhatsApp report slot.",
      userPrompt: "Draft a concise Friday client KPI update structure.",
      agentReply: "Use 3 sections: (1) Spend, Leads & CPL vs target, (2) Top-performing creative hook, and (3) 2 experiments launching Monday.",
    },
  },

  realestate: {
    id: "realestate",
    label: "Real Estate & Property",
    whatsappDisplayName: "Veranda Realty Desk (Demo)",
    leads: [
      {
        name: "Hendra Gunawan",
        phone: "6281234567831",
        email: "hendra.g@example.com",
        company: "Cash / KPR Buyer",
        stageId: "qualified",
        dealValue: 185000,
        tags: ["Cluster A", "Hot Buyer"],
        notes: "Wants 3BR corner unit viewing this Saturday morning.",
        source: "whatsapp",
        minutesAgo: 7,
        mode: "manual",
        status: "needs_human",
        unreadCount: 2,
        escalationReason: "Asked for KPR bank simulation & corner-unit availability",
        aiReview:
          "Serious buyer for 3BR Corner Unit ($185k). Requested live unit availability & KPR rate sheet — escalated to Senior Property Advisor.",
        messages: [
          {
            direction: "inbound",
            senderName: "Hendra Gunawan",
            content: "Selamat pagi, unit 3BR tipe Hoek di Cluster Veranda masih tersedia?",
            minutesAgo: 22,
          },
          {
            direction: "outbound_ai",
            senderName: "Property Advisor",
            content:
              "Selamat pagi Pak Hendra! Tipe 3BR mulai $185,000 (cicilan KPR mulai $1,150/bln). Bapak berencana viewing akhir pekan ini?",
            minutesAgo: 20,
          },
          {
            direction: "inbound",
            senderName: "Hendra Gunawan",
            content: "Bisa Sabtu jam 10 pagi? Tolong cek nomor unit hoek yang ready & simulasi KPR BCA/Mandiri.",
            minutesAgo: 7,
          },
          {
            direction: "whisper",
            senderName: "System Escalation",
            content: "Needs live corner-unit inventory check + official KPR bank simulation. Handed to Senior Advisor.",
            minutesAgo: 7,
          },
        ],
        task: { title: "Confirm corner-unit availability & KPR sheet for Hendra", completed: false, hoursFromNow: 5 },
      },
      {
        name: "Maya Sari",
        phone: "6281398765432",
        email: "maya.sari@example.com",
        company: "First-Time Buyer",
        stageId: "new_lead",
        dealValue: 115000,
        tags: ["2BR", "KPR"],
        notes: "Comparing 2BR starter units near toll access.",
        source: "whatsapp",
        minutesAgo: 19,
        mode: "ai",
        status: "open",
        unreadCount: 1,
        aiReview: "First-time buyer ($115k 2BR fit). AI sharing floorplan & booking viewing.",
        messages: [
          {
            direction: "inbound",
            senderName: "Maya Sari",
            content: "Boleh minta brosur dan floorplan tipe 2BR?",
            minutesAgo: 23,
          },
          {
            direction: "outbound_ai",
            senderName: "Property Advisor",
            content:
              "Tentu Bu Maya! Tipe 2BR luas 68m² dengan 2 kamar mandi mulai $115,000. Mau kami jadwalkan show-unit tour?",
            minutesAgo: 19,
          },
        ],
        task: { title: "Send 2BR e-brochure & map pin to Maya", completed: false, hoursFromNow: 18 },
      },
      {
        name: "Tommy Kusumo",
        phone: "6281122334433",
        email: "tommy.k@example.com",
        company: "Investor",
        stageId: "proposal",
        dealValue: 240000,
        tags: ["Commercial", "NUP"],
        notes: "Visited show unit; reviewing booking fee & payment schedule.",
        source: "whatsapp",
        minutesAgo: 75,
        mode: "manual",
        status: "open",
        unreadCount: 0,
        aiReview: "Commercial shophouse ($240k) NUP quote sent; awaiting $2,000 booking fee.",
        messages: [
          {
            direction: "inbound",
            senderName: "Tommy Kusumo",
            content: "Can you send the 12x installment schedule for the commercial lot?",
            minutesAgo: 95,
          },
          {
            direction: "outbound_human",
            senderName: "Property Advisor",
            content: "Sent, Pak Tommy! The $2,000 refundable booking fee locks Block C-08 for 7 days.",
            minutesAgo: 75,
          },
        ],
      },
      {
        name: "Linda Hartono",
        phone: "6287899887734",
        email: "linda.h@example.com",
        company: "Closed Buyer",
        stageId: "won",
        dealValue: 145000,
        tags: ["Booked"],
        notes: "Booking fee paid; KPR documents submitted.",
        source: "whatsapp",
        minutesAgo: 1440,
        mode: "manual",
        status: "closed",
        unreadCount: 0,
        aiReview: "Unit B-12 booked ($145k). Bank appraisal scheduled.",
        messages: [
          {
            direction: "inbound",
            senderName: "Linda Hartono",
            content: "Bukti transfer booking fee sudah saya kirim ya.",
            minutesAgo: 1450,
          },
          {
            direction: "outbound_human",
            senderName: "Property Advisor",
            content: "Terima kasih Bu Linda, Unit B-12 sudah resmi kami lock atas nama Ibu.",
            minutesAgo: 1440,
          },
        ],
      },
    ],
    catalogItems: [
      {
        name: "[Demo] 3BR Corner Residence (Unit Booking Fee)",
        category: "Residential",
        price: 2000,
        currency: "USD",
        depositPercent: 100,
        description: "Locks preferred 3BR corner unit ($185k value) for 7 days pending KPR/DP.",
      },
      {
        name: "[Demo] 2BR Starter Home — Veranda Cluster",
        category: "Residential",
        price: 115000,
        currency: "USD",
        depositPercent: 10,
        description: "68m² modern 2-bedroom home, 10 mins from toll gate, ready Q4.",
      },
    ],
    bookingPages: {
      appointment: {
        name: "[Demo] Private Show-Unit Viewing",
        slugPrefix: "demo-show-unit",
        title: "Schedule Your Private Show-Unit Tour",
        description: "Tour our furnished 2BR & 3BR show units with a dedicated property advisor.",
        durationMinutes: 45,
        locationType: "in_person",
        locationLabel: "Veranda Marketing Gallery — Show Unit",
        openSlotTitle: "[Demo] Daily Viewing Window",
        openSlotNotes: "Morning & afternoon show-unit slots.",
      },
      program: {
        name: "[Demo] Weekend Open House & KPR Clinic",
        slugPrefix: "demo-open-house",
        title: "Saturday Open House + Instant KPR Check",
        description: "Meet partner bank officers on-site for same-day financing pre-approval.",
        durationMinutes: 120,
        locationType: "in_person",
        locationLabel: "Veranda Marketing Gallery",
        slotTitle: "[Demo] Saturday Open House",
      },
    },
    automations: [
      {
        name: "[Demo] Brochure Request → Send Floorplan & Viewing Link",
        triggerType: "keyword",
        triggerConfig: "brosur, price, floorplan, kpr, viewing",
        actionSummary: "Sends indicative price list and invites buyer to book a show-unit tour.",
      },
      {
        name: "[Demo] Post-Viewing 24h Follow-Up",
        triggerType: "stage_change",
        triggerConfig: "stage=proposal",
        actionSummary: "Sends unit availability & booking fee summary 24h after tour.",
      },
    ],
    marketing: {
      positioningTitle: "[Demo] Cluster Positioning & Buyer Promise",
      positioningBody: "Move-in ready modern homes with transparent KPR simulations and zero hidden handover fees.",
      icpTitle: "[Demo] Target Buyer Segments",
      icpBody: "Young families upgrading to 2BR/3BR homes and yield-focused shophouse investors.",
      campaignName: "[Demo] Cluster Launch & Weekend Open House",
      campaignGoal: "Generate 35 show-unit viewing bookings this month.",
      landingTitle: "[Demo] Veranda Cluster — Show Unit Open",
      landingHeadline: "Modern 2BR & 3BR Homes Near Direct Toll Access",
      landingSubheadline: "Download the price list and reserve your private show-unit tour this weekend.",
      socialPosts: [
        {
          platform: "instagram",
          caption: "Step inside our 3BR corner show unit this Saturday! Free KPR pre-check on-site.",
          dayOffset: 2,
        },
        {
          platform: "linkedin",
          caption: "Limited commercial shophouse lots open for Q4 handover with 12x developer installment options.",
          dayOffset: 5,
        },
      ],
    },
    chatbot: {
      name: "[Demo] Property Concierge",
      welcomeMessage: "Hi! Ask me about unit types, indicative pricing, KPR options, or book a show-unit tour.",
      quickPrompts: ["2BR & 3BR prices?", "Book show-unit tour", "KPR bank partners"],
    },
    backOffice: {
      quoteTitle: "[Demo] Unit Offer & Installment — Tommy Kusumo (Block C-08)",
      quoteLineItem: "Commercial Lot Block C-08 — Booking & 12x Schedule",
      quoteAmountCents: 200000,
      approvalReason: "Verify Block C-08 availability before issuing NUP booking invoice.",
      invoiceTitle: "[Demo] Booking Fee Invoice — Hendra Gunawan",
      invoiceAmountCents: 200000,
      receiptTitle: "[Demo] Booking Receipt — Linda Hartono (Unit B-12)",
      receiptAmountCents: 200000,
      syncSource: "Property CRM / Bank",
      syncSummary: "Logged Unit B-12 booking fee ($2,000) and notified KPR officer.",
    },
    projectSuite: {
      name: "[Demo] Cluster Launch Q4",
      description: "Track show-unit viewings, KPR pre-approvals, and unit handovers.",
      boardTitle: "Open House Conversion Funnel",
      boardHtml: makeSuiteHtml("Cluster Launch Q4 Priorities", [
        "Confirm live unit inventory before quoting any corner lot",
        "Route every Saturday visitor to KPR simulation desk",
        "24-hour post-tour follow-up with refundable NUP link",
      ]),
      docTitle: "Show-Unit Tour Checklist",
      docContent: "1. Confirm buyer budget & KPR vs cash.\n2. Walk 2BR & 3BR units.\n3. Share transparent closing fee sheet.",
      userPrompt: "What must our Property Advisor verify before promising a unit?",
      agentReply: "Always verify live inventory status with the sales desk and avoid binding KPR interest-rate promises without bank pre-approval.",
    },
  },

  saas: {
    id: "saas",
    label: "Tech & SaaS Startup",
    whatsappDisplayName: "CloudPulse SaaS Desk (Demo)",
    leads: [
      {
        name: "Alex Rivera",
        phone: "14155550141",
        email: "alex@acmeops.io",
        company: "AcmeOps Inc.",
        stageId: "qualified",
        dealValue: 4800,
        tags: ["Enterprise", "SOC2"],
        notes: "40 seats; needs SSO/SAML and security questionnaire.",
        source: "whatsapp",
        minutesAgo: 11,
        mode: "manual",
        status: "needs_human",
        unreadCount: 2,
        escalationReason: "Requested SOC2 report & custom annual MSA",
        aiReview:
          "Enterprise prospect (40 seats, $4,800/yr) asking for SOC2 security pack & custom MSA — escalated to Solutions Lead.",
        messages: [
          {
            direction: "inbound",
            senderName: "Alex Rivera",
            content: "Hey! We're evaluating CloudPulse for 40 engineers. Do you support Okta SAML?",
            minutesAgo: 30,
          },
          {
            direction: "outbound_ai",
            senderName: "Product Support Specialist",
            content:
              "Hi Alex! Yes, Okta & Google Workspace SAML SSO are included on our Enterprise tier ($10/seat/mo billed annually). Want me to set up a 20-min sandbox walkthrough?",
            minutesAgo: 28,
          },
          {
            direction: "inbound",
            senderName: "Alex Rivera",
            content: "Yes—also can your team send over your SOC2 report and custom MSA?",
            minutesAgo: 11,
          },
          {
            direction: "whisper",
            senderName: "System Escalation",
            content: "Enterprise compliance pack (SOC2 + MSA) requested. Handed to Solutions Lead.",
            minutesAgo: 11,
          },
        ],
        task: { title: "Send SOC2 pack & annual MSA to Alex Rivera", completed: false, hoursFromNow: 6 },
      },
      {
        name: "Siti Nurhaliza",
        phone: "6281398765442",
        email: "siti@karyaapp.id",
        company: "KaryaApp",
        stageId: "new_lead",
        dealValue: 960,
        tags: ["Trial", "Startup"],
        notes: "Day 3 of free trial; asking about webhook retries.",
        source: "whatsapp",
        minutesAgo: 22,
        mode: "ai",
        status: "open",
        unreadCount: 1,
        aiReview: "Active trial user ($960/yr Pro fit) asking technical webhook question. AI helping in real time.",
        messages: [
          {
            direction: "inbound",
            senderName: "Siti Nurhaliza",
            content: "Hi, in the free trial, how many times do failed webhooks retry?",
            minutesAgo: 25,
          },
          {
            direction: "outbound_ai",
            senderName: "Product Support Specialist",
            content:
              "Hi Siti! Failed webhooks retry up to 5 times with exponential backoff, and you can inspect every payload in the Event Logs tab.",
            minutesAgo: 22,
          },
        ],
        task: { title: "Check Siti's trial activation at Day 7", completed: false, hoursFromNow: 48 },
      },
      {
        name: "Marcus Chen",
        phone: "6591234567",
        email: "marcus@finflow.sg",
        company: "FinFlow SG",
        stageId: "proposal",
        dealValue: 2400,
        tags: ["Annual Quote"],
        notes: "20-seat Pro annual quote sent for finance sign-off.",
        source: "whatsapp",
        minutesAgo: 68,
        mode: "manual",
        status: "open",
        unreadCount: 0,
        aiReview: "Annual Pro quote ($2,400) awaiting CFO approval.",
        messages: [
          {
            direction: "inbound",
            senderName: "Marcus Chen",
            content: "Got the 20-seat annual quote—sending to finance today.",
            minutesAgo: 90,
          },
          {
            direction: "outbound_human",
            senderName: "Account Lead",
            content: "Thanks Marcus! Let us know if finance needs a W-8BEN or wire invoice.",
            minutesAgo: 68,
          },
        ],
      },
      {
        name: "Nina Patel",
        phone: "14155550144",
        email: "nina@northstar.dev",
        company: "Northstar Labs",
        stageId: "won",
        dealValue: 1440,
        tags: ["Paid Pro"],
        notes: "Upgraded 12 seats to Pro Annual.",
        source: "whatsapp",
        minutesAgo: 1440,
        mode: "ai",
        status: "closed",
        unreadCount: 0,
        aiReview: "Converted from trial to Pro Annual ($1,440). Onboarding checklist sent.",
        messages: [
          {
            direction: "inbound",
            senderName: "Nina Patel",
            content: "Just upgraded our 12 seats—thanks for the quick migration help!",
            minutesAgo: 1450,
          },
          {
            direction: "outbound_ai",
            senderName: "Product Support Specialist",
            content: "Welcome to Pro, Nina! Ping us anytime if your team wants a custom webhook review.",
            minutesAgo: 1440,
          },
        ],
      },
    ],
    catalogItems: [
      {
        name: "[Demo] Pro Workspace Plan (Annual / Seat)",
        category: "SaaS Subscription",
        price: 120,
        currency: "USD",
        depositPercent: 100,
        description: "Unlimited workflows, 90-day logs, priority support, and team roles.",
      },
      {
        name: "[Demo] Dedicated Onboarding & Migration Sprint",
        category: "Onboarding",
        price: 950,
        currency: "USD",
        depositPercent: 50,
        description: "White-glove data import, SSO setup, and 2 live team training sessions.",
      },
    ],
    bookingPages: {
      appointment: {
        name: "[Demo] 20-Min Live Product Demo",
        slugPrefix: "demo-saas-walkthrough",
        title: "Book a 20-Minute Live Product Walkthrough",
        description: "See how teams automate workflows and ship faster in a live sandbox.",
        durationMinutes: 20,
        locationType: "google_meet",
        locationLabel: "Google Meet — Solutions Engineering",
        openSlotTitle: "[Demo] Product Demo Window",
        openSlotNotes: "Daily slots for trial and enterprise teams.",
      },
      program: {
        name: "[Demo] Weekly Customer Office Hours",
        slugPrefix: "demo-office-hours",
        title: "Live Q&A & Architecture Office Hours",
        description: "Drop in with your team for integration tips and best practices.",
        durationMinutes: 45,
        locationType: "google_meet",
        locationLabel: "Live Zoom / Meet Room",
        slotTitle: "[Demo] Weekly Office Hours",
      },
    },
    automations: [
      {
        name: "[Demo] Trial Technical Question → Instant Docs + Demo Link",
        triggerType: "keyword",
        triggerConfig: "webhook, api, sso, saml, pricing, trial",
        actionSummary: "Answers from product docs and offers a 20-min live walkthrough.",
      },
      {
        name: "[Demo] Paid Upgrade → Kickoff Welcome & Setup Guide",
        triggerType: "stage_change",
        triggerConfig: "stage=won",
        actionSummary: "Sends team invite tips and Office Hours link right after upgrade.",
      },
    ],
    marketing: {
      positioningTitle: "[Demo] SaaS Product Positioning",
      positioningBody: "Ship reliable team workflows in 10 minutes—no brittle glue scripts or ops overhead.",
      icpTitle: "[Demo] Target Engineering & Ops Teams",
      icpBody: "Seed-to-Series B startups with 10–100 staff replacing manual spreadsheets and ad-hoc webhooks.",
      campaignName: "[Demo] v2.0 Launch & Trial Activation",
      campaignGoal: "Convert 25% of active 14-day trials into paid annual workspaces.",
      landingTitle: "[Demo] CloudPulse v2.0 — Live Sandbox",
      landingHeadline: "Automate Team Operations Without Fragile Scripts",
      landingSubheadline: "Start a 14-day free trial or book a 20-minute live architecture walkthrough.",
      socialPosts: [
        {
          platform: "linkedin",
          caption: "v2.0 is live: instant webhook replay, SAML SSO, and 10-minute workspace onboarding.",
          dayOffset: 2,
        },
        {
          platform: "instagram",
          caption: "From manual spreadsheets to automated alerts in 10 minutes. Try the interactive sandbox today.",
          dayOffset: 4,
        },
      ],
    },
    chatbot: {
      name: "[Demo] SaaS Product Concierge",
      welcomeMessage: "Hi! Need help with API setup, pricing, or booking a live demo?",
      quickPrompts: ["SSO & security?", "Pro vs Enterprise", "Book 20-min demo"],
    },
    backOffice: {
      quoteTitle: "[Demo] Annual Subscription Quote — FinFlow SG (20 Seats)",
      quoteLineItem: "20x Pro Annual Seats",
      quoteAmountCents: 240000,
      approvalReason: "Confirm annual wire invoice terms before sending to CFO.",
      invoiceTitle: "[Demo] Invoice — AcmeOps Migration Sprint",
      invoiceAmountCents: 95000,
      receiptTitle: "[Demo] Receipt — Northstar Labs (12 Pro Seats)",
      receiptAmountCents: 144000,
      syncSource: "Stripe Billing",
      syncSummary: "Synced Northstar Labs annual subscription ($1,440) from Stripe.",
    },
    projectSuite: {
      name: "[Demo] v2.0 Launch & Trial Activation",
      description: "Track trial onboarding friction, demo requests, and enterprise security reviews.",
      boardTitle: "Trial-to-Paid Funnel",
      boardHtml: makeSuiteHtml("v2.0 Launch & Activation Goals", [
        "Sub-5-minute first webhook success in trial",
        "Auto-answer API & pricing questions from verified docs",
        "Fast-track SAML/SOC2 requests to Solutions Engineering",
      ]),
      docTitle: "Support Escalation Policy",
      docContent: "Never invent unreleased roadmap dates. Escalate SOC2, custom MSA, and billing disputes to Solutions Lead.",
      userPrompt: "How should our Support Specialist handle roadmap feature requests?",
      agentReply: "Acknowledge the use case, log it in feedback, and never promise unreleased dates—offer a current workaround if available.",
    },
  },

  ecommerce: {
    id: "ecommerce",
    label: "Retail & E-Commerce",
    whatsappDisplayName: "Velvet & Co. Store Desk (Demo)",
    leads: [
      {
        name: "Jessica Lim",
        phone: "6281234567851",
        email: "jessica.lim@example.com",
        company: "Boutique Buyer",
        stageId: "qualified",
        dealValue: 420,
        tags: ["VIP", "Return/Exchange"],
        notes: "Wants size exchange on Order #VC-4092 + express shipping.",
        source: "whatsapp",
        minutesAgo: 6,
        mode: "manual",
        status: "needs_human",
        unreadCount: 2,
        escalationReason: "Requested exception on 14-day exchange window",
        aiReview:
          "Repeat VIP shopper ($420 LTV) asking for a size exchange 2 days past the 7-day window — escalated for Store Lead goodwill approval.",
        messages: [
          {
            direction: "inbound",
            senderName: "Jessica Lim",
            content: "Hi! I received my linen blazer 9 days ago—can I swap Size M for Size S?",
            minutesAgo: 20,
          },
          {
            direction: "outbound_ai",
            senderName: "Customer Care Agent",
            content:
              "Hi Jessica! Thanks for reaching out. Our standard exchange window is 7 days, so let me check with our Store Lead right away since you're a VIP member.",
            minutesAgo: 19,
          },
          {
            direction: "inbound",
            senderName: "Jessica Lim",
            content: "Thank you! Tags are still attached and never worn.",
            minutesAgo: 6,
          },
          {
            direction: "whisper",
            senderName: "System Escalation",
            content: "Goodwill exchange exception requested (day 9, tags attached). Store Lead to approve.",
            minutesAgo: 6,
          },
        ],
        task: { title: "Approve goodwill size exchange for Jessica (Order #VC-4092)", completed: false, hoursFromNow: 4 },
      },
      {
        name: "Robby Tanoto",
        phone: "6281398765452",
        email: "robby@giftbox.id",
        company: "Corporate Gifting",
        stageId: "new_lead",
        dealValue: 1650,
        tags: ["Wholesale", "Bulk"],
        notes: "Needs 50 custom gift hampers for year-end.",
        source: "whatsapp",
        minutesAgo: 17,
        mode: "ai",
        status: "open",
        unreadCount: 1,
        aiReview: "Bulk corporate gifting inquiry (50 hampers, ~$1,650). AI collecting delivery date & logo ribbon specs.",
        messages: [
          {
            direction: "inbound",
            senderName: "Robby Tanoto",
            content: "Apakah bisa pesan 50 gift hamper dengan pita logo perusahaan?",
            minutesAgo: 21,
          },
          {
            direction: "outbound_ai",
            senderName: "Customer Care Agent",
            content:
              "Bisa sekali Pak Robby! Untuk 50 box kami ada harga grosir spesial mulai $33/box termasuk custom ribbon. Target kirim tanggal berapa Pak?",
            minutesAgo: 17,
          },
        ],
        task: { title: "Prepare 50-box wholesale quote for Robby", completed: false, hoursFromNow: 16 },
      },
      {
        name: "Amira Zahra",
        phone: "6281122334453",
        email: "amira.z@example.com",
        company: "Retail Shopper",
        stageId: "proposal",
        dealValue: 195,
        tags: ["Restock Alert"],
        notes: "Reserved 2 items from upcoming capsule drop.",
        source: "whatsapp",
        minutesAgo: 55,
        mode: "manual",
        status: "open",
        unreadCount: 0,
        aiReview: "Pre-order bundle ($195) reserved; awaiting checkout link payment.",
        messages: [
          {
            direction: "inbound",
            senderName: "Amira Zahra",
            content: "Please hold the Sage Tote + Scarf set for me!",
            minutesAgo: 75,
          },
          {
            direction: "outbound_human",
            senderName: "Store Lead",
            content: "Reserved for 24h, Amira! Here is your checkout link ($195).",
            minutesAgo: 55,
          },
        ],
      },
      {
        name: "Bima Sakti",
        phone: "6287899887754",
        email: "bima@retailco.id",
        company: "Retail Shopper",
        stageId: "won",
        dealValue: 280,
        tags: ["Delivered"],
        notes: "Order delivered; left 5-star review.",
        source: "whatsapp",
        minutesAgo: 1440,
        mode: "ai",
        status: "closed",
        unreadCount: 0,
        aiReview: "Order delivered cleanly ($280). Post-delivery review collected.",
        messages: [
          {
            direction: "inbound",
            senderName: "Bima Sakti",
            content: "Paketnya sudah sampai, kualitas bahannya mantap!",
            minutesAgo: 1450,
          },
          {
            direction: "outbound_ai",
            senderName: "Customer Care Agent",
            content: "Terima kasih banyak Kak Bima! Selamat menikmati pesanannya ya.",
            minutesAgo: 1440,
          },
        ],
      },
    ],
    catalogItems: [
      {
        name: "[Demo] Signature Gift Hamper (Wholesale Min. 25)",
        category: "Corporate Gifting",
        price: 33,
        currency: "USD",
        depositPercent: 50,
        description: "Curated artisan gift box with custom ribbon & greeting card.",
      },
      {
        name: "[Demo] Capsule Wardrobe Bundle (Tote + Blazer)",
        category: "Apparel Bundle",
        price: 195,
        currency: "USD",
        depositPercent: 100,
        description: "Bestselling breathable linen set with complimentary gift wrapping.",
      },
    ],
    bookingPages: {
      appointment: {
        name: "[Demo] 20-Min VIP Styling & Sizing Consult",
        slugPrefix: "demo-styling-call",
        title: "Book a 20-Minute Personal Styling & Sizing Session",
        description: "Get exact sizing advice and outfit pairing from our studio stylists.",
        durationMinutes: 20,
        locationType: "google_meet",
        locationLabel: "Video Styling Desk",
        openSlotTitle: "[Demo] Styling Consult Window",
        openSlotNotes: "Afternoon styling slots for VIP shoppers.",
      },
      program: {
        name: "[Demo] Corporate Gifting Tasting & Sample Review",
        slugPrefix: "demo-gifting-review",
        title: "Preview Custom Hampers & Packaging Samples",
        description: "Inspect packaging finishes and custom logo ribbons in person or via video.",
        durationMinutes: 30,
        locationType: "in_person",
        locationLabel: "Flagship Showroom",
        slotTitle: "[Demo] Gifting Sample Review",
      },
    },
    automations: [
      {
        name: "[Demo] Order Status & Sizing → Instant Answer",
        triggerType: "keyword",
        triggerConfig: "size, resi, tracking, refund, exchange",
        actionSummary: "Checks policy rules, answers sizing questions, or escalates return exceptions.",
      },
      {
        name: "[Demo] Post-Delivery 3-Day Review & Restock VIP",
        triggerType: "stage_change",
        triggerConfig: "stage=won",
        actionSummary: "Thanks buyer 3 days after delivery and shares 10% repeat-order perk.",
      },
    ],
    marketing: {
      positioningTitle: "[Demo] Brand Story & Quality Promise",
      positioningBody: "Everyday luxury essentials crafted in small batches with fast WhatsApp concierge care.",
      icpTitle: "[Demo] Core Shopper & Gifting Buyer",
      icpBody: "Design-conscious shoppers aged 24–45 and corporate HR/marketing teams ordering seasonal hampers.",
      campaignName: "[Demo] Seasonal Drop & Corporate Hampers",
      campaignGoal: "Drive 150 pre-order bundles and 10 wholesale gifting orders this month.",
      landingTitle: "[Demo] Seasonal Capsule Drop",
      landingHeadline: "Small-Batch Essentials & Custom Corporate Gifting",
      landingSubheadline: "Reserve your capsule bundle or request a 50-box wholesale quote in 2 minutes.",
      socialPosts: [
        {
          platform: "instagram",
          caption: "The Sage Linen Capsule is back in limited quantities—message us on WhatsApp to reserve your size!",
          dayOffset: 2,
        },
        {
          platform: "linkedin",
          caption: "Planning year-end client gifts? Custom logo hampers starting at 25 boxes with 7-day turnaround.",
          dayOffset: 4,
        },
      ],
    },
    chatbot: {
      name: "[Demo] Store Concierge Bot",
      welcomeMessage: "Hi! Ask me about sizing, shipping status, or wholesale corporate hampers.",
      quickPrompts: ["Size guide help", "Wholesale hampers", "Exchange policy"],
    },
    backOffice: {
      quoteTitle: "[Demo] Wholesale Quote — GiftBox ID (50 Custom Hampers)",
      quoteLineItem: "50x Signature Gift Hampers w/ Logo Ribbon",
      quoteAmountCents: 165000,
      approvalReason: "Confirm 50% deposit & packaging lead time before sending.",
      invoiceTitle: "[Demo] Invoice — Amira Zahra (Capsule Bundle)",
      invoiceAmountCents: 19500,
      receiptTitle: "[Demo] Receipt — Bima Sakti (Order #VC-4088)",
      receiptAmountCents: 28000,
      syncSource: "Shopify / Shopee",
      syncSummary: "Synced Order #VC-4088 ($280) inventory and fulfillment status.",
    },
    projectSuite: {
      name: "[Demo] Seasonal Drop Launch",
      description: "Coordinate capsule inventory, VIP early access, and WhatsApp order support.",
      boardTitle: "Drop Launch Readiness",
      boardHtml: makeSuiteHtml("Seasonal Drop Launch Plan", [
        "VIP early-access WhatsApp broadcast 24h before public launch",
        "Auto-answer size & fabric questions with instant checkout links",
        "Escalate exchange exceptions over 7 days to Store Lead",
      ]),
      docTitle: "Exchange & Refund Policy",
      docContent: "7-day unworn exchange with tags attached. Escalate out-of-window VIP requests to Store Lead.",
      userPrompt: "What should our Care Agent say if a customer asks for a refund after 9 days?",
      agentReply: "Never promise an out-of-policy refund automatically—confirm order details and escalate VIP goodwill requests to the Store Lead.",
    },
  },

  workshop: {
    id: "workshop",
    label: "Workshop & Custom Maker",
    whatsappDisplayName: "Karya Timber & Custom Lab (Demo)",
    leads: [
      {
        name: "Bapak Hendro",
        phone: "6281234567861",
        email: "hendro@archstudio.id",
        company: "ArchStudio Interior",
        stageId: "qualified",
        dealValue: 2600,
        tags: ["Custom Table", "Teak"],
        notes: "Needs 280x110cm solid teak dining table with matte finish.",
        source: "whatsapp",
        minutesAgo: 9,
        mode: "manual",
        status: "needs_human",
        unreadCount: 2,
        escalationReason: "Custom dimensions (280x110cm) require workshop pricing",
        aiReview:
          "Interior designer requesting custom 280x110cm solid teak table (~$2,600). Dimensions collected — escalated to Master Maker for binding quote.",
        messages: [
          {
            direction: "inbound",
            senderName: "Bapak Hendro",
            content: "Halo, bisa buat meja makan jati solid ukuran 280 x 110 cm?",
            minutesAgo: 25,
          },
          {
            direction: "outbound_ai",
            senderName: "Workshop Quote Advisor",
            content:
              "Halo Pak Hendro! Bisa sekali. Untuk ukuran custom kami perlu konfirmasi finishing & ketebalan top table dulu agar estimasinya akurat (standar DP 50%). Boleh info ketebalan & warna finishing yang diinginkan?",
            minutesAgo: 23,
          },
          {
            direction: "inbound",
            senderName: "Bapak Hendro",
            content: "Ketebalan 4cm, finishing natural matte, kirim ke Jakarta Selatan.",
            minutesAgo: 9,
          },
          {
            direction: "whisper",
            senderName: "System Escalation",
            content: "Full specs ready (280x110x4cm natural matte, South Jakarta delivery). Maker to issue binding quote.",
            minutesAgo: 9,
          },
        ],
        task: { title: "Calculate teak board & shipping quote for Pak Hendro", completed: false, hoursFromNow: 6 },
      },
      {
        name: "Tari Lestari",
        phone: "6281398765462",
        email: "tari@kopikita.id",
        company: "KopiKita Cafe",
        stageId: "new_lead",
        dealValue: 1400,
        tags: ["Cafe Fitout"],
        notes: "Needs 8 custom bar stools + menu display stand.",
        source: "whatsapp",
        minutesAgo: 21,
        mode: "ai",
        status: "open",
        unreadCount: 1,
        aiReview: "Cafe owner ordering 8 custom bar stools ($1,400). AI collecting seat height & wood type.",
        messages: [
          {
            direction: "inbound",
            senderName: "Tari Lestari",
            content: "Berapa lama pengerjaan 8 kursi bar custom?",
            minutesAgo: 24,
          },
          {
            direction: "outbound_ai",
            senderName: "Workshop Quote Advisor",
            content:
              "Untuk 8 kursi bar custom biasanya 14–18 hari kerja setelah DP 50%. Tinggi meja barnya berapa cm Kak Tari?",
            minutesAgo: 21,
          },
        ],
        task: { title: "Confirm bar height & stool finish with Tari", completed: false, hoursFromNow: 24 },
      },
      {
        name: "Dian Kusuma",
        phone: "6281122334463",
        email: "dian.k@example.com",
        company: "Homeowner",
        stageId: "proposal",
        dealValue: 950,
        tags: ["Quote Sent"],
        notes: "Sent custom bookshelf drawing & 50% deposit invoice.",
        source: "whatsapp",
        minutesAgo: 65,
        mode: "manual",
        status: "open",
        unreadCount: 0,
        aiReview: "Custom bookshelf quote ($950) sent; awaiting 50% production deposit ($475).",
        messages: [
          {
            direction: "inbound",
            senderName: "Dian Kusuma",
            content: "Desain rak bukunya sudah pas! Total DP-nya berapa ya?",
            minutesAgo: 85,
          },
          {
            direction: "outbound_human",
            senderName: "Production Coordinator",
            content: "DP 50%-nya $475 Bu Dian. Begitu masuk langsung kami masukkan antrian produksi minggu ini.",
            minutesAgo: 65,
          },
        ],
      },
      {
        name: "Eko Prasetyo",
        phone: "6287899887764",
        email: "eko@studio8.id",
        company: "Studio 8",
        stageId: "won",
        dealValue: 1800,
        tags: ["In Production"],
        notes: "50% deposit paid; wood sanding phase complete.",
        source: "whatsapp",
        minutesAgo: 1440,
        mode: "manual",
        status: "closed",
        unreadCount: 0,
        aiReview: "Custom order ($1,800) in finishing stage; delivery scheduled Friday.",
        messages: [
          {
            direction: "inbound",
            senderName: "Eko Prasetyo",
            content: "Foto progres amplasnya bagus sekali, ditunggu kirim Jumat ya!",
            minutesAgo: 1450,
          },
          {
            direction: "outbound_human",
            senderName: "Production Coordinator",
            content: "Siap Pak Eko! Kamis sore tim kami konfirmasi jam antar untuk Jumat.",
            minutesAgo: 1440,
          },
        ],
      },
    ],
    catalogItems: [
      {
        name: "[Demo] Custom Solid Teak Dining Table (Base Spec)",
        category: "Custom Furniture",
        price: 1800,
        currency: "USD",
        depositPercent: 50,
        description: "Kiln-dried solid teak table built to exact dimensions; 3-week lead time.",
      },
      {
        name: "[Demo] Cafe Bar Stool Set (4 Units)",
        category: "Commercial Fitout",
        price: 700,
        currency: "USD",
        depositPercent: 50,
        description: "Hand-finished hardwood & steel frame stools with custom height.",
      },
    ],
    bookingPages: {
      appointment: {
        name: "[Demo] 30-Min Custom Spec & Wood Sample Consult",
        slugPrefix: "demo-workshop-spec",
        title: "Book a Custom Measurement & Material Consultation",
        description: "Review dimensions, wood grains, and finish samples before quoting.",
        durationMinutes: 30,
        locationType: "in_person",
        locationLabel: "Workshop Studio & Material Library",
        openSlotTitle: "[Demo] Workshop Consult Window",
        openSlotNotes: "Weekday afternoon slots for custom build reviews.",
      },
      program: {
        name: "[Demo] On-Site Space Measurement Visit",
        slugPrefix: "demo-site-measure",
        title: "Book an On-Site Measurement Visit",
        description: "Our craftsman measures your space to guarantee a millimeter-accurate fit.",
        durationMinutes: 60,
        locationType: "in_person",
        locationLabel: "Client Location",
        slotTitle: "[Demo] Site Measurement Slot",
      },
    },
    automations: [
      {
        name: "[Demo] Custom Quote Request → Collect Dimensions & Material",
        triggerType: "keyword",
        triggerConfig: "custom, ukuran, meja, harga, bikin",
        actionSummary: "Asks LxWxH dimensions, wood/material preference, and delivery city before quoting.",
      },
      {
        name: "[Demo] Deposit Received → Send Production Timeline",
        triggerType: "stage_change",
        triggerConfig: "stage=won",
        actionSummary: "Confirms 50% deposit and sends estimated completion & photo-update schedule.",
      },
    ],
    marketing: {
      positioningTitle: "[Demo] Craftsmanship & Made-to-Order Promise",
      positioningBody: "Heirloom custom builds with millimeter-accurate specs, photo progress updates, and transparent 50% deposit terms.",
      icpTitle: "[Demo] Interior Designers & Custom Buyers",
      icpBody: "Boutique cafes, interior architects, and homeowners wanting exact-fit solid wood pieces.",
      campaignName: "[Demo] Custom Cafe & Dining Showcase",
      campaignGoal: "Book 15 custom spec consultations this month.",
      landingTitle: "[Demo] Custom Workshop Quote Estimator",
      landingHeadline: "Made-to-Order Solid Wood Built to Your Exact Space",
      landingSubheadline: "Share your dimensions for an accurate workshop quote and 3-week build timeline.",
      socialPosts: [
        {
          platform: "instagram",
          caption: "Fresh off the workbench: 280cm solid teak dining table in natural matte. Message us your dimensions for a custom quote!",
          dayOffset: 2,
        },
        {
          platform: "linkedin",
          caption: "Outfitting a new hospitality space? Custom bar stools & communal tables with reliable 18-day production.",
          dayOffset: 5,
        },
      ],
    },
    chatbot: {
      name: "[Demo] Workshop Spec Assistant",
      welcomeMessage: "Hi! Tell me what custom piece you want built (size & material) and I'll help prepare your quote.",
      quickPrompts: ["Lead time?", "50% deposit terms", "Book material consult"],
    },
    backOffice: {
      quoteTitle: "[Demo] Custom Build Quote — Dian Kusuma (Bookshelf)",
      quoteLineItem: "Custom Solid Wood Bookshelf (180x220cm)",
      quoteAmountCents: 95000,
      approvalReason: "Confirm timber allowance and 50% deposit ($475) terms.",
      invoiceTitle: "[Demo] 50% Deposit Invoice — Dian Kusuma",
      invoiceAmountCents: 47500,
      receiptTitle: "[Demo] Deposit Receipt — Studio 8",
      receiptAmountCents: 90000,
      syncSource: "Workshop Job Sheet",
      syncSummary: "Synced Studio 8 deposit ($900) and moved build to Finishing queue.",
    },
    projectSuite: {
      name: "[Demo] Custom Production Queue",
      description: "Track specs, 50% deposit confirmations, and weekly progress photos.",
      boardTitle: "Workshop Production Stages",
      boardHtml: makeSuiteHtml("Custom Production Guardrails", [
        "Never issue a binding price before confirming exact LxWxH dimensions",
        "Require 50% deposit before purchasing raw timber",
        "Send midpoint sanding & finishing photos to every client",
      ]),
      docTitle: "Quoting & Deposit Rules",
      docContent: "1. Collect dimensions & finish.\n2. Confirm lead time (14–21 days).\n3. Collect 50% deposit before production.",
      userPrompt: "Can we quote a dining table if the client hasn't given dimensions yet?",
      agentReply: "Never give a binding price without dimensions—share an indicative range and ask for length, width, and finish first.",
    },
  },

  care: {
    id: "care",
    label: "Customer Care & Financial Desk",
    whatsappDisplayName: "Prioritas Advisory & Care (Demo)",
    leads: [
      {
        name: "Ratna Sari",
        phone: "6281234567871",
        email: "ratna.sari@example.com",
        company: "Private Client",
        stageId: "qualified",
        dealValue: 1200,
        tags: ["Priority Desk", "SLA"],
        notes: "Needs policy endorsement & beneficiary update review.",
        source: "whatsapp",
        minutesAgo: 8,
        mode: "manual",
        status: "needs_human",
        unreadCount: 2,
        escalationReason: "Verified account change requires officer sign-off",
        aiReview:
          "Existing client requesting beneficiary update & coverage review ($1,200 annual tier) — escalated to Licensed Officer per compliance policy.",
        messages: [
          {
            direction: "inbound",
            senderName: "Ratna Sari",
            content: "Halo, saya mau update data ahli waris dan cek ringkasan polis tahun ini.",
            minutesAgo: 24,
          },
          {
            direction: "outbound_ai",
            senderName: "Customer Care Specialist",
            content:
              "Halo Ibu Ratna! Untuk perubahan data ahli waris wajib diverifikasi langsung oleh Officer berlisensi demi keamanan akun. Saya hubungkan sekarang ya Bu.",
            minutesAgo: 22,
          },
          {
            direction: "inbound",
            senderName: "Ratna Sari",
            content: "Baik terima kasih, saya tunggu konfirmasinya hari ini.",
            minutesAgo: 8,
          },
          {
            direction: "whisper",
            senderName: "System Escalation",
            content: "Compliance escalation: beneficiary modification requires licensed officer identity check.",
            minutesAgo: 8,
          },
        ],
        task: { title: "Complete identity verification & endorsement for Ibu Ratna", completed: false, hoursFromNow: 4 },
      },
      {
        name: "Fajar Nugraha",
        phone: "6281398765472",
        email: "fajar@mitrausaha.co.id",
        company: "Mitra Usaha",
        stageId: "new_lead",
        dealValue: 2500,
        tags: ["Corporate Care"],
        notes: "Asking about group advisory & quarterly tax/finance desk.",
        source: "whatsapp",
        minutesAgo: 19,
        mode: "ai",
        status: "open",
        unreadCount: 1,
        aiReview: "SME corporate retainer inquiry ($2,500). AI explaining SLA response times & booking desk review.",
        messages: [
          {
            direction: "inbound",
            senderName: "Fajar Nugraha",
            content: "What is the SLA response time for your Priority Advisory Desk?",
            minutesAgo: 22,
          },
          {
            direction: "outbound_ai",
            senderName: "Customer Care Specialist",
            content:
              "Hi Pak Fajar! Priority Desk guarantees under 15-minute triage during business hours plus a dedicated advisor. Would you like a 1-on-1 desk review?",
            minutesAgo: 19,
          },
        ],
        task: { title: "Send Corporate Advisory SLA brochure to Fajar", completed: false, hoursFromNow: 18 },
      },
      {
        name: "Melisa Tan",
        phone: "6281122334473",
        email: "melisa@tanholdings.co",
        company: "Tan Holdings",
        stageId: "proposal",
        dealValue: 3600,
        tags: ["Annual Advisory"],
        notes: "Reviewing annual wealth & compliance retainer agreement.",
        source: "whatsapp",
        minutesAgo: 60,
        mode: "manual",
        status: "open",
        unreadCount: 0,
        aiReview: "Annual retainer agreement ($3,600) sent; awaiting signature.",
        messages: [
          {
            direction: "inbound",
            senderName: "Melisa Tan",
            content: "Received the annual service agreement—will sign by tomorrow.",
            minutesAgo: 80,
          },
          {
            direction: "outbound_human",
            senderName: "Senior Advisor",
            content: "Thank you Melisa! Once signed, we'll schedule your Q1 portfolio & tax check.",
            minutesAgo: 60,
          },
        ],
      },
      {
        name: "Hadi Wijaya",
        phone: "6287899887774",
        email: "hadi@wijayagroup.id",
        company: "Wijaya Group",
        stageId: "won",
        dealValue: 1800,
        tags: ["Active Retainer"],
        notes: "Annual renewal completed.",
        source: "whatsapp",
        minutesAgo: 1440,
        mode: "manual",
        status: "closed",
        unreadCount: 0,
        aiReview: "Renewed annual desk ($1,800) with zero open SLA breaches.",
        messages: [
          {
            direction: "inbound",
            senderName: "Hadi Wijaya",
            content: "Renewal payment settled, thank you for the fast claim support last month.",
            minutesAgo: 1450,
          },
          {
            direction: "outbound_human",
            senderName: "Senior Advisor",
            content: "Always a pleasure, Pak Hadi! Your Q2 check-in is already on the calendar.",
            minutesAgo: 1440,
          },
        ],
      },
    ],
    catalogItems: [
      {
        name: "[Demo] Priority Client Care & Advisory Retainer",
        category: "Advisory Plan",
        price: 1800,
        currency: "USD",
        depositPercent: 100,
        description: "Dedicated 15-min SLA desk, quarterly portfolio/compliance review, and priority claims.",
      },
      {
        name: "[Demo] 1-Time Financial & Policy Health Check",
        category: "Diagnostic",
        price: 350,
        currency: "USD",
        depositPercent: 100,
        description: "Comprehensive 60-minute review with written action summary.",
      },
    ],
    bookingPages: {
      appointment: {
        name: "[Demo] 30-Min Confidential Advisor Desk Call",
        slugPrefix: "demo-advisor-desk",
        title: "Book a 30-Minute Confidential Advisory Review",
        description: "Review your policy, account status, or claim documentation with a licensed advisor.",
        durationMinutes: 30,
        locationType: "google_meet",
        locationLabel: "Private Encrypted Video Room",
        openSlotTitle: "[Demo] Advisory Desk Window",
        openSlotNotes: "Dedicated 1-on-1 compliance & review slots.",
      },
      program: {
        name: "[Demo] Quarterly Financial & Tax Clinic",
        slugPrefix: "demo-tax-clinic",
        title: "Quarterly Business Compliance & Tax Briefing",
        description: "Stay ahead of filing deadlines and policy updates in a 45-min briefing.",
        durationMinutes: 45,
        locationType: "google_meet",
        locationLabel: "Live Client Briefing",
        slotTitle: "[Demo] Quarterly Client Briefing",
      },
    },
    automations: [
      {
        name: "[Demo] Account & Claim Query → Strict Compliance Triage",
        triggerType: "keyword",
        triggerConfig: "claim, polis, beneficiary, refund, dispute",
        actionSummary: "Logs ticket and escalates account-mutating requests to a licensed human officer.",
      },
      {
        name: "[Demo] Annual Renewal → Schedule Q1 Review",
        triggerType: "stage_change",
        triggerConfig: "stage=won",
        actionSummary: "Sends renewal confirmation and 1-click quarterly review booking link.",
      },
    ],
    marketing: {
      positioningTitle: "[Demo] Trust, Compliance & SLA Positioning",
      positioningBody: "Responsive 15-minute client care backed by strict compliance guardrails and human-verified sign-offs.",
      icpTitle: "[Demo] High-Trust Private & SME Clients",
      icpBody: "Business owners and families needing fast, accurate answers without waiting in call-center queues.",
      campaignName: "[Demo] Q2 Policy & Financial Health Check",
      campaignGoal: "Complete 25 annual health checks with existing and referred clients.",
      landingTitle: "[Demo] Book Your Confidential Health Check",
      landingHeadline: "Clarity & Priority Care for Your Financial Decisions",
      landingSubheadline: "Schedule a 30-minute confidential review with our licensed advisory desk.",
      socialPosts: [
        {
          platform: "linkedin",
          caption: "Fast service shouldn't sacrifice compliance. How our Priority Desk resolves 90% of inquiries in under 15 minutes.",
          dayOffset: 2,
        },
        {
          platform: "instagram",
          caption: "When did you last review your policy beneficiaries and coverage gaps? Book a 30-min checkup this week.",
          dayOffset: 5,
        },
      ],
    },
    chatbot: {
      name: "[Demo] Client Care Triage Bot",
      welcomeMessage: "Hello! I can help with general FAQs, SLA timelines, or connect you to a licensed advisor.",
      quickPrompts: ["SLA response time?", "Book advisor call", "Submit claim ticket"],
    },
    backOffice: {
      quoteTitle: "[Demo] Annual Advisory Proposal — Tan Holdings",
      quoteLineItem: "Annual Wealth & Compliance Retainer",
      quoteAmountCents: 360000,
      approvalReason: "Compliance officer sign-off required on engagement letter.",
      invoiceTitle: "[Demo] Invoice — Mitra Usaha (Health Check)",
      invoiceAmountCents: 35000,
      receiptTitle: "[Demo] Receipt — Wijaya Group (Annual Renewal)",
      receiptAmountCents: 180000,
      syncSource: "Compliance Archive",
      syncSummary: "Archived Wijaya Group renewal ($1,800) with audit timestamp.",
    },
    projectSuite: {
      name: "[Demo] Service SLA & Compliance Desk",
      description: "Monitor 15-min triage SLAs, compliance escalations, and renewal reviews.",
      boardTitle: "Compliance & SLA Guardrails",
      boardHtml: makeSuiteHtml("Priority Care Guardrails", [
        "Never give binding legal, tax, or claim approvals via AI",
        "Escalate all beneficiary, refund, and dispute tickets to a licensed officer",
        "Maintain full decision lineage & audit trail on every client action",
      ]),
      docTitle: "Escalation Matrix",
      docContent: "Tier 1 (AI): General FAQs & appointment links.\nTier 2 (Licensed Officer): Policy edits, claims, disputes.",
      userPrompt: "What should our Customer Care Specialist do when a client asks to change account beneficiaries?",
      agentReply: "Acknowledge politely, explain that identity verification by a licensed officer is required, and escalate immediately without modifying records.",
    },
  },
};

export function getIndustryDemoProfile(industryId: string | undefined): IndustryDemoProfile {
  if (industryId && INDUSTRY_DEMO_PROFILES[industryId]) {
    return INDUSTRY_DEMO_PROFILES[industryId];
  }
  return INDUSTRY_DEMO_PROFILES.agency;
}
