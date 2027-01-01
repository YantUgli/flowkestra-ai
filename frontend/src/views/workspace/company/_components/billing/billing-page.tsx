import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import CustomerBillingAddons from "@/saas/components/customer-billing-addons.tsx";
import {
  SandboxCheckoutDialog,
  TransferProofDialog,
  type SandboxCheckoutInfo,
} from "@/saas/components/order-payment-dialogs.tsx";
import { PlgReferralCard } from "@/components/plg-referral-card.tsx";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog.tsx";
import PricingGrid from "@/components/pricing/pricing-grid.tsx";
import CheckoutDialog from "@/components/pricing/checkout-dialog.tsx";
import EnterpriseDialog from "@/components/pricing/enterprise-dialog.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { formatPrice } from "@/lib/format.ts";
import {
  isPlanId,
  PLANS,
  priceFor,
  type BillingInterval,
  type LimitKey,
  type PlanId,
} from "@/convex/lib/plans.ts";
import TopBar from "../../../_components/top-bar.tsx";
import UsageMeter from "./usage-meter.tsx";

const METER_KEYS: LimitKey[] = ["messagesPerMonth", "agents", "members", "knowledgeDocs"];

function BillingProfileCard({
  workspaceId,
  isOwner,
}: {
  workspaceId: Id<"workspaces">;
  isOwner: boolean;
}) {
  const profile = useQuery(api.billing.getBillingProfile, { workspaceId });
  const company = useQuery(api.workspaces.getBusinessIdentity, { workspaceId });
  const updateBillingProfile = useMutation(api.billing.updateBillingProfile);
  const [draft, setDraft] = useState<{
    billingCompanyName?: string;
    billingEmail?: string;
    billingTaxId?: string;
    billingAddress?: string;
  }>({});
  const [saving, setSaving] = useState(false);

  if (profile === undefined) {
    return <Skeleton className="h-44 w-full" />;
  }

  const billingCompanyName = draft.billingCompanyName ?? profile.billingCompanyName;
  const billingEmail = draft.billingEmail ?? profile.billingEmail;
  const billingTaxId = draft.billingTaxId ?? profile.billingTaxId;
  const billingAddress = draft.billingAddress ?? profile.billingAddress;
  const dirty = Object.keys(draft).some((k) => {
    const key = k as keyof typeof draft;
    return (draft[key] ?? "").trim() !== (profile[key] ?? "").trim();
  });

  const handleCopyFromCompany = () => {
    if (!company) return;
    setDraft({
      billingCompanyName: company.businessName || billingCompanyName,
      billingEmail: company.businessEmail || billingEmail,
      billingTaxId: company.taxId || billingTaxId,
      billingAddress: company.address || billingAddress,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!billingCompanyName.trim() || !billingEmail.trim()) return;
    setSaving(true);
    try {
      await updateBillingProfile({
        workspaceId,
        billingCompanyName: billingCompanyName.trim(),
        billingEmail: billingEmail.trim(),
        billingTaxId: billingTaxId.trim(),
        billingAddress: billingAddress.trim(),
      });
      setDraft({});
      toast.success("SaaS Billing Profile saved");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save billing profile"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle className="text-base">SaaS Billing Contact &amp; Tax Profile</CardTitle>
          <CardDescription>
            Where GROWTH AGENT sends subscription &amp; AI credit receipts. Managed separately from customer-facing Company Defaults.
          </CardDescription>
        </div>
        {isOwner && company && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleCopyFromCompany}
            className="cursor-pointer text-xs"
          >
            Fill from Company Profile
          </Button>
        )}
      </CardHeader>
      <CardContent>
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="saas-bill-name">Billing entity / company name</Label>
              <Input
                id="saas-bill-name"
                value={billingCompanyName}
                maxLength={140}
                disabled={!isOwner || saving}
                onChange={(e) => setDraft((d) => ({ ...d, billingCompanyName: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="saas-bill-email">Billing receipt email</Label>
              <Input
                id="saas-bill-email"
                type="email"
                value={billingEmail}
                maxLength={160}
                disabled={!isOwner || saving}
                onChange={(e) => setDraft((d) => ({ ...d, billingEmail: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="saas-bill-tax">Billing Tax ID / NPWP</Label>
              <Input
                id="saas-bill-tax"
                value={billingTaxId}
                maxLength={80}
                placeholder="Optional"
                disabled={!isOwner || saving}
                onChange={(e) => setDraft((d) => ({ ...d, billingTaxId: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="saas-bill-addr">Billing address</Label>
              <Input
                id="saas-bill-addr"
                value={billingAddress}
                maxLength={300}
                placeholder="Optional"
                disabled={!isOwner || saving}
                onChange={(e) => setDraft((d) => ({ ...d, billingAddress: e.target.value }))}
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            {!isOwner ? (
              <span className="text-xs text-muted-foreground">Only the workspace owner can edit SaaS billing details.</span>
            ) : (
              <span />
            )}
            {isOwner && (
              <Button
                type="submit"
                size="sm"
                disabled={!dirty || !billingCompanyName.trim() || !billingEmail.trim() || saving}
                className="cursor-pointer"
              >
                {saving ? <Spinner className="size-4" /> : "Save billing profile"}
              </Button>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export default function BillingPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { workspaceId } = useParams();
  const wsId = workspaceId as Id<"workspaces">;
  const billing = useQuery(api.billing.get, { workspaceId: wsId });
  const overview = useQuery(api.saas.orders.getCustomerOverview, { workspaceId: wsId });
  const protection = useQuery(api.telemetry.getWorkspaceBillingProtectionSummary, {
    workspaceId: wsId,
  });
  const setCancel = useMutation(api.billing.setCancel);
  const [checkout, setCheckout] = useState<{ plan: PlanId; interval: BillingInterval } | null>(null);
  const [pendingProofOrderId, setPendingProofOrderId] = useState<Id<"saasOrders"> | null>(null);
  const [sandboxCheckout, setSandboxCheckout] = useState<SandboxCheckoutInfo | null>(null);
  const [enterprise, setEnterprise] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const handleCancel = async (cancel: boolean) => {
    try {
      await setCancel({ workspaceId: wsId, cancel });
      toast.success(cancel ? "Your plan will end at the close of the period" : "Cancellation undone");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update your plan"));
    }
  };

  if (billing === undefined) {
    const skeleton = (
      <div className={embedded ? "space-y-4" : "space-y-4 p-8"}>
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    );
    if (embedded) return skeleton;
    return (
      <div className="flex h-full flex-col">
        <TopBar title="Billing & Plan" />
        {skeleton}
      </div>
    );
  }

  const isOwner = billing.role === "owner";
  const plan = PLANS[billing.plan];
  const livePlan = overview?.plans.find((p) => p.slug === billing.plan);
  const currencySymbol = overview?.settings.currencySymbol ?? "$";
  const price = livePlan
    ? billing.interval === "yearly"
      ? livePlan.yearlyMonthlyCents
      : livePlan.monthlyCents
    : priceFor(plan, billing.interval);
  const subscriptionStatus = overview?.subscription?.status ?? null;
  const canRenewCurrent =
    billing.plan !== "free" &&
    (subscriptionStatus === "past_due" || subscriptionStatus === "expired");
  const pendingProofOrder =
    overview?.orders.find((o) => o._id === pendingProofOrderId) ?? null;
  // Keep plan limits anchored to canonical PLANS so usage meters and plan cards never disagree.
  const reconciledPlansOverride = overview?.plans.map((p) => {
    if (!isPlanId(p.slug)) return p;
    return {
      ...p,
      limits: {
        ...p.limits,
        ...PLANS[p.slug].limits,
      },
    };
  });

  const body = (
    <div className="space-y-8">
      {!embedded && (
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight">Billing & Plan</h1>
          <p className="pt-1 text-sm text-muted-foreground">Your plan, how much of it you have used, and how you pay.</p>
        </div>
      )}

          <Card>
            <CardHeader className="flex-row items-start justify-between gap-4">
              <div className="space-y-1">
                <CardTitle className="flex items-center gap-2 font-serif text-xl">
                  {plan.name} plan
                  {billing.cancelAtPeriodEnd && <Badge variant="secondary">Ends at period close</Badge>}
                  {billing.source === "admin" && <Badge variant="secondary">Set by support</Badge>}
                </CardTitle>
                <CardDescription>
                  {price === null
                    ? "Custom pricing"
                    : price === 0
                      ? "Free forever"
                      : `${formatPrice(price, currencySymbol)} per month, billed ${billing.interval}`}
                </CardDescription>
              </div>
              {isOwner && billing.plan !== "free" && (
                <Button
                  variant="ghost"
                  className="cursor-pointer"
                  onClick={() => (billing.cancelAtPeriodEnd ? void handleCancel(false) : setConfirmCancel(true))}
                >
                  {billing.cancelAtPeriodEnd ? "Keep my plan" : "Cancel plan"}
                </Button>
              )}
            </CardHeader>
            <CardContent className="grid gap-5 sm:grid-cols-2">
              {METER_KEYS.map((key) => (
                <UsageMeter key={key} limitKey={key} used={billing.usage[key]} limit={plan.limits[key]} />
              ))}
            </CardContent>
          </Card>

          <BillingProfileCard workspaceId={wsId} isOwner={isOwner} />

          {protection && (
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">Credit Protection &amp; Smart Routing</CardTitle>
                  <CardDescription>
                    Light = {protection.creditWeights.lite} cr · Pro = {protection.creditWeights.pro} cr · Image = {protection.creditWeights.image} cr
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-1.5 text-xs text-muted-foreground">
                  <div className="flex items-center justify-between">
                    <span>Monthly Pro runs</span>
                    <span className="font-medium text-foreground">
                      {protection.proRunsUsed}
                      {protection.proRunCap !== null ? ` / ${protection.proRunCap}` : " (Unlimited)"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Monthly Light runs</span>
                    <span className="font-medium text-foreground">{protection.liteRunsUsed}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Trust-first Light fallbacks at cap</span>
                    <span className="font-medium text-foreground">{protection.softCapFallbacks}</span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-base">Meta WhatsApp Pass-Through</CardTitle>
                    <Badge
                      variant="outline"
                      className="border-emerald-500/40 bg-emerald-500/10 text-[10px] text-emerald-600 dark:text-emerald-400"
                    >
                      0% Markup
                    </Badge>
                  </div>
                  <CardDescription>
                    Official Meta Cloud API fees pass through at cost, separate from AI credits.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-1.5 text-xs text-muted-foreground">
                  <div className="flex items-center justify-between">
                    <span>Free 24h / 72h CTWA window messages</span>
                    <span className="font-medium text-foreground">
                      {protection.metaPassThrough.freeMessages} ($0.00)
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Paid Meta template messages</span>
                    <span className="font-medium text-foreground">
                      {protection.metaPassThrough.paidMessages} (
                      {formatPrice(protection.metaPassThrough.metaCostCents)})
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>GROWTH AGENT platform markup</span>
                    <span className="font-medium text-emerald-600 dark:text-emerald-400">
                      $0.00 (0%)
                    </span>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          <PlgReferralCard workspaceId={wsId} />

          <CustomerBillingAddons workspaceId={wsId} isOwner={isOwner} />

          <section className="space-y-4">
            <h2 className="font-serif text-xl font-semibold">Change plan</h2>
            {isOwner ? (
              <PricingGrid
                currentPlan={billing.plan}
                defaultInterval={billing.interval}
                plansOverride={reconciledPlansOverride}
                currencySymbol={currencySymbol}
                ctaLabel={(id) =>
                  id === billing.plan
                    ? canRenewCurrent
                      ? `Renew ${PLANS[id].name}`
                      : "Current plan"
                    : id === "enterprise"
                      ? "Contact sales"
                      : "Select"
                }
                ctaDisabled={(id) => id === billing.plan && !canRenewCurrent}
                onSelect={(next, interval) =>
                  next === "enterprise" ? setEnterprise(true) : setCheckout({ plan: next, interval })
                }
              />
            ) : (
              <p className="text-sm text-muted-foreground">Only the workspace owner can change the plan.</p>
            )}
          </section>
    </div>
  );

  const dialogs = (
    <>
      <CheckoutDialog
        workspaceId={wsId}
        plan={checkout?.plan ?? null}
        interval={checkout?.interval ?? "monthly"}
        planOverride={
          checkout
            ? (overview?.plans.find((p) => p.slug === checkout.plan) ?? null)
            : null
        }
        currencySymbol={currencySymbol}
        onManualOrderCreated={(orderId) => setPendingProofOrderId(orderId)}
        onSandboxOrderCreated={(sc) => setSandboxCheckout(sc)}
        onOpenChange={(open) => !open && setCheckout(null)}
      />
      <TransferProofDialog
        order={pendingProofOrder}
        workspaceId={wsId}
        currencySymbol={currencySymbol}
        bankAccounts={overview?.settings.bankAccounts ?? []}
        onClose={() => setPendingProofOrderId(null)}
      />
      <SandboxCheckoutDialog
        checkout={sandboxCheckout}
        currencySymbol={currencySymbol}
        onClose={() => setSandboxCheckout(null)}
      />
      <EnterpriseDialog open={enterprise} onOpenChange={setEnterprise} />
      <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel your {plan.name} plan?</AlertDialogTitle>
            <AlertDialogDescription>
              You keep every feature until the end of the current period, then the workspace moves to Free. You can undo this any time before then.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep plan</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleCancel(true)}>Cancel plan</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );

  if (embedded) {
    return (
      <>
        {body}
        {dialogs}
      </>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <TopBar title="Billing & Plan" />
      <div className="flex-1 overflow-auto">
        <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
          {body}
        </div>
      </div>
      {dialogs}
    </div>
  );
}
