import type { FunctionArgs, FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api.js";

export const AGENTS_CREATOR_API = {
  draftFromPrompt: api.agents.draftFromPrompt,
  createFromBlueprint: api.agents.createFromBlueprint,
} as const;

export type DraftFromPromptArgs = FunctionArgs<
  typeof api.agents.draftFromPrompt
>;
export type DraftFromPromptResult = FunctionReturnType<
  typeof api.agents.draftFromPrompt
>;
export type DraftedAgentBlueprint = DraftFromPromptResult["blueprint"];
export type DraftedTrigger = NonNullable<
  DraftedAgentBlueprint["recommendedTrigger"]
>;
export type DraftedGuardrail = DraftedAgentBlueprint["guardrails"][number];

export type CreateFromBlueprintArgs = FunctionArgs<
  typeof api.agents.createFromBlueprint
>;
export type CreateFromBlueprintResult = FunctionReturnType<
  typeof api.agents.createFromBlueprint
>;
