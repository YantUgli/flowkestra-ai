import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  Cable,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Plus,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { IntegrationIcon } from "@/components/integration-icon.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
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
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import {
  PROVIDER_LABELS,
  findIntegration,
  getIntegrationAccessLabel,
  getSlugsForProvider,
} from "@/convex/lib/integrations.ts";
import { requiredProviderForSlug } from "@/convex/lib/integration_tools.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import { useAgentDraft } from "../_lib/use-agent-draft.ts";
import IntegrationCatalog from "../_components/integrations/integration-catalog.tsx";

export default function IntegrationsSection() {
  const { workspaceId, agentId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const wsId = workspaceId as Id<"workspaces"> | undefined;
  const agId = agentId as Id<"agents"> | undefined;
  const { agent, draft, setField } = useAgentDraft();
  const isProjectAgent = agent.scope === "project";
  const added = draft.integrations ?? [];
  const [open, setOpen] = useState(false);

  const connections = useQuery(
    api.connections.list,
    wsId ? { workspaceId: wsId, agentId: agId } : "skip",
  );
  const saveApiKey = useMutation(api.connections.saveApiKeyConnection);
  const disconnect = useMutation(api.connections.disconnect);
  const createGoogleAuthUrl = useMutation(api.connections.createGoogleAuthUrl);

  const [overrideTarget, setOverrideTarget] = useState<{
    provider: string;
    name: string;
  } | null>(null);
  const [accountLabel, setAccountLabel] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [secondarySecret, setSecondarySecret] = useState("");
  const [saving, setSaving] = useState(false);
  const [connectingGoogle, setConnectingGoogle] = useState(false);
  const [overridePanelOpen, setOverridePanelOpen] = useState(false);

  useEffect(() => {
    const connected = searchParams.get("connected");
    const oauthErr = searchParams.get("oauthError");
    if (connected === "google") {
      toast.success("Custom Google account connected for this agent!");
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

  const workspaceByProvider = new Map(
    isProjectAgent
      ? []
      : (connections ?? []).filter((c) => !c.agentId).map((c) => [c.provider, c]),
  );
  const agentByProvider = new Map(
    (connections ?? []).filter((c) => agId && c.agentId === agId).map((c) => [c.provider, c]),
  );

  const handleOverride = async (provider: string, name: string) => {
    if (!wsId || !agId) return;
    if (provider === "google") {
      setConnectingGoogle(true);
      try {
        const res = await createGoogleAuthUrl({
          workspaceId: wsId,
          agentId: agId,
          redirectAfter: window.location.href.split("?")[0],
        });
        window.location.assign(res.url);
      } catch (err) {
        toast.error(getErrorMessage(err, "Could not start Google sign-in."));
        setConnectingGoogle(false);
      }
      return;
    }
    const existing = agentByProvider.get(provider);
    setOverrideTarget({ provider, name });
    setAccountLabel(existing?.accountLabel ?? `Custom ${name}`);
    setBaseUrl(existing?.baseUrl ?? "");
    setAccessToken("");
    setSecondarySecret("");
  };

  const handleResetToCompany = async (provider: string, name: string) => {
    if (!wsId || !agId) return;
    try {
      await disconnect({ workspaceId: wsId, agentId: agId, provider });
      toast.success(`${name} reset to Company connection`);
    } catch (err) {
      toast.error(getErrorMessage(err, `Could not reset ${name}`));
    }
  };

  const handleSaveOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wsId || !agId || !overrideTarget) return;
    setSaving(true);
    try {
      await saveApiKey({
        workspaceId: wsId,
        agentId: agId,
        provider: overrideTarget.provider,
        accountLabel: accountLabel.trim() || `Custom ${overrideTarget.name}`,
        baseUrl:
          overrideTarget.provider === "jira" ||
          overrideTarget.provider === "zendesk" ||
          overrideTarget.provider === "salesforce" ||
          overrideTarget.provider === "paypal"
            ? baseUrl.trim() || undefined
            : undefined,
        accessToken: accessToken.trim(),
        secondarySecret:
          overrideTarget.provider === "trello" ||
          overrideTarget.provider === "jira" ||
          overrideTarget.provider === "zendesk" ||
          overrideTarget.provider === "paypal"
            ? secondarySecret.trim() || undefined
            : undefined,
      });
      toast.success(`Custom ${overrideTarget.name} connected for this agent!`);
      setOverrideTarget(null);
    } catch (err) {
      toast.error(getErrorMessage(err, `Could not save custom ${overrideTarget.name}`));
    } finally {
      setSaving(false);
    }
  };

  const addedSet = new Set(added);
  const toggleSlug = (slug: string, enabled: boolean) => {
    if (enabled) {
      if (!addedSet.has(slug)) setField("integrations", [...added, slug]);
    } else {
      setField("integrations", added.filter((s) => s !== slug));
    }
  };

  const companyAppItems = isProjectAgent
    ? []
    : Array.from(workspaceByProvider.entries()).flatMap(([provider, companyConn]) =>
        getSlugsForProvider(provider)
          .map((slug) => {
            const def = findIntegration(slug);
            if (!def) return null;
            return {
              slug,
              def,
              provider,
              companyConn,
              customConn: agentByProvider.get(provider),
              assigned: addedSet.has(slug),
            };
          })
          .filter((item): item is NonNullable<typeof item> => item !== null),
      );
  const companySlugSet = new Set(companyAppItems.map((item) => item.slug));
  const otherAddedSlugs = isProjectAgent
    ? added
    : added.filter((slug) => !companySlugSet.has(slug));

  const activeOverrideEntries = Array.from(agentByProvider.entries()).map(([provider, conn]) => ({
    provider,
    conn,
    name: PROVIDER_LABELS[provider] ?? findIntegration(provider)?.name ?? provider,
    iconSlug: getSlugsForProvider(provider)[0] ?? provider,
  }));

  const overridableProviders: Array<{ provider: string; name: string; iconSlug: string }> = [];
  const seenOverridable = new Set<string>();
  for (const slug of added) {
    const provider = requiredProviderForSlug(slug);
    if (!provider || agentByProvider.has(provider) || seenOverridable.has(provider)) continue;
    seenOverridable.add(provider);
    overridableProviders.push({
      provider,
      name: PROVIDER_LABELS[provider] ?? findIntegration(slug)?.name ?? provider,
      iconSlug: slug,
    });
  }

  const addButton = (
    <Button size="sm" variant="outline" onClick={() => setOpen(true)} className="cursor-pointer text-xs">
      <Plus className="size-3.5" /> Add tool
    </Button>
  );

  return (
    <div className="space-y-6">
      {/* 1. Company Connected Apps (Company = Vault, Agent = Assignment) */}
      {!isProjectAgent && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold">Company Connected Apps</h3>
              <p className="text-xs text-muted-foreground">
                Apps connected in your company workspace. Toggle which ones {agent.name} can use.
              </p>
            </div>
            {wsId && (
              <Link
                to={`/w/${wsId}/settings?tab=integrations`}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Settings → Integrations
                <ExternalLink className="size-3" />
              </Link>
            )}
          </div>

          {connections === undefined ? (
            <Skeleton className="h-20 w-full" />
          ) : companyAppItems.length === 0 ? (
            <div className="rounded-xl border border-dashed p-4 text-center">
              <p className="text-xs font-medium">No company apps connected yet.</p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Connect your company tools once in{" "}
                {wsId ? (
                  <Link
                    to={`/w/${wsId}/settings?tab=integrations`}
                    className="font-medium text-primary hover:underline"
                  >
                    Settings → Integrations
                  </Link>
                ) : (
                  "Settings → Integrations"
                )}
                , then toggle access for {agent.name} here.
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {companyAppItems.map(({ slug, def, companyConn, customConn, assigned }) => (
                <li
                  key={slug}
                  className="flex items-center justify-between gap-3 rounded-xl border bg-card p-3"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <IntegrationIcon slug={slug} className="size-8 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-medium">{def.name}</p>
                        <Badge
                          variant="outline"
                          className="text-[10px] font-normal text-muted-foreground"
                        >
                          {getIntegrationAccessLabel(slug)}
                        </Badge>
                        {customConn ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/15 px-2 py-0.5 text-[10px] font-medium text-blue-600 dark:text-blue-400">
                            <CheckCircle2 className="size-2.5" />
                            Custom: {customConn.accountLabel}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="size-2.5" />
                            Company: {companyConn.accountLabel}
                          </span>
                        )}
                      </div>
                      <p className="line-clamp-1 text-xs text-muted-foreground">
                        {def.description}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-xs text-muted-foreground">
                      {assigned ? "Allowed" : "Off"}
                    </span>
                    <Switch
                      aria-label={`Allow ${def.name}`}
                      checked={assigned}
                      onCheckedChange={(checked) => toggleSlug(slug, checked)}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* 2. Built-in & Additional Tools */}
      <section className={cn("space-y-3", !isProjectAgent && "border-t pt-5")}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">
              {isProjectAgent ? "Assigned Integrations" : "Built-in & Other Tools"}
            </h3>
            <p className="text-xs text-muted-foreground">
              {isProjectAgent
                ? "Give this project agent outside tools like web search or sandbox connections."
                : "Tools like Web Search or apps you plan to connect in Settings."}
            </p>
          </div>
          {addButton}
        </div>

        {otherAddedSlugs.length === 0 ? (
          isProjectAgent || companyAppItems.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Cable />
                </EmptyMedia>
                <EmptyTitle>No extra tools added</EmptyTitle>
                <EmptyDescription>
                  Give this agent outside tools, like searching the web.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>{addButton}</EmptyContent>
            </Empty>
          ) : (
            <p className="rounded-xl border border-dashed p-3.5 text-center text-xs text-muted-foreground">
              No extra tools added yet. Click <span className="font-medium text-foreground">Add tool</span> for Web Search or additional apps.
            </p>
          )
        ) : (
          <ul className="space-y-2">
            {otherAddedSlugs.map((slug) => {
              const def = findIntegration(slug);
              const provider = requiredProviderForSlug(slug);
              const customConn = provider ? agentByProvider.get(provider) : undefined;
              const companyConn = provider ? workspaceByProvider.get(provider) : undefined;
              return (
                <li
                  key={slug}
                  className="flex items-center gap-3 rounded-xl border bg-card p-3"
                >
                  <IntegrationIcon slug={slug} className="size-8 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium">{def?.name ?? slug}</p>
                      <Badge
                        variant="outline"
                        className="text-[10px] font-normal text-muted-foreground"
                      >
                        {getIntegrationAccessLabel(slug)}
                      </Badge>
                      {provider && connections !== undefined && (
                        customConn ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/15 px-2 py-0.5 text-[10px] font-medium text-blue-600 dark:text-blue-400">
                            <CheckCircle2 className="size-2.5" />
                            Custom: {customConn.accountLabel}
                          </span>
                        ) : companyConn ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="size-2.5" />
                            Company: {companyConn.accountLabel}
                          </span>
                        ) : isProjectAgent ? (
                          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                            Not connected (Sandbox)
                          </span>
                        ) : wsId ? (
                          <Link
                            to={`/w/${wsId}/settings?tab=integrations`}
                            className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-700 hover:underline dark:text-amber-400"
                          >
                            Connect in Settings →
                          </Link>
                        ) : null
                      )}
                    </div>
                    <p className="line-clamp-2 text-xs text-muted-foreground">
                      {def?.description}
                    </p>
                  </div>
                  <ConfirmDeleteButton
                    itemName={def?.name ?? slug}
                    itemType="integration"
                    ariaLabel={`Remove ${def?.name ?? slug}`}
                    onConfirm={() => setField("integrations", added.filter((s) => s !== slug))}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* 3. Active Custom Overrides (shown openly whenever this agent has an active override) */}
      {agId && activeOverrideEntries.length > 0 && (
        <section className="space-y-3 border-t pt-5">
          <div>
            <h3 className="text-sm font-semibold">
              {isProjectAgent ? "Active Sandbox Connections" : "Active Custom Key Overrides"}
            </h3>
            <p className="text-xs text-muted-foreground">
              {isProjectAgent
                ? `Dedicated credentials connected only for ${agent.name}.`
                : `This agent is using custom credentials instead of the Company connection.`}
            </p>
          </div>
          <ul className="space-y-2">
            {activeOverrideEntries.map(({ provider, conn, name, iconSlug }) => (
              <li
                key={provider}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <IntegrationIcon slug={iconSlug} className="size-7 shrink-0" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      Custom: {conn.accountLabel}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={connectingGoogle && provider === "google"}
                    className="h-7 cursor-pointer gap-1 px-2 text-xs"
                    onClick={() => void handleOverride(provider, name)}
                  >
                    <SlidersHorizontal className="size-3" />
                    {connectingGoogle && provider === "google" ? "Connecting..." : "Edit"}
                  </Button>
                  <ConfirmDeleteButton
                    itemName={name}
                    itemType={isProjectAgent ? "custom integration" : "agent override"}
                    confirmLabel={isProjectAgent ? "Disconnect" : "Reset"}
                    description={
                      isProjectAgent
                        ? `Disconnect custom ${name} credentials from this project agent?`
                        : `Remove this agent's custom ${name} override and fall back to the Company connection?`
                    }
                    size="sm"
                    variant="ghost"
                    className="h-7 shrink-0 cursor-pointer gap-1 px-2 text-xs text-muted-foreground hover:text-destructive"
                    onConfirm={() => handleResetToCompany(provider, name)}
                  >
                    <RotateCcw className="size-3" />
                    {isProjectAgent ? "Disconnect" : "Reset to Company"}
                  </ConfirmDeleteButton>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 4. Collapsed Advanced Custom Key Override Disclosure */}
      {agId && overridableProviders.length > 0 && (
        <section className={cn(activeOverrideEntries.length === 0 && "border-t pt-5")}>
          <Collapsible
            open={overridePanelOpen}
            onOpenChange={setOverridePanelOpen}
            className="rounded-xl border bg-card"
          >
            <CollapsibleTrigger asChild>
              <button
                type="button"
                className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-left text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className="flex items-center gap-1.5">
                  <SlidersHorizontal className="size-3.5" />
                  Custom key override (Advanced)
                </span>
                <ChevronDown
                  className={cn(
                    "size-4 shrink-0 text-muted-foreground transition-transform",
                    overridePanelOpen && "rotate-180",
                  )}
                />
              </button>
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-3 border-t px-4 py-3.5">
              <p className="text-xs text-muted-foreground">
                {isProjectAgent
                  ? "Connect dedicated sandbox credentials for this project agent."
                  : "Most agents should use your Company connection from Settings. Only add a custom key or account here if this agent needs separate credentials."}
              </p>
              <ul className="space-y-2">
                {overridableProviders.map(({ provider, name, iconSlug }) => (
                  <li
                    key={provider}
                    className="flex items-center justify-between gap-3 rounded-lg border bg-background/60 px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <IntegrationIcon slug={iconSlug} className="size-6 shrink-0" />
                      <span className="truncate text-xs font-medium">{name}</span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={connectingGoogle && provider === "google"}
                      className="h-7 shrink-0 cursor-pointer gap-1 px-2.5 text-xs"
                      onClick={() => void handleOverride(provider, name)}
                    >
                      <SlidersHorizontal className="size-3" />
                      {connectingGoogle && provider === "google"
                        ? "Connecting..."
                        : isProjectAgent
                          ? "Connect"
                          : "Override"}
                    </Button>
                  </li>
                ))}
              </ul>
            </CollapsibleContent>
          </Collapsible>
        </section>
      )}

      <p className="pb-2 text-center text-xs text-muted-foreground">
        Try it in Test chat on the right. Changes apply before you save.
      </p>
      <IntegrationCatalog
        open={open}
        added={added}
        onAdd={(slug) => {
          setField("integrations", [...added, slug]);
          setOpen(false);
        }}
        onClose={() => setOpen(false)}
      />

      <Dialog open={Boolean(overrideTarget)} onOpenChange={(v) => !v && setOverrideTarget(null)}>
        <DialogContent className="sm:max-w-md">
          {overrideTarget && (
            <form onSubmit={handleSaveOverride} className="space-y-4">
              <DialogHeader>
                <DialogTitle>Override {overrideTarget.name} for this Agent</DialogTitle>
                <DialogDescription>
                  Connect a dedicated account that only this agent will use instead of the Company default.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-1.5">
                <Label htmlFor="ov-label">Account label</Label>
                <Input
                  id="ov-label"
                  value={accountLabel}
                  onChange={(e) => setAccountLabel(e.target.value)}
                  placeholder={`Personal ${overrideTarget.name}`}
                />
              </div>
              {(overrideTarget.provider === "jira" ||
                overrideTarget.provider === "zendesk" ||
                overrideTarget.provider === "salesforce" ||
                overrideTarget.provider === "paypal") && (
                <div className="space-y-1.5">
                  <Label htmlFor="ov-url">
                    {overrideTarget.provider === "paypal" ? "API Base URL (optional)" : "Workspace URL"}
                  </Label>
                  <Input
                    id="ov-url"
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    placeholder={
                      overrideTarget.provider === "jira"
                        ? "https://yourteam.atlassian.net"
                        : overrideTarget.provider === "zendesk"
                          ? "https://yourcompany.zendesk.com"
                          : overrideTarget.provider === "salesforce"
                            ? "https://yourorg.my.salesforce.com"
                            : "https://api-m.paypal.com"
                    }
                  />
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="ov-token">
                  {overrideTarget.provider === "trello"
                    ? "Trello API Key"
                    : overrideTarget.provider === "paypal"
                      ? "Client ID"
                      : "API Key / Token"}
                </Label>
                <Input
                  id="ov-token"
                  type="password"
                  value={accessToken}
                  onChange={(e) => setAccessToken(e.target.value)}
                  placeholder="Paste key or token..."
                />
              </div>
              {(overrideTarget.provider === "trello" ||
                overrideTarget.provider === "jira" ||
                overrideTarget.provider === "zendesk" ||
                overrideTarget.provider === "paypal") && (
                <div className="space-y-1.5">
                  <Label htmlFor="ov-secondary">
                    {overrideTarget.provider === "trello"
                      ? "Trello API Token"
                      : overrideTarget.provider === "paypal"
                        ? "Client Secret"
                        : "Account Email"}
                  </Label>
                  <Input
                    id="ov-secondary"
                    type={overrideTarget.provider === "jira" || overrideTarget.provider === "zendesk" ? "email" : "password"}
                    value={secondarySecret}
                    onChange={(e) => setSecondarySecret(e.target.value)}
                    placeholder={
                      overrideTarget.provider === "jira" || overrideTarget.provider === "zendesk"
                        ? "you@company.com"
                        : "Paste secret/token..."
                    }
                  />
                </div>
              )}
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setOverrideTarget(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving || !accessToken.trim()}>
                  {saving ? "Saving..." : "Save override"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
