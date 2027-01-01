import { lazy, type ComponentType, type LazyExoticComponent } from "react";

export type LazySectionComponent = LazyExoticComponent<ComponentType>;

export const SECTION_VIEWS: Record<string, LazySectionComponent> = {
  instructions: lazy(() => import("../_sections/instructions.tsx")),
  triggers: lazy(() => import("../_sections/triggers.tsx")),
  skills: lazy(() => import("../_sections/skills.tsx")),
  access: lazy(() => import("../_sections/access.tsx")),
  guardrails: lazy(() => import("../_sections/guardrails.tsx")),
  analytics: lazy(() => import("../_sections/scorecard.tsx")),
  "auto-improve": lazy(() => import("../_sections/quality.tsx")),
  more: lazy(() => import("../_sections/more.tsx")),
};
