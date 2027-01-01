"use client";

import React, { useEffect, useState } from "react";
import {
  api,
  ApiError,
  type DiscoverySessionRow,
  type MarketingRecommendationRow,
} from "@/lib/api";

export function AdvisorDiscoveryTab({
  workspaceId,
  canEdit,
}: {
  workspaceId: string;
  canEdit: boolean;
}) {
  const [recs, setRecs] = useState<MarketingRecommendationRow[]>([]);
  const [sessions, setSessions] = useState<DiscoverySessionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [subjectName, setSubjectName] = useState("");
  const [mode, setMode] = useState<"company" | "client">("company");
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    Promise.all([
      api.marketing.listRecommendations(workspaceId),
      api.marketing.listDiscoverySessions(workspaceId),
    ])
      .then(([r, s]) => {
        if (!active) return;
        setRecs(r);
        setSessions(s);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "Gagal memuat data advisor.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const handleScan = async () => {
    setScanning(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await api.marketing.scanRecommendations(workspaceId);
      setRecs(updated);
      setNotice(`Scan selesai: ${updated.length} rekomendasi aktif diperiksa.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menjalankan scan advisor.");
    } finally {
      setScanning(false);
    }
  };

  const handleRecStatus = async (id: string, status: "accepted" | "dismissed") => {
    try {
      const updated = await api.marketing.patchRecommendation(id, status);
      setRecs((prev) => prev.map((r) => (r.id === id ? updated : r)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal memperbarui rekomendasi.");
    }
  };

  const handleCreateDiscovery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectName.trim()) return;
    setError(null);
    try {
      const created = await api.marketing.createDiscovery(workspaceId, {
        mode,
        subject_name: subjectName.trim(),
      });
      setSessions((prev) => [created, ...prev]);
      setSubjectName("");
      setNotice(`Sesi discovery "${created.subject_name}" dibuat.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal membuat sesi discovery.");
    }
  };

  const handleAddMessage = async (sessionId: string) => {
    const content = (noteDrafts[sessionId] || "").trim();
    if (!content) return;
    try {
      const updated = await api.marketing.addDiscoveryMessage(sessionId, content);
      setSessions((prev) => prev.map((s) => (s.id === sessionId ? updated : s)));
      setNoteDrafts((prev) => ({ ...prev, [sessionId]: "" }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menambah catatan discovery.");
    }
  };

  const handleSynthesize = async (sessionId: string) => {
    try {
      const updated = await api.marketing.synthesizeDiscovery(sessionId);
      setSessions((prev) => prev.map((s) => (s.id === sessionId ? updated : s)));
      setNotice("Draf ringkasan discovery siap disimpan ke Knowledge Vault.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menyusun sintesis.");
    }
  };

  const handleSaveVault = async (sessionId: string) => {
    try {
      const res = await api.marketing.saveDiscoveryToVault(sessionId);
      setSessions((prev) => prev.map((s) => (s.id === sessionId ? res.session : s)));
      setNotice("Ringkasan discovery disimpan ke Knowledge Vault.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menyimpan ke Vault.");
    }
  };

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="fk-alert fk-alert-error">{error}</p>}
      {notice && <p className="fk-alert fk-alert-success">{notice}</p>}

      <section className="fk-panel space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">Marketing Advisor (Zero-Token Scan)</h2>
            <p className="text-sm text-[var(--text-muted)]">
              Memeriksa celah antara Strategi, Fondasi, Brief, Kampanye, dan Aset terbit.
            </p>
          </div>
          <button
            type="button"
            disabled={!canEdit || scanning}
            onClick={() => void handleScan()}
            className="fk-btn fk-btn-primary"
          >
            {scanning ? "Memindai..." : "Jalankan Scan"}
          </button>
        </div>

        {loading && <p className="text-sm text-[var(--text-muted)]">Memuat rekomendasi...</p>}
        {!loading && recs.length === 0 && (
          <p className="text-sm text-[var(--text-muted)]">
            Belum ada hasil scan. Klik Jalankan Scan untuk mengevaluasi workspace ini.
          </p>
        )}
        {!loading && recs.length > 0 && (
          <ul className="divide-y divide-[var(--border)]">
            {recs.map((r) => (
              <li key={r.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[var(--text)]">{r.title}</span>
                    <span className={`fk-badge ${r.severity === "high" ? "fk-badge-danger" : "fk-badge-warning"}`}>
                      {r.severity}
                    </span>
                    <span className="fk-badge">{r.status}</span>
                  </div>
                  <p className="text-sm text-[var(--text-muted)]">{r.summary}</p>
                  <p className="text-xs text-[var(--text-subtle)]">{r.evidence}</p>
                </div>
                {canEdit && r.status === "open" && (
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => void handleRecStatus(r.id, "accepted")}
                      className="fk-btn fk-btn-secondary fk-btn-sm"
                    >
                      Terima
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRecStatus(r.id, "dismissed")}
                      className="fk-btn fk-btn-ghost fk-btn-sm"
                    >
                      Tunda
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="fk-panel space-y-4 p-5">
        <div>
          <h2 className="text-lg font-semibold">Discovery Sessions ({sessions.length})</h2>
          <p className="text-sm text-[var(--text-muted)]">
            Catat hasil wawancara perusahaan atau klien lalu simpan sintesisnya ke Knowledge Vault.
          </p>
        </div>

        <form onSubmit={handleCreateDiscovery} className="grid gap-3 sm:grid-cols-[1fr_160px_auto]">
          <label htmlFor="disc-subject" className="sr-only">
            Subjek discovery
          </label>
          <input
            id="disc-subject"
            className="fk-input"
            placeholder="Nama brand atau klien yang diwawancarai"
            value={subjectName}
            onChange={(e) => setSubjectName(e.target.value)}
            disabled={!canEdit}
            required
          />
          <select
            aria-label="Mode discovery"
            className="fk-select"
            value={mode}
            onChange={(e) => setMode(e.target.value as "company" | "client")}
            disabled={!canEdit}
          >
            <option value="company">company</option>
            <option value="client">client</option>
          </select>
          <button type="submit" disabled={!canEdit} className="fk-btn fk-btn-primary">
            Mulai Discovery
          </button>
        </form>

        <ul className="space-y-3">
          {sessions.map((s) => (
            <li key={s.id} className="fk-panel-subtle space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{s.subject_name}</span>
                  <span className="fk-badge">{s.mode}</span>
                  <span className={`fk-badge ${s.status === "saved" ? "fk-badge-active" : "fk-badge-accent"}`}>
                    {s.status}
                  </span>
                </div>
                {canEdit && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleSynthesize(s.id)}
                      className="fk-btn fk-btn-secondary fk-btn-sm"
                    >
                      Sintesis Draf
                    </button>
                    {s.draft_markdown && s.status !== "saved" && (
                      <button
                        type="button"
                        onClick={() => void handleSaveVault(s.id)}
                        className="fk-btn fk-btn-primary fk-btn-sm"
                      >
                        Simpan ke Vault
                      </button>
                    )}
                  </div>
                )}
              </div>

              {canEdit && (
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    aria-label={`Tambah catatan untuk ${s.subject_name}`}
                    className="fk-input flex-1 text-sm"
                    placeholder="Tambahkan poin wawancara baru..."
                    value={noteDrafts[s.id] ?? ""}
                    onChange={(e) =>
                      setNoteDrafts((prev) => ({ ...prev, [s.id]: e.target.value }))
                    }
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddMessage(s.id)}
                    className="fk-btn fk-btn-secondary"
                  >
                    Catat
                  </button>
                </div>
              )}

              {s.draft_markdown && (
                <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface)] p-3 text-xs">
                  {s.draft_markdown}
                </pre>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
