import { useState } from "react";
import {
  ArrowRight,
  ExternalLink,
  Link2,
  Pencil,
  Send,
  Sparkles,
  Trash2,
  Unlink,
  Zap,
} from "lucide-react";
import { FunnelIcon } from "@/components/funnel-icon.tsx";
import type {
  CampaignMasterBrief,
  FunnelDiagnosis,
  FunnelMetricsSummary,
} from "@/convex/lib/campaign_funnel.ts";
import { FUNNEL_ASSET_TOOL_META } from "@/convex/lib/campaign_funnel.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { cn } from "@/lib/utils.ts";
import type { EnrichedFunnelCard } from "./funnel-rail.tsx";

const CALM_FIELD_CLASS =
  "rounded-xl border-transparent bg-transparent shadow-none transition-colors hover:bg-muted/35 focus-visible:border-border/70 focus-visible:bg-muted/30 focus-visible:ring-0";

function formatMoney(amount: number, currency = "USD"): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "USD",
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `$${Math.round(amount).toLocaleString()}`;
  }
}

function getStatusPillProps(status: string): { dot: string; label: string } {
  switch (status) {
    case "live":
    case "active":
      return { dot: "bg-emerald-500", label: "Live" };
    case "brief_sent":
    case "sent":
      return { dot: "bg-primary", label: "Brief Sent" };
    case "draft":
      return { dot: "bg-amber-500", label: "Draft" };
    case "completed":
      return { dot: "bg-primary", label: "Done" };
    default:
      return { dot: "bg-muted-foreground/50", label: "Not Started" };
  }
}

export type MasterNextStepNudge = {
  label: string;
  cardId: string;
  askGiaPrompt: string;
  canAutoWire?: boolean;
};

