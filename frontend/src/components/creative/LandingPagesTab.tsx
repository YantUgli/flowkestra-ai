"use client";

import React, { useEffect, useState } from "react";
import { api, ApiError, type LandingPageRow } from "@/lib/api";

export function LandingPagesTab({
  workspaceId,
  canEdit,
}: {
  workspaceId: string;
  canEdit: boolean;
}) {
  const [pages, setPages] = useState<LandingPageRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [htmlContent, setHtmlContent] = useState(
    "<section><h2>Penawaran Spesial</h2><p>Dapatkan solusi praktis untuk bisnis Anda.</p></section>",
  );
  const [cssContent, setCssContent] = useState(
    "section { padding: 24px 0; } h2 { font-size: 28px; margin-bottom: 8px; }",
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    api.creative
      .listLandingPages(workspaceId)
      .then((rows) => {
        if (active) setPages(rows);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "Gagal memuat landing pages.");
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
      const created = await api.creative.createLandingPage(workspaceId, {
        title: title.trim(),
        html_content: htmlContent,
        css_content: cssContent,
      });
      setPages((prev) => [created, ...prev]);
      setTitle("");
      setNotice(`Halaman "${created.title}" disimpan (slug: /p/${created.slug}). Skrip berbahaya disaring otomatis.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal membuat landing page.");
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async (id: string) => {
    setError(null);
    try {
      const updated = await api.creative.publishLandingPage(id);
      setPages((prev) => prev.map((p) => (p.id === id ? updated : p)));
      setNotice(`Landing page diterbitkan di /p/${updated.slug}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menerbitkan landing page.");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.creative.deleteLandingPage(id);
      setPages((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menghapus landing page.");
    }
  };

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="fk-alert fk-alert-error">{error}</p>}
      {notice && <p className="fk-alert fk-alert-success">{notice}</p>}

      <section className="fk-panel space-y-4 p-5">
        <div>
          <h2 className="text-lg font-semibold">Buat Landing Page</h2>
          <p className="text-sm text-[var(--text-muted)]">
            HTML dan CSS disanitasi di backend (tag script, event handler, dan @import diblokir).
          </p>
        </div>
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="lp-title" className="block text-sm font-medium">
              Judul halaman
            </label>
            <input
              id="lp-title"
              className="fk-input"
              placeholder="Contoh: Promo Paket Hemat"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={!canEdit}
              required
            />
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="lp-html" className="block text-xs font-semibold text-[var(--text-subtle)]">
                HTML
              </label>
              <textarea
                id="lp-html"
                className="fk-textarea font-mono text-xs"
                value={htmlContent}
                onChange={(e) => setHtmlContent(e.target.value)}
                disabled={!canEdit}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="lp-css" className="block text-xs font-semibold text-[var(--text-subtle)]">
                CSS
              </label>
              <textarea
                id="lp-css"
                className="fk-textarea font-mono text-xs"
                value={cssContent}
                onChange={(e) => setCssContent(e.target.value)}
                disabled={!canEdit}
              />
            </div>
          </div>
          <button type="submit" disabled={!canEdit || saving} className="fk-btn fk-btn-primary">
            {saving ? "Menyimpan..." : "Simpan Draf Halaman"}
          </button>
        </form>
      </section>

      <section className="fk-panel space-y-3 p-5">
        <h2 className="text-lg font-semibold">Daftar Landing Pages ({pages.length})</h2>
        {loading && <p className="text-sm text-[var(--text-muted)]">Memuat landing pages...</p>}
        {!loading && pages.length === 0 && (
          <p className="text-sm text-[var(--text-muted)]">Belum ada landing page dibuat.</p>
        )}
        {!loading && pages.length > 0 && (
          <ul className="divide-y divide-[var(--border)]">
            {pages.map((pg) => (
              <li key={pg.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[var(--text)]">{pg.title}</span>
                    <span className={`fk-badge ${pg.status === "published" ? "fk-badge-active" : "fk-badge-warning"}`}>
                      {pg.status}
                    </span>
                    <span className="fk-badge font-mono text-[11px]">{pg.views_count} views</span>
                  </div>
                  <p className="truncate font-mono text-xs text-[var(--text-subtle)]">
                    /p/{pg.slug}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {pg.status === "published" && (
                    <a href={`/p/${pg.slug}`} className="fk-btn fk-btn-secondary fk-btn-sm">
                      Buka Halaman
                    </a>
                  )}
                  {canEdit && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handlePublish(pg.id)}
                        className="fk-btn fk-btn-primary fk-btn-sm"
                      >
                        {pg.status === "published" ? "Terbitkan Ulang" : "Terbitkan"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(pg.id)}
                        className="fk-btn fk-btn-danger fk-btn-sm"
                      >
                        Hapus
                      </button>
                    </>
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
