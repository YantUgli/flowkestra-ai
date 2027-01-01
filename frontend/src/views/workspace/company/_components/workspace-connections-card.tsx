import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useSearchParams } from "react-router-dom";
import { Check, CheckCircle2, ChevronRight, Plug, Save, Sparkles, Users } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { getSlugsForProvider, PROVIDER_LABELS } from "@/convex/lib/integrations.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { IntegrationActionCard } from "@/components/integration-action-card.tsx";
import { IntegrationIcon } from "@/components/integration-icon.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible.tsx";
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

type ApiProvider =
  | "notion"
  | "trello"
  | "github"
  | "canva"
  | "figma"
  | "slack"
  | "discord"
  | "linkedin"
  | "outlook"
  | "microsoft_teams"
  | "cloudflare"
  | "paypal"
  | "linear"
  | "jira"
  | "hubspot"
  | "salesforce"
  | "stripe"
  | "zendesk"
  | "asana";

const API_PROVIDERS: {
  id: ApiProvider;
  name: string;
  description: string;
  needsBaseUrl?: boolean;
  baseUrlLabel?: string;
  baseUrlPlaceholder?: string;
  needsSecondary?: boolean;
  labelPlaceholder: string;
  tokenLabel: string;
  secondaryLabel?: string;
}[] = [
  {
    id: "canva",
    name: "Canva",
    description: "Create, inspect, and export Canva designs & brand assets.",
    labelPlaceholder: "Canva Workspace",
    tokenLabel: "Canva OAuth Access Token",
  },
  {
    id: "figma",
    name: "Figma",
    description: "Read Figma files, frames, components, and comments.",
    labelPlaceholder: "Design Team Figma",
    tokenLabel: "Personal Access Token (figd_...)",
  },
  {
    id: "notion",
    name: "Notion",
    description: "Search Notion pages and databases, read content, and create notes.",
    labelPlaceholder: "Company Notion",
    tokenLabel: "Internal Integration Secret (ntn_... / secret_...)",
  },
  {
    id: "trello",
    name: "Trello",
    description: "List boards and cards, create cards, and move cards across lists.",
    needsSecondary: true,
    labelPlaceholder: "My Trello",
    tokenLabel: "Trello API Key",
    secondaryLabel: "Trello API Token",
  },
  {
    id: "github",
    name: "GitHub",
    description: "Search repositories and issues, and create issues or comments.",
    labelPlaceholder: "GitHub Workspace",
    tokenLabel: "Personal Access Token (ghp_... / github_pat_...)",
  },
  {
    id: "slack",
    name: "Slack",
    description: "List channels, read threads, and post messages.",
    labelPlaceholder: "Company Slack",
    tokenLabel: "Bot User OAuth Token (xoxb-...)",
  },
  {
    id: "discord",
    name: "Discord",
    description: "Read channel messages and send updates to Discord.",
    labelPlaceholder: "Community Discord",
    tokenLabel: "Discord Bot Token",
  },
  {
    id: "linkedin",
    name: "LinkedIn",
    description: "Read LinkedIn profile info and publish company posts.",
    labelPlaceholder: "LinkedIn Page",
    tokenLabel: "LinkedIn OAuth Access Token",
  },
  {
    id: "outlook",
    name: "Outlook",
    description: "Search, read, and send Outlook email via Microsoft Graph.",
    labelPlaceholder: "Work Outlook",
    tokenLabel: "Microsoft Graph Access Token",
  },
  {
    id: "microsoft_teams",
    name: "Microsoft Teams",
    description: "List teams/channels, read messages, and post updates.",
    labelPlaceholder: "Company Teams",
    tokenLabel: "Microsoft Graph Access Token",
  },
  {
    id: "cloudflare",
    name: "Cloudflare Developer Platform",
    description: "List zones, DNS records, and Workers scripts.",
    labelPlaceholder: "Cloudflare Account",
    tokenLabel: "Cloudflare API Token",
  },
  {
    id: "linear",
    name: "Linear",
    description: "Search, create, and track Linear issues.",
    labelPlaceholder: "Engineering Linear",
    tokenLabel: "Linear API Key (lin_api_...)",
  },
  {
    id: "jira",
    name: "Jira",
    description: "Search, create, and comment on Jira issues.",
    needsBaseUrl: true,
    baseUrlLabel: "Jira Site URL",
    baseUrlPlaceholder: "https://yourteam.atlassian.net",
    needsSecondary: true,
    labelPlaceholder: "Company Jira",
    tokenLabel: "Atlassian API Token",
    secondaryLabel: "Atlassian Account Email",
  },
  {
    id: "asana",
    name: "Asana",
    description: "List projects/tasks and create or complete tasks.",
    labelPlaceholder: "Ops Asana",
    tokenLabel: "Asana Personal Access Token",
  },
  {
    id: "hubspot",
    name: "HubSpot",
    description: "Search and create HubSpot contacts and deals.",
    labelPlaceholder: "Sales HubSpot",
    tokenLabel: "Private App Access Token (pat-...)",
  },
  {
    id: "salesforce",
    name: "Salesforce",
    description: "Run SOQL queries and create or update CRM records.",
    needsBaseUrl: true,
    baseUrlLabel: "Salesforce Instance URL",
    baseUrlPlaceholder: "https://yourorg.my.salesforce.com",
    labelPlaceholder: "Company Salesforce",
    tokenLabel: "Salesforce OAuth Access Token",
  },
  {
    id: "stripe",
    name: "Stripe",
    description: "Look up customers, charges, invoices, and subscriptions.",
    labelPlaceholder: "Live Stripe",
    tokenLabel: "Stripe Restricted / Secret Key (rk_... / sk_...)",
  },
  {
    id: "paypal",
    name: "PayPal",
    description: "Look up PayPal orders, invoices, and transactions.",
    needsBaseUrl: true,
    baseUrlLabel: "PayPal API Base URL (optional)",
    baseUrlPlaceholder: "https://api-m.paypal.com",
    needsSecondary: true,
    labelPlaceholder: "Business PayPal",
    tokenLabel: "PayPal Client ID",
    secondaryLabel: "PayPal Client Secret",
  },
  {
    id: "zendesk",
    name: "Zendesk",
    description: "Search, read, and reply to Zendesk support tickets.",
    needsBaseUrl: true,
    baseUrlLabel: "Zendesk Subdomain URL",
    baseUrlPlaceholder: "https://yourcompany.zendesk.com",
    needsSecondary: true,
    labelPlaceholder: "Support Zendesk",
    tokenLabel: "Zendesk API Token",
    secondaryLabel: "Zendesk Agent Email",
  },
];

