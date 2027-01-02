import { useEffect, useMemo, useState } from "react";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Navigate, useParams } from "react-router-dom";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { useAuth } from "@/hooks/use-auth.ts";
import { CalmOverviewSkeleton } from "@/components/calm-overview-layout.tsx";
import { getErrorMessage } from "@/live/forms.ts";
import {
  buildTurns,
  greeting,
  setupProgress,
  type CampaignMaps,
} from "@/live/home.ts";
import { liveClient } from "@/live/session.ts";
import { isSetupPending, wasSetupOpened } from "@/live/setup.ts";
import type {
  CampaignSummary,
  LiveSession,
  ProfileResponse,
  QueueItem,
} from "@/live/types.ts";
import {
  useLiveResource,
  useLiveSession,
  useRoomOpening,
} from "@/live/use-live.ts";
import { LiveErrorState } from "@/views/live/components/live-page-shell.tsx";
import TopBar from "../_components/top-bar.tsx";
import { HomeCampaigns } from "./home-campaigns.tsx";
import { HomeDetails } from "./home-details.tsx";
import { HomeOtherItems } from "./home-other-items.tsx";
import { HomeResults } from "./home-results.tsx";
import { HomeSetupCard } from "./home-setup-card.tsx";
import { getEmptyTurnHeadline, HomeTurns } from "./home-turns.tsx";

type BusinessOverview = FunctionReturnType<typeof api.overview.getBusinessOverview>;
type BriefingData = FunctionReturnType<typeof api.workforce_advisor.listBriefing>;

const MAX_RECENT_CAMPAIGNS = 5;

function useApprovedCampaignMaps(
  campaigns: CampaignSummary[] | null,
  room: LiveSession | null,
): CampaignMaps {
  const [maps, setMaps] = useState<CampaignMaps>({});

  const companyId = room?.perusahaan.id ?? null;
  const role = room?.peran ?? null;
  const approvedKey = useMemo(() => {
    if (!campaigns || !companyId) return "";
    return campaigns
      .slice(0, MAX_RECENT_CAMPAIGNS)
      .filter((campaign) => campaign.brief_terakhir?.status === "disetujui")
      .map((campaign) => campaign.id)
      .join(",");
  }, [campaigns, companyId]);

  useEffect(() => {
    if (!companyId || !approvedKey) return;

    const approvedIds = approvedKey.split(",");
    let active = true;
    const client = liveClient();

    void Promise.allSettled(
      approvedIds.map(async (id) => ({
        id,
        stages: await client.getMap(id),
      })),
    ).then((results) => {
      if (!active) return;
      const next: CampaignMaps = {};
      for (const result of results) {
        if (result.status === "fulfilled") {
          next[result.value.id] = result.value.stages;
        }
      }
      setMaps(next);
    });

    return () => {
      active = false;
    };
  }, [companyId, role, approvedKey]);

  return approvedKey ? maps : {};
}

