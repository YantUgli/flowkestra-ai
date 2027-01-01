import { useCallback } from "react";
import { useMutation } from "convex/react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import type { FunnelAssetKind } from "@/convex/lib/campaign_funnel.ts";

export type StudioAssetUrlParamKey =
  | "page"
  | "form"
  | "link"
  | "bot"
  | "post"
  | "broadcast";

export interface AttachCreatedAssetOptions {
  assetKind: FunnelAssetKind;
  assetId: string;
  assetTitle: string;
  assetSlug?: string;
  isLive?: boolean;
  urlParamKey?: StudioAssetUrlParamKey;
}

function readTrimmedParam(
  searchParams: URLSearchParams,
  key: string,
): string | null {
  const raw = searchParams.get(key)?.trim();
  return raw ? raw : null;
}

export function useCampaignSlotHandoff(workspaceId: Id<"workspaces">) {
  const [searchParams, setSearchParams] = useSearchParams();
  const attachAssetToSlot = useMutation(api.campaign_funnels.attachAssetToSlot);

  const rawCampaignRoomId = readTrimmedParam(searchParams, "campaignRoomId");
  const campaignRoomId = rawCampaignRoomId as Id<"rooms"> | null;
  const campaignName = readTrimmedParam(searchParams, "campaignName");
  const slotId = readTrimmedParam(searchParams, "slotId");
  const utm = readTrimmedParam(searchParams, "utm");
  const draftTitle = readTrimmedParam(searchParams, "draftTitle");
  const draftGoal = readTrimmedParam(searchParams, "draftGoal");
  const draftHook = readTrimmedParam(searchParams, "draftHook");
  const draftCta = readTrimmedParam(searchParams, "draftCta");

  const hasSlotHandoff = Boolean(campaignRoomId && slotId);

  const attachCreatedAsset = useCallback(
    async (opts: AttachCreatedAssetOptions): Promise<boolean> => {
      if (!campaignRoomId || !slotId) return false;
      try {
        await attachAssetToSlot({
          workspaceId,
          roomId: campaignRoomId,
          slotId,
          assetKind: opts.assetKind,
          assetId: opts.assetId,
          assetTitle: opts.assetTitle,
          ...(opts.assetSlug !== undefined ? { assetSlug: opts.assetSlug } : {}),
          ...(opts.isLive !== undefined ? { isLive: opts.isLive } : {}),
        });

        if (opts.urlParamKey) {
          const paramKey = opts.urlParamKey;
          setSearchParams(
            (prev) => {
              const next = new URLSearchParams(prev);
              next.set(paramKey, opts.assetId);
              return next;
            },
            { replace: true },
          );
        }

        toast.success(
          `Attached "${opts.assetTitle}" to ${campaignName || "campaign"}`,
        );
        return true;
      } catch (error) {
        console.warn(
          "[useCampaignSlotHandoff] Could not auto-attach asset to campaign slot:",
          error,
        );
        toast.info(
          `Saved "${opts.assetTitle}", but could not auto-attach it to ${campaignName || "the campaign"}. You can link it from the campaign board.`,
        );
        return false;
      }
    },
    [
      attachAssetToSlot,
      campaignName,
      campaignRoomId,
      setSearchParams,
      slotId,
      workspaceId,
    ],
  );

  return {
    campaignRoomId,
    campaignName,
    slotId,
    utm,
    draftTitle,
    draftGoal,
    draftHook,
    draftCta,
    hasSlotHandoff,
    attachCreatedAsset,
  };
}
