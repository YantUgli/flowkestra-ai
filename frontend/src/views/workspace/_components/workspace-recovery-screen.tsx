import { useState } from "react";
import { useQuery } from "convex/react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  FolderKanban,
  HelpCircle,
  Lock,
  Mail,
  MessageCircle,
  ShieldCheck,
  Upload,
  Users,
  XCircle,
} from "lucide-react";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import BrandMark from "@/components/brand-mark.tsx";
import ThemeToggle from "@/components/theme-toggle.tsx";
import { SignInButton } from "@/components/ui/signin.tsx";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import PricingGrid from "@/components/pricing/pricing-grid.tsx";
import CheckoutDialog from "@/components/pricing/checkout-dialog.tsx";
import EnterpriseDialog from "@/components/pricing/enterprise-dialog.tsx";
import { PLAN_IDS, type BillingInterval, type PlanId } from "@/convex/lib/plans.ts";
import { formatOrderMoney } from "@/lib/format.ts";
import {
  SandboxCheckoutDialog,
  TransferProofDialog,
  type SandboxCheckoutInfo,
} from "@/saas/components/order-payment-dialogs.tsx";

function formatLongDate(iso?: string | null): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function isPlanId(slug: string): slug is PlanId {
  return (PLAN_IDS as readonly string[]).includes(slug);
}

