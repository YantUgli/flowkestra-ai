import { useState } from "react";
import { useAction } from "convex/react";
import { AlertCircle, CheckCircle2, History } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import {
  formatFriendlyDate,
  HISTORY_IMPORT_OPTIONS,
  type WorkspaceChannelItem,
} from "./whatsapp-shared.ts";

type HistoryImportCardProps = {
  channel: WorkspaceChannelItem;
  canManage: boolean;
  mode: "prompt" | "full";
};

export function HistoryImportCard({
  channel,
  canManage,
  mode,
}: HistoryImportCardProps) {
  const runHistoryImport = useAction(api.channels.runHistoryImport);
  const [selectedDays, setSelectedDays] = useState<0 | 30 | 60 | 90>(30);
  const [submitting, setSubmitting] = useState(false);

  const status = channel.historyImportStatus;
  const isCrm = channel.channelRole === "crm";

  if (channel.channelRole === "internal") {
    if (mode === "prompt") return null;
    return (
      <div className="rounded-xl border bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
        Chat history import is only for Customer CRM lines. Internal Team lines
        stay separate from customer records.
      </div>
    );
  }

  if (mode === "prompt" && !isCrm) return null;
  if (mode === "prompt" && !status) {
    if (channel.status !== "connected") return null;
    return (
      <div className="flex items-start gap-2.5 rounded-xl border bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
        <History className="mt-0.5 size-4 shrink-0" />
        <div className="space-y-0.5">
          <p className="font-medium text-foreground">
            No past chats ready to import yet
          </p>
          <p>
            If you just scanned the QR code, keep WhatsApp open on your phone
            for a moment. Once your phone shares recent 1-on-1 chats, the 30 /
            60 / 90-day import option will appear here (and in History &amp;
            Insights).
          </p>
        </div>
      </div>
    );
  }
  if (
    mode === "prompt" &&
    status !== "pending_choice" &&
    status !== "importing" &&
    status !== "completed"
  ) {
    return null;
  }

  const handleRun = async (days: 0 | 30 | 60 | 90) => {
    if (!canManage || submitting) return;
    setSubmitting(true);
    try {
      const res = await runHistoryImport({
        channelId: channel._id,
        windowDays: days,
      });
      if (days === 0) {
        toast.success("Skipped history import — starting fresh.");
      } else if (!res.ok) {
        toast.error(res.error || "Recent chat history is no longer available.");
      } else {
        toast.success(`Importing the last ${days} days of 1-on-1 customer chats.`);
      }
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not start chat import"));
    } finally {
      setSubmitting(false);
    }
  };

  if (status === "pending_choice" && isCrm) {
    const bufferCount = channel.historyBufferCount ?? 0;
    return (
      <div className="space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
        <div className="flex items-start gap-2.5">
          <History className="mt-0.5 size-4 shrink-0 text-primary" />
          <div className="min-w-0 space-y-0.5">
            <p className="text-sm font-semibold">
              {bufferCount > 0
                ? `Recent chats ready to import (${bufferCount} chat${bufferCount === 1 ? "" : "s"})`
                : "Recent chats ready to import"}
            </p>
            <p className="text-xs text-muted-foreground">
              Choose how far back to bring past customer conversations into your
              CRM inbox.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {HISTORY_IMPORT_OPTIONS.map((opt) => {
            const active = selectedDays === opt.days;
            return (
              <button
                key={opt.days}
                type="button"
                disabled={!canManage || submitting}
                onClick={() => setSelectedDays(opt.days)}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs transition-colors",
                  active
                    ? "border-primary/40 bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                    : "bg-background text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                  "disabled:cursor-not-allowed disabled:opacity-60",
                )}
              >
                <span>{opt.label}</span>
                {opt.days === 30 && (
                  <span className="text-[10px] font-normal opacity-75">
                    (Default)
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <p className="text-[11px] text-muted-foreground">
          1-on-1 customer chats only · Marked already read · Zero AI auto-replies
          or credits used.
        </p>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <Button
              type="button"
              size="sm"
              disabled={submitting}
              onClick={() => void handleRun(selectedDays)}
              className="h-8 cursor-pointer gap-1.5 text-xs"
            >
              {submitting && <Spinner className="size-3.5" />}
              <span>
                {selectedDays === 0 ? "Confirm Start Fresh" : "Import Chats"}
              </span>
            </Button>
            {selectedDays !== 0 && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={submitting}
                onClick={() => void handleRun(0)}
                className="h-8 cursor-pointer text-xs text-muted-foreground hover:text-foreground"
              >
                Skip &amp; Start Fresh
              </Button>
            )}
          </div>
        )}
      </div>
    );
  }

  if (status === "importing") {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-primary/25 bg-primary/5 p-4">
        <Spinner className="mt-0.5 size-4 shrink-0 text-primary" />
        <div className="space-y-0.5">
          <p className="text-sm font-medium">
            Importing recent customer chats...
          </p>
          <p className="text-xs text-muted-foreground">
            {channel.historyImportCount ?? 0} messages saved so far across{" "}
            {channel.historyImportChatsCount ?? 0} chats. Everything stays marked
            as read and won&apos;t trigger AI replies.
          </p>
        </div>
      </div>
    );
  }

  if (status === "completed") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-4 py-3">
        <div className="flex items-center gap-2.5 text-xs">
          <CheckCircle2 className="size-4 shrink-0 text-emerald-500" />
          <span>
            Imported{" "}
            <strong className="font-semibold">
              {channel.historyImportCount ?? 0}
            </strong>{" "}
            messages from{" "}
            <strong className="font-semibold">
              {channel.historyImportChatsCount ?? 0}
            </strong>{" "}
            chats
            {channel.lastHistoryImportAt
              ? ` · ${formatFriendlyDate(channel.lastHistoryImportAt)}`
              : ""}
          </span>
        </div>
        {channel.historyImportWindowDays ? (
          <Badge variant="outline" className="text-[10px] font-normal">
            Last {channel.historyImportWindowDays} days
          </Badge>
        ) : null}
      </div>
    );
  }

  if (mode === "full" && status === "skipped") {
    return (
      <div className="flex items-center gap-2.5 rounded-xl border bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
        <History className="size-4 shrink-0" />
        <span>
          Started fresh — only new customer messages after pairing are saved.
        </span>
      </div>
    );
  }

  if (mode === "full" && status === "unavailable") {
    return (
      <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/5 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
        <AlertCircle className="size-4 shrink-0" />
        <span>
          Temporary chat history is no longer available from the initial pairing.
          New incoming messages will still save automatically.
        </span>
      </div>
    );
  }

  if (mode === "full") {
    return (
      <div className="flex items-center gap-2.5 rounded-xl border bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
        <History className="size-4 shrink-0" />
        <span>
          {isCrm
            ? "After you link this number with QR for the first time, we'll offer a 1-step option to import recent 1-on-1 customer chats."
            : "This backup line will offer a 1-step chat history import once switched to Customer CRM and paired."}
        </span>
      </div>
    );
  }

  return null;
}
