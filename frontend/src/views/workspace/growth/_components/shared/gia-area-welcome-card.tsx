import { useState } from "react";
import { useMutation } from "convex/react";
import { Pencil, Plug, Sparkles, X } from "lucide-react";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  AREA_FIRST_VISIT_GUIDES,
  type CustomizableAreaKey,
} from "@/convex/lib/room_first_visit_guides.ts";
import AgentAvatar from "@/components/agent-avatar.tsx";

/**
 * Calm, once-only first-visit greeting from GIA rendered natively inside the chat feed.
 * - `mode="populated"` (default after Guided Setup): brief 2-line Room Customizer — no demo-data pitch!
 * - `mode="empty"` (after clearing sample data or on secondary studios): explains how data arrives and offers 1-click sample data.
 */
export function GiaAreaWelcomeCard({
  workspaceId,
  companyName,
  area,
  areaLabel,
  mode = "empty",
  hasSampleData = false,
  isViewer = false,
  onSendPrompt,
}: {
  workspaceId: Id<"workspaces">;
  companyName: string;
  area: CustomizableAreaKey;
  areaLabel: string;
  mode?: "populated" | "empty";
  hasSampleData?: boolean;
  isViewer?: boolean;
  onSendPrompt: (prompt: string) => void;
}) {
  const markDismissed = useMutation(api.workspaces.markAreaGuideDismissed);
  const [hiddenLocally, setHiddenLocally] = useState(false);

  if (hiddenLocally) return null;

  const guide = AREA_FIRST_VISIT_GUIDES[area];
  const displayCompany = companyName.trim() || "your business";
  const cleanSampleSummary = guide.sampleSummary.replace(/\s+tailored to your business$/i, "");

  const dismiss = () => {
    setHiddenLocally(true);
    void markDismissed({ workspaceId, areaKey: area }).catch(() => {});
  };

  const triggerPrompt = (prompt: string) => {
    dismiss();
    onSendPrompt(prompt);
  };

  const samplePrompt = `Please load tailored sample data for ${displayCompany} in ${areaLabel} so I can try it out, and let me know how I can clear it later.`;
  const customizePrompt = guide.canCustomizeStages
    ? `I'd like to customize "${areaLabel}" and its Pipeline stages so they match how ${displayCompany} works. Suggest 2–3 tailored options based on our business or ask what we call them.`
    : `I'd like to rename the "${areaLabel}" tab to match how ${displayCompany} talks about it. Suggest 3 plain-English options based on our business or ask what we prefer.`;

  return (
    <div className="group space-y-1.5" data-testid="gia-area-welcome">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <AgentAvatar name="GIA" color="indigo" isGia size="sm" />
          <p className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-foreground">
            <span className="truncate">GIA</span>
            <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium leading-none text-muted-foreground">
              AI
            </span>
            <span className="truncate text-[10px] font-normal text-muted-foreground/70">
              {areaLabel}
            </span>
          </p>
        </div>
        <button
          type="button"
          aria-label={`Dismiss ${areaLabel} welcome`}
          title="Dismiss welcome"
          onClick={dismiss}
          className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground/70 transition hover:bg-foreground/5 hover:text-foreground"
        >
          <X className="size-3.5" />
        </button>
      </div>

      <div className="min-w-0 space-y-2.5 pl-7">
        {mode === "populated" ? (
          <div className="space-y-1.5 text-sm leading-relaxed text-foreground">
            <p>
              Welcome to <strong className="font-semibold">{areaLabel}</strong>!{" "}
              {hasSampleData
                ? `Sample data for ${displayCompany} is ready to explore (clear it anytime in 1 click from the top bar or Company Defaults).`
                : guide.howPopulated}
            </p>
            <p className="text-xs text-muted-foreground">
              {guide.canRenameTab
                ? guide.canCustomizeStages
                  ? "Want to rename this tab, tailor your Pipeline stages, or connect real leads?"
                  : "Want to rename this tab to fit your team or connect real data?"
                : "Whenever you're ready, I can help connect your real data here."}
            </p>
          </div>
        ) : (
          <div className="space-y-2 text-sm leading-relaxed text-foreground">
            <p>
              {guide.whyEmpty} {guide.howPopulated}
            </p>
            <p>
              Want me to load{" "}
              <strong className="font-semibold">{cleanSampleSummary}</strong> for{" "}
              <strong className="font-semibold">{displayCompany}</strong>? You can clear
              sample data anytime in 1 click
              {guide.canRenameTab
                ? guide.canCustomizeStages
                  ? " — or customize this tab and its stages to match how your team works."
                  : " — or rename this tab to match what your team calls it."
                : "."}
            </p>
          </div>
        )}

        <div className="space-y-1.5 rounded-lg border border-border/70 bg-background/70 p-2">
          <p className="px-1 text-[10px] font-semibold tracking-wider uppercase text-muted-foreground">
            {mode === "populated" ? "Customize This Room" : "Quick Start"}
          </p>
          <div className="flex flex-col gap-1.5">
            {mode === "empty" && !isViewer && (
              <button
                type="button"
                onClick={() => triggerPrompt(samplePrompt)}
                className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-primary/45 bg-primary/10 px-2.5 py-2 text-left text-xs font-medium text-foreground transition hover:bg-primary/15"
              >
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  <Sparkles className="size-3.5 shrink-0 text-primary" />
                  <span className="leading-snug">Try sample data</span>
                </span>
                <span className="shrink-0 rounded bg-primary/20 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                  Recommended
                </span>
              </button>
            )}
            {!isViewer && guide.canRenameTab && (
              <button
                type="button"
                onClick={() => triggerPrompt(customizePrompt)}
                className={
                  mode === "populated"
                    ? "flex w-full cursor-pointer items-center gap-2 rounded-md border border-primary/45 bg-primary/10 px-2.5 py-2 text-left text-xs font-medium text-foreground transition hover:bg-primary/15"
                    : "flex w-full cursor-pointer items-center gap-2 rounded-md border border-border bg-card px-2.5 py-2 text-left text-xs text-foreground transition hover:border-primary/40 hover:bg-muted/60"
                }
              >
                <Pencil className="size-3.5 shrink-0 text-primary" />
                <span className="min-w-0 flex-1">
                  {guide.canCustomizeStages ? "Customize tab & stages" : "Rename this tab"}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => triggerPrompt(guide.connectPrompt)}
              className="flex w-full cursor-pointer items-center gap-2 rounded-md border border-border bg-card px-2.5 py-2 text-left text-xs text-foreground transition hover:border-primary/40 hover:bg-muted/60"
            >
              <Plug className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">Connect real data</span>
            </button>
            <button
              type="button"
              onClick={dismiss}
              className="w-full cursor-pointer rounded-md border border-dashed border-border px-2.5 py-1.5 text-left text-[11px] text-muted-foreground transition hover:border-primary/40 hover:text-foreground"
            >
              {mode === "populated" ? "Got it" : "Keep it empty for now"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
