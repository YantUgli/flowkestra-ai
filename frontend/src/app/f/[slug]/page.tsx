"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  api,
  ApiError,
  type PublicLeadFormSubmitResult,
  type PublicLeadFormView,
  type QuoteCalculation,
} from "@/lib/api";
import { BrandMark } from "@/components/Icons";

export default function PublicLeadFormPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug || "";

  const [form, setForm] = useState<PublicLeadFormView | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [quote, setQuote] = useState<QuoteCalculation | null>(null);
  const [serviceAccepted, setServiceAccepted] = useState(false);
  const [marketingAccepted, setMarketingAccepted] = useState(false);
  const [result, setResult] = useState<PublicLeadFormSubmitResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    api.publicViews
      .getLeadForm(slug)
      .then((data) => {
        if (active) setForm(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "Formulir tidak ditemukan.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const updateValue = (fieldId: string, val: string) => {
    const next = { ...values, [fieldId]: val };
    setValues(next);
    if (form?.design?.mode === "quote_calculator") {
      api.publicViews
        .previewFormQuote(slug, next)
        .then((q) => setQuote(q))
        .catch(() => {
          // Ignore preview failure while typing
        });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api.publicViews.submitLeadForm(slug, {
        values,
        service_accepted: serviceAccepted,
        marketing_accepted: marketingAccepted,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal mengirim formulir.");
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
        <span className="fk-badge font-mono text-[11px]">/f/{slug}</span>
      </header>

      <main className="mx-auto max-w-xl px-4 py-8 sm:px-6">
        {loading && <p className="text-sm text-[var(--text-muted)]">Memuat formulir...</p>}

        {!loading && !form && (
          <section className="fk-panel space-y-3 p-6 text-center">
            <h1 className="text-xl font-bold">Formulir Tidak Tersedia</h1>
            <p className="text-sm text-[var(--text-muted)]">{error || "Tautan tidak aktif."}</p>
          </section>
        )}

        {!loading && form && result && (
          <section className="fk-panel space-y-4 p-6">
            <h1 className="text-xl font-bold text-[var(--text)]">Data Terkirim</h1>
            <p className="text-sm text-[var(--text-muted)]">{result.success_message}</p>
            {result.quote?.enabled && result.quote.total > 0 && (
              <div className="rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
                <p className="text-xs font-semibold text-[var(--text-subtle)]">Estimasi Tercatat</p>
                <p className="font-[family-name:var(--font-display)] text-2xl font-bold tabular-nums">
                  {result.quote.formatted}
                </p>
              </div>
            )}
            {result.wa_url && (
              <a href={result.wa_url} target="_blank" rel="noreferrer" className="fk-btn fk-btn-primary">
                Lanjutkan via WhatsApp
              </a>
            )}
          </section>
        )}

        {!loading && form && !result && (
          <form onSubmit={handleSubmit} className="fk-panel space-y-5 p-6">
            <div className="space-y-1">
              <h1 className="text-2xl font-bold">{form.title}</h1>
              {form.description && <p className="text-sm text-[var(--text-muted)]">{form.description}</p>}
            </div>

            {error && <p role="alert" className="fk-alert fk-alert-error">{error}</p>}

            <div className="space-y-4">
              {form.fields.map((f) => (
                <div key={f.id} className="space-y-1.5">
                  <label htmlFor={`pub-f-${f.id}`} className="block text-sm font-medium">
                    {f.label} {f.required ? "*" : ""}
                  </label>
                  {f.type === "textarea" ? (
                    <textarea
                      id={`pub-f-${f.id}`}
                      className="fk-input min-h-[80px]"
                      required={f.required}
                      value={values[f.id] || ""}
                      onChange={(e) => updateValue(f.id, e.target.value)}
                    />
                  ) : f.type === "select" ? (
                    <select
                      id={`pub-f-${f.id}`}
                      className="fk-select"
                      required={f.required}
                      value={values[f.id] || ""}
                      onChange={(e) => updateValue(f.id, e.target.value)}
                    >
                      <option value="">Pilih opsi</option>
                      {(f.options || []).map((opt) => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id={`pub-f-${f.id}`}
                      type={f.type === "number" ? "number" : f.type === "email" ? "email" : f.type === "phone" ? "tel" : "text"}
                      min={f.type === "number" ? "0" : undefined}
                      className="fk-input"
                      required={f.required}
                      value={values[f.id] || ""}
                      onChange={(e) => updateValue(f.id, e.target.value)}
                    />
                  )}
                </div>
              ))}
            </div>

            {quote && quote.enabled && (
              <div className="rounded-[var(--radius-control)] border border-[var(--accent)] bg-[var(--accent-soft)] p-4">
                <p className="text-xs font-semibold text-[var(--accent-text)]">Estimasi Quote Langsung</p>
                <p className="font-[family-name:var(--font-display)] text-2xl font-bold tabular-nums text-[var(--text)]">
                  {quote.formatted || `Rp ${quote.total.toLocaleString("id-ID")}`}
                </p>
                {quote.breakdown.length > 0 && (
                  <ul className="mt-2 space-y-1 text-xs text-[var(--text-muted)]">
                    {quote.breakdown.map((line, i) => (
                      <li key={i} className="flex justify-between gap-2">
                        <span>{line.label}{line.detail ? ` (${line.detail})` : ""}</span>
                        <span className="tabular-nums">Rp {Math.round(line.amount).toLocaleString("id-ID")}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {form.unbundled_consent?.enabled && (
              <div className="space-y-2 border-t border-[var(--border)] pt-4 text-xs">
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    checked={serviceAccepted}
                    onChange={(e) => setServiceAccepted(e.target.checked)}
                    required={Boolean(form.unbundled_consent.requireServiceConsent)}
                  />
                  <span>{form.unbundled_consent.serviceConsentLabel || "Saya menyetujui pemrosesan data untuk layanan ini (UU PDP)."}</span>
                </label>
                {form.unbundled_consent.marketingConsentEnabled && (
                  <label className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      checked={marketingAccepted}
                      onChange={(e) => setMarketingAccepted(e.target.checked)}
                    />
                    <span>{form.unbundled_consent.marketingConsentLabel || "Saya bersedia menerima informasi promo (opsional)."}</span>
                  </label>
                )}
              </div>
            )}

            <button type="submit" disabled={busy} className="fk-btn fk-btn-primary w-full">
              {busy ? "Mengirim..." : form.submit_button_text || "Kirim Permintaan"}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
