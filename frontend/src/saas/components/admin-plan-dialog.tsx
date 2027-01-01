import { useState } from "react";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Badge } from "@/components/ui/badge.tsx";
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
import { Switch } from "@/components/ui/switch.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { formatOrderMoney } from "@/lib/format.ts";

export type AdminPlanLimits = {
  agents: number | null;
  members: number | null;
  messagesPerMonth: number | null;
  knowledgeDocs: number | null;
  storageMb: number | null;
  whatsappChannels?: number | null;
  socialChannels?: number | null;
};

export type AdminPlanDoc = {
  _id: Id<"saasPlans">;
  slug: string;
  name: string;
  tagline: string;
  monthlyCents: number | null;
  yearlyMonthlyCents: number | null;
  trialDays: number;
  includedCredits: number;
  limits: AdminPlanLimits;
  features: string[];
  highlight?: boolean;
  isActive: boolean;
  isPublic: boolean;
  sortOrder: number;
};

type PlanTab = "identity" | "channels" | "ai" | "storage";

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

function numToInput(value: number | null | undefined): string {
  return value === null || value === undefined ? "" : String(value);
}

function parseOptionalWholeNumber(
  raw: string,
  label: string,
): { ok: true; value: number | null } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: null };
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0 || !Number.isInteger(num)) {
    return {
      ok: false,
      error: `${label} must be a whole number (0 or higher), or blank for unlimited.`,
    };
  }
  return { ok: true, value: num };
}

function parseRequiredWholeNumber(
  raw: string,
  label: string,
): { ok: true; value: number } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: `${label} is required.` };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0 || !Number.isInteger(num)) {
    return { ok: false, error: `${label} must be a whole number (0 or higher).` };
  }
  return { ok: true, value: num };
}

function parseOptionalPriceDollars(
  raw: string,
  label: string,
): { ok: true; cents: number | null } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, cents: null };
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) {
    return {
      ok: false,
      error: `${label} must be 0 or higher, or blank for Custom pricing.`,
    };
  }
  return { ok: true, cents: Math.round(num * 100) };
}

function formatStorageGb(mb: number | null | undefined): string {
  if (mb === null || mb === undefined) return "Unlimited";
  const gb = mb / 1024;
  const formattedGb = gb >= 1 ? gb.toFixed(1) : gb.toFixed(2);
  return `${mb.toLocaleString()} MB = ${formattedGb} GB`;
}

