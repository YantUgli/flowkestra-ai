import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { ArrowLeft } from "lucide-react";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import type { FunnelAssetKind } from "@/convex/lib/campaign_funnel.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { useRightPane } from "../../../_lib/use-right-pane.ts";

export function CampaignReturnBar({
  workspaceId,
  assetKind,
  assetId,
}: {
  workspaceId: Id<"workspaces">;
  assetKind?: FunnelAssetKind;
  assetId?: string | null;
}) {
  const [searchParams] = useSearchParams();
  const rightPane = useRightPane();
  const setThreadFollowAcrossPages = useMutation(
    api.projects.setThreadFollowAcrossPages,
  );
  const campaignRoomId = searchParams.get("campaignRoomId");
  const campaignName = searchParams.get("campaignName");
  const slotId = searchParams.get("slotId");

  const usage = useQuery(
    api.campaign_funnels.getAssetCampaignUsage,
    assetKind && assetId ? { workspaceId, assetKind, assetId } : "skip",
  );

  const showSharedBadge = Boolean(usage && usage.count >= 2);
  if (!campaignRoomId && !showSharedBadge) return null;

  const backHref = `/w/${workspaceId}/marketing?tab=campaigns&campaign=${encodeURIComponent(campaignRoomId ?? "")}${slotId ? `&card=${encodeURIComponent(slotId)}` : ""}`;

  return (
    <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-amber-500/25 bg-amber-500/8 px-4 text-xs">
      <div className="flex min-w-0 items-center gap-2">
        {campaignRoomId && (
          <Link
            to={backHref}
            onClick={() => {
              const pinned = rightPane?.pinnedFollowThread;
              if (pinned?.source === "auto") {
                void setThreadFollowAcrossPages({
                  threadId: pinned.threadId,
                  follow: false,
                }).catch(() => {});
              }
              rightPane?.releaseAutoFollowThread?.();
            }}
            className="flex min-w-0 items-center gap-1.5 font-medium text-amber-600 transition-colors hover:text-amber-700 dark:text-amber-400 dark:hover:text-amber-300"
          >
            <ArrowLeft className="size-3.5 shrink-0" />
            <span className="truncate">
              Back to Campaign{campaignName ? `: ${campaignName}` : ""}
            </span>
          </Link>
        )}
      </div>
      {showSharedBadge && usage && (
        <Badge
          variant="secondary"
          title={`Used in: ${usage.campaigns.map((c) => c.name).join(", ")}`}
          className="shrink-0 text-[10px] font-normal"
        >
          Used in {usage.count} campaigns
        </Badge>
      )}
    </div>
  );
}
