import {
  BarChart3,
  BookOpen,
  Cable,
  MessageSquare,
  Settings,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { AgentBuilderMode } from "@/views/workspace/_lib/use-right-pane.ts";

export type AgentBuilderTier = "simple" | "pro";

export type AgentSection = {
  slug: string;
  label: string;
  simpleLabel?: string;
  icon: LucideIcon;
  description: string;
  simpleDescription?: string;
  tier: AgentBuilderTier;
  badge?: "Soon";
};

export type AgentNavGroup = {
  label: string;
  items: AgentSection[];
};

export const AGENT_NAV: AgentNavGroup[] = [
  {
    label: "Job Definition",
    items: [
      {
        slug: "instructions",
        label: "Role & Outcome",
        simpleLabel: "Role & Outcome",
        icon: BookOpen,
        description: "Role title, outcome target, and core instructions.",
        simpleDescription: "Role title, outcome target, and core instructions.",
        tier: "simple",
      },
      {
        slug: "triggers",
        label: "When It Starts",
        icon: Zap,
        description: "Events and hand-offs that start this agent.",
        tier: "pro",
      },
      {
        slug: "skills",
        label: "Skills",
        icon: Sparkles,
        description: "Reusable abilities you can attach to this agent.",
        tier: "pro",
      },
      {
        slug: "access",
        label: "Access",
        simpleLabel: "Access",
        icon: Cable,
        description: "Connected apps, chat channels, and reference files this agent can use.",
        simpleDescription: "Connected apps, chat channels, and reference files this agent can use.",
        tier: "simple",
      },
      {
        slug: "guardrails",
        label: "Rules & Handoffs",
        simpleLabel: "Rules & Handoffs",
        icon: ShieldCheck,
        description: "Company rules, safety limits, what it can do alone, and when to ask a human.",
        simpleDescription: "Company rules, safety limits, what it can do alone, and when to ask a human.",
        tier: "simple",
      },
    ],
  },
  {
    label: "Oversight",
    items: [
      {
        slug: "analytics",
        label: "Scorecard & Activity",
        icon: BarChart3,
        description: "Results, usage, cost, and action history.",
        tier: "pro",
      },
      {
        slug: "auto-improve",
        label: "Quality & Auto-Improve",
        icon: TrendingUp,
        description: "Accuracy checks, automatic fixes, and full change log.",
        tier: "pro",
      },
    ],
  },
  {
    label: "Settings",
    items: [
      {
        slug: "more",
        label: "Agent Settings",
        icon: Settings,
        description: "Manager, advanced tone, details, AI model, status, starter prompts, and run limits.",
        tier: "pro",
      },
    ],
  },
];

export const LEGACY_SECTION_REDIRECTS: Record<string, { slug: string; defaultTab?: string }> = {
  personality: { slug: "more", defaultTab: "tone" },
  integrations: { slug: "access", defaultTab: "apps" },
  channels: { slug: "access", defaultTab: "channels" },
  files: { slug: "access", defaultTab: "files" },
  rules: { slug: "guardrails" },
  scorecard: { slug: "analytics", defaultTab: "overview" },
  history: { slug: "analytics", defaultTab: "activity" },
  evaluate: { slug: "auto-improve", defaultTab: "checks" },
  issues: { slug: "auto-improve", defaultTab: "log" },
  settings: { slug: "more" },
};

export const SUPPORT_ITEM = { label: "Help & Support", icon: MessageSquare };

export const DEFAULT_SECTION = "instructions";

export function findSection(slug: string | undefined): AgentSection | null {
  for (const group of AGENT_NAV) {
    const match = group.items.find((i) => i.slug === slug);
    if (match) return match;
  }
  return null;
}

export function getVisibleAgentNav(_mode?: AgentBuilderMode): AgentNavGroup[] {
  return AGENT_NAV;
}

export function getSectionDisplay(
  section: AgentSection,
  _mode?: AgentBuilderMode,
): { label: string; description: string } {
  return {
    label: section.label,
    description: section.description,
  };
}
