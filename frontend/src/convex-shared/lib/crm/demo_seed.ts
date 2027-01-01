import type { MutationCtx } from "../../_generated/server";
import type { Id } from "../../_generated/dataModel";
import type { IndustryDemoProfile } from "../industry_demo_profiles";
import { seedDemoTicketsForWorkspace } from "../../crm_tickets";
import { resolveOrCreateCompanyForContact } from "./companies";
import {
  DEFAULT_CURRENCY,
  DEFAULT_ESCALATION_KEYWORDS,
  DEFAULT_STAGES,
} from "./shared";
async function ensureUniqueDemoSlug(
  ctx: MutationCtx,
  table: "crmRotatorLinks" | "crmLeadForms",
  base: string,
): Promise<string> {
  let candidate = base.slice(0, 60);
  let suffix = 2;
  while (
    await ctx.db
      .query(table)
      .withIndex("by_slug", (q) => q.eq("slug", candidate))
      .unique()
  ) {
    candidate = `${base.slice(0, 52)}-${suffix}`;
    suffix += 1;
  }
  return candidate;
}

export async function seedDemoDataForWorkspace(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
  actingUserId: Id<"users">,
  profile?: IndustryDemoProfile,
) {
  const [
    existingDemoContacts,
    existingDemoCompanies,
    existingDemoLinks,
    existingDemoForms,
    existingDemoBroadcasts,
  ] = await Promise.all([
    ctx.db.query("crmContacts").withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId)).take(200),
    ctx.db.query("crmCompanies").withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId)).take(200),
    ctx.db.query("crmRotatorLinks").withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId)).take(100),
    ctx.db.query("crmLeadForms").withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId)).take(100),
    ctx.db.query("crmBroadcasts").withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId)).take(100),
  ]);

  const alreadyActive =
    existingDemoContacts.some((c) => c.isDemo) ||
    existingDemoCompanies.some((c) => c.isDemo) ||
    existingDemoLinks.some((l) => l.isDemo) ||
    existingDemoForms.some((f) => f.isDemo) ||
    existingDemoBroadcasts.some((b) => b.isDemo);

  if (alreadyActive) {
    return { seeded: false, reason: "Demo Mode is already active." };
  }

  const now = Date.now();
  const isoAgo = (minutesAgo: number) =>
    new Date(now - minutesAgo * 60_000).toISOString();

  // Ensure default pipeline & settings exist
  const existingPipelines = await ctx.db
    .query("crmPipelines")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .take(20);
  let pipeline = existingPipelines.find((p) => p.isDefault) ?? existingPipelines[0];
  if (!pipeline) {
    const pipelineId = await ctx.db.insert("crmPipelines", {
      workspaceId,
      name: "Sales Pipeline",
      stages: DEFAULT_STAGES,
      isDefault: true,
      createdAt: isoAgo(14_400),
      updatedAt: isoAgo(14_400),
    });
    pipeline = (await ctx.db.get("crmPipelines", pipelineId))!;
  }

  const stageIds = new Set(pipeline.stages.map((s) => s.id));
  const fallbackStageId = pipeline.stages[0]?.id ?? "new_lead";
  const resolveStageId = (preferred: string) =>
    stageIds.has(preferred) ? preferred : fallbackStageId;

  const existingSettings = await ctx.db
    .query("crmSettings")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .unique();
  if (!existingSettings) {
    await ctx.db.insert("crmSettings", {
      workspaceId,
      escalationKeywords: DEFAULT_ESCALATION_KEYWORDS,
      autoCreateContacts: true,
      defaultCurrency: DEFAULT_CURRENCY,
      updatedAt: isoAgo(14_400),
    });
  }

  // Ensure a WhatsApp channel exists for linking conversations (tagged isDemo if created only for Demo Mode)
  const existingChannels = await ctx.db
    .query("whatsappChannels")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .take(1);
  const workspaceAgents = await ctx.db
    .query("agents")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .take(1);
  const primaryAgent = workspaceAgents[0];

  let channelId = existingChannels[0]?._id;
  if (!channelId) {
    channelId = await ctx.db.insert("whatsappChannels", {
      workspaceId,
      scope: "workspace",
      label: "WhatsApp Sales Line (Demo)",
      routingMode: "single",
      defaultAgentId: primaryAgent?._id,
      status: "disconnected",
      displayName: profile?.whatsappDisplayName ?? "Demo Company WhatsApp",
      autoReplyEnabled: true,
      ignoreGroups: true,
      dailyLimitEnabled: false,
      dailyLimitCount: 100,
      dailySentCount: 0,
      scheduleEnabled: false,
      activeDays: [1, 2, 3, 4, 5],
      startHour: 9,
      endHour: 18,
      timezoneOffsetMinutes: 420,
      isDemo: true,
      updatedAt: isoAgo(14_400),
    });
  }

  const defaultDemoLeads = [
    {
      name: "Rina Kusuma",
      phone: "6281234567801",
      email: "rina@nusantaratech.co.id",
      company: "PT Nusantara Tech",
      stageId: "qualified",
      dealValue: 2500,
      tags: ["Leads", "Enterprise"],
      notes: "Evaluating 25 seats for sales & support team.",
      source: "whatsapp" as const,
      minutesAgo: 8,
      mode: "manual" as const,
      status: "needs_human" as const,
      unreadCount: 2,
      escalationReason: "Requested custom discount / manager",
      aiReview:
        "Enterprise buyer evaluating 25 seats ($2,500). Asked for a 20% annual discount & manager review — AI paused for Account Lead approval.",
      messages: [
        {
          direction: "inbound" as const,
          senderName: "Rina Kusuma",
          content: "Hi team, we're looking at GROWTH AGENT for 25 team members. How does pricing work?",
          minutesAgo: 25,
        },
        {
          direction: "outbound_ai" as const,
          senderName: primaryAgent?.name ?? "GIA",
          content:
            "Hi Rina! Great to meet you. For 25 seats we offer our Growth & Enterprise plans with shared WhatsApp inbox, AI auto-reply, and Kanban tracking. Would you like a quick breakdown?",
          minutesAgo: 24,
        },
        {
          direction: "inbound" as const,
          senderName: "Rina Kusuma",
          content: "Yes please! Also can I speak to a manager about a 20% annual discount?",
          minutesAgo: 8,
        },
        {
          direction: "whisper" as const,
          senderName: "System Escalation",
          content: "Escalated: customer asked for manager / discount. Rina has 25 seats ready — Account Lead to review 15% tier.",
          minutesAgo: 8,
        },
      ],
      task: {
        title: "Send custom 25-seat proposal to Rina",
        completed: false,
        dueAt: new Date(now + 24 * 60 * 60_000).toISOString(),
      },
    },
    {
      name: "Budi Santoso",
      phone: "6281398765432",
      email: "budi@kopisenja.id",
      company: "Kopi Senja Roastery",
      stageId: "new_lead",
      dealValue: 600,
      tags: ["Leads", "SME"],
      notes: "2 outlets in Jakarta, wants automated order replies.",
      source: "whatsapp" as const,
      minutesAgo: 18,
      mode: "ai" as const,
      status: "open" as const,
      unreadCount: 1,
      aiReview:
        "2 outlets in Jakarta (4 staff) exploring automated WhatsApp order replies ($600 SME fit). Actively responding in AI mode.",
      messages: [
        {
          direction: "inbound" as const,
          senderName: "Budi Santoso",
          content: "Halo, apakah bisa bantu automate chat order WhatsApp toko kami?",
          minutesAgo: 22,
        },
        {
          direction: "outbound_ai" as const,
          senderName: primaryAgent?.name ?? "GIA",
          content:
            "Halo Pak Budi! Bisa banget. GROWTH AGENT bisa balas chat pelanggan otomatis 24/7 dan langsung masukin order ke pipeline. Saat ini timnya ada berapa orang Pak?",
          minutesAgo: 21,
        },
        {
          direction: "inbound" as const,
          senderName: "Budi Santoso",
          content: "Tim kami 4 orang, cabang ada 2 di Jakarta.",
          minutesAgo: 18,
        },
      ],
      task: {
        title: "Check if Budi needs multi-number QR setup",
        completed: false,
        dueAt: new Date(now + 48 * 60 * 60_000).toISOString(),
      },
    },
    {
      name: "Clara Wijaya",
      phone: "6281122334455",
      email: "clara@studioruang.com",
      company: "Studio Ruang",
      stageId: "proposal",
      dealValue: 1800,
      tags: ["Leads", "Hot"],
      notes: "Reviewed demo; waiting on partner sign-off.",
      source: "whatsapp" as const,
      minutesAgo: 65,
      mode: "manual" as const,
      status: "open" as const,
      unreadCount: 0,
      aiReview:
        "Hot proposal ($1,800) sent for Studio Ruang; awaiting partner sign-off. Schedule follow-up if no reply within 24h.",
      messages: [
        {
          direction: "inbound" as const,
          senderName: "Clara Wijaya",
          content: "Hi, could you share the updated proposal PDF for Studio Ruang?",
          minutesAgo: 90,
        },
        {
          direction: "outbound_human" as const,
          senderName: "Account Lead",
          content:
            "Hi Clara! Just sent over the revised proposal. Let me know once your partner has a chance to review it.",
          minutesAgo: 65,
        },
      ],
      task: {
        title: "Follow up on signed proposal with Clara",
        completed: false,
        dueAt: new Date(now + 12 * 60 * 60_000).toISOString(),
      },
    },
    {
      name: "Andi Pratama",
      phone: "6285211223344",
      email: "andi@logistikcepat.id",
      company: "Logistik Cepat",
      stageId: "contacted",
      dealValue: 1200,
      tags: ["Leads"],
      notes: "Interested in 1-week onboarding rollout.",
      source: "whatsapp" as const,
      minutesAgo: 240,
      mode: "ai" as const,
      status: "open" as const,
      unreadCount: 0,
      aiReview:
        "Logistik Cepat ($1,200) asked about setup speed; AI explained 5-minute QR onboarding. Ready for rollout check-in.",
      messages: [
        {
          direction: "inbound" as const,
          senderName: "Andi Pratama",
          content: "Berapa lama proses setup sampai tim kami bisa live?",
          minutesAgo: 245,
        },
        {
          direction: "outbound_ai" as const,
          senderName: primaryAgent?.name ?? "GIA",
          content:
            "Untuk WhatsApp Personal hanya butuh sekitar 5 menit scan QR, dan seluruh tim bisa langsung pakai hari itu juga Pak Andi!",
          minutesAgo: 240,
        },
      ],
    },
    {
      name: "Siti Rahma",
      phone: "6287899887766",
      email: "siti@kulinerberkah.id",
      company: "Kuliner Berkah",
      stageId: "won",
      dealValue: 1500,
      tags: ["Customers"],
      notes: "Live and onboarded cleanly.",
      source: "whatsapp" as const,
      minutesAgo: 1440,
      mode: "manual" as const,
      status: "closed" as const,
      unreadCount: 0,
      aiReview:
        "Won customer ($1,500) at Kuliner Berkah — onboarding completed smoothly today. Next milestone: 30-day check-in.",
      messages: [
        {
          direction: "inbound" as const,
          senderName: "Siti Rahma",
          content: "Terima kasih tim Demo Company, onboarding hari ini lancar sekali!",
          minutesAgo: 1450,
        },
        {
          direction: "outbound_human" as const,
          senderName: "Account Lead",
          content: "Sama-sama Bu Siti! Kabari kami kapan saja jika butuh bantuan.",
          minutesAgo: 1440,
        },
      ],
      task: {
        title: "30-day onboarding check-in call",
        completed: true,
      },
    },
    {
      name: "Doni Saputra",
      phone: "6281900112233",
      email: "doni@majujaya.co.id",
      company: "Maju Jaya Trading",
      stageId: "contacted",
      dealValue: 950,
      tags: ["Leads", "Follow-Up"],
      notes: "No reply for 10 days — needs re-engagement.",
      source: "manual" as const,
      minutesAgo: 14_400, // 10 days ago -> shows in Stuck (>7d)
    },
  ];

  const demoLeads = profile
    ? profile.leads.map((l) => ({
        ...l,
        task: l.task
          ? {
              title: l.task.title,
              completed: l.task.completed,
              dueAt: new Date(now + l.task.hoursFromNow * 3_600_000).toISOString(),
            }
          : undefined,
      }))
    : defaultDemoLeads;

  let createdContacts = 0;
  let createdConversations = 0;
  let createdTasks = 0;
  const seededContacts: Array<{
    name: string;
    contactId: Id<"crmContacts">;
    conversationId?: Id<"crmConversations">;
    stageId: string;
  }> = [];

  for (const lead of demoLeads) {
    const contactTs = isoAgo(lead.minutesAgo);
    const stageId = resolveStageId(lead.stageId);
    const resolvedCompany = await resolveOrCreateCompanyForContact(ctx, {
      workspaceId,
      companyName: lead.company,
      contactEmail: lead.email,
      assignedTo: actingUserId,
      isDemo: true,
      nowIso: contactTs,
    });
    const contactId = await ctx.db.insert("crmContacts", {
      workspaceId,
      name: lead.name,
      phone: lead.phone,
      email: lead.email,
      ...(resolvedCompany.companyName ? { company: resolvedCompany.companyName } : {}),
      ...(resolvedCompany.companyId ? { companyId: resolvedCompany.companyId } : {}),
      pipelineId: pipeline._id,
      stageId,
      dealValue: lead.dealValue,
      currency: DEFAULT_CURRENCY,
      tags: lead.tags,
      notes: lead.notes,
      assignedTo: actingUserId,
      source: lead.source,
      isDemo: true,
      lastContactedAt: contactTs,
      createdAt: contactTs,
      updatedAt: contactTs,
    });
    createdContacts += 1;

    let conversationId: Id<"crmConversations"> | undefined;
    if (lead.messages && lead.messages.length > 0 && lead.mode && lead.status) {
      const lastMsg = lead.messages[lead.messages.length - 1];
      conversationId = await ctx.db.insert("crmConversations", {
        workspaceId,
        contactId,
        channelId,
        externalJid: `${lead.phone}@s.whatsapp.net`,
        mode: lead.mode,
        status: lead.status,
        assignedTo: actingUserId,
        unreadCount: lead.unreadCount ?? 0,
        lastMessageAt: isoAgo(lastMsg.minutesAgo),
        lastMessagePreview: lastMsg.content.slice(0, 120),
        escalationReason: lead.escalationReason,
        ...(lead.aiReview
          ? {
              aiReview: lead.aiReview,
              aiReviewUpdatedAt: isoAgo(lastMsg.minutesAgo),
            }
          : {}),
        isDemo: true,
        createdAt: isoAgo(lead.messages[0].minutesAgo),
        updatedAt: isoAgo(lastMsg.minutesAgo),
      });
      createdConversations += 1;

      for (const msg of lead.messages) {
        await ctx.db.insert("crmMessages", {
          workspaceId,
          conversationId,
          direction: msg.direction,
          senderUserId:
            msg.direction === "outbound_human" ? actingUserId : undefined,
          senderAgentId:
            msg.direction === "outbound_ai" ? primaryAgent?._id : undefined,
          senderName: msg.senderName,
          content: msg.content,
          isDemo: true,
          createdAt: isoAgo(msg.minutesAgo),
        });
      }
    }

    if (lead.task) {
      await ctx.db.insert("crmTasks", {
        workspaceId,
        contactId,
        title: lead.task.title,
        dueAt: lead.task.dueAt,
        completed: lead.task.completed,
        completedAt: lead.task.completed ? isoAgo(720) : undefined,
        assignedTo: actingUserId,
        createdBy: actingUserId,
        isDemo: true,
        createdAt: contactTs,
        updatedAt: contactTs,
      });
      createdTasks += 1;
    }

    seededContacts.push({ name: lead.name, contactId, conversationId, stageId });
  }

  // AI Stage Suggestions for Pipeline & Inbox
  let createdSuggestions = 0;
  const rina = seededContacts.find((c) => c.name === "Rina Kusuma");
  if (rina && stageIds.has("proposal") && rina.stageId !== "proposal") {
    await ctx.db.insert("crmStageSuggestions", {
      workspaceId,
      contactId: rina.contactId,
      conversationId: rina.conversationId,
      fromStageId: rina.stageId,
      toStageId: "proposal",
      confidence: 0.92,
      reason: "Confirmed 25-seat requirement and asked for a 20% annual discount proposal.",
      status: "pending",
      isDemo: true,
      createdAt: isoAgo(6),
      updatedAt: isoAgo(6),
    });
    createdSuggestions += 1;
  }
  const budi = seededContacts.find((c) => c.name === "Budi Santoso");
  if (budi && stageIds.has("contacted") && budi.stageId !== "contacted") {
    await ctx.db.insert("crmStageSuggestions", {
      workspaceId,
      contactId: budi.contactId,
      conversationId: budi.conversationId,
      fromStageId: budi.stageId,
      toStageId: "contacted",
      confidence: 0.86,
      reason: "Active WhatsApp dialogue confirmed 4 staff across 2 Jakarta outlets.",
      status: "pending",
      isDemo: true,
      createdAt: isoAgo(15),
      updatedAt: isoAgo(15),
    });
    createdSuggestions += 1;
  }

  // WhatsApp Rotator Links
  const wsSuffix = String(workspaceId).slice(-5).toLowerCase();
  const [salesSlug, promoSlug, demoFormSlug, partnerFormSlug] = await Promise.all([
    ensureUniqueDemoSlug(ctx, "crmRotatorLinks", `sales-team-${wsSuffix}`),
    ensureUniqueDemoSlug(ctx, "crmRotatorLinks", `promo-q4-${wsSuffix}`),
    ensureUniqueDemoSlug(ctx, "crmLeadForms", `demo-request-${wsSuffix}`),
    ensureUniqueDemoSlug(ctx, "crmLeadForms", `partner-intake-${wsSuffix}`),
  ]);

  await ctx.db.insert("crmRotatorLinks", {
    workspaceId,
    name: "Sales Team Rotator",
    slug: salesSlug,
    mode: "round_robin",
    status: "active",
    companyChannelId: channelId,
    companyPhone: "628111000888",
    operators: [
      { id: "op-1", userId: actingUserId, name: "Rina (Senior AE)", phone: "628123450001", active: true, weight: 1 },
      { id: "op-2", name: "Andi (Account Exec)", phone: "628123450002", active: true, weight: 1 },
    ],
    messageTemplate: "Hi [oname], I'd like a walkthrough of [utm_campaign]!",
    nextOperatorIndex: 1,
    clicks: 47,
    isDemo: true,
    createdBy: actingUserId,
    createdAt: isoAgo(4_320),
    updatedAt: isoAgo(30),
  });
  await ctx.db.insert("crmRotatorLinks", {
    workspaceId,
    name: "Webinar Promo Link",
    slug: promoSlug,
    mode: "sequential",
    status: "active",
    companyChannelId: channelId,
    companyPhone: "628111000888",
    operators: [
      { id: "op-3", name: "Clara (Growth Lead)", phone: "628123450003", active: true, weight: 1 },
      { id: "op-4", name: "Budi (Onboarding)", phone: "628123450004", active: true, weight: 1 },
    ],
    messageTemplate: "Hello [oname]! Interested in the Q4 promo package.",
    nextOperatorIndex: 0,
    clicks: 19,
    isDemo: true,
    createdBy: actingUserId,
    createdAt: isoAgo(2_880),
    updatedAt: isoAgo(120),
  });
  const createdLinks = 2;

  // Lead Capture Forms
  await ctx.db.insert("crmLeadForms", {
    workspaceId,
    name: "Website Demo Request",
    slug: demoFormSlug,
    title: "Request a Live Product Demo",
    description: "Tell us about your team and we'll reach out on WhatsApp within 15 minutes.",
    status: "active",
    pipelineId: pipeline._id,
    stageId: resolveStageId("new_lead"),
    fields: [
      { id: "f-name", label: "Full Name", type: "text", required: true, placeholder: "Rina Kusuma", mapTo: "name" },
      { id: "f-phone", label: "WhatsApp Number", type: "phone", required: true, placeholder: "6281234567890", mapTo: "phone" },
      { id: "f-company", label: "Company Name", type: "text", required: false, placeholder: "PT Nusantara Tech", mapTo: "company" },
      { id: "f-notes", label: "What do you want to automate?", type: "textarea", required: false, placeholder: "Lead follow-up, customer support...", mapTo: "notes" },
    ],
    submitButtonText: "Book Demo via WhatsApp",
    afterSubmitAction: "whatsapp",
    successMessage: "Thanks! Redirecting you to WhatsApp now.",
    whatsappNumber: "628123450001",
    whatsappMessageTemplate: "Hi, I just submitted a demo request for [company] ([name]).",
    tags: ["Website", "Inbound"],
    submissionsCount: 18,
    isDemo: true,
    createdBy: actingUserId,
    createdAt: isoAgo(7_200),
    updatedAt: isoAgo(45),
  });
  await ctx.db.insert("crmLeadForms", {
    workspaceId,
    name: "Partner & Reseller Application",
    slug: partnerFormSlug,
    title: "Become an Implementation Partner",
    description: "Apply to offer GROWTH AGENT Sales & Operations to your clients.",
    status: "active",
    pipelineId: pipeline._id,
    stageId: resolveStageId("qualified"),
    fields: [
      { id: "p-name", label: "Contact Name", type: "text", required: true, mapTo: "name" },
      { id: "p-email", label: "Work Email", type: "email", required: true, mapTo: "email" },
      { id: "p-phone", label: "Phone / WhatsApp", type: "phone", required: true, mapTo: "phone" },
      { id: "p-company", label: "Agency Name", type: "text", required: true, mapTo: "company" },
    ],
    submitButtonText: "Submit Partner Application",
    afterSubmitAction: "message",
    successMessage: "Application received! Our partnerships lead will contact you soon.",
    tags: ["Partner"],
    submissionsCount: 6,
    isDemo: true,
    createdBy: actingUserId,
    createdAt: isoAgo(5_040),
    updatedAt: isoAgo(360),
  });
  const createdForms = 2;

  // Broadcast Campaigns
  await ctx.db.insert("crmBroadcasts", {
    workspaceId,
    name: "Q4 Annual Plan Promo",
    channelId,
    messageTemplate: "Hi {{name}}, lock in our Q4 annual plan bundle with priority onboarding for {{company}} before Friday!",
    targetTag: "Leads",
    recipientCount: 24,
    sentCount: 24,
    failedCount: 0,
    status: "completed",
    isDemo: true,
    createdBy: actingUserId,
    createdAt: isoAgo(2_160),
    updatedAt: isoAgo(2_100),
    completedAt: isoAgo(2_100),
  });
  await ctx.db.insert("crmBroadcasts", {
    workspaceId,
    name: "Workshop Follow-Up Sequence",
    channelId,
    messageTemplate: "Hi {{name}}, thanks for joining our automation session! Reply YES if you'd like the replay & template pack.",
    targetStageId: resolveStageId("contacted"),
    recipientCount: 4,
    sentCount: 0,
    failedCount: 0,
    status: "draft",
    isDemo: true,
    createdBy: actingUserId,
    createdAt: isoAgo(90),
    updatedAt: isoAgo(90),
  });
  const createdBroadcasts = 2;

  const createdTickets = await seedDemoTicketsForWorkspace(ctx, workspaceId);

  return {
    seeded: true,
    createdContacts,
    createdConversations,
    createdTasks,
    createdSuggestions,
    createdLinks,
    createdForms,
    createdBroadcasts,
    createdTickets,
  };
}

