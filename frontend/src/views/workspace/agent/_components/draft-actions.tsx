import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import { useAgentDraft } from "../_lib/use-agent-draft.ts";

export default function DraftActions() {
  const { agent, draft, saveStatus, saveError, setEnabledInstant, retrySave } =
    useAgentDraft();
  const [toggling, setToggling] = useState(false);

  const isBuiltIn = agent.systemRole === "gia";
  const builtInTitle = isBuiltIn
    ? "Built-in GIA stays active across the workspace — always ready to help."
    : undefined;

  const handleToggle = async (checked: boolean) => {
    if (isBuiltIn || toggling) return;
    setToggling(true);
    try {
      await setEnabledInstant(checked);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update status"));
    } finally {
      setToggling(false);
    }
  };

  return (
    <div className="flex items-center gap-3">
      <div
        className="inline-flex items-center gap-2"
        title={builtInTitle}
      >
        <Switch
          id="agent-active-switch"
          checked={draft.enabled}
          disabled={isBuiltIn || toggling}
          onCheckedChange={(checked) => void handleToggle(checked)}
          aria-label={draft.enabled ? "Active — pause agent" : "Paused — activate agent"}
          className={cn(isBuiltIn ? "cursor-not-allowed" : "cursor-pointer")}
        />
        <label
          htmlFor="agent-active-switch"
          className={cn(
            "inline-flex select-none items-center gap-1.5 text-xs font-medium",
            isBuiltIn ? "cursor-not-allowed text-muted-foreground" : "cursor-pointer text-foreground",
          )}
        >
          <span
            className={cn(
              "size-1.5 shrink-0 rounded-full",
              draft.enabled ? "bg-emerald-500" : "bg-muted-foreground/50",
            )}
            aria-hidden="true"
          />
          <span>{draft.enabled ? "Active" : "Paused"}</span>
        </label>
      </div>

      <span
        aria-live="polite"
        className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
      >
        {saveStatus === "error" ? (
          <>
            <span
              className="text-destructive"
              title={saveError ?? "Could not save changes"}
            >
              Save failed
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => void retrySave()}
              className="h-6 cursor-pointer px-1.5 text-xs font-medium text-foreground underline underline-offset-2"
            >
              Retry
            </Button>
          </>
        ) : saveStatus === "saving" || saveStatus === "unsaved" ? (
          <span>Saving…</span>
        ) : (
          <span className="text-muted-foreground/80">Saved</span>
        )}
      </span>
    </div>
  );
}
