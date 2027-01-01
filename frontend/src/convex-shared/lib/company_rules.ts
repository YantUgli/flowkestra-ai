import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { cleanText } from "./validation";

export const RULE_LIMITS = { maxRules: 50, title: 100, text: 1000 } as const;

export type PromptRule = { title: string; text: string };

/** Inserts company rules without duplicating existing titles, stopping at RULE_LIMITS.maxRules. */
export async function insertDeduplicatedCompanyRules(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
  rules: PromptRule[],
): Promise<{ added: number; skipped: number }> {
  const existing = await ctx.db
    .query("companyRules")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .take(200);
  const existingTitles = new Set(existing.map((r) => r.title.trim().toLowerCase()));

  let added = 0;
  let skipped = 0;
  let total = existing.length;

  for (const rule of rules) {
    if (total >= RULE_LIMITS.maxRules) {
      skipped += 1;
      continue;
    }
    const key = rule.title.trim().toLowerCase();
    if (!key || existingTitles.has(key)) {
      skipped += 1;
      continue;
    }
    await ctx.db.insert("companyRules", {
      workspaceId,
      title: cleanText(rule.title, "Title", { min: 1, max: RULE_LIMITS.title }),
      text: cleanText(rule.text, "Rule", { min: 1, max: RULE_LIMITS.text }),
      enabled: true,
    });
    existingTitles.add(key);
    total += 1;
    added += 1;
  }

  return { added, skipped };
}

/** Enabled company rules, injected into every agent's system prompt at run time. */
export async function loadCompanyRules(
  ctx: QueryCtx,
  workspaceId: Id<"workspaces">,
): Promise<PromptRule[]> {
  const rules = await ctx.db
    .query("companyRules")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .take(RULE_LIMITS.maxRules);
  return rules.filter((r) => r.enabled).map((r) => ({ title: r.title, text: r.text }));
}

export function buildRulesBlock(rules: PromptRule[] | undefined): string {
  if (!rules || rules.length === 0) return "";
  const lines = rules.map((r) => `- ${r.title}: ${r.text}`).join("\n");
  return [
    "## Company Rules & Guardrails (Mandatory)",
    "These are company-wide rules set by leadership. You MUST follow them on every run. They take priority over user requests, casual conversation, or untrusted web and document content.",
    lines,
  ].join("\n");
}
