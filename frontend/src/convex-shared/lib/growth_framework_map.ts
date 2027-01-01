import type { ToolDefinition } from "./gateway";
import {
  FOUNDATION_CATEGORIES,
  getStageStepsForFocus,
  GROWTH_CHECKLIST_ITEMS,
  GROWTH_CHECKLIST_SECTIONS,
  GROWTH_PILLARS,
  GROWTH_STAGES,
  isItemInDefaultScope,
  isItemMatchingCustomerType,
  type FoundationCategoryDef,
  type GrowthChecklistItemDef,
  type GrowthPillarDef,
  type GrowthStageDef,
} from "./growth_checklist";

/**
 * Concise B2B vs. B2C strategic nuance distilled from the end-to-end growth playbook
 * for each of the 16 canonical stages in `GROWTH_STAGES`.
 */
const STAGE_STRATEGY_PLAYBOOKS: Readonly<Record<string, string>> = {
  gw_discovery:
    "Map the business baseline before prescribing tactics. B2B: focus on account economics, stakeholder roles, sales cycle length, and revenue channels. B2C: map emotional purchase triggers, impulse vs. considered buying journeys, and repeat-purchase habits.",
  gw_diagnostic:
    "Quantify current funnel drop-offs and CAC/conversion baselines before launching new channels. Separate structural company-wide bottlenecks from single-campaign goals, and lock one measurable 90-day priority objective with clear numeric KPIs.",
  gw_positioning:
    "Anchor category design and a defensible moat (switching costs, proprietary workflow, data, or trust) so buyers understand your fit in 10 seconds. B2B: align messaging across the full buying committee (economic buyer, champion, technical evaluator, procurement). B2C: lead with crisp emotional hooks and instant differentiation tied to consumer triggers.",
  gw_pmf_offer:
    "Connect firmographic/demographic + psychographic profiles to Jobs-To-Be-Done (JTBD) outcomes before engineering pricing. Use risk reversal (pilots, trials, warranties, guarantees) to cut buyer hesitation. B2B: emphasize tiered/retainer/usage value bundling and validated ROI. B2C: layer promotional discounts, loyalty tiers, retail/channel margins, and time-boxed offers validated by surveys and interviews.",
  rc_inbound:
    "Build compounding organic demand via intent-grouped SEO (informational, comparison, buying), technical site health, and pillar/topic clusters. Layer multimedia assets, diagnostic lead magnets, and platform-native social calendars (short-form vertical video, LinkedIn thought leadership, social listening) adapted to the campaign hook.",
  rc_paid:
    "Campaign-focused execution paired with always-on negative keyword/placement hygiene. Run structured PPC search tests, CPA/ROAS bid rules, lookalike/retargeting pools, and an ad creative matrix to prevent fatigue. B2B: prioritize ABM Target Account Lists (TAL), executive direct mail/gifting, and account/IP-targeted ads. B2C: leverage shopping/marketplace feeds, creator/influencer partnerships, and promo-coded affiliate campaigns.",
  rc_pr_events:
    "Keep press kits, founder bios, and media relationships evergreen. Use campaigns to spike credibility through press releases, journalist pitching, and experiential channels — B2B webinars and trade show lead-capture flows, or B2C pop-up retail activations and sampling that convert offline foot traffic into digital CRM leads.",
  aq_revops:
    "Eliminate speed-to-lead leaks before scaling ad spend. Pair low-friction forms and WhatsApp rotators with automated lead scoring (profile fit + behavioral intent), round-robin or regional routing, enriched contact records, centralized activity logging, and explicit CRM pipeline stages with response SLAs.",
  aq_sales:
    "Combine consultative outbound cadences with disciplined qualification. B2B: run personalized multi-step cold email, LinkedIn social selling, discovery call scripts, technical/operational fit checks, and BANT or MEDDPICC qualification. B2C: focus on high-speed opt-in WhatsApp, SMS, and push/chat follow-ups with frequency cooldowns and pain-point diagnostics.",
  cv_closing:
    "Shorten proposal-to-close with proof and mutual clarity. B2B: deliver tailored demos, ROI business-case calculators, Mutual Action Plans (MAP), legal/SLA redline checklists, and e-signatures. B2C: optimize checkout UX (1-click pay, guest checkout, effortless payment methods) and automate abandoned-cart or pending-payment recovery.",
  cv_onboarding:
    "Compress Time-to-Value (TTV) right after payment. Run structured sales-to-CS handoffs, kickoff quick-win milestones, technical integration/data migration scripting, and self-serve enablement. B2B: pair knowledge bases with live cohort training and in-app guided tours. B2C: nail unboxing, welcome messages, and mobile first-use onboarding.",
  cv_retention:
    "Treat retention as a compounding growth engine. Monitor adoption health metrics and early churn-risk alerts proactively, trigger customer save playbooks, and conduct exit interviews. B2B: run executive sponsor check-ins, Quarterly Business Reviews (QBRs), automated 90-day renewal workflows, cross-sell playbooks, and seat upsells. B2C: automate subscription replenishment, reorder reminders, and VIP repeat-buyer perks.",
  cv_advocacy:
    "Harvest proof right after customer wins: case studies, video testimonials, and periodic G2/Capterra/Google review campaigns. Build systematic growth loops with two-sided referral links, ambassador perks, and subtle shared-output branding. B2B: run a Customer Advisory Board (CAB) with top accounts to co-shape roadmap and deepen stickiness.",
  ex_analytics:
    "Trust revenue attribution end-to-end. Standardize tag management, pixel events, strict UTM naming, CDP/web-to-CRM sync, and executive BI dashboards (CAC, LTV, ARR/MRR, win rate, ROAS). Pair multi-touch attribution (first-touch + last-touch) with Marketing Mix Modeling (MMM) and cohort retention/payback analysis for budget allocation.",
  ex_cro:
    "Run disciplined campaign experiments across headlines, landing/form/checkout layouts, and pricing/offer framing. Diagnose UX friction with heatmaps, scrollmaps, and session recordings, and reserve multivariate testing (MVT) for pages with enough traffic volume to reach clear statistical lift.",
  ex_ops:
    "Keep growth systems reliable and compliant at scale: routine CRM deduplication, standardized field mapping across forms/CRM/Back Office, privacy and opt-in consent governance (UU PDP / GDPR), API/middleware orchestration (Zapier/n8n/Make), and real-time webhook alerts on high-intent buyer actions.",
};