function HomeContent({
  wsId,
  displayName,
  overview,
  briefing,
  room,
}: {
  wsId: Id<"workspaces">;
  displayName: string;
  overview: BusinessOverview;
  briefing: BriefingData | undefined;
  room: LiveSession | null;
}) {
  const isOwner = room?.peran === "owner";

  const queueResource = useLiveResource<QueueItem[]>(
    () => (room ? liveClient().getQueue() : Promise.resolve([])),
    [room?.perusahaan.id, room?.peran],
  );
  const campaignsResource = useLiveResource<CampaignSummary[]>(
    () => (room ? liveClient().listCampaigns() : Promise.resolve([])),
    [room?.perusahaan.id, room?.peran],
  );
  const profileResource = useLiveResource<ProfileResponse | null>(
    () => (isOwner ? liveClient().getProfile() : Promise.resolve(null)),
    [room?.perusahaan.id, room?.peran, isOwner],
  );

  const campaigns = room && !campaignsResource.error ? (campaignsResource.data ?? []) : [];
  const queue = room && !queueResource.error ? (queueResource.data ?? []) : [];
  const maps = useApprovedCampaignMaps(
    room && !campaignsResource.error ? campaignsResource.data : null,
    room,
  );

  const initialLoading =
    room !== null &&
    (queueResource.loading ||
      campaignsResource.loading ||
      (isOwner && profileResource.loading));

  if (initialLoading) {
    return <CalmOverviewSkeleton railCount={4} />;
  }

  const profileKnown = isOwner && !profileResource.error;
  const profile = profileKnown ? profileResource.data : null;
  const pendingSetup = profileKnown ? isSetupPending(profile) : false;

  if (
    room &&
    room.homeToken &&
    isOwner &&
    profileKnown &&
    pendingSetup &&
    !wasSetupOpened(wsId)
  ) {
    return <Navigate to={`/w/${wsId}/live/persiapan`} replace />;
  }

  const progress =
    isOwner && profileKnown && (pendingSetup || !campaignsResource.error)
      ? setupProgress(profile, campaigns.length)
      : null;
  const setupCardVisible = Boolean(progress?.visible);

  const turns = room
    ? buildTurns({
        workspaceId: wsId,
        role: room.peran,
        queue,
        campaigns,
        maps,
        setupPending: pendingSetup,
      })
    : [];

  const newestApproved =
    campaigns.find(
      (campaign) => campaign.brief_terakhir?.status === "disetujui",
    ) ?? null;

  const greetingText = greeting(new Date().getHours(), displayName);
  const subtitleText = room
    ? turns.length > 0
      ? `${turns.length} hal menunggu Anda.`
      : setupCardVisible
        ? "Selesaikan persiapan usaha Anda dulu."
        : getEmptyTurnHeadline(room.peran)
    : "Ringkasan pekerjaan dan usaha Anda hari ini.";

  const turnError = queueResource.error
    ? getErrorMessage(queueResource.error)
    : campaignsResource.error && room && room.peran !== "owner"
      ? getErrorMessage(campaignsResource.error)
      : null;
  const handleRetryTurns = () => {
    if (queueResource.error) queueResource.reload();
    if (campaignsResource.error) campaignsResource.reload();
  };

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8 p-4 md:p-6">
      <header className="space-y-1">
        <h1 className="font-serif text-3xl font-normal tracking-tight text-foreground break-words">
          {greetingText}
        </h1>
        <p className="text-sm text-muted-foreground">{subtitleText}</p>
      </header>

      {isOwner && profileResource.error && (
        <LiveErrorState
          message={getErrorMessage(profileResource.error)}
          onRetry={profileResource.reload}
        />
      )}

      {room && progress && progress.visible && (
        <HomeSetupCard
          workspaceId={wsId}
          profile={profile}
          campaignCount={campaigns.length}
          progress={progress}
        />
      )}

      {room && !(setupCardVisible && turns.length === 0 && !turnError) && (
        <HomeTurns
          workspaceId={wsId}
          role={room.peran}
          turns={turns}
          newestApprovedCampaignId={newestApproved?.id ?? null}
          errorMessage={turnError}
          onRetry={handleRetryTurns}
        />
      )}

      {room && (
        <HomeCampaigns
          workspaceId={wsId}
          campaigns={campaigns}
          maps={maps}
          errorMessage={
            campaignsResource.error
              ? getErrorMessage(campaignsResource.error)
              : null
          }
          onRetry={campaignsResource.reload}
        />
      )}

      {room && newestApproved && (
        <HomeResults
          workspaceId={wsId}
          companyId={room.perusahaan.id}
          role={room.peran}
          campaign={newestApproved}
        />
      )}

      <HomeOtherItems
        wsId={wsId}
        overview={overview}
        briefing={briefing}
        showEmptyWhenNone={room === null}
      />

      <HomeDetails
        wsId={wsId}
        overview={overview}
        defaultOpen={room === null}
      />
    </div>
  );
}

export default function BusinessOverviewPage() {
  const { workspaceId } = useParams();
  const wsId = workspaceId as Id<"workspaces"> | undefined;
  const { user } = useAuth();
  const session = useLiveSession();
  const roomOpening = useRoomOpening(wsId);
  const room = session?.perusahaan.id === wsId ? session : null;
  const overview = useQuery(
    api.overview.getBusinessOverview,
    wsId ? { workspaceId: wsId } : "skip",
  );
  const briefing = useQuery(
    api.workforce_advisor.listBriefing,
    wsId ? { workspaceId: wsId } : "skip",
  );

  // The whole name: the first word alone is often a title ("Ibu", "Pak") or a team ("Tim Kreatif").
  const displayName = user?.profile.name?.trim() || "";

  return (
    <div className="flex h-full min-w-0 flex-col">
      <TopBar title="Beranda" />
      <div className="flex-1 overflow-x-hidden overflow-y-auto">
        {!wsId || overview === undefined || roomOpening ? (
          <CalmOverviewSkeleton railCount={4} />
        ) : (
          <HomeContent
            key={`${wsId}:${room?.perusahaan.id ?? "none"}:${room?.peran ?? "none"}`}
            wsId={wsId}
            displayName={displayName}
            overview={overview}
            briefing={briefing}
            room={room}
          />
        )}
      </div>
    </div>
  );
}