export async function clearCrmDemoForWorkspace(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
) {
  const [
    contacts,
    companies,
    conversations,
    messages,
    tasks,
    tickets,
    suggestions,
    links,
    forms,
    broadcasts,
    channels,
  ] = await Promise.all([
    ctx.db.query("crmContacts").withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId)).take(500),
    ctx.db.query("crmCompanies").withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId)).take(500),
    ctx.db.query("crmConversations").withIndex("by_workspace_and_last_message", (q) => q.eq("workspaceId", workspaceId)).take(500),
    ctx.db.query("crmMessages").withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId)).take(1000),
    ctx.db.query("crmTasks").withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId)).take(500),
    ctx.db.query("crmTickets").withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId)).take(500),
    ctx.db.query("crmStageSuggestions").withIndex("by_workspace_and_status", (q) => q.eq("workspaceId", workspaceId)).take(500),
    ctx.db.query("crmRotatorLinks").withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId)).take(200),
    ctx.db.query("crmLeadForms").withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId)).take(200),
    ctx.db.query("crmBroadcasts").withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId)).take(200),
    ctx.db.query("whatsappChannels").withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId)).take(50),
  ]);

  const demoContacts = contacts.filter((r) => r.isDemo);
  const demoCompanies = companies.filter((r) => r.isDemo);
  const demoContactIds = new Set(demoContacts.map((c) => c._id));
  const demoConvs = conversations.filter((r) => r.isDemo || demoContactIds.has(r.contactId));
  const demoConvIds = new Set(demoConvs.map((c) => c._id));
  const demoMsgs = messages.filter((r) => r.isDemo || demoConvIds.has(r.conversationId));
  const demoTasks = tasks.filter(
    (r) => r.isDemo || (r.contactId ? demoContactIds.has(r.contactId) : false),
  );
  const demoTickets = tickets.filter(
    (r) => r.isDemo || demoContactIds.has(r.contactId),
  );
  const demoSuggestions = suggestions.filter(
    (r) => r.isDemo || demoContactIds.has(r.contactId),
  );
  const demoLinks = links.filter((r) => r.isDemo);
  const demoForms = forms.filter((r) => r.isDemo);
  const demoBroadcasts = broadcasts.filter((r) => r.isDemo);
  const demoChannels = channels.filter((c) => c.isDemo);

  const demoLinkIds = new Set(demoLinks.map((r) => r._id));
  const rotatorClicks = await ctx.db
    .query("crmRotatorClicks")
    .withIndex("by_workspace_and_created", (q) => q.eq("workspaceId", workspaceId))
    .take(500);
  const demoClicks = rotatorClicks.filter(
    (c) => demoLinkIds.has(c.rotatorId) || (c.matchedContactId ? demoContactIds.has(c.matchedContactId) : false),
  );

  await Promise.all([
    ...demoSuggestions.map((r) => ctx.db.delete("crmStageSuggestions", r._id)),
    ...demoMsgs.map((r) => ctx.db.delete("crmMessages", r._id)),
    ...demoConvs.map((r) => ctx.db.delete("crmConversations", r._id)),
    ...demoTasks.map((r) => ctx.db.delete("crmTasks", r._id)),
    ...demoTickets.map((r) => ctx.db.delete("crmTickets", r._id)),
    ...demoContacts.map((r) => ctx.db.delete("crmContacts", r._id)),
    ...demoCompanies.map((r) => ctx.db.delete("crmCompanies", r._id)),
    ...demoClicks.map((r) => ctx.db.delete("crmRotatorClicks", r._id)),
    ...demoLinks.map((r) => ctx.db.delete("crmRotatorLinks", r._id)),
    ...demoForms.map((r) => ctx.db.delete("crmLeadForms", r._id)),
    ...demoBroadcasts.map((r) => ctx.db.delete("crmBroadcasts", r._id)),
  ]);

  for (const ch of demoChannels) {
    const chMsgs = await ctx.db
      .query("whatsappMessages")
      .withIndex("by_channel", (q) => q.eq("channelId", ch._id))
      .take(500);
    await Promise.all(chMsgs.map((m) => ctx.db.delete("whatsappMessages", m._id)));
    await ctx.db.delete("whatsappChannels", ch._id);
  }

  return {
    cleared: true,
    deletedContacts: demoContacts.length,
    deletedCompanies: demoCompanies.length,
    deletedConversations: demoConvs.length,
    deletedLinks: demoLinks.length,
    deletedForms: demoForms.length,
    deletedBroadcasts: demoBroadcasts.length,
  };
}