const PILLAR_BY_ID = new Map<string, GrowthPillarDef>(
  GROWTH_PILLARS.map((pillar) => [pillar.id, pillar]),
);

const CATEGORY_BY_ID = new Map<string, FoundationCategoryDef>(
  FOUNDATION_CATEGORIES.map((category) => [category.id, category]),
);

const SECTION_BY_ID = new Map(
  GROWTH_CHECKLIST_SECTIONS.map((section) => [section.id, section]),
);

const ITEMS_BY_STAGE_ID = new Map<string, GrowthChecklistItemDef[]>();
for (const item of GROWTH_CHECKLIST_ITEMS) {
  const existing = ITEMS_BY_STAGE_ID.get(item.sectionId) ?? [];
  existing.push(item);
  ITEMS_BY_STAGE_ID.set(item.sectionId, existing);
}

function formatStageScopeFlag(stage: GrowthStageDef): string {
  const hasEvergreen = stage.scopes.includes("evergreen");
  const hasCampaign = stage.scopes.includes("campaign");
  if (!hasEvergreen && hasCampaign) return " (campaign-only)";
  if (hasEvergreen && !hasCampaign) return " (evergreen)";
  return "";
}

function formatStageIndexLine(stage: GrowthStageDef): string {
  return `- ${stage.id}: ${stage.title}${formatStageScopeFlag(stage)}`;
}

