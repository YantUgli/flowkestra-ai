import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Bot,
  Check,
  ChevronDown,
  Code2,
  Copy,
  ExternalLink,
  LayoutTemplate,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { AnimatedBotAvatar } from "@/components/animated-bot-avatar.tsx";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { cn } from "@/lib/utils.ts";
import {
  CHATBOT_STARTER_TEMPLATES,
  type ChatbotItem,
  type ChatbotStarterTemplate,
  type StudioTab,
} from "./chatbot-types.ts";

type StatusFilter = "all" | "active" | "paused";

const GIA_USE_CASES: readonly {
  label: string;
  prompt: string;
}[] = [
  {
    label: "Sales Assistant (answers pricing & saves leads)",
    prompt:
      "Help me step by step build a Sales Assistant website chatbot that answers pricing and package questions, saves interested leads straight into my CRM, and offers a warm greeting bubble. Draft it live in the editor first (unsaved), then guide me through any missing details, picking a look and avatar, and saving or embedding it on my site.",
  },
  {
    label: "FAQ Helper (instant 24/7 answers)",
    prompt:
      "Help me step by step build an FAQ Helper website chatbot that gives instant 24/7 answers about our hours, shipping, returns, and policies. Draft it live in the editor first (unsaved), then walk me through any missing details, matching the look and avatar to my brand, and saving or embedding it on my site.",
  },
  {
    label: "Support & Booking (with WhatsApp handoff)",
    prompt:
      "Help me step by step build a Support & Booking website chatbot that helps visitors with bookings or common issues, saves their details to my CRM, and hands them off to WhatsApp when they want a human. Draft it live in the editor first (unsaved), then guide me through missing details, look and avatar, and saving or embedding it on my site.",
  },
] as const;

function formatProactiveDelay(delaySeconds: number | undefined): string {
  const value = delaySeconds ?? 3;
  if (value < 0) return "Off";
  if (value === 0) return "Shows instantly";
  return `Shows after ${value}s`;
}

