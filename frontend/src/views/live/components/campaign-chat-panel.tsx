import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Send } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card.tsx";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { cn } from "@/lib/utils.ts";
import {
  canEditBrief,
  canUseChat,
  getErrorMessage,
} from "@/live/forms.ts";
import { LiveApiError } from "@/live/client.ts";
import { liveClient } from "@/live/session.ts";
import type { BriefStatus, LiveRole, MessageResponse } from "@/live/types.ts";
import { useLiveResource } from "@/live/use-live.ts";
import {
  LiveErrorState,
  LiveLoadingBlock,
  StreamStepsPanel,
  type StreamStepItem,
} from "./live-page-shell.tsx";

const MAX_MESSAGE_LENGTH = 2000;

export function CampaignChatPanel({
  companyId,
  campaignId,
  role,
  briefStatus,
  briefDirty,
  onAfterReply,
  onSendingChange,
}: {
  companyId: string;
  campaignId: string;
  role: LiveRole;
  briefStatus: BriefStatus | null;
  briefDirty: boolean;
  onAfterReply: () => void;
  onSendingChange: (sending: boolean) => void;
}) {
  if (!canUseChat(role)) {
    return (
      <Card className="gap-4 py-5">
        <CardHeader className="px-4 pb-0 sm:px-6">
          <CardTitle className="text-base font-semibold">Chat AI</CardTitle>
        </CardHeader>
        <CardContent className="px-4 sm:px-6">
          <p className="rounded-lg border bg-muted/30 px-4 py-6 text-center text-sm text-muted-foreground">
            Chat AI dipakai oleh Kreatif, Marketing, dan Sales.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <ActiveCampaignChatPanel
      companyId={companyId}
      campaignId={campaignId}
      role={role}
      briefStatus={briefStatus}
      briefDirty={briefDirty}
      onAfterReply={onAfterReply}
      onSendingChange={onSendingChange}
    />
  );
}

function ActiveCampaignChatPanel({
  companyId,
  campaignId,
  role,
  briefStatus,
  briefDirty,
  onAfterReply,
  onSendingChange,
}: {
  companyId: string;
  campaignId: string;
  role: LiveRole;
  briefStatus: BriefStatus | null;
  briefDirty: boolean;
  onAfterReply: () => void;
  onSendingChange: (sending: boolean) => void;
}) {
  const inputId = useId();
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [optimisticText, setOptimisticText] = useState<string | null>(null);
  const [steps, setSteps] = useState<StreamStepItem[]>([]);
  const [sendError, setSendError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const messagesResource = useLiveResource<MessageResponse[]>(
    () => liveClient().listMessages(campaignId),
    [companyId, role, campaignId],
  );

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const messageCount = messagesResource.data?.length ?? 0;
  useEffect(() => {
    const box = scrollRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [messageCount, optimisticText, steps.length]);

  const briefEditableForKreatif =
    role !== "kreatif" || canEditBrief(role, briefStatus);
  const blockedByUnsavedBrief = role === "kreatif" && briefDirty;
  const blockedByStatus = role === "kreatif" && !briefEditableForKreatif;
  const sendDisabled = sending || blockedByUnsavedBrief || blockedByStatus;

  const messages = messagesResource.data ?? [];
  const lastAiMessage = [...messages]
    .reverse()
    .find((message) => message.dari === "ai");
  const quickReplies =
    !sending &&
    optimisticText === null &&
    lastAiMessage &&
    lastAiMessage.pilihan &&
    lastAiMessage.pilihan.length > 0
      ? lastAiMessage.pilihan
      : [];

  const sendText = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || sendDisabled) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setSendError(null);
    setSteps([]);
    setOptimisticText(trimmed);
    setDraft("");
    setSending(true);
    onSendingChange(true);

    try {
      await liveClient().sendMessage(
        campaignId,
        trimmed,
        (event) => {
          if (event.event === "langkah") {
            setSteps((prev) => [...prev, event.data]);
          }
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      try {
        const refreshed = await liveClient().listMessages(campaignId);
        if (!controller.signal.aborted) {
          messagesResource.setData(refreshed);
        }
      } catch {
        messagesResource.reload();
      }
      setOptimisticText(null);
      onAfterReply();
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }
      setOptimisticText(null);
      setDraft(trimmed);
      setSteps([]);
      setSendError(getErrorMessage(err));
      if (err instanceof LiveApiError && err.kode === "ALIRAN_TERPUTUS") {
        // The server may have finished and saved the reply after the connection dropped.
        messagesResource.reload();
        onAfterReply();
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setSending(false);
      onSendingChange(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendText(draft);
    }
  };

  return (
    <Card className="flex min-w-0 flex-col gap-4 py-5 lg:max-h-[calc(100svh-8rem)]">
      <CardHeader className="shrink-0 px-4 pb-0 sm:px-6">
        <CardTitle className="text-base font-semibold">Chat AI</CardTitle>
        <CardDescription className="text-xs">
          {role === "kreatif"
            ? "Balasan AI bisa memakan waktu hingga 2 menit dan dapat langsung memperbarui brief."
            : "Tanyakan kebutuhan campaign Anda kepada AI."}
        </CardDescription>
      </CardHeader>

      <CardContent className="flex min-h-0 flex-1 flex-col gap-4 px-4 sm:px-6">
        <div ref={scrollRef} className="min-h-48 flex-1 space-y-3 overflow-y-auto pr-1">
          {messagesResource.loading && !messagesResource.data ? (
            <LiveLoadingBlock rows={2} />
          ) : messagesResource.error ? (
            <LiveErrorState
              message={getErrorMessage(messagesResource.error)}
              onRetry={messagesResource.reload}
            />
          ) : messages.length === 0 && optimisticText === null ? (
            <Empty className="border py-8">
              <EmptyHeader>
                <EmptyTitle className="text-base">Belum ada pesan</EmptyTitle>
                <EmptyDescription>
                  {role === "kreatif"
                    ? "Ceritakan ide campaign Anda untuk membantu AI melengkapi brief."
                    : "Kirim pesan pertama untuk mulai berdiskusi dengan AI."}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="space-y-3">
              {messages.map((message) => {
                const isUser = message.dari === "pengguna";
                return (
                  <div
                    key={message.id}
                    className={cn(
                      "flex min-w-0 flex-col gap-1",
                      isUser ? "items-end" : "items-start",
                    )}
                  >
                    <span className="text-[11px] font-medium text-muted-foreground">
                      {isUser ? "Anda" : "AI"}
                    </span>
                    <div
                      className={cn(
                        "max-w-[90%] rounded-xl px-3.5 py-2.5 text-sm whitespace-pre-wrap break-words",
                        isUser
                          ? "bg-primary text-primary-foreground"
                          : "border bg-muted/40 text-foreground",
                      )}
                    >
                      {message.isi}
                    </div>
                  </div>
                );
              })}

              {optimisticText !== null && (
                <div className="flex min-w-0 flex-col items-end gap-1">
                  <span className="text-[11px] font-medium text-muted-foreground">
                    Anda
                  </span>
                  <div className="max-w-[90%] rounded-xl bg-primary px-3.5 py-2.5 text-sm whitespace-pre-wrap break-words text-primary-foreground">
                    {optimisticText}
                  </div>
                </div>
              )}
            </div>
          )}

          <StreamStepsPanel
            title={sending ? "AI sedang bekerja..." : "Langkah terakhir selesai"}
            steps={steps}
            running={sending}
          />
        </div>

        {quickReplies.length > 0 && (
          <div className="shrink-0 space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">
              Pilihan cepat
            </p>
            <div className="flex flex-wrap gap-2">
              {quickReplies.map((reply) => (
                <Button
                  key={reply}
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={sendDisabled}
                  onClick={() => void sendText(reply)}
                  className="h-auto max-w-full cursor-pointer py-1.5 text-left whitespace-normal break-words"
                >
                  {reply}
                </Button>
              ))}
            </div>
          </div>
        )}

        {sendError && (
          <Alert variant="destructive" className="shrink-0">
            <AlertDescription className="break-words">
              {sendError}
            </AlertDescription>
          </Alert>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendText(draft);
          }}
          className="shrink-0 space-y-2 border-t pt-3"
        >
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor={inputId}>Pesan untuk AI</Label>
            <span className="text-[11px] tabular-nums text-muted-foreground">
              {draft.length}/{MAX_MESSAGE_LENGTH}
            </span>
          </div>
          <Textarea
            id={inputId}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            maxLength={MAX_MESSAGE_LENGTH}
            placeholder="Tulis pesan... (Enter untuk kirim, Shift+Enter baris baru)"
            disabled={sendDisabled}
            className="min-h-20 bg-background"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 text-xs text-muted-foreground">
              {blockedByUnsavedBrief
                ? "Simpan perubahan brief dulu."
                : blockedByStatus
                  ? "Brief sedang tidak dapat diubah lewat chat pada status ini."
                  : sending
                    ? "Menunggu jawaban AI..."
                    : "Enter kirim · Shift+Enter baris baru"}
            </div>
            <Button
              type="submit"
              size="sm"
              disabled={sendDisabled || draft.trim() === ""}
              className="cursor-pointer"
            >
              {sending ? (
                <Spinner className="size-3.5" />
              ) : (
                <Send className="size-3.5" />
              )}
              Kirim
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