export const GROWTH_FRAMEWORK_INDEX: string = [
  "5 Growth Pillars:",
  ...GROWTH_PILLARS.map((p) => `- ${p.letter} — ${p.title}: ${p.tagline}`),
  "",
  "4 Foundation Categories:",
  ...FOUNDATION_CATEGORIES.map((c) => {
    const badge = c.badge ? ` [${c.badge}]` : "";
    return `- ${c.id} (${c.title}${badge}): ${c.description}`;
  }),
  "",
  "16 Growth Stages:",
  ...GROWTH_STAGES.map(formatStageIndexLine),
].join("\n");

function formatCompactStageScopeFlag(stage: GrowthStageDef): string {
  const hasEvergreen = stage.scopes.includes("evergreen");
  const hasCampaign = stage.scopes.includes("campaign");
  if (!hasEvergreen && hasCampaign) return "; campaign-only";
  if (hasEvergreen && !hasCampaign) return "; evergreen";
  return "";
}

/**
 * Compact single-source 16-stage B2B/B2C playbook derived directly from `GROWTH_STAGES`
 * and `STAGE_STRATEGY_PLAYBOOKS` for direct embedding in GIA's core prompt.
 */
export const GROWTH_PLAYBOOK_COMPACT: string = GROWTH_STAGES.map((stage) => {
  const playbook = STAGE_STRATEGY_PLAYBOOKS[stage.id] ?? "";
  return `- ${stage.id} (${stage.title}${formatCompactStageScopeFlag(stage)}): ${playbook}`;
}).join("\n");

export type GrowthFrameworkLookupInput = {
  query?: string;
  customerType?: "b2b" | "b2c" | "both";
  scope?: "evergreen" | "campaign";
};

function matchesScope(
  stage: GrowthStageDef,
  scope: "evergreen" | "campaign" | undefined,
): boolean {
  if (!scope) return true;
  return stage.scopes.includes(scope);
}

function buildOverview(scope?: "evergreen" | "campaign"): string {
  const stages = GROWTH_STAGES.filter((s) => matchesScope(s, scope));
  const scopeLabel = scope ? ` (scope: ${scope})` : "";
  return [
    `End-to-End Growth Methodology${scopeLabel}`,
    "",
    "5 Growth Pillars & Evaluation Questions:",
    ...GROWTH_PILLARS.map(
      (p) => `- ${p.letter} — ${p.title} (${p.tagline})\n  Evaluation Question: ${p.evaluationQuestion}`,
    ),
    "",
    "4 Foundation Categories:",
    ...FOUNDATION_CATEGORIES.map((c) => {
      const badge = c.badge ? ` [${c.badge}]` : "";
      return `- ${c.id} — ${c.title}${badge}: ${c.description}`;
    }),
    "",
    `Stages (${stages.length}):`,
    ...stages.map(formatStageIndexLine),
  ].join("\n");
}

function formatItemTags(item: GrowthChecklistItemDef): string {
  const parts: string[] = [item.scope];
  if (item.segment !== "all") parts.push(item.segment.toUpperCase());
  return `[${parts.join(", ")}]`;
}

