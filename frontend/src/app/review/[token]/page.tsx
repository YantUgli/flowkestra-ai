"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { api, ApiError, type PublicCalendarReview } from "@/lib/api";
import { BrandMark } from "@/components/Icons";

export default function PublicCalendarReviewPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token || "";

  const [review, setReview] = useState<PublicCalendarReview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [reviewerName, setReviewerName] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    api.publicViews
      .getCalendarReview(token)
      .then((data) => {
        if (active) setReview(data);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof ApiError ? err.message : "Tautan review tidak valid atau kedaluwarsa.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const handleAction = async (postId: string, decision: "approve" | "request_changes") => {
    if (!reviewerName.trim()) {
      setError("Masukkan nama peninjau terlebih dahulu.");
      return;
    }
    setBusyId(postId);
    setError(null);
    setNotice(null);
    try {
      await api.publicViews.submitPostReview(token, postId, {
        reviewer_name: reviewerName.trim(),
        decision,
        note: notes[postId]?.trim() || undefined,
      });
      const fresh = await api.publicViews.getCalendarReview(token);
      setReview(fresh);
      setNotice(decision === "approve" ? "Postingan disetujui." : "Permintaan revisi dikirim.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menyimpan ulasan.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text)]">
      <header className="flex h-16 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <BrandMark className="h-7 w-7" />
          <span className="font-[family-name:var(--font-display)] text-lg font-semibold">
            Flowkestra Review
          </span>
        </Link>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-8">
        {loading && <p className="text-sm text-[var(--text-muted)]">Memuat kalender konten...</p>}
        {error && <p role="alert" className="fk-alert fk-alert-error">{error}</p>}
        {notice && <p className="fk-alert fk-alert-success">{notice}</p>}

        {!loading && review && (
          <>
            <header className="space-y-1.5 border-b border-[var(--border)] pb-4">
              <h1 className="text-2xl font-bold">{review.title}</h1>
              <p className="text-sm text-[var(--text-muted)]">
                Workspace: {review.workspace_name}
              </p>
            </header>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: "Total", value: review.counts.total },
                { label: "Menunggu", value: review.counts.waiting },
                { label: "Disetujui", value: review.counts.approved },
                { label: "Perlu Revisi", value: review.counts.changes_requested },
              ].map((c) => (
                <div key={c.label} className="fk-panel p-3.5">
                  <p className="text-xs font-medium text-[var(--text-subtle)]">{c.label}</p>
                  <p className="font-[family-name:var(--font-display)] text-xl font-bold tabular-nums">
                    {c.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="fk-panel space-y-2 p-4">
              <label htmlFor="pub-reviewer" className="block text-sm font-medium">
                Nama Anda (peninjau)
              </label>
              <input
                id="pub-reviewer"
                className="fk-input max-w-sm"
                placeholder="Contoh: Sari (Owner)"
                value={reviewerName}
                onChange={(e) => setReviewerName(e.target.value)}
              />
            </div>

            <ul className="space-y-4">
              {review.posts.map((post) => (
                <li key={post.id} className="fk-panel space-y-3 p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold">{post.title}</h2>
                    <span className="fk-badge">{post.platform}</span>
                    <span
                      className={`fk-badge ${
                        post.status === "approved"
                          ? "fk-badge-active"
                          : post.review_bucket === "changes_requested"
                            ? "fk-badge-danger"
                            : "fk-badge-warning"
                      }`}
                    >
                      {post.status}
                    </span>
                  </div>
                  <p className="text-sm text-[var(--text-muted)]">{post.caption}</p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      aria-label={`Catatan revisi untuk ${post.title}`}
                      className="fk-input flex-1 text-sm"
                      placeholder="Catatan opsional atau detail revisi..."
                      value={notes[post.id] ?? ""}
                      onChange={(e) =>
                        setNotes((prev) => ({ ...prev, [post.id]: e.target.value }))
                      }
                    />
                    <button
                      type="button"
                      disabled={busyId === post.id}
                      onClick={() => void handleAction(post.id, "approve")}
                      className="fk-btn fk-btn-primary"
                    >
                      Setujui
                    </button>
                    <button
                      type="button"
                      disabled={busyId === post.id}
                      onClick={() => void handleAction(post.id, "request_changes")}
                      className="fk-btn fk-btn-danger"
                    >
                      Minta Revisi
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
    </div>
  );
}