export function AdminPlanDialog({
  open,
  plan,
  symbol,
  defaultSortOrder,
  onOpenChange,
}: {
  open: boolean;
  plan: AdminPlanDoc | null;
  symbol: string;
  defaultSortOrder: number;
  onOpenChange: (open: boolean) => void;
}) {
  if (!open) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[88vh] flex-col gap-0 overflow-hidden bg-background p-0 sm:max-w-2xl">
        <AdminPlanDialogBody
          key={plan?._id ?? "new-plan"}
          plan={plan}
          symbol={symbol}
          defaultSortOrder={defaultSortOrder}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function AdminPlanDialogBody({
  plan,
  symbol,
  defaultSortOrder,
  onClose,
}: {
  plan: AdminPlanDoc | null;
  symbol: string;
  defaultSortOrder: number;
  onClose: () => void;
}) {
  const upsertPlan = useMutation(api.saas.admin.upsertPlan);
  const isEditing = Boolean(plan);

  const [tab, setTab] = useState<PlanTab>("identity");
  const [name, setName] = useState(plan?.name ?? "");
  const [slug, setSlug] = useState(plan?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(plan));
  const [tagline, setTagline] = useState(plan?.tagline ?? "");
  const [monthlyDollars, setMonthlyDollars] = useState(
    plan ? (plan.monthlyCents === null ? "" : String(plan.monthlyCents / 100)) : "49",
  );
  const [yearlyDollars, setYearlyDollars] = useState(
    plan
      ? plan.yearlyMonthlyCents === null
        ? ""
        : String(plan.yearlyMonthlyCents / 100)
      : "39",
  );
  const [trialDays, setTrialDays] = useState(plan ? String(plan.trialDays) : "14");
  const [includedCredits, setIncludedCredits] = useState(
    plan ? String(plan.includedCredits) : "5000",
  );
  const [sortOrder, setSortOrder] = useState(
    plan ? String(plan.sortOrder) : String(defaultSortOrder),
  );
  const [isActive, setIsActive] = useState(plan ? plan.isActive : true);
  const [isPublic, setIsPublic] = useState(plan ? plan.isPublic : true);
  const [highlight, setHighlight] = useState(Boolean(plan?.highlight));

  // Tab 2: Channels & Seats
  const [membersLimit, setMembersLimit] = useState(
    plan ? numToInput(plan.limits.members) : "10",
  );
  const [agentsLimit, setAgentsLimit] = useState(
    plan ? numToInput(plan.limits.agents) : "25",
  );
  const [whatsappLimit, setWhatsappLimit] = useState(
    plan ? numToInput(plan.limits.whatsappChannels) : "",
  );
  const [socialLimit, setSocialLimit] = useState(
    plan ? numToInput(plan.limits.socialChannels) : "",
  );

  // Tab 3: AI & Limits (+ preserved feature bullets)
  const [messagesLimit, setMessagesLimit] = useState(
    plan ? numToInput(plan.limits.messagesPerMonth) : "",
  );
  const [docsLimit, setDocsLimit] = useState(
    plan ? numToInput(plan.limits.knowledgeDocs) : "50",
  );
  const [featuresText, setFeaturesText] = useState((plan?.features ?? []).join("\n"));

  // Tab 4: Storage
  const [storageMb, setStorageMb] = useState(
    plan ? numToInput(plan.limits.storageMb) : "10240",
  );

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Live summary bar calculations
  const parsedSummaryPrice = parseOptionalPriceDollars(monthlyDollars, "Monthly price");
  const priceLabel = !parsedSummaryPrice.ok
    ? "Check price"
    : parsedSummaryPrice.cents === null
      ? "Custom"
      : `${formatOrderMoney(parsedSummaryPrice.cents, symbol)}/mo`;

  const creditsNum = Number(includedCredits.trim());
  const creditsLabel =
    includedCredits.trim() !== "" && Number.isFinite(creditsNum) && creditsNum >= 0
      ? `${Math.round(creditsNum).toLocaleString()} credits`
      : "— credits";

  const trialNum = Number(trialDays.trim());
  const trialLabel =
    trialDays.trim() !== "" && Number.isFinite(trialNum) && trialNum >= 0
      ? `${Math.round(trialNum)}d trial`
      : "— trial";

  const storageTrimmed = storageMb.trim();
  const storageNum = Number(storageTrimmed);
  const storageReadout = !storageTrimmed
    ? "Unlimited storage"
    : Number.isFinite(storageNum) && storageNum >= 0 && Number.isInteger(storageNum)
      ? formatStorageGb(storageNum)
      : "Enter a whole number (MB) or leave blank for unlimited";

  const handleSave = async () => {
    setError(null);

    const cleanName = name.trim();
    if (!cleanName || cleanName.length > 60) {
      setTab("identity");
      setError("Plan name is required (up to 60 characters).");
      return;
    }

    const cleanSlug = slug.trim().toLowerCase();
    if (!cleanSlug || cleanSlug.length > 40 || !/^[a-z0-9][a-z0-9-_]*$/.test(cleanSlug)) {
      setTab("identity");
      setError("Slug must start with a letter or number and use only lowercase letters, numbers, hyphens, or underscores.");
      return;
    }

    const cleanTagline = tagline.trim();
    if (!cleanTagline || cleanTagline.length > 160) {
      setTab("identity");
      setError("Tagline is required (up to 160 characters).");
      return;
    }

    const monthlyRes = parseOptionalPriceDollars(monthlyDollars, "Monthly price");
    if (!monthlyRes.ok) {
      setTab("identity");
      setError(monthlyRes.error);
      return;
    }

    const yearlyRes = parseOptionalPriceDollars(yearlyDollars, "Yearly/mo price");
    if (!yearlyRes.ok) {
      setTab("identity");
      setError(yearlyRes.error);
      return;
    }

    const trialRes = parseRequiredWholeNumber(trialDays, "Trial days");
    if (!trialRes.ok) {
      setTab("identity");
      setError(trialRes.error);
      return;
    }

    const creditsRes = parseRequiredWholeNumber(includedCredits, "Included monthly AI credits");
    if (!creditsRes.ok) {
      setTab("identity");
      setError(creditsRes.error);
      return;
    }

    let resolvedSortOrder = plan?.sortOrder ?? defaultSortOrder;
    if (sortOrder.trim() !== "") {
      const parsedSort = Number(sortOrder.trim());
      if (!Number.isFinite(parsedSort) || !Number.isInteger(parsedSort)) {
        setTab("identity");
        setError("Sort order must be a whole number.");
        return;
      }
      resolvedSortOrder = parsedSort;
    }

    const membersRes = parseOptionalWholeNumber(membersLimit, "Max team seats");
    if (!membersRes.ok) {
      setTab("channels");
      setError(membersRes.error);
      return;
    }
    const agentsRes = parseOptionalWholeNumber(agentsLimit, "Max AI agents");
    if (!agentsRes.ok) {
      setTab("channels");
      setError(agentsRes.error);
      return;
    }
    const whatsappRes = parseOptionalWholeNumber(whatsappLimit, "Max WhatsApp lines");
    if (!whatsappRes.ok) {
      setTab("channels");
      setError(whatsappRes.error);
      return;
    }
    const socialRes = parseOptionalWholeNumber(socialLimit, "Max social channels");
    if (!socialRes.ok) {
      setTab("channels");
      setError(socialRes.error);
      return;
    }

    const messagesRes = parseOptionalWholeNumber(messagesLimit, "Max AI replies / month");
    if (!messagesRes.ok) {
      setTab("ai");
      setError(messagesRes.error);
      return;
    }
    const docsRes = parseOptionalWholeNumber(docsLimit, "Max knowledge docs");
    if (!docsRes.ok) {
      setTab("ai");
      setError(docsRes.error);
      return;
    }

    const storageRes = parseOptionalWholeNumber(storageMb, "Total storage (MB)");
    if (!storageRes.ok) {
      setTab("storage");
      setError(storageRes.error);
      return;
    }

    const features = featuresText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      await upsertPlan({
        planId: plan?._id,
        slug: cleanSlug,
        name: cleanName,
        tagline: cleanTagline,
        monthlyCents: monthlyRes.cents,
        yearlyMonthlyCents: yearlyRes.cents,
        trialDays: trialRes.value,
        includedCredits: creditsRes.value,
        limits: {
          agents: agentsRes.value,
          members: membersRes.value,
          messagesPerMonth: messagesRes.value,
          knowledgeDocs: docsRes.value,
          storageMb: storageRes.value,
          whatsappChannels: whatsappRes.value,
          socialChannels: socialRes.value,
        },
        features,
        highlight,
        isActive,
        isPublic,
        sortOrder: resolvedSortOrder,
      });
      toast.success(isEditing ? `Saved "${cleanName}" plan` : `Created "${cleanName}" plan`);
      onClose();
    } catch (err) {
      const message = getErrorMessage(err, "Could not save plan");
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <DialogHeader className="border-b px-6 pt-5 pb-3.5 text-left">
        <DialogTitle>{isEditing ? `Edit ${plan?.name ?? "Plan"}` : "Add Subscription Plan"}</DialogTitle>
        <DialogDescription className="text-xs">
          Set pricing, visibility, team &amp; channel allowances, AI limits, and storage.
        </DialogDescription>
      </DialogHeader>

      {/* Sticky live summary bar */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b bg-muted/30 px-6 py-2.5 text-xs">
        <span className="font-semibold text-foreground">{name.trim() || "Untitled plan"}</span>
        <span className="text-muted-foreground">·</span>
        <span className="font-medium text-foreground">{priceLabel}</span>
        <span className="text-muted-foreground">·</span>
        <span className="text-muted-foreground">{creditsLabel}</span>
        <span className="text-muted-foreground">·</span>
        <span className="text-muted-foreground">{trialLabel}</span>
        <span className="text-muted-foreground">·</span>
        <Badge variant="outline" className="h-5 px-1.5 text-[10px] font-normal">
          {isPublic ? "Public" : "Private"}
        </Badge>
        <Badge
          variant={isActive ? "secondary" : "outline"}
          className="h-5 px-1.5 text-[10px] font-normal"
        >
          {isActive ? "Active" : "Hidden"}
        </Badge>
        {highlight && (
          <Badge className="h-5 bg-primary/15 px-1.5 text-[10px] font-medium text-primary hover:bg-primary/15">
            Popular
          </Badge>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
        <Tabs value={tab} onValueChange={(v) => setTab(v as PlanTab)} className="space-y-4">
          <TabsList variant="segmented" className="w-full justify-start">
            <TabsTrigger value="identity">Identity</TabsTrigger>
            <TabsTrigger value="channels">Channels &amp; Seats</TabsTrigger>
            <TabsTrigger value="ai">AI &amp; Limits</TabsTrigger>
            <TabsTrigger value="storage">Storage</TabsTrigger>
          </TabsList>

          {error && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}

          <TabsContent value="identity" className="space-y-4">
            <div className="grid gap-3.5 text-xs sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="plan-name" className="text-xs">
                  Plan Name
                </Label>
                <Input
                  id="plan-name"
                  placeholder="e.g. Growth"
                  value={name}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    setName(nextName);
                    if (!isEditing && !slugTouched) {
                      setSlug(slugify(nextName));
                    }
                    if (error) setError(null);
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="plan-slug" className="text-xs">
                  Slug
                </Label>
                <Input
                  id="plan-slug"
                  placeholder="e.g. growth"
                  className="font-mono text-xs"
                  value={slug}
                  disabled={isEditing}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(e.target.value.toLowerCase());
                    if (error) setError(null);
                  }}
                />
                {isEditing && (
                  <p className="text-[11px] text-muted-foreground">
                    Locked so existing businesses stay linked to this plan.
                  </p>
                )}
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="plan-tagline" className="text-xs">
                  Tagline
                </Label>
                <Input
                  id="plan-tagline"
                  placeholder="Short plain-English summary shown under the plan name"
                  value={tagline}
                  onChange={(e) => {
                    setTagline(e.target.value);
                    if (error) setError(null);
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="plan-monthly" className="text-xs">
                  Monthly Price ({symbol})
                </Label>
                <Input
                  id="plan-monthly"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Blank = Custom"
                  value={monthlyDollars}
                  onChange={(e) => {
                    setMonthlyDollars(e.target.value);
                    if (error) setError(null);
                  }}
                />
                <p className="text-[11px] text-muted-foreground">Blank = Custom pricing.</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="plan-yearly" className="text-xs">
                  Yearly/mo Price ({symbol})
                </Label>
                <Input
                  id="plan-yearly"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Blank = Custom"
                  value={yearlyDollars}
                  onChange={(e) => {
                    setYearlyDollars(e.target.value);
                    if (error) setError(null);
                  }}
                />
                <p className="text-[11px] text-muted-foreground">
                  Effective monthly price when billed yearly. Blank = Custom.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="plan-trial" className="text-xs">
                  Trial Days
                </Label>
                <Input
                  id="plan-trial"
                  type="number"
                  min="0"
                  step="1"
                  value={trialDays}
                  onChange={(e) => {
                    setTrialDays(e.target.value);
                    if (error) setError(null);
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="plan-credits" className="text-xs">
                  Included Monthly AI Credits
                </Label>
                <Input
                  id="plan-credits"
                  type="number"
                  min="0"
                  step="1"
                  value={includedCredits}
                  onChange={(e) => {
                    setIncludedCredits(e.target.value);
                    if (error) setError(null);
                  }}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="plan-sort" className="text-xs">
                  Sort Order <span className="font-normal text-muted-foreground">(optional)</span>
                </Label>
                <Input
                  id="plan-sort"
                  type="number"
                  step="1"
                  className="max-w-40"
                  value={sortOrder}
                  onChange={(e) => {
                    setSortOrder(e.target.value);
                    if (error) setError(null);
                  }}
                />
                <p className="text-[11px] text-muted-foreground">
                  Lower numbers appear first on the pricing page and in Admin.
                </p>
              </div>
            </div>

            <div className="space-y-2.5 rounded-xl border bg-muted/20 p-3.5">
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <Label htmlFor="plan-active" className="text-xs font-medium">
                    Active
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    Turn off to hide this plan from new signups and upgrades.
                  </p>
                </div>
                <Switch id="plan-active" checked={isActive} onCheckedChange={setIsActive} />
              </div>
              <div className="flex items-center justify-between gap-4 border-t pt-2.5">
                <div className="space-y-0.5">
                  <Label htmlFor="plan-public" className="text-xs font-medium">
                    Show on Pricing Page
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    Private plans can still be assigned manually by an admin.
                  </p>
                </div>
                <Switch id="plan-public" checked={isPublic} onCheckedChange={setIsPublic} />
              </div>
              <div className="flex items-center justify-between gap-4 border-t pt-2.5">
                <div className="space-y-0.5">
                  <Label htmlFor="plan-highlight" className="text-xs font-medium">
                    Highlight (&ldquo;Popular&rdquo;)
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    Adds a subtle recommended badge on the pricing page.
                  </p>
                </div>
                <Switch id="plan-highlight" checked={highlight} onCheckedChange={setHighlight} />
              </div>
            </div>
          </TabsContent>

          <TabsContent value="channels" className="space-y-4">
            <p className="text-xs text-muted-foreground">
              Control how many people, AI assistants, and connected lines each business on this plan can use.
            </p>
            <div className="grid gap-4 text-xs sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="limit-members" className="text-xs">
                  Max Team Seats
                </Label>
                <Input
                  id="limit-members"
                  type="number"
                  min="0"
                  step="1"
                  placeholder="Unlimited"
                  value={membersLimit}
                  onChange={(e) => {
                    setMembersLimit(e.target.value);
                    if (error) setError(null);
                  }}
                />
                <p className="text-[11px] text-muted-foreground">Blank = unlimited</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="limit-agents" className="text-xs">
                  Max AI Agents
                </Label>
                <Input
                  id="limit-agents"
                  type="number"
                  min="0"
                  step="1"
                  placeholder="Unlimited"
                  value={agentsLimit}
                  onChange={(e) => {
                    setAgentsLimit(e.target.value);
                    if (error) setError(null);
                  }}
                />
                <p className="text-[11px] text-muted-foreground">Blank = unlimited</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="limit-whatsapp" className="text-xs">
                  Max WhatsApp Lines
                </Label>
                <Input
                  id="limit-whatsapp"
                  type="number"
                  min="0"
                  step="1"
                  placeholder="Unlimited"
                  value={whatsappLimit}
                  onChange={(e) => {
                    setWhatsappLimit(e.target.value);
                    if (error) setError(null);
                  }}
                />
                <p className="text-[11px] text-muted-foreground">Blank = unlimited</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="limit-social" className="text-xs">
                  Max Social Channels
                </Label>
                <Input
                  id="limit-social"
                  type="number"
                  min="0"
                  step="1"
                  placeholder="Unlimited"
                  value={socialLimit}
                  onChange={(e) => {
                    setSocialLimit(e.target.value);
                    if (error) setError(null);
                  }}
                />
                <p className="text-[11px] text-muted-foreground">Blank = unlimited</p>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="ai" className="space-y-4">
            <div className="grid gap-4 text-xs sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="limit-messages" className="text-xs">
                  Max AI Replies / month
                </Label>
                <Input
                  id="limit-messages"
                  type="number"
                  min="0"
                  step="1"
                  placeholder="Unlimited"
                  value={messagesLimit}
                  onChange={(e) => {
                    setMessagesLimit(e.target.value);
                    if (error) setError(null);
                  }}
                />
                <p className="text-[11px] text-muted-foreground">Blank = unlimited</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="limit-docs" className="text-xs">
                  Max Knowledge Docs
                </Label>
                <Input
                  id="limit-docs"
                  type="number"
                  min="0"
                  step="1"
                  placeholder="Unlimited"
                  value={docsLimit}
                  onChange={(e) => {
                    setDocsLimit(e.target.value);
                    if (error) setError(null);
                  }}
                />
                <p className="text-[11px] text-muted-foreground">Blank = unlimited</p>
              </div>
            </div>

            <div className="space-y-1.5 border-t pt-4">
              <Label htmlFor="plan-features" className="text-xs">
                Pricing Card Highlights{" "}
                <span className="font-normal text-muted-foreground">(optional)</span>
              </Label>
              <Textarea
                id="plan-features"
                rows={4}
                placeholder="One feature bullet per line"
                className="text-xs"
                value={featuresText}
                onChange={(e) => setFeaturesText(e.target.value)}
              />
              <p className="text-[11px] text-muted-foreground">
                One feature bullet per line. Existing bullets are preserved automatically.
              </p>
            </div>
          </TabsContent>

          <TabsContent value="storage" className="space-y-4">
            <div className="space-y-2 rounded-xl border bg-muted/20 p-4 text-xs">
              <Label htmlFor="limit-storage" className="text-xs">
                Total Storage (MB)
              </Label>
              <Input
                id="limit-storage"
                type="number"
                min="0"
                step="1"
                placeholder="Unlimited"
                className="max-w-xs bg-background"
                value={storageMb}
                onChange={(e) => {
                  setStorageMb(e.target.value);
                  if (error) setError(null);
                }}
              />
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                <span className="text-muted-foreground">Blank = unlimited</span>
                <Badge variant="outline" className="font-mono text-[11px] font-normal">
                  {storageReadout}
                </Badge>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>

      <DialogFooter className="border-t bg-background px-6 py-3.5">
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="button" className="cursor-pointer" disabled={saving} onClick={() => void handleSave()}>
          {saving ? "Saving..." : isEditing ? "Save Changes" : "Create Plan"}
        </Button>
      </DialogFooter>
    </>
  );
}
