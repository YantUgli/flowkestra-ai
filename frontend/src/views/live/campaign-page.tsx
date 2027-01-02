import { useCallback, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import {
  formatDateId,
  getErrorMessage,
  pickCampaignBriefSource,
} from "@/live/forms.ts";
import { liveClient } from "@/live/session.ts";
import type {
  BriefResponse,
  BriefStatus,
  CampaignResponse,
  FindingResponse,
  LiveRole,
} from "@/live/types.ts";
import { useLiveResource, useLiveSession } from "@/live/use-live.ts";
import type { BriefDecisionOutcome } from "./components/brief-decision-panel.tsx";
import {
  CampaignBriefPanel,
  CampaignFindingsCard,
} from "./components/campaign-brief-panel.tsx";
import { CampaignContentTab } from "./components/campaign-content-tab.tsx";
import { CampaignCustomersTab } from "./components/campaign-customers-tab.tsx";
import { CampaignLogTab } from "./components/campaign-log-tab.tsx";
import { CampaignMapTab } from "./components/campaign-map-tab.tsx";
import { CampaignResultsTab } from "./components/campaign-results-tab.tsx";
import { CampaignChatPanel } from "./components/campaign-chat-panel.tsx";
import {
  BriefStatusBadge,
  LiveErrorState,
  LiveLoadingBlock,
  LiveNoSessionState,
  LivePageShell,
} from "./components/live-page-shell.tsx";

const TABS = [
  { key: "brief", label: "Brief" },
  { key: "peta", label: "Peta campaign" },
  { key: "konten", label: "Caption & tautan" },
  { key: "pelanggan", label: "Pelanggan & pesan" },
  { key: "hasil", label: "Hasil" },
  { key: "riwayat", label: "Riwayat" },
] as const;

function FallbackBriefSection({
  workspaceId,
  campaignId,
  role,
  briefId,
  latestStatus,
  syncRev,
  aiWorking,
  onDirtyChange,
  onBriefUpdated,
  onBriefDecided,
  onReloadCampaign,
}: {
  workspaceId: string;
  campaignId: string;
  role: LiveRole;
  briefId: string;
  latestStatus: BriefStatus | null;
  syncRev: number;
  aiWorking: boolean;
  onDirtyChange: (dirty: boolean) => void;
  onBriefUpdated: () => void;
  onBriefDecided: (updated: BriefResponse, outcome: BriefDecisionOutcome) => void;
  onReloadCampaign: () => void;
}) {
  const briefResource = useLiveResource<BriefResponse>(
    () => liveClient().getBrief(briefId),
    [role, briefId, syncRev],
  );

  if (briefResource.loading && !briefResource.data) {
    return <LiveLoadingBlock rows={4} />;
  }

  if (briefResource.error) {
    return (
      <LiveErrorState
        message={getErrorMessage(briefResource.error)}
        onRetry={briefResource.reload}
      />
    );
  }

  const brief = briefResource.data;
  const key = `${role}:${brief?.id ?? "none"}:${brief?.versi ?? 0}:${brief?.status ?? "none"}:${syncRev}`;

  return (
    <CampaignBriefPanel
      key={key}
      workspaceId={workspaceId}
      campaignId={campaignId}
      role={role}
      brief={brief}
      latestStatus={latestStatus}
      aiWorking={aiWorking}
      onDirtyChange={onDirtyChange}
      onBriefUpdated={onBriefUpdated}
      onBriefDecided={onBriefDecided}
      onReloadCampaign={onReloadCampaign}
    />
  );
}

function LiveCampaignContent({
  workspaceId,
  companyId,
  campaignId,
  role,
  onCampaignLoaded,
}: {
  workspaceId: string;
  companyId: string;
  campaignId: string;
  role: LiveRole;
  onCampaignLoaded?: (nama: string) => void;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const tab = TABS.some((item) => item.key === requestedTab) ? requestedTab! : "brief";
  const openTab = useCallback(
    (key: string) => setSearchParams(key === "brief" ? {} : { tab: key }, { replace: true }),
    [setSearchParams],
  );
  const [briefDirty, setBriefDirty] = useState(false);
  const [syncRev, setSyncRev] = useState(0);
  const [aiWorking, setAiWorking] = useState(false);

  const campaignResource = useLiveResource<CampaignResponse>(async () => {
    const data = await liveClient().getCampaign(campaignId);
    onCampaignLoaded?.(data.nama);
    return data;
  }, [companyId, role, campaignId]);

  const findingsResource = useLiveResource<FindingResponse[]>(
    () => liveClient().listFindings(campaignId),
    [companyId, role, campaignId],
  );

  const refreshAll = useCallback(async () => {
    try {
      const updated = await liveClient().getCampaign(campaignId);
      campaignResource.setData(updated);
      onCampaignLoaded?.(updated.nama);
    } catch {
      campaignResource.reload();
    }
    setBriefDirty(false);
    setSyncRev((rev) => rev + 1);
    findingsResource.reload();
  }, [campaignId, campaignResource, findingsResource, onCampaignLoaded]);

  const handleReloadCampaign = useCallback(() => {
    void refreshAll();
  }, [refreshAll]);

  const handleBriefDecided = useCallback(
    (updated: BriefResponse, outcome: BriefDecisionOutcome) => {
      if (outcome === "shared" || outcome === "share_failed") {
        if (outcome === "shared") {
          toast.success("Brief disetujui. Tugas Marketing dan Sales sudah dibagi.");
        } else {
          toast.error("Brief disetujui, tetapi tugasnya belum terbagi.");
        }
        campaignResource.setData((prev) =>
          prev
            ? {
                ...prev,
                brief_aktif: updated,
                brief_dikerjakan:
                  prev.brief_dikerjakan?.id === updated.id ? null : prev.brief_dikerjakan,
                brief_terakhir: {
                  id: updated.id,
                  versi: updated.versi,
                  status: updated.status,
                },
              }
            : prev,
        );
        void refreshAll();
        openTab("peta");
        return;
      }
      void refreshAll();
    },
    [campaignResource, openTab, refreshAll],
  );

  if (campaignResource.loading && !campaignResource.data) {
    return <LiveLoadingBlock rows={4} />;
  }

  if (campaignResource.error) {
    return (
      <LiveErrorState
        message={getErrorMessage(campaignResource.error)}
        onRetry={campaignResource.reload}
      />
    );
  }

  const campaign = campaignResource.data;
  if (!campaign) {
    return (
      <LiveErrorState
        message="Data campaign tidak ditemukan."
        onRetry={campaignResource.reload}
      />
    );
  }

  const briefSource = pickCampaignBriefSource(campaign);
  const activeBriefStatus =
    briefSource.kind === "inline"
      ? briefSource.brief.status
      : (campaign.brief_terakhir?.status ?? null);

  const inlineBriefKey =
    briefSource.kind === "inline"
      ? `${role}:${briefSource.brief.id}:${briefSource.brief.versi}:${briefSource.brief.status}:${syncRev}`
      : `${role}:none:${syncRev}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h1 className="font-serif text-3xl font-semibold tracking-tight break-words">
            {campaign.nama}
          </h1>
          <p className="text-xs text-muted-foreground">
            Dibuat {formatDateId(campaign.dibuat_pada)}
          </p>
        </div>
        {campaign.brief_terakhir && (
          <div className="flex flex-wrap items-center gap-2">
            <BriefStatusBadge status={campaign.brief_terakhir.status} />
            <Badge variant="outline">
              Versi {campaign.brief_terakhir.versi}
            </Badge>
          </div>
        )}
      </div>

      <Tabs value={tab} onValueChange={openTab} className="gap-6">
        <div className="-mx-4 overflow-x-auto px-4">
          <TabsList>
            {TABS.map((item) => (
              <TabsTrigger key={item.key} value={item.key} className="cursor-pointer">
                {item.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <TabsContent value="peta">
          <CampaignMapTab workspaceId={workspaceId} campaignId={campaignId} role={role} activeBriefId={campaign.brief_aktif?.id ?? null} onOpenTab={openTab} />
        </TabsContent>
        <TabsContent value="konten">
          <CampaignContentTab campaignId={campaignId} role={role} hasActiveBrief={campaign.brief_aktif !== null} />
        </TabsContent>
        <TabsContent value="pelanggan">
          <CampaignCustomersTab campaignId={campaignId} role={role} hasActiveBrief={campaign.brief_aktif !== null} />
        </TabsContent>
        <TabsContent value="hasil">
          <CampaignResultsTab campaignId={campaignId} role={role} />
        </TabsContent>
        <TabsContent value="riwayat">
          <CampaignLogTab campaignId={campaignId} role={role} />
        </TabsContent>
        {/* Stays mounted so unsaved brief edits and a running chat survive a tab change */}
        <TabsContent value="brief" forceMount className="data-[state=inactive]:hidden">
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-7">
          {briefSource.kind === "fetch" ? (
            <FallbackBriefSection
              workspaceId={workspaceId}
              campaignId={campaignId}
              role={role}
              briefId={briefSource.id}
              latestStatus={campaign.brief_terakhir?.status ?? null}
              aiWorking={aiWorking}
              syncRev={syncRev}
              onDirtyChange={setBriefDirty}
              onBriefUpdated={handleReloadCampaign}
              onBriefDecided={handleBriefDecided}
              onReloadCampaign={handleReloadCampaign}
            />
          ) : (
            <CampaignBriefPanel
              key={inlineBriefKey}
              workspaceId={workspaceId}
              campaignId={campaignId}
              role={role}
              brief={briefSource.kind === "inline" ? briefSource.brief : null}
              latestStatus={campaign.brief_terakhir?.status ?? null}
              aiWorking={aiWorking}
              onDirtyChange={setBriefDirty}
              onBriefUpdated={handleReloadCampaign}
              onBriefDecided={handleBriefDecided}
              onReloadCampaign={handleReloadCampaign}
            />
          )}

          <CampaignFindingsCard
            findings={findingsResource.data}
            loading={findingsResource.loading}
            error={
              findingsResource.error
                ? getErrorMessage(findingsResource.error)
                : null
            }
            onRetry={findingsResource.reload}
          />
        </div>

        <div className="min-w-0 lg:sticky lg:top-6 lg:col-span-5">
          <CampaignChatPanel
            companyId={companyId}
            campaignId={campaignId}
            role={role}
            briefStatus={activeBriefStatus}
            briefDirty={briefDirty}
            onAfterReply={handleReloadCampaign}
            onSendingChange={setAiWorking}
          />
        </div>
      </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function LiveCampaignPage() {
  const { workspaceId = "", campaignId = "" } = useParams();
  const session = useLiveSession();
  const [loadedName, setLoadedName] = useState<string | null>(null);

  return (
    <LivePageShell
      maxWidth="wide"
      breadcrumbs={[
        {
          label: session?.perusahaan.nama ?? "Ruang Demo",
          to: workspaceId ? `/w/${workspaceId}` : undefined,
        },
        {
          label: "Campaign",
          to: workspaceId ? `/w/${workspaceId}/live/campaign` : undefined,
        },
        { label: loadedName ?? "Detail campaign" },
      ]}
      role={session?.peran}
    >
      {!session ? (
        <LiveNoSessionState />
      ) : (
        <LiveCampaignContent
          key={`${session.perusahaan.id}:${session.peran}:${campaignId}`}
          workspaceId={workspaceId}
          companyId={session.perusahaan.id}
          campaignId={campaignId}
          role={session.peran}
          onCampaignLoaded={setLoadedName}
        />
      )}
    </LivePageShell>
  );
}
