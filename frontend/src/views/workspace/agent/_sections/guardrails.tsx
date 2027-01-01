import { useState } from "react";
import { useQuery } from "convex/react";
import { Link } from "react-router-dom";
import { ChevronDown, Plus, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import { CONFIG_LIMITS, DUTY_LIMITS, GUARDRAIL_LIMITS } from "@/convex/lib/agent_config.ts";
import { TRAIT_LIMITS, resolveTraits } from "@/convex/lib/personality.ts";
import type { AgentGuardrail } from "@/convex/schema/agents.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { GUARDRAIL_TEMPLATES, type GuardrailTemplate } from "../_lib/guardrail-catalog.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { useAgentDraft } from "../_lib/use-agent-draft.ts";
import SectionCard from "../_components/section-card.tsx";
import GuardrailDialog from "../_components/guardrails/guardrail-dialog.tsx";

export default function GuardrailsSection() {
  const { agent, draft, setField } = useAgentDraft();
  const isProjectAgent = agent.scope === "project";
  const companyRules = useQuery(
    api.rules.list,
    isProjectAgent ? "skip" : { workspaceId: agent.workspaceId },
  );
  const items = draft.guardrails ?? [];
  const canDoAlone = draft.canDoAlone ?? [];
  const escalateWhen = draft.escalateWhen ?? [];
  const traits = resolveTraits(draft.traits);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [template, setTemplate] = useState<GuardrailTemplate | null>(null);
  const [newCanDo, setNewCanDo] = useState("");
  const [newEscalate, setNewEscalate] = useState("");

  const addCanDoAlone = () => {
    const trimmed = newCanDo.trim();
    if (!trimmed) return;
    if (canDoAlone.length >= DUTY_LIMITS.maxAuthorityItems) {
      toast.error(`You can add up to ${DUTY_LIMITS.maxAuthorityItems} solo authority items`);
      return;
    }
    setField("canDoAlone", [...canDoAlone, trimmed.slice(0, DUTY_LIMITS.authorityItem)]);
    setNewCanDo("");
  };

  const addEscalateWhen = () => {
    const trimmed = newEscalate.trim();
    if (!trimmed) return;
    if (escalateWhen.length >= DUTY_LIMITS.maxAuthorityItems) {
      toast.error(`You can add up to ${DUTY_LIMITS.maxAuthorityItems} handoff rules`);
      return;
    }
    setField("escalateWhen", [...escalateWhen, trimmed.slice(0, DUTY_LIMITS.authorityItem)]);
    setNewEscalate("");
  };

  const activeCompanyRules = (companyRules ?? []).filter((r) => r.enabled);

  const openDialog = (t: GuardrailTemplate | null) => {
    if (items.length >= GUARDRAIL_LIMITS.maxGuardrails) {
      toast.error(`You can add up to ${GUARDRAIL_LIMITS.maxGuardrails} safety rules`);
      return;
    }
    setTemplate(t);
    setDialogOpen(true);
  };

  const updateGuardrails = (next: AgentGuardrail[]) => setField("guardrails", next);

  const save = (g: { name: string; rule: string }) => {
    updateGuardrails([...items, { ...g, id: crypto.randomUUID(), enabled: true }]);
    setDialogOpen(false);
  };

  const createMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" className="cursor-pointer">
          <Plus className="size-4" /> Add safety rule <ChevronDown className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuItem onSelect={() => openDialog(null)} className="cursor-pointer">
          Custom safety rule
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {GUARDRAIL_TEMPLATES.map((t) => (
          <DropdownMenuItem key={t.slug} onSelect={() => openDialog(t)} className="cursor-pointer">
            <t.icon className="size-4" /> {t.name}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div className="space-y-4">
      {!isProjectAgent && (
      <SectionCard
        title="Company Safety Rules"
        hint="Enabled company rules apply automatically across all agents."
        action={
          <Link
            to={`/w/${agent.workspaceId}/sops?tab=rules`}
            className="text-xs font-medium text-primary hover:underline"
          >
            Manage Playbooks &amp; Rules
          </Link>
        }
      >
        {companyRules === undefined ? (
          <Skeleton className="h-16 w-full" />
        ) : activeCompanyRules.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No active company rules yet. Add company-wide rules in Playbooks &amp; Rules.
          </p>
        ) : (
          <ul className="space-y-2">
            {activeCompanyRules.map((r) => (
              <li key={r._id} className="rounded-lg border bg-background p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-medium">{r.title}</p>
                  <Badge variant="secondary">Inherited</Badge>
                </div>
                <p className="pt-1 text-xs text-muted-foreground">{r.text}</p>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
      )}

      <SectionCard
        title="Extra Safety Rules"
        hint="Extra limits that apply only to this agent."
        action={items.length > 0 ? createMenu : undefined}
      >
        {items.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ShieldCheck />
              </EmptyMedia>
              <EmptyTitle>No extra safety rules</EmptyTitle>
              <EmptyDescription>Add extra limits specific to this agent&apos;s job.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button size="sm" onClick={() => openDialog(null)} className="cursor-pointer">
                <Plus className="size-4" /> Add safety rule
              </Button>
              <p className="pt-4 text-sm text-muted-foreground">or from a template</p>
              <ul className="grid w-full gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {GUARDRAIL_TEMPLATES.map((t) => (
                  <li key={t.slug}>
                    <button
                      type="button"
                      onClick={() => openDialog(t)}
                      className="flex h-full w-full cursor-pointer items-start gap-2 rounded-xl border bg-card p-3 text-left hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <t.icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">{t.name}</span>
                        <span className="block text-xs text-muted-foreground">{t.description}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </EmptyContent>
          </Empty>
        ) : (
          <ul className="space-y-2">
            {items.map((g) => (
              <li key={g.id} className="flex items-center gap-3 rounded-lg border bg-background p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{g.name}</p>
                  <p className="line-clamp-2 text-xs text-muted-foreground">{g.rule}</p>
                </div>
                <Switch
                  checked={g.enabled}
                  aria-label={`Enable ${g.name}`}
                  onCheckedChange={(on) =>
                    updateGuardrails(items.map((x) => (x.id === g.id ? { ...x, enabled: on } : x)))
                  }
                />
                <ConfirmDeleteButton
                  itemName={g.name}
                  itemType="safety rule"
                  onConfirm={() => updateGuardrails(items.filter((x) => x.id !== g.id))}
                />
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard
        title="Can Decide Alone"
        hint="Decisions this agent is authorized to execute without asking for approval first."
      >
        <div className="flex gap-2">
          <Input
            value={newCanDo}
            maxLength={DUTY_LIMITS.authorityItem}
            placeholder="e.g. Send standard onboarding welcome emails"
            aria-label="Add solo authority item"
            onChange={(e) => setNewCanDo(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addCanDoAlone();
              }
            }}
          />
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={!newCanDo.trim() || canDoAlone.length >= DUTY_LIMITS.maxAuthorityItems}
            className="shrink-0 cursor-pointer"
            onClick={addCanDoAlone}
          >
            <Plus className="size-4" /> Add
          </Button>
        </div>
        {canDoAlone.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No solo authority items listed yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {canDoAlone.map((item, idx) => (
              <li
                key={`${idx}-${item}`}
                className="flex items-center gap-3 rounded-lg border bg-background px-3 py-2"
              >
                <p className="min-w-0 flex-1 text-sm">{item}</p>
                <ConfirmDeleteButton
                  itemName={item}
                  itemType="authority rule"
                  onConfirm={() =>
                    setField(
                      "canDoAlone",
                      canDoAlone.filter((_, i) => i !== idx),
                    )
                  }
                />
              </li>
            ))}
          </ul>
        )}
        <p className="text-right font-mono text-xs text-muted-foreground tabular-nums">
          {canDoAlone.length} / {DUTY_LIMITS.maxAuthorityItems}
        </p>
      </SectionCard>

      <SectionCard
        title="Handoffs"
        hint="Who takes over when this agent needs help, and the exact situations to hand off to a person."
      >
        <div className="space-y-1.5">
          <Label htmlFor="agent-handoff-owner">Handoff Owner</Label>
          <Input
            id="agent-handoff-owner"
            value={draft.handoffOwner ?? ""}
            maxLength={CONFIG_LIMITS.handoffOwner}
            placeholder="e.g. Account Manager or #support-escalations"
            onChange={(e) => setField("handoffOwner", e.target.value)}
          />
          <p className="text-right font-mono text-xs text-muted-foreground tabular-nums">
            {(draft.handoffOwner ?? "").length} / {CONFIG_LIMITS.handoffOwner}
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="agent-escalate-input">Ask a Human When</Label>
          <div className="flex gap-2">
            <Input
              id="agent-escalate-input"
              value={newEscalate}
              maxLength={DUTY_LIMITS.authorityItem}
              placeholder="e.g. Customer asks for a refund over $250"
              onChange={(e) => setNewEscalate(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addEscalateWhen();
                }
              }}
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={!newEscalate.trim() || escalateWhen.length >= DUTY_LIMITS.maxAuthorityItems}
              className="shrink-0 cursor-pointer"
              onClick={addEscalateWhen}
            >
              <Plus className="size-4" /> Add
            </Button>
          </div>
          {escalateWhen.length === 0 ? (
            <p className="text-xs text-muted-foreground">No handoff situations added yet.</p>
          ) : (
            <ul className="space-y-2">
              {escalateWhen.map((item, idx) => (
                <li
                  key={`${idx}-${item}`}
                  className="flex items-center gap-3 rounded-lg border bg-background px-3 py-2"
                >
                  <p className="min-w-0 flex-1 text-sm">{item}</p>
                  <ConfirmDeleteButton
                    itemName={item}
                    itemType="handoff rule"
                    onConfirm={() =>
                      setField(
                        "escalateWhen",
                        escalateWhen.filter((_, i) => i !== idx),
                      )
                    }
                  />
                </li>
              ))}
            </ul>
          )}
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <p>Handoffs automatically carry the full chat history and steps already taken.</p>
            <span className="shrink-0 font-mono tabular-nums">
              {escalateWhen.length} / {DUTY_LIMITS.maxAuthorityItems}
            </span>
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Knowledge Boundaries"
        hint="What the agent knows and where it stops. Outside this, it says so instead of guessing."
      >
        <Label htmlFor="trait-knowledgeBoundaries" className="sr-only">
          Knowledge boundaries
        </Label>
        <Textarea
          id="trait-knowledgeBoundaries"
          value={traits.knowledgeBoundaries}
          maxLength={TRAIT_LIMITS.textLength}
          placeholder="Expert in B2B marketing and SEO. Not a source for legal, tax or medical advice."
          className="min-h-28"
          onChange={(e) =>
            setField("traits", { ...traits, knowledgeBoundaries: e.target.value })
          }
        />
        <p className="text-right font-mono text-xs text-muted-foreground tabular-nums">
          {traits.knowledgeBoundaries.length} / {TRAIT_LIMITS.textLength}
        </p>
      </SectionCard>

      <p className="pb-2 text-center text-xs text-muted-foreground">
        Try it in Test chat on the right. Changes apply before you save.
      </p>
      <GuardrailDialog open={dialogOpen} template={template} onSave={save} onClose={() => setDialogOpen(false)} />
    </div>
  );
}
