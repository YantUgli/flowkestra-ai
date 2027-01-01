export function buildCampaignPlanningPrompt({
  name,
  slug,
  goal,
  offerSummary,
  mode = "initial",
}: {
  name?: string;
  slug?: string;
  goal?: string;
  offerSummary?: string;
  mode?: "initial" | "refine";
}): string {
  const cleanName = name?.trim();
  const hasRealName = Boolean(cleanName && cleanName.toLowerCase() !== "untitled campaign");
  const details: string[] = [];
  if (hasRealName) details.push(`Campaign: ${cleanName}`);
  if (slug && hasRealName) details.push(`UTM tag: utm_campaign=${slug}`);
  if (goal?.trim()) details.push(`Goal: ${goal.trim()}`);
  if (offerSummary?.trim()) details.push(`Offer / hook: ${offerSummary.trim()}`);

  const header =
    mode === "refine"
      ? `Let's refine the campaign plan${hasRealName ? ` for "${cleanName}"` : ""}.`
      : `Help me plan this new campaign${hasRealName ? `: "${cleanName}"` : ""}.`;

  return [
    header,
    details.length > 0 ? details.join("\n") : null,
    "",
    "Start by confirming who we're targeting, the main channel, and which deliverables we should include — one simple question at a time with quick choices.",
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}
