import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import type { SetURLSearchParams } from "react-router-dom";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import type { RightPaneValue } from "../../_lib/use-right-pane.ts";
import type { GrowthSectionMode } from "./growth-tabs.ts";

export function useAppAreaChat({
  wsId,
  sectionMode,
  isMarketingOrCreative,
  usesSpecializedMarketingChat,
  searchParams,
  setSearchParams,
  rightPane,
}: {
  wsId: Id<"workspaces">;
  sectionMode: GrowthSectionMode;
  isMarketingOrCreative: boolean;
  usesSpecializedMarketingChat: boolean;
  searchParams: URLSearchParams;
  setSearchParams: SetURLSearchParams;
  rightPane: RightPaneValue | null;
}) {
  const ensureAppRoom = useMutation(api.rooms.ensureAppRoom);
  const ensureMarketingRoom = useMutation(api.marketing.ensureMarketingRoom);
  const ensureMajorAreaThread = useMutation(api.projects.ensureMajorAreaThread);

  const ensuredRoomRef = useRef<string | null>(null);
  const [appRoomId, setAppRoomId] = useState<Id<"rooms"> | null>(null);

  useEffect(() => {
    const roomKey = `${wsId}:${sectionMode}`;
    if (!wsId || ensuredRoomRef.current === roomKey) return;
    ensuredRoomRef.current = roomKey;
    const promise = isMarketingOrCreative
      ? ensureMarketingRoom({ workspaceId: wsId })
      : ensureAppRoom({
          workspaceId: wsId,
          appSlug: "omni-growth",
          name: "Sales & Operations",
        });
    void promise
      .then((id) => setAppRoomId(id))
      .catch(() => {
        ensuredRoomRef.current = null;
      });
  }, [wsId, sectionMode, isMarketingOrCreative, ensureAppRoom, ensureMarketingRoom]);

  const requestedThreadId = searchParams.get("thread") as Id<"projectThreads"> | null;
  const appAreaKey =
    sectionMode === "creative_social"
      ? "creative-social"
      : sectionMode === "marketing"
        ? "marketing"
        : "sales-ops";
  const appAreaLabel =
    sectionMode === "creative_social"
      ? "Creative & Social Media"
      : sectionMode === "marketing"
        ? "Marketing"
        : "Sales & Operations";

  // Phase 2 optimization: gate appThreads/room/ensureMajorAreaThread while specialized marketing chats are active.
  const appThreads = useQuery(
    api.projects.listThreads,
    !usesSpecializedMarketingChat && appRoomId ? { roomId: appRoomId } : "skip",
  );
  const validRequestedAppThreadId =
    requestedThreadId && appThreads?.some((t) => t._id === requestedThreadId)
      ? requestedThreadId
      : undefined;
  const room = useQuery(
    api.rooms.get,
    !usesSpecializedMarketingChat && appRoomId ? { roomId: appRoomId } : "skip",
  );

  const appAreaCacheKey = wsId && appRoomId ? `${wsId}:${appRoomId}:${appAreaKey}` : "";
  const [ensuredAppThreads, setEnsuredAppThreads] = useState<
    Record<string, Id<"projectThreads">>
  >({});
  const ensuringAppAreaRef = useRef<string | null>(null);
  const storedAppAreaThreadId =
    wsId && rightPane?.getAreaThreadId
      ? rightPane.getAreaThreadId(wsId, appAreaKey)
      : undefined;
  const validStoredAppAreaThreadId =
    storedAppAreaThreadId &&
    appThreads?.some((t) => t._id === storedAppAreaThreadId && !t.archivedAt)
      ? storedAppAreaThreadId
      : undefined;

  useEffect(() => {
    if (usesSpecializedMarketingChat) return;
    if (!wsId || !appRoomId || !appAreaCacheKey || validRequestedAppThreadId) return;
    if (ensuredAppThreads[appAreaCacheKey] || validStoredAppAreaThreadId) return;
    if (ensuringAppAreaRef.current === appAreaCacheKey) return;
    ensuringAppAreaRef.current = appAreaCacheKey;
    void ensureMajorAreaThread({
      roomId: appRoomId,
      areaKey: appAreaKey,
      defaultTitle: appAreaLabel,
    })
      .then((id) => {
        setEnsuredAppThreads((prev) => ({ ...prev, [appAreaCacheKey]: id }));
        rightPane?.setAreaThreadId?.(wsId, appAreaKey, id);
      })
      .catch(() => {
        ensuringAppAreaRef.current = null;
      });
  }, [
    usesSpecializedMarketingChat,
    wsId,
    appRoomId,
    appAreaCacheKey,
    appAreaKey,
    appAreaLabel,
    validRequestedAppThreadId,
    validStoredAppAreaThreadId,
    ensuredAppThreads,
    ensureMajorAreaThread,
    rightPane,
  ]);

  const threadId =
    validRequestedAppThreadId ??
    ensuredAppThreads[appAreaCacheKey] ??
    validStoredAppAreaThreadId;

  const handleSelectThread = useCallback(
    (nextId: Id<"projectThreads"> | undefined) => {
      if (requestedThreadId) {
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.delete("thread");
            return next;
          },
          { replace: true },
        );
      }
      if (appAreaCacheKey) {
        setEnsuredAppThreads((prev) => {
          if (!nextId) {
            const copy = { ...prev };
            delete copy[appAreaCacheKey];
            return copy;
          }
          return prev[appAreaCacheKey] === nextId
            ? prev
            : { ...prev, [appAreaCacheKey]: nextId };
        });
      }
      if (wsId) {
        rightPane?.setAreaThreadId?.(wsId, appAreaKey, nextId);
      }
    },
    [requestedThreadId, setSearchParams, appAreaCacheKey, wsId, rightPane, appAreaKey],
  );

  return {
    appRoomId,
    appAreaKey,
    room,
    threadId,
    handleSelectThread,
  };
}
