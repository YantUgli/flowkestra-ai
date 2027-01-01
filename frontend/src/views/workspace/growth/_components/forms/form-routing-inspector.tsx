import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { STUDIO_GREEN_OUTLINE } from "@/components/studio-ui.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { cn } from "@/lib/utils.ts";
import type {
  AfterSubmitAction,
  LeadFormDraftState,
} from "../form-studio-types.ts";
import type {
  AvailableFormAgent,
  PipelineItem,
  WhatsappChannelItem,
} from "./forms-helpers.ts";

export function FormRoutingInspector({
  draft,
  pipelines,
  activePipeline,
  availableAgents,
  whatsappChannels,
  channelPhoneMap,
  onCommitDraftChange,
  onToggleAgentInRotator,
}: {
  draft: LeadFormDraftState;
  pipelines: PipelineItem[];
  activePipeline: PipelineItem | null;
  availableAgents: AvailableFormAgent[];
  whatsappChannels: WhatsappChannelItem[];
  channelPhoneMap: Map<string, string>;
  onCommitDraftChange: (
    updater: (prev: LeadFormDraftState) => LeadFormDraftState,
  ) => void;
  onToggleAgentInRotator: (agent: AvailableFormAgent) => void;
}) {
  return (
    <div className="space-y-4">
      {/* Lead Destination */}
      <div className="space-y-3 rounded-lg border bg-card p-3.5">
        <div>
          <h4 className="text-xs font-semibold">Lead destination</h4>
          <p className="text-[11px] text-muted-foreground">
            Contacts from the form go into this pipeline &amp; stage.
          </p>
        </div>
        <div className="@container">
          <div className="grid grid-cols-1 gap-3 @[460px]:grid-cols-2">
            <div className="min-w-0 space-y-1">
              <Label className="text-[11px]">Pipeline</Label>
              <Select
                value={draft.pipelineId}
                onValueChange={(pid) => {
                  const nextPipeline = pipelines.find((p) => p._id === pid);
                  onCommitDraftChange((prev) => ({
                    ...prev,
                    pipelineId: pid,
                    stageId: nextPipeline?.stages[0]?.id ?? "",
                  }));
                }}
              >
                <SelectTrigger className="h-8 w-full min-w-0 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {pipelines.map((p) => (
                    <SelectItem key={p._id} value={p._id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="min-w-0 space-y-1">
              <Label className="text-[11px]">Stage</Label>
              <Select
                value={draft.stageId}
                onValueChange={(sid) =>
                  onCommitDraftChange((prev) => ({ ...prev, stageId: sid }))
                }
              >
                <SelectTrigger className="h-8 w-full min-w-0 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(activePipeline?.stages ?? []).map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </div>

      {/* Who Receives New Leads */}
      <div className="space-y-3 rounded-xl border border-border/70 bg-card p-3.5">
        <div>
          <h4 className="text-xs font-semibold">Who receives new leads</h4>
          <p className="text-[11px] text-muted-foreground">
            Existing contacts that already have an owner will not be reassigned.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="radio"
              name="form-assignee-mode"
              checked={draft.assigneeMode === "none"}
              onChange={() =>
                onCommitDraftChange((prev) => ({
                  ...prev,
                  assigneeMode: "none",
                }))
              }
            />
            <span>Leave unassigned</span>
          </label>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="radio"
              name="form-assignee-mode"
              checked={draft.assigneeMode === "rotator"}
              onChange={() =>
                onCommitDraftChange((prev) => ({
                  ...prev,
                  assigneeMode: "rotator",
                }))
              }
            />
            <span>Share across team</span>
          </label>
        </div>

        {draft.assigneeMode === "rotator" && (
          <div className="space-y-3 border-t pt-3">
            <div className="flex items-center gap-4 text-xs">
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  name="form-rotation-mode"
                  checked={draft.rotationMode === "round_robin"}
                  onChange={() =>
                    onCommitDraftChange((prev) => ({
                      ...prev,
                      rotationMode: "round_robin",
                    }))
                  }
                />
                <span>Take turns equally</span>
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  name="form-rotation-mode"
                  checked={draft.rotationMode === "random"}
                  onChange={() =>
                    onCommitDraftChange((prev) => ({
                      ...prev,
                      rotationMode: "random",
                    }))
                  }
                />
                <span>Random mix</span>
              </label>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px]">
                Teammates (with a WhatsApp number)
              </Label>
              {availableAgents.length === 0 ? (
                <p className="rounded border border-dashed p-2 text-[11px] text-muted-foreground">
                  Add phone numbers to teammates in Workspace Settings → Team to select them here.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5 rounded-md border bg-muted/20 p-2">
                  {availableAgents.map((ag) => {
                    const selected = draft.operators.some(
                      (op) => op.userId === ag.userId,
                    );
                    return (
                      <button
                        key={ag.userId}
                        type="button"
                        onClick={() => onToggleAgentInRotator(ag)}
                        className={cn(
                          "flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition",
                          selected
                            ? STUDIO_GREEN_OUTLINE
                            : "bg-background text-muted-foreground hover:text-foreground",
                        )}
                      >
                        <span>
                          {ag.name} · {ag.phone}
                        </span>
                        {selected && <span className="font-bold">×</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 rounded-md border bg-muted/20 px-3 py-2">
              <div>
                <Label
                  htmlFor="form-notify-wa"
                  className="cursor-pointer text-xs font-medium"
                >
                  Send WhatsApp alert to teammate
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  Queues a quick WhatsApp message to the assigned teammate from your Company Inbox line.
                </p>
              </div>
              <Switch
                id="form-notify-wa"
                checked={draft.notifyAgentWhatsapp}
                onCheckedChange={(checked) =>
                  onCommitDraftChange((prev) => ({
                    ...prev,
                    notifyAgentWhatsapp: checked,
                  }))
                }
              />
            </div>
          </div>
        )}
      </div>

      {/* After Submit */}
      <div className="space-y-3 rounded-xl border border-border/70 bg-card p-3.5">
        <h4 className="text-xs font-semibold">After someone submits</h4>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          {(
            [
              { key: "message", label: "Show thank-you message" },
              { key: "redirect", label: "Go to a webpage" },
              { key: "whatsapp", label: "Open WhatsApp" },
            ] as const
          ).map((opt) => (
            <label
              key={opt.key}
              className="flex cursor-pointer items-center gap-1.5"
            >
              <input
                type="radio"
                name="form-after-submit"
                checked={draft.afterSubmitAction === opt.key}
                onChange={() =>
                  onCommitDraftChange((prev) => ({
                    ...prev,
                    afterSubmitAction: opt.key as AfterSubmitAction,
                  }))
                }
              />
              <span>{opt.label}</span>
            </label>
          ))}
        </div>

        {draft.afterSubmitAction === "message" && (
          <div className="space-y-1">
            <Label className="text-[11px]">Success message</Label>
            <Textarea
              rows={2}
              value={draft.successMessage}
              onChange={(e) =>
                onCommitDraftChange((prev) => ({
                  ...prev,
                  successMessage: e.target.value,
                }))
              }
              className="text-xs"
            />
          </div>
        )}

        {draft.afterSubmitAction === "redirect" && (
          <div className="space-y-1">
            <Label className="text-[11px]">Redirect URL</Label>
            <Input
              value={draft.redirectUrl}
              onChange={(e) =>
                onCommitDraftChange((prev) => ({
                  ...prev,
                  redirectUrl: e.target.value,
                }))
              }
              placeholder="https://example.com/thank-you"
              className="h-8 text-xs"
            />
          </div>
        )}

        {draft.afterSubmitAction === "whatsapp" && (
          <div className="space-y-2.5 border-t pt-2.5">
            <div className="@container">
              <div className="grid grid-cols-1 gap-2.5 @[460px]:grid-cols-2">
                <div className="min-w-0 space-y-1">
                  <Label className="text-[11px]">
                    Company WhatsApp Channel
                  </Label>
                  <Select
                    value={draft.whatsappChannelId ?? "__custom__"}
                    onValueChange={(val) => {
                      if (val === "__custom__") {
                        onCommitDraftChange((prev) => ({
                          ...prev,
                          whatsappChannelId: undefined,
                        }));
                        return;
                      }
                      const chPhone = channelPhoneMap.get(val);
                      onCommitDraftChange((prev) => ({
                        ...prev,
                        whatsappChannelId: val as Id<"whatsappChannels">,
                        ...(chPhone ? { whatsappNumber: chPhone } : {}),
                      }));
                    }}
                  >
                    <SelectTrigger className="h-8 w-full min-w-0 text-xs">
                      <SelectValue placeholder="Workspace primary line" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__custom__">
                        Workspace primary / Fallback
                      </SelectItem>
                      {whatsappChannels.map((ch) => (
                        <SelectItem key={ch._id} value={ch._id}>
                          {ch.label}
                          {ch.phoneNumber ? ` (${ch.phoneNumber})` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="min-w-0 space-y-1">
                  <Label className="text-[11px]">
                    Fallback WhatsApp Number
                  </Label>
                  <Input
                    value={draft.whatsappNumber}
                    onChange={(e) =>
                      onCommitDraftChange((prev) => ({
                        ...prev,
                        whatsappNumber: e.target.value,
                      }))
                    }
                    placeholder="628123456789"
                    className="h-8 w-full min-w-0 text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-[11px]">
                Prefilled message (use {"{{name}}"} or {"{{estimate}}"})
              </Label>
              <Input
                value={draft.whatsappMessageTemplate}
                onChange={(e) =>
                  onCommitDraftChange((prev) => ({
                    ...prev,
                    whatsappMessageTemplate: e.target.value,
                  }))
                }
                placeholder="Hi {{name}}! Estimate: {{estimate}}"
                className="h-8 text-xs"
              />
            </div>
          </div>
        )}
      </div>

      {/* Privacy & Consent Checkboxes */}
      <div className="space-y-3 rounded-xl border border-border/70 bg-card p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold">
              Privacy &amp; Consent Checkboxes
            </p>
            <p className="text-[11px] text-muted-foreground">
              Separate, unchecked-by-default boxes with saved timestamps (Indonesia UU PDP / PP No. 33/2026).
            </p>
          </div>
          <Switch
            checked={draft.unbundledConsent.enabled}
            onCheckedChange={(checked) =>
              onCommitDraftChange((prev) => ({
                ...prev,
                unbundledConsent: {
                  ...prev.unbundledConsent,
                  enabled: checked,
                },
              }))
            }
          />
        </div>

        {draft.unbundledConsent.enabled && (
          <div className="space-y-2.5 border-t pt-2.5">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-[11px]">
                Require Service Processing Consent
              </Label>
              <Switch
                checked={draft.unbundledConsent.requireServiceConsent}
                onCheckedChange={(checked) =>
                  onCommitDraftChange((prev) => ({
                    ...prev,
                    unbundledConsent: {
                      ...prev.unbundledConsent,
                      requireServiceConsent: checked,
                    },
                  }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px]">Service Consent Text</Label>
              <Input
                value={draft.unbundledConsent.serviceConsentLabel}
                onChange={(e) =>
                  onCommitDraftChange((prev) => ({
                    ...prev,
                    unbundledConsent: {
                      ...prev.unbundledConsent,
                      serviceConsentLabel: e.target.value,
                    },
                  }))
                }
                className="h-8 text-xs"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <Label className="text-[11px]">
                Include Optional Marketing / WhatsApp Checkbox
              </Label>
              <Switch
                checked={draft.unbundledConsent.marketingConsentEnabled}
                onCheckedChange={(checked) =>
                  onCommitDraftChange((prev) => ({
                    ...prev,
                    unbundledConsent: {
                      ...prev.unbundledConsent,
                      marketingConsentEnabled: checked,
                    },
                  }))
                }
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <Label className="text-[11px]">
                Include Cross-Border AI Notice Checkbox (Art. 56)
              </Label>
              <Switch
                checked={draft.unbundledConsent.crossBorderConsentEnabled}
                onCheckedChange={(checked) =>
                  onCommitDraftChange((prev) => ({
                    ...prev,
                    unbundledConsent: {
                      ...prev.unbundledConsent,
                      crossBorderConsentEnabled: checked,
                    },
                  }))
                }
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