export function ChatbotsHomeView({
  chatbots,
  origin,
  onOpenCreateStudio,
  onLaunchStarterTemplate,
  onOpenEditStudio,
  onCopyLink,
  onDeleteChatbot,
  onStartGiaGuided,
}: {
  chatbots: ChatbotItem[] | undefined;
  origin: string;
  onOpenCreateStudio: (initialTab?: StudioTab) => void;
  onLaunchStarterTemplate: (template: ChatbotStarterTemplate) => void;
  onOpenEditStudio: (bot: ChatbotItem, initialTab?: StudioTab) => void;
  onCopyLink: (url: string) => void;
  onDeleteChatbot: (chatbotId: Id<"crmChatbotWidgets">) => Promise<void>;
  onStartGiaGuided?: (prompt: string) => void;
}) {
  const [selectedBotId, setSelectedBotId] =
    useState<Id<"crmChatbotWidgets"> | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [giaPrompt, setGiaPrompt] = useState("");
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  const asideRef = useRef<HTMLElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const selectedBot = useMemo(() => {
    if (!selectedBotId || !chatbots) return null;
    return chatbots.find((bot) => bot._id === selectedBotId) ?? null;
  }, [chatbots, selectedBotId]);

  // Reset right-pane scroll position whenever the view or selected bot changes.
  const activeViewKey = selectedBot?._id ?? "overview";
  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [activeViewKey]);

  const stats = useMemo(() => {
    const items = chatbots ?? [];
    let activeCount = 0;
    let totalChats = 0;
    let topBot: ChatbotItem | null = null;

    for (const bot of items) {
      if (bot.status === "active") activeCount += 1;
      const chats = bot.sessionCount ?? 0;
      totalChats += chats;
      if (!topBot || chats > (topBot.sessionCount ?? 0)) {
        topBot = bot;
      }
    }

    return {
      total: items.length,
      activeCount,
      totalChats,
      topBot,
    };
  }, [chatbots]);

  const filteredChatbots = useMemo(() => {
    if (!chatbots) return [];
    const q = searchQuery.trim().toLowerCase();
    return chatbots.filter((bot) => {
      if (statusFilter !== "all" && bot.status !== statusFilter) return false;
      if (!q) return true;
      return (
        bot.name.toLowerCase().includes(q) ||
        bot.slug.toLowerCase().includes(q) ||
        bot.agentName.toLowerCase().includes(q)
      );
    });
  }, [chatbots, statusFilter, searchQuery]);

  const handleToggleSearch = () => {
    if (searchOpen) {
      setSearchQuery("");
      setSearchOpen(false);
    } else {
      setSearchOpen(true);
      window.requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  };

  const triggerGiaGuided = (prompt: string) => {
    if (onStartGiaGuided) {
      onStartGiaGuided(prompt);
    } else {
      onOpenCreateStudio("setup");
    }
  };

  const submitGiaPrompt = () => {
    const clean = giaPrompt.trim();
    if (!clean) return;
    triggerGiaGuided(
      `Help me step by step build a website AI chatbot for this goal: ${clean}. Draft it live in the editor first (unsaved), then guide me through any missing details, picking a look and avatar, and saving or embedding it on my site.`,
    );
    setGiaPrompt("");
  };

  const handleGiaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitGiaPrompt();
  };

  const handleCopyBotLink = (slug: string) => {
    onCopyLink(`${origin}/chat/${slug}`);
    setCopiedSlug(slug);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedSlug(null);
      copyTimerRef.current = null;
    }, 1600);
  };

  const handleDelete = async (chatbotId: Id<"crmChatbotWidgets">) => {
    await onDeleteChatbot(chatbotId);
    setSelectedBotId((prev) => (prev === chatbotId ? null : prev));
  };

  const handleExpandTemplates = () => {
    setTemplatesOpen(true);
    if (asideRef.current) {
      asideRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <div className="@container flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden @[480px]:flex-row">
      {/* LEFT RAIL — Calm Shaded Navigation, Starter Templates & Saved Chatbots */}
      <aside
        ref={asideRef}
        aria-label="Chatbots navigation"
        className="flex max-h-72 shrink-0 flex-col gap-3 overflow-y-auto border-b border-border/70 bg-muted/25 p-3 @[480px]:max-h-none @[480px]:w-[308px] @[480px]:border-r @[480px]:border-b-0 @[680px]:w-[336px] @[880px]:w-[352px]"
      >
        {/* Top Cards: Chatbot Overview + Collapsible Starter Templates */}
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => setSelectedBotId(null)}
            className={cn(
              "flex w-full min-w-0 cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              !selectedBot
                ? "border-border/80 bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                : "border-border/40 bg-card/50 text-foreground/90 hover:bg-foreground/5",
            )}
          >
            <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-primary">
              <Bot className="size-3.5" />
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="truncate text-xs font-semibold text-foreground">
                Chatbot Overview
              </div>
              <p className="truncate text-[11px] text-muted-foreground">
                Create with GIA &amp; stats
              </p>
            </div>
          </button>
        </div>

        {/* Collapsible Starter Templates Accordion (collapsed by default) */}
        <div className="space-y-1.5 border-t border-border/60 pt-2.5">
          <div className="overflow-hidden rounded-xl border border-border/40 bg-card/50">
            <button
              type="button"
              aria-expanded={templatesOpen}
              onClick={() => setTemplatesOpen((prev) => !prev)}
              className="flex w-full min-w-0 cursor-pointer items-center gap-2.5 p-2.5 text-left transition-colors hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-primary">
                <LayoutTemplate className="size-3.5" />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="truncate text-xs font-semibold text-foreground">
                  Starter Templates
                </div>
                <p className="truncate text-[11px] text-muted-foreground">
                  {CHATBOT_STARTER_TEMPLATES.length} quick bot presets
                </p>
              </div>
              <ChevronDown
                className={cn(
                  "size-4 shrink-0 text-muted-foreground transition-transform duration-150",
                  templatesOpen && "rotate-180 text-foreground",
                )}
              />
            </button>

            {templatesOpen && (
              <div className="space-y-1 border-t border-border/50 p-1.5">
                {CHATBOT_STARTER_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onLaunchStarterTemplate(tpl)}
                    className="flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-lg p-2 text-left transition-colors hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <AnimatedBotAvatar
                      character={tpl.avatarCharacter}
                      accentColor={tpl.accentColor}
                      animate={false}
                      size={30}
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="truncate text-xs font-medium text-foreground">
                        {tpl.title}
                      </div>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {tpl.summary}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Your Chatbots List */}
        <div className="space-y-2 border-t border-border/60 pt-2.5">
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-[11px] font-semibold text-muted-foreground">
                Your Chatbots
              </span>
              <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground tabular-nums">
                {chatbots === undefined ? "…" : stats.total}
              </span>
            </div>
            <button
              type="button"
              onClick={handleToggleSearch}
              aria-label={searchOpen ? "Close search" : "Search chatbots"}
              title={searchOpen ? "Close search" : "Search chatbots"}
              className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
            >
              {searchOpen ? (
                <X className="size-3.5" />
              ) : (
                <Search className="size-3.5" />
              )}
            </button>
          </div>

          {searchOpen && (
            <Input
              ref={searchInputRef}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Find chatbot…"
              aria-label="Search chatbots"
              className="h-7 rounded-lg bg-background text-xs"
            />
          )}

          {/* Compact 3-button filter strip */}
          <div
            role="tablist"
            aria-label="Filter chatbots by status"
            className="flex items-center gap-1 px-0.5"
          >
            {(
              [
                { key: "all", label: "All" },
                { key: "active", label: "Active" },
                { key: "paused", label: "Paused" },
              ] as const
            ).map((item) => {
              const active = statusFilter === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusFilter(item.key)}
                  className={cn(
                    "h-6 flex-1 cursor-pointer rounded-md px-1 text-[11px] transition-colors",
                    active
                      ? "bg-card font-semibold text-foreground shadow-[inset_0_0_0_1px_var(--border)]"
                      : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {chatbots === undefined ? (
            <div className="space-y-1.5 pt-1">
              <Skeleton className="h-12 w-full rounded-xl" />
              <Skeleton className="h-12 w-full rounded-xl" />
              <Skeleton className="h-12 w-full rounded-xl" />
            </div>
          ) : filteredChatbots.length === 0 ? (
            <p className="px-2 py-4 text-center text-[11px] text-muted-foreground">
              {chatbots.length === 0 ? "No chatbots yet." : "No chatbots match."}
            </p>
          ) : (
            <div className="space-y-1.5">
              {filteredChatbots.map((bot) => {
                const isActive = bot.status === "active";
                const isSelected = selectedBot?._id === bot._id;
                const chats = bot.sessionCount ?? 0;

                return (
                  <div
                    key={bot._id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedBotId(bot._id)}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedBotId(bot._id);
                      }
                    }}
                    className={cn(
                      "group flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      isSelected
                        ? "border-border/80 bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                        : "border-border/40 bg-card/50 hover:bg-foreground/5",
                    )}
                  >
                    <AnimatedBotAvatar
                      character={bot.design.avatarCharacter}
                      accentColor={bot.design.accentColor}
                      animate={false}
                      avatarUrl={bot.avatarUrl}
                      size={30}
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-xs font-semibold text-foreground">
                          {bot.name}
                        </span>
                        <span
                          title={isActive ? "Active" : "Paused"}
                          className={cn(
                            "size-1.5 shrink-0 rounded-full",
                            isActive
                              ? "bg-emerald-500"
                              : "bg-muted-foreground/45",
                          )}
                        >
                          <span className="sr-only">
                            {isActive ? "Active" : "Paused"}
                          </span>
                        </span>
                      </div>
                      <p className="truncate text-[11px] whitespace-nowrap text-muted-foreground tabular-nums">
                        {chats} {chats === 1 ? "chat" : "chats"} · /chat/
                        {bot.slug}
                      </p>
                    </div>
                    <div
                      className="shrink-0 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <ConfirmDeleteButton
                        itemName={bot.name}
                        itemType="AI chatbot"
                        title={`Delete "${bot.name}"?`}
                        description={`This deletes /chat/${bot.slug}. Existing CRM contacts are preserved.`}
                        onConfirm={() => handleDelete(bot._id)}
                        variant="ghost"
                        size="icon"
                        className="size-6 cursor-pointer text-muted-foreground hover:text-destructive"
                        ariaLabel={`Delete ${bot.name}`}
                      >
                        <Trash2 className="size-3" />
                      </ConfirmDeleteButton>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>

      {/* RIGHT MAIN PANE — Overview or Preview-First Chatbot Card */}
      <main
        ref={mainRef}
        className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto bg-background p-5 md:p-7"
      >
        {selectedBot ? (
          (() => {
            const isActive = selectedBot.status === "active";
            const isCopied = copiedSlug === selectedBot.slug;
            const fullUrl = `${origin}/chat/${selectedBot.slug}`;
            const proactiveText = selectedBot.proactiveGreeting?.trim();
            const handoffPhone = selectedBot.whatsappHandoffPhone?.trim();

            return (
              <div className="mx-auto max-w-2xl space-y-6">
                {/* Preview Header */}
                <div className="flex items-start justify-between gap-3 border-b border-border/60 pb-4">
                  <div className="flex min-w-0 flex-1 items-start gap-3.5">
                    <AnimatedBotAvatar
                      character={selectedBot.design.avatarCharacter}
                      accentColor={selectedBot.design.accentColor}
                      animate={selectedBot.design.animateAvatar}
                      avatarUrl={selectedBot.avatarUrl}
                      size={46}
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <h1 className="line-clamp-2 font-serif text-xl font-semibold tracking-tight text-foreground">
                        {selectedBot.name}
                      </h1>
                      <div className="flex min-w-0 flex-nowrap items-center gap-1 text-xs text-muted-foreground">
                        <span className="min-w-0 truncate font-mono whitespace-nowrap">
                          /chat/{selectedBot.slug}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyBotLink(selectedBot.slug)}
                          title="Copy public chatbot link"
                          aria-label={`Copy link for ${selectedBot.name}`}
                          className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
                        >
                          {isCopied ? (
                            <Check className="size-3 text-emerald-500" />
                          ) : (
                            <Copy className="size-3" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border/70 bg-card/60 px-3 text-xs whitespace-nowrap">
                      <span
                        className={cn(
                          "size-2 rounded-full",
                          isActive
                            ? "bg-emerald-500"
                            : "bg-muted-foreground/45",
                        )}
                      />
                      <span>{isActive ? "Active" : "Paused"}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenEditStudio(selectedBot, "setup")}
                      title="Open chatbot editor"
                      aria-label={`Edit ${selectedBot.name}`}
                      className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-primary/50 bg-primary/10 px-3 text-xs font-medium whitespace-nowrap text-primary transition-colors hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <span>Edit</span>
                      <ArrowUpRight className="size-3.5" />
                    </button>
                  </div>
                </div>

                {/* 3 Stat Cards */}
                <div className="@container">
                  <div className="grid grid-cols-1 gap-2.5 @[420px]:grid-cols-3">
                    <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                      <div className="text-xl font-semibold text-foreground tabular-nums">
                        {selectedBot.sessionCount ?? 0}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Total chats
                      </div>
                    </div>
                    <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                      <div className="text-xl font-semibold text-foreground tabular-nums">
                        {selectedBot.leadCount ?? 0}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Leads saved
                      </div>
                    </div>
                    <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                      <div className="line-clamp-2 min-h-[1.75rem] text-sm font-semibold leading-snug text-foreground">
                        {selectedBot.agentName}
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        Assigned agent
                      </div>
                    </div>
                  </div>
                </div>

                {/* Two Calm Preview Cards */}
                <div className="@container">
                  <div className="grid gap-4 @[680px]:grid-cols-2">
                    {/* Share Link & Embed Card */}
                    <section className="flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-border/70 bg-card/50 p-4">
                      <div className="space-y-2.5">
                        <h2 className="text-sm font-semibold text-foreground">
                          Share Link &amp; Embed
                        </h2>
                        <div className="rounded-lg border border-border/60 bg-background/80 px-3 py-2 font-mono text-[11px] leading-relaxed break-all text-foreground select-all">
                          {fullUrl}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleCopyBotLink(selectedBot.slug)}
                            className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/70 text-xs font-medium text-foreground hover:bg-accent"
                          >
                            {isCopied ? (
                              <Check className="size-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="size-3.5 text-primary" />
                            )}
                            <span>{isCopied ? "Copied" : "Copy Link"}</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            asChild
                            className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/70 text-xs font-medium text-foreground hover:bg-accent"
                          >
                            <a
                              href={fullUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <ExternalLink className="size-3.5 text-primary" />
                              <span>Open</span>
                            </a>
                          </Button>
                        </div>
                      </div>
                      <p className="text-[11px] leading-relaxed text-muted-foreground">
                        Paste the embed snippet on WordPress, Shopify, Webflow,
                        or any HTML site.
                      </p>
                    </section>

                    {/* Greeting & Starters Card */}
                    <section className="flex min-w-0 flex-col gap-3 rounded-xl border border-border/70 bg-card/50 p-4">
                      <h2 className="text-sm font-semibold text-foreground">
                        Greeting &amp; Starters
                      </h2>

                      <div className="rounded-xl rounded-tl-sm border border-border/60 bg-background/80 px-3 py-2.5 text-xs leading-relaxed text-foreground [overflow-wrap:anywhere]">
                        {selectedBot.welcomeMessage}
                      </div>

                      {proactiveText && (
                        <p className="text-[11px] leading-snug text-muted-foreground [overflow-wrap:anywhere]">
                          Pop-up teaser: &ldquo;{proactiveText}&rdquo; ·{" "}
                          {formatProactiveDelay(
                            selectedBot.proactiveDelaySeconds,
                          )}
                        </p>
                      )}

                      {selectedBot.starterPrompts &&
                        selectedBot.starterPrompts.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {selectedBot.starterPrompts.map((prompt) => (
                              <span
                                key={prompt}
                                className="rounded-full border border-border/70 bg-background/70 px-2.5 py-1 text-[11px] leading-snug text-foreground/85 [overflow-wrap:anywhere]"
                              >
                                {prompt}
                              </span>
                            ))}
                          </div>
                        )}

                      <div className="mt-auto space-y-1 border-t border-border/50 pt-2.5 text-[11px] text-muted-foreground">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={cn(
                              "size-1.5 shrink-0 rounded-full",
                              selectedBot.leadCaptureEnabled
                                ? "bg-emerald-500"
                                : "bg-muted-foreground/45",
                            )}
                          />
                          <span>
                            Lead capture:{" "}
                            {selectedBot.leadCaptureEnabled
                              ? "On — saves visitors to your CRM"
                              : "Off"}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={cn(
                              "size-1.5 shrink-0 rounded-full",
                              handoffPhone
                                ? "bg-emerald-500"
                                : "bg-muted-foreground/45",
                            )}
                          />
                          <span className="truncate">
                            WhatsApp handoff: {handoffPhone || "Not set"}
                          </span>
                        </div>
                      </div>
                    </section>
                  </div>
                </div>

                {/* Quick Footer Action Buttons */}
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onOpenEditStudio(selectedBot, "install")}
                    className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/60 text-xs font-medium text-foreground hover:bg-accent"
                  >
                    <Code2 className="size-3.5 text-primary" />
                    <span>Embed Code &amp; Chats</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    asChild
                    className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/60 text-xs font-medium text-foreground hover:bg-accent"
                  >
                    <a
                      href={fullUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <ExternalLink className="size-3.5 text-primary" />
                      <span>Test Live ↗</span>
                    </a>
                  </Button>
                </div>
              </div>
            );
          })()
        ) : (
          /* OVERVIEW (Default) */
          <div className="mx-auto max-w-2xl space-y-6">
            {/* Calm Friendly Intro */}
            <div className="space-y-4 border-b border-border/60 pb-5">
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/60 text-primary">
                  <Bot className="size-5" />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <h1 className="font-serif text-xl font-semibold tracking-tight text-foreground">
                    AI Chatbots
                  </h1>
                  <p className="text-xs text-muted-foreground">
                    Answer visitors 24/7 and turn chats into warm CRM leads.
                  </p>
                </div>
              </div>

              <div className="space-y-2 text-xs leading-relaxed text-muted-foreground">
                <p>
                  Add an animated 24/7 AI assistant to your website powered by
                  any agent in your team roster — answer questions automatically
                  from a corner chat bubble or direct link, save leads straight
                  into your CRM, and hand off to WhatsApp when visitors want a
                  human.
                </p>
                <p>
                  GIA guides you step by step from idea to live website embed
                  code — drafting your greeting, starter questions, and look
                  before anything goes live.
                </p>
              </div>
            </div>

            {/* GIA Front-and-Center Launcher Card */}
            <section
              aria-label="Build a website assistant with GIA"
              className="space-y-3.5 rounded-2xl border border-border/70 bg-card/40 p-4 sm:p-5"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <Sparkles className="size-3.5 text-primary" />
                <span>Tell GIA what website assistant you want</span>
              </div>

              <form onSubmit={handleGiaSubmit} className="space-y-2.5">
                <textarea
                  rows={3}
                  value={giaPrompt}
                  onChange={(e) => setGiaPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      submitGiaPrompt();
                    }
                  }}
                  placeholder="e.g. Clinic assistant for prices, leads & WhatsApp booking…"
                  aria-label="Describe the website assistant you want GIA to build"
                  className="min-h-[78px] w-full resize-none rounded-xl border border-border/70 bg-background px-3 py-2 text-xs leading-relaxed text-foreground placeholder:text-muted-foreground focus:border-primary/60 focus:ring-1 focus:ring-primary/20 focus:outline-none"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] leading-snug text-muted-foreground">
                    GIA drafts it live in the editor first and walks you through
                    each step before saving.
                  </p>
                  <Button
                    type="submit"
                    size="sm"
                    variant="outline"
                    disabled={giaPrompt.trim().length === 0}
                    className="h-8 shrink-0 cursor-pointer gap-1.5 rounded-xl border-border/80 bg-card/80 px-3.5 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-45"
                  >
                    <Sparkles className="size-3.5 text-primary" />
                    <span>Build with GIA</span>
                  </Button>
                </div>
              </form>

              <div className="space-y-2 border-t border-border/50 pt-3">
                <div className="text-[11px] font-medium text-muted-foreground">
                  Quick ideas to start with GIA
                </div>
                <ul className="space-y-2">
                  {GIA_USE_CASES.map((useCase) => (
                    <li
                      key={useCase.label}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/50 bg-background/60 px-3 py-2"
                    >
                      <span className="min-w-0 flex-1 text-xs leading-snug text-foreground/90">
                        {useCase.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => triggerGiaGuided(useCase.prompt)}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-border/70 bg-card/80 px-2.5 py-1 text-[11px] font-medium whitespace-nowrap text-foreground transition-colors hover:border-primary/40 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        <Plus className="size-3 text-primary" />
                        <span>Try with GIA</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            {/* 3-Stat Pulse Cards */}
            <div className="@container">
              <div className="grid grid-cols-1 gap-3 @[420px]:grid-cols-3">
                <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                  <div className="text-xl font-semibold text-foreground tabular-nums">
                    {chatbots === undefined ? (
                      <Skeleton className="h-7 w-10" />
                    ) : (
                      stats.activeCount
                    )}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Active bots
                  </div>
                </div>
                <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                  <div className="text-xl font-semibold text-foreground tabular-nums">
                    {chatbots === undefined ? (
                      <Skeleton className="h-7 w-10" />
                    ) : (
                      stats.totalChats
                    )}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Total chats
                  </div>
                </div>
                <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                  {chatbots === undefined ? (
                    <Skeleton className="h-7 w-24" />
                  ) : (
                    <div className="line-clamp-2 min-h-[1.75rem] text-[13px] font-semibold leading-snug text-foreground">
                      {stats.topBot ? stats.topBot.name : "—"}
                    </div>
                  )}
                  <div className="mt-0.5 truncate text-[11px] text-muted-foreground tabular-nums">
                    {stats.topBot
                      ? `Top chatbot · ${stats.topBot.sessionCount ?? 0} ${(stats.topBot.sessionCount ?? 0) === 1 ? "chat" : "chats"}`
                      : "Top chatbot"}
                  </div>
                </div>
              </div>
            </div>

            {/* Quiet Action Buttons Below Stats */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleExpandTemplates}
                className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/60 text-xs font-medium text-foreground hover:bg-accent"
              >
                <LayoutTemplate className="size-3.5 text-primary" />
                <span>Starter Templates</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onOpenCreateStudio("setup")}
                className="h-8 cursor-pointer gap-1.5 border-border/80 bg-card/60 text-xs font-medium text-foreground hover:bg-accent"
              >
                <Plus className="size-3.5" />
                <span>Blank Chatbot</span>
              </Button>
            </div>
          </div>
        )}
      </main>
      </div>
    </div>
  );
}
