// Plan catalog. Shared by the backend (limit checks) and the frontend (pricing, billing pages).
// Prices are integer cents per month. `null` limits mean unlimited.

export const PLAN_IDS = ["free", "pro", "team", "enterprise"] as const;
export type PlanId = (typeof PLAN_IDS)[number];

export type PlanLimits = {
  agents: number | null;
  members: number | null;
  messagesPerMonth: number | null;
  knowledgeDocs: number | null;
};
export type LimitKey = keyof PlanLimits;

export type PlanDef = {
  id: PlanId;
  name: string;
  tagline: string;
  /** Per month when billed monthly. null = custom pricing. */
  monthlyCents: number | null;
  /** Per month when billed yearly. null = custom pricing. */
  yearlyMonthlyCents: number | null;
  limits: PlanLimits;
  features: string[];
  highlight?: boolean;
};

export type BillingInterval = "monthly" | "yearly";

export const PLANS: Record<PlanId, PlanDef> = {
  free: {
    id: "free",
    name: "Free",
    tagline: "Try the platform with a small crew.",
    monthlyCents: 0,
    yearlyMonthlyCents: 0,
    limits: { agents: 5, members: 2, messagesPerMonth: 100, knowledgeDocs: 5 },
    features: ["Project Suites & Meeting Room", "Web search tool", "Playbooks, SOPs & Rules", "Community support"],
  },
  pro: {
    id: "pro",
    name: "Pro",
    tagline: "For founders and small teams putting agents to work.",
    monthlyCents: 2900,
    yearlyMonthlyCents: 2300,
    limits: { agents: 15, members: 3, messagesPerMonth: 2000, knowledgeDocs: 25 },
    features: [
      "Everything in Free",
      "Pro model for agents",
      "AI Artwork & Visual Generation",
      "Agent memory",
      "Email support",
    ],
    highlight: true,
  },
  team: {
    id: "team",
    name: "Team",
    tagline: "For departments running agents every day.",
    monthlyCents: 9900,
    yearlyMonthlyCents: 7900,
    limits: { agents: 50, members: 15, messagesPerMonth: 15000, knowledgeDocs: 60 },
    features: ["Everything in Pro", "Admin roles", "Priority support", "Usage reporting"],
  },
  enterprise: {
    id: "enterprise",
    name: "Enterprise",
    tagline: "Custom volume, security review and onboarding.",
    monthlyCents: null,
    yearlyMonthlyCents: null,
    limits: { agents: null, members: null, messagesPerMonth: null, knowledgeDocs: 100 },
    features: ["Everything in Team", "Unlimited agents and seats", "Security review", "Dedicated success manager"],
  },
};

export const LIMIT_LABELS: Record<LimitKey, { singular: string; plural: string }> = {
  agents: { singular: "agent", plural: "agents" },
  members: { singular: "team member", plural: "team members" },
  messagesPerMonth: { singular: "AI reply per month", plural: "AI replies per month" },
  knowledgeDocs: { singular: "knowledge document", plural: "knowledge documents" },
};

export function isPlanId(value: string): value is PlanId {
  return (PLAN_IDS as readonly string[]).includes(value);
}

/** AI Artwork & Visual Generation is included on Pro, Team, and Enterprise plans. */
export function canGenerateArtwork(plan: PlanId): boolean {
  return plan !== "free";
}

export function priceFor(plan: PlanDef, interval: BillingInterval): number | null {
  return interval === "yearly" ? plan.yearlyMonthlyCents : plan.monthlyCents;
}

/** Whole-number percent saved by paying yearly, or 0 when the plan has no yearly discount. */
export function yearlySavingsPercent(plan: PlanDef): number {
  if (!plan.monthlyCents || plan.yearlyMonthlyCents === null) return 0;
  return Math.round((1 - plan.yearlyMonthlyCents / plan.monthlyCents) * 100);
}

export function limitMessage(plan: PlanId, key: LimitKey): string {
  const limit = PLANS[plan].limits[key];
  const label = limit === 1 ? LIMIT_LABELS[key].singular : LIMIT_LABELS[key].plural;
  return `The ${PLANS[plan].name} plan includes up to ${limit} ${label}. Upgrade your plan to add more.`;
}

export type CapabilityTier = "lite" | "pro" | "image" | "voice";

export const CAPABILITY_CREDIT_COST: Record<CapabilityTier, number> = {
  lite: 1,
  pro: 3,
  image: 5,
  voice: 2,
};

/** Monthly Pro-model run cap per plan before trust-first auto-fallback to Lite. */
export const MONTHLY_PRO_RUN_CAP: Record<PlanId, number | null> = {
  free: 20,
  pro: 250,
  team: 1500,
  enterprise: null,
};

/** Estimates inference cost in micro-USD (1,000,000 micros = $1.00) for margin telemetry. */
export function estimateAiCostMicros(
  tier: CapabilityTier,
  inputTokens: number,
  outputTokens: number,
): number {
  if (tier === "image") return 40_000; // ~$0.04 per generated graphic
  if (tier === "voice") return 15_000;
  // Lite ~$0.15/1M in, $0.60/1M out; Pro ~$2.50/1M in, $10.00/1M out
  const inRate = tier === "pro" ? 2.5 : 0.15;
  const outRate = tier === "pro" ? 10.0 : 0.6;
  return Math.max(
    1,
    Math.round(inputTokens * inRate + outputTokens * outRate),
  );
}
