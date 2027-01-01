"use client";

import React, { useEffect, useState } from "react";
import {
  api,
  ApiError,
  type SocialPostRow,
  type SocialReviewLinkCreated,
  type SocialReviewLinkRow,
} from "@/lib/api";

export function SocialStudioTab({
  workspaceId,
  canEdit,
}: {
  workspaceId: string;
  canEdit: boolean;
}) {
  const [posts, setPosts] = useState<SocialPostRow[]>([]);
  const [links, setLinks] = useState<SocialReviewLinkRow[]>([]);
  const [latestLink, setLatestLink] = useState<SocialReviewLinkCreated | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [platform, setPlatform] = useState("instagram");
  const [status, setStatus] = useState("needs_review");
  const [caption, setCaption] = useState("");
  const [saving, setSaving] = useState(false);

  const [linkTitle, setLinkTitle] = useState("");
  const [creatingLink, setCreatingLink] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.creative.listSocialPosts(workspaceId),
      api.creative.listReviewLinks(workspaceId),
    ])
      .then(([p, l]) => {
        if (!active) return;
        setPosts(p);
        setLinks(l);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "Gagal memuat konten sosial.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const created = await api.creative.createSocialPost(workspaceId, {
        title: title.trim(),
        platform,
        format: "single",
        status,
        caption: caption.trim(),
        content_pillar: "promo",
      });
      setPosts((prev) => [created, ...prev]);
      setTitle("");
      setCaption("");
      setNotice(`Postingan "${created.title}" disimpan (${created.status}).`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menambah postingan.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePost = async (id: string) => {
    try {
      await api.creative.deleteSocialPost(id);
      setPosts((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menghapus postingan.");
    }
  };

  const handleCreateLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkTitle.trim()) return;
    setCreatingLink(true);
    setError(null);
    setNotice(null);
    try {
      const created = await api.creative.createReviewLink(workspaceId, {
        title: linkTitle.trim(),
        include_ideas: false,
        expiry_days: 14,
      });
      setLatestLink(created);
      setLinkTitle("");
      const updatedLinks = await api.creative.listReviewLinks(workspaceId);
      setLinks(updatedLinks);
      setNotice(`Tautan review klien dibuat: ${created.public_path}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal membuat tautan review.");
    } finally {
      setCreatingLink(false);
    }
  };

  const handleRevoke = async (id: string) => {
    try {
      await api.creative.revokeReviewLink(id);
      setLinks((prev) => prev.map((l) => (l.id === id ? { ...l, revoked_at: new Date().toISOString() } : l)));
      setNotice("Tautan review dicabut.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal mencabut tautan review.");
    }
  };

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="fk-alert fk-alert-error">{error}</p>}
      {notice && <p className="fk-alert fk-alert-success">{notice}</p>}

      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="fk-panel space-y-4 p-5">
          <div>
            <h2 className="text-lg font-semibold">Tambah Konten Sosial</h2>
            <p className="text-sm text-[var(--text-muted)]">
              Simpan draf caption untuk Instagram, TikTok, Facebook, atau LinkedIn.
            </p>
          </div>
          <form onSubmit={handleCreatePost} className="space-y-3">
            <div className="space-y-1">
              <label htmlFor="sp-title" className="block text-sm font-medium">
                Judul konten
              </label>
              <input
                id="sp-title"
                className="fk-input"
                placeholder="Contoh: Reels Promo Akhir Pekan"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={!canEdit}
                required
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="sp-plat" className="block text-xs font-semibold text-[var(--text-subtle)]">
                  Platform
                </label>
                <select
                  id="sp-plat"
                  className="fk-select text-sm"
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value)}
                  disabled={!canEdit}
                >
                  <option value="instagram">instagram</option>
                  <option value="tiktok">tiktok</option>
                  <option value="facebook">facebook</option>
                  <option value="linkedin">linkedin</option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="sp-status" className="block text-xs font-semibold text-[var(--text-subtle)]">
                  Status
                </label>
                <select
                  id="sp-status"
                  className="fk-select text-sm"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  disabled={!canEdit}
                >
                  <option value="needs_review">needs_review</option>
                  <option value="draft">draft</option>
                  <option value="approved">approved</option>
                  <option value="scheduled">scheduled</option>
                </select>
              </div>
            </div>
            <div className="space-y-1">
              <label htmlFor="sp-caption" className="block text-sm font-medium">
                Caption
              </label>
              <textarea
                id="sp-caption"
                className="fk-textarea"
                placeholder="Tulis isi caption dan CTA..."
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                disabled={!canEdit}
              />
            </div>
            <button type="submit" disabled={!canEdit || saving} className="fk-btn fk-btn-primary">
              {saving ? "Menyimpan..." : "Simpan Konten"}
            </button>
          </form>
        </section>

        <section className="fk-panel space-y-4 p-5">
          <div>
            <h2 className="text-lg font-semibold">Tautan Review Klien</h2>
            <p className="text-sm text-[var(--text-muted)]">
              Bagikan tautan publik agar klien bisa menyetujui atau meminta revisi postingan.
            </p>
          </div>
          <form onSubmit={handleCreateLink} className="flex flex-col gap-2 sm:flex-row">
            <label htmlFor="rl-title" className="sr-only">
              Judul tautan review
            </label>
            <input
              id="rl-title"
              className="fk-input flex-1"
              placeholder="Contoh: Review Kalender Januari"
              value={linkTitle}
              onChange={(e) => setLinkTitle(e.target.value)}
              disabled={!canEdit}
              required
            />
            <button type="submit" disabled={!canEdit || creatingLink} className="fk-btn fk-btn-secondary">
              {creatingLink ? "Membuat..." : "Buat Tautan"}
            </button>
          </form>

          {latestLink && (
            <div className="fk-alert fk-alert-success space-y-2">
              <p className="text-xs font-semibold">
                Tautan baru (token hanya tampil sekali):
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="truncate font-mono text-xs">{latestLink.public_path}</span>
                <a href={latestLink.public_path} className="fk-btn fk-btn-secondary fk-btn-sm">
                  Buka Review
                </a>
              </div>
            </div>
          )}

          <ul className="divide-y divide-[var(--border)]">
            {links.map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium">{l.title}</p>
                  <p className="font-mono text-xs text-[var(--text-subtle)]">prefix: {l.token_prefix}</p>
                </div>
                {l.revoked_at ? (
                  <span className="fk-badge fk-badge-danger">Dicabut</span>
                ) : canEdit ? (
                  <button
                    type="button"
                    onClick={() => void handleRevoke(l.id)}
                    className="fk-btn fk-btn-danger fk-btn-sm"
                  >
                    Cabut
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="fk-panel space-y-3 p-5">
        <h2 className="text-lg font-semibold">Daftar Konten ({posts.length})</h2>
        {loading && <p className="text-sm text-[var(--text-muted)]">Memuat konten...</p>}
        {!loading && posts.length === 0 && (
          <p className="text-sm text-[var(--text-muted)]">Belum ada postingan sosial.</p>
        )}
        {!loading && posts.length > 0 && (
          <ul className="divide-y divide-[var(--border)]">
            {posts.map((p) => (
              <li key={p.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{p.title}</span>
                    <span className="fk-badge">{p.platform}</span>
                    <span
                      className={`fk-badge ${
                        p.status === "approved"
                          ? "fk-badge-active"
                          : p.review_bucket === "changes_requested"
                            ? "fk-badge-danger"
                            : "fk-badge-warning"
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>
                  <p className="text-sm text-[var(--text-muted)]">{p.caption}</p>
                  {p.reviewed_by_name && (
                    <p className="text-xs text-[var(--text-subtle)]">
                      Ditinjau oleh {p.reviewed_by_name}
                      {p.review_note ? `: "${p.review_note}"` : ""}
                    </p>
                  )}
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => void handleDeletePost(p.id)}
                    className="fk-btn fk-btn-danger fk-btn-sm shrink-0"
                  >
                    Hapus
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
