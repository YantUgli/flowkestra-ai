import { useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { CheckCircle2, Clock, Coins, CreditCard, Upload, XCircle } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { formatOrderMoney } from "@/lib/format.ts";
import {
  SandboxCheckoutDialog,
  TransferProofDialog,
  type SandboxCheckoutInfo,
} from "./order-payment-dialogs.tsx";

export default function CustomerBillingAddons({
  workspaceId,
  isOwner,
}: {
  workspaceId: Id<"workspaces">;
  isOwner: boolean;
}) {
  const overview = useQuery(api.saas.orders.getCustomerOverview, { workspaceId });
  const createOrder = useMutation(api.saas.orders.createOrder);
  const startOnlineCheckout = useAction(api.saas.gateway.startOnlineCheckout);

  const [activeOrderId, setActiveOrderId] = useState<Id<"saasOrders"> | null>(null);
  const [startingCheckoutId, setStartingCheckoutId] = useState<string | null>(null);
  const [sandboxCheckout, setSandboxCheckout] = useState<SandboxCheckoutInfo | null>(null);

  if (overview === undefined) {
    return <Skeleton className="h-44 w-full rounded-xl" />;
  }

  const { wallet, creditPacks, orders, ledger, settings, gatewayMode } = overview;
  const symbol = settings.currencySymbol;
  const activeOrder = orders.find((o) => o._id === activeOrderId) ?? null;

  const handlePayOnline = async (packId: string) => {
    if (packId.startsWith("seed-pack-")) {
      toast.info("Platform admin has not seeded live credit packs yet. Visit /admin to initialize.");
      return;
    }
    setStartingCheckoutId(packId);
    try {
      const result = await startOnlineCheckout({
        workspaceId,
        kind: "credit_pack",
        creditPackId: packId as Id<"saasCreditPacks">,
        returnUrl: window.location.href,
      });
      if (result.mode === "redirect") {
        window.location.href = result.checkoutUrl;
        return;
      }
      setSandboxCheckout({
        orderId: result.orderId,
        amountCents: result.amountCents,
        currency: result.currency,
        description: result.description,
      });
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not start online checkout"));
    } finally {
      setStartingCheckoutId(null);
    }
  };

  const handleBuyPack = async (packId: string) => {
    if (packId.startsWith("seed-pack-")) {
      toast.info("Platform admin has not seeded live credit packs yet. Visit /admin to initialize.");
      return;
    }
    try {
      const orderId = await createOrder({
        workspaceId,
        kind: "credit_pack",
        creditPackId: packId as Id<"saasCreditPacks">,
        paymentMethod: "manual_transfer",
      });
      setActiveOrderId(orderId);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not create top-up order"));
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Coins className="size-4 text-primary" /> Universal AI Credit Wallet
            </CardTitle>
            <CardDescription>
              Shared across your Business for AI replies, research, and agent runs.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-baseline justify-between">
              <span className="text-3xl font-bold tabular-nums">
                {wallet.balance.toLocaleString()}
              </span>
              <span className="text-xs text-muted-foreground">
                Monthly allowance: {wallet.monthlyAllowance.toLocaleString()}
              </span>
            </div>
            {ledger.length > 0 && (
              <div className="space-y-1 border-t pt-2.5 text-xs">
                <p className="font-medium text-muted-foreground">Recent credit activity</p>
                {ledger.slice(0, 4).map((entry) => (
                  <div key={entry._id} className="flex items-center justify-between gap-2">
                    <span className="truncate text-foreground">{entry.description}</span>
                    <span
                      className={
                        entry.delta >= 0
                          ? "shrink-0 font-medium text-emerald-500"
                          : "shrink-0 text-muted-foreground"
                      }
                    >
                      {entry.delta >= 0 ? `+${entry.delta.toLocaleString()}` : entry.delta.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base">Top-Up AI Credits</CardTitle>
              {gatewayMode !== "none" && (
                <Badge variant="outline" className="gap-1 text-[10px]">
                  <CreditCard className="size-3 text-primary" />
                  {gatewayMode === "sandbox"
                    ? "Sandbox Simulator Active"
                    : gatewayMode === "stripe"
                      ? "Stripe Ready"
                      : "Midtrans Ready"}
                </Badge>
              )}
            </div>
            <CardDescription>
              {gatewayMode !== "none"
                ? "Pay instantly online or via manual bank transfer."
                : "Add extra credits anytime via manual bank transfer."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {creditPacks.map((pack) => (
              <div
                key={pack._id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-2 text-xs"
              >
                <div>
                  <p className="font-semibold">{pack.name}</p>
                  <p className="text-muted-foreground">
                    +{pack.credits.toLocaleString()} credits · {formatOrderMoney(pack.priceCents, symbol)}
                  </p>
                </div>
                {isOwner && (
                  <div className="flex items-center gap-1.5">
                    {gatewayMode !== "none" && (
                      <Button
                        size="sm"
                        className="h-7 cursor-pointer gap-1 text-xs"
                        disabled={startingCheckoutId === String(pack._id)}
                        onClick={() => void handlePayOnline(String(pack._id))}
                      >
                        <CreditCard className="size-3" />
                        {startingCheckoutId === String(pack._id) ? "Opening..." : "Pay Online"}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 cursor-pointer text-xs"
                      onClick={() => void handleBuyPack(String(pack._id))}
                    >
                      {gatewayMode !== "none" ? "Bank Transfer" : "Buy Pack"}
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {orders.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Orders &amp; Transfer Approvals</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {orders.slice(0, 6).map((o) => (
              <div key={o._id} className="space-y-2 rounded-lg border p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <p className="font-medium">
                        {o.kind === "plan"
                          ? `Plan Upgrade: ${o.planSlug} (${o.interval})`
                          : `Credit Top-Up: +${o.creditsAmount?.toLocaleString()} credits`}
                      </p>
                      {o.invoiceNumber && (
                        <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                          {o.invoiceNumber}
                        </span>
                      )}
                    </div>
                    <p className="text-muted-foreground">
                      {formatOrderMoney(o.amountCents, symbol)} · {new Date(o.createdAt).toLocaleDateString()}
                      {o.referenceCode && (
                        <span className="font-mono"> · Ref {o.referenceCode}</span>
                      )}
                      {o.status === "approved" && o.reviewNote ? ` · ${o.reviewNote}` : ""}
                    </p>
                    {o.paymentMethod === "manual_transfer" && o.destinationBankSnapshot && (
                      <p className="text-[11px] text-muted-foreground">
                        {o.status === "awaiting_payment" || o.status === "rejected"
                          ? "Transfer to "
                          : "Destination: "}
                        <span className="font-medium text-foreground">
                          {o.destinationBankSnapshot.bankName}
                        </span>{" "}
                        ·{" "}
                        <span className="tabular-nums">
                          {o.destinationBankSnapshot.accountNumber}
                        </span>{" "}
                        ({o.destinationBankSnapshot.accountHolder})
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {(o.status === "awaiting_payment" ||
                      (o.status === "rejected" && o.paymentMethod === "manual_transfer")) &&
                      isOwner && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 cursor-pointer gap-1 text-xs"
                          onClick={() => setActiveOrderId(o._id)}
                        >
                          <Upload className="size-3" />{" "}
                          {o.status === "rejected" ? "Re-upload Proof" : "Upload Proof"}
                        </Button>
                      )}
                    <Badge
                      variant={
                        o.status === "approved"
                          ? "secondary"
                          : o.status === "rejected"
                            ? "destructive"
                            : "outline"
                      }
                      className="gap-1 text-[10px] capitalize"
                    >
                      {o.status === "approved" ? (
                        <CheckCircle2 className="size-3 text-emerald-500" />
                      ) : o.status === "rejected" ? (
                        <XCircle className="size-3" />
                      ) : (
                        <Clock className="size-3" />
                      )}
                      {o.status.replace("_", " ")}
                    </Badge>
                  </div>
                </div>
                {o.status === "rejected" && o.reviewNote && (
                  <p className="rounded-md border border-destructive/25 bg-destructive/10 px-2.5 py-1.5 text-[11px] text-foreground">
                    <span className="font-medium text-destructive">Reason:</span> {o.reviewNote}
                  </p>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <TransferProofDialog
        order={activeOrder}
        workspaceId={workspaceId}
        currencySymbol={symbol}
        bankAccounts={settings.bankAccounts}
        onClose={() => setActiveOrderId(null)}
      />
      <SandboxCheckoutDialog
        checkout={sandboxCheckout}
        currencySymbol={symbol}
        onClose={() => setSandboxCheckout(null)}
      />
    </div>
  );
}
