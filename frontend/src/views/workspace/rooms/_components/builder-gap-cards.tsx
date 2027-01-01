import { useState } from "react";
import { useMutation } from "convex/react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Wrench,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { BuilderGapRef, BuilderGapStatus } from "@/convex/schema/builder_gaps.ts";
import { BUILDER_GAP_MODULE_LABELS } from "@/convex/lib/builder_gap.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/lib/errors.ts";

function severityBadgeClass(severity: BuilderGapRef["severity"]): string {
  switch (severity) {
    case "critical":
      return "border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-400";
    case "high":
      return "border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-400";
    case "medium":
      return "border-border bg-muted/60 text-muted-foreground";
  }
}

function statusPillLabel(status: BuilderGapStatus): string {
  switch (status) {
    case "open":
      return "Logged for Agy";
    case "planned":
      return "Planned";
    case "built":
      return "Built";
    case "verified":
      return "Verified";
    case "dismissed":
      return "Dismissed";
  }
}

function statusPillClass(status: BuilderGapStatus): string {
  switch (status) {
    case "verified":
    case "built":
      return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400";
    case "planned":
      return "bg-primary/15 text-primary";
    case "dismissed":
      return "bg-muted text-muted-foreground";
    case "open":
      return "bg-primary/12 text-primary";
  }
}

export default function BuilderGapCards({
  refs,
}: {
  refs?: BuilderGapRef[];
}) {
  const updateTicket = useMutation(api.builder_gaps.updateTicket);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!refs || refs.length === 0) return null;

  const handleDismiss = async (ref: BuilderGapRef) => {
    setBusyId(ref.ticketId);
    try {
      await updateTicket({ ticketId: ref.ticketId, status: "dismissed" });
      toast.info("Builder gap dismissed");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not dismiss builder gap."));
    } finally {
      setBusyId(null);
    }
  };

  const handleCopy = async (ref: BuilderGapRef) => {
    const modLabel = BUILDER_GAP_MODULE_LABELS[ref.module] ?? ref.module;
    const text = [
      `# Builder Gap Ticket for Agy`,
      `## [${ref.severity.toUpperCase()}] ${ref.title}`,
      `- **Module:** ${modLabel} | **Status:** ${ref.status}`,
      `- **Ticket ID:** \`${ref.ticketId}\``,
      `- **Missing Capability:** ${ref.missingCapability}`,
      ``,
      `Check \`builderGapTickets\` in local Convex for full goal & repro details, then propose a build plan.`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(ref.ticketId);
      toast.success("Copied gap brief for Agy");
      window.setTimeout(() => setCopiedId((prev) => (prev === ref.ticketId ? null : prev)), 1800);
    } catch {
      toast.error("Could not copy to clipboard");
    }
  };

  return (
    <div className="mt-2 space-y-2">
      {refs.map((ref) => {
        const modLabel = BUILDER_GAP_MODULE_LABELS[ref.module] ?? ref.module;
        const isDismissed = ref.status === "dismissed";
        const isDone = ref.status === "built" || ref.status === "verified";
        return (
          <div
            key={ref.ticketId}
            className="rounded-xl border border-border/80 bg-card/85 p-3 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge
                  variant="outline"
                  className="border-primary/30 bg-primary/8 text-primary"
                >
                  <Wrench className="mr-1 size-3" />
                  Builder Gap
                </Badge>
                <Badge
                  variant="outline"
                  className={`text-[10px] capitalize ${severityBadgeClass(ref.severity)}`}
                >
                  {ref.severity}
                </Badge>
                <Badge variant="secondary" className="text-[10px] font-normal">
                  {modLabel}
                </Badge>
              </div>

              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${statusPillClass(ref.status)}`}
              >
                {isDone && <CheckCircle2 className="size-3" />}
                {isDismissed && <XCircle className="size-3" />}
                {statusPillLabel(ref.status)}
              </span>
            </div>

            <div className="mt-2 space-y-1">
              <p className="text-sm font-semibold text-foreground">{ref.title}</p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                <span className="font-medium text-foreground/85">Missing: </span>
                {ref.missingCapability}
              </p>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => void handleCopy(ref)}
                  className="h-7 cursor-pointer gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  {copiedId === ref.ticketId ? (
                    <Check className="size-3 text-emerald-500" />
                  ) : (
                    <Copy className="size-3" />
                  )}
                  {copiedId === ref.ticketId ? "Copied" : "Copy for Agy"}
                </Button>
                {ref.status === "open" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={busyId === ref.ticketId}
                    onClick={() => void handleDismiss(ref)}
                    className="h-7 cursor-pointer gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                  >
                    {busyId === ref.ticketId ? (
                      <Spinner className="size-3" />
                    ) : (
                      <X className="size-3" />
                    )}
                    Dismiss
                  </Button>
                )}
              </div>

              <Link
                to="/admin?section=builder-gaps"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Open Builder Gap Inbox
                <ArrowUpRight className="size-3.5" />
              </Link>
            </div>
          </div>
        );
      })}
    </div>
  );
}
