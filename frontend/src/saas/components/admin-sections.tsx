import { useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Info,
  KeyRound,
  Send,
  TrendingUp,
  Trophy,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { PasswordInput } from "@/components/ui/password-input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { formatOrderMoney } from "@/lib/format.ts";
import { cn } from "@/lib/utils.ts";
import { type AdminOrderRecord } from "./admin-order-drawer.tsx";

function getOrderInvoiceLabel(order: {
  _id: string;
  invoiceNumber?: string;
}): string {
  return order.invoiceNumber?.trim() || `#${order._id.slice(-8).toUpperCase()}`;
}

export function OverviewInsightsSection({
  dashboard,
  symbol,
  onSelectOrder,
}: {
  dashboard: NonNullable<ReturnType<typeof useQuery<typeof api.saas.admin.getDashboard>>>;
  symbol: string;
  onSelectOrder?: (order: AdminOrderRecord) => void;
}) {
  const pendingOrders = dashboard.pendingOrders ?? [];
  const [attentionTab, setAttentionTab] = useState<
    "pending" | "expiring" | "no_plan" | "new_signups"
  >(pendingOrders.length > 0 ? "pending" : "expiring");
  const { revenueBreakdown, funnel, expiringSoon, noPlanBusinesses, newSignups, topBusinesses } =
    dashboard;

  const totalUsers = Math.max(1, funnel?.registeredUsers ?? 1);
  const funnelSteps = [
    { label: "Registered Users", count: funnel?.registeredUsers ?? 0, pct: 100 },
    {
      label: "Created Business",
      count: funnel?.withBusiness ?? 0,
      pct: Math.min(100, Math.round(((funnel?.withBusiness ?? 0) / totalUsers) * 100)),
    },
    {
      label: "Trialing",
      count: funnel?.trialing ?? 0,
      pct: Math.min(100, Math.round(((funnel?.trialing ?? 0) / totalUsers) * 100)),
    },
    {
      label: "Active Paid",
      count: funnel?.paid ?? 0,
      pct: Math.min(100, Math.round(((funnel?.paid ?? 0) / totalUsers) * 100)),
    },
  ];

  return (
    <div className="space-y-4">
      {/* Revenue Split + SaaS Conversion Funnel */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <TrendingUp className="size-4 text-primary" />
              Revenue Breakdown
            </CardTitle>
            <CardDescription className="text-xs">
              Subscription plans vs. Universal AI Credit top-ups.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-3 gap-3 text-xs">
            <div className="rounded-lg border bg-muted/20 p-3">
              <p className="text-muted-foreground">Active Plan MRR</p>
              <p className="mt-1 text-base font-semibold">
                {formatOrderMoney(revenueBreakdown?.planMrrCents ?? 0, symbol)}
              </p>
            </div>
            <div className="rounded-lg border bg-muted/20 p-3">
              <p className="text-muted-foreground">Plan Orders Paid</p>
              <p className="mt-1 text-base font-semibold">
                {formatOrderMoney(revenueBreakdown?.planApprovedCents ?? 0, symbol)}
              </p>
            </div>
            <div className="rounded-lg border bg-muted/20 p-3">
              <p className="text-muted-foreground">Credit Top-Ups</p>
              <p className="mt-1 text-base font-semibold">
                {formatOrderMoney(revenueBreakdown?.topupApprovedCents ?? 0, symbol)}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Users className="size-4 text-primary" />
              SaaS Conversion Funnel
            </CardTitle>
            <CardDescription className="text-xs">
              User registration through paid workspace conversion.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {funnelSteps.map((step) => (
              <div key={step.label} className="space-y-1">
                <div className="flex items-center justify-between">
                  <span>{step.label}</span>
                  <span className="font-mono text-muted-foreground">
                    {step.count} ({step.pct}%)
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${step.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Needs Attention Tabs + Top Businesses Leaderboard */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <AlertTriangle className="size-4 text-amber-500" />
                Needs Attention
              </CardTitle>
              <Tabs
                value={attentionTab}
                onValueChange={(v) =>
                  setAttentionTab(v as "pending" | "expiring" | "no_plan" | "new_signups")
                }
              >
                <TabsList variant="segmented">
                  <TabsTrigger value="pending" className="px-2 py-1 text-[11px]">
                    Pending ({pendingOrders.length})
                  </TabsTrigger>
                  <TabsTrigger value="expiring" className="px-2 py-1 text-[11px]">
                    Expiring ({expiringSoon.length})
                  </TabsTrigger>
                  <TabsTrigger value="no_plan" className="px-2 py-1 text-[11px]">
                    Free / Expired ({noPlanBusinesses?.length ?? 0})
                  </TabsTrigger>
                  <TabsTrigger value="new_signups" className="px-2 py-1 text-[11px]">
                    New ({newSignups?.length ?? 0})
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {attentionTab === "pending" &&
              (pendingOrders.length === 0 ? (
                <p className="text-muted-foreground">No pending transfer approvals right now.</p>
              ) : (
                pendingOrders.map((order) => (
                  <button
                    key={order._id}
                    type="button"
                    onClick={() => onSelectOrder?.(order)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded border p-2 text-left transition-colors hover:bg-foreground/5"
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                        {getOrderInvoiceLabel(order)}
                      </span>
                      <span className="truncate font-medium text-foreground">
                        {order.workspaceName}
                      </span>
                      <span className="truncate text-muted-foreground">
                        ·{" "}
                        {order.kind === "plan"
                          ? `${order.planSnapshot?.name ?? order.planSlug ?? "Plan"}${
                              order.interval ? ` (${order.interval})` : ""
                            }`
                          : `+${order.creditsAmount?.toLocaleString() ?? 0} credits`}
                      </span>
                    </div>
                    <span className="shrink-0 font-medium text-amber-600 dark:text-amber-400">
                      {formatOrderMoney(order.amountCents, symbol)} · Review
                    </span>
                  </button>
                ))
              ))}

            {attentionTab === "expiring" &&
              (expiringSoon.length === 0 ? (
                <p className="text-muted-foreground">No subscriptions expiring within 7 days.</p>
              ) : (
                expiringSoon.map((item) => (
                  <div
                    key={item.workspaceId}
                    className="flex items-center justify-between rounded border p-2"
                  >
                    <span className="font-medium">
                      {item.workspaceName} ({item.planSlug})
                    </span>
                    <span className="text-amber-500">
                      Ends {new Date(item.endsAt).toLocaleDateString()}
                    </span>
                  </div>
                ))
              ))}

            {attentionTab === "no_plan" &&
              ((noPlanBusinesses ?? []).length === 0 ? (
                <p className="text-muted-foreground">All businesses are on an active paid plan.</p>
              ) : (
                (noPlanBusinesses ?? []).map((item) => (
                  <div
                    key={item.workspaceId}
                    className="flex items-center justify-between rounded border p-2"
                  >
                    <span className="font-medium">{item.workspaceName}</span>
                    <Badge variant="outline" className="text-[10px] uppercase">
                      {item.planSlug} · {item.status}
                    </Badge>
                  </div>
                ))
              ))}

            {attentionTab === "new_signups" &&
              ((newSignups ?? []).length === 0 ? (
                <p className="text-muted-foreground">No workspaces yet.</p>
              ) : (
                (newSignups ?? []).map((item) => (
                  <div
                    key={item.workspaceId}
                    className="flex items-center justify-between rounded border p-2"
                  >
                    <span className="font-medium">
                      {item.workspaceName} ({item.planSlug})
                    </span>
                    <span className="text-muted-foreground">
                      {new Date(item.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                ))
              ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Trophy className="size-4 text-primary" />
              Top Businesses by AI Usage
            </CardTitle>
            <CardDescription className="text-xs">
              Highest credit consumption and active wallet balances.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {(topBusinesses ?? []).length === 0 ? (
              <p className="text-muted-foreground">No business usage recorded yet.</p>
            ) : (
              (topBusinesses ?? []).map((item, idx) => (
                <div
                  key={item.workspaceId}
                  className="flex items-center justify-between rounded border p-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-4 font-mono text-muted-foreground">#{idx + 1}</span>
                    <span className="font-medium">{item.workspaceName}</span>
                    <Badge variant="secondary" className="text-[10px] uppercase">
                      {item.planSlug}
                    </Badge>
                  </div>
                  <span className="font-mono text-muted-foreground">
                    {item.creditsSpent.toLocaleString()} spent · {item.creditBalance.toLocaleString()} left
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function PlanLimitsAccordion({
  limits,
}: {
  limits: {
    agents: number | null;
    members: number | null;
    messagesPerMonth: number | null;
    knowledgeDocs: number | null;
    storageMb: number | null;
    whatsappChannels?: number | null;
    socialChannels?: number | null;
  };
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-md border border-border/60 bg-muted/20">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full cursor-pointer items-center justify-between px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground hover:text-foreground"
      >
        <span>Channel &amp; Feature Limits</span>
        <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="grid grid-cols-2 gap-1.5 border-t border-border/60 px-2.5 py-2 text-[11px] text-muted-foreground">
          <span>AI Agents: {limits.agents ?? "∞"}</span>
          <span>Team Seats: {limits.members ?? "∞"}</span>
          <span>AI Replies/mo: {limits.messagesPerMonth ?? "∞"}</span>
          <span>Knowledge Docs: {limits.knowledgeDocs ?? "∞"}</span>
          <span>WhatsApp Lines: {limits.whatsappChannels ?? "∞"}</span>
          <span>Social Channels: {limits.socialChannels ?? "∞"}</span>
        </div>
      )}
    </div>
  );
}

type ClientModelOption = {
  id: string;
  provider: "OpenAI" | "Gemini";
  label: string;
  tier: "fast" | "reasoning";
  speedHint: string;
  bestFor: string;
  estCostLabel: string;
  runtimeActive: boolean;
};

/**
 * Client-safe mirror of model IDs in `convex/lib/openai_router.ts` (never import server modules here).
 */
const MODEL_OPTIONS: readonly ClientModelOption[] = [
  {
    id: "gemini-3.5-flash-lite",
    provider: "Gemini",
    label: "Gemini 3.5 Flash-Lite",
    tier: "fast",
    speedHint: "Fastest response",
    bestFor: "Everyday chat, support replies, and workflows",
    estCostLabel: "Lowest cost",
    runtimeActive: true,
  },
  {
    id: "gemini-3.5-flash",
    provider: "Gemini",
    label: "Gemini 3.5 Flash",
    tier: "fast",
    speedHint: "Very fast",
    bestFor: "Balanced chat, copywriting & campaign planning",
    estCostLabel: "Low cost",
    runtimeActive: true,
  },
  {
    id: "gemini-3.6-flash",
    provider: "Gemini",
    label: "Gemini 3.6 Flash",
    tier: "fast",
    speedHint: "Fast",
    bestFor: "Campaign ideation & CRM follow-ups",
    estCostLabel: "Low cost",
    runtimeActive: true,
  },
  {
    id: "gemini-3.7-flash",
    provider: "Gemini",
    label: "Gemini 3.7 Flash",
    tier: "fast",
    speedHint: "Fast",
    bestFor: "Multi-step planning & structured briefs",
    estCostLabel: "Low-moderate cost",
    runtimeActive: true,
  },
  {
    id: "gemini-3.8-flash",
    provider: "Gemini",
    label: "Gemini 3.8 Flash",
    tier: "reasoning",
    speedHint: "Balanced / smart",
    bestFor: "Strategy, analysis & deep content drafts",
    estCostLabel: "Moderate cost",
    runtimeActive: true,
  },
  {
    id: "gemini-4-hydrogen",
    provider: "Gemini",
    label: "Gemini 4 Hydrogen",
    tier: "reasoning",
    speedHint: "Deep reasoning",
    bestFor: "Complex business strategy & audits",
    estCostLabel: "Moderate-high cost",
    runtimeActive: true,
  },
  {
    id: "gemini-4-neon",
    provider: "Gemini",
    label: "Gemini 4 Neon",
    tier: "reasoning",
    speedHint: "High accuracy",
    bestFor: "Advanced orchestration & analysis",
    estCostLabel: "Higher cost",
    runtimeActive: true,
  },
  {
    id: "gemini-4-carbon",
    provider: "Gemini",
    label: "Gemini 4 Carbon",
    tier: "reasoning",
    speedHint: "Deep reasoning",
    bestFor: "Long-horizon planning & review",
    estCostLabel: "Higher cost",
    runtimeActive: true,
  },
  {
    id: "gemini-flash-lite-latest",
    provider: "Gemini",
    label: "Gemini Flash-Lite Latest",
    tier: "fast",
    speedHint: "Always latest lite",
    bestFor: "Auto-updated fastest Gemini model",
    estCostLabel: "Lowest cost",
    runtimeActive: true,
  },
  {
    id: "gemini-pro-latest",
    provider: "Gemini",
    label: "Gemini Pro Latest",
    tier: "reasoning",
    speedHint: "Always latest pro",
    bestFor: "Auto-updated flagship Gemini reasoning",
    estCostLabel: "Higher cost",
    runtimeActive: true,
  },
  {
    id: "gpt-4o-mini",
    provider: "OpenAI",
    label: "GPT-4o Mini",
    tier: "fast",
    speedHint: "Fastest OpenAI",
    bestFor: "Everyday chat & quick drafting",
    estCostLabel: "Low cost",
    runtimeActive: true,
  },
  {
    id: "gpt-4o",
    provider: "OpenAI",
    label: "GPT-4o",
    tier: "reasoning",
    speedHint: "Smart & versatile",
    bestFor: "Strategy, copy & analysis",
    estCostLabel: "Moderate-high cost",
    runtimeActive: true,
  },
  {
    id: "gpt-4.1-mini",
    provider: "OpenAI",
    label: "GPT-4.1 Mini",
    tier: "fast",
    speedHint: "Fast OpenAI",
    bestFor: "Structured tasks & instructions",
    estCostLabel: "Low cost",
    runtimeActive: true,
  },
  {
    id: "gpt-4.1",
    provider: "OpenAI",
    label: "GPT-4.1",
    tier: "reasoning",
    speedHint: "Strong instruction following",
    bestFor: "Complex workflows & long context",
    estCostLabel: "Moderate-high cost",
    runtimeActive: true,
  },
  {
    id: "o4-mini",
    provider: "OpenAI",
    label: "o4-mini",
    tier: "reasoning",
    speedHint: "Deliberate reasoning",
    bestFor: "Deep logical planning",
    estCostLabel: "Moderate cost",
    runtimeActive: true,
  },
] as const;

function ProviderStatusBadge({
  provider,
  status,
  loading,
}: {
  provider: "OpenAI" | "Gemini";
  status:
    | {
        configured: boolean;
        source: "env" | "vault" | "none";
        maskedHint: string | null;
      }
    | undefined;
  loading: boolean;
}) {
  if (loading) {
    return (
      <Badge variant="outline" className="gap-1.5 text-[11px] font-normal text-muted-foreground">
        {provider}: Checking...
      </Badge>
    );
  }
  if (status?.configured) {
    return (
      <Badge variant="secondary" className="gap-1.5 text-[11px] font-normal">
        <Check className="size-3 text-emerald-500" />
        <span>{provider} Connected</span>
        {status.maskedHint && (
          <span className="font-mono text-[10px] text-muted-foreground">
            {status.maskedHint}
          </span>
        )}
        {status.source === "env" && (
          <span className="text-[10px] text-muted-foreground">· Env</span>
        )}
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="gap-1.5 text-[11px] font-normal text-muted-foreground">
      <span className="size-1.5 rounded-full bg-muted-foreground/50" />
      {provider} Not connected
    </Badge>
  );
}

export type PlatformConfigCategory =
  | "general"
  | "ai"
  | "payments"
  | "secrets"
  | "mail"
  | "trial_rules";

export function CategorizedPlatformSettingsTab(
  props: {
    category?: PlatformConfigCategory;
    onCategoryChange?: (next: PlatformConfigCategory) => void;
  } = {},
) {
  const settings = useQuery(api.saas.admin.getSettings, {});
  const secretStatuses = useQuery(api.saas.secrets.getSecretStatuses, {});
  const updateSettings = useMutation(api.saas.admin.updateSettings);
  const setSecret = useMutation(api.saas.secrets.setPlatformSecret);
  const removeSecret = useMutation(api.saas.secrets.removePlatformSecret);
  const sendTestEmail = useAction(api.mail.sendTestEmail);

  const category: PlatformConfigCategory = props.category ?? "general";
  const [brandName, setBrandName] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [currencySymbol, setCurrencySymbol] = useState("$");
  const [currencyPosition, setCurrencyPosition] = useState<"prefix" | "suffix">("prefix");
  const [taxPct, setTaxPct] = useState("0");
  const [publicSignupsEnabled, setPublicSignupsEnabled] = useState(true);
  const [trialDays, setTrialDays] = useState("14");
  const [graceDays, setGraceDays] = useState("3");
  const [banks, setBanks] = useState<
    Array<{ bankName: string; accountNumber: string; accountHolder: string }>
  >([]);
  const [supportEmail, setSupportEmail] = useState("");
  const [supportWhatsapp, setSupportWhatsapp] = useState("");
  const [defaultFastModel, setDefaultFastModel] = useState("gemini-3.5-flash-lite");
  const [defaultReasoningModel, setDefaultReasoningModel] = useState("gemini-3.8-flash");
  const liveModelsData = useQuery((api as any).ai.listModels, {});
  const [smtpHost, setSmtpHost] = useState("");
  const [smtpPort, setSmtpPort] = useState("587");
  const [smtpEncryption, setSmtpEncryption] = useState<"tls" | "ssl" | "none">("tls");
  const [smtpUsername, setSmtpUsername] = useState("");
  const [smtpPasswordDraft, setSmtpPasswordDraft] = useState("");
  const [smtpFrom, setSmtpFrom] = useState("");
  const [smtpFromName, setSmtpFromName] = useState("");
  const [testRecipient, setTestRecipient] = useState("");
  const [sendingTest, setSendingTest] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [notifyOnNewSignup, setNotifyOnNewSignup] = useState(true);
  const [notifyOnOrderPending, setNotifyOnOrderPending] = useState(true);
  const [synced, setSynced] = useState(false);
  const [saving, setSaving] = useState(false);

  if (settings && !synced) {
    const s = settings as typeof settings & {
      taxPct?: number;
      currencyPosition?: "prefix" | "suffix";
      publicSignupsEnabled?: boolean;
      supportEmail?: string;
      supportWhatsapp?: string;
      defaultFastModel?: string;
      defaultReasoningModel?: string;
      smtpHost?: string;
      smtpPort?: number;
      smtpEncryption?: "tls" | "ssl" | "none";
      smtpUsername?: string;
      smtpFrom?: string;
      smtpFromName?: string;
      notifyOnNewSignup?: boolean;
      notifyOnOrderPending?: boolean;
    };
    setBrandName(s.brandName);
    setCurrency(s.currency);
    setCurrencySymbol(s.currencySymbol);
    setCurrencyPosition(s.currencyPosition ?? "prefix");
    setTaxPct(String(s.taxPct ?? 0));
    setPublicSignupsEnabled(s.publicSignupsEnabled ?? true);
    setTrialDays(String(s.defaultTrialDays));
    setGraceDays(String(s.gracePeriodDays));
    setBanks(s.bankAccounts);
    setSupportEmail(s.supportEmail ?? "");
    setSupportWhatsapp(s.supportWhatsapp ?? "");
    setDefaultFastModel(s.defaultFastModel ?? "gemini-3.5-flash-lite");
    setDefaultReasoningModel(s.defaultReasoningModel ?? "gemini-3.8-flash");
    setSmtpHost(s.smtpHost ?? "");
    setSmtpPort(s.smtpPort ? String(s.smtpPort) : "587");
    setSmtpEncryption(s.smtpEncryption ?? "tls");
    setSmtpUsername(s.smtpUsername ?? "");
    setSmtpFrom(s.smtpFrom ?? "");
    setSmtpFromName(s.smtpFromName ?? s.brandName ?? "GrowthTeam");
    setNotifyOnNewSignup(s.notifyOnNewSignup ?? true);
    setNotifyOnOrderPending(s.notifyOnOrderPending ?? true);
    setSynced(true);
  }

  if (!settings) return <Skeleton className="h-64 w-full rounded-xl" />;

  const effectiveSymbol = currencySymbol.trim() || "$";
  const smtpPasswordStatus = secretStatuses?.find((item) => item.key === "SMTP_PASSWORD");
  const openAiKeyStatus = secretStatuses?.find((item) => item.key === "OPENAI_API_KEY");
  const geminiKeyStatus = secretStatuses?.find((item) => item.key === "GEMINI_API_KEY");
  const mergedModelOptions: ClientModelOption[] = (() => {
    const base = [...MODEL_OPTIONS];
    const seen = new Set(base.map((m) => m.id));
    const live = Array.isArray(liveModelsData?.models) ? liveModelsData.models : [];
    for (const m of live) {
      if (m?.id && !seen.has(m.id)) {
        seen.add(m.id);
        base.push({
          id: String(m.id),
          provider: m.provider === "OpenAI" ? "OpenAI" : "Gemini",
          label: String(m.label || m.id),
          tier: m.tier === "reasoning" ? "reasoning" : "fast",
          speedHint: String(m.speedHint || "Live model"),
          bestFor: String(m.bestFor || "General chat & reasoning"),
          estCostLabel: String(m.estCostLabel || "API billing"),
          runtimeActive: true,
        });
      }
    }
    return base;
  })();
  const selectedFastOption = mergedModelOptions.find((m) => m.id === defaultFastModel);
  const selectedReasoningOption = mergedModelOptions.find((m) => m.id === defaultReasoningModel);

  const persistPlatformConfig = async () => {
    const trimmedPort = smtpPort.trim();
    const parsedPort = trimmedPort ? Number(trimmedPort) : undefined;
    if (trimmedPort && (!Number.isInteger(parsedPort) || (parsedPort ?? 0) < 1 || (parsedPort ?? 0) > 65535)) {
      throw new Error("SMTP port must be a whole number between 1 and 65535.");
    }

    const trimmedTax = taxPct.trim();
    const parsedTax = trimmedTax === "" ? 0 : Number(trimmedTax);
    if (!Number.isFinite(parsedTax) || parsedTax < 0 || parsedTax > 100) {
      throw new Error("Tax (%) must be a number between 0 and 100.");
    }

    await updateSettings({
      brandName,
      currency,
      currencySymbol,
      currencyPosition,
      taxPct: Math.round(parsedTax * 100) / 100,
      publicSignupsEnabled,
      defaultTrialDays: Number(trialDays || 0),
      gracePeriodDays: Number(graceDays || 0),
      bankAccounts: banks.filter((b) => b.bankName.trim() && b.accountNumber.trim()),
      supportEmail,
      supportWhatsapp,
      defaultFastModel,
      defaultReasoningModel,
      smtpHost,
      smtpPort: parsedPort,
      smtpEncryption,
      smtpUsername,
      smtpFrom,
      smtpFromName,
      notifyOnNewSignup,
      notifyOnOrderPending,
    });

    if (smtpPasswordDraft.trim()) {
      await setSecret({ key: "SMTP_PASSWORD", value: smtpPasswordDraft.trim() });
      setSmtpPasswordDraft("");
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await persistPlatformConfig();
      toast.success("Platform config saved");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save settings"));
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    const missing: string[] = [];
    if (!smtpHost.trim()) missing.push("SMTP host");
    if (!smtpUsername.trim()) missing.push("SMTP username");
    if (!smtpPasswordDraft.trim() && !smtpPasswordStatus?.configured) {
      missing.push("SMTP password");
    }
    if (missing.length > 0) {
      toast.error(`Please fill in: ${missing.join(", ")} (or click "Use Gmail defaults").`);
      return;
    }

    setSendingTest(true);
    try {
      await persistPlatformConfig();
      const res = await sendTestEmail({
        to: testRecipient.trim() || undefined,
      });
      toast.success(`Test email sent to ${res.to}`);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not send test email"));
    } finally {
      setSendingTest(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Platform Config</h2>
          <p className="text-xs text-muted-foreground">
            Organized settings for branding, AI defaults, payments, mail, and WhatsApp.
          </p>
        </div>
        {category !== "secrets" && (
          <Button disabled={saving} className="cursor-pointer" onClick={() => void handleSave()}>
            {saving ? "Saving..." : "Save Platform Config"}
          </Button>
        )}
      </div>

      <div className="max-w-4xl">
        <div>
          {category === "general" && (
            <div className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">General &amp; Branding</CardTitle>
                  <CardDescription className="text-xs">
                    Platform identity, display currency, tax rate, signup access, and support contact info.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 text-xs">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-xs">Platform Brand Name</Label>
                      <Input value={brandName} onChange={(e) => setBrandName(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Currency Code</Label>
                      <Input value={currency} onChange={(e) => setCurrency(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Currency Symbol</Label>
                      <Input
                        value={currencySymbol}
                        onChange={(e) => setCurrencySymbol(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Tax (%)</Label>
                      <Input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        max={100}
                        step="0.01"
                        value={taxPct}
                        onChange={(e) => setTaxPct(e.target.value)}
                        placeholder="0"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Currency Position</Label>
                      <Select
                        value={currencyPosition}
                        onValueChange={(val) => setCurrencyPosition(val as "prefix" | "suffix")}
                      >
                        <SelectTrigger className="w-full text-xs">
                          <SelectValue placeholder="Choose position" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="prefix">
                            Prefix ({effectiveSymbol}49)
                          </SelectItem>
                          <SelectItem value="suffix">
                            Suffix (49 {effectiveSymbol})
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      <p className="text-[11px] text-muted-foreground">
                        Preview:{" "}
                        <span className="font-medium text-foreground">
                          {formatOrderMoney(4900, effectiveSymbol, currencyPosition)}
                        </span>
                      </p>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Support Email</Label>
                      <Input
                        value={supportEmail}
                        onChange={(e) => setSupportEmail(e.target.value)}
                        placeholder="support@growthteam.id"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Support WhatsApp</Label>
                      <Input
                        value={supportWhatsapp}
                        onChange={(e) => setSupportWhatsapp(e.target.value)}
                        placeholder="+62 821..."
                      />
                    </div>
                  </div>

                  <div className="flex items-start justify-between gap-4 rounded-lg border bg-muted/20 p-3">
                    <div className="space-y-0.5">
                      <p className="font-medium text-foreground">Allow public signups</p>
                      <p className="text-[11px] leading-relaxed text-muted-foreground">
                        Turn off during private beta or maintenance. Existing users and teammates
                        invited by email can still sign in.
                      </p>
                    </div>
                    <Switch
                      checked={publicSignupsEnabled}
                      onCheckedChange={setPublicSignupsEnabled}
                      aria-label="Allow public signups"
                    />
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {category === "ai" && (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-sm">AI &amp; Model Routing</CardTitle>
                    <CardDescription className="text-xs">
                      Choose default fast and deep-reasoning models across workspaces.
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <ProviderStatusBadge
                      provider="OpenAI"
                      status={openAiKeyStatus}
                      loading={!secretStatuses}
                    />
                    <ProviderStatusBadge
                      provider="Gemini"
                      status={geminiKeyStatus}
                      loading={!secretStatuses}
                    />
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Default Fast / Standard Model</Label>
                    <Select
                      value={defaultFastModel}
                      onValueChange={setDefaultFastModel}
                    >
                      <SelectTrigger className="w-full text-xs">
                        <SelectValue placeholder="Choose a fast model">
                          {selectedFastOption
                            ? `${selectedFastOption.label} · ${selectedFastOption.provider}`
                            : defaultFastModel}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent className="max-w-[360px]">
                        {!selectedFastOption && defaultFastModel && (
                          <SelectItem value={defaultFastModel}>
                            <span className="text-xs font-medium">{defaultFastModel} (saved)</span>
                          </SelectItem>
                        )}
                        {mergedModelOptions.map((opt) => (
                          <SelectItem key={opt.id} value={opt.id} className="items-start py-2">
                            <div className="flex flex-col gap-0.5 text-left">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-medium text-foreground">
                                  {opt.label}
                                </span>
                                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                                  {opt.provider}
                                </span>
                              </div>
                              <span className="text-[11px] leading-snug text-muted-foreground">
                                {opt.speedHint} · {opt.estCostLabel}
                              </span>
                              <span className="text-[10px] leading-snug text-muted-foreground/80">
                                {opt.bestFor}
                              </span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {selectedFastOption && (
                      <p className="text-[11px] leading-relaxed text-muted-foreground">
                        {selectedFastOption.speedHint} · {selectedFastOption.estCostLabel} —{" "}
                        {selectedFastOption.bestFor}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">Default Deep Reasoning / Pro Model</Label>
                    <Select
                      value={defaultReasoningModel}
                      onValueChange={setDefaultReasoningModel}
                    >
                      <SelectTrigger className="w-full text-xs">
                        <SelectValue placeholder="Choose a reasoning model">
                          {selectedReasoningOption
                            ? `${selectedReasoningOption.label} · ${selectedReasoningOption.provider}`
                            : defaultReasoningModel}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent className="max-w-[360px]">
                        {!selectedReasoningOption && defaultReasoningModel && (
                          <SelectItem value={defaultReasoningModel}>
                            <span className="text-xs font-medium">
                              {defaultReasoningModel} (saved)
                            </span>
                          </SelectItem>
                        )}
                        {mergedModelOptions.map((opt) => (
                          <SelectItem key={opt.id} value={opt.id} className="items-start py-2">
                            <div className="flex flex-col gap-0.5 text-left">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-medium text-foreground">
                                  {opt.label}
                                </span>
                                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                                  {opt.provider}
                                </span>
                              </div>
                              <span className="text-[11px] leading-snug text-muted-foreground">
                                {opt.speedHint} · {opt.estCostLabel}
                              </span>
                              <span className="text-[10px] leading-snug text-muted-foreground/80">
                                {opt.bestFor}
                              </span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {selectedReasoningOption && (
                      <p className="text-[11px] leading-relaxed text-muted-foreground">
                        {selectedReasoningOption.speedHint} · {selectedReasoningOption.estCostLabel} —{" "}
                        {selectedReasoningOption.bestFor}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-start gap-2 rounded-lg border bg-muted/20 px-3 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
                  <Info className="mt-0.5 size-3.5 shrink-0 text-primary" />
                  <span>
                    Both <strong>Google Gemini</strong> and <strong>OpenAI</strong> are live for chat routing. If a selected Gemini model hits a temporary 404/503 spike, the backend automatically falls back to <span className="font-mono text-foreground">gemini-3.5-flash-lite</span>. You can also switch models directly inside the GIA chat box.
                  </span>
                </div>
              </CardContent>
            </Card>
          )}

          {category === "payments" && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-sm">Manual Bank Transfer Accounts</CardTitle>
                  <CardDescription className="text-xs">
                    Shown to customers during checkout when paying via manual bank transfer.
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setBanks([...banks, { bankName: "", accountNumber: "", accountHolder: "" }])
                  }
                  className="h-7 cursor-pointer text-xs"
                >
                  + Add Bank
                </Button>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                {banks.map((b, idx) => (
                  <div key={idx} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-3">
                    <Input
                      placeholder="Bank Name"
                      value={b.bankName}
                      onChange={(e) => {
                        const next = [...banks];
                        next[idx] = { ...b, bankName: e.target.value };
                        setBanks(next);
                      }}
                    />
                    <Input
                      placeholder="Account Number"
                      value={b.accountNumber}
                      onChange={(e) => {
                        const next = [...banks];
                        next[idx] = { ...b, accountNumber: e.target.value };
                        setBanks(next);
                      }}
                    />
                    <div className="flex gap-1.5">
                      <Input
                        placeholder="Account Holder"
                        value={b.accountHolder}
                        onChange={(e) => {
                          const next = [...banks];
                          next[idx] = { ...b, accountHolder: e.target.value };
                          setBanks(next);
                        }}
                      />
                      <ConfirmDeleteButton
                        itemName={b.bankName || `Bank ${idx + 1}`}
                        itemType="bank account"
                        onConfirm={() => setBanks(banks.filter((_, i) => i !== idx))}
                      />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {category === "secrets" && <PlatformSecretsCard />}

          {category === "mail" && (
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-sm">SMTP configuration</CardTitle>
                  <CardDescription className="text-xs">
                    Outbound email server credentials for password resets, billing, and admin alerts.
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 cursor-pointer text-[11px]"
                  onClick={() => {
                    setSmtpHost("smtp.gmail.com");
                    setSmtpPort("465");
                    setSmtpEncryption("ssl");
                    if (!smtpFromName.trim()) {
                      setSmtpFromName(brandName || "GrowthTeam");
                    }
                    toast.info("Applied Gmail SMTP defaults (smtp.gmail.com:465 SSL)");
                  }}
                >
                  Use Gmail defaults
                </Button>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">SMTP host</Label>
                    <Input
                      value={smtpHost}
                      onChange={(e) => setSmtpHost(e.target.value)}
                      placeholder="e.g. smtp.gmail.com"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">SMTP port</Label>
                    <Input
                      inputMode="numeric"
                      value={smtpPort}
                      onChange={(e) => setSmtpPort(e.target.value.replace(/\D/g, ""))}
                      placeholder="465"
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Digits only. Examples: 465 (SSL) / 587 (TLS) / 2525.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Encryption</Label>
                    <Select
                      value={smtpEncryption}
                      onValueChange={(val) => {
                        const enc = val as "tls" | "ssl" | "none";
                        setSmtpEncryption(enc);
                        if (enc === "ssl" && smtpPort === "587") setSmtpPort("465");
                        if (enc === "tls" && smtpPort === "465") setSmtpPort("587");
                      }}
                    >
                      <SelectTrigger className="w-full text-xs">
                        <SelectValue placeholder="Select encryption" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="tls">TLS (STARTTLS · port 587)</SelectItem>
                        <SelectItem value="ssl">SSL (Implicit · port 465)</SelectItem>
                        <SelectItem value="none">None (local testing only)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">SMTP username</Label>
                    <Input
                      value={smtpUsername}
                      onChange={(e) => setSmtpUsername(e.target.value)}
                      placeholder="e.g. askgrowthteam@gmail.com"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">From address</Label>
                    <Input
                      type="email"
                      value={smtpFrom}
                      onChange={(e) => setSmtpFrom(e.target.value)}
                      placeholder="e.g. askgrowthteam@gmail.com (defaults to username)"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">From name</Label>
                    <Input
                      value={smtpFromName}
                      onChange={(e) => setSmtpFromName(e.target.value)}
                      placeholder="GrowthTeam"
                    />
                  </div>
                </div>

                <div className="space-y-2 rounded-lg border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-foreground">SMTP password</p>
                      <p className="text-[11px] text-muted-foreground">
                        For Gmail, paste a 16-character Google App Password (spaces are stripped automatically).
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {smtpPasswordStatus?.configured ? (
                        <Badge variant="secondary" className="gap-1 text-[10px]">
                          <Check className="size-2.5 text-emerald-500" />
                          Saved ({smtpPasswordStatus.maskedHint})
                          {smtpPasswordStatus.source === "env" ? " · Env" : ""}
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px] text-muted-foreground">
                          Not set
                        </Badge>
                      )}
                      {smtpPasswordStatus?.source === "vault" && (
                        <ConfirmDeleteButton
                          itemName="SMTP Password"
                          itemType="saved password"
                          onConfirm={async () => {
                            await removeSecret({ key: "SMTP_PASSWORD" });
                            toast.success("Cleared saved SMTP password");
                          }}
                        />
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <PasswordInput
                      autoComplete="new-password"
                      placeholder={
                        smtpPasswordStatus?.configured
                          ? `Enter new password to replace (${smtpPasswordStatus.maskedHint})`
                          : "xxxx xxxx xxxx xxxx"
                      }
                      value={smtpPasswordDraft}
                      onChange={(e) => setSmtpPasswordDraft(e.target.value)}
                      className="h-8 flex-1 text-xs"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!smtpPasswordDraft.trim() || savingPassword}
                      className="h-8 cursor-pointer text-xs"
                      onClick={async () => {
                        setSavingPassword(true);
                        try {
                          await setSecret({
                            key: "SMTP_PASSWORD",
                            value: smtpPasswordDraft.trim(),
                          });
                          setSmtpPasswordDraft("");
                          toast.success("SMTP password saved securely");
                        } catch (err) {
                          toast.error(getErrorMessage(err, "Could not save SMTP password"));
                        } finally {
                          setSavingPassword(false);
                        }
                      }}
                    >
                      {savingPassword
                        ? "Saving..."
                        : smtpPasswordStatus?.configured
                          ? "Change"
                          : "Save"}
                    </Button>
                  </div>
                </div>

                <div className="space-y-2 rounded-lg border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-foreground">Send test email</p>
                      <p className="text-[11px] text-muted-foreground">
                        Saves your SMTP settings and sends a live test message to verify delivery.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      type="email"
                      value={testRecipient}
                      onChange={(e) => setTestRecipient(e.target.value)}
                      placeholder="Recipient email (defaults to your admin email)"
                      className="h-8 min-w-[220px] flex-1 text-xs"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={sendingTest}
                      className="h-8 cursor-pointer gap-1.5 text-xs"
                      onClick={() => void handleSendTest()}
                    >
                      <Send className="size-3.5" />
                      {sendingTest ? "Sending..." : "Send Test Email"}
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between rounded-lg border p-3">
                    <span>Notify admins on new business signup</span>
                    <Switch
                      checked={notifyOnNewSignup}
                      onCheckedChange={setNotifyOnNewSignup}
                    />
                  </div>
                  <div className="flex items-center justify-between rounded-lg border p-3">
                    <span>Notify admins on pending bank transfer order</span>
                    <Switch
                      checked={notifyOnOrderPending}
                      onCheckedChange={setNotifyOnOrderPending}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {category === "trial_rules" && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Trial &amp; Grace Period Defaults</CardTitle>
                <CardDescription className="text-xs">
                  Default trial duration and grace days before workspace suspension.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 text-xs sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs">Default Trial Days</Label>
                  <Input
                    type="number"
                    value={trialDays}
                    onChange={(e) => setTrialDays(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Grace Period Days</Label>
                  <Input
                    type="number"
                    value={graceDays}
                    onChange={(e) => setGraceDays(e.target.value)}
                  />
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function PlatformSecretsCard() {
  const statuses = useQuery(api.saas.secrets.getSecretStatuses, {});
  const setSecret = useMutation(api.saas.secrets.setPlatformSecret);
  const removeSecret = useMutation(api.saas.secrets.removePlatformSecret);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <KeyRound className="size-4 text-primary" />
          Connected Keys &amp; Integrations
        </CardTitle>
        <CardDescription className="text-xs">
          Save platform API keys securely—write-only and never sent back to the browser.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-xs">
        {!statuses ? (
          <Skeleton className="h-32 w-full rounded-lg" />
        ) : (
          statuses
            .filter((item) => item.category !== "Email")
            .map((item) => {
            const draftVal = drafts[item.key] ?? "";
            const isSaving = savingKey === item.key;
            return (
              <div key={item.key} className="space-y-2 rounded-lg border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-medium text-foreground">{item.label}</p>
                    <p className="text-[11px] text-muted-foreground">{item.category}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {item.configured ? (
                      <Badge variant="secondary" className="gap-1 text-[10px]">
                        <Check className="size-2.5 text-emerald-500" />
                        Connected ({item.maskedHint})
                        {item.source === "env" ? " · Env" : ""}
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px] text-muted-foreground">
                        Not connected
                      </Badge>
                    )}
                    {item.source === "vault" && (
                      <ConfirmDeleteButton
                        itemName={item.label}
                        itemType="saved key"
                        onConfirm={async () => {
                          await removeSecret({ key: item.key });
                          toast.success(`Removed ${item.label}`);
                        }}
                      />
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    type="password"
                    autoComplete="new-password"
                    placeholder={
                      item.configured
                        ? `Enter new key to replace (${item.maskedHint})`
                        : item.placeholder
                    }
                    value={draftVal}
                    onChange={(e) => setDrafts((prev) => ({ ...prev, [item.key]: e.target.value }))}
                    className="h-8 flex-1 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!draftVal.trim() || isSaving}
                    className="h-8 cursor-pointer text-xs"
                    onClick={async () => {
                      setSavingKey(item.key);
                      try {
                        await setSecret({ key: item.key, value: draftVal.trim() });
                        setDrafts((prev) => ({ ...prev, [item.key]: "" }));
                        toast.success(`${item.label} saved securely`);
                      } catch (err) {
                        toast.error(getErrorMessage(err, "Could not save key"));
                      } finally {
                        setSavingKey(null);
                      }
                    }}
                  >
                    {isSaving ? "Saving..." : item.configured ? "Replace" : "Save"}
                  </Button>
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