export default function WorkspaceConnectionsCard({
  workspaceId,
}: {
  workspaceId: Id<"workspaces">;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const connections = useQuery(api.connections.list, { workspaceId });
  const crmSettings = useQuery(api.crm.getSettings, { workspaceId });
  const updateTrackingSettings = useMutation(api.crm.updateTrackingSettings);
  const membership = useQuery(api.members.getMyMembership, { workspaceId });
  const saveApiKey = useMutation(api.connections.saveApiKeyConnection);
  const disconnect = useMutation(api.connections.disconnect);
  const createGoogleAuthUrl = useMutation(api.connections.createGoogleAuthUrl);

  const [editing, setEditing] = useState<(typeof API_PROVIDERS)[number] | null>(null);
  const [accountLabel, setAccountLabel] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [secondarySecret, setSecondarySecret] = useState("");
  const [saving, setSaving] = useState(false);

  const [metaPixelId, setMetaPixelId] = useState("");
  const [ga4MeasurementId, setGa4MeasurementId] = useState("");
  const [tiktokPixelId, setTiktokPixelId] = useState("");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [trackingSyncedKey, setTrackingSyncedKey] = useState("");
  const [savingTracking, setSavingTracking] = useState(false);
  const [moreAppsOpen, setMoreAppsOpen] = useState(false);
  const [trackingOpenOverride, setTrackingOpenOverride] = useState<boolean | null>(null);

  if (crmSettings) {
    const key = [
      crmSettings.metaPixelId ?? "",
      crmSettings.ga4MeasurementId ?? "",
      crmSettings.tiktokPixelId ?? "",
      crmSettings.webhookUrl ?? "",
    ].join("|");
    if (key !== trackingSyncedKey) {
      setTrackingSyncedKey(key);
      setMetaPixelId(crmSettings.metaPixelId ?? "");
      setGa4MeasurementId(crmSettings.ga4MeasurementId ?? "");
      setTiktokPixelId(crmSettings.tiktokPixelId ?? "");
      setWebhookUrl(crmSettings.webhookUrl ?? "");
    }
  }

  const trackingDirty =
    Boolean(crmSettings) &&
    (metaPixelId.trim() !== (crmSettings?.metaPixelId ?? "") ||
      ga4MeasurementId.trim() !== (crmSettings?.ga4MeasurementId ?? "") ||
      tiktokPixelId.trim() !== (crmSettings?.tiktokPixelId ?? "") ||
      webhookUrl.trim() !== (crmSettings?.webhookUrl ?? ""));

  const handleSaveTracking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || savingTracking) return;
    setSavingTracking(true);
    try {
      await updateTrackingSettings({
        workspaceId,
        metaPixelId: metaPixelId.trim(),
        ga4MeasurementId: ga4MeasurementId.trim(),
        tiktokPixelId: tiktokPixelId.trim(),
        webhookUrl: webhookUrl.trim(),
      });
      toast.success("Tracking pixels & webhook saved");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save tracking settings"));
    } finally {
      setSavingTracking(false);
    }
  };
  const [connectingGoogle, setConnectingGoogle] = useState(false);

  const isAdmin = membership?.role === "owner" || membership?.role === "admin";
  const accessSummary = useQuery(
    api.agents.getIntegrationAccessSummary,
    isAdmin ? { workspaceId } : "skip",
  );
  const batchGrantSlugs = useMutation(api.agents.batchGrantIntegrationSlugs);

  const [grantPromptProvider, setGrantPromptProvider] = useState<{
    provider: string;
    label: string;
  } | null>(null);
  const [pendingGoogleGrantPrompt, setPendingGoogleGrantPrompt] = useState(
    () => searchParams.get("connected") === "google",
  );
  const [agentGrantOverrides, setAgentGrantOverrides] = useState<Record<string, boolean>>({});
  const [grantingAgents, setGrantingAgents] = useState(false);
  const handledConnectRef = useRef<string | null>(null);

  const byProvider = useMemo(
    () => new Map((connections ?? []).map((c) => [c.provider, c])),
    [connections],
  );
  const googleConn = byProvider.get("google");
  const connectedApiProviders = useMemo(
    () => API_PROVIDERS.filter((prov) => byProvider.has(prov.id)),
    [byProvider],
  );
  const unconnectedApiProviders = useMemo(
    () => API_PROVIDERS.filter((prov) => !byProvider.has(prov.id)),
    [byProvider],
  );
  const hasSavedTracking = Boolean(
    crmSettings?.metaPixelId?.trim() ||
      crmSettings?.ga4MeasurementId?.trim() ||
      crmSettings?.tiktokPixelId?.trim() ||
      crmSettings?.webhookUrl?.trim(),
  );
  const trackingOpen = trackingOpenOverride ?? hasSavedTracking;
  const connectParam = searchParams.get("connect")?.trim().toLowerCase() ?? "";
  const highlightedGoogle = connectParam === "google" && !googleConn;

  useEffect(() => {
    const connected = searchParams.get("connected");
    const oauthErr = searchParams.get("oauthError");
    if (connected === "google") {
      toast.success("Google account connected!");
      const next = new URLSearchParams(searchParams);
      next.delete("connected");
      setSearchParams(next, { replace: true });
    } else if (oauthErr) {
      toast.error(`Google connection failed (${oauthErr}).`);
      const next = new URLSearchParams(searchParams);
      next.delete("oauthError");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    if (!connectParam || !isAdmin || connections === undefined) return;
    if (connectParam === "google") return;
    if (handledConnectRef.current === connectParam) return;
    const matched = API_PROVIDERS.find((p) => p.id === connectParam);
    if (!matched) return;
    handledConnectRef.current = connectParam;
    const timer = window.setTimeout(() => {
      const existing = byProvider.get(matched.id);
      setEditing(matched);
      setAccountLabel(existing?.accountLabel ?? matched.labelPlaceholder);
      setBaseUrl(existing?.baseUrl ?? matched.baseUrlPlaceholder ?? "");
      setAccessToken("");
      setSecondarySecret("");
      const next = new URLSearchParams(searchParams);
      next.delete("connect");
      setSearchParams(next, { replace: true });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [connectParam, isAdmin, connections, byProvider, searchParams, setSearchParams]);

  const handleConnectGoogle = async () => {
    setConnectingGoogle(true);
    try {
      const res = await createGoogleAuthUrl({
        workspaceId,
        redirectAfter: `${window.location.origin}/w/${workspaceId}/settings?tab=integrations`,
      });
      window.location.href = res.url;
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not start Google sign-in."));
      setConnectingGoogle(false);
    }
  };

  const handleDisconnect = async (provider: string, name: string) => {
    try {
      await disconnect({ workspaceId, provider });
      toast.success(`${name} disconnected`);
    } catch (err) {
      toast.error(getErrorMessage(err, `Could not disconnect ${name}`));
    }
  };

  const openModal = (prov: (typeof API_PROVIDERS)[number]) => {
    const existing = byProvider.get(prov.id);
    setEditing(prov);
    setAccountLabel(existing?.accountLabel ?? prov.labelPlaceholder);
    setBaseUrl(existing?.baseUrl ?? prov.baseUrlPlaceholder ?? "");
    setAccessToken("");
    setSecondarySecret("");
  };

  const handleSaveApi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    const savedProvider = editing.id;
    const savedLabel = PROVIDER_LABELS[savedProvider] ?? editing.name;
    try {
      await saveApiKey({
        workspaceId,
        provider: editing.id,
        accountLabel: accountLabel.trim() || editing.name,
        baseUrl: editing.needsBaseUrl ? baseUrl.trim() : undefined,
        accessToken: accessToken.trim(),
        secondarySecret: editing.needsSecondary ? secondarySecret.trim() : undefined,
      });
      toast.success(`${editing.name} connected!`);
      setEditing(null);
      if (isAdmin && getSlugsForProvider(savedProvider).length > 0) {
        setAgentGrantOverrides({});
        setGrantPromptProvider({ provider: savedProvider, label: savedLabel });
      }
    } catch (err) {
      toast.error(getErrorMessage(err, `Could not connect ${editing.name}`));
    } finally {
      setSaving(false);
    }
  };

  const activeGrantPrompt =
    grantPromptProvider ??
    (pendingGoogleGrantPrompt && isAdmin
      ? { provider: "google", label: PROVIDER_LABELS.google ?? "Google Workspace" }
      : null);

  const activeGrantSlugs = activeGrantPrompt
    ? getSlugsForProvider(activeGrantPrompt.provider)
    : [];

  const closeGrantPrompt = () => {
    setGrantPromptProvider(null);
    setPendingGoogleGrantPrompt(false);
    setAgentGrantOverrides({});
  };

  const getAgentChecked = (agent: { _id: Id<"agents">; systemRole: string | null; integrations: string[] }) => {
    if (agent._id in agentGrantOverrides) {
      return Boolean(agentGrantOverrides[agent._id]);
    }
    const hasAll = activeGrantSlugs.every((slug) => agent.integrations.includes(slug));
    if (hasAll) return false;
    return agent.systemRole === "gia";
  };

  const handleConfirmGrantTeam = async () => {
    if (!activeGrantPrompt || activeGrantSlugs.length === 0 || !accessSummary) return;
    const selectedAgents = accessSummary.filter((agent) => getAgentChecked(agent));
    if (selectedAgents.length === 0) {
      closeGrantPrompt();
      return;
    }
    setGrantingAgents(true);
    try {
      await batchGrantSlugs({
        workspaceId,
        slugs: activeGrantSlugs,
        agentIds: selectedAgents.map((a) => a._id),
      });
      toast.success(
        `Enabled ${activeGrantPrompt.label} for ${selectedAgents.map((a) => a.name).join(" & ")}`,
      );
      closeGrantPrompt();
    } catch (err) {
      toast.error(getErrorMessage(err, `Could not enable ${activeGrantPrompt.label} for your AI team`));
    } finally {
      setGrantingAgents(false);
    }
  };

  return (
    <div className="space-y-4 rounded-xl border bg-card p-6">
      <div className="flex items-center gap-2">
        <Plug className="size-4 text-primary" />
        <h2 className="text-base font-semibold">Workspace Connections</h2>
      </div>
      <p className="text-xs text-muted-foreground">
        Connect your company&apos;s external accounts once here. Any agent with that integration enabled can use it safely.
      </p>

      <div className="grid gap-2.5 sm:grid-cols-2">
        {/* 1-Click Google OAuth Connection */}
        <IntegrationActionCard
          slug="google"
          title="Google Workspace"
          description="Docs, Drive, Sheets, Gmail, Calendar & Analytics."
          className={
            highlightedGoogle
              ? "bg-background/60 ring-2 ring-primary ring-offset-2 ring-offset-background"
              : "bg-background/60"
          }
          connected={Boolean(googleConn)}
          disabled={!isAdmin || connectingGoogle}
          actionLabel={isAdmin ? (connectingGoogle ? "..." : googleConn ? "Connected" : "Connect") : googleConn ? "Connected" : "Admin"}
          onAction={isAdmin && !googleConn ? () => void handleConnectGoogle() : undefined}
          badge={
            googleConn ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-500">
                <CheckCircle2 className="size-2.5" />
                {googleConn.accountLabel}
              </span>
            ) : highlightedGoogle ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                Click Connect
              </span>
            ) : undefined
          }
          actionElement={
            isAdmin && googleConn ? (
              <ConfirmDeleteButton
                size="sm"
                variant="outline"
                title="Disconnect Google?"
                description="Agents using this company Google account will lose access until reconnected."
                confirmLabel="Disconnect"
                ariaLabel="Disconnect Google"
                className="flex h-auto w-18 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-1.5 py-1.5 text-emerald-500 hover:border-destructive/50 hover:bg-destructive/10 hover:text-destructive"
                onConfirm={() => handleDisconnect("google", "Google")}
              >
                <IntegrationIcon slug="google" className="size-7" />
                <span className="inline-flex items-center gap-0.5 text-[10px] font-medium leading-none">
                  <Check className="size-2.5" />
                  Connected
                </span>
              </ConfirmDeleteButton>
            ) : undefined
          }
        />

        {/* Already-Connected API-Key Integrations */}
        {connectedApiProviders.map((prov) => {
          const conn = byProvider.get(prov.id);
          return (
            <IntegrationActionCard
              key={prov.id}
              slug={prov.id}
              title={prov.name}
              description={prov.description}
              className="bg-background/60"
              connected={Boolean(conn)}
              actionLabel={isAdmin ? undefined : conn ? "Connected" : "Admin"}
              ariaLabel={conn ? `Manage ${prov.name}` : `Connect ${prov.name}`}
              onAction={isAdmin ? () => openModal(prov) : undefined}
              badge={
                conn ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-500">
                    <CheckCircle2 className="size-2.5" />
                    {conn.accountLabel}
                  </span>
                ) : undefined
              }
            />
          );
        })}
      </div>

      {/* Unconnected API-Key Developer Providers (Progressive Disclosure) */}
      {unconnectedApiProviders.length > 0 && (
        <Collapsible
          open={moreAppsOpen}
          onOpenChange={setMoreAppsOpen}
          className="border-t pt-4"
        >
          <CollapsibleTrigger asChild>
            <button
              type="button"
              className="group flex w-full cursor-pointer items-center justify-between gap-2 rounded-md py-1 text-left text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <span className="inline-flex items-center gap-1.5">
                <ChevronRight
                  className={`size-3.5 transition-transform ${
                    moreAppsOpen ? "rotate-90 text-foreground" : "text-muted-foreground/80"
                  }`}
                />
                <span>More apps &amp; API keys ({unconnectedApiProviders.length})</span>
              </span>
              {!moreAppsOpen && (
                <span className="text-[11px] font-normal text-muted-foreground/80">
                  Notion, Slack, Canva, Stripe, HubSpot &amp; more
                </span>
              )}
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent className="pt-3">
            <div className="grid gap-2.5 sm:grid-cols-2">
              {unconnectedApiProviders.map((prov) => (
                <IntegrationActionCard
                  key={prov.id}
                  slug={prov.id}
                  title={prov.name}
                  description={prov.description}
                  className="bg-background/60"
                  connected={false}
                  actionLabel={isAdmin ? undefined : "Admin"}
                  ariaLabel={`Connect ${prov.name}`}
                  onAction={isAdmin ? () => openModal(prov) : undefined}
                />
              ))}
            </div>
          </CollapsibleContent>
        </Collapsible>
      )}

      {!isAdmin && membership !== undefined && (
        <p className="text-xs text-muted-foreground">
          Only Workspace Owners and Admins can connect or disconnect external accounts.
        </p>
      )}

      {/* Workspace Tracking Pixels & Outbound Webhook (Progressive Disclosure) */}
      <Collapsible
        open={trackingOpen}
        onOpenChange={setTrackingOpenOverride}
        className="border-t pt-4"
      >
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className="group flex w-full cursor-pointer items-center justify-between gap-2 rounded-md py-1 text-left text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <span className="inline-flex items-center gap-1.5">
              <ChevronRight
                className={`size-3.5 transition-transform ${
                  trackingOpen ? "rotate-90 text-foreground" : "text-muted-foreground/80"
                }`}
              />
              <span>Ad pixels &amp; lead webhooks (Advanced)</span>
            </span>
            {!trackingOpen && hasSavedTracking && (
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                Configured
              </span>
            )}
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent className="pt-3">
          <form
            onSubmit={(e) => void handleSaveTracking(e)}
            className="space-y-4 rounded-xl border border-border/75 bg-background/50 p-4"
          >
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="size-4 text-primary" />
                <h3 className="text-sm font-semibold">Ad Pixels &amp; Outbound Lead Webhook</h3>
              </div>
              <p className="pt-0.5 text-xs text-muted-foreground">
                Workspace defaults applied to public Lead Forms (overridable per form) and real-time webhook forwarding to Zapier, n8n, or Make.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="int-meta-pixel" className="text-xs">Meta Pixel ID</Label>
                <Input
                  id="int-meta-pixel"
                  value={metaPixelId}
                  disabled={!isAdmin || savingTracking}
                  onChange={(e) => setMetaPixelId(e.target.value)}
                  placeholder="e.g. 123456789012345"
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="int-ga4-id" className="text-xs">GA4 Measurement ID</Label>
                <Input
                  id="int-ga4-id"
                  value={ga4MeasurementId}
                  disabled={!isAdmin || savingTracking}
                  onChange={(e) => setGa4MeasurementId(e.target.value)}
                  placeholder="e.g. G-XXXXXXXXXX"
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="int-tiktok-pixel" className="text-xs">TikTok Pixel ID</Label>
                <Input
                  id="int-tiktok-pixel"
                  value={tiktokPixelId}
                  disabled={!isAdmin || savingTracking}
                  onChange={(e) => setTiktokPixelId(e.target.value)}
                  placeholder="e.g. CXXXXXXXXXXXX"
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="int-webhook-url" className="text-xs">
                Outbound Lead Webhook URL (Zapier / n8n / Make)
              </Label>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  id="int-webhook-url"
                  type="url"
                  value={webhookUrl}
                  disabled={!isAdmin || savingTracking}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder="https://hooks.zapier.com/hooks/catch/..."
                  className="h-8 min-w-[220px] flex-1 text-xs"
                />
                {isAdmin && (
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!trackingDirty || savingTracking}
                    className="h-8 cursor-pointer gap-1.5 text-xs"
                  >
                    <Save className="size-3.5" />
                    <span>{savingTracking ? "Saving..." : "Save Tracking"}</span>
                  </Button>
                )}
              </div>
            </div>
          </form>
        </CollapsibleContent>
      </Collapsible>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          {editing && (
            <form onSubmit={handleSaveApi} className="space-y-4">
              <DialogHeader>
                <DialogTitle>Connect {editing.name}</DialogTitle>
                <DialogDescription>{editing.description}</DialogDescription>
              </DialogHeader>
              <div className="space-y-1.5">
                <Label htmlFor="conn-label">Connection label</Label>
                <Input
                  id="conn-label"
                  value={accountLabel}
                  onChange={(e) => setAccountLabel(e.target.value)}
                  placeholder={editing.labelPlaceholder}
                />
              </div>
              {editing.needsBaseUrl && (
                <div className="space-y-1.5">
                  <Label htmlFor="conn-url">{editing.baseUrlLabel ?? "Workspace URL"}</Label>
                  <Input
                    id="conn-url"
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    placeholder={editing.baseUrlPlaceholder ?? "https://..."}
                  />
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="conn-token">{editing.tokenLabel}</Label>
                <Input
                  id="conn-token"
                  type="password"
                  value={accessToken}
                  onChange={(e) => setAccessToken(e.target.value)}
                  placeholder="Paste key or token..."
                />
              </div>
              {editing.needsSecondary && (
                <div className="space-y-1.5">
                  <Label htmlFor="conn-secondary">{editing.secondaryLabel}</Label>
                  <Input
                    id="conn-secondary"
                    type="password"
                    value={secondarySecret}
                    onChange={(e) => setSecondarySecret(e.target.value)}
                    placeholder="Paste token..."
                  />
                </div>
              )}
              <DialogFooter className="gap-2 sm:justify-between">
                {byProvider.has(editing.id) ? (
                  <ConfirmDeleteButton
                    size="sm"
                    variant="ghost"
                    title={`Disconnect ${editing.name}?`}
                    description={`This removes the saved ${editing.name} credentials for this workspace.`}
                    confirmLabel="Disconnect"
                    ariaLabel={`Disconnect ${editing.name}`}
                    className="cursor-pointer text-destructive hover:text-destructive"
                    onConfirm={async () => {
                      await handleDisconnect(editing.id, editing.name);
                      setEditing(null);
                    }}
                  >
                    Disconnect
                  </ConfirmDeleteButton>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving || !accessToken.trim()}>
                    {saving ? "Saving..." : "Save connection"}
                  </Button>
                </div>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(activeGrantPrompt)}
        onOpenChange={(open) => {
          if (!open) closeGrantPrompt();
        }}
      >
        <DialogContent className="sm:max-w-md">
          {activeGrantPrompt && (
            <div className="space-y-4">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Users className="size-4 text-primary" />
                  <span>Enable {activeGrantPrompt.label} for your AI Team?</span>
                </DialogTitle>
                <DialogDescription>
                  Choose which AI teammates can use {activeGrantPrompt.label}. You can adjust permissions anytime from each agent&apos;s Integrations tab.
                </DialogDescription>
              </DialogHeader>

              {activeGrantSlugs.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground">Tools included</p>
                  <div className="flex flex-wrap gap-1.5">
                    {activeGrantSlugs.map((slug) => (
                      <Badge key={slug} variant="secondary" className="text-[11px] font-normal">
                        {slug}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">AI Teammates</p>
                {accessSummary === undefined ? (
                  <p className="text-xs text-muted-foreground">Loading your AI team...</p>
                ) : accessSummary.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No AI teammates found yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {accessSummary.map((agent) => {
                      const alreadyEnabled = activeGrantSlugs.every((s) =>
                        agent.integrations.includes(s),
                      );
                      const checked = getAgentChecked(agent);
                      const checkboxId = `grant-agent-${agent._id}`;
                      const roleLabel =
                        agent.systemRole === "gia" ? "GIA" : agent.name;
                      return (
                        <div
                          key={agent._id}
                          className="flex items-center justify-between gap-3 rounded-lg border bg-background/60 px-3 py-2"
                        >
                          <div className="flex items-center gap-2.5">
                            <Checkbox
                              id={checkboxId}
                              checked={checked}
                              disabled={alreadyEnabled || grantingAgents}
                              onCheckedChange={(val) =>
                                setAgentGrantOverrides((prev) => ({
                                  ...prev,
                                  [agent._id]: Boolean(val),
                                }))
                              }
                            />
                            <Label
                              htmlFor={checkboxId}
                              className="cursor-pointer text-sm font-medium"
                            >
                              {agent.name}
                              {agent.name !== roleLabel && (
                                <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                                  ({roleLabel})
                                </span>
                              )}
                            </Label>
                          </div>
                          {alreadyEnabled && (
                            <span className="text-[11px] font-medium text-emerald-500">
                              Already enabled
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={grantingAgents}
                  onClick={closeGrantPrompt}
                >
                  Not Now
                </Button>
                <Button
                  type="button"
                  disabled={
                    grantingAgents ||
                    !accessSummary ||
                    accessSummary.every((a) => !getAgentChecked(a))
                  }
                  onClick={() => void handleConfirmGrantTeam()}
                >
                  {grantingAgents ? "Enabling..." : "Grant Access"}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
