import type { ReactNode } from "react";
import { MessageSquare } from "lucide-react";
import { toast } from "sonner";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Button } from "@/components/ui/button.tsx";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet.tsx";
import { CanvasTopBarControls } from "@/components/presentation-chrome.tsx";
import { openSecondMonitorPresentation } from "@/lib/presentation-sync.ts";

/** Shared top-bar presentation controls (Present full-screen + 2nd monitor launcher). */
export function RoomCanvasPresentControls({
  workspaceId,
  roomId,
  canvasItemId,
  onPresentSingle,
}: {
  workspaceId: Id<"workspaces">;
  roomId: Id<"rooms">;
  canvasItemId: Id<"projectCanvasItems"> | null;
  onPresentSingle: () => void;
}) {
  return (
    <CanvasTopBarControls
      onPresentSingle={onPresentSingle}
      onPresentSecondMonitor={() => {
        const popup = openSecondMonitorPresentation(
          String(workspaceId),
          String(roomId),
          canvasItemId ? String(canvasItemId) : undefined,
        );
        if (!popup) {
          toast.error("Please allow popups for this site so the 2nd monitor window can open.");
        }
      }}
      canSecondMonitor={Boolean(workspaceId && roomId)}
    />
  );
}

/** Shared mobile/tablet chat sheet button used in Project Suites, Meeting Room, and Campaigns. */
export function RoomMobileChatSheetButton({
  title,
  description,
  open,
  onOpenChange,
  children,
}: {
  title: string;
  description: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetTrigger asChild>
        <Button type="button" size="sm" variant="secondary" className="cursor-pointer gap-1.5">
          <MessageSquare className="size-3.5" /> Chat
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-md">
        <SheetTitle className="sr-only">{title}</SheetTitle>
        <SheetDescription className="sr-only">{description}</SheetDescription>
        {children}
      </SheetContent>
    </Sheet>
  );
}
