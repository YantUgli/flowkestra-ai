"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { api, ApiError, type PublicLandingView } from "@/lib/api";
import { BrandMark } from "@/components/Icons";

export default function PublicLandingPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug || "";
  const [page, setPage] = useState<PublicLandingView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    api.publicViews
      .getLanding(slug)
      .then((data) => {
        if (active) setPage(data);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof ApiError ? err.message : "Halaman tidak ditemukan atau belum diterbitkan.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text)]">
      <header className="flex h-14 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-8">
        <Link href="/" className="flex items-center gap-2">
          <BrandMark className="h-6 w-6" />
          <span className="font-[family-name:var(--font-display)] text-sm font-semibold">
            Flowkestra
          </span>
        </Link>
        {page && (
          <span className="fk-badge font-mono text-[11px]">{page.views_count} views</span>
        )}
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-8">
        {loading && <p className="text-sm text-[var(--text-muted)]">Memuat halaman...</p>}

        {!loading && error && (
          <section className="fk-panel mx-auto max-w-md space-y-3 p-6 text-center">
            <h1 className="text-xl font-bold">Halaman Tidak Tersedia</h1>
            <p className="text-sm text-[var(--text-muted)]">{error}</p>
            <Link href="/" className="fk-btn fk-btn-secondary">
              Kembali ke Beranda
            </Link>
          </section>
        )}

        {!loading && page && (
          <article className="fk-panel p-6 sm:p-8">
            <h1 className="mb-4 border-b border-[var(--border)] pb-3 text-2xl font-bold">
              {page.title}
            </h1>
            {page.css_content && (
              <style dangerouslySetInnerHTML={{ __html: `.fk-pub-lp { ${page.css_content} }` }} />
            )}
            <div
              className="fk-pub-lp space-y-3 text-sm leading-relaxed text-[var(--text)]"
              dangerouslySetInnerHTML={{ __html: page.html_content }}
            />
          </article>
        )}
      </main>
    </div>
  );
}
