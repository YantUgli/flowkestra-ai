import { useCallback, useState } from "react";
import { useMutation } from "convex/react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { useRightPane } from "@/views/workspace/_lib/use-right-pane.ts";

export function useStartGuidedAgentCreation(workspaceId: Id<"workspaces"> | undefined) {
  const startGuided = useMutation(api.agent_wizard.startGuidedCreation);
  const setThreadFollow = useMutation(api.projects.setThreadFollowAcrossPages);
  const rightPane = useRightPane();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [starting, setStarting] = useState(false);

  const startGuidedHire = useCallback(
    async (opts?: { initialPrompt?: string; onOpenedInRightPane?: () => void }) => {
      if (!workspaceId || starting) return;

      const runHire = async (prevPinnedThreadId?: Id<"projectThreads">) => {
        setStarting(true);
        try {
          const res = await startGuided({
            workspaceId,
            ...(opts?.initialPrompt ? { initialPrompt: opts.initialPrompt } : {}),
          });
          if (prevPinnedThreadId) {
            void setThreadFollow({ threadId: prevPinnedThreadId, follow: false }).catch(() => {});
          }
          rightPane?.setAreaThreadId?.(workspaceId, "agents", res.threadId);
          rightPane?.setContinuousThreadId(workspaceId, res.threadId);
          rightPane?.setAgentTab("assistant");
          rightPane?.setOpen(true);

          const isWorkspaceOfficeHidden =
            pathname.endsWith("/lounge") ||
            pathname.endsWith("/meeting") ||
            /\/rooms\/[^/]+/.test(pathname);

          if (isWorkspaceOfficeHidden) {
            navigate(
              `/w/${workspaceId}/agents?thread=${encodeURIComponent(res.threadId)}`,
            );
          } else {
            const nextParams = new URLSearchParams(searchParams);
            nextParams.set("thread", res.threadId);
            setSearchParams(nextParams, { replace: false });
          }
          opts?.onOpenedInRightPane?.();
        } catch (error) {
          toast.error(
            getErrorMessage(error, "Could not start guided hiring with GIA"),
          );
        } finally {
          setStarting(false);
        }
      };

      const prevPinned = rightPane?.pinnedFollowThread;
      if (prevPinned && rightPane?.requestUnpinSwitch) {
        rightPane.requestUnpinSwitch({
          title: "Unpin current thread to hire an agent?",
          description: `"${prevPinned.title}" is currently pinned. Would you like to unpin it and start guided hiring with GIA?`,
          onConfirm: (pinned) => runHire(pinned?.threadId),
        });
        return;
      }

      await runHire(prevPinned?.threadId);
    },
    [
      workspaceId,
      starting,
      startGuided,
      setThreadFollow,
      rightPane,
      pathname,
      navigate,
      searchParams,
      setSearchParams,
    ],
  );

  return { startGuidedHire, starting };
}
