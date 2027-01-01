import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useNavigate, useParams } from "react-router-dom";
import { CheckCircle2, ExternalLink, KeyRound, Lock, RefreshCw, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { IntegrationIcon } from "@/components/integration-icon.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/lib/errors.ts";

export type IntegrationRequestItem = {
  id: string;
  kind:
    | "connect_workspace_provider"
    | "connect_agent_provider"
    | "grant_agent_slug"
    | "reconnect_provider";
  provider: string;
  providerLabel: string;
  slug: string;
  slugLabel: string;
  agentId: Id<"agents">;
  agentName: string;
  isProjectAgent: boolean;
  reason?: string;
  status: "pending" | "resolved" | "dismissed";
};

export default function IntegrationAccessCards({
  messageId,
  requests,
  workspaceId: workspaceIdProp,
  roomId: roomIdProp,
  onNavigatePath,
}: {
  messageId: Id<"roomMessages">;
  requests?: IntegrationRequestItem[];
  workspaceId?: Id<"workspaces">;
  roomId?: Id<"rooms">;
  onNavigatePath?: (path: string) => void;
}) {
  const { workspaceId: paramWorkspaceId, roomId: paramRoomId } = useParams();
  const navigate = useNavigate();
  const wsId = (workspaceIdProp ?? paramWorkspaceId) as Id<"workspaces"> | undefined;
  const rId = (roomIdProp ?? paramRoomId) as Id<"rooms"> | undefined;

  const membership = useQuery(
    api.members.getMyMembership,
    wsId ? { workspaceId: wsId } : "skip",
  );
  const resolveIntegrationRequest = useMutation(api.rooms.resolveIntegrationRequest);
  const createGoogleAuthUrl = useMutation(api.connections.createGoogleAuthUrl);

  const [busyId, setBusyId] = useState<string | null>(null);

  const visibleRequests = (requests ?? []).filter(
    (r) => r.status === "pending" || r.status === "resolved",
  );
  if (visibleRequests.length === 0 || !wsId) return null;

  const isAdmin = membership?.role === "owner" || membership?.role === "admin";
  const canEdit = membership ? membership.role !== "viewer" : true;

  const goToPath = (path: string) => {
    if (onNavigatePath) {
      onNavigatePath(path);
    } else {
      navigate(path);
    }
  };

  const navigateToConnect = async (req: IntegrationRequestItem) => {
    if (req.kind === "connect_agent_provider" || req.isProjectAgent) {
      if (!rId) {
        toast.info(`Open ${req.agentName}'s Integrations tab inside this Project Suite to connect ${req.providerLabel}.`);
        return;
      }
      goToPath(`/w/${wsId}/rooms/${rId}/agents/${req.agentId}/integrations`);
      return;
    }

    if (!isAdmin) {
      toast.info(`Ask a Workspace Admin to connect ${req.providerLabel}.`);
      return;
    }

    if (req.provider === "google") {
      const res = await createGoogleAuthUrl({
        workspaceId: wsId,
        redirectAfter: window.location.href,
      });
      window.location.href = res.url;
      return;
    }

    goToPath(`/w/${wsId}/settings?tab=integrations&connect=${encodeURIComponent(req.provider)}`);
  };

  const handleGrantSlug = async (req: IntegrationRequestItem) => {
    if (busyId) return;
    setBusyId(req.id);
    try {
      const res = await resolveIntegrationRequest({
        messageId,
        requestId: req.id,
        action: "grant_slug",
      });
      if (res.ok) {
        toast.success(`${req.agentName} now has access to ${req.slugLabel}.`);
        return;
      }
      if (res.reason === "connection_missing") {
        await navigateToConnect(req);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, `Could not grant ${req.slugLabel} access`));
    } finally {
      setBusyId(null);
    }
  };

  const handleConnectAction = async (req: IntegrationRequestItem) => {
    if (busyId) return;
    setBusyId(req.id);
    try {
      await navigateToConnect(req);
    } catch (err) {
      toast.error(getErrorMessage(err, `Could not start ${req.providerLabel} setup`));
    } finally {
      setBusyId(null);
    }
  };

  const handleDismiss = async (req: IntegrationRequestItem) => {
    if (busyId) return;
    setBusyId(req.id);
    try {
      await resolveIntegrationRequest({
        messageId,
        requestId: req.id,
        action: "dismiss",
      });
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not dismiss request"));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-2 pt-1.5">
      {visibleRequests.map((req) => {
        const isBusy = busyId === req.id;

        if (req.status === "resolved") {
          return (
            <div
              key={req.id}
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
            >
              <CheckCircle2 className="size-3 shrink-0" />
              <span>
                {req.kind === "grant_agent_slug"
                  ? `${req.agentName} enabled for ${req.slugLabel}`
                  : `${req.providerLabel} access ready`}
              </span>
            </div>
          );
        }

        const isProjectConnect = req.kind === "connect_agent_provider" || req.isProjectAgent;
        const isReconnect = req.kind === "reconnect_provider";
        const isGrant = req.kind === "grant_agent_slug";

        const heading = isGrant
          ? `Let ${req.agentName} use ${req.slugLabel}`
          : isProjectConnect
            ? `Connect ${req.providerLabel} for ${req.agentName}`
            : isReconnect
              ? `Reconnect ${req.providerLabel}`
              : `Connect ${req.providerLabel}`;

        return (
          <div
            key={req.id}
            className="rounded-lg border border-border bg-card p-3 text-xs shadow-xs"
          >
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md border bg-background">
                <IntegrationIcon slug={req.provider} className="size-5" />
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground">{heading}</p>
                    {req.reason ? (
                      <p className="mt-0.5 text-[11px] text-muted-foreground">{req.reason}</p>
                    ) : (
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {isGrant
                          ? `${req.providerLabel} is connected for your workspace, and ${req.agentName} just needs your go-ahead.`
                          : isProjectConnect
                            ? `Uses a dedicated connection inside this Project Suite so workspace credentials stay separate.`
                            : `Connect your company ${req.providerLabel} account so your AI team can continue.`}
                      </p>
                    )}
                  </div>

                  {canEdit && (
                    <button
                      type="button"
                      disabled={isBusy}
                      aria-label={`Dismiss ${heading}`}
                      title="Dismiss"
                      onClick={() => void handleDismiss(req)}
                      className="shrink-0 cursor-pointer rounded p-1 text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-50"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {isGrant ? (
                    canEdit ? (
                      <Button
                        type="button"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => void handleGrantSlug(req)}
                        className="h-7 cursor-pointer gap-1.5 px-2.5 text-xs"
                      >
                        {isBusy ? (
                          <Spinner className="size-3" />
                        ) : (
                          <ShieldCheck className="size-3.5" />
                        )}
                        <span>
                          Grant {req.agentName} Access to {req.slugLabel}
                        </span>
                      </Button>
                    ) : (
                      <Badge variant="secondary" className="gap-1 text-[11px] font-normal">
                        <Lock className="size-3" />
                        Ask an Editor or Admin to grant access
                      </Badge>
                    )
                  ) : isProjectConnect ? (
                    canEdit ? (
                      <Button
                        type="button"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => void handleConnectAction(req)}
                        className="h-7 cursor-pointer gap-1.5 px-2.5 text-xs"
                      >
                        {isBusy ? (
                          <Spinner className="size-3" />
                        ) : (
                          <KeyRound className="size-3.5" />
                        )}
                        <span>
                          Connect {req.providerLabel} for {req.agentName}
                        </span>
                        <ExternalLink className="size-3 opacity-80" />
                      </Button>
                    ) : (
                      <Badge variant="secondary" className="gap-1 text-[11px] font-normal">
                        <Lock className="size-3" />
                        Ask an Editor or Admin to connect
                      </Badge>
                    )
                  ) : isAdmin ? (
                    <Button
                      type="button"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => void handleConnectAction(req)}
                      className="h-7 cursor-pointer gap-1.5 px-2.5 text-xs"
                    >
                      {isBusy ? (
                        <Spinner className="size-3" />
                      ) : isReconnect ? (
                        <RefreshCw className="size-3.5" />
                      ) : (
                        <KeyRound className="size-3.5" />
                      )}
                      <span>
                        {isReconnect ? `Reconnect ${req.providerLabel}` : `Connect ${req.providerLabel}`}
                      </span>
                    </Button>
                  ) : (
                    <Badge variant="secondary" className="gap-1 text-[11px] font-normal">
                      <Lock className="size-3" />
                      Ask a Workspace Admin to connect
                    </Badge>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
