import { useId, useMemo, useState } from "react";
import { ArrowLeft, Check, ChevronDown, ShieldCheck, Sparkles, Zap } from "lucide-react";
import {
  INTEGRATIONS,
  WEB_INTEGRATION,
  findIntegration,
  type IntegrationDef,
} from "@/convex/lib/integrations.ts";
import { IntegrationIcon } from "@/components/integration-icon.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import type { DraftedAgentBlueprint } from "@/lib/milestone3-api.ts";
import { cn } from "@/lib/utils.ts";

export type BlueprintDraftState = {
  name: string;
  description: string;
  instructions: string;
  integrations: string[];
  guardrails: Array<{ name: string; rule: string; enabled: boolean }>;
  triggerEnabled: boolean;
};

type AgentBlueprintPreviewProps = {
  blueprint: DraftedAgentBlueprint;
  draft: BlueprintDraftState;
  connectedIntegrations: string[];
  submitting: boolean;
  onChangeDraft: (updater: (prev: BlueprintDraftState) => BlueprintDraftState) => void;
  onBack: () => void;
  onHire: () => void;
};

export default function AgentBlueprintPreview({
  blueprint,
  draft,
  connectedIntegrations,
  submitting,
  onChangeDraft,
  onBack,
  onHire,
}: AgentBlueprintPreviewProps) {
  const [instructionsOpen, setInstructionsOpen] = useState(false);
  const [showAllApps, setShowAllApps] = useState(false);
  const instructionsPanelId = useId();

  const connectedSet = useMemo(() => new Set(connectedIntegrations), [connectedIntegrations]);
  const selectedIntegrations = useMemo(() => new Set(draft.integrations), [draft.integrations]);

  const availableIntegrations = useMemo(
    () => INTEGRATIONS.filter((i) => i.available),
    [],
  );

  const visibleApps = useMemo<IntegrationDef[]>(() => {
    if (showAllApps) return availableIntegrations;
    const prioritySlugs = new Set<string>([
      ...draft.integrations,
      ...blueprint.integrations,
      ...connectedIntegrations,
      WEB_INTEGRATION,
    ]);
    const list: IntegrationDef[] = [];
    for (const slug of prioritySlugs) {
      const def = findIntegration(slug);
      if (def && def.available && !list.some((item) => item.slug === def.slug)) {
        list.push(def);
      }
    }
    return list.length > 0 ? list : availableIntegrations.slice(0, 6);
  }, [
    showAllApps,
    availableIntegrations,
    draft.integrations,
    blueprint.integrations,
    connectedIntegrations,
  ]);

  const toggleIntegration = (slug: string) => {
    if (!findIntegration(slug)?.available) return;
    onChangeDraft((prev) => {
      const exists = prev.integrations.includes(slug);
      return {
        ...prev,
        integrations: exists
          ? prev.integrations.filter((s) => s !== slug)
          : [...prev.integrations, slug],
      };
    });
  };

  const toggleGuardrail = (index: number, enabled: boolean) => {
    onChangeDraft((prev) => ({
      ...prev,
      guardrails: prev.guardrails.map((g, i) => (i === index ? { ...g, enabled } : g)),
    }));
  };

  const snippet = draft.instructions.replace(/\s+/g, " ").trim();

  return (
    <div className="space-y-5">
      {(blueprint.rationale || blueprint.usedFallback) && (
        <div className="flex items-start gap-2.5 rounded-lg border border-primary/25 bg-primary/5 px-3.5 py-2.5 text-xs text-foreground">
          <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0 space-y-1">
            {blueprint.rationale && <p className="leading-relaxed">{blueprint.rationale}</p>}
            {blueprint.usedFallback && (
              <p className="text-muted-foreground">
                Drafted with starter defaults — you can adjust any setting below before hiring.
              </p>
            )}
          </div>
        </div>
      )}

      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="blueprint-agent-name">Specialist Name</Label>
          <Input
            id="blueprint-agent-name"
            maxLength={60}
            required
            value={draft.name}
            onChange={(e) =>
              onChangeDraft((prev) => ({ ...prev, name: e.target.value }))
            }
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="blueprint-agent-description">Short Role Summary</Label>
          <Textarea
            id="blueprint-agent-description"
            maxLength={500}
            rows={2}
            value={draft.description}
            onChange={(e) =>
              onChangeDraft((prev) => ({ ...prev, description: e.target.value }))
            }
          />
        </div>

        <Collapsible open={instructionsOpen} onOpenChange={setInstructionsOpen}>
          <div className="rounded-lg border bg-muted/20 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-foreground">Role &amp; Brief Preview</span>
              <CollapsibleTrigger asChild>
                <button
                  type="button"
                  aria-expanded={instructionsOpen}
                  aria-controls={instructionsPanelId}
                  className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium text-primary hover:bg-primary/10"
                >
                  {instructionsOpen ? "Hide editor" : "Edit brief"}
                  <ChevronDown
                    className={cn(
                      "size-3.5 transition-transform",
                      instructionsOpen && "rotate-180",
                    )}
                    aria-hidden="true"
                  />
                </button>
              </CollapsibleTrigger>
            </div>
            {!instructionsOpen && snippet && (
              <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                {snippet}
              </p>
            )}
            <CollapsibleContent id={instructionsPanelId} className="pt-3">
              <div className="space-y-1.5">
                <Label htmlFor="blueprint-agent-instructions" className="text-xs">
                  Detailed Instructions
                </Label>
                <Textarea
                  id="blueprint-agent-instructions"
                  rows={5}
                  maxLength={30000}
                  value={draft.instructions}
                  onChange={(e) =>
                    onChangeDraft((prev) => ({ ...prev, instructions: e.target.value }))
                  }
                />
              </div>
            </CollapsibleContent>
          </div>
        </Collapsible>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-foreground">Connected Apps</span>
            {availableIntegrations.length > visibleApps.length && (
              <button
                type="button"
                onClick={() => setShowAllApps(true)}
                className="cursor-pointer text-xs font-medium text-primary hover:underline"
              >
                Show all apps ({availableIntegrations.length})
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {visibleApps.map((app) => {
              const selected = selectedIntegrations.has(app.slug);
              const isConnected = connectedSet.has(app.slug);
              return (
                <button
                  key={app.slug}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleIntegration(app.slug)}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    selected
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border bg-background text-muted-foreground hover:text-foreground",
                  )}
                >
                  <IntegrationIcon slug={app.slug} className="size-4" />
                  <span>{app.name}</span>
                  {isConnected && (
                    <Badge
                      variant="secondary"
                      className="h-4 px-1.5 text-[10px] font-normal"
                    >
                      Already connected
                    </Badge>
                  )}
                  {selected && (
                    <Check className="size-3 text-primary" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {draft.guardrails.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
              <span className="text-sm font-medium text-foreground">Safety Rules</span>
            </div>
            <div className="space-y-2">
              {draft.guardrails.map((g, idx) => (
                <div
                  key={`${g.name}-${idx}`}
                  className="flex items-start justify-between gap-3 rounded-lg border bg-background px-3 py-2.5"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-medium text-foreground">{g.name}</p>
                    <p className="text-xs leading-relaxed text-muted-foreground">{g.rule}</p>
                  </div>
                  <Switch
                    checked={g.enabled}
                    onCheckedChange={(checked) => toggleGuardrail(idx, checked)}
                    aria-label={`Safety rule: ${g.name}`}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {blueprint.recommendedTrigger && (
          <div className="rounded-lg border bg-muted/20 p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Zap className="size-3.5 shrink-0 text-amber-500" aria-hidden="true" />
                  <span className="text-xs font-medium text-foreground">
                    Starter Trigger: {blueprint.recommendedTrigger.name}
                  </span>
                  <Badge variant="outline" className="text-[10px] font-medium">
                    Asks for your approval in Action Inbox
                  </Badge>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {blueprint.recommendedTrigger.summary}
                </p>
              </div>
              <Switch
                checked={draft.triggerEnabled}
                onCheckedChange={(checked) =>
                  onChangeDraft((prev) => ({ ...prev, triggerEnabled: checked }))
                }
                aria-label="Enable starter trigger"
              />
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-between">
        <Button type="button" variant="ghost" onClick={onBack} disabled={submitting}>
          <ArrowLeft className="size-3.5" aria-hidden="true" /> Back / Re-draft
        </Button>
        <Button
          type="button"
          onClick={onHire}
          disabled={!draft.name.trim() || submitting}
        >
          {submitting && <Spinner />}
          Hire This Specialist
        </Button>
      </div>
    </div>
  );
}
