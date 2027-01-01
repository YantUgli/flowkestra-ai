"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { api, ApiError, type InvitePreview } from "@/lib/api";
import { useAuth } from "@/components/AuthProvider";
import { BrandMark } from "@/components/Icons";

export default function InvitePage() {
  const params = useParams<{ token: string }>();
  const token = params?.token || "";
  const router = useRouter();
  const { user, loading: authLoading, refreshWorkspaces } = useAuth();

  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [accepting, setAccepting] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await api.members.previewInvite(token);
        if (active) setPreview(data);
      } catch (err) {
        if (active) {
          setError(err instanceof ApiError ? err.message : "Tautan undangan tidak ditemukan.");
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    if (token) void load();
    return () => {
      active = false;
    };
  }, [token]);

  const handleAccept = async () => {
    setAccepting(true);
    setError(null);
    try {
      const res = await api.members.acceptInvite(token);
      await refreshWorkspaces();
      router.replace(`/w/${res.workspace_id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menerima undangan.");
    } finally {
      setAccepting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg)] text-[var(--text)]">
      <header className="flex h-16 items-center border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <BrandMark className="h-7 w-7" />
          <span className="font-[family-name:var(--font-display)] text-lg font-semibold">
            Flowkestra
          </span>
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-lg flex-1 items-center px-4 py-10">
        <section className="fk-panel w-full space-y-5 p-6 sm:p-7">
          <h1 className="text-xl font-bold">Undangan Workspace</h1>

          {loading && <p className="text-sm text-[var(--text-muted)]">Memeriksa tautan undangan...</p>}

          {!loading && error && (
            <div className="space-y-4">
              <p role="alert" className="fk-alert fk-alert-error">
                {error}
              </p>
              <Link href="/auth" className="fk-btn fk-btn-secondary w-full">
                Kembali ke halaman masuk
              </Link>
            </div>
          )}

          {!loading && preview && (
            <div className="space-y-4">
              <div className="fk-panel-subtle space-y-2 p-4">
                <p className="text-xs font-semibold text-[var(--text-subtle)]">Nama workspace</p>
                <p className="text-lg font-semibold text-[var(--text)]">{preview.workspace_name}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <span className="fk-badge fk-badge-accent">Peran: {preview.role}</span>
                  {preview.restricted_to_email && (
                    <span className="fk-badge fk-badge-warning">Khusus email terdaftar</span>
                  )}
                  {preview.expired && (
                    <span className="fk-badge fk-badge-danger">Kedaluwarsa</span>
                  )}
                </div>
              </div>

              {preview.expired ? (
                <p className="fk-alert fk-alert-warning">
                  Tautan undangan ini sudah kedaluwarsa. Minta admin workspace membuat tautan baru.
                </p>
              ) : authLoading ? (
                <p className="text-sm text-[var(--text-muted)]">Memeriksa sesi Anda...</p>
              ) : user ? (
                <button
                  type="button"
                  disabled={accepting}
                  onClick={() => void handleAccept()}
                  className="fk-btn fk-btn-primary w-full"
                >
                  {accepting ? "Bergabung..." : `Gabung ke ${preview.workspace_name}`}
                </button>
              ) : (
                <div className="space-y-3">
                  <p className="text-sm text-[var(--text-muted)]">
                    Masuk atau buat akun terlebih dahulu untuk menerima undangan ini.
                  </p>
                  <Link href="/auth" className="fk-btn fk-btn-primary w-full">
                    Masuk atau Daftar
                  </Link>
                </div>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
