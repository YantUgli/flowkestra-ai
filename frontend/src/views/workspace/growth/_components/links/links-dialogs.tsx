import { ConfirmDeleteDialog } from "@/components/confirm-delete.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { WaQrCodeCard } from "../wa-link-preview-pane.tsx";
import type { RotatorLinkItem } from "./links-types.ts";

export function LinksDialogs({
  qrModalLink,
  origin,
  onCloseQrModal,
  onCopyLink,
  confirmDiscardOpen,
  onConfirmDiscardOpenChange,
  onConfirmDiscard,
}: {
  qrModalLink: RotatorLinkItem | null;
  origin: string;
  onCloseQrModal: () => void;
  onCopyLink: (url: string) => void;
  confirmDiscardOpen: boolean;
  onConfirmDiscardOpenChange: (open: boolean) => void;
  onConfirmDiscard: () => void;
}) {
  return (
    <>
      {/* Quick QR & Share Dialog for Saved Links */}
      <Dialog
        open={Boolean(qrModalLink)}
        onOpenChange={(open) => {
          if (!open) onCloseQrModal();
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {qrModalLink?.name ?? "Share WhatsApp Link"}
            </DialogTitle>
            <DialogDescription>
              Copy your link or download the QR code as PNG or vector SVG for print materials.
            </DialogDescription>
          </DialogHeader>
          {qrModalLink && (
            <WaQrCodeCard
              url={`${origin}/wa/${qrModalLink.slug}`}
              slug={qrModalLink.slug}
              isSaved
              compact
              onCopyLink={() => onCopyLink(`${origin}/wa/${qrModalLink.slug}`)}
            />
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDeleteDialog
        open={confirmDiscardOpen}
        onOpenChange={onConfirmDiscardOpenChange}
        title="Discard unsaved changes?"
        description="You have unsaved edits in this WhatsApp Link & Widget Studio. Leave without saving?"
        confirmLabel="Discard"
        onConfirm={onConfirmDiscard}
      />
    </>
  );
}
