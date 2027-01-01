import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  BookmarkCheck,
  BookmarkPlus,
  CheckCircle2,
  Trash2,
} from "lucide-react";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import {
  formatFriendlyDate,
  TRAINING_KIND_LABELS,
  type ChatReportItem,
} from "./whatsapp-shared.ts";

type WhatsappReportViewerProps = {
  workspaceId: Id<"workspaces">;
  report: ChatReportItem;
  canEdit: boolean;
  savingVault: boolean;
  sendingItemKey: string | null;
  onSaveToVault: (reportId: Id<"whatsappChatReports">) => void;
  onSendToMemory: (reportId: Id<"whatsappChatReports">, itemId: string) => void;
  onDelete: (reportId: Id<"whatsappChatReports">) => Promise<void>;
};

export function WhatsappReportViewer({
  workspaceId,
  report,
  canEdit,
  savingVault,
  sendingItemKey,
  onSaveToVault,
  onSendToMemory,
  onDelete,
}: WhatsappReportViewerProps) {
  return (
    <div className="space-y-5 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
        <div className="min-w-0 space-y-1">
          <h3 className="text-base font-semibold">{report.title}</h3>
          <p className="text-xs text-muted-foreground">
            {formatFriendlyDate(report.startDate)} –{" "}
            {formatFriendlyDate(report.endDate)}
            {report.departmentFilter ? ` · ${report.departmentFilter}` : ""} ·{" "}
            {report.conversationCount} conversations · {report.messageCount}{" "}
            messages
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {report.savedDocId ? (
            <Button
              asChild
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 border-emerald-500/30 bg-emerald-500/5 text-xs text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300"
            >
              <Link to={`/w/${workspaceId}/knowledge`}>
                <BookmarkCheck className="size-3.5" />
                <span>Saved in Vault ✓</span>
                <ArrowUpRight className="size-3" />
              </Link>
            </Button>
          ) : (
            canEdit && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={savingVault}
                onClick={() => onSaveToVault(report._id)}
                className="h-8 cursor-pointer gap-1.5 text-xs"
              >
                {savingVault ? (
                  <Spinner className="size-3.5" />
                ) : (
                  <BookmarkPlus className="size-3.5" />
                )}
                <span>Save to Company Vault</span>
              </Button>
            )
          )}

          {canEdit && (
            <ConfirmDeleteButton
              itemName={report.title}
              itemType="Chat Insights report"
              size="sm"
              variant="ghost"
              className="h-8 cursor-pointer gap-1 text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              onConfirm={() => onDelete(report._id)}
            >
              <Trash2 className="size-3.5" />
              <span>Delete</span>
            </ConfirmDeleteButton>
          )}
        </div>
      </div>

      <div className="space-y-3">
        <div className="space-y-1">
          <h4 className="text-xs font-semibold text-muted-foreground">
            Executive Summary
          </h4>
          <p className="text-sm leading-relaxed">{report.executiveSummary}</p>
        </div>
        {report.sentimentNote && (
          <div className="rounded-lg border bg-muted/20 px-3.5 py-2.5 text-xs">
            <span className="font-semibold">Customer Sentiment: </span>
            <span className="text-muted-foreground">{report.sentimentNote}</span>
          </div>
        )}
      </div>

      {report.topQuestions.length > 0 && (
        <div className="space-y-2 border-t pt-4">
          <h4 className="text-xs font-semibold text-muted-foreground">
            Top Customer Questions
          </h4>
          <div className="space-y-2">
            {report.topQuestions.map((q, i) => (
              <div
                key={`${q.question}-${i}`}
                className="rounded-lg border bg-background/60 px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium">{q.question}</p>
                  <Badge variant="secondary" className="shrink-0 text-[10px]">
                    {q.count}×
                  </Badge>
                </div>
                {q.example && (
                  <p className="mt-1 italic text-muted-foreground">
                    &ldquo;{q.example}&rdquo;
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {(report.objections.length > 0 || report.buyingSignals.length > 0) && (
        <div className="grid grid-cols-1 gap-4 border-t pt-4 @[520px]:grid-cols-2">
          {report.objections.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-muted-foreground">
                Common Objections
              </h4>
              <div className="space-y-2">
                {report.objections.map((o, i) => (
                  <div
                    key={`${o.theme}-${i}`}
                    className="space-y-0.5 rounded-lg border bg-background/60 p-3 text-xs"
                  >
                    <p className="font-medium">{o.theme}</p>
                    {o.impact && (
                      <p className="text-muted-foreground">{o.impact}</p>
                    )}
                    {o.example && (
                      <p className="pt-0.5 italic text-muted-foreground">
                        &ldquo;{o.example}&rdquo;
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {report.buyingSignals.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-muted-foreground">
                Buying Signals
              </h4>
              <div className="space-y-2">
                {report.buyingSignals.map((s, i) => (
                  <div
                    key={`${s.theme}-${i}`}
                    className="space-y-0.5 rounded-lg border bg-background/60 p-3 text-xs"
                  >
                    <p className="font-medium">{s.theme}</p>
                    {s.example && (
                      <p className="pt-0.5 italic text-muted-foreground">
                        &ldquo;{s.example}&rdquo;
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {report.trendsAndMentions.length > 0 && (
        <div className="space-y-2 border-t pt-4">
          <h4 className="text-xs font-semibold text-muted-foreground">
            Emerging Trends &amp; Mentions
          </h4>
          <div className="grid grid-cols-1 gap-2 @[520px]:grid-cols-2">
            {report.trendsAndMentions.map((t, i) => (
              <div
                key={`${t.topic}-${i}`}
                className="rounded-lg border bg-background/60 p-3 text-xs"
              >
                <p className="font-medium">{t.topic}</p>
                <p className="mt-0.5 text-muted-foreground">{t.detail}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {report.suggestedTraining.length > 0 && (
        <div className="space-y-2.5 border-t pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-semibold text-muted-foreground">
              Suggested AI Training Items
            </h4>
            <Link
              to={`/w/${workspaceId}/knowledge?tab=memory`}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
            >
              <span>Open Memory Review</span>
              <ArrowUpRight className="size-3" />
            </Link>
          </div>
          <div className="space-y-2">
            {report.suggestedTraining.map((item) => {
              const busy = sendingItemKey === `${report._id}:${item.id}`;
              return (
                <div
                  key={item.id}
                  className="space-y-2 rounded-lg border bg-background/60 p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <Badge
                        variant="outline"
                        className="text-[10px] font-normal"
                      >
                        {TRAINING_KIND_LABELS[item.kind]}
                      </Badge>
                      <p className="pt-0.5 text-sm font-medium">{item.title}</p>
                    </div>
                    {item.sentToMemory ? (
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="size-3" />
                          Sent for Review ✓
                        </span>
                        <Link
                          to={`/w/${workspaceId}/knowledge?tab=memory`}
                          className="text-[11px] font-medium text-primary hover:underline"
                        >
                          Review
                        </Link>
                      </div>
                    ) : (
                      canEdit && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => onSendToMemory(report._id, item.id)}
                          className="h-7 shrink-0 cursor-pointer gap-1.5 text-[11px]"
                        >
                          {busy && <Spinner className="size-3" />}
                          <span>Send to Memory Review</span>
                        </Button>
                      )
                    )}
                  </div>
                  <p className="leading-relaxed text-muted-foreground">
                    {item.content}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
