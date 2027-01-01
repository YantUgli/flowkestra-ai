import { useState } from "react";
import { useAction } from "convex/react";
import { Flag, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Doc, Id } from "@/convex/_generated/dataModel.d.ts";
import AgentAvatar from "@/components/agent-avatar.tsx";
import HumanAvatar from "@/components/human-avatar.tsx";
import MarkdownContent from "@/components/markdown-content.tsx";
import SentMessageQuotes from "@/components/sent-message-quotes.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { useAuth } from "@/hooks/use-auth.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { parseQuotedMessage } from "../../../_lib/workspace-editor-bridge-core.ts";
import MessageTrace from "./message-trace.tsx";

function TypingDots() {
  return (
    <span className="inline-flex gap-1 py-1" aria-label="Thinking">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="size-1.5 animate-pulse rounded-full bg-muted-foreground/60"
          style={{ animationDelay: `${i * 150}ms` }}
        />
      ))}
    </span>
  );
}

type ChatMessageProps = {
  message: Doc<"testMessages">;
  agentId?: Id<"agents">;
  agentName: string;
  agentColor: string;
  previousUserContent?: string;
};

export default function ChatMessage({
  message,
  agentId,
  agentName,
  agentColor,
  previousUserContent,
}: ChatMessageProps) {
  const { user } = useAuth();
  const userName = user?.profile?.name?.trim() || "You";
  const flagAnswerIssue = useAction(api.auto_improve.flagAnswerIssue);
  const [flagOpen, setFlagOpen] = useState(false);
  const [note, setNote] = useState("");
  const [flagging, setFlagging] = useState(false);

  if (message.role === "user") {
    const { quotes, displayText } = parseQuotedMessage(message.content);
    return (
      <div className="flex gap-2.5" data-quote-source={userName}>
        <HumanAvatar name={userName} seed={userName} size="md" className="mt-0.5" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="text-xs font-medium">{userName}</p>
          {message.imageDataUrl && (
            <img
              src={message.imageDataUrl}
              alt="Attached screenshot"
              className="max-h-48 w-auto rounded-lg object-contain"
            />
          )}
          <SentMessageQuotes quotes={quotes} variant="flat" />
          {displayText && <p className="whitespace-pre-wrap text-sm">{displayText}</p>}
        </div>
      </div>
    );
  }

  const isLive = message.status === "pending" || message.status === "streaming";
  const canFlag = Boolean(agentId) && !isLive && message.status !== "stopped";

  const handleSubmitFlag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agentId || flagging) return;
    setFlagging(true);
    try {
      const res = await flagAnswerIssue({
        agentId,
        sourceKind: "test_chat",
        sourceRefId: message._id,
        question: previousUserContent,
        agentAnswer: message.content || message.error || undefined,
        feedbackNote: note.trim() || undefined,
      });
      toast.success(
        res.outcome === "auto_applied"
          ? "Mistake fixed & logged in Auto-Improve!"
          : "Flagged issue queued in Auto-Improve.",
      );
      setNote("");
      setFlagOpen(false);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not flag this reply"));
    } finally {
      setFlagging(false);
    }
  };

  return (
    <div className="group flex gap-2.5" data-quote-source={agentName}>
      <AgentAvatar
        name={agentName}
        color={agentColor}
        isGia={agentName === "GIA"}
        size="md"
        className="mt-0.5"
      />
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="text-xs font-medium">{agentName}</p>
        {message.content ? (
          <MarkdownContent
            text={message.content}
            streaming={message.status === "streaming"}
            className={message.status === "error" ? "text-destructive" : undefined}
          />
        ) : (
          isLive && <TypingDots />
        )}
        {message.status === "error" && (
          <p className="text-sm text-destructive">{message.error ?? "Something went wrong."}</p>
        )}
        {message.status === "stopped" && (
          <p className="text-xs text-muted-foreground italic">Stopped</p>
        )}
        {!isLive && (message.trace || canFlag) && (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {message.trace && <MessageTrace trace={message.trace} />}
            {canFlag && (
              <button
                type="button"
                onClick={() => setFlagOpen((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-muted-foreground opacity-80 transition hover:text-foreground hover:opacity-100"
              >
                <Flag className="size-3" />
                {flagOpen ? "Cancel" : "Flag mistake"}
              </button>
            )}
          </div>
        )}
        {flagOpen && canFlag && (
          <form onSubmit={(e) => void handleSubmitFlag(e)} className="flex items-center gap-1.5 pt-1">
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="What was wrong or should it say instead?"
              className="h-7 flex-1 text-xs"
              disabled={flagging}
            />
            <Button
              type="submit"
              size="sm"
              disabled={flagging}
              className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
            >
              {flagging && <Loader2 className="size-3 animate-spin" />}
              {flagging ? "Fixing..." : "Auto-Fix"}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
