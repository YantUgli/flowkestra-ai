import { useState } from "react";
import { useMutation } from "convex/react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import type { CustomizableAreaKey } from "@/convex/lib/room_first_visit_guides.ts";
import { ConfirmDeleteDialog } from "@/components/confirm-delete.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/lib/errors.ts";

/**
 * Whisper-quiet top bar shown only when the active tab contains sample data.
 * Follows the Calm Design System and enforces explicit confirmation before clearing.
 */
export function SampleDataBanner({
  workspaceId,
  area,
  areaLabel,
  demoCount,
  isViewer = false,
}: {
  workspaceId: Id<"workspaces">;
  area: CustomizableAreaKey;
  areaLabel: string;
  demoCount: number;
  isViewer?: boolean;
}) {
  const clearArea = useMutation(api.area_sample_data.clearAreaSampleData);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  if (demoCount <= 0) return null;

  const handleConfirmClear = async () => {
    setClearing(true);
    try {
      const res = await clearArea({ workspaceId, area });
      toast.success(
        `Cleared ${res.removed} sample ${res.removed === 1 ? "item" : "items"} from ${areaLabel}. Real records were not touched.`,
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not clear sample data"));
    } finally {
      setClearing(false);
    }
  };

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b bg-muted/35 px-4 py-1.5 text-xs text-muted-foreground">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block size-1.5 shrink-0 rounded-full bg-primary/80"
          />
          <span className="truncate">
            Showing sample data in <span className="font-medium text-foreground">{areaLabel}</span>{" "}
            ({demoCount}) · Real records stay separate.
          </span>
        </div>
        {!isViewer && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={clearing}
            onClick={() => setConfirmOpen(true)}
            className="h-6 cursor-pointer gap-1 px-2 text-xs text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
          >
            {clearing ? <Spinner className="size-3" /> : <Trash2 className="size-3" />}
            <span>Clear sample data</span>
          </Button>
        )}
      </div>

      <ConfirmDeleteDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`Clear sample data in ${areaLabel}?`}
        description={`This removes the ${demoCount} sample ${demoCount === 1 ? "item" : "items"} in ${areaLabel}. Any real customer records, conversations, or settings are never touched.`}
        confirmLabel="Clear sample data"
        onConfirm={handleConfirmClear}
      />
    </>
  );
}
