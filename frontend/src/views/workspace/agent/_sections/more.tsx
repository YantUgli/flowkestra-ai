import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { formatDistanceToNow } from "date-fns";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronDown, Crown, Feather } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { Slider } from "@/components/ui/slider.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import { useAgentDraft } from "../_lib/use-agent-draft.ts";
import { CONFIG_UI_LIMITS } from "../_lib/limits.ts";
import SectionCard from "../_components/section-card.tsx";
import TagInput from "../_components/tag-input.tsx";
import StarterPromptsCard from "../_components/starter-prompts-card.tsx";
import { AgentNameCard, DeleteAgentCard } from "../_components/agent-manage-cards.tsx";
import PersonalitySection from "./personality.tsx";

const MODELS = [
  { value: "lite", label: "Light", icon: Feather, note: "Fast, everyday speed" },
  { value: "pro", label: "Pro", icon: Crown, note: "Deeper thinking for complex work" },
] as const;

function LimitSlider({
  id,
  label,
  value,
  min,
  max,
  step,
  unit,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  disabled?: boolean;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-2.5">
      <div className="flex items-baseline justify-between">
        <Label htmlFor={id}>{label}</Label>
        <span className="font-mono text-sm tabular-nums">
          {value} <span className="text-muted-foreground">{unit}</span>
        </span>
      </div>
      <Slider
        id={id}
        aria-label={label}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={[value]}
        onValueChange={([v]) => v !== undefined && onChange(v)}
      />
    </div>
  );
}

const DEFAULT_MANAGER_VALUE = "__default__";

function formatRoleLabel(role: string): string {
  return role ? role[0].toUpperCase() + role.slice(1) : "";
}

