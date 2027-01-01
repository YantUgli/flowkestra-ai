"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { api, ApiError, type CrmChatbotRow } from "@/lib/api";

export function ChatbotsTab({ workspaceId, canEdit }: { workspaceId: string; canEdit: boolean }) {
  const [bots, setBots] = useState<CrmChatbotRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [welcome, setWelcome] = useState("Halo! Ada yang bisa kami bantu hari ini?");
  const [waPhone, setWaPhone] = useState("");

  const reload = async () => {
    setBots(await api.crm.listChatbots(workspaceId));
  };

  useEffect(() => {
    let active = true;
    api.crm
      .listChatbots(workspaceId)
      .then((rows) => {
        if (active) setBots(rows);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "Gagal memuat chatbot.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await api.crm.createChatbot(workspaceId, {
        name: name.trim(),
        slug: slug.trim(),
        welcome_message: welcome.trim(),
        starter_prompts: ["Tanya harga paket", "Lacak pengiriman", "Ajukan refund"],
        whatsapp_handoff_phone: waPhone.trim() || undefined,
        lead_capture_enabled: true,
      });
      setName("");
      setSlug("");
      setWaPhone("");
      await reload();
      setNotice("Chatbot website berhasil dibuat dan siap diuji.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal membuat chatbot.");
    }
  };

  if (loading) return <p className="text-sm text-[var(--text-muted)]">Memuat chatbot website...</p>;

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="fk-alert fk-alert-error">{error}</p>}
      {notice && <p role="status" className="fk-alert fk-alert-success">{notice}</p>}

      {canEdit && (
        <form onSubmit={handleCreate} className="fk-panel space-y-3 p-5">
          <h2 className="text-base font-semibold">Buat Website AI Chatbot</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <input className="fk-input" placeholder="Nama Chatbot" value={name} onChange={(e) => setName(e.target.value)} required />
            <input className="fk-input" placeholder="Slug (tanya-kopi)" value={slug} onChange={(e) => setSlug(e.target.value)} required />
            <input className="fk-input" placeholder="WA Handoff (opsional)" value={waPhone} onChange={(e) => setWaPhone(e.target.value)} />
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input className="fk-input flex-1" placeholder="Pesan sambutan" value={welcome} onChange={(e) => setWelcome(e.target.value)} required />
            <button type="submit" className="fk-btn fk-btn-primary">Buat Chatbot</button>
          </div>
        </form>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        {bots.map((b) => (
          <div key={b.id} className="fk-panel flex flex-col justify-between gap-3 p-4">
            <div className="space-y-1">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold">{b.name}</h3>
                <span className="fk-badge text-xs">{b.session_count} sesi / {b.message_count} pesan</span>
              </div>
              <p className="font-mono text-xs text-[var(--text-subtle)]">/chat/{b.slug}</p>
              <p className="text-xs text-[var(--text-muted)]">{b.welcome_message}</p>
            </div>
            <Link href={`/chat/${b.slug}`} className="fk-btn fk-btn-secondary fk-btn-sm self-start">
              Buka Chatbot Publik
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}
