import { useRef, useState } from "react";
import { useMutation } from "convex/react";
import { CheckCircle2, FlaskConical, Upload } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { formatOrderMoney } from "@/lib/format.ts";

export type BankAccountInfo = {
  bankName: string;
  accountNumber: string;
  accountHolder: string;
};

export type TransferProofOrder = {
  _id: Id<"saasOrders">;
  amountCents: number;
  invoiceNumber?: string;
  referenceCode?: string;
  destinationBankSnapshot?: BankAccountInfo;
  status?: string;
  reviewNote?: string;
};

export type SandboxCheckoutInfo = {
  orderId: Id<"saasOrders">;
  amountCents: number;
  currency: string;
  description: string;
};

export function TransferProofDialog({
  order,
  workspaceId,
  currencySymbol = "$",
  bankAccounts,
  onClose,
}: {
  order: TransferProofOrder | null;
  workspaceId: Id<"workspaces">;
  currencySymbol?: string;
  bankAccounts: BankAccountInfo[];
  onClose: () => void;
}) {
  const generateProofUploadUrl = useMutation(api.saas.orders.generateProofUploadUrl);
  const submitTransferProof = useMutation(api.saas.orders.submitTransferProof);

  const [proofNote, setProofNote] = useState("");
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!order) return null;

  const handleUploadProof = async (file: File) => {
    setUploading(true);
    try {
      const uploadUrl = await generateProofUploadUrl({ workspaceId });
      const res = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      });
      if (!res.ok) throw new Error("Upload failed");
      const { storageId } = (await res.json()) as { storageId: Id<"_storage"> };
      await submitTransferProof({
        orderId: order._id,
        proofStorageId: storageId,
        proofNote: proofNote.trim() || undefined,
      });
      toast.success("Transfer proof submitted! Awaiting admin approval.");
      setProofNote("");
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not upload transfer proof"));
    } finally {
      setUploading(false);
    }
  };

  const destinationBanks = order.destinationBankSnapshot
    ? [order.destinationBankSnapshot]
    : bankAccounts;

  return (
    <Dialog open onOpenChange={(open) => !open && !uploading && onClose()}>
      <DialogContent className="max-w-md bg-background">
        <DialogHeader>
          <DialogTitle>Upload Bank Transfer Proof</DialogTitle>
          <DialogDescription>
            Transfer {formatOrderMoney(order.amountCents, currencySymbol)} and attach your receipt below.
            {(order.invoiceNumber || order.referenceCode) && (
              <span className="mt-1 block font-mono text-[11px] text-muted-foreground">
                {[
                  order.invoiceNumber ? `Invoice ${order.invoiceNumber}` : null,
                  order.referenceCode ? `Ref ${order.referenceCode}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 text-xs">
          {order.status === "rejected" && order.reviewNote && (
            <p className="rounded-md border border-destructive/25 bg-destructive/10 px-2.5 py-1.5 text-[11px] text-foreground">
              <span className="font-medium text-destructive">Reason:</span> {order.reviewNote}
            </p>
          )}
          {destinationBanks.length > 0 ? (
            <div className="space-y-1.5 rounded-lg border bg-muted/30 p-3">
              <p className="font-semibold">Bank Transfer Destination</p>
              {destinationBanks.map((b, i) => (
                <p key={i} className="text-muted-foreground">
                  <strong className="text-foreground">{b.bankName}</strong> ·{" "}
                  <span className="tabular-nums">{b.accountNumber}</span> ({b.accountHolder})
                </p>
              ))}
            </div>
          ) : (
            <p className="rounded-lg border border-dashed p-3 text-muted-foreground">
              Bank account details are being finalized. You can still upload your transfer receipt here to submit your order, or contact support for transfer instructions.
            </p>
          )}

          <div className="space-y-1">
            <Label>Reference / Sender Note (optional)</Label>
            <Input
              placeholder="e.g. Bank transfer ref #12345"
              value={proofNote}
              onChange={(e) => setProofNote(e.target.value)}
            />
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/*,.pdf"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleUploadProof(file);
              e.target.value = "";
            }}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={uploading}>
            Cancel
          </Button>
          <Button
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="cursor-pointer gap-1.5"
          >
            <Upload className="size-3.5" />
            {uploading ? "Uploading..." : "Select Receipt & Submit"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SandboxCheckoutDialog({
  checkout,
  currencySymbol = "$",
  onClose,
  onSuccess,
}: {
  checkout: SandboxCheckoutInfo | null;
  currencySymbol?: string;
  onClose: () => void;
  onSuccess?: () => void;
}) {
  const completeSandboxOrder = useMutation(api.saas.orders.completeSandboxOrder);
  const [sandboxMethod, setSandboxMethod] = useState<"Card (•••• 4242)" | "QRIS" | "Virtual Account">(
    "Card (•••• 4242)",
  );
  const [completingSandbox, setCompletingSandbox] = useState(false);

  if (!checkout) return null;

  const handleCompleteSandbox = async (outcome: "approved" | "rejected") => {
    setCompletingSandbox(true);
    try {
      await completeSandboxOrder({
        orderId: checkout.orderId,
        outcome,
        simulatedMethod: sandboxMethod,
      });
      if (outcome === "approved") {
        toast.success("Payment succeeded!");
        onSuccess?.();
      } else {
        toast.info("Simulated payment failed — order marked rejected.");
      }
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not complete simulated checkout"));
    } finally {
      setCompletingSandbox(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !completingSandbox && onClose()}>
      <DialogContent className="max-w-md bg-background">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <FlaskConical className="size-4 text-primary" />
            <DialogTitle>Test Checkout Simulator</DialogTitle>
          </div>
          <DialogDescription>
            Sandbox mode is active (no real money is charged). Choose a simulated outcome below.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 text-xs">
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="text-muted-foreground">Order Summary</p>
            <div className="mt-1 flex items-center justify-between gap-2 font-semibold text-foreground">
              <span>{checkout.description}</span>
              <span className="shrink-0">
                {formatOrderMoney(checkout.amountCents, currencySymbol)}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Simulated Payment Method</Label>
            <div className="grid grid-cols-3 gap-2">
              {(["Card (•••• 4242)", "QRIS", "Virtual Account"] as const).map((method) => (
                <button
                  key={method}
                  type="button"
                  onClick={() => setSandboxMethod(method)}
                  className={`cursor-pointer rounded-md border px-2 py-2 text-center text-[11px] font-medium transition-colors ${
                    sandboxMethod === method
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border text-muted-foreground hover:bg-muted/50"
                  }`}
                >
                  {method}
                </button>
              ))}
            </div>
          </div>
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          <Button
            variant="outline"
            disabled={completingSandbox}
            onClick={() => void handleCompleteSandbox("rejected")}
            className="cursor-pointer"
          >
            Simulate Failed
          </Button>
          <Button
            disabled={completingSandbox}
            onClick={() => void handleCompleteSandbox("approved")}
            className="cursor-pointer gap-1.5"
          >
            <CheckCircle2 className="size-3.5" />
            {completingSandbox ? "Processing..." : "Simulate Payment Success"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
