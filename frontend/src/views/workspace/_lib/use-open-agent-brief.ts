import { useCallback, useState } from "react";
import { useMutation } from "convex/react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { useRightPane } from "./use-right-pane.ts";

export type OpenAgentBriefOptions = {
  section?: string;
  roomId?: Id<"rooms">;
  preserveTab?: boolean;
};

/**
 * Shared helper for opening/switching agents across Roster cards, sidebar cards,
 * and AgentSwitcher so GIA stays synced to the active teammate.
 */
export function useOpenAgentBrief(workspaceId: Id<"workspaces"> | undefined) {
  const navigate = useNavigate();
  const rightPane = useRightPane();
  const openCustomizeBrief = useMutation(api.agent_wizard.openAgentCustomizeBrief);
  const setThreadFollow = useMutation(api.projects.setThreadFollowAcrossPages);
  const [openingAgentId, setOpeningAgentId] = useState<Id<"agents"> | null>(null);

  const openAgentBrief = useCallback(
    async (targetAgentId: Id<"agents">, options?: OpenAgentBriefOptions) => {
      const wsId = workspaceId;
      if (!wsId) return;
      const sectionPath = options?.section ? `/${options.section}` : "";

      // Project room builds share their own room thread rather than Workspace Office.
      if (options?.roomId) {
        navigate(`/w/${wsId}/rooms/${options.roomId}/agents/${targetAgentId}${sectionPath}`);
        return;
      }

      if (openingAgentId === targetAgentId) return;

      const performSwitch = async (prevPinnedThreadId?: Id<"projectThreads">) => {
        setOpeningAgentId(targetAgentId);
        try {
          const res = await openCustomizeBrief({
            workspaceId: wsId,
            agentId: targetAgentId,
          });
          if (prevPinnedThreadId) {
            void setThreadFollow({ threadId: prevPinnedThreadId, follow: false }).catch(() => {});
          }
          rightPane?.setAreaThreadId?.(wsId, "agents", res.threadId);
          rightPane?.setContinuousThreadId(wsId, res.threadId);
          if (!options?.preserveTab) {
            rightPane?.setAgentTab("assistant");
          }
          rightPane?.setOpen(true);
          navigate(
            `/w/${wsId}/agents/${targetAgentId}${sectionPath}?thread=${encodeURIComponent(res.threadId)}`,
          );
        } catch (error) {
          toast.error(getErrorMessage(error, "Could not open agent workspace"));
          navigate(`/w/${wsId}/agents/${targetAgentId}${sectionPath}`);
        } finally {
          setOpeningAgentId(null);
        }
      };

      const prevPinned = rightPane?.pinnedFollowThread;
      if (prevPinned && rightPane?.requestUnpinSwitch) {
        rightPane.requestUnpinSwitch({
          title: "Unpin current thread and switch?",
          description: `"${prevPinned.title}" is currently pinned. Would you like to unpin it to open this agent's chat, or keep it pinned while viewing their Job Description?`,
          onConfirm: (pinned) => performSwitch(pinned?.threadId),
          onKeepPinned: () => {
            navigate(`/w/${wsId}/agents/${targetAgentId}${sectionPath}`);
          },
        });
        return;
      }

      await performSwitch(prevPinned?.threadId);
    },
    [workspaceId, openingAgentId, openCustomizeBrief, setThreadFollow, rightPane, navigate],
  );

  return { openAgentBrief, openingAgentId };
}
