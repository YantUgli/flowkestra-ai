import { useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { FileBarChart2, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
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
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import { HistoryImportCard } from "./whatsapp-history-import-card.tsx";
import { WhatsappReportViewer } from "./whatsapp-report-viewer.tsx";
import {
  formatFriendlyDate,
  getPresetDateRange,
  type ChannelDetail,
  type ChatReportItem,
  type InsightsPreset,
  type WorkspaceChannelItem,
} from "./whatsapp-shared.ts";

type WhatsappHistoryInsightsPanelProps = {
  workspaceId: Id<"workspaces">;
  selectedChannel: WorkspaceChannelItem | null;
  detail: ChannelDetail | null | undefined;
  crmEligibleChannels: WorkspaceChannelItem[];
  canManage: boolean;
  canEdit: boolean;
};

const PRESET_CHIPS: Array<{ value: InsightsPreset; label: string }> = [
  { value: "30d", label: "Last 30 days" },
  { value: "60d", label: "Last 60 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "custom", label: "Custom" },
];

export default function WhatsappHistoryInsightsPanel({
  workspaceId,
  selectedChannel,
  detail,
  crmEligibleChannels,
  canManage,
  canEdit,
}: WhatsappHistoryInsightsPanelProps) {
  const initialRange = getPresetDateRange("30d");
  const [preset, setPreset] = useState<InsightsPreset>("30d");
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [filterChannelId, setFilterChannelId] = useState<string>("all");
  const [customTitle, setCustomTitle] = useState("");
  const [generating, setGenerating] = useState(false);
  const [activeReportId, setActiveReportId] = useState<string | null>(null);
  const [savingVaultId, setSavingVaultId] = useState<string | null>(null);
  const [sendingItemKey, setSendingItemKey] = useState<string | null>(null);

  const generateReport = useAction(api.whatsapp_insights.generateChatReport);
  const deleteReport = useMutation(api.whatsapp_insights.deleteChatReport);
  const saveReportToVault = useMutation(api.whatsapp_insights.saveReportToVault);
  const sendToMemory = useMutation(
    api.whatsapp_insights.sendTrainingItemToMemory,
  );

  const validDates = Boolean(startDate && endDate && startDate <= endDate);
  const resolvedFilterChannelId =
    filterChannelId !== "all" &&
    crmEligibleChannels.some((c) => c._id === filterChannelId)
      ? (filterChannelId as Id<"whatsappChannels">)
      : undefined;

  const preview = useQuery(
    api.whatsapp_insights.previewChatReportRange,
    validDates
      ? {
          workspaceId,
          ...(resolvedFilterChannelId
            ? { channelId: resolvedFilterChannelId }
            : {}),
          startDate,
          endDate,
        }
      : "skip",
  );

  const reports = useQuery(api.whatsapp_insights.listChatReports, {
    workspaceId,
  });

  const activeReport: ChatReportItem | null =
    reports && reports.length > 0
      ? (reports.find((r) => r._id === activeReportId) ?? reports[0]!)
      : null;

  const handleSelectPreset = (next: InsightsPreset) => {
    setPreset(next);
    if (next === "30d" || next === "60d" || next === "90d") {
      const range = getPresetDateRange(next);
      setStartDate(range.startDate);
      setEndDate(range.endDate);
    }
  };

  const handleGenerate = async () => {
    if (!canEdit || !validDates || generating) return;
    setGenerating(true);
    try {
      const res = await generateReport({
        workspaceId,
        ...(resolvedFilterChannelId
          ? { channelId: resolvedFilterChannelId }
          : {}),
        rangePreset: preset,
        startDate,
        endDate,
        ...(customTitle.trim() ? { title: customTitle.trim() } : {}),
      });
      setActiveReportId(res.reportId);
      setCustomTitle("");
      toast.success(
        `Report ready — analyzed ${res.conversationCount} chats (${res.messageCount} messages).`,
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not generate insights report"));
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveToVault = async (reportId: Id<"whatsappChatReports">) => {
    if (!canEdit || savingVaultId) return;
    setSavingVaultId(reportId);
    try {
      const res = await saveReportToVault({ reportId });
      toast.success(
        res.alreadySaved
          ? "Already saved in Company Vault."
          : "Report saved to Company Vault.",
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save report to Vault"));
    } finally {
      setSavingVaultId(null);
    }
  };

  const handleSendToMemory = async (
    reportId: Id<"whatsappChatReports">,
    itemId: string,
  ) => {
    if (!canEdit || sendingItemKey) return;
    const key = `${reportId}:${itemId}`;
    setSendingItemKey(key);
    try {
      const res = await sendToMemory({ reportId, itemId });
      toast.success(
        res.alreadySent
          ? "Already sent for Memory review."
          : "Sent to Company Vault > Memory for review.",
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not send item for review"));
    } finally {
      setSendingItemKey(null);
    }
  };

  const handleDeleteReport = async (reportId: Id<"whatsappChatReports">) => {
    await deleteReport({ reportId });
    if (activeReportId === reportId) {
      setActiveReportId(null);
    }
    toast.success("Chat report deleted");
  };

  return (
    <div className="space-y-4">
      {selectedChannel && (
        <HistoryImportCard
          channel={selectedChannel}
          canManage={canManage}
          mode="full"
        />
      )}

      {/* Date-Range Chat Insights & AI Training Summary */}
      <div className="space-y-4 rounded-xl border bg-card p-5">
        <div className="space-y-1">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <FileBarChart2 className="size-4 text-primary" />
            <span>Chat Insights &amp; AI Training Summary</span>
          </h3>
          <p className="text-xs text-muted-foreground">
            Spot recurring customer questions, objections, buying signals, and
            ready-to-review AI training tips from any date range.
          </p>
        </div>

        {/* Preset chips + Line filter */}
        <div className="flex flex-col gap-2.5 @[620px]:flex-row @[620px]:items-center @[620px]:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {PRESET_CHIPS.map((chip) => (
              <button
                key={chip.value}
                type="button"
                onClick={() => handleSelectPreset(chip.value)}
                className={cn(
                  "h-8 shrink-0 cursor-pointer rounded-lg border px-2.5 text-xs whitespace-nowrap transition-colors",
                  preset === chip.value
                    ? "border-primary/40 bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                    : "bg-background text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                )}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <Select value={filterChannelId} onValueChange={setFilterChannelId}>
            <SelectTrigger className="h-8 w-full shrink-0 text-xs @[620px]:w-52">
              <SelectValue placeholder="All Customer CRM Lines" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">
                All Customer CRM Lines
              </SelectItem>
              {crmEligibleChannels.map((c) => (
                <SelectItem key={c._id} value={c._id} className="text-xs">
                  {c.label}
                  {c.department ? ` (${c.department})` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Date pickers + Optional title */}
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 @[420px]:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="wa-insights-start" className="text-[11px] font-medium">
                Start Date
              </Label>
              <Input
                id="wa-insights-start"
                type="date"
                value={startDate}
                max={endDate || undefined}
                onChange={(e) => {
                  setPreset("custom");
                  setStartDate(e.target.value);
                }}
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="wa-insights-end" className="text-[11px] font-medium">
                End Date
              </Label>
              <Input
                id="wa-insights-end"
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => {
                  setPreset("custom");
                  setEndDate(e.target.value);
                }}
                className="h-8 text-xs"
              />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="wa-insights-title" className="text-[11px] font-medium">
              Report Name (Optional)
            </Label>
            <Input
              id="wa-insights-title"
              value={customTitle}
              maxLength={120}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="e.g. Q4 Sales FAQ Review"
              className="h-8 text-xs"
            />
          </div>
        </div>

        {/* Live preview + Generate action */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
          <div className="min-w-0 space-y-0.5">
            {!validDates ? (
              <p className="text-xs text-destructive">
                Start date must be on or before end date.
              </p>
            ) : preview === undefined ? (
              <p className="text-xs text-muted-foreground">
                Checking conversations in this range...
              </p>
            ) : (
              <p className="text-xs text-foreground">
                Found{" "}
                <strong className="font-semibold">
                  {preview.conversationCount}
                </strong>{" "}
                conversation{preview.conversationCount === 1 ? "" : "s"} ·{" "}
                <strong className="font-semibold">{preview.messageCount}</strong>{" "}
                message{preview.messageCount === 1 ? "" : "s"}{" "}
                <span className="text-muted-foreground">
                  (internal notes &amp; team lines excluded)
                </span>
                {(preview.excludedCampaignCount ?? 0) > 0 && (
                  <span className="text-muted-foreground">
                    {" "}
                    · {preview.excludedCampaignCount} quick promo{" "}
                    {preview.excludedCampaignCount === 1 ? "reply" : "replies"}{" "}
                    skipped
                  </span>
                )}
                {preview.truncated && (
                  <span className="text-muted-foreground">
                    {" "}
                    · showing latest sample
                  </span>
                )}
              </p>
            )}
            <p className="text-[11px] text-muted-foreground">
              Uses Light AI credits to summarize anonymized customer messages.
            </p>
          </div>

          {canEdit && (
            <Button
              type="button"
              size="sm"
              disabled={
                !validDates ||
                generating ||
                !preview ||
                preview.messageCount === 0
              }
              onClick={() => void handleGenerate()}
              className="cursor-pointer gap-1.5"
            >
              {generating ? (
                <Spinner className="size-3.5" />
              ) : (
                <Sparkles className="size-3.5" />
              )}
              <span>{generating ? "Generating..." : "Generate Report"}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Saved Reports List + Viewer */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <h4 className="text-xs font-semibold text-muted-foreground">
            Saved Reports
            {reports ? ` (${reports.length})` : ""}
          </h4>
        </div>

        {reports === undefined ? (
          <Skeleton className="h-24 w-full" />
        ) : reports.length === 0 ? (
          <div className="rounded-xl border border-dashed bg-muted/10 px-4 py-8 text-center text-xs text-muted-foreground">
            No saved reports yet. Pick a date range above and click{" "}
            <strong>Generate Report</strong> to turn customer chats into clear
            business insights.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="divide-y rounded-xl border bg-card">
              {reports.map((report) => {
                const selected = activeReport?._id === report._id;
                return (
                  <div
                    key={report._id}
                    className={cn(
                      "group flex items-center justify-between gap-3 px-4 py-2.5 transition-colors",
                      selected
                        ? "bg-sidebar-accent shadow-[inset_2.5px_0_0_var(--primary)]"
                        : "hover:bg-foreground/5",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveReportId(report._id)}
                      className="min-w-0 flex-1 cursor-pointer text-left"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-medium">
                          {report.title}
                        </span>
                        {report.departmentFilter && (
                          <Badge
                            variant="outline"
                            className="text-[10px] font-normal"
                          >
                            {report.departmentFilter}
                          </Badge>
                        )}
                        {report.savedDocId && (
                          <Badge
                            variant="outline"
                            className="border-emerald-500/30 bg-emerald-500/10 text-[10px] text-emerald-700 dark:text-emerald-300"
                          >
                            In Vault
                          </Badge>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {formatFriendlyDate(report.startDate)} –{" "}
                        {formatFriendlyDate(report.endDate)} ·{" "}
                        {report.conversationCount} chats · {report.messageCount}{" "}
                        messages
                      </p>
                    </button>

                    {canEdit && (
                      <ConfirmDeleteButton
                        itemName={report.title}
                        itemType="Chat Insights report"
                        size="icon"
                        variant="ghost"
                        className="size-7 shrink-0 cursor-pointer text-muted-foreground opacity-70 transition-opacity hover:text-destructive group-hover:opacity-100"
                        onConfirm={() => handleDeleteReport(report._id)}
                      >
                        <Trash2 className="size-3.5" />
                      </ConfirmDeleteButton>
                    )}
                  </div>
                );
              })}
            </div>

            {activeReport && (
              <WhatsappReportViewer
                workspaceId={workspaceId}
                report={activeReport}
                canEdit={canEdit}
                savingVault={savingVaultId === activeReport._id}
                sendingItemKey={sendingItemKey}
                onSaveToVault={(id) => void handleSaveToVault(id)}
                onSendToMemory={(reportId, itemId) =>
                  void handleSendToMemory(reportId, itemId)
                }
                onDelete={handleDeleteReport}
              />
            )}
          </div>
        )}
      </div>

      {/* Recent Activity Log for Selected Line */}
      {selectedChannel &&
        detail?.recentMessages &&
        detail.recentMessages.length > 0 && (
          <div className="space-y-2.5 rounded-xl border bg-card p-5">
            <h4 className="text-sm font-semibold">Recent Line Activity</h4>
            <div className="max-h-60 divide-y overflow-y-auto rounded-lg border">
              {detail.recentMessages.map((m) => (
                <div
                  key={m._id}
                  className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="font-medium">
                      {m.role === "assistant"
                        ? "AI Reply"
                        : m.senderName || m.remoteJid.split("@")[0]}
                    </p>
                    <p className="line-clamp-2 text-muted-foreground">
                      {m.content || m.note}
                    </p>
                  </div>
                  <Badge
                    variant={m.status === "replied" ? "secondary" : "outline"}
                    className="shrink-0 text-[10px]"
                  >
                    {m.note || m.status}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        )}
    </div>
  );
}