export default function MoreSection() {
  const { agent, draft, setField, replaceDraft, setEnabledInstant } = useAgentDraft();
  const [searchParams] = useSearchParams();
  const requestedTone = searchParams.get("tab") === "tone";
  const [toneOpen, setToneOpen] = useState(requestedTone);
  const [modelLimitsOpen, setModelLimitsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [restoringVersion, setRestoringVersion] = useState<number | null>(null);
  const [syncedToneParam, setSyncedToneParam] = useState(requestedTone);
  if (requestedTone !== syncedToneParam) {
    setSyncedToneParam(requestedTone);
    if (requestedTone) setToneOpen(true);
  }
  const restoreVersion = useMutation(api.agents.restoreVersion);
  const versions = useQuery(
    api.agents.listVersions,
    historyOpen ? { agentId: agent._id } : "skip",
  );
  const defaults = useQuery(api.workspaces.getDefaults, { workspaceId: agent.workspaceId });
  const summary = useQuery(api.agents.getJobDescriptionSummary, { agentId: agent._id });
  const isBuiltIn = agent.systemRole === "gia";

  const handleToggleStatus = async (checked: boolean) => {
    if (isBuiltIn || togglingStatus) return;
    setTogglingStatus(true);
    try {
      await setEnabledInstant(checked);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update status"));
    } finally {
      setTogglingStatus(false);
    }
  };

  const handleRestore = async (version: number) => {
    if (restoringVersion !== null) return;
    setRestoringVersion(version);
    try {
      const restoredConfig = await restoreVersion({ agentId: agent._id, version });
      replaceDraft(restoredConfig);
      toast.success(`Restored v${version}`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not restore version"));
    } finally {
      setRestoringVersion(null);
    }
  };
  const workspaceMembers = summary?.workspaceMembers ?? [];
  const defaultManagerName = summary?.manager?.displayName?.trim() || "Workspace Owner";
  const ownerMember = workspaceMembers.find((m) => m.role === "owner");
  const hasSelectedInMembers = draft.managerUserId
    ? workspaceMembers.some((m) => m.userId === draft.managerUserId)
    : true;
  const inheriting = Boolean(draft.useWorkspaceDefaults);
  const effectiveModel = inheriting && defaults ? defaults.defaultModel : draft.model;
  const effectiveRunsPerDay = inheriting && defaults ? defaults.defaultMaxRunsPerDay : draft.maxRunsPerDay;
  const effectiveStepsPerRun = inheriting && defaults ? defaults.defaultMaxStepsPerRun : draft.maxStepsPerRun;
  const { runsPerDay, stepsPerRun } = CONFIG_UI_LIMITS;

  return (
    <div className="space-y-4">
      <AgentNameCard />

      <SectionCard
        title="Manager"
        hint="Choose who owns oversight and receives escalations for this agent."
      >
        <div className="space-y-2">
          <Label htmlFor="agent-manager">Reporting manager</Label>
          <Select
            value={draft.managerUserId ?? DEFAULT_MANAGER_VALUE}
            onValueChange={(value) => {
              const nextManagerId =
                value === DEFAULT_MANAGER_VALUE ? undefined : (value as Id<"users">);
              setField("managerUserId", nextManagerId);
            }}
          >
            <SelectTrigger
              id="agent-manager"
              aria-label="Manager"
              className="w-full max-w-sm cursor-pointer"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={DEFAULT_MANAGER_VALUE} className="cursor-pointer">
                {ownerMember ? `${ownerMember.displayName} (Default)` : defaultManagerName}
              </SelectItem>
              {!hasSelectedInMembers && draft.managerUserId && (
                <SelectItem value={draft.managerUserId} className="cursor-pointer">
                  {defaultManagerName}
                </SelectItem>
              )}
              {workspaceMembers.map((member) => (
                <SelectItem key={member.userId} value={member.userId} className="cursor-pointer">
                  {member.role
                    ? `${member.displayName} (${formatRoleLabel(member.role)})`
                    : member.displayName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </SectionCard>

      <div className="space-y-1.5">
        <p className="px-1 text-xs text-muted-foreground">
          Automatically inherits your{" "}
          <Link
            to={`/w/${agent.workspaceId}/knowledge?tab=rules`}
            className="font-medium text-primary hover:underline"
          >
            Company Brand Voice in Company Vault
          </Link>
          . Only use Advanced Tone for exceptions.
        </p>
        <Collapsible
          open={toneOpen}
          onOpenChange={setToneOpen}
          className="rounded-lg border bg-card"
        >
          <CollapsibleTrigger asChild>
            <button
              type="button"
              className="flex w-full cursor-pointer items-center justify-between px-5 py-3.5 text-left text-sm font-semibold hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span>Advanced Tone</span>
              <ChevronDown
                className={cn(
                  "size-4 text-muted-foreground transition-transform",
                  toneOpen && "rotate-180",
                )}
              />
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent forceMount className="border-t px-5 py-4 data-[state=closed]:hidden">
            <PersonalitySection hideKnowledgeBoundaries hideFooterNote />
          </CollapsibleContent>
        </Collapsible>
      </div>

      <SectionCard title="Details">
        <div className="space-y-2">
          <Label htmlFor="agent-description">Description</Label>
          <Textarea
            id="agent-description"
            maxLength={CONFIG_UI_LIMITS.description}
            placeholder="Triages inbound support tickets and drafts replies."
            value={draft.description}
            onChange={(e) => setField("description", e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="agent-tags">Tags</Label>
          <TagInput
            id="agent-tags"
            value={draft.tags}
            onChange={(t) => setField("tags", t)}
            max={CONFIG_UI_LIMITS.maxTags}
            maxLength={CONFIG_UI_LIMITS.tagLength}
            placeholder="support, internal"
          />
        </div>
      </SectionCard>

      <StarterPromptsCard />

      <SectionCard
        title="Status"
        hint={
          agent.systemRole === "gia"
            ? "GIA stays active across the workspace so it is always ready to help."
            : "Paused agents ignore rooms, triggers, and hand-offs."
        }
      >
        <div className="flex items-center justify-between">
          <Label htmlFor="agent-enabled">
            {draft.enabled ? "Active" : "Paused"}
          </Label>
          <Switch
            id="agent-enabled"
            disabled={isBuiltIn || togglingStatus}
            checked={draft.enabled}
            onCheckedChange={(c) => void handleToggleStatus(c)}
          />
        </div>
      </SectionCard>

      <Collapsible
        open={modelLimitsOpen}
        onOpenChange={setModelLimitsOpen}
        className="rounded-lg border bg-card"
      >
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className="flex w-full cursor-pointer items-center justify-between px-5 py-3.5 text-left text-sm font-semibold hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span className="flex items-center gap-2">
              <span>Advanced Model &amp; Run Limits</span>
              <Badge variant="secondary" className="text-[10px] font-medium">
                {inheriting ? "Company defaults" : "Custom"}
              </Badge>
            </span>
            <ChevronDown
              className={cn(
                "size-4 text-muted-foreground transition-transform",
                modelLimitsOpen && "rotate-180",
              )}
            />
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-4 border-t px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              Inherit company-wide defaults or turn inheritance off to customize this agent
              individually.
            </span>
            <Link
              to={`/w/${agent.workspaceId}/settings?tab=defaults`}
              className="font-medium text-primary hover:underline"
            >
              Company defaults
            </Link>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border bg-background p-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <Label htmlFor="inherit-defaults">Inherit company defaults</Label>
                {inheriting && <Badge variant="secondary">Inherited from Company</Badge>}
              </div>
              <p className="text-xs text-muted-foreground">
                Automatically uses your company&apos;s default model and safety run limits.
              </p>
            </div>
            <Switch
              id="inherit-defaults"
              checked={inheriting}
              onCheckedChange={(checked) => {
                setField("useWorkspaceDefaults", checked);
                if (!checked && defaults) {
                  setField("model", defaults.defaultModel);
                  setField("maxRunsPerDay", defaults.defaultMaxRunsPerDay);
                  setField("maxStepsPerRun", defaults.defaultMaxStepsPerRun);
                }
              }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Label>Model</Label>
            <ToggleGroup
              type="single"
              size="sm"
              disabled={inheriting}
              value={effectiveModel}
              onValueChange={(v) =>
                !inheriting && (v === "lite" || v === "pro") && setField("model", v)
              }
              className="rounded-md border"
            >
              {MODELS.map((m) => (
                <ToggleGroupItem
                  key={m.value}
                  value={m.value}
                  className="cursor-pointer gap-1.5 px-3 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                >
                  <m.icon className="size-3.5" />
                  {m.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <span className="text-xs text-muted-foreground">
              {MODELS.find((m) => m.value === effectiveModel)?.note}
            </span>
          </div>

          <LimitSlider
            id="runs-per-day"
            label="Runs per day"
            unit="runs"
            disabled={inheriting}
            value={effectiveRunsPerDay}
            min={runsPerDay.min}
            max={runsPerDay.max}
            step={10}
            onChange={(v) => setField("maxRunsPerDay", Math.max(runsPerDay.min, v))}
          />
          <LimitSlider
            id="steps-per-run"
            label="Steps per run"
            unit="steps"
            disabled={inheriting}
            value={effectiveStepsPerRun}
            min={stepsPerRun.min}
            max={stepsPerRun.max}
            step={1}
            onChange={(v) => setField("maxStepsPerRun", v)}
          />
        </CollapsibleContent>
      </Collapsible>
      <Collapsible
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        className="rounded-lg border bg-card"
      >
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className="flex w-full cursor-pointer items-center justify-between px-5 py-3.5 text-left text-sm font-semibold hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span>Version History</span>
            <ChevronDown
              className={cn(
                "size-4 text-muted-foreground transition-transform",
                historyOpen && "rotate-180",
              )}
            />
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent className="border-t px-5 py-4">
          {versions === undefined ? (
            <div className="flex justify-center py-3">
              <Spinner />
            </div>
          ) : versions.length === 0 ? (
            <p className="text-xs text-muted-foreground">No saved versions yet.</p>
          ) : (
            <ul className="divide-y divide-border/60">
              {versions.map((v) => (
                <li
                  key={v._id}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <span className="text-sm font-medium text-foreground">
                      v{v.version}
                    </span>
                    <span className="ml-2 text-xs text-muted-foreground">
                      {formatDistanceToNow(new Date(v.publishedAt), {
                        addSuffix: true,
                      })}
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={restoringVersion !== null}
                    onClick={() => void handleRestore(v.version)}
                    className="h-7 cursor-pointer px-2.5 text-xs"
                  >
                    {restoringVersion === v.version && <Spinner />}
                    Restore
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CollapsibleContent>
      </Collapsible>
      <DeleteAgentCard />
    </div>
  );
}
