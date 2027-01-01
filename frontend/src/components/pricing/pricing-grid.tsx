import { useState } from "react";
import { Badge } from "@/components/ui/badge.tsx";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group.tsx";
import {
  PLAN_IDS,
  PLANS,
  yearlySavingsPercent,
  type BillingInterval,
  type PlanDef,
  type PlanId,
  type PlanLimits,
} from "@/convex/lib/plans.ts";
import PlanCard from "./plan-card.tsx";

export type PlanOverrideItem = {
  slug: string;
  name: string;
  tagline: string;
  monthlyCents: number | null;
  yearlyMonthlyCents: number | null;
  limits: PlanLimits;
  features: string[];
  highlight?: boolean;
};

type Props = {
  currentPlan?: PlanId;
  /** Label for a plan's button. Return undefined to hide nothing and use the default. */
  ctaLabel: (plan: PlanId) => string;
  ctaDisabled?: (plan: PlanId) => boolean;
  onSelect: (plan: PlanId, interval: BillingInterval) => void;
  defaultInterval?: BillingInterval;
  plansOverride?: PlanOverrideItem[];
  currencySymbol?: string;
};

function resolvePlanDef(id: PlanId, plansOverride?: PlanOverrideItem[]): PlanDef {
  const fallback = PLANS[id];
  const override = plansOverride?.find((p) => p.slug === id);
  if (!override) return fallback;
  const hasArtworkFeature = override.features.some((f) => /artwork|image/i.test(f));
  const features =
    id !== "free" && !hasArtworkFeature
      ? [...override.features, "AI Artwork & Visual Generation"]
      : override.features;
  return {
    id,
    name: override.name,
    tagline: override.tagline,
    monthlyCents: override.monthlyCents,
    yearlyMonthlyCents: override.yearlyMonthlyCents,
    limits: {
      agents: override.limits.agents,
      members: override.limits.members,
      messagesPerMonth: override.limits.messagesPerMonth,
      knowledgeDocs: override.limits.knowledgeDocs,
    },
    features,
    highlight: override.highlight ?? fallback.highlight,
  };
}

export default function PricingGrid({
  currentPlan,
  ctaLabel,
  ctaDisabled,
  onSelect,
  defaultInterval = "yearly",
  plansOverride,
  currencySymbol = "$",
}: Props) {
  const [interval, setInterval] = useState<BillingInterval>(defaultInterval);
  const resolvedPlans = PLAN_IDS.map((id) => resolvePlanDef(id, plansOverride));
  const maxSavings = Math.max(...resolvedPlans.map((p) => yearlySavingsPercent(p)));

  return (
    <div className="space-y-8">
      <div className="flex justify-center">
        <ToggleGroup
          type="single"
          value={interval}
          onValueChange={(v) => (v === "monthly" || v === "yearly") && setInterval(v)}
          className="rounded-lg border p-1"
          aria-label="Billing interval"
        >
          <ToggleGroupItem
            value="monthly"
            className="cursor-pointer px-4 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
          >
            Monthly
          </ToggleGroupItem>
          <ToggleGroupItem
            value="yearly"
            className="cursor-pointer gap-2 px-4 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
          >
            Yearly
            {maxSavings > 0 && (
              <Badge variant="secondary" className="text-[10px]">
                Save {maxSavings}%
              </Badge>
            )}
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      <div className="grid gap-5 pt-2 sm:grid-cols-2 xl:grid-cols-4">
        {resolvedPlans.map((plan) => (
          <PlanCard
            key={plan.id}
            plan={plan}
            interval={interval}
            current={currentPlan === plan.id}
            currencySymbol={currencySymbol}
            ctaLabel={ctaLabel(plan.id)}
            ctaDisabled={ctaDisabled?.(plan.id)}
            onSelect={() => onSelect(plan.id, interval)}
          />
        ))}
      </div>
    </div>
  );
}
