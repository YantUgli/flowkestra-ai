"use client";

import React, { useEffect, useState } from "react";
import { api, ApiError, type MarketingCatalog, type StrategySessionRow } from "@/lib/api";

export function StrategyRoomTab({
  workspaceId,
  canEdit,
  catalog,
}: {
  workspaceId: string;
  canEdit: boolean;
  catalog: MarketingCatalog | null;
}) {
  const [sessions, setSessions] = useState<StrategySessionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busySlug, setBusySlug] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.marketing
      .listStrategySessions(workspaceId)
      .then((rows) => {
        if (active) setSessions(rows);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "Gagal memuat sesi strategi.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const handleStartTemplate = async (slug: string) => {
    setBusySlug(slug);
    setError(null);
    setNotice(null);
    try {
      const created = await api.marketing.createStrategySession(workspaceId, { template_slug: slug });
      setSessions((prev) => [created, ...prev]);
      setNotice(`Sesi "${created.title}" dibuat.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal membuat sesi strategi.");
    } finally {
      setBusySlug(null);
    }
  };

  const handleSync = async (id: string) => {
    setError(null);
    try {
      const updated = await api.marketing.updateStrategySession(id, { status: "synced" });
      setSessions((prev) => prev.map((s) => (s.id === id ? updated : s)));
      setNotice("Status sesi diperbarui menjadi synced.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal memperbarui sesi.");
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    try {
      await api.marketing.deleteStrategySession(id);
      setSessions((prev) => prev.filter((s) => s.id !== id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menghapus sesi.");
    }
  };

  const templates = catalog?.strategy_templates ?? [];

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="fk-alert fk-alert-error">{error}</p>}
      {notice && <p className="fk-alert fk-alert-success">{notice}</p>}

      <section className="fk-panel space-y-4 p-5">
        <div>
          <h2 className="text-lg font-semibold">Template Strategy Room</h2>
          <p className="text-sm text-[var(--text-muted)]">
            Pilih kerangka Research, Planning, atau Reporting untuk membuat sesi terstruktur.
          </p>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {templates.map((tpl) => (
            <div key={tpl.slug} className="fk-panel-subtle flex flex-col justify-between gap-3 p-4">
              <div className="space-y-1.5">
                <span className="fk-badge fk-badge-accent">{tpl.shelf}</span>
                <h3 className="text-base font-semibold">{tpl.title}</h3>
                <p className="text-xs leading-relaxed text-[var(--text-muted)]">{tpl.summary}</p>
              </div>
              <button
                type="button"
                disabled={!canEdit || busySlug === tpl.slug}
                onClick={() => void handleStartTemplate(tpl.slug)}
                className="fk-btn fk-btn-secondary fk-btn-sm w-full"
              >
                {busySlug === tpl.slug ? "Membuat..." : "Mulai Sesi"}
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="fk-panel space-y-3 p-5">
        <h2 className="text-lg font-semibold">Sesi Strategi ({sessions.length})</h2>
        {loading && <p className="text-sm text-[var(--text-muted)]">Memuat sesi...</p>}
        {!loading && sessions.length === 0 && (
          <p className="text-sm text-[var(--text-muted)]">
            Belum ada sesi strategi. Klik Mulai Sesi pada salah satu template di atas.
          </p>
        )}
        {!loading && sessions.length > 0 && (
          <ul className="divide-y divide-[var(--border)]">
            {sessions.map((s) => (
              <li key={s.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[var(--text)]">{s.title}</span>
                    <span className={`fk-badge ${s.status === "synced" ? "fk-badge-active" : "fk-badge-warning"}`}>
                      {s.status}
                    </span>
                    <span className="fk-badge">{s.cycle_stage}</span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">{s.summary}</p>
                  <p className="text-xs text-[var(--text-subtle)]">
                    {s.groups.reduce((acc, g) => acc + g.cards.length, 0)} kartu terstruktur
                  </p>
                </div>
                {canEdit && (
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {s.status !== "synced" && (
                      <button
                        type="button"
                        onClick={() => void handleSync(s.id)}
                        className="fk-btn fk-btn-secondary fk-btn-sm"
                      >
                        Tandai Synced
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDelete(s.id)}
                      className="fk-btn fk-btn-danger fk-btn-sm"
                    >
                      Hapus
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
