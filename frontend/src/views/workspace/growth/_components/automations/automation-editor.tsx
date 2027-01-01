import { useId, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowDown,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  FlaskConical,
  Sparkles,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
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
import { Textarea } from "@/components/ui/textarea.tsx";
import { cn } from "@/lib/utils.ts";
import {
  formatTriggerSummary,
  type AutomationConversationMode,
  type AutomationDraftState,
  type AutomationSafetyMode,
} from "../automation-studio-types.ts";
import {
  AutomationActionsDeliveryCards,
  AutomationDryRunDialog,
  AutomationTriggerCard,
  type AutomationAgentOption,
  type AutomationStageOption,
  type AutomationTemplateOption,
} from "./automation-editor-sections.tsx";

export interface AutomationEditorProps {
  draft: AutomationDraftState;
  onChange: (next: AutomationDraftState) => void;
  onCancel: () => void;
  onSubmit: (draft: AutomationDraftState) => Promise<void>;
  saving: boolean;
  aiNotice: string | null;
  onDismissAiNotice: () => void;
  onRefineInChat: () => void;
  agents: AutomationAgentOption[];
  stages: AutomationStageOption[];
  templates: AutomationTemplateOption[];
  fallbackAlertPhones: string[];
}

export function AutomationEditor({
  draft,
  onChange,
  onCancel,
  onSubmit,
  saving,
  aiNotice,
  onDismissAiNotice,
  onRefineInChat,
  agents,
  stages,
  templates,
  fallbackAlertPhones,
}: AutomationEditorProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  const titleId = useId();
  const titleErrorId = useId();
  const instructionsId = useId();
  const instructionsErrorId = useId();

  const titleInputRef = useRef<HTMLInputElement>(null);
  const instructionsRef = useRef<HTMLTextAreaElement>(null);

  const [touchedTitle, setTouchedTitle] = useState(false);
  const [touchedInstructions, setTouchedInstructions] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const stageNameMap = useMemo(
    () => new Map(stages.map((s) => [s.stageId, s.stageName])),
    [stages],
  );

  const titleBlank = draft.name.trim().length === 0;
  const instructionsBlank = draft.instructions.trim().length === 0;

  const showTitleError = (touchedTitle || submitAttempted) && titleBlank;
  const showInstructionsError =
    (touchedInstructions || submitAttempted) && instructionsBlank;

  const thenSummary = [
    draft.actionPrepareQuote ? "Draft Quote" : null,
    draft.actionMoveStageId ? "Move Stage" : null,
    draft.actionAddLabel ? `Tag ${draft.actionAddLabel}` : null,
    draft.safetyMode === "approval" ? "Ask Approval" : "Auto-Run",
  ]
    .filter(Boolean)
    .join(" · ");

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitAttempted(true);
    if (titleBlank) {
      titleInputRef.current?.focus();
      return;
    }
    if (instructionsBlank) {
      instructionsRef.current?.focus();
      return;
    }
    void onSubmit(draft);
  };

  return (
    <form
      onSubmit={handleFormSubmit}
      noValidate
      aria-label={
        draft.automationId ? "Edit CRM automation" : "Create CRM automation"
      }
      className="@container flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background"
    >
      {/* ONE Calm Single-Row Top Header */}
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border/70 bg-background px-3 sm:px-4">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Back to Automations overview"
            onClick={onCancel}
            className="size-7 shrink-0 cursor-pointer text-muted-foreground"
          >
            <ArrowLeft className="size-4" />
          </Button>
          <span className="hidden shrink-0 text-xs text-muted-foreground @[640px]:inline">
            {draft.automationId ? "Edit" : "New"}
          </span>
          <Label htmlFor={titleId} className="sr-only">
            Automation title
          </Label>
          <Input
            ref={titleInputRef}
            id={titleId}
            name="automationName"
            value={draft.name}
            required
            aria-invalid={showTitleError || undefined}
            aria-describedby={showTitleError ? titleErrorId : undefined}
            placeholder="Untitled automation…"
            onBlur={() => setTouchedTitle(true)}
            onChange={(e) => onChange({ ...draft, name: e.target.value })}
            className="h-8 min-w-0 flex-1 border-0 bg-transparent px-1.5 text-sm font-semibold shadow-none placeholder:text-muted-foreground/60 hover:bg-foreground/[0.03] focus-visible:bg-foreground/[0.03] focus-visible:ring-1"
          />
          {titleBlank && (
            <Badge
              variant="outline"
              className="hidden shrink-0 border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-600 @[560px]:inline-flex dark:text-amber-300"
            >
              Required
            </Badge>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            title="Ask GIA to refine this automation"
            aria-label="Ask GIA"
            onClick={onRefineInChat}
            className="h-7 cursor-pointer gap-1.5 rounded-lg px-2 text-xs"
          >
            <Sparkles className="size-3.5 text-primary" />
            <span className="hidden @[640px]:inline">Ask GIA</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setTestOpen(true)}
            className="h-7 cursor-pointer gap-1.5 rounded-lg px-2.5 text-xs"
            title="Preview what this rule does before turning it Active"
          >
            <FlaskConical className="size-3.5 text-primary" />
            <span className="hidden @[520px]:inline">Test</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={saving}
            onClick={onCancel}
            className="hidden h-7 cursor-pointer px-2 text-xs @[580px]:inline-flex"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={saving}
            className="h-7 cursor-pointer gap-1.5 rounded-lg px-3 text-xs font-medium"
          >
            {saving && <Spinner className="size-3" />}
            <span>Save</span>
          </Button>
        </div>
      </div>

      {/* Inline Title Error Strip (only when invalid) */}
      {showTitleError && (
        <div
          id={titleErrorId}
          role="alert"
          className="shrink-0 border-b border-destructive/30 bg-destructive/10 px-4 py-1.5 text-xs text-destructive"
        >
          Please give this automation a clear title.
        </div>
      )}

      {/* Standard Two-Column Body */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden @[480px]:flex-row">
        {/* Left Shaded Rail: Live Flow Summary + Rule Setup */}
        <aside className="max-h-72 w-full shrink-0 space-y-3 overflow-y-auto border-b border-border/70 bg-muted/25 p-3 @[480px]:max-h-none @[480px]:w-[308px] @[480px]:border-r @[480px]:border-b-0 @[680px]:w-[336px] @[880px]:w-[352px]">
          {/* Card #1: Live Flow Summary */}
          <div className="space-y-2.5 rounded-xl border border-border/80 bg-sidebar-accent p-3.5 shadow-[inset_2.5px_0_0_var(--primary)]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  className={cn(
                    "size-2 shrink-0 rounded-full",
                    draft.enabled ? "bg-emerald-500" : "bg-zinc-400",
                  )}
                />
                <h2 className="truncate text-xs font-semibold text-sidebar-accent-foreground">
                  Live Rule Summary
                </h2>
              </div>
              <span className="shrink-0 text-[10px] font-medium text-muted-foreground">
                {draft.enabled ? "Active" : "Paused"}
              </span>
            </div>

            <div className="space-y-1.5 text-[11px]">
              <div className="rounded-lg border border-teal-500/30 bg-teal-500/10 px-2.5 py-1.5 text-teal-700 dark:text-teal-300">
                <span className="font-semibold">When:</span>{" "}
                {formatTriggerSummary(draft, stageNameMap)}
              </div>
              <div className="flex justify-center">
                <ArrowDown className="size-3 text-muted-foreground/60" />
              </div>
              <div className="rounded-lg border border-border/70 bg-background/80 px-2.5 py-1.5 text-foreground">
                <span className="font-semibold text-muted-foreground">If:</span>{" "}
                {draft.triggerKeywords?.trim()
                  ? `Matches "${draft.triggerKeywords.trim().slice(0, 36)}"`
                  : "Any matching lead"}
              </div>
              <div className="flex justify-center">
                <ArrowDown className="size-3 text-muted-foreground/60" />
              </div>
              <div className="rounded-lg border border-primary/35 bg-primary/10 px-2.5 py-1.5 text-primary">
                <span className="font-semibold">Then:</span> {thenSummary}
              </div>
            </div>
          </div>

          {/* Subtle Divider below Card #1 */}
          <div className="space-y-3 border-t border-border/60 pt-2.5">
            {/* Rule Setup Card */}
            <div className="space-y-3 rounded-xl border border-border/70 bg-card p-3.5">
              <div className="flex items-center justify-between gap-2">
                <Label
                  htmlFor="auto-enabled-switch"
                  className="cursor-pointer text-xs font-semibold text-foreground"
                >
                  {draft.enabled ? "Active" : "Paused"}
                </Label>
                <Switch
                  id="auto-enabled-switch"
                  checked={draft.enabled}
                  onCheckedChange={(enabled) => onChange({ ...draft, enabled })}
                />
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="auto-agent-select"
                  className="text-[11px] font-medium text-muted-foreground"
                >
                  Agent
                </Label>
                <Select
                  value={draft.agentId || "__default__"}
                  onValueChange={(value) =>
                    onChange({
                      ...draft,
                      agentId: value === "__default__" ? "" : value,
                    })
                  }
                >
                  <SelectTrigger
                    id="auto-agent-select"
                    className="h-8 w-full text-xs"
                  >
                    <SelectValue placeholder="Choose AI agent" />
                  </SelectTrigger>
                  <SelectContent>
                    {agents.length === 0 && (
                      <SelectItem value="__default__">
                        Default CRM Agent
                      </SelectItem>
                    )}
                    {agents.map((agent) => (
                      <SelectItem key={agent._id} value={agent._id}>
                        {agent.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="auto-safety-select"
                  className="text-[11px] font-medium text-muted-foreground"
                >
                  Safety
                </Label>
                <Select
                  value={draft.safetyMode}
                  onValueChange={(value) =>
                    onChange({
                      ...draft,
                      safetyMode: value as AutomationSafetyMode,
                    })
                  }
                >
                  <SelectTrigger
                    id="auto-safety-select"
                    className="h-8 w-full text-xs"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="approval">
                      Ask Approval (Recommended)
                    </SelectItem>
                    <SelectItem value="auto">Auto-Execute Actions</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="border-t border-border/50 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="flex w-full cursor-pointer items-center justify-between rounded-md px-1 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
                >
                  <span>Advanced</span>
                  <ChevronDown
                    className={cn(
                      "size-3.5 transition-transform",
                      showAdvanced && "rotate-180",
                    )}
                  />
                </button>
                {showAdvanced && (
                  <div className="mt-2 space-y-1.5">
                    <Label
                      htmlFor="auto-memory-select"
                      className="text-[11px] font-medium text-muted-foreground"
                    >
                      Memory
                    </Label>
                    <Select
                      value={draft.conversationMode}
                      onValueChange={(value) =>
                        onChange({
                          ...draft,
                          conversationMode: value as AutomationConversationMode,
                        })
                      }
                    >
                      <SelectTrigger
                        id="auto-memory-select"
                        className="h-8 w-full text-xs"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="new">
                          New conversation each run
                        </SelectItem>
                        <SelectItem value="same">
                          Same conversation each run
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            </div>

            {/* Readiness Checklist Card */}
            <div className="space-y-2 rounded-xl border border-border/70 bg-card/70 p-3">
              <p className="text-[11px] font-semibold text-muted-foreground">
                Ready to save?
              </p>
              <div className="space-y-1.5 text-[11px]">
                <div className="flex items-center gap-1.5">
                  {titleBlank ? (
                    <CircleAlert className="size-3.5 shrink-0 text-amber-500" />
                  ) : (
                    <CheckCircle2 className="size-3.5 shrink-0 text-emerald-500" />
                  )}
                  <span
                    className={
                      titleBlank ? "text-amber-700 dark:text-amber-300" : "text-foreground"
                    }
                  >
                    {titleBlank ? "Add a rule title" : "Title looks good"}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {instructionsBlank ? (
                    <CircleAlert className="size-3.5 shrink-0 text-amber-500" />
                  ) : (
                    <CheckCircle2 className="size-3.5 shrink-0 text-emerald-500" />
                  )}
                  <span
                    className={
                      instructionsBlank
                        ? "text-amber-700 dark:text-amber-300"
                        : "text-foreground"
                    }
                  >
                    {instructionsBlank
                      ? "Add instructions on the right"
                      : "Instructions added"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </aside>

        {/* Right Calm Editing Stage */}
        <div className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
            {/* Live Right-Pane Sync Banner */}
            {aiNotice && (
              <div
                role="status"
                aria-live="polite"
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal-500/35 bg-teal-500/10 px-3 py-2 text-xs text-teal-700 dark:text-teal-200"
              >
                <div className="flex items-center gap-2">
                  <Sparkles className="size-3.5 shrink-0" />
                  <span>
                    <strong>Updated from Right-Pane Chat:</strong> {aiNotice}
                  </span>
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Dismiss AI update notice"
                  onClick={onDismissAiNotice}
                  className="size-6 cursor-pointer"
                >
                  <X className="size-3.5" />
                </Button>
              </div>
            )}

            {/* Trigger Card */}
            <AutomationTriggerCard
              draft={draft}
              onChange={onChange}
              stages={stages}
              stageNameMap={stageNameMap}
            />

            {/* Structured Actions & Delivery Cards */}
            <AutomationActionsDeliveryCards
              draft={draft}
              onChange={onChange}
              stages={stages}
              templates={templates}
              fallbackAlertPhones={fallbackAlertPhones}
            />

            {/* Instructions Section */}
            <div className="space-y-2 rounded-xl border border-border/70 bg-card p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Label htmlFor={instructionsId} className="text-sm font-semibold">
                    Instructions
                  </Label>
                  {instructionsBlank && (
                    <Badge
                      variant="outline"
                      className="border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-600 dark:text-amber-300"
                    >
                      Required
                    </Badge>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onRefineInChat}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-primary transition-colors hover:bg-primary/10"
                >
                  <Sparkles className="size-3" />
                  <span>Draft with GIA</span>
                </button>
              </div>

              <Textarea
                ref={instructionsRef}
                id={instructionsId}
                name="instructions"
                rows={7}
                required
                aria-invalid={showInstructionsError || undefined}
                aria-describedby={
                  showInstructionsError ? instructionsErrorId : undefined
                }
                placeholder="Example: Check all leads who have not received a reply in the last 4 hours. Summarize their last question, suggest the right pipeline stage, and draft a warm Bahasa Indonesia / English WhatsApp follow-up for my approval."
                value={draft.instructions}
                onBlur={() => setTouchedInstructions(true)}
                onChange={(e) =>
                  onChange({ ...draft, instructions: e.target.value })
                }
                className="min-h-40 resize-y bg-background text-sm leading-relaxed"
              />
              {showInstructionsError && (
                <p
                  id={instructionsErrorId}
                  role="alert"
                  className="text-xs text-destructive"
                >
                  Describe what the AI should do when this automation runs.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Phase 3: Dry-Run Test Preview Dialog */}
      <AutomationDryRunDialog
        open={testOpen}
        onOpenChange={setTestOpen}
        draft={draft}
        agents={agents}
        stages={stages}
        stageNameMap={stageNameMap}
      />
    </form>
  );
}
