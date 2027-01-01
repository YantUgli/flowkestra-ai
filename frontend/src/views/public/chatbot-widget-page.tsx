import { useEffect, useMemo, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { AlertCircle, PauseCircle } from "lucide-react";
import { api } from "@/convex/_generated/api.js";
import { AnimatedBotAvatar } from "@/components/animated-bot-avatar.tsx";
import {
  ChatbotWidgetCard,
  type ChatbotMessageItem,
} from "@/components/chatbot-widget-card.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";

function getOrCreateVisitorToken(slug: string): string {
  const key = `omni_chatbot_session_${slug}`;
  try {
    const existing = window.sessionStorage.getItem(key);
    if (existing && existing.length >= 8) return existing;
    const generated = `vis_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(key, generated);
    return generated;
  } catch {
    return `vis_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export default function PublicChatbotWidgetPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();

  const isEmbed = searchParams.get("embed") === "1";
  const utmSource = searchParams.get("utm_source") ?? undefined;
  const utmMedium = searchParams.get("utm_medium") ?? undefined;
  const utmCampaign = searchParams.get("utm_campaign") ?? undefined;

  const sessionToken = useMemo(
    () => getOrCreateVisitorToken(slug || "default"),
    [slug],
  );

  const chatbot = useQuery(
    api.chatbots.getPublicChatbot,
    slug ? { slug } : "skip",
  );
  const existingSession = useQuery(
    api.chatbots.getPublicChatbotSession,
    slug ? { slug, sessionToken } : "skip",
  );

  const sendPublicMessage = useAction(api.chatbots.sendPublicChatbotMessage);
  const captureLead = useMutation(api.chatbots.capturePublicChatbotLead);

  const [open, setOpen] = useState(false);
  const [proactiveVisible, setProactiveVisible] = useState(false);
  const [teaserDismissed, setTeaserDismissed] = useState(false);
  const [localMessages, setLocalMessages] = useState<ChatbotMessageItem[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [isSubmittingLead, setIsSubmittingLead] = useState(false);
  const [leadCapturedLocal, setLeadCapturedLocal] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Transparent iframe background in embed mode
  useEffect(() => {
    if (!isEmbed) return;
    const prevHtmlBg = document.documentElement.style.background;
    const prevBodyBg = document.body.style.background;
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    return () => {
      document.documentElement.style.background = prevHtmlBg;
      document.body.style.background = prevBodyBg;
    };
  }, [isEmbed]);

  // Proactive greeting delay timer in embed mode
  useEffect(() => {
    if (!isEmbed || !chatbot || chatbot.status !== "active") return;
    const delay = chatbot.proactiveDelaySeconds ?? 3;
    if (delay < 0 || !chatbot.proactiveGreeting?.trim()) {
      return;
    }
    const timer = window.setTimeout(() => {
      setProactiveVisible(true);
    }, delay * 1000);
    return () => window.clearTimeout(timer);
  }, [isEmbed, chatbot]);

  // Resize parent iframe smoothly when opening, closing, or showing teaser
  useEffect(() => {
    if (!isEmbed || !slug) return;
    if (open) {
      window.parent.postMessage(
        {
          type: "omni-chatbot-toggle",
          slug,
          open: true,
          width: 396,
          height: 590,
        },
        "*",
      );
      return;
    }

    const showingTeaser =
      proactiveVisible &&
      !teaserDismissed &&
      Boolean(chatbot?.proactiveGreeting?.trim());

    window.parent.postMessage(
      {
        type: "omni-chatbot-toggle",
        slug,
        open: false,
        width: showingTeaser ? 316 : 88,
        height: showingTeaser ? 116 : 88,
      },
      "*",
    );
  }, [isEmbed, slug, open, proactiveVisible, teaserDismissed, chatbot]);

  const displayedMessages: ChatbotMessageItem[] = useMemo(() => {
    const serverMsgs = existingSession?.messages ?? [];
    if (localMessages.length === 0) return serverMsgs;
    // Match each optimistic local message only against server messages at/after its send time
    // (1-to-1 consumption so repeated short replies like "yes" or "thanks" stay visible immediately).
    const remainingServer = serverMsgs.map((m, idx) => ({
      idx,
      role: m.role,
      content: m.content,
      ts: m.createdAt ? Date.parse(m.createdAt) || 0 : 0,
      id: m.id,
      used: false,
    }));
    const pending: ChatbotMessageItem[] = [];
    for (const local of localMessages) {
      const localTs = local.createdAt ? Date.parse(local.createdAt) || 0 : 0;
      const matched = remainingServer.find(
        (s) =>
          !s.used &&
          (s.id === local.id ||
            (s.role === local.role &&
              s.content === local.content &&
              s.ts >= localTs - 10_000)),
      );
      if (matched) {
        matched.used = true;
      } else {
        pending.push(local);
      }
    }
    return [...serverMsgs, ...pending];
  }, [existingSession?.messages, localMessages]);

  const handleSendMessage = async (text: string) => {
    if (!slug || !chatbot || chatbot.status !== "active" || isSending) return;
    setErrorMsg(null);
    const optimisticUser: ChatbotMessageItem = {
      id: `local_u_${Date.now()}`,
      role: "user",
      content: text,
      createdAt: new Date().toISOString(),
    };
    setLocalMessages((prev) => [...prev, optimisticUser]);
    setIsSending(true);
    try {
      const res = await sendPublicMessage({
        slug,
        sessionToken,
        message: text,
        utmSource,
        utmMedium,
        utmCampaign,
      });
      setLocalMessages((prev) => [
        ...prev,
        {
          id: res.messageId,
          role: "assistant",
          content: res.reply,
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setErrorMsg(
        getErrorMessage(err, "Unable to send your message right now. Please try again."),
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleCaptureLead = async (lead: {
    name: string;
    email?: string;
    phone?: string;
  }): Promise<boolean> => {
    if (!slug || isSubmittingLead) return false;
    setIsSubmittingLead(true);
    setErrorMsg(null);
    try {
      await captureLead({
        slug,
        sessionToken,
        name: lead.name,
        email: lead.email,
        phone: lead.phone,
        utmSource,
        utmMedium,
        utmCampaign,
      });
      setLeadCapturedLocal(true);
      return true;
    } catch (err) {
      setErrorMsg(getErrorMessage(err, "Could not save contact details."));
      return false;
    } finally {
      setIsSubmittingLead(false);
    }
  };

  if (isEmbed) {
    if (!slug || chatbot === undefined) return null;
    if (chatbot === null || chatbot.status !== "active") {
      return null;
    }
    const isLeft = chatbot.design.position === "bottom_left";

    return (
      <div
        className={cn(
          "flex min-h-screen w-full flex-col justify-end bg-transparent p-3",
          isLeft ? "items-start" : "items-end",
        )}
      >
        <ChatbotWidgetCard
          config={chatbot}
          mode="floating"
          open={open}
          onOpenChange={setOpen}
          showProactiveTeaser={proactiveVisible && !teaserDismissed}
          onDismissTeaser={() => setTeaserDismissed(true)}
          messages={displayedMessages}
          isSending={isSending}
          errorMsg={errorMsg}
          onSendMessage={handleSendMessage}
          hasLeadCaptured={Boolean(
            leadCapturedLocal || existingSession?.hasLeadCaptured,
          )}
          isSubmittingLead={isSubmittingLead}
          onCaptureLead={handleCaptureLead}
        />
      </div>
    );
  }

  // Standalone Shareable AI Chat Page (/chat/:slug)
  if (chatbot === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <Spinner className="size-6 text-primary" />
      </div>
    );
  }

  if (chatbot === null) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <Card className="w-full max-w-md text-center">
          <CardHeader>
            <div className="mx-auto mb-2 flex size-11 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <AlertCircle className="size-5" />
            </div>
            <CardTitle className="text-lg">Chatbot Not Found</CardTitle>
            <CardDescription>
              This AI chat link is inactive or no longer exists.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <Link to="/">Back to Home</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (chatbot.status !== "active") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <Card className="w-full max-w-md text-center">
          <CardHeader>
            <div className="mx-auto mb-2 flex size-11 items-center justify-center rounded-full bg-amber-500/10 text-amber-500">
              <PauseCircle className="size-5" />
            </div>
            <CardTitle className="text-lg">{chatbot.name}</CardTitle>
            <CardDescription>
              This AI assistant is currently paused. Please check back later.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-background via-muted/20 to-background p-4">
      <div className="mb-4 flex items-center gap-2 text-xs text-muted-foreground">
        <AnimatedBotAvatar
          character={chatbot.design.avatarCharacter}
          mood="greeting"
          accentColor={chatbot.design.accentColor}
          animate={chatbot.design.animateAvatar}
          avatarUrl={chatbot.avatarUrl}
          size={28}
        />
        <span>
          Chatting with <strong className="text-foreground">{chatbot.agentName}</strong>
        </span>
      </div>

      <ChatbotWidgetCard
        config={chatbot}
        mode="inline"
        open
        messages={displayedMessages}
        isSending={isSending}
        errorMsg={errorMsg}
        onSendMessage={handleSendMessage}
        hasLeadCaptured={Boolean(
          leadCapturedLocal || existingSession?.hasLeadCaptured,
        )}
        isSubmittingLead={isSubmittingLead}
        onCaptureLead={handleCaptureLead}
        className="w-full max-w-[440px] shadow-xl"
      />
    </div>
  );
}
