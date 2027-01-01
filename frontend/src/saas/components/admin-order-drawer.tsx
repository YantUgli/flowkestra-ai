import { useEffect, useRef, useState } from "react";
import { useMutation } from "convex/react";
import {
  Building2,
  Check,
  ChevronDown,
  ExternalLink,
  FileText,
  Landmark,
  Receipt,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { formatOrderMoney } from "@/lib/format.ts";
import { cn } from "@/lib/utils.ts";
import { type AdminPlanLimits } from "./admin-plan-dialog.tsx";

export type AdminOrderPlanSnapshot = {
  slug: string;
  name: string;
  tagline: string;
  interval?: "monthly" | "yearly";
  monthlyCents: number | null;
  yearlyMonthlyCents: number | null;
  trialDays: number;
  includedCredits: number;
  limits: AdminPlanLimits;
};

export type AdminOrderRecord = {
  _id: Id<"saasOrders">;
  workspaceId: Id<"workspaces">;
  userId: Id<"users">;
  workspaceName: string;
  ownerName?: string;
  ownerEmail?: string;
  kind: "plan" | "credit_pack";
  planSlug?: string;
  interval?: "monthly" | "yearly";
  creditPackId?: Id<"saasCreditPacks">;
  creditsAmount?: number;
  amountCents: number;
  currency: string;
  paymentMethod: "manual_transfer" | "gateway";
  status: "awaiting_payment" | "pending_review" | "approved" | "rejected";
  invoiceNumber?: string;
  referenceCode?: string;
  destinationBankSnapshot?: {
    bankName: string;
    accountNumber: string;
    accountHolder: string;
  };
  planSnapshot?: AdminOrderPlanSnapshot;
  creditPackSnapshot?: {
    name: string;
    credits: number;
    priceCents: number;
  };
  proofStorageId?: Id<"_storage">;
  proofUrl: string | null;
  proofNote?: string;
  reviewNote?: string;
  reviewedBy?: Id<"users">;
  reviewedByEmail?: string | null;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
};

function formatStorageGb(mb: number | null | undefined): string {
  if (mb === null || mb === undefined) return "Unlimited";
  const gb = mb / 1024;
  const formattedGb = gb >= 1 ? gb.toFixed(1) : gb.toFixed(2);
  return `${mb.toLocaleString()} MB = ${formattedGb} GB`;
}

function getOrderInvoiceLabel(order: {
  _id: string;
  invoiceNumber?: string;
}): string {
  return order.invoiceNumber?.trim() || `#${order._id.slice(-8).toUpperCase()}`;
}

function formatOrderStatusLabel(status: AdminOrderRecord["status"]): string {
  switch (status) {
    case "pending_review":
      return "Pending review";
    case "approved":
      return "Approved";
    case "rejected":
      return "Rejected";
    case "awaiting_payment":
      return "Awaiting payment";
  }
}

function getOrderStatusBadgeClass(status: AdminOrderRecord["status"]): string {
  switch (status) {
    case "pending_review":
      return "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300";
    case "approved":
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
    case "rejected":
      return "border-destructive/30 bg-destructive/10 text-destructive";
    case "awaiting_payment":
      return "border-border bg-muted/50 text-muted-foreground";
  }
}

function formatPaymentMethod(method: AdminOrderRecord["paymentMethod"]): string {
  return method === "manual_transfer" ? "Manual Bank Transfer" : "Online Gateway";
}

function formatSnapshotLimit(value: number | null | undefined): string {
  return value === null || value === undefined ? "Unlimited" : value.toLocaleString();
}

export function AdminOrderDrawer({
  order,
  symbol,
  focusReject = false,
  onClose,
}: {
  order: AdminOrderRecord | null;
  symbol: string;
  focusReject?: boolean;
  onClose: () => void;
}) {
  return (
    <Sheet open={Boolean(order)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 overflow-hidden bg-background p-0 sm:max-w-lg"
      >
        {order && (
          <AdminOrderDrawerBody
            key={order._id}
            order={order}
            symbol={symbol}
            focusReject={focusReject}
            onClose={onClose}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function AdminOrderDrawerBody({
  order,
  symbol,
  focusReject,
  onClose,
}: {
  order: AdminOrderRecord;
  symbol: string;
  focusReject: boolean;
  onClose: () => void;
}) {
  const reviewOrder = useMutation(api.saas.admin.reviewOrder);
  const noteInputRef = useRef<HTMLTextAreaElement | null>(null);

  const [reviewNote, setReviewNote] = useState("");
  const [rejectError, setRejectError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<"approve" | "reject" | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    if (focusReject && order.status === "pending_review") {
      const id = window.requestAnimationFrame(() => {
        noteInputRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(id);
    }
    return undefined;
  }, [focusReject, order.status]);

  const invoiceLabel = getOrderInvoiceLabel(order);
  const createdDate = new Date(order.createdAt).toLocaleString();
  const reviewedDate = order.reviewedAt ? new Date(order.reviewedAt).toLocaleString() : null;

  const handleDecision = async (decision: "approved" | "rejected") => {
    const trimmedNote = reviewNote.trim();
    if (decision === "rejected" && !trimmedNote) {
      setRejectError(
        "Please add a short reason before rejecting so the customer knows what to fix.",
      );
      noteInputRef.current?.focus();
      return;
    }

    setRejectError(null);
    setBusyAction(decision === "approved" ? "approve" : "reject");
    try {
      await reviewOrder({
        orderId: order._id,
        decision,
        reviewNote: trimmedNote || undefined,
      });
      toast.success(
        decision === "approved" ? `Approved ${invoiceLabel}` : `Rejected ${invoiceLabel}`,
      );
      onClose();
    } catch (err) {
      toast.error(
        getErrorMessage(
          err,
          decision === "approved" ? "Could not approve order" : "Could not reject order",
        ),
      );
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <>
      {/* Header */}
      <SheetHeader className="gap-2 border-b px-5 pt-5 pr-12 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <SheetTitle className="flex items-center gap-2 font-mono text-base font-semibold">
            <Receipt className="size-4 text-primary" />
            {invoiceLabel}
          </SheetTitle>
          <Badge
            variant="outline"
            className={cn("text-[10px] font-medium", getOrderStatusBadgeClass(order.status))}
          >
            {formatOrderStatusLabel(order.status)}
          </Badge>
        </div>
        <SheetDescription className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <span>{createdDate}</span>
          {order.referenceCode && (
            <>
              <span>·</span>
              <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground">
                Ref: {order.referenceCode}
              </span>
            </>
          )}
        </SheetDescription>
        <div className="pt-1">
          <p className="text-2xl font-bold tracking-tight text-foreground">
            {formatOrderMoney(order.amountCents, symbol)}
          </p>
          <p className="text-xs text-muted-foreground">
            {order.kind === "plan"
              ? `Subscription plan: ${order.planSnapshot?.name ?? order.planSlug ?? "Plan"}${
                  order.interval ? ` (${order.interval})` : ""
                }`
              : `Credit top-up: +${(
                  order.creditPackSnapshot?.credits ?? order.creditsAmount ?? 0
                ).toLocaleString()} credits`}
          </p>
        </div>
      </SheetHeader>

      {/* Scrollable body */}
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4 text-xs">
        {/* Saved rejection reason banner */}
        {order.status === "rejected" && order.reviewNote && (
          <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3.5 text-destructive">
            <p className="font-semibold">Rejection reason</p>
            <p className="mt-1 whitespace-pre-wrap text-foreground/90">{order.reviewNote}</p>
          </div>
        )}

        {/* Saved approval note */}
        {order.status === "approved" && order.reviewNote && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
            <p className="font-semibold text-emerald-700 dark:text-emerald-300">Approval note</p>
            <p className="mt-1 whitespace-pre-wrap text-foreground/90">{order.reviewNote}</p>
          </div>
        )}

        {/* Related entities */}
        <section className="space-y-2.5">
          <h3 className="text-xs font-semibold text-foreground">Related Details</h3>
          <div className="space-y-2.5 rounded-xl border bg-muted/20 p-3.5">
            <div className="flex items-start justify-between gap-3">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <Building2 className="size-3.5" /> Business
              </span>
              <span className="text-right font-medium text-foreground">{order.workspaceName}</span>
            </div>
            {(order.ownerName || order.ownerEmail) && (
              <div className="flex items-start justify-between gap-3 border-t pt-2.5">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <User className="size-3.5" /> Owner
                </span>
                <div className="text-right">
                  {order.ownerName && (
                    <p className="font-medium text-foreground">{order.ownerName}</p>
                  )}
                  {order.ownerEmail && (
                    <p className="text-[11px] text-muted-foreground">{order.ownerEmail}</p>
                  )}
                </div>
              </div>
            )}
            <div className="flex items-start justify-between gap-3 border-t pt-2.5">
              <span className="text-muted-foreground">Payment method</span>
              <span className="text-right font-medium text-foreground">
                {formatPaymentMethod(order.paymentMethod)}
              </span>
            </div>
            {(order.reviewedByEmail || reviewedDate) && (
              <div className="flex items-start justify-between gap-3 border-t pt-2.5">
                <span className="text-muted-foreground">Reviewed</span>
                <div className="text-right">
                  {order.reviewedByEmail && (
                    <p className="font-medium text-foreground">{order.reviewedByEmail}</p>
                  )}
                  {reviewedDate && (
                    <p className="text-[11px] text-muted-foreground">{reviewedDate}</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Payment & Receipt */}
        <section className="space-y-2.5">
          <h3 className="text-xs font-semibold text-foreground">Payment &amp; Receipt</h3>
          <div className="space-y-3 rounded-xl border bg-muted/20 p-3.5">
            {order.destinationBankSnapshot ? (
              <div className="flex items-start gap-2.5">
                <Landmark className="mt-0.5 size-4 shrink-0 text-primary" />
                <div className="min-w-0 space-y-0.5">
                  <p className="font-medium text-foreground">
                    {order.destinationBankSnapshot.bankName}
                  </p>
                  <p className="font-mono text-[11px] text-foreground">
                    {order.destinationBankSnapshot.accountNumber}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {order.destinationBankSnapshot.accountHolder}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                {order.paymentMethod === "gateway"
                  ? "Paid via online gateway."
                  : "No destination bank account snapshot recorded."}
              </p>
            )}

            {order.proofNote && (
              <div className="border-t pt-2.5">
                <p className="text-[11px] font-medium text-muted-foreground">Customer note</p>
                <p className="mt-0.5 whitespace-pre-wrap text-foreground">
                  &ldquo;{order.proofNote}&rdquo;
                </p>
              </div>
            )}

            <div className="border-t pt-2.5">
              {order.proofUrl ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-muted-foreground">
                      Transfer receipt
                    </span>
                    <a
                      href={order.proofUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                    >
                      Open Receipt <ExternalLink className="size-3" />
                    </a>
                  </div>
                  {!imgFailed ? (
                    <a
                      href={order.proofUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="block overflow-hidden rounded-lg border bg-background transition-opacity hover:opacity-90"
                    >
                      <img
                        src={order.proofUrl}
                        alt={`Transfer receipt for ${invoiceLabel}`}
                        className="max-h-56 w-full object-contain"
                        onError={() => setImgFailed(true)}
                      />
                    </a>
                  ) : (
                    <a
                      href={order.proofUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between rounded-lg border bg-background p-3 text-foreground transition-colors hover:bg-foreground/5"
                    >
                      <span className="flex items-center gap-2">
                        <FileText className="size-4 text-primary" />
                        Receipt file attached
                      </span>
                      <ExternalLink className="size-3.5 text-muted-foreground" />
                    </a>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-muted-foreground">No receipt uploaded yet.</p>
              )}
            </div>
          </div>
        </section>

        {/* Frozen Terms Snapshot */}
        <section className="space-y-2.5">
          <div>
            <h3 className="text-xs font-semibold text-foreground">Frozen Terms at Purchase</h3>
            <p className="text-[11px] text-muted-foreground">
              The exact pricing and limits locked in when this order was placed.
            </p>
          </div>

          {order.planSnapshot ? (
            <div className="space-y-2">
              <SnapshotSection title="Identity & Pricing" defaultOpen>
                <SnapshotRow label="Plan name" value={order.planSnapshot.name} />
                <SnapshotRow label="Slug" value={order.planSnapshot.slug} mono />
                <SnapshotRow label="Tagline" value={order.planSnapshot.tagline} />
                <SnapshotRow
                  label="Billing cycle"
                  value={order.planSnapshot.interval ?? order.interval ?? "monthly"}
                />
                <SnapshotRow
                  label="Monthly price"
                  value={
                    order.planSnapshot.monthlyCents === null
                      ? "Custom"
                      : formatOrderMoney(order.planSnapshot.monthlyCents, symbol)
                  }
                />
                <SnapshotRow
                  label="Yearly/mo price"
                  value={
                    order.planSnapshot.yearlyMonthlyCents === null
                      ? "Custom"
                      : formatOrderMoney(order.planSnapshot.yearlyMonthlyCents, symbol)
                  }
                />
                <SnapshotRow label="Trial days" value={`${order.planSnapshot.trialDays} days`} />
                <SnapshotRow
                  label="Included AI credits"
                  value={`${order.planSnapshot.includedCredits.toLocaleString()} / mo`}
                />
              </SnapshotSection>

              <SnapshotSection title="Channels & Seats">
                <SnapshotRow
                  label="Team seats"
                  value={formatSnapshotLimit(order.planSnapshot.limits.members)}
                />
                <SnapshotRow
                  label="AI agents"
                  value={formatSnapshotLimit(order.planSnapshot.limits.agents)}
                />
                <SnapshotRow
                  label="WhatsApp lines"
                  value={formatSnapshotLimit(order.planSnapshot.limits.whatsappChannels)}
                />
                <SnapshotRow
                  label="Social channels"
                  value={formatSnapshotLimit(order.planSnapshot.limits.socialChannels)}
                />
              </SnapshotSection>

              <SnapshotSection title="AI & Limits">
                <SnapshotRow
                  label="AI replies / mo"
                  value={formatSnapshotLimit(order.planSnapshot.limits.messagesPerMonth)}
                />
                <SnapshotRow
                  label="Knowledge docs"
                  value={formatSnapshotLimit(order.planSnapshot.limits.knowledgeDocs)}
                />
              </SnapshotSection>

              <SnapshotSection title="Storage">
                <SnapshotRow
                  label="Total storage"
                  value={formatStorageGb(order.planSnapshot.limits.storageMb)}
                />
              </SnapshotSection>
            </div>
          ) : order.creditPackSnapshot ? (
            <div className="space-y-2 rounded-xl border bg-muted/20 p-3.5">
              <SnapshotRow label="Pack name" value={order.creditPackSnapshot.name} />
              <SnapshotRow
                label="Credits granted"
                value={`+${order.creditPackSnapshot.credits.toLocaleString()} credits`}
              />
              <SnapshotRow
                label="Pack price"
                value={formatOrderMoney(order.creditPackSnapshot.priceCents, symbol)}
              />
            </div>
          ) : (
            <div className="rounded-xl border border-dashed bg-muted/15 px-3.5 py-3 text-[11px] text-muted-foreground">
              Legacy order — snapshot not recorded
            </div>
          )}
        </section>

        {/* Admin Decision Panel (pending only) */}
        {order.status === "pending_review" && (
          <section className="space-y-2.5 border-t pt-4">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="order-review-note" className="text-xs font-semibold">
                Note / Rejection Reason
              </Label>
              <span className="font-mono text-[11px] text-muted-foreground">
                {reviewNote.length}/500
              </span>
            </div>
            <Textarea
              ref={noteInputRef}
              id="order-review-note"
              rows={3}
              maxLength={500}
              placeholder="Explain why the transfer could not be verified (shown in customer Billing tab)"
              className={cn(
                "text-xs",
                rejectError && "border-destructive focus-visible:ring-destructive/30",
              )}
              value={reviewNote}
              onChange={(e) => {
                setReviewNote(e.target.value);
                if (rejectError) setRejectError(null);
              }}
            />
            {rejectError ? (
              <p className="text-[11px] font-medium text-destructive">{rejectError}</p>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                Optional when approving. Required when rejecting so customers know what to fix.
              </p>
            )}
          </section>
        )}
      </div>

      {/* Footer */}
      {order.status === "pending_review" ? (
        <SheetFooter className="flex-row items-center justify-end gap-2 border-t bg-background px-5 py-3.5">
          <Button
            type="button"
            variant="outline"
            disabled={busyAction !== null}
            onClick={() => void handleDecision("rejected")}
            className="cursor-pointer gap-1.5 border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <X className="size-3.5" />
            {busyAction === "reject" ? "Rejecting..." : "Reject Order"}
          </Button>
          <Button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleDecision("approved")}
            className="cursor-pointer gap-1.5"
          >
            <Check className="size-3.5" />
            {busyAction === "approve" ? "Approving..." : "Approve & Activate"}
          </Button>
        </SheetFooter>
      ) : (
        <SheetFooter className="flex-row justify-end border-t bg-background px-5 py-3">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </SheetFooter>
      )}
    </>
  );
}

function SnapshotSection({
  title,
  defaultOpen = false,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-lg border border-border/70 bg-muted/15">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left text-xs font-medium text-foreground transition-colors hover:bg-foreground/5"
      >
        <span>{title}</span>
        <ChevronDown
          className={cn(
            "size-3.5 text-muted-foreground transition-transform",
            open && "rotate-180",
          )}
        />
      </button>
      {open && <div className="space-y-1.5 border-t border-border/70 px-3 py-2.5">{children}</div>}
    </div>
  );
}

function SnapshotRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3 text-[11px]">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className={cn("text-right text-foreground", mono && "font-mono")}>{value}</span>
    </div>
  );
}
