import { GiaGuidedPopupBody } from "@/components/gia-guided-popup/gia-guided-popup-body.tsx";

/**
 * Drop-in workspace creation flow powered by GIA's step-by-step Guided Setup Pop-Up
 * (with a quiet "Clone existing" option for admins who already have a workspace).
 */
export default function CreateWorkspaceForm({
  onCreated,
  onLaunchingChange,
}: {
  onCreated?: () => void;
  onLaunchingChange?: (launching: boolean) => void;
}) {
  return (
    <GiaGuidedPopupBody
      variant="inline"
      request={{
        mode: "workspace_setup",
        title: "Create New Workspace with GIA",
        subtitle: "Chat, paste your website, or attach brochures.",
        allowCloneWorkspace: true,
        onLaunchingChange,
        onWorkspaceLaunched: () => onCreated?.(),
      }}
      onClose={onCreated}
    />
  );
}
