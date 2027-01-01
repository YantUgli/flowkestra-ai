import { useEffect, useMemo, useRef, useState } from "react";
import { useConvexConnectionState, useMutation, useQuery } from "convex/react";
import { useParams, useSearchParams } from "react-router-dom";
import {
  ChevronDown,
  ChevronUp,
  EyeOff,
  Loader2,
  Lock,
  Megaphone,
  MessageSquare,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import AgentAvatar from "@/components/agent-avatar.tsx";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import MarkdownContent from "@/components/markdown-content.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";

const CATEGORY_LABELS: Record<
  "observation" | "tension" | "suggestion" | "summary" | "general",
  { label: string; badgeClass: string }
> = {
  observation: {
    label: "Room Signal",
    badgeClass: "border-primary/30 bg-primary/10 text-primary",
  },
  tension: {
    label: "Watchout",
    badgeClass: "border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-300",
  },
  suggestion: {
    label: "Suggested Move",
    badgeClass: "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  summary: {
    label: "Summary",
    badgeClass: "border-indigo-500/35 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
  },
  general: {
    label: "Coach Note",
    badgeClass: "border-border bg-muted/60 text-muted-foreground",
  },
};

const DEFAULT_CHIPS = [
  "Give me a quick read of the room",
  "What should I ask next?",
  "Summarize where we landed",
];

export default function FacilitatorPhonePage() {
  const { token = "" } = useParams();
  const [searchParams] = useSearchParams();
  const requestedThreadId = searchParams.get("t");
  const threadId = useMemo(
    () =>
      requestedThreadId && requestedThreadId.trim().length > 8
        ? (requestedThreadId.trim() as Id<"projectThreads">)
        : undefined,
    [requestedThreadId],
  );

  const connectionState = useConvexConnectionState();
  const session = useQuery(
    api.facilitator.getPhoneSession,
    token ? { token, ...(threadId ? { threadId } : {}) } : "skip",
  );
  const sendWhisper = useMutation(api.facilitator.sendPhoneWhisper);
  const markViewed = useMutation(api.facilitator.markPhoneViewed);
  const clearHistory = useMutation(api.facilitator.clearPhoneHistory);

  const [draft, setDraft] = useState("");
  const [mode, setMode] = useState<"private" | "speak_to_room">("private");
  const [sending, setSending] = useState(false);
  const [showPulse, setShowPulse] = useState(false);
  const [slowConnect, setSlowConnect] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (session !== undefined || connectionState.isWebSocketConnected) return;
    const timer = window.setTimeout(() => setSlowConnect(true), 6000);
    return () => window.clearTimeout(timer);
  }, [connectionState.isWebSocketConnected, session]);

  const activeSession = session?.status === "active" ? session : null;
  const msgCount = activeSession?.messages.length ?? 0;
  const lastMsgId = activeSession?.messages[msgCount - 1]?._id;

  useEffect(() => {
    if (!token || !activeSession) return;
    void markViewed({ token }).catch(() => {});
  }, [activeSession, lastMsgId, markViewed, token]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgCount, lastMsgId]);

  const handleSend = async (textOverride?: string, modeOverride?: "private" | "speak_to_room") => {
    const content = (textOverride ?? draft).trim();
    if (!content || !token || sending) return;
    const sendMode = modeOverride ?? mode;
    if (!textOverride) setDraft("");
    setSending(true);
    try {
      await sendWhisper({
        token,
        content,
        mode: sendMode,
        ...(activeSession?.threadId ? { threadId: activeSession.threadId } : {}),
      });
    } catch (err) {
      if (!textOverride) setDraft(content);
      toast.error(getErrorMessage(err, "Could not send private coaching message"));
    } finally {
      setSending(false);
    }
  };

  if (session === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
        <div className="flex max-w-xs flex-col items-center gap-3 text-center text-muted-foreground">
          <div className="flex size-10 items-center justify-center rounded-xl border border-primary/35 bg-primary/10 text-lg">
            ⚡
          </div>
          <p className="text-sm font-semibold text-foreground">GROWTH AGENT Coach</p>
          <div className="flex items-center gap-2 text-xs">
            <Loader2 className="size-3.5 animate-spin text-primary" />
            <span>
              {connectionState.isWebSocketConnected
                ? "Connected to GROWTH AGENT — loading your session..."
                : "Connecting to GROWTH AGENT server..."}
            </span>
          </div>
          {slowConnect && !connectionState.isWebSocketConnected && (
            <div className="mt-2 space-y-2 rounded-lg border bg-card p-3 text-xs">
              <p>
                Still waiting to reach the GROWTH AGENT server. Check your internet or Wi-Fi connection and
                try again.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full cursor-pointer text-xs"
                onClick={() => window.location.reload()}
              >
                Retry connection
              </Button>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (session.status === "invalid") {
    return (
      <div className="flex min-h-screen min-h-dvh items-center justify-center bg-background p-4">
        <Card className="w-full max-w-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldAlert className="size-5 text-destructive" />
              <span>QR Link Expired or Invalid</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <p>
              This QR coaching link is no longer valid — it may have been refreshed or archived from
              desktop.
            </p>
            <p>
              Click the QR code icon in your desktop or Side Panel header when Facilitation Mode is
              ON to scan a fresh code.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (session.status === "paused") {
    return (
      <div className="flex min-h-screen min-h-dvh items-center justify-center bg-background p-4">
        <Card className="w-full max-w-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Lock className="size-5 text-amber-500" />
              <span>Facilitation Mode Paused</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <p>
              Facilitation Mode is currently turned OFF for{" "}
              <strong className="text-foreground">{session.roomName}</strong>.
            </p>
            <p>Turn Facilitation Mode back ON from your desktop to resume private phone tips.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const latestSuggestedChips =
    [...session.messages]
      .reverse()
      .find((m) => m.suggestedPrompts && m.suggestedPrompts.length > 0)?.suggestedPrompts ??
    DEFAULT_CHIPS;

  return (
    <div className="mx-auto flex h-screen h-dvh w-full max-w-lg flex-col bg-background">
      {/* Top sticky header */}
      <header className="shrink-0 border-b bg-card/90 px-3.5 py-2.5 backdrop-blur-sm">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <AgentAvatar
              name={session.leaderName}
              color={session.leaderColor}
              size="sm"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="truncate text-sm font-semibold">{session.roomName}</h1>
                <Badge
                  variant="secondary"
                  className="shrink-0 gap-1 border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
                >
                  <EyeOff className="size-2.5" />
                  <span>Private</span>
                </Badge>
              </div>
              <p className="truncate text-[11px] text-muted-foreground">
                {session.leaderName} Coaching{session.threadTitle ? ` · ${session.threadTitle}` : ""}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {session.roomPulse.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowPulse((v) => !v)}
                className="h-7 cursor-pointer gap-1 px-2 text-[11px]"
              >
                <MessageSquare className="size-3" />
                <span>Room ({session.roomPulse.length})</span>
                {showPulse ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
              </Button>
            )}
            <ConfirmDeleteButton
              size="icon"
              variant="ghost"
              ariaLabel="Clear private coaching chat"
              title="Clear private coaching chat?"
              description="This removes your private coaching history on this phone without affecting the main room chat."
              confirmLabel="Clear chat"
              className="size-7 cursor-pointer text-muted-foreground hover:text-destructive"
              onConfirm={() => clearHistory({ token })}
            >
              <Trash2 className="size-3.5" />
            </ConfirmDeleteButton>
          </div>
        </div>

        {/* Collapsible live glimpse of latest main room messages */}
        {showPulse && session.roomPulse.length > 0 && (
          <div className="mt-2.5 space-y-1.5 rounded-lg border bg-muted/40 p-2.5 text-xs">
            <div className="flex items-center justify-between text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
              <span>Latest in Main Chat</span>
              <span>Read-only glimpse</span>
            </div>
            <div className="space-y-1.5">
              {session.roomPulse.map((item) => (
                <div key={item._id} className="leading-snug">
                  <span className="font-medium text-foreground">{item.senderName}: </span>
                  <span className="text-muted-foreground">{item.preview}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </header>

      {/* Scrollable private coaching messages */}
      <main className="flex-1 overflow-y-auto px-3.5 py-3">
        <div className="space-y-3">
          {session.messages.map((msg) => {
            const isFacilitator = msg.senderType === "facilitator";
            const isSystem = msg.senderType === "system";
            const cat = msg.category ? CATEGORY_LABELS[msg.category] : undefined;

            if (isSystem) {
              return (
                <div
                  key={msg._id}
                  className="rounded-xl border border-primary/25 bg-primary/5 px-3.5 py-2.5 text-xs leading-relaxed text-foreground"
                >
                  <div className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-primary">
                    <Sparkles className="size-3.5" />
                    <span>Private Facilitator Mode Active</span>
                  </div>
                  <p className="text-muted-foreground">{msg.content}</p>
                </div>
              );
            }

            if (isFacilitator) {
              return (
                <div key={msg._id} className="flex flex-col items-end gap-1">
                  <div
                    className={cn(
                      "max-w-[85%] rounded-2xl rounded-br-xs px-3.5 py-2 text-sm shadow-xs",
                      msg.deliveryMode === "spoken_to_room"
                        ? "border border-amber-500/35 bg-amber-500/15 text-foreground"
                        : "bg-primary text-primary-foreground",
                    )}
                  >
                    {msg.deliveryMode === "spoken_to_room" && (
                      <div className="mb-1 flex items-center gap-1 text-[10px] font-medium text-amber-600 dark:text-amber-300">
                        <Megaphone className="size-3" />
                        <span>Asked AI to speak to main room</span>
                      </div>
                    )}
                    <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                  </div>
                </div>
              );
            }

            return (
              <div key={msg._id} className="flex items-start gap-2.5">
                <AgentAvatar
                  name={msg.senderName}
                  color={msg.senderColor ?? session.leaderColor}
                  size="sm"
                  className="mt-0.5 shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold">{msg.senderName}</span>
                    {cat && (
                      <span
                        className={cn(
                          "rounded-full border px-1.5 py-0.5 text-[10px] font-medium",
                          cat.badgeClass,
                        )}
                      >
                        {cat.label}
                      </span>
                    )}
                    {msg.deliveryMode === "spoken_to_room" && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                        <Megaphone className="size-2.5" />
                        <span>Posted in main room</span>
                      </span>
                    )}
                  </div>

                  <div className="rounded-2xl rounded-tl-xs border bg-card px-3.5 py-2.5 text-sm shadow-xs">
                    {msg.status === "pending" ? (
                      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Loader2 className="size-3.5 animate-spin" />
                        <span>Thinking...</span>
                      </span>
                    ) : msg.status === "error" ? (
                      <p className="text-xs text-destructive">{msg.error ?? "Failed to reply."}</p>
                    ) : (
                      <MarkdownContent text={msg.content} className="text-sm leading-relaxed" />
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={scrollEndRef} />
        </div>
      </main>

      {/* Quick coaching prompt chips + thumb-friendly composer */}
      <footer className="shrink-0 border-t bg-card/95 px-3 py-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
          {latestSuggestedChips.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={sending}
              onClick={() => void handleSend(chip, "private")}
              className="shrink-0 cursor-pointer rounded-full border bg-muted/60 px-2.5 py-1 text-[11px] font-medium text-foreground transition hover:bg-muted disabled:opacity-50"
            >
              {chip}
            </button>
          ))}
        </div>

        <div className="mb-2 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMode("private")}
            className={cn(
              "inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition",
              mode === "private"
                ? "border-primary/40 bg-primary/10 text-primary"
                : "border-transparent bg-muted/50 text-muted-foreground hover:text-foreground",
            )}
          >
            <EyeOff className="size-3.5" />
            <span>Private coach</span>
          </button>
          <button
            type="button"
            onClick={() => setMode("speak_to_room")}
            className={cn(
              "inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition",
              mode === "speak_to_room"
                ? "border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300"
                : "border-transparent bg-muted/50 text-muted-foreground hover:text-foreground",
            )}
          >
            <Megaphone className="size-3.5" />
            <span>Speak to main room</span>
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="flex items-end gap-2"
        >
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            rows={1}
            placeholder={
              mode === "private"
                ? "Whisper privately to your AI coach..."
                : "Tell the AI what to say to everyone in the room..."
            }
            className="max-h-28 min-h-10 flex-1 resize-none rounded-xl border bg-background px-3 py-2 text-sm focus:ring-2 focus:ring-primary/40 focus:outline-none"
          />
          <Button
            type="submit"
            size="icon"
            disabled={!draft.trim() || sending}
            aria-label="Send coaching message"
            className="size-10 shrink-0 cursor-pointer rounded-xl"
          >
            {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
          </Button>
        </form>
      </footer>
    </div>
  );
}
