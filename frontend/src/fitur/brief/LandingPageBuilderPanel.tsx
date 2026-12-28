"use client";

import { useState, type FormEvent } from "react";
import { buildStandaloneLandingHtml } from "@/api/growthWorkbench";
import type { LandingTemplateType } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import {
  IconCheck,
  IconCopy,
  IconDownload,
  IconGlobe,
} from "@/komponen/icons";
import { Badge, Button, Card } from "@/komponen/ui";

const TEMPLATES: { key: LandingTemplateType; label: string }[] = [
  { key: "b2c_promo", label: "B2C Promo" },
  { key: "umkm_katalog", label: "UMKM Katalog WA" },
  { key: "b2b_solusi", label: "B2B Solusi" },
];

const ACCENT_OPTIONS = [
  { label: "Biru", hex: "#2563EB" },
  { label: "Ink", hex: "#111827" },
  { label: "Hijau", hex: "#15803D" },
  { label: "Navy", hex: "#1E3A5F" },
];

export function LandingPageBuilderPanel() {
  const {
    activeRole,
    companyName,
    landingPage,
    updateLandingPage,
    regenerateLandingPageWithAi,
    leadWidget,
    submitLeadFromWidget,
    pushToast,
  } = useAppState();

  const canEdit = activeRole === "kreatif" || activeRole === "owner";
  const [previewMode, setPreviewMode] = useState<"desktop" | "mobile">("desktop");
  const [copiedHtml, setCopiedHtml] = useState(false);

  const [leadName, setLeadName] = useState("");
  const [leadWa, setLeadWa] = useState("");
  const [leadEmail, setLeadEmail] = useState("");
  const [leadCompany, setLeadCompany] = useState("");
  const [leadSuccess, setLeadSuccess] = useState(false);
  const [leadError, setLeadError] = useState<string | null>(null);

  const activeHeadline =
    landingPage.variasiAktif === "B" ? landingPage.headlineB : landingPage.headlineA;

  function handleCopyHtml() {
    const html = buildStandaloneLandingHtml(landingPage, companyName, leadWidget);
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(html);
    }
    setCopiedHtml(true);
    pushToast("Kode HTML landing page disalin.");
    setTimeout(() => setCopiedHtml(false), 1800);
  }

  function handleDownloadHtml() {
    const html = buildStandaloneLandingHtml(landingPage, companyName, leadWidget);
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${landingPage.slug || "landing-page"}.html`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
    pushToast(`Berkas ${landingPage.slug}.html diunduh.`);
  }

  function handleWidgetSubmit(event: FormEvent) {
    event.preventDefault();
    const res = submitLeadFromWidget({
      nama: leadName,
      kontakWa: leadWa,
      email: leadEmail,
      perusahaan: leadCompany,
      sumberLabel: `Landing Page /${landingPage.slug}`,
    });
    if (!res.ok) {
      setLeadError(res.error ?? "Lengkapi nama dan nomor WhatsApp.");
      setLeadSuccess(false);
      return;
    }
    setLeadError(null);
    setLeadSuccess(true);
    setLeadName("");
    setLeadWa("");
    setLeadEmail("");
    setLeadCompany("");
  }

  return (
    <div className="space-y-5">
      <Card flat>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <IconGlobe className="h-4 w-4 text-[var(--fk-text-secondary)]" />
            <span className="font-numeric text-xs font-medium text-[var(--fk-text-primary)]">
              /{landingPage.slug}
            </span>
            <Badge tone={landingPage.status === "terbit" ? "growth" : "neutral"}>
              {landingPage.status === "terbit" ? "Terbit" : "Draf"}
            </Badge>
            <span className="text-xs text-[var(--fk-text-secondary)]">
              Diubah oleh {landingPage.terakhirDiubahOleh === "ai" ? "AI" : "Pengguna"}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="ai"
              className="min-h-[34px] px-3 text-xs sm:min-h-[32px]"
              onClick={() => regenerateLandingPageWithAi()}
            >
              Bangun pakai AI
            </Button>
            <Button
              variant="secondary"
              className="min-h-[34px] gap-1.5 px-3 text-xs sm:min-h-[32px]"
              onClick={handleCopyHtml}
            >
              {copiedHtml ? (
                <IconCheck className="h-3.5 w-3.5 text-[var(--fk-green-text)]" />
              ) : (
                <IconCopy className="h-3.5 w-3.5" />
              )}
              {copiedHtml ? "HTML disalin" : "Salin HTML"}
            </Button>
            <Button
              variant="secondary"
              className="min-h-[34px] gap-1.5 px-3 text-xs sm:min-h-[32px]"
              onClick={handleDownloadHtml}
            >
              <IconDownload className="h-3.5 w-3.5" />
              Unduh .html
            </Button>
            <Button
              variant={landingPage.status === "terbit" ? "secondary" : "primary"}
              disabled={!canEdit}
              className="min-h-[34px] px-3 text-xs sm:min-h-[32px]"
              onClick={() =>
                updateLandingPage({
                  status: landingPage.status === "terbit" ? "draf" : "terbit",
                })
              }
            >
              {landingPage.status === "terbit" ? "Jadikan draf" : "Terbitkan"}
            </Button>
          </div>
        </div>
      </Card>

      <div className="grid gap-5 2xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.15fr)]">
        <Card className="space-y-4">
          <div>
            <span className="mb-1.5 block text-xs font-semibold text-[var(--fk-text-primary)]">
              Pilih template &amp; susun ulang dengan AI
            </span>
            <div className="flex flex-wrap gap-1.5">
              {TEMPLATES.map((tpl) => {
                const active = landingPage.template === tpl.key;
                return (
                  <button
                    key={tpl.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => regenerateLandingPageWithAi(tpl.key)}
                    className={`fk-interactive min-h-[32px] rounded-[7px] border px-2.5 text-xs font-medium ${
                      active
                        ? "border-[var(--fk-blue-600)] bg-[var(--fk-blue-50)] text-[var(--fk-blue-700)]"
                        : "border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
                    }`}
                  >
                    {tpl.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--fk-border-default)] pt-3">
            <span className="text-xs font-semibold text-[var(--fk-text-primary)]">
              Uji A/B Headline
            </span>
            <div
              role="group"
              aria-label="Pilih variasi headline"
              className="inline-flex rounded-[7px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)] p-0.5"
            >
              {(["A", "B"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={landingPage.variasiAktif === v}
                  onClick={() => updateLandingPage({ variasiAktif: v })}
                  className={`fk-interactive min-h-[28px] rounded-[5px] px-2.5 text-xs font-semibold ${
                    landingPage.variasiAktif === v
                      ? "bg-[var(--fk-bg-card)] text-[var(--fk-text-primary)]"
                      : "text-[var(--fk-text-secondary)]"
                  }`}
                >
                  Variasi {v}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="lp-headline" className="mb-1 block text-xs font-semibold">
              Headline Variasi {landingPage.variasiAktif}
            </label>
            <input
              id="lp-headline"
              type="text"
              disabled={!canEdit}
              value={activeHeadline}
              onChange={(event) =>
                updateLandingPage(
                  landingPage.variasiAktif === "B"
                    ? { headlineB: event.target.value }
                    : { headlineA: event.target.value },
                )
              }
              className="min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px] disabled:bg-[var(--fk-bg-secondary)]"
            />
          </div>

          <div>
            <label htmlFor="lp-sub" className="mb-1 block text-xs font-semibold">
              Subheadline
            </label>
            <textarea
              id="lp-sub"
              rows={2}
              disabled={!canEdit}
              value={landingPage.subheadline}
              onChange={(event) => updateLandingPage({ subheadline: event.target.value })}
              className="w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-2.5 text-[13px] disabled:bg-[var(--fk-bg-secondary)]"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="lp-badge" className="mb-1 block text-xs font-semibold">
                Label promo
              </label>
              <input
                id="lp-badge"
                type="text"
                disabled={!canEdit}
                value={landingPage.badgePromo}
                onChange={(event) => updateLandingPage({ badgePromo: event.target.value })}
                className="min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-xs disabled:bg-[var(--fk-bg-secondary)]"
              />
            </div>
            <div>
              <label htmlFor="lp-cta" className="mb-1 block text-xs font-semibold">
                Teks tombol utama
              </label>
              <input
                id="lp-cta"
                type="text"
                disabled={!canEdit}
                value={landingPage.ctaLabel}
                onChange={(event) => updateLandingPage({ ctaLabel: event.target.value })}
                className="min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-xs disabled:bg-[var(--fk-bg-secondary)]"
              />
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-semibold">Warna aksen halaman</span>
            <div className="flex flex-wrap gap-2">
              {ACCENT_OPTIONS.map((opt) => {
                const active = landingPage.warnaAksen === opt.hex;
                return (
                  <button
                    key={opt.hex}
                    type="button"
                    aria-pressed={active}
                    disabled={!canEdit}
                    onClick={() => updateLandingPage({ warnaAksen: opt.hex })}
                    className={`fk-interactive inline-flex min-h-[32px] items-center gap-1.5 rounded-[7px] border px-2.5 text-xs font-medium ${
                      active
                        ? "border-[var(--fk-text-primary)] bg-[var(--fk-bg-subtle)]"
                        : "border-[var(--fk-border-default)] bg-[var(--fk-bg-card)]"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-3.5 w-3.5 rounded-full border border-black/15"
                      style={{ backgroundColor: opt.hex }}
                    />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex items-center gap-2 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 py-2.5 text-xs font-medium text-[var(--fk-text-primary)]">
            <input
              type="checkbox"
              checked={landingPage.pasangWidgetAktif}
              disabled={!canEdit}
              onChange={(event) =>
                updateLandingPage({ pasangWidgetAktif: event.target.checked })
              }
              className="h-4 w-4 rounded border-[var(--fk-border-default)]"
            />
            Pasang Widget Lead Capture Marketing (masuk CRM &amp; Kanban Sales)
          </label>
        </Card>

        <Card flat className="flex flex-col">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
                Pratinjau Langsung Landing Page
              </h2>
              <p className="text-xs text-[var(--fk-text-secondary)]">
                Form widget di bawah aktif: coba isi untuk mengirim prospek langsung ke CRM &amp; Kanban.
              </p>
            </div>
            <div
              role="group"
              aria-label="Ukuran layar pratinjau"
              className="inline-flex rounded-[7px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-0.5"
            >
              {(["desktop", "mobile"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={previewMode === mode}
                  onClick={() => setPreviewMode(mode)}
                  className={`fk-interactive min-h-[28px] rounded-[5px] px-2.5 text-xs font-medium ${
                    previewMode === mode
                      ? "bg-[var(--fk-bg-subtle)] text-[var(--fk-text-primary)]"
                      : "text-[var(--fk-text-secondary)]"
                  }`}
                >
                  {mode === "desktop" ? "Desktop" : "Mobile 375px"}
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-center rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3 sm:p-4">
            <div
              className={`w-full rounded-[10px] border border-[var(--fk-border-default)] bg-white p-5 text-[#111827] transition-all ${
                previewMode === "mobile" ? "max-w-[375px]" : "max-w-full"
              }`}
            >
              <span className="inline-block rounded-[6px] border border-[#cbd5e1] bg-[#f8fafc] px-2.5 py-0.5 text-[11px] font-semibold text-[#334155]">
                {landingPage.badgePromo}
              </span>
              <h3 className="mt-3 text-xl font-bold leading-snug tracking-tight text-[#0f172a] sm:text-2xl">
                {activeHeadline}
              </h3>
              <p className="mt-2 text-[13px] leading-relaxed text-[#475569]">
                {landingPage.subheadline}
              </p>
              <span
                className="mt-4 inline-flex min-h-[38px] items-center rounded-[8px] px-4 text-xs font-semibold text-white"
                style={{ backgroundColor: landingPage.warnaAksen }}
              >
                {landingPage.ctaLabel}
              </span>

              <ul className="mt-5 space-y-1.5 border-t border-[#e2e8f0] pt-4 text-xs text-[#1e293b]">
                {landingPage.manfaat.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <span
                      aria-hidden="true"
                      className="mt-0.5 font-bold"
                      style={{ color: landingPage.warnaAksen }}
                    >
                      ✓
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <blockquote
                className="mt-4 rounded-[6px] bg-[#f8fafc] px-3 py-2.5 text-xs italic text-[#334155]"
                style={{ borderLeft: `3px solid ${landingPage.warnaAksen}` }}
              >
                &ldquo;{landingPage.testimoni}&rdquo;
              </blockquote>

              {landingPage.pasangWidgetAktif && leadWidget.aktif ? (
                <div className="mt-5 rounded-[10px] border border-[#cbd5e1] bg-[#f8fafc] p-4">
                  <p className="text-sm font-semibold text-[#0f172a]">{leadWidget.judul}</p>
                  <p className="mt-0.5 text-xs text-[#475569]">{leadWidget.deskripsi}</p>

                  {leadError ? (
                    <p
                      role="alert"
                      className="mt-2 rounded-[6px] bg-[#fef2f2] px-2.5 py-1.5 text-xs text-[#b91c1c]"
                    >
                      {leadError}
                    </p>
                  ) : null}

                  {leadSuccess ? (
                    <p
                      role="status"
                      className="mt-2 rounded-[6px] bg-[#f0fdf4] px-2.5 py-2 text-xs font-medium text-[#15803d]"
                    >
                      {leadWidget.pesanSukses}
                    </p>
                  ) : null}

                  <form onSubmit={handleWidgetSubmit} className="mt-3 space-y-2">
                    <input
                      type="text"
                      aria-label="Nama lengkap prospek"
                      value={leadName}
                      onChange={(e) => setLeadName(e.target.value)}
                      placeholder="Nama lengkap"
                      className="min-h-[38px] w-full rounded-[7px] border border-[#cbd5e1] bg-white px-3 text-xs text-[#0f172a]"
                    />
                    <input
                      type="tel"
                      aria-label="Nomor WhatsApp prospek"
                      value={leadWa}
                      onChange={(e) => setLeadWa(e.target.value)}
                      placeholder="Nomor WhatsApp (cth: 0812xxxx)"
                      className="min-h-[38px] w-full rounded-[7px] border border-[#cbd5e1] bg-white px-3 text-xs text-[#0f172a]"
                    />
                    {leadWidget.mintaEmail ? (
                      <input
                        type="email"
                        aria-label="Email prospek"
                        value={leadEmail}
                        onChange={(e) => setLeadEmail(e.target.value)}
                        placeholder="Email bisnis"
                        className="min-h-[38px] w-full rounded-[7px] border border-[#cbd5e1] bg-white px-3 text-xs text-[#0f172a]"
                      />
                    ) : null}
                    {leadWidget.mintaPerusahaan ? (
                      <input
                        type="text"
                        aria-label="Nama perusahaan prospek"
                        value={leadCompany}
                        onChange={(e) => setLeadCompany(e.target.value)}
                        placeholder="Nama perusahaan"
                        className="min-h-[38px] w-full rounded-[7px] border border-[#cbd5e1] bg-white px-3 text-xs text-[#0f172a]"
                      />
                    ) : null}
                    <button
                      type="submit"
                      className="min-h-[38px] w-full rounded-[7px] px-4 text-xs font-semibold text-white hover:opacity-95"
                      style={{ backgroundColor: landingPage.warnaAksen }}
                    >
                      {leadWidget.teksTombol}
                    </button>
                  </form>
                </div>
              ) : (
                <p className="mt-4 rounded-[8px] border border-dashed border-[#cbd5e1] p-3 text-center text-xs text-[#64748b]">
                  Widget Lead Capture sedang disembunyikan.
                </p>
              )}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
