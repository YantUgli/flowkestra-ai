import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteDialog } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/lib/errors.ts";

export default function WorkspaceDemoModeCard({
  workspaceId,
  isViewer = false,
}: {
  workspaceId: Id<"workspaces">;
  isViewer?: boolean;
}) {
  const status = useQuery(api.demo_mode.getWorkspaceDemoStatus, { workspaceId });
  const clearDemo = useMutation(api.demo_mode.clearWorkspaceDemo);

  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const handleClear = async () => {
    setBusy(true);
    try {
      await clearDemo({ workspaceId });
      toast.success("All sample data cleared safely. Your real records remain untouched.");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not clear sample data"));
    } finally {
      setBusy(false);
    }
  };

  const active = Boolean(status?.active);

  const areaPills = status?.active
    ? [
        { label: "Sales & Ops", count: status.areas.salesOps },
        { label: "Marketing", count: status.areas.marketing },
        { label: "Back Office (A4)", count: status.areas.backOffice },
        { label: "Project Suite", count: status.areas.projects },
        { label: "Meeting Room", count: status.areas.meetings },
        { label: "Company Vault", count: status.areas.brain },
      ].filter((a) => a.count > 0)
    : [];

  return (
    <div className="space-y-3 rounded-xl border bg-card/50 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold text-foreground">Sample Data</h2>
        </div>
        <Badge
          variant="outline"
          className={
            active
              ? "border-primary/40 bg-primary/10 text-primary"
              : "text-muted-foreground"
          }
        >
          {active ? `${status?.totalDemoRecords ?? 0} sample items active` : "None active"}
        </Badge>
      </div>

      <p className="text-xs leading-relaxed text-muted-foreground">
        {active
          ? "Sample items are tagged separately so you can explore screens safely without mixing them into real customer records. You can clear them per page or clear everything below."
          : "Want to try a screen with realistic sample data tailored to your business? Open any empty room (like Inbox, Pipeline, Booking Calendar, or Campaigns) and ask GIA to load sample data for that screen."}
      </p>

      {areaPills.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {areaPills.map((area) => (
            <span
              key={area.label}
              className="inline-flex items-center gap-1 rounded-full border bg-muted/40 px-2.5 py-0.5 text-[11px] font-medium text-foreground"
            >
              <span>{area.label}</span>
              <span className="font-mono text-[10px] text-muted-foreground">{area.count}</span>
            </span>
          ))}
        </div>
      )}

      {active && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
          <span className="text-xs text-muted-foreground">
            Real contacts, chats, AI teammates, and billing are never touched.
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy || isViewer}
            onClick={() => setConfirmClear(true)}
            className="h-8 cursor-pointer gap-1.5 text-xs"
          >
            {busy ? <Spinner className="size-3.5" /> : <Trash2 className="size-3.5" />}
            <span>Clear All Sample Data</span>
          </Button>
        </div>
      )}

      <ConfirmDeleteDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        title="Clear all sample data?"
        description="This removes every sample record across Sales & Operations, Marketing, Creative & Social Media, Back Office, Project Suites, Meeting Room, and Company Vault. Real customer records, AI teammates, Team Members, and Billing are never touched."
        confirmLabel="Clear All Sample Data"
        onConfirm={handleClear}
      />
    </div>
  );
}
