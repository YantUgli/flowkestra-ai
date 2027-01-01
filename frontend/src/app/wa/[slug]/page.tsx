"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  api,
  ApiError,
  type PublicRotatorClickResult,
  type PublicRotatorView,
} from "@/lib/api";
import { BrandMark } from "@/components/Icons";

export default function PublicWaRotatorPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug || "";

  const [rotator, setRotator] = useState<PublicRotatorView | null>(null);
  const [lastClick, setLastClick] = useState<PublicRotatorClickResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    api.publicViews
      .getRotator(slug)
      .then((data) => {
        if (active) setRotator(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "Tautan rotator tidak tersedia.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const handleAssign = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await api.publicViews.clickRotator(slug, {
        utm_source: "direct",
      });
      setLastClick(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menghubungkan ke operator.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text)]">
      <header className="flex h-14 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-8">
        <Link href="/" className="flex items-center gap-2">
          <BrandMark className="h-6 w-6" />
          <span className="font-[family-name:var(--font-display)] text-sm font-semibold">Flowkestra</span>
        </Link>
        <span className="fk-badge font-mono text-[11px]">/wa/{slug}</span>
      </header>

      <main className="mx-auto max-w-md px-4 py-10 sm:px-6">
        {loading && <p className="text-sm text-[var(--text-muted)]">Memuat tautan WhatsApp...</p>}

        {!loading && !rotator && (
          <section className="fk-panel space-y-2 p-6 text-center">
            <h1 className="text-xl font-bold">Tautan Tidak Tersedia</h1>
            <p className="text-sm text-[var(--text-muted)]">{error}</p>
          </section>
        )}

        {!loading && rotator && (
          <section className="fk-panel space-y-5 p-6 text-center">
            <div className="space-y-1">
              <h1 className="text-2xl font-bold">{rotator.name}</h1>
              <p className="text-sm text-[var(--text-muted)]">
                Mode distribusi: {rotator.mode} | {rotator.active_operator_count} operator aktif
              </p>
            </div>

            {error && <p role="alert" className="fk-alert fk-alert-error text-left">{error}</p>}

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleAssign()}
              className="fk-btn fk-btn-primary w-full"
            >
              {busy ? "Menghubungkan..." : "Hubungi CS via WhatsApp"}
            </button>

            {lastClick && (
              <div className="space-y-3 rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-subtle)] p-4 text-left">
                <div>
                  <p className="text-xs font-semibold text-[var(--text-subtle)]">Operator Ditugaskan</p>
                  <p className="text-lg font-bold text-[var(--text)]">{lastClick.operator_name}</p>
                  <p className="font-mono text-xs text-[var(--text-muted)]">{lastClick.operator_phone}</p>
                </div>
                {lastClick.message && (
                  <p className="text-xs text-[var(--text-muted)]">Pesan: {lastClick.message}</p>
                )}
                <a
                  href={lastClick.wa_url}
                  target="_blank"
                  rel="noreferrer"
                  className="fk-btn fk-btn-secondary w-full"
                >
                  Buka WhatsApp ({lastClick.operator_name})
                </a>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
