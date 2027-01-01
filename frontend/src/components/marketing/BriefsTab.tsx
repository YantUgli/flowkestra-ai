"use client";

import React, { useEffect, useState } from "react";
import { api, ApiError, type MarketingBriefRow, type MarketingCatalog } from "@/lib/api";

export function BriefsTab({
  workspaceId,
  canEdit,
  catalog,
}: {
  workspaceId: string;
  canEdit: boolean;
  catalog: MarketingCatalog | null;
}) {
  const [briefs, setBriefs] = useState<MarketingBriefRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [briefType, setBriefType] = useState("landing_page");
  const [goalPrompt, setGoalPrompt] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    api.marketing
      .listBriefs(workspaceId)
      .then((rows) => {
        if (active) setBriefs(rows);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "Gagal memuat daftar brief.");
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
    if (!title.trim()) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const created = await api.marketing.createBrief(workspaceId, {
        brief_type: briefType,
        title: title.trim(),
        goal_prompt: goalPrompt.trim(),
      });
      setBriefs((prev) => [created, ...prev]);
      setTitle("");
      setGoalPrompt("");
      setNotice(
        created.context_sources.length > 0
          ? `Brief dibuat dengan auto-prefill dari: ${created.context_sources.join(", ")}.`
          : `Brief "${created.title}" dibuat.`,
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal membuat brief.");
    } finally {
      setSaving(false);
    }
  };

  const handleStatus = async (id: string, status: "draft" | "ready_for_creative" | "sent") => {
    try {
      const updated = await api.marketing.updateBriefStatus(id, status);
      setBriefs((prev) => prev.map((b) => (b.id === id ? updated : b)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal memperbarui status brief.");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.marketing.deleteBrief(id);
      setBriefs((prev) => prev.filter((b) => b.id !== id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menghapus brief.");
    }
  };

  const briefTypes = catalog?.brief_templates ?? [
    { slug: "landing_page", briefType: "landing_page", title: "Landing Page", summary: "" },
    { slug: "campaign_broadcast", briefType: "campaign_broadcast", title: "Campaign / Broadcast", summary: "" },
  ];

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="fk-alert fk-alert-error">{error}</p>}
      {notice && <p className="fk-alert fk-alert-success">{notice}</p>}

      <section className="fk-panel space-y-4 p-5">
        <div>
          <h2 className="text-lg font-semibold">Buat Brief Baru</h2>
          <p className="text-sm text-[var(--text-muted)]">
            Kartu yang cocok otomatis mengambil isian dari Foundations workspace Anda.
          </p>
        </div>
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="grid gap-3 md:grid-cols-[1.2fr_0.8fr]">
            <div className="space-y-1">
              <label htmlFor="brief-title" className="block text-sm font-medium">
                Judul brief
              </label>
              <input
                id="brief-title"
                className="fk-input"
                placeholder="Contoh: Brief Promo Awal Tahun"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={!canEdit}
                required
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="brief-type" className="block text-sm font-medium">
                Format template
              </label>
              <select
                id="brief-type"
                className="fk-select"
                value={briefType}
                onChange={(e) => setBriefType(e.target.value)}
                disabled={!canEdit}
              >
                {briefTypes.map((bt) => (
                  <option key={bt.slug} value={bt.briefType}>
                    {bt.title}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="space-y-1">
            <label htmlFor="brief-goal" className="block text-sm font-medium">
              Tujuan singkat (opsional)
            </label>
            <input
              id="brief-goal"
              className="fk-input"
              placeholder="Contoh: Dorong 50 prospek konsultasi WhatsApp"
              value={goalPrompt}
              onChange={(e) => setGoalPrompt(e.target.value)}
              disabled={!canEdit}
            />
          </div>
          <button type="submit" disabled={!canEdit || saving} className="fk-btn fk-btn-primary">
            {saving ? "Membuat..." : "Buat Brief"}
          </button>
        </form>
      </section>

      <section className="fk-panel space-y-3 p-5">
        <h2 className="text-lg font-semibold">Daftar Brief ({briefs.length})</h2>
        {loading && <p className="text-sm text-[var(--text-muted)]">Memuat brief...</p>}
        {!loading && briefs.length === 0 && (
          <p className="text-sm text-[var(--text-muted)]">Belum ada brief dibuat.</p>
        )}
        {!loading && briefs.length > 0 && (
          <ul className="space-y-3">
            {briefs.map((b) => (
              <li key={b.id} className="fk-panel-subtle space-y-2 p-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[var(--text)]">{b.title}</span>
                      <span className="fk-badge">{b.brief_type}</span>
                      <span className={`fk-badge ${b.status === "sent" ? "fk-badge-active" : "fk-badge-warning"}`}>
                        {b.status}
                      </span>
                    </div>
                    {b.context_sources.length > 0 && (
                      <p className="text-xs text-[var(--accent-text)]">
                        Auto-prefill dari: {b.context_sources.join(", ")}
                      </p>
                    )}
                  </div>
                  {canEdit && (
                    <div className="flex flex-wrap gap-2">
                      {b.status === "draft" && (
                        <button
                          type="button"
                          onClick={() => void handleStatus(b.id, "ready_for_creative")}
                          className="fk-btn fk-btn-secondary fk-btn-sm"
                        >
                          Siap Kreatif
                        </button>
                      )}
                      {b.status !== "sent" && (
                        <button
                          type="button"
                          onClick={() => void handleStatus(b.id, "sent")}
                          className="fk-btn fk-btn-secondary fk-btn-sm"
                        >
                          Kirim
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDelete(b.id)}
                        className="fk-btn fk-btn-danger fk-btn-sm"
                      >
                        Hapus
                      </button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