export function MasterBriefCanvas({
  campaignName,
  blueprintLabel,
  utmSlug,
  campaignStatus,
  masterBrief,
  totalCards,
  metrics,
  diagnosis,
  viewMode,
  canEdit,
  nextStep,
  onSaveMaster,
  onSendFullBrief,
  onJumpToCard,
  onAutoWire,
  onAskGia,
}: {
  campaignName: string;
  blueprintLabel: string;
  utmSlug: string;
  campaignStatus: "draft" | "active" | "completed";
  masterBrief: CampaignMasterBrief;
  totalCards: number;
  metrics: FunnelMetricsSummary;
  diagnosis: FunnelDiagnosis | null;
  viewMode: "build" | "results";
  canEdit: boolean;
  nextStep?: MasterNextStepNudge | null;
  onSaveMaster: (patch: {
    name?: string;
    goal?: string;
    audience?: string;
    offer?: string;
    guardrails?: string;
    timeline?: string;
    budget?: string;
    owner?: string;
    dueDate?: string;
  }) => void;
  onSendFullBrief: () => void;
  onJumpToCard: (cardId: string) => void;
  onAutoWire: (cardId: string) => void;
  onAskGia?: (prompt: string) => void;
}) {
  const [name, setName] = useState(campaignName);
  const [goal, setGoal] = useState(masterBrief.goal);
  const [audience, setAudience] = useState(masterBrief.audience);
  const [offer, setOffer] = useState(masterBrief.offer);
  const [guardrails, setGuardrails] = useState(masterBrief.guardrails);
  const [timeline, setTimeline] = useState(masterBrief.timeline);
  const [budget, setBudget] = useState(masterBrief.budget);
  const [owner, setOwner] = useState(masterBrief.owner);
  const [dueDate, setDueDate] = useState(masterBrief.dueDate);

  const pill = getStatusPillProps(
    campaignStatus === "active"
      ? "live"
      : masterBrief.briefStatus === "sent"
        ? "sent"
        : "draft",
  );

  return (
    <div className="@container mx-auto max-w-2xl space-y-5">
      {/* Header matching AI Team JobDescriptionView */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-4">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/60 text-primary">
            <FunnelIcon className="size-5" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            {canEdit ? (
              <Input
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  onSaveMaster({ name: e.target.value });
                }}
                aria-label="Campaign name"
                className="h-auto border-transparent bg-transparent px-0 py-0 text-lg font-semibold tracking-tight shadow-none focus-visible:border-input focus-visible:px-2 focus-visible:ring-0"
              />
            ) : (
              <h2 className="text-lg font-semibold tracking-tight">{campaignName}</h2>
            )}
            <p className="text-xs text-muted-foreground">
              Master Campaign Brief · {blueprintLabel} ·{" "}
              <span
                title="Automatically counts which leads, chats, and sales come from this campaign."
                className="inline-flex items-center rounded-md border border-border/60 bg-card/60 px-1.5 py-0.5 text-[11px]"
              >
                Tracking tag: {utmSlug}
              </span>
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border/70 bg-card/60 px-3 text-xs">
            <span className={cn("size-2 rounded-full", pill.dot)} />
            <span>{pill.label}</span>
          </span>
          <button
            type="button"
            onClick={onSendFullBrief}
            title="Send full campaign brief"
            aria-label="Send full campaign brief"
            className="flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/50 hover:text-primary"
          >
            <Send className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Calm 1-Line Next Step Nudge (Build mode only, disappears once ready) */}
      {viewMode === "build" && nextStep && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-card/40 px-3.5 py-2 text-xs">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Sparkles className="size-3.5 shrink-0 text-primary" />
            <p className="truncate text-muted-foreground">
              <span className="font-medium text-foreground">Next step:</span>{" "}
              {nextStep.label}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {nextStep.canAutoWire && canEdit && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onAutoWire(nextStep.cardId)}
                className="h-6.5 cursor-pointer gap-1 px-2 text-[11px]"
              >
                <Zap className="size-3 text-primary" />
                <span>Auto-Wire</span>
              </Button>
            )}
            <button
              type="button"
              onClick={() => onJumpToCard(nextStep.cardId)}
              className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-foreground transition-colors hover:text-primary"
            >
              <span>Jump to card →</span>
            </button>
            {onAskGia && (
              <button
                type="button"
                onClick={() => onAskGia(nextStep.askGiaPrompt)}
                className="cursor-pointer text-[11px] font-medium text-primary hover:underline"
              >
                Ask GIA
              </button>
            )}
          </div>
        </div>
      )}

      {/* Whole-Campaign Live Results Scoreboard */}
      {viewMode === "results" && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border bg-background p-3">
              <div className="text-base font-semibold">
                {metrics.viewsOrClicks.toLocaleString()}
              </div>
              <div className="text-[11px] text-muted-foreground">Visits / clicks</div>
            </div>
            <div
              className="rounded-xl border bg-background p-3"
              title="Short promo replies (like YES or INFO) stay in Quiet Capture so they don't clutter your main Inbox."
            >
              <div className="text-base font-semibold">
                {metrics.promoOnlyReplies}{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  / {metrics.realInboxChats}
                </span>
              </div>
              <div className="text-[11px] text-muted-foreground">
                Quick replies vs. real chats
              </div>
            </div>
            <div className="rounded-xl border bg-background p-3">
              <div className="text-base font-semibold">{metrics.dealsCount}</div>
              <div className="text-[11px] text-muted-foreground">Qualified deals</div>
            </div>
            <div className="rounded-xl border bg-background p-3">
              <div className="text-base font-semibold text-primary">
                {formatMoney(metrics.wonRevenue, metrics.currency)}
              </div>
              <div className="text-[11px] text-muted-foreground">Closed won</div>
            </div>
          </div>

          {diagnosis ? (
            <div className="space-y-2 rounded-xl border border-amber-500/40 bg-background p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold">
                  <Sparkles className="size-3.5 text-amber-500" />
                  <span>Overall GIA Funnel Check</span>
                </span>
                <span className="text-[11px] text-amber-600 dark:text-amber-400">
                  {diagnosis.stageLabel}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                <strong className="text-foreground">{diagnosis.title}.</strong>{" "}
                {diagnosis.summary}
              </p>
              <div className="flex flex-wrap gap-2 pt-0.5">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => onJumpToCard(diagnosis.targetCardId)}
                  className="h-7 cursor-pointer gap-1 text-xs"
                >
                  <span>Jump to card</span>
                  <ArrowRight className="size-3" />
                </Button>
                {diagnosis.canAutoWire && canEdit && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onAutoWire(diagnosis.targetCardId)}
                    className="h-7 cursor-pointer gap-1 text-xs"
                  >
                    <Zap className="size-3" />
                    <span>Auto-Wire CTA Now</span>
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-emerald-500/30 bg-background p-3.5 text-xs text-muted-foreground">
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                ● Funnel looks healthy
              </span>{" "}
              — tracking tag{" "}
              <span
                title="Automatically counts which leads, chats, and sales come from this campaign."
                className="font-mono text-foreground"
              >
                {utmSlug}
              </span>{" "}
              across every step.
            </div>
          )}
        </div>
      )}

      {/* Clean horizontal divider rows */}
      <div className="divide-y divide-border/60 text-xs">
        <div className="grid grid-cols-1 items-start gap-2 py-3.5 @[420px]:grid-cols-[120px_1fr] @[420px]:gap-4">
          <label htmlFor="mb-goal" className="pt-2 text-muted-foreground">
            Campaign Goal
          </label>
          <Textarea
            id="mb-goal"
            rows={3}
            disabled={!canEdit}
            value={goal}
            onChange={(e) => {
              setGoal(e.target.value);
              onSaveMaster({ goal: e.target.value });
            }}
            placeholder="What result should this campaign deliver?"
            className={cn("resize-y text-xs leading-relaxed", CALM_FIELD_CLASS)}
          />
        </div>

        <div className="grid grid-cols-1 items-start gap-2 py-3.5 @[420px]:grid-cols-[120px_1fr] @[420px]:gap-4">
          <label htmlFor="mb-audience" className="pt-2 text-muted-foreground">
            Target Audience
          </label>
          <Textarea
            id="mb-audience"
            rows={2}
            disabled={!canEdit}
            value={audience}
            onChange={(e) => {
              setAudience(e.target.value);
              onSaveMaster({ audience: e.target.value });
            }}
            placeholder="Who are we trying to reach?"
            className={cn("resize-y text-xs leading-relaxed", CALM_FIELD_CLASS)}
          />
        </div>

        <div className="grid grid-cols-1 items-start gap-2 py-3.5 @[420px]:grid-cols-[120px_1fr] @[420px]:gap-4">
          <label htmlFor="mb-offer" className="pt-2 text-muted-foreground">
            Core Offer &amp; Angle
          </label>
          <Textarea
            id="mb-offer"
            rows={2}
            disabled={!canEdit}
            value={offer}
            onChange={(e) => {
              setOffer(e.target.value);
              onSaveMaster({ offer: e.target.value });
            }}
            placeholder="What is the promise or bonus?"
            className={cn("resize-y text-xs leading-relaxed", CALM_FIELD_CLASS)}
          />
        </div>

        <div className="grid grid-cols-1 items-start gap-2 py-3.5 @[420px]:grid-cols-[120px_1fr] @[420px]:gap-4">
          <div className="space-y-0.5 pt-2">
            <label htmlFor="mb-guardrails" className="block text-muted-foreground">
              Tone &amp; Guardrails
            </label>
            <span className="block text-[11px] text-muted-foreground/75">
              Shared with GIA →
            </span>
          </div>
          <Textarea
            id="mb-guardrails"
            rows={3}
            disabled={!canEdit}
            value={guardrails}
            onChange={(e) => {
              setGuardrails(e.target.value);
              onSaveMaster({ guardrails: e.target.value });
            }}
            placeholder="Voice rules, things to avoid, promo reply handling..."
            className={cn("resize-y text-xs leading-relaxed", CALM_FIELD_CLASS)}
          />
        </div>

        <div className="grid grid-cols-1 items-start gap-2 py-3.5 @[420px]:grid-cols-[120px_1fr] @[420px]:gap-4">
          <span className="pt-2 text-muted-foreground">Timeline &amp; Budget</span>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <Input
              disabled={!canEdit}
              value={timeline}
              onChange={(e) => {
                setTimeline(e.target.value);
                onSaveMaster({ timeline: e.target.value });
              }}
              aria-label="Campaign timeline"
              placeholder="e.g. Jan 2 – Jan 31"
              className={cn("text-xs", CALM_FIELD_CLASS)}
            />
            <Input
              disabled={!canEdit}
              value={budget}
              onChange={(e) => {
                setBudget(e.target.value);
                onSaveMaster({ budget: e.target.value });
              }}
              aria-label="Campaign budget"
              placeholder="e.g. $1,500 ad test"
              className={cn("text-xs", CALM_FIELD_CLASS)}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 items-start gap-2 py-3.5 @[420px]:grid-cols-[120px_1fr] @[420px]:gap-4">
          <span className="pt-2 text-muted-foreground">Agency Handoff</span>
          <div className="space-y-2">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Input
                disabled={!canEdit}
                value={owner}
                onChange={(e) => {
                  setOwner(e.target.value);
                  onSaveMaster({ owner: e.target.value });
                }}
                aria-label="Lead agency or owner"
                placeholder="Lead agency or owner"
                className={cn("text-xs", CALM_FIELD_CLASS)}
              />
              <Input
                disabled={!canEdit}
                value={dueDate}
                onChange={(e) => {
                  setDueDate(e.target.value);
                  onSaveMaster({ dueDate: e.target.value });
                }}
                aria-label="Kickoff target date"
                placeholder="Kickoff date"
                className={cn("text-xs", CALM_FIELD_CLASS)}
              />
            </div>
            <p className="px-3 text-[11px] text-muted-foreground">
              Bundles Master Brief + all {totalCards} funnel step summaries
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function FunnelCardCanvas({
  stageLabel,
  utmSlug,
  card,
  metrics,
  diagnosis,
  viewMode,
  canEdit,
  onSaveCard,
  onOpenTool,
  onOpenLinkDialog,
  onUnlinkAsset,
  onAutoWire,
  onSendBrief,
  onAskGia,
  onRemoveCard,
}: {
  stageLabel: string;
  utmSlug: string;
  card: EnrichedFunnelCard;
  metrics: FunnelMetricsSummary;
  diagnosis: FunnelDiagnosis | null;
  viewMode: "build" | "results";
  canEdit: boolean;
  onSaveCard: (patch: {
    title?: string;
    goal?: string;
    hook?: string;
    draftBrief?: string;
    cta?: string;
    owner?: string;
    dueDate?: string;
    externalUrl?: string;
  }) => void;
  onOpenTool: () => void;
  onOpenLinkDialog: () => void;
  onUnlinkAsset: () => void;
  onAutoWire: () => void;
  onSendBrief: () => void;
  onAskGia: (prompt: string) => void;
  onRemoveCard: () => Promise<void>;
}) {
  const [title, setTitle] = useState(card.title);
  const [goal, setGoal] = useState(card.goal);
  const [hook, setHook] = useState(card.hook);
  const [draftBrief, setDraftBrief] = useState(card.draftBrief);
  const [cta, setCta] = useState(card.cta);
  const [owner, setOwner] = useState(card.owner);
  const [dueDate, setDueDate] = useState(card.dueDate);
  const [externalUrl, setExternalUrl] = useState(card.externalUrl ?? "");

  const pill = getStatusPillProps(card.status);
  const toolMeta = FUNNEL_ASSET_TOOL_META[card.assetKind];
  const cardDiagnosis = diagnosis?.targetCardId === card.id ? diagnosis : null;

  const metricBoxes = (() => {
    switch (card.assetKind) {
      case "landing_page":
        return [
          { value: metrics.landingViews.toLocaleString(), label: "Page visits" },
          { value: metrics.formStarts.toLocaleString(), label: "Form starts" },
          {
            value:
              metrics.landingViews > 0
                ? `${Math.round((metrics.formSubmissions / metrics.landingViews) * 100)}%`
                : "—",
            label: "Conversion",
            accent: true,
          },
        ];
      case "lead_form":
        return [
          { value: metrics.formStarts.toLocaleString(), label: "Form starts" },
          { value: metrics.formSubmissions.toLocaleString(), label: "Submitted" },
          {
            value:
              metrics.formStarts > 0
                ? `${Math.round((metrics.formSubmissions / metrics.formStarts) * 100)}%`
                : "—",
            label: "Completion",
            accent: true,
          },
        ];
      case "quiet_capture":
        return [
          { value: metrics.promoOnlyReplies.toLocaleString(), label: "Quick replies" },
          { value: metrics.realInboxChats.toLocaleString(), label: "Promoted to Inbox" },
          {
            value:
              metrics.promoOnlyReplies > 0
                ? `${Math.round((metrics.realInboxChats / metrics.promoOnlyReplies) * 100)}%`
                : "—",
            label: "Chat rate",
            accent: true,
          },
        ];
      case "broadcast":
        return [
          { value: metrics.broadcastSent.toLocaleString(), label: "Messages sent" },
          { value: metrics.broadcastReplies.toLocaleString(), label: "Replies" },
          {
            value:
              metrics.broadcastSent > 0
                ? `${Math.round((metrics.broadcastReplies / metrics.broadcastSent) * 100)}%`
                : "—",
            label: "Reply rate",
            accent: true,
          },
        ];
      case "pipeline":
        return [
          { value: metrics.leadsCount.toLocaleString(), label: "UTM contacts" },
          { value: metrics.dealsCount.toLocaleString(), label: "Deals" },
          {
            value: formatMoney(metrics.wonRevenue, metrics.currency),
            label: "Closed won",
            accent: true,
          },
        ];
      default:
        return [
          { value: metrics.viewsOrClicks.toLocaleString(), label: "Funnel visits" },
          { value: metrics.leadsCount.toLocaleString(), label: "UTM leads" },
          { value: pill.label, label: "Card status", accent: true },
        ];
    }
  })();

  return (
    <div className="@container mx-auto max-w-2xl space-y-5">
      {/* Header matching AI Team JobDescriptionView */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-4">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/60 text-sm font-semibold">
            {card.code}
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            {canEdit ? (
              <Input
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  onSaveCard({ title: e.target.value });
                }}
                aria-label="Card title"
                className="h-auto border-transparent bg-transparent px-0 py-0 text-lg font-semibold tracking-tight shadow-none focus-visible:border-input focus-visible:px-2 focus-visible:ring-0"
              />
            ) : (
              <h2 className="text-lg font-semibold tracking-tight">{card.title}</h2>
            )}
            <p className="text-xs text-muted-foreground">
              {stageLabel} · {card.toolLabel}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border/70 bg-card/60 px-3 text-xs">
            <span className={cn("size-2 rounded-full", pill.dot)} />
            <span>{pill.label}</span>
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onOpenTool}
              title={`Open in ${card.toolLabel}`}
              aria-label={`Edit ${card.title}`}
              className="flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
            >
              <Pencil className="size-3.5" />
            </button>
            {canEdit && toolMeta.linkable && (
              <button
                type="button"
                onClick={onOpenLinkDialog}
                title="Link existing asset"
                aria-label={`Link asset to ${card.title}`}
                className="flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
              >
                <Link2 className="size-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onSendBrief}
              title="Send brief to agency"
              aria-label={`Send brief for ${card.title}`}
              className="flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/50 hover:text-primary"
            >
              <Send className="size-3.5" />
            </button>
            {canEdit && card.assetKind !== "pipeline" && (
              <ConfirmDeleteButton
                title={`Delete "${card.title}"?`}
                description="Removes this card from the campaign funnel. Linked pages, forms, posts, or contacts stay untouched."
                confirmLabel="Delete card"
                onConfirm={onRemoveCard}
                variant="ghost"
                size="icon"
                className="size-7 text-muted-foreground hover:text-destructive"
                aria-label={`Delete ${card.title}`}
              >
                <Trash2 className="size-3.5" />
              </ConfirmDeleteButton>
            )}
          </div>
        </div>
      </div>

      {/* Live Results Metrics */}
      {viewMode === "results" && (
        <div className="grid grid-cols-3 gap-2.5">
          {metricBoxes.map((box) => (
            <div key={box.label} className="rounded-xl border bg-background p-3">
              <div
                className={cn(
                  "text-base font-semibold",
                  box.accent && "text-primary",
                )}
              >
                {box.value}
              </div>
              <div className="text-[11px] text-muted-foreground">{box.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Card-level Diagnosis */}
      {cardDiagnosis && (
        <div className="space-y-2 rounded-xl border border-amber-500/40 bg-background p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold">
              <Sparkles className="size-3.5 text-amber-500" />
              <span>GIA Funnel Check</span>
            </span>
            <span className="text-[11px] text-amber-600 dark:text-amber-400">
              Needs attention
            </span>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {cardDiagnosis.summary}
          </p>
          <div className="flex flex-wrap gap-2 pt-0.5">
            {cardDiagnosis.canAutoWire && canEdit && (
              <Button
                type="button"
                size="sm"
                onClick={onAutoWire}
                className="h-7 cursor-pointer gap-1 text-xs"
              >
                <Zap className="size-3" />
                <span>Auto-Wire CTA → Form</span>
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onAskGia(cardDiagnosis.suggestedPrompt)}
              className="h-7 cursor-pointer text-xs"
            >
              Ask GIA to improve
            </Button>
          </div>
        </div>
      )}

      {/* Horizontal Key-Value Editable Brief Sheet */}
      <div className="@container divide-y divide-border/60 text-xs">
        <div className="grid grid-cols-1 items-start gap-2 py-3.5 @[420px]:grid-cols-[120px_1fr] @[420px]:gap-4">
          <label htmlFor={`card-goal-${card.id}`} className="pt-2 text-muted-foreground">
            Goal
          </label>
          <Textarea
            id={`card-goal-${card.id}`}
            rows={2}
            disabled={!canEdit}
            value={goal}
            onChange={(e) => {
              setGoal(e.target.value);
              onSaveCard({ goal: e.target.value });
            }}
            placeholder="What job does this step do?"
            className={cn("resize-y text-xs leading-relaxed", CALM_FIELD_CLASS)}
          />
        </div>

        <div className="grid grid-cols-1 items-start gap-2 py-3.5 @[420px]:grid-cols-[120px_1fr] @[420px]:gap-4">
          <label htmlFor={`card-hook-${card.id}`} className="pt-2 text-muted-foreground">
            Hook / Headline
          </label>
          <Input
            id={`card-hook-${card.id}`}
            disabled={!canEdit}
            value={hook}
            onChange={(e) => {
              setHook(e.target.value);
              onSaveCard({ hook: e.target.value });
            }}
            placeholder="Opening line or main headline..."
            className={cn("text-xs", CALM_FIELD_CLASS)}
          />
        </div>

        <div className="grid grid-cols-1 items-start gap-2 py-3.5 @[420px]:grid-cols-[120px_1fr] @[420px]:gap-4">
          <div className="space-y-1 pt-2">
            <label htmlFor={`card-brief-${card.id}`} className="block text-muted-foreground">
              Draft Copy &amp; Brief
            </label>
            <button
              type="button"
              onClick={() =>
                onAskGia(
                  `Help me draft strong copy and a concise agency brief for "${card.title}" (${stageLabel}) in our campaign, aligned with the Master Campaign Brief.`,
                )
              }
              className="cursor-pointer text-left text-[11px] font-medium text-primary hover:underline"
            >
              Co-write with GIA →
            </button>
          </div>
          <Textarea
            id={`card-brief-${card.id}`}
            rows={7}
            disabled={!canEdit}
            value={draftBrief}
            onChange={(e) => {
              setDraftBrief(e.target.value);
              onSaveCard({ draftBrief: e.target.value });
            }}
            placeholder="Write draft copy, bullet notes, or creative instructions for your team or agency..."
            className={cn("resize-y text-xs leading-relaxed", CALM_FIELD_CLASS)}
          />
        </div>

        <div className="grid grid-cols-1 items-start gap-2 py-3.5 @[420px]:grid-cols-[120px_1fr] @[420px]:gap-4">
          <label htmlFor={`card-cta-${card.id}`} className="pt-2 text-muted-foreground">
            CTA &amp; Wiring
          </label>
          <div className="space-y-2">
            <Input
              id={`card-cta-${card.id}`}
              disabled={!canEdit}
              value={cta}
              onChange={(e) => {
                setCta(e.target.value);
                onSaveCard({ cta: e.target.value });
              }}
              placeholder="Call to action..."
              className={cn("text-xs", CALM_FIELD_CLASS)}
            />
            {card.assetKind === "landing_page" && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3">
                <span
                  className={cn(
                    "text-[11px]",
                    card.wiredUrl
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-muted-foreground",
                  )}
                >
                  {card.wiredUrl
                    ? `● Wired to ${card.wiredUrl}`
                    : `● Button not wired to Step 2 yet (Tracking tag: ${utmSlug})`}
                </span>
                {canEdit && card.linkedAssetId && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={onAutoWire}
                    className="h-7 cursor-pointer gap-1 text-xs"
                  >
                    <Zap className="size-3" />
                    <span>{card.wiredUrl ? "Re-Wire CTA" : "Auto-Wire CTA → Form"}</span>
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 items-start gap-2 py-3.5 @[420px]:grid-cols-[120px_1fr] @[420px]:gap-4">
          <span className="pt-1.5 text-muted-foreground">Linked Asset</span>
          <div className="space-y-2.5 px-3">
            {card.assetKind === "external_ad" ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Input
                    disabled={!canEdit}
                    value={externalUrl}
                    onChange={(e) => {
                      setExternalUrl(e.target.value);
                      onSaveCard({ externalUrl: e.target.value });
                    }}
                    placeholder="Paste Meta Ads preview or campaign URL..."
                    className={cn("text-xs", CALM_FIELD_CLASS)}
                  />
                  {externalUrl.trim() && (
                    <a
                      href={
                        /^https?:\/\//i.test(externalUrl.trim())
                          ? externalUrl.trim()
                          : `https://${externalUrl.trim()}`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-background text-muted-foreground hover:text-foreground"
                      title="Open external link"
                    >
                      <ExternalLink className="size-3.5" />
                    </a>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  External ad deliverables link straight here without cluttering your tool library.
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-foreground">
                    {card.linkedAssetTitle || "No asset linked yet"}
                  </span>
                  {card.sharedCampaignCount !== undefined && card.sharedCampaignCount > 1 && (
                    <Badge variant="secondary" className="text-[10px] font-normal">
                      Used in {card.sharedCampaignCount} campaigns
                    </Badge>
                  )}
                  {card.linkedAssetMode === "campaign_owned" && card.linkedAssetId && (
                    <Badge variant="outline" className="text-[10px] font-normal">
                      Campaign copy
                    </Badge>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {toolMeta.tab && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={onOpenTool}
                      className="h-7 cursor-pointer gap-1.5 text-xs"
                    >
                      <ExternalLink className="size-3" />
                      <span>Open in {card.toolLabel}</span>
                    </Button>
                  )}
                  {canEdit && toolMeta.linkable && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={onOpenLinkDialog}
                      className="h-7 cursor-pointer gap-1.5 text-xs"
                    >
                      <Link2 className="size-3" />
                      <span>Link Existing</span>
                    </Button>
                  )}
                  {canEdit && card.linkedAssetId && toolMeta.linkable && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={onUnlinkAsset}
                      className="h-7 cursor-pointer gap-1 text-xs text-muted-foreground hover:text-foreground"
                    >
                      <Unlink className="size-3" />
                      <span>Unlink</span>
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 items-start gap-2 py-3.5 @[420px]:grid-cols-[120px_1fr] @[420px]:gap-4">
          <span className="pt-2 text-muted-foreground">Agency Handoff</span>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <Input
              disabled={!canEdit}
              value={owner}
              onChange={(e) => {
                setOwner(e.target.value);
                onSaveCard({ owner: e.target.value });
              }}
              aria-label="Owner or agency"
              placeholder="Owner or agency"
              className={cn("text-xs", CALM_FIELD_CLASS)}
            />
            <Input
              disabled={!canEdit}
              value={dueDate}
              onChange={(e) => {
                setDueDate(e.target.value);
                onSaveCard({ dueDate: e.target.value });
              }}
              aria-label="Target due date"
              placeholder="Target due date"
              className={cn("text-xs", CALM_FIELD_CLASS)}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
