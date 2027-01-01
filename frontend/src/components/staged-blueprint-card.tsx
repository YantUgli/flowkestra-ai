import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useParams } from "react-router-dom";
import { CheckCircle2, Layers, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import BusinessScanModal from "@/components/business-scan-modal.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/lib/errors.ts";

export type StagedBlueprintRefItem = {
  id: string;
  blueprintId: Id<"workspaceBlueprints">;
  title: string;
  summary: string;
  detectedIndustry: string;
  highlights: string[];
  status: "pending" | "applied" | "dismissed";
};

const INDUSTRY_LABELS: Record<string, string> = {
  clinic: "Clinic",
  academy: "Academy",
  agency: "Agency",
  realestate: "Real Estate",
  general: "General",
};

export default function StagedBlueprintCard({
  messageId,
  stagedBlueprintRef,
  workspaceId: workspaceIdProp,
}: {
  messageId: Id<"roomMessages">;
  stagedBlueprintRef?: StagedBlueprintRefItem;
  workspaceId?: Id<"workspaces">;
}) {
  const { workspaceId: paramWorkspaceId } = useParams();
  const wsId = (workspaceIdProp ?? paramWorkspaceId) as Id<"workspaces"> | undefined;
  const dismissStagedBlueprint = useMutation(api.rooms.dismissStagedBlueprint);
  const membership = useQuery(
    api.members.getMyMembership,
    wsId ? { workspaceId: wsId } : "skip",
  );

  const [previewOpen, setPreviewOpen] = useState(false);
  const [dismissing, setDismissing] = useState(false);

  if (!stagedBlueprintRef || stagedBlueprintRef.status === "dismissed" || !wsId) {
    return null;
  }

  const canEdit = membership ? membership.role !== "viewer" : true;
  const isApplied = stagedBlueprintRef.status === "applied";
  const industryLabel =
    INDUSTRY_LABELS[stagedBlueprintRef.detectedIndustry.toLowerCase()] ??
    stagedBlueprintRef.detectedIndustry;

  const handleDismiss = async () => {
    if (dismissing) return;
    setDismissing(true);
    try {
      await dismissStagedBlueprint({ messageId });
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not dismiss blueprint"));
    } finally {
      setDismissing(false);
    }
  };

  return (
    <>
      <div className="mt-1.5 rounded-lg border border-primary/30 bg-card p-3 text-xs shadow-xs">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Sparkles className="size-3.5 shrink-0 text-primary" />
              <span className="font-semibold text-foreground">{stagedBlueprintRef.title}</span>
              <Badge variant="secondary" className="text-[10px]">
                {industryLabel}
              </Badge>
              {isApplied && (
                <Badge
                  variant="outline"
                  className="gap-1 border-emerald-500/40 bg-emerald-500/10 text-[10px] text-emerald-700 dark:text-emerald-300"
                >
                  <CheckCircle2 className="size-2.5" />
                  Applied
                </Badge>
              )}
            </div>
            <p className="line-clamp-2 text-[11px] text-muted-foreground">
              {stagedBlueprintRef.summary}
            </p>
          </div>

          {!isApplied && canEdit && (
            <button
              type="button"
              disabled={dismissing}
              aria-label="Dismiss blueprint"
              title="Dismiss"
              onClick={() => void handleDismiss()}
              className="shrink-0 cursor-pointer rounded p-1 text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-50"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        {stagedBlueprintRef.highlights.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {stagedBlueprintRef.highlights.map((chip, idx) => (
              <span
                key={`${chip}-${idx}`}
                className="rounded border bg-muted/40 px-1.5 py-0.5 text-[10px] text-muted-foreground"
              >
                {chip}
              </span>
            ))}
          </div>
        )}

        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={isApplied ? "outline" : "default"}
            onClick={() => setPreviewOpen(true)}
            className="h-7 cursor-pointer gap-1.5 px-2.5 text-xs"
          >
            <Layers className="size-3.5" />
            <span>{isApplied ? "View Blueprint" : "Review & Apply Blueprint"}</span>
          </Button>
          {!isApplied && canEdit && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={dismissing}
              onClick={() => void handleDismiss()}
              className="h-7 cursor-pointer gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
            >
              {dismissing ? <Spinner className="size-3" /> : null}
              <span>Dismiss</span>
            </Button>
          )}
        </div>
      </div>

      <BusinessScanModal
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        workspaceId={wsId}
        blueprintId={stagedBlueprintRef.blueprintId}
        sourceMessageId={messageId}
        defaultTransitionToTour={false}
      />
    </>
  );
}