export default function WorkspaceRecoveryScreen({
  workspaceId,
}: {
  workspaceId: Id<"workspaces">;
}) {
  const [searchParams] = useSearchParams();
  const paymentStatus = searchParams.get("payment");

  const snapshot = useQuery(api.workspaces.getRecoverySnapshot, { workspaceId });
  const overview = useQuery(
    api.saas.orders.getCustomerOverview,
    snapshot?.role === "owner" ? { workspaceId } : "skip",
  );

  const [checkout, setCheckout] = useState<{ plan: PlanId; interval: BillingInterval } | null>(null);
  const [enterprise, setEnterprise] = useState(false);
  const [activeProofOrderId, setActiveProofOrderId] = useState<Id<"saasOrders"> | null>(null);
  const [sandboxCheckout, setSandboxCheckout] = useState<SandboxCheckoutInfo | null>(null);

  const header = (
    <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 md:px-6">
        <div className="flex items-center gap-3">
          <BrandMark />
          <span className="text-border">/</span>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            All Companies
          </Link>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <SignInButton size="sm" />
        </div>
      </div>
    </header>
  );

  if (snapshot === undefined) {
    return (
      <div className="min-h-screen bg-background">
        {header}
        <main className="mx-auto max-w-5xl space-y-6 px-4 py-10 md:px-6">
          <Skeleton className="h-36 w-full rounded-xl" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>
          <Skeleton className="h-72 w-full rounded-xl" />
        </main>
      </div>
    );
  }

  if (snapshot === null) {
    return (
      <div className="min-h-screen bg-background">
        {header}
        <main className="mx-auto flex max-w-lg flex-col items-center justify-center px-4 py-20 text-center">
          <Card className="w-full">
            <CardHeader>
              <CardTitle className="font-serif text-xl">Workspace unavailable</CardTitle>
              <CardDescription>
                This workspace could not be found or is no longer active.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild className="cursor-pointer">
                <Link to="/">Back to All Companies</Link>
              </Button>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  const retainedUntilLabel = formatLongDate(snapshot.dataRetainedUntil);
  const isOwner = snapshot.role === "owner";

  // Staff / Team Member View
  if (!isOwner) {
    return (
      <div className="min-h-screen bg-background">
        {header}
        <main className="mx-auto flex max-w-xl flex-col items-center justify-center px-4 py-16 md:py-24">
          <Card className="w-full border-border/80 shadow-sm">
            <CardHeader className="space-y-3 text-center">
              <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <Lock className="size-5" />
              </div>
              <div className="flex items-center justify-center gap-2">
                <CardTitle className="font-serif text-2xl">{snapshot.name}</CardTitle>
                <Badge
                  variant="outline"
                  className="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                >
                  Paused
                </Badge>
              </div>
              <CardDescription className="text-sm leading-relaxed">
                This workspace is paused pending renewal. Contact your owner{" "}
                <strong className="text-foreground">{snapshot.owner.name}</strong>
                {snapshot.owner.email ? ` (${snapshot.owner.email})` : ""} to reactivate—no data
                has been lost.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {retainedUntilLabel && (
                <div className="flex items-start gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3.5 text-xs">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <div className="space-y-0.5">
                    <p className="font-semibold text-foreground">
                      Data safely preserved until {retainedUntilLabel}
                    </p>
                    <p className="text-muted-foreground">
                      Your agents, CRM contacts, documents, and projects remain intact and will
                      reopen as soon as the workspace is renewed.
                    </p>
                  </div>
                </div>
              )}
              <div className="flex justify-center pt-2">
                <Button asChild variant="outline" className="cursor-pointer gap-1.5">
                  <Link to="/">
                    <ArrowLeft className="size-3.5" />
                    Switch workspace
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  // Owner View
  const currencySymbol = overview?.settings.currencySymbol ?? "$";
  const bankAccounts = overview?.settings.bankAccounts ?? [];
  const supportEmail = overview?.settings.supportEmail?.trim() || "";
  const supportWhatsapp = overview?.settings.supportWhatsapp?.trim() || "";
  const activeProofOrder =
    snapshot.pendingOrders.find((o) => o._id === activeProofOrderId) ??
    overview?.orders.find((o) => o._id === activeProofOrderId) ??
    null;

  const snapshotStats = [
    { label: "AI Agents", value: snapshot.counts.agents, icon: Bot },
    { label: "CRM Contacts", value: snapshot.counts.contacts, icon: Users },
    { label: "Knowledge & Source Docs", value: snapshot.counts.docs, icon: FileText },
    { label: "Project Suites", value: snapshot.counts.projects, icon: FolderKanban },
  ];

  const currentPlanId: PlanId | undefined = isPlanId(snapshot.planSlug)
    ? snapshot.planSlug
    : undefined;

  return (
    <div className="min-h-screen bg-background">
      {header}
      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 md:px-6 md:py-10">
        {paymentStatus === "success" && (
          <Alert className="border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
            <AlertTitle>Payment received</AlertTitle>
            <AlertDescription>
              We&apos;re confirming your payment now. Your workspace will unlock automatically in a
              moment—no refresh needed.
            </AlertDescription>
          </Alert>
        )}

        {paymentStatus === "cancelled" && (
          <Alert className="border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200">
            <XCircle className="size-4 text-amber-600 dark:text-amber-400" />
            <AlertTitle>Checkout cancelled</AlertTitle>
            <AlertDescription>
              No payment was charged. All your workspace data is still safely preserved—choose a
              plan below whenever you&apos;re ready to restore access.
            </AlertDescription>
          </Alert>
        )}

        {/* Calm Header Card + 12-Month Data Preservation Callout */}
        <Card className="border-border/80">
          <CardHeader className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="font-serif text-2xl font-semibold tracking-tight md:text-3xl">
                    {snapshot.name}
                  </h1>
                  <Badge
                    variant="outline"
                    className="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                  >
                    Paused
                  </Badge>
                </div>
                <p className="text-sm text-muted-foreground">
                  {snapshot.suspendedReason ||
                    "Your workspace is paused pending renewal. Choose a plan below to restore instant access."}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck className="size-5" />
                </div>
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-foreground">
                    All your workspace data is safely preserved
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {retainedUntilLabel
                      ? `12-Month Data Preservation Deadline: ${retainedUntilLabel}. Renew any paid plan before this date to pick up right where you left off.`
                      : "Your agents, contacts, documents, and projects are safely stored and ready to restore as soon as you renew."}
                  </p>
                </div>
              </div>
              {retainedUntilLabel && (
                <Badge
                  variant="secondary"
                  className="w-fit shrink-0 border border-emerald-500/30 bg-background text-xs font-medium"
                >
                  Preserved until {retainedUntilLabel}
                </Badge>
              )}
            </div>
          </CardHeader>
        </Card>

        {/* Saved Data Snapshot Cards */}
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Safely Preserved in Your Workspace
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {snapshotStats.map((stat) => (
              <Card key={stat.label} className="border-border/80">
                <CardContent className="flex items-center gap-3.5 p-4">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <stat.icon className="size-4" />
                  </div>
                  <div>
                    <p className="text-2xl font-semibold tabular-nums">
                      {stat.value.toLocaleString()}
                    </p>
                    <p className="text-xs text-muted-foreground">{stat.label}</p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Pending / Awaiting Payment Orders Card */}
        {snapshot.pendingOrders.length > 0 && (
          <Card className="border-primary/30">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="size-4 text-primary" />
                Pending Renewal Orders
              </CardTitle>
              <CardDescription className="text-xs">
                Upload your bank transfer receipt to complete a pending order, or track orders
                currently under review.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {snapshot.pendingOrders.map((order) => (
                <div
                  key={order._id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/20 p-3"
                >
                  <div className="space-y-0.5">
                    <p className="font-semibold text-foreground">
                      {order.kind === "plan"
                        ? `Plan Renewal: ${order.planSlug ?? "paid"} (${order.interval ?? "monthly"})`
                        : `Credit Top-Up: +${order.creditsAmount?.toLocaleString() ?? 0} credits`}
                    </p>
                    <p className="text-muted-foreground">
                      {formatOrderMoney(order.amountCents, currencySymbol)} · Created{" "}
                      {new Date(order.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {order.status === "awaiting_payment" && (
                      <Button
                        size="sm"
                        className="h-7 cursor-pointer gap-1.5 text-xs"
                        onClick={() => setActiveProofOrderId(order._id)}
                      >
                        <Upload className="size-3" />
                        Upload Proof
                      </Button>
                    )}
                    {order.status === "pending_review" && (
                      <>
                        {order.proofUrl && (
                          <Button
                            size="sm"
                            variant="outline"
                            asChild
                            className="h-7 gap-1 text-xs"
                          >
                            <a href={order.proofUrl} target="_blank" rel="noreferrer">
                              Receipt
                              <ExternalLink className="size-3" />
                            </a>
                          </Button>
                        )}
                        <Badge
                          variant="outline"
                          className="gap-1 border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-300"
                        >
                          <Clock className="size-3" />
                          Under Review
                        </Badge>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Interactive Re-subscribe & Restore Flow */}
        <section className="space-y-4">
          <div className="space-y-1">
            <h2 className="font-serif text-2xl font-semibold tracking-tight">
              Renew &amp; Restore Access
            </h2>
            <p className="text-sm text-muted-foreground">
              Select a paid plan below to reactivate{" "}
              <strong className="text-foreground">{snapshot.name}</strong>. As soon as your payment
              is confirmed, your workspace unlocks automatically.
            </p>
          </div>
          <PricingGrid
            currentPlan={currentPlanId}
            plansOverride={overview?.plans}
            currencySymbol={currencySymbol}
            ctaDisabled={(id) => id === "free"}
            ctaLabel={(id) =>
              id === "free"
                ? "Paid plan required"
                : id === "enterprise"
                  ? "Contact sales"
                  : id === snapshot.planSlug
                    ? "Renew & Restore"
                    : "Choose & Restore"
            }
            onSelect={(next, interval) =>
              next === "enterprise" ? setEnterprise(true) : setCheckout({ plan: next, interval })
            }
          />
        </section>

        {/* Support Footer */}
        {(supportEmail || supportWhatsapp) && (
          <Card className="border-dashed bg-muted/20">
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4 text-xs">
              <div className="flex items-center gap-2.5 text-muted-foreground">
                <HelpCircle className="size-4 shrink-0 text-primary" />
                <span>Need help with billing, invoices, or extending your data retention?</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {supportEmail && (
                  <Button size="sm" variant="outline" asChild className="h-7 gap-1.5 text-xs">
                    <a href={`mailto:${supportEmail}`}>
                      <Mail className="size-3" />
                      Contact Support
                    </a>
                  </Button>
                )}
                {supportWhatsapp && (
                  <Button size="sm" variant="outline" asChild className="h-7 gap-1.5 text-xs">
                    <a
                      href={`https://wa.me/${supportWhatsapp.replace(/[^\d]/g, "")}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <MessageCircle className="size-3" />
                      WhatsApp Support
                    </a>
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        )}
      </main>

      <CheckoutDialog
        workspaceId={workspaceId}
        plan={checkout?.plan ?? null}
        interval={checkout?.interval ?? "monthly"}
        planOverride={
          checkout
            ? (overview?.plans.find((p) => p.slug === checkout.plan) ?? null)
            : null
        }
        currencySymbol={currencySymbol}
        onManualOrderCreated={(orderId) => setActiveProofOrderId(orderId)}
        onSandboxOrderCreated={(sc) => setSandboxCheckout(sc)}
        onOpenChange={(open) => !open && setCheckout(null)}
      />
      <TransferProofDialog
        order={activeProofOrder}
        workspaceId={workspaceId}
        currencySymbol={currencySymbol}
        bankAccounts={bankAccounts}
        onClose={() => setActiveProofOrderId(null)}
      />
      <SandboxCheckoutDialog
        checkout={sandboxCheckout}
        currencySymbol={currencySymbol}
        onClose={() => setSandboxCheckout(null)}
      />
      <EnterpriseDialog open={enterprise} onOpenChange={setEnterprise} />
    </div>
  );
}