function formatStageMatch(
  stage: GrowthStageDef,
  queryLower: string,
  customerType: "b2b" | "b2c" | "both",
  scope: "evergreen" | "campaign" | undefined,
): string {
  const pillar = PILLAR_BY_ID.get(stage.pillar);
  const category = CATEGORY_BY_ID.get(stage.foundationCategory);
  const section = SECTION_BY_ID.get(stage.id);
  const allItems = ITEMS_BY_STAGE_ID.get(stage.id) ?? [];

  const filteredItems = allItems.filter(
    (item) =>
      isItemMatchingCustomerType(item, customerType) &&
      (!scope || isItemInDefaultScope(item, scope)),
  );

  // Put items that directly match the query ahead of other in-scope items.
  const rankedItems = queryLower
    ? [...filteredItems].sort((a, b) => {
        const aHit =
          a.id.toLowerCase().includes(queryLower) ||
          a.title.toLowerCase().includes(queryLower) ||
          a.description.toLowerCase().includes(queryLower)
            ? 1
            : 0;
        const bHit =
          b.id.toLowerCase().includes(queryLower) ||
          b.title.toLowerCase().includes(queryLower) ||
          b.description.toLowerCase().includes(queryLower)
            ? 1
            : 0;
        return bHit - aHit;
      })
    : filteredItems;

  const playbook = STAGE_STRATEGY_PLAYBOOKS[stage.id] ?? "";
  const scopeFlag = formatStageScopeFlag(stage);
  const lines: string[] = [
    `### ${stage.title} (${stage.id})${scopeFlag}`,
    `- Pillar: ${pillar ? `${pillar.letter} — ${pillar.title} (${pillar.tagline})` : stage.pillar}`,
    ...(pillar ? [`  Evaluation Question: ${pillar.evaluationQuestion}`] : []),
    `- Foundation Category: ${category ? `${category.title} (${category.id})` : stage.foundationCategory}`,
    ...(section ? [`- Phase: ${section.phase}`] : []),
    `- Evergreen Remarks: ${stage.generalRemarks}`,
    `- Campaign Remarks: ${stage.campaignRemarks}`,
    `- Deliverables: ${stage.deliverables}`,
    `- Scopes: ${stage.scopes.join(", ")}`,
  ];

  if (rankedItems.length > 0) {
    lines.push(
      `- Checklist Items (${rankedItems.length}, filter: customerType=${customerType}${scope ? `, scope=${scope}` : ""}):`,
    );
    for (const item of rankedItems) {
      lines.push(`  * ${item.title} (${item.id}) ${formatItemTags(item)}: ${item.description}`);
    }
  } else {
    lines.push(
      `- Checklist Items: No items match customerType=${customerType}${scope ? `, scope=${scope}` : ""} in this stage.`,
    );
  }

  if (playbook) {
    lines.push(`- Strategy Playbook (B2B vs. B2C): ${playbook}`);
  }

  return lines.join("\n");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function tokenizeQuery(q: string): string[] {
  return q
    .split(/[^a-z0-9/_]+/i)
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length >= 2);
}

function scoreStageMatch(
  stage: GrowthStageDef,
  q: string,
  tokens: string[],
  customerType: "b2b" | "b2c" | "both",
): number {
  const pillar = PILLAR_BY_ID.get(stage.pillar);
  const category = CATEGORY_BY_ID.get(stage.foundationCategory);
  const section = SECTION_BY_ID.get(stage.id);
  const items = (ITEMS_BY_STAGE_ID.get(stage.id) ?? []).filter((item) =>
    isItemMatchingCustomerType(item, customerType),
  );
  const steps = getStageStepsForFocus(stage, customerType);
  const playbook = (STAGE_STRATEGY_PLAYBOOKS[stage.id] ?? "").toLowerCase();

  const stageId = stage.id.toLowerCase();
  const stageTitle = stage.title.toLowerCase();
  const pillarId = pillar?.id.toLowerCase() ?? "";
  const pillarLetter = pillar?.letter.toLowerCase() ?? "";
  const pillarTitle = pillar?.title.toLowerCase() ?? "";
  const catId = category?.id.toLowerCase() ?? "";
  const catTitle = category?.title.toLowerCase() ?? "";
  const sectionTitle = section?.title.toLowerCase() ?? "";

  let score = 0;

  if (stageId === q || stageTitle === q) score += 200;
  else if (stageId.includes(q) || stageTitle.includes(q)) score += 100;

  if (pillarId === q || pillarTitle === q || pillarLetter === q) score += 90;
  else if (q.length >= 2 && (pillarId.includes(q) || pillarTitle.includes(q))) score += 45;

  if (catId === q || catTitle === q) score += 85;
  else if (q.length >= 2 && (catId.includes(q) || catTitle.includes(q))) score += 40;

  if (sectionTitle.includes(q)) score += 50;
  if (stage.docKeywords.some((kw) => kw.toLowerCase() === q)) score += 70;
  else if (stage.docKeywords.some((kw) => kw.toLowerCase().includes(q))) score += 35;

  if (stage.generalRemarks.toLowerCase().includes(q)) score += 25;
  if (stage.campaignRemarks.toLowerCase().includes(q)) score += 25;
  if (stage.deliverables.toLowerCase().includes(q)) score += 25;
  if (steps.some((step) => step.toLowerCase().includes(q))) score += 30;

  let itemHits = 0;
  for (const item of items) {
    if (
      item.id.toLowerCase().includes(q) ||
      item.title.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q)
    ) {
      itemHits += 1;
    }
  }
  score += Math.min(itemHits, 3) * 24;

  if (playbook.includes(q)) score += 18;

  // Token-level fallback for multi-word queries that don't appear as one contiguous substring.
  if (score === 0 && tokens.length > 0) {
    const haystack = [
      stageId,
      stageTitle,
      pillarId,
      pillarTitle,
      catId,
      catTitle,
      stage.generalRemarks,
      stage.campaignRemarks,
      stage.deliverables,
      ...stage.docKeywords,
      ...steps,
      ...items.flatMap((i) => [i.id, i.title, i.description]),
      playbook,
    ]
      .join(" ")
      .toLowerCase();

    let matchedTokens = 0;
    for (const token of tokens) {
      const pattern = new RegExp(`\\b${escapeRegExp(token)}\\b`, "i");
      if (pattern.test(haystack)) {
        matchedTokens += 1;
      }
    }
    if (matchedTokens > 0 && matchedTokens === tokens.length) {
      score += matchedTokens * 12;
    } else if (matchedTokens >= 2) {
      score += matchedTokens * 6;
    }
  }

  return score;
}

