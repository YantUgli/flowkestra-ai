import { useState } from "react";
import { useMutation } from "convex/react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Bug,
  CheckCircle2,
  FilePenLine,
  Lightbulb,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import type { SupportReportDraft } from "@/convex/schema/support.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";

export default function SupportReportDraftCard({
  messageId,
  draft,
  workspaceId,
}: {
  messageId: Id<"roomMessages">;
  draft: SupportReportDraft;
  workspaceId?: Id<"workspaces">;
}) {
  const resolveDraft = useMutation(api.rooms.resolveSupportReportDraft);
  const [editing, setEditing] = useState(false);
  const [editedMarkdown, setEditedMarkdown] = useState(draft.markdownBlock);
  const [busy, setBusy] = useState<"approve" | "dismiss" | null>(null);

  const isBug = draft.kind === "bug";
  const isPending = draft.status === "pending";
  const isApproved = draft.status === "approved";

  const handleDecision = async (decision: "approve" | "dismiss") => {
    setBusy(decision);
    try {
      await resolveDraft({
        messageId,
        draftId: draft.id,
        decision,
        ...(decision === "approve" && editing ? { editedMarkdown } : {}),
      });
      if (decision === "approve") {
        toast.success("Added to Support & Feedback report");
        setEditing(false);
      } else {
        toast.info("Report draft dismissed");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update support report draft."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mt-2 rounded-xl border border-border/80 bg-card/85 p-3 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge
            variant="outline"
            className={
              isBug
                ? "border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-400"
                : "border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-400"
            }
          >
            {isBug ? <Bug className="mr-1 size-3" /> : <Lightbulb className="mr-1 size-3" />}
            {isBug ? "Bug Report" : "Feature Request"}
          </Badge>
          {draft.severity && (
            <Badge variant="secondary" className="text-[10px] capitalize">
              {draft.severity}
            </Badge>
          )}
        </div>

        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
            isApproved
              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
              : isPending
                ? "bg-primary/15 text-primary"
                : "bg-muted text-muted-foreground"
          }`}
        >
          {isApproved && <CheckCircle2 className="size-3" />}
          {draft.status === "dismissed" && <XCircle className="size-3" />}
          {isApproved
            ? "Logged to Support & Feedback"
            : isPending
              ? "Pending approval"
              : "Dismissed"}
        </span>
      </div>

      <div className="mt-2 space-y-1">
        <p className="text-sm font-semibold text-foreground">{draft.title}</p>
        {(draft.pageTitle || draft.pagePath || draft.workspaceName) && (
          <p className="text-[11px] text-muted-foreground">
            Screen:{" "}
            {[draft.pageTitle, draft.pagePath, draft.workspaceName].filter(Boolean).join(" · ")}
          </p>
        )}
        {!editing ? (
          <>
            <p className="text-xs leading-relaxed text-foreground/90">{draft.summary}</p>
            {draft.stepsOrContext && (
              <p className="rounded-md bg-muted/50 px-2.5 py-1.5 text-xs text-muted-foreground whitespace-pre-wrap">
                {draft.stepsOrContext}
              </p>
            )}
            {draft.screenshotUrl && (
              <a
                href={draft.screenshotUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1.5 block overflow-hidden rounded-lg border border-border bg-muted/30"
              >
                <img
                  src={draft.screenshotUrl}
                  alt={draft.title}
                  className="max-h-40 w-full object-contain"
                />
              </a>
            )}
          </>
        ) : (
          <Textarea
            value={editedMarkdown}
            onChange={(e) => setEditedMarkdown(e.target.value)}
            rows={7}
            className="mt-1.5 font-mono text-[11px] leading-relaxed"
            aria-label="Edit support report Markdown"
          />
        )}
      </div>

      {isPending && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              if (!editing) setEditedMarkdown(draft.markdownBlock);
              setEditing((v) => !v);
            }}
            className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
          >
            <FilePenLine className="size-3" />
            {editing ? "Preview card" : "Edit entry"}
          </button>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy !== null}
              onClick={() => void handleDecision("dismiss")}
              className="h-7 cursor-pointer gap-1 px-2 text-xs text-muted-foreground"
            >
              {busy === "dismiss" ? <Spinner className="size-3" /> : <X className="size-3.5" />}
              Dismiss
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={busy !== null}
              onClick={() => void handleDecision("approve")}
              className="h-7 cursor-pointer gap-1.5 px-2.5 text-xs"
            >
              {busy === "approve" ? (
                <Spinner className="size-3" />
              ) : (
                <CheckCircle2 className="size-3.5" />
              )}
              Approve &amp; Add to Report
            </Button>
          </div>
        </div>
      )}

      {isApproved && workspaceId && (
        <div className="mt-2.5 flex justify-end">
          <Link
            to={`/w/${workspaceId}/support`}
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
          >
            Open Support &amp; Feedback
            <ArrowUpRight className="size-3.5" />
          </Link>
        </div>
      )}
    </div>
  );
}
