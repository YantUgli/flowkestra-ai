import { useLocation, useParams } from "react-router-dom";

const OWN_PANE_ENDINGS = [
  "/meeting/live",
  "/lounge",
  "/omni-growth",
  "/marketing",
  "/creative-social",
  "/sales-ops",
  "/live",
];

/** True on pages that bring their own chat pane, or none at all, instead of the shared GIA pane. */
export function useHasOwnRightPane(): boolean {
  const { pathname } = useLocation();
  const { agentId, roomId } = useParams();
  return Boolean(
    agentId ||
      roomId ||
      pathname.includes("/marketing/projects/") ||
      pathname.includes("/live/") ||
      OWN_PANE_ENDINGS.some((ending) => pathname.endsWith(ending)),
  );
}
