"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { formatRupiah } from "@/api/mock";
import { IconCheck, IconCopy } from "@/komponen/icons";

const PUBLIC_PRODUCTS = [
  {
    id: "serum-30",
    nama: "Serum Contoh 30 ml",
    hargaNormal: 129000,
    ringkasan: "Serum harian ringan untuk membantu melembapkan dan membuat kulit tampak lebih cerah terawat.",
    caraPakai: "Gunakan 2-3 tetes pada wajah bersih pagi dan malam.",
  },
  {
    id: "toner-100",
    nama: "Toner Hydrating 100 ml",
    hargaNormal: 95000,
    ringkasan: "Toner lembut tanpa alkohol untuk mempersiapkan kulit sebelum pemakaian serum.",
    caraPakai: "Tepuk lembut menggunakan telapak tangan atau kapas.",
  },
];

export function BrandContohPublicView() {
  const [copied, setCopied] = useState(false);

  function handleCopyUrl() {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText("/brand-contoh");
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="min-h-[100svh] bg-[var(--fk-bg-secondary)] text-[var(--fk-text-primary)]">
      <header className="border-b border-[var(--fk-border-default)] bg-[var(--fk-bg-card)]">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Image
              src="/brand/fk-logo-symbol-multicolor.svg"
              alt="Logo Brand Contoh"
              width={26}
              height={26}
            />
            <div>
              <p className="font-display text-base font-bold leading-tight">
                Brand Contoh
              </p>
              <p className="text-xs text-[var(--fk-text-secondary)]">
                Skincare harian lokal (halaman fiktif publik untuk demo)
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyUrl}
              className="fk-interactive inline-flex min-h-[36px] items-center gap-1.5 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-xs font-medium text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-subtle)]"
            >
              {copied ? (
                <IconCheck className="h-3.5 w-3.5 text-[var(--fk-green-text)]" />
              ) : (
                <IconCopy className="h-3.5 w-3.5" />
              )}
              {copied ? "URL disalin" : "Salin /brand-contoh"}
            </button>
            <Link
              href="/profil"
              className="fk-interactive inline-flex min-h-[36px] items-center rounded-[8px] bg-[var(--fk-blue-600)] px-3.5 text-xs font-semibold text-white hover:opacity-90"
            >
              Gunakan di Profil Bisnis
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-5 py-8">
        <section className="rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--fk-blue-700)]">
            Halaman Katalog Publik
          </p>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">
            Rutinitas skincare harian yang ramah, ringkas, dan jujur
          </h1>
          <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-[var(--fk-text-secondary)]">
            Brand Contoh melayani perempuan usia 20-30 tahun dengan kulit kusam yang mencari langkah perawatan sederhana. Kami berkomunikasi secara ramah, ringkas, dan hanya menyampaikan manfaat yang teruji harian tanpa klaim instan.
          </p>
        </section>

        <section aria-labelledby="katalog-produk-heading" className="space-y-3">
          <h2 id="katalog-produk-heading" className="text-base font-bold">
            Daftar Produk &amp; Harga Normal
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {PUBLIC_PRODUCTS.map((product) => (
              <article
                key={product.id}
                className="rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-5"
              >
                <h3 className="text-base font-semibold">{product.nama}</h3>
                <p className="font-numeric mt-1 text-lg font-bold text-[var(--fk-blue-700)]">
                  {formatRupiah(product.hargaNormal)}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[var(--fk-text-secondary)]">
                  {product.ringkasan}
                </p>
                <p className="mt-2.5 border-t border-[var(--fk-border-default)] pt-2.5 text-xs text-[var(--fk-text-secondary)]">
                  Cara pakai: {product.caraPakai}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section className="grid gap-4 rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-5 text-sm sm:grid-cols-3">
          <div>
            <p className="text-xs font-semibold text-[var(--fk-text-secondary)]">
              Manfaat yang boleh diklaim
            </p>
            <p className="mt-1">
              Membantu melembapkan dan membuat kulit tampak lebih cerah terawat.
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-[var(--fk-text-secondary)]">
              Gaya bahasa &amp; batasan
            </p>
            <p className="mt-1">
              Hindari kata pasti sembuh, permanen, obat jerawat, dan instan dalam 1 malam.
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-[var(--fk-text-secondary)]">
              Kontak WhatsApp sintetis
            </p>
            <p className="font-numeric mt-1">0800-0000-0001</p>
            <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
              Hanya data contoh untuk demo Flowkestra.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
