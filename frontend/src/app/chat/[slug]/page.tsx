"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { api, ApiError, type PublicChatbotView } from "@/lib/api";
import { BrandMark } from "@/components/Icons";

interface ChatBubble {
  id: string;
  role: "user" | "assistant";
  content: string;
}

function getOrCreateSessionToken(slug: string): string {
  const key = `fk_chat_sess_${slug}`;
  if (typeof window === "undefined") return "sess_default_token";
  try {
    const existing = window.localStorage.getItem(key);
    if (existing && existing.length >= 8) return existing;
    const created = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(key, created);
    return created;
  } catch {
    return `sess_${Date.now()}_fallback`;
  }
}

export default function PublicChatbotPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug || "";

  const [bot, setBot] = useState<PublicChatbotView | null>(null);
  const [messages, setMessages] = useState<ChatBubble[]>([]);
  const [input, setInput] = useState("");
  const [ticketBanner, setTicketBanner] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    api.publicViews
      .getChatbot(slug)
      .then((data) => {
        if (!active) return;
        setBot(data);
        setMessages([{ id: "welcome", role: "assistant", content: data.welcome_message }]);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "Chatbot tidak tersedia.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const sendMessage = async (text: string) => {
    const clean = text.trim();
    if (!clean || busy) return;
    setBusy(true);
    setError(null);
    setInput("");
    setMessages((prev) => [...prev, { id: `u_${Date.now()}`, role: "user", content: clean }]);
    try {
      const token = getOrCreateSessionToken(slug);
      const res = await api.publicViews.sendChatbotMessage(slug, {
        session_token: token,
        message: clean,
      });
      setMessages((prev) => [
        ...prev,
        { id: `a_${Date.now()}`, role: "assistant", content: res.reply },
      ]);
      if (res.ticket_created && res.ticket_number) {
        setTicketBanner(
          res.escalated_to_human
            ? `Tiket ${res.ticket_number} dibuat dan dieskalasi ke tim manusia.`
            : `Tiket ${res.ticket_number} dibuat untuk tindak lanjut.`,
        );
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal mengirim pesan.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text)]">
      <header className="flex h-14 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-8">
        <Link href="/" className="flex items-center gap-2">
          <BrandMark className="h-6 w-6" />
          <span className="font-[family-name:var(--font-display)] text-sm font-semibold">
            {bot?.name || "Flowkestra Chat"}
          </span>
        </Link>
        <span className="fk-badge font-mono text-[11px]">/chat/{slug}</span>
      </header>

      <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-6 sm:px-6">
        {loading && <p className="text-sm text-[var(--text-muted)]">Memuat chatbot...</p>}

        {!loading && !bot && (
          <section className="fk-panel p-6 text-center">
            <h1 className="text-xl font-bold">Chatbot Tidak Tersedia</h1>
            <p className="mt-1 text-sm text-[var(--text-muted)]">{error}</p>
          </section>
        )}

        {!loading && bot && (
          <>
            {ticketBanner && (
              <p role="status" className="fk-alert fk-alert-warning font-medium">
                {ticketBanner}
              </p>
            )}
            {error && <p role="alert" className="fk-alert fk-alert-error">{error}</p>}

            <section className="fk-panel flex min-h-[380px] flex-col justify-between p-4">
              <div className="space-y-3 overflow-y-auto pb-4">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <p
                      className={`max-w-[82%] rounded-[var(--radius-control)] px-3.5 py-2.5 text-sm leading-relaxed ${
                        m.role === "user"
                          ? "bg-[var(--accent)] text-white"
                          : "border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text)]"
                      }`}
                    >
                      {m.content}
                    </p>
                  </div>
                ))}
              </div>

              <div className="space-y-3 border-t border-[var(--border)] pt-3">
                {bot.starter_prompts.length > 0 && messages.length <= 1 && (
                  <div className="flex flex-wrap gap-2">
                    {bot.starter_prompts.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendMessage(prompt)}
                        className="fk-btn fk-btn-secondary fk-btn-sm text-xs"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void sendMessage(input);
                  }}
                  className="flex gap-2"
                >
                  <input
                    aria-label="Tulis pesan ke chatbot"
                    className="fk-input flex-1 text-sm"
                    placeholder="Tulis pertanyaan atau kendala pesanan..."
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                  />
                  <button type="submit" disabled={busy} className="fk-btn fk-btn-primary">
                    {busy ? "Kirim..." : "Kirim"}
                  </button>
                </form>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
