import { useState } from "react";
import { AlertTriangle, Info, Plus, RefreshCw, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import {
  formatDelayRangeLabel,
  formatEstimatedDuration,
  formatMetaCostUsd,
  type BroadcastConfirmPreview,
  type BroadcastTemplateItem,
} from "./broadcasts-helpers.ts";

export function ConfirmBroadcastDialog({
  open,
  onOpenChange,
  broadcastName,
  channelLabel,
  plannedCount,
  totalMatchedCount,
  excludedOptOutCount,
  intervalSeconds,
  naturalPace,
  followUpCount,
  previewText,
  sampleRecipientName,
  preview,
  isLaunching = false,
  willQueueForTomorrow = false,
  onOpenTemplates,
  onConfirmSend,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  broadcastName: string;
  channelLabel: string;
  plannedCount: number;
  totalMatchedCount: number;
  excludedOptOutCount: number;
  intervalSeconds: number;
  naturalPace: boolean;
  followUpCount: number;
  previewText: string;
  sampleRecipientName: string;
  preview?: BroadcastConfirmPreview | null;
  isLaunching?: boolean;
  willQueueForTomorrow?: boolean;
  onOpenTemplates?: () => void;
  onConfirmSend: () => void;
}) {
  const displayEligible = preview ? preview.eligibleCount : totalMatchedCount;
  const displayOptOut = preview
    ? preview.excludedOptOutCount
    : excludedOptOutCount;
  const rollOverCount = preview
    ? preview.willRollOverCount
    : Math.max(0, totalMatchedCount - plannedCount);
  const requiresApprovedTemplate = Boolean(preview?.requiresApprovedTemplate);
  const queuedAllForTomorrow =
    willQueueForTomorrow ||
    (displayEligible > 0 && rollOverCount >= displayEligible);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Confirm Broadcast</DialogTitle>
          <DialogDescription>
            Review these details before your WhatsApp broadcast runs in the
            background.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2.5 rounded-xl border border-border/70 bg-muted/20 p-4 text-xs">
            <div className="flex items-start justify-between gap-4">
              <span className="text-muted-foreground">Broadcast Name</span>
              <span className="text-right font-medium text-foreground">
                {broadcastName}
              </span>
            </div>
            <div className="flex items-start justify-between gap-4">
              <span className="text-muted-foreground">WhatsApp Line</span>
              <span className="text-right font-medium text-foreground">
                {channelLabel}
              </span>
            </div>
            <div className="flex items-start justify-between gap-4">
              <span className="text-muted-foreground">Recipients</span>
              <div className="text-right">
                <p className="font-medium text-foreground tabular-nums">
                  {displayEligible} contact{displayEligible === 1 ? "" : "s"}
                </p>
                {displayOptOut > 0 && (
                  <p className="text-[11px] text-muted-foreground">
                    {displayOptOut} opted-out skipped
                  </p>
                )}
              </div>
            </div>
            {preview?.isMetaChannel && (
              <>
                <div className="flex items-start justify-between gap-4">
                  <span className="text-muted-foreground">
                    Free Window ($0)
                  </span>
                  <span className="text-right font-medium text-foreground tabular-nums">
                    {preview.freeWindowCount} contact
                    {preview.freeWindowCount === 1 ? "" : "s"}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <span className="text-muted-foreground">Paid Template</span>
                  <div className="text-right">
                    <p className="font-medium text-foreground tabular-nums">
                      {preview.paidTemplateCount} contact
                      {preview.paidTemplateCount === 1 ? "" : "s"} · est.{" "}
                      {formatMetaCostUsd(preview.estimatedMetaCostCents)} Meta
                      pass-through ($0 platform markup)
                    </p>
                    {preview.selectedTemplateName && (
                      <p className="text-[11px] text-muted-foreground">
                        Template: {preview.selectedTemplateName}
                      </p>
                    )}
                  </div>
                </div>
              </>
            )}
            <div className="flex items-start justify-between gap-4">
              <span className="text-muted-foreground">Safety Pace</span>
              <span className="text-right font-medium text-foreground">
                {formatDelayRangeLabel(intervalSeconds, naturalPace)} · Est.{" "}
                {formatEstimatedDuration(displayEligible, intervalSeconds)}
              </span>
            </div>
            <div className="flex items-start justify-between gap-4">
              <span className="text-muted-foreground">Follow-ups</span>
              <span className="text-right font-medium text-foreground">
                {followUpCount > 0
                  ? `${followUpCount} timed step${followUpCount === 1 ? "" : "s"} (stops on reply or STOP)`
                  : "None"}
              </span>
            </div>
          </div>

          {requiresApprovedTemplate && (
            <div className="flex items-start justify-between gap-3 rounded-xl border border-amber-500/45 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-800 dark:text-amber-300">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  Some recipients are outside the free reply window. Pick an
                  approved Meta template before sending.
                </span>
              </div>
              {onOpenTemplates && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    onOpenChange(false);
                    onOpenTemplates();
                  }}
                  className="h-7 shrink-0 cursor-pointer text-[11px]"
                >
                  Open Templates
                </Button>
              )}
            </div>
          )}

          {rollOverCount > 0 && !requiresApprovedTemplate && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-700 dark:text-amber-300">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              <span>
                {queuedAllForTomorrow
                  ? `Today's daily quota is full. All ${displayEligible} contact${displayEligible === 1 ? "" : "s"} will be queued and auto-resume tomorrow morning.`
                  : `Today's quota covers the first batch. The remaining ${rollOverCount} contact${rollOverCount === 1 ? "" : "s"} will auto-resume tomorrow morning.`}
              </span>
            </div>
          )}

          <div className="space-y-1.5 rounded-xl border border-border/70 bg-background p-3.5">
            <div className="text-[11px] font-medium text-muted-foreground">
              Preview for {sampleRecipientName}
            </div>
            <p className="line-clamp-5 whitespace-pre-wrap break-words text-xs leading-relaxed text-foreground">
              {previewText}
            </p>
          </div>

          <p className="text-[11px] text-muted-foreground">
            Runs in background — safe to close this tab once started.
          </p>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="cursor-pointer"
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={
              requiresApprovedTemplate || isLaunching || displayEligible === 0
            }
            onClick={() => {
              onOpenChange(false);
              onConfirmSend();
            }}
            className="cursor-pointer gap-1.5"
          >
            <Send className="size-3.5" />
            <span>
              {queuedAllForTomorrow
                ? `Queue for Tomorrow (${displayEligible})`
                : `Send to ${displayEligible} Contact${displayEligible === 1 ? "" : "s"}`}
            </span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function BroadcastTemplatesDialog({
  open,
  onOpenChange,
  templates,
  selectedTemplateId,
  syncingTemplates,
  isMetaChannel = false,
  syncingMetaTemplates = false,
  onSaveTemplate,
  onDeleteTemplate,
  onSyncStarterDrafts,
  onSyncMetaTemplates,
  onUseTemplate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  templates: BroadcastTemplateItem[];
  selectedTemplateId: Id<"crmTemplates"> | null;
  syncingTemplates: boolean;
  isMetaChannel?: boolean;
  syncingMetaTemplates?: boolean;
  onSaveTemplate: (draft: {
    name: string;
    category: "marketing" | "utility" | "service";
    body: string;
    status: "draft";
  }) => Promise<void>;
  onDeleteTemplate: (templateId: Id<"crmTemplates">) => Promise<void>;
  onSyncStarterDrafts: () => Promise<void>;
  onSyncMetaTemplates?: () => Promise<void>;
  onUseTemplate?: (template: BroadcastTemplateItem) => void;
}) {
  const [newTplName, setNewTplName] = useState("");
  const [newTplCategory, setNewTplCategory] = useState<
    "marketing" | "utility" | "service"
  >("utility");
  const [newTplBody, setNewTplBody] = useState("");
  const [savingTemplate, setSavingTemplate] = useState(false);

  const handleSave = async () => {
    if (!newTplName.trim() || !newTplBody.trim()) return;
    setSavingTemplate(true);
    try {
      await onSaveTemplate({
        name: newTplName.trim(),
        category: newTplCategory,
        body: newTplBody.trim(),
        status: "draft",
      });
      setNewTplName("");
      setNewTplBody("");
      toast.success("Template draft saved");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save template draft"));
    } finally {
      setSavingTemplate(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Message Templates</DialogTitle>
          <DialogDescription>
            Save reusable WhatsApp message drafts using{" "}
            <code>{"{{name}}"}</code> and <code>{"{{company}}"}</code>.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-start gap-2 rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0 text-primary" />
          <span>
            {isMetaChannel
              ? "Official Meta Cloud API line active — sync your Meta-approved templates below to send broadcasts outside the 24h window."
              : "Local drafts for fast reuse — verify Meta Business Manager approval if your line uses the official WhatsApp API."}
          </span>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
          <div className="grid gap-3 rounded-xl border border-border/70 bg-muted/20 p-3.5 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="bc-tpl-name" className="text-xs">
                Template Name
              </Label>
              <Input
                id="bc-tpl-name"
                value={newTplName}
                onChange={(e) => setNewTplName(e.target.value)}
                placeholder="e.g. Weekend Promo"
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Category</Label>
              <Select
                value={newTplCategory}
                onValueChange={(v) =>
                  setNewTplCategory(v as "marketing" | "utility" | "service")
                }
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="utility">Utility</SelectItem>
                  <SelectItem value="marketing">Marketing</SelectItem>
                  <SelectItem value="service">Service</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="bc-tpl-body" className="text-xs">
                Message Text
              </Label>
              <Textarea
                id="bc-tpl-body"
                rows={3}
                value={newTplBody}
                onChange={(e) => setNewTplBody(e.target.value)}
                placeholder="Hi {{name}}, quick update for {{company}}..."
                className="text-xs"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {isMetaChannel && onSyncMetaTemplates && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={syncingMetaTemplates}
                    onClick={() => void onSyncMetaTemplates()}
                    className="h-8 cursor-pointer gap-1.5 text-xs"
                  >
                    <RefreshCw
                      className={`size-3.5${syncingMetaTemplates ? " animate-spin" : ""}`}
                    />
                    <span>
                      {syncingMetaTemplates ? "Syncing..." : "Sync from Meta"}
                    </span>
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={syncingTemplates}
                  onClick={() => void onSyncStarterDrafts()}
                  className="h-8 cursor-pointer gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  <Sparkles className="size-3.5" />
                  <span>
                    {syncingTemplates ? "Adding..." : "Add Starter Drafts"}
                  </span>
                </Button>
              </div>
              <Button
                type="button"
                size="sm"
                disabled={
                  savingTemplate || !newTplName.trim() || !newTplBody.trim()
                }
                onClick={() => void handleSave()}
                className="h-8 cursor-pointer gap-1.5 text-xs"
              >
                <Plus className="size-3.5" />
                <span>{savingTemplate ? "Saving..." : "Save Draft"}</span>
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            {templates.length === 0 ? (
              <p className="py-5 text-center text-xs text-muted-foreground">
                No templates yet. Save a draft above or add starter drafts.
              </p>
            ) : (
              templates.map((tpl) => {
                const isSelected = selectedTemplateId === tpl._id;
                const metaStatusBadge = tpl.metaStatus
                  ? tpl.metaStatus === "APPROVED"
                    ? {
                        label: "Approved",
                        className:
                          "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                      }
                    : tpl.metaStatus === "PENDING"
                      ? {
                          label: "Pending",
                          className:
                            "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
                        }
                      : tpl.metaStatus === "REJECTED"
                        ? {
                            label: "Rejected",
                            className:
                              "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
                          }
                        : {
                            label:
                              tpl.metaStatus === "PAUSED"
                                ? "Paused"
                                : "Disabled",
                            className:
                              "border-border bg-muted/50 text-muted-foreground",
                          }
                  : null;
                return (
                  <div
                    key={tpl._id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-border/70 bg-card p-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-medium text-foreground">
                          {tpl.name}
                        </span>
                        <Badge
                          variant="outline"
                          className="text-[10px] capitalize"
                        >
                          {tpl.category}
                        </Badge>
                        {metaStatusBadge ? (
                          <Badge
                            variant="outline"
                            title={
                              tpl.metaStatus === "REJECTED"
                                ? tpl.rejectionReason
                                : undefined
                            }
                            className={`text-[10px] ${metaStatusBadge.className}`}
                          >
                            {metaStatusBadge.label}
                          </Badge>
                        ) : (
                          <Badge
                            variant={isSelected ? "default" : "secondary"}
                            className="text-[10px] capitalize"
                          >
                            {tpl.status}
                          </Badge>
                        )}
                      </div>
                      <p className="whitespace-pre-wrap text-xs text-muted-foreground">
                        {tpl.body}
                      </p>
                      {tpl.metaStatus === "REJECTED" && tpl.rejectionReason && (
                        <p className="text-[11px] text-rose-600/90 dark:text-rose-400/90">
                          Meta reason: {tpl.rejectionReason}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {onUseTemplate && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            onUseTemplate(tpl);
                            onOpenChange(false);
                          }}
                          className="h-8 cursor-pointer px-2.5 text-xs"
                        >
                          Use
                        </Button>
                      )}
                      <ConfirmDeleteButton
                        itemType="template"
                        itemName={tpl.name}
                        onConfirm={() => onDeleteTemplate(tpl._id)}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
