import { Square } from "lucide-react";
import { parseBrowserActions } from "@/sidepanel/browser-actions.ts";

export type ActFilterableMessage = {
  _id: string;
  senderType: "user" | "agent" | "system";
  senderName?: string;
  status: string;
  content: string;
  progress?: string;
  crmSteps?: Array<{ id: string; label: string; detail?: string; status: string }>;
  crmProposals?: Array<{ status: string }>;
  proposals?: Array<{ status: string }>;
  uiActionPlan?: {
    id: string;
    status: string;
    summary?: string;
    error?: string;
    steps?: Array<{ id: string; targetLabel: string; thought?: string }>;
  };
  supportReportDraft?: unknown;
  generatedArtworks?: unknown[];
  directPush?: { status?: string };
};

export function isBrowserHandoffContent(content: string): boolean {
  return /^\[Browser step completed:/i.test(content.trim());
}

function hasPendingApprovalOrArtifact(msg: ActFilterableMessage): boolean {
  if (msg.status === "error" || msg.status === "stopped") return true;
  if (msg.uiActionPlan?.status === "proposed" || Boolean(msg.uiActionPlan?.error)) {
    return true;
  }
  if (msg.crmProposals?.some((p) => p.status === "pending")) return true;
  if (msg.proposals?.some((p) => p.status === "pending")) return true;
  if (msg.supportReportDraft) return true;
  if (msg.generatedArtworks && msg.generatedArtworks.length > 0) return true;
  if (msg.directPush?.status === "fallback") return true;
  return false;
}

function isActIntermediateMessage(msg: ActFilterableMessage): boolean {
  if (msg.senderType !== "agent") return false;
  if (hasPendingApprovalOrArtifact(msg)) return false;
  // Never classify a full final report or multi-paragraph reply as a throwaway Act step.
  const trimmed = msg.content.trim();
  if (trimmed.length > 260 || trimmed.includes("\n\n")) return false;

  if (
    msg.uiActionPlan &&
    (msg.uiActionPlan.status === "completed" || msg.uiActionPlan.status === "approved")
  ) {
    return true;
  }

  const parsedBrowser = parseBrowserActions(msg.content);
  if (parsedBrowser?.proposal && !parsedBrowser.proposal.done) {
    return true;
  }

  return false;
}

/**
 * Filters out ephemeral browser-handoff prompts and superseded intermediate Act step bubbles
 * so the permanent chat feed stays crisp, while preserving final replies, errors, and approvals.
 */
export function filterActClutterMessages<T extends ActFilterableMessage>(
  messages: T[],
  opts?: { activeCursorMessageId?: string },
): T[] {
  return messages.filter((msg, idx) => {
    if (msg.senderType === "user" && isBrowserHandoffContent(msg.content)) {
      return false;
    }

    if (msg.senderType !== "agent") {
      return true;
    }

    if (hasPendingApprovalOrArtifact(msg)) {
      return true;
    }

    // While cursor is actively executing THIS exact auto-approved plan, show its status on the
    // temporary strip rather than rendering a transient step bubble in the feed.
    // Never hide a message when no cursor is running (prevents hiding finished replies).
    if (
      msg.uiActionPlan?.status === "approved" &&
      opts?.activeCursorMessageId !== undefined &&
      opts.activeCursorMessageId === msg._id
    ) {
      return false;
    }

    if (!isActIntermediateMessage(msg)) {
      return true;
    }

    // Hide superseded intermediate Act messages whenever a later non-synthetic agent reply
    // exists in the same user turn.
    for (let j = idx + 1; j < messages.length; j += 1) {
      const next = messages[j]!;
      if (next.senderType === "user" && !isBrowserHandoffContent(next.content)) {
        break;
      }
      if (next.senderType === "agent") {
        return false;
      }
    }

    return true;
  });
}

/** Resolves the single sequential Act status label to show above the composer (or null when idle). */
export function deriveLiveActStatus(params: {
  messages?: ActFilterableMessage[];
  isCursorRunning?: boolean;
  cursorAgentName?: string;
  cursorThought?: string;
  operatorStatus?: { step: number; maxSteps: number; label: string } | null;
}): { agentName?: string; label: string } | null {
  if (params.operatorStatus?.label?.trim()) {
    return {
      label: params.operatorStatus.label.trim(),
    };
  }

  if (params.isCursorRunning && params.cursorThought?.trim()) {
    return {
      agentName: params.cursorAgentName || "Agent",
      label: params.cursorThought.trim(),
    };
  }

  const msgs = params.messages ?? [];
  const liveAgent = [...msgs]
    .reverse()
    .find((m) => m.senderType === "agent" && (m.status === "pending" || m.status === "streaming"));

  if (liveAgent) {
    const progress = liveAgent.progress?.trim();
    if (progress) {
      return {
        agentName: liveAgent.senderName,
        label: progress,
      };
    }
    const lastCrmStep = liveAgent.crmSteps?.at(-1);
    if (lastCrmStep?.label?.trim()) {
      return {
        agentName: liveAgent.senderName,
        label: lastCrmStep.detail
          ? `${lastCrmStep.label} · ${lastCrmStep.detail}`
          : lastCrmStep.label,
      };
    }
    const trimmed = liveAgent.content.replace(/\s+/g, " ").trim();
    if (trimmed && trimmed.length <= 100 && !/[*`[\]#]/.test(trimmed)) {
      return {
        agentName: liveAgent.senderName,
        label: trimmed,
      };
    }
  }

  // If the last message is an actively streaming/running approved UI plan without text yet:
  // Never show an infinite spinner for an already-done message when no cursor is running.
  const lastMsg = msgs.at(-1);
  if (
    lastMsg?.senderType === "agent" &&
    lastMsg.uiActionPlan?.status === "approved" &&
    (params.isCursorRunning || lastMsg.status === "pending" || lastMsg.status === "streaming")
  ) {
    const stepText =
      lastMsg.uiActionPlan.steps?.[0]?.thought?.trim() ||
      lastMsg.uiActionPlan.summary?.trim() ||
      "Menjalankan langkah...";
    return {
      agentName: lastMsg.senderName,
      label: stepText,
    };
  }

  return null;
}

export function ActLiveStatusStrip({
  agentName,
  label,
  onStop,
}: {
  agentName?: string;
  label: string;
  onStop?: () => void;
}) {
  if (!label.trim()) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="act-live-status-strip"
      className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-700 shadow-xs transition-all dark:text-emerald-300"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="relative flex size-2 shrink-0">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
        </span>
        {agentName && (
          <span className="shrink-0 font-semibold text-emerald-800 dark:text-emerald-200">
            {agentName}
          </span>
        )}
        <span className="min-w-0 truncate">{label}</span>
      </div>
      {onStop && (
        <button
          type="button"
          onClick={onStop}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded bg-destructive/90 px-2 py-0.5 text-[10px] font-semibold text-destructive-foreground transition hover:bg-destructive"
        >
          <Square className="size-2.5 fill-current" />
          Hentikan
        </button>
      )}
    </div>
  );
}