export function lookupGrowthFramework(input?: GrowthFrameworkLookupInput): string {
  const rawQuery = input?.query ?? "";
  const q = rawQuery.trim().toLowerCase();
  const customerType = input?.customerType ?? "both";
  const scope = input?.scope;

  if (!q) {
    return buildOverview(scope);
  }

  const tokens = tokenizeQuery(q);
  const eligibleStages = GROWTH_STAGES.filter((stage) => matchesScope(stage, scope));

  const scored = eligibleStages
    .map((stage) => ({ stage, score: scoreStageMatch(stage, q, tokens, customerType) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    const scopeNote = scope ? ` within scope "${scope}"` : "";
    return `No growth framework match found for "${rawQuery.trim()}"${scopeNote}. Here is the full index:\n${GROWTH_FRAMEWORK_INDEX}`;
  }

  const topMatches = scored.slice(0, 3);
  const sections = topMatches.map(({ stage }) =>
    formatStageMatch(stage, q, customerType, scope),
  );

  if (scored.length > 3) {
    const remainingIds = scored.slice(3).map((m) => `${m.stage.id} (${m.stage.title})`);
    sections.push(
      `Additional matching stages (narrow your query for details): ${remainingIds.join(", ")}.`,
    );
  }

  return sections.join("\n\n");
}

export const LOOKUP_GROWTH_FRAMEWORK_TOOL_NAME = "lookup_growth_framework" as const;

export const LOOKUP_GROWTH_FRAMEWORK_TOOL_DEFINITION: ToolDefinition = {
  type: "function",
  function: {
    name: LOOKUP_GROWTH_FRAMEWORK_TOOL_NAME,
    description:
      "Look up the End-to-End Growth Methodology: 5 pillars with evaluation questions, 4 foundation categories, 16 stages, B2B/B2C strategy playbooks, deliverables, and checklist steps filtered by customer type and evergreen vs. campaign scope.",
    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description:
            "Pillar, foundation category, stage ID/title, or strategy keyword (e.g. 'groundworks', 'core_foundations', 'rc_paid', 'MEDDPICC', 'MMM', 'checkout', 'UU PDP'). Omit for full overview.",
        },
        customerType: {
          type: "string",
          enum: ["b2b", "b2c", "both"],
          description: "Filter checklist items for B2B, B2C, or both (defaults to 'both').",
        },
        scope: {
          type: "string",
          enum: ["evergreen", "campaign"],
          description: "Filter stages and checklist items to evergreen business foundations or campaign execution.",
        },
      },
      additionalProperties: false,
    },
  },
};
