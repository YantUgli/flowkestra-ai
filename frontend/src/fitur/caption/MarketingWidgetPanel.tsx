"use client";

import { useMemo, useState, type FormEvent } from "react";
import { buildUtmUrl, buildWidgetEmbedSnippet } from "@/api/growthWorkbench";
import type { LeadWidgetType } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { IconCheck, IconCode, IconCopy, IconQrCode } from "@/komponen/icons";
import { QrCodeSvg } from "@/komponen/QrCodeSvg";
import { TransitionLink } from "@/komponen/TransitionLink";
import { Badge, Button, Card } from "@/komponen/ui";

const WIDGET_TYPES: { key: LeadWidgetType; label: string }[] = [
  { key: "form_inline", label: "Form Inline" },
  { key: "floating_wa", label: "Gelembung WA" },
  { key: "promo_bar", label: "Bar Promo" },
];

export function MarketingWidgetPanel() {
  const {
    activeRole,
    landingPage,
    leadWidget,
    updateLeadWidget,
    submitLeadFromWidget,
    pushToast,
  } = useAppState();

  const canEdit = activeRole === "marketing" || activeRole === "owner";

  const [testName, setTestName] = useState("");
  const [testWa, setTestWa] = useState("");
  const [testMsg, setTestMsg] = useState<string | null>(null);
  const [copiedEmbed, setCopiedEmbed] = useState(false);

  const [utmBase, setUtmBase] = useState(`https://app.flowkestra.example/${landingPage.slug}`);
  const [utmSource, setUtmSource] = useState("instagram");
  const [utmMedium, setUtmMedium] = useState("social");
  const [utmCampaign, setUtmCampaign] = useState(landingPage.slug);
  const [copiedUtm, setCopiedUtm] = useState(false);

  const embedSnippet = useMemo(
    () => buildWidgetEmbedSnippet(landingPage.slug, leadWidget),
    [landingPage.slug, leadWidget],
  );

  const utmUrl = useMemo(
    () =>
      buildUtmUrl({
        baseUrl: utmBase,
        source: utmSource,
        medium: utmMedium,
        campaign: utmCampaign,
      }),
    [utmBase, utmCampaign, utmMedium, utmSource],
  );

  function handleCopyEmbed() {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(embedSnippet);
    }
    setCopiedEmbed(true);
    pushToast("Kode embed widget disalin.");
    setTimeout(() => setCopiedEmbed(false), 1800);
  }

  function handleCopyUtm() {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(utmUrl);
    }
    setCopiedUtm(true);
    pushToast("Tautan UTM disalin.");
    setTimeout(() => setCopiedUtm(false), 1800);
  }

  function handleTestSubmit(event: FormEvent) {
    event.preventDefault();
    const res = submitLeadFromWidget({
      nama: testName,
      kontakWa: testWa,
      sumberLabel: `Widget ${leadWidget.tipe}`,
    });
    if (!res.ok) {
      setTestMsg(res.error ?? "Gagal mengirim lead.");
      return;
    }
    setTestMsg(leadWidget.pesanSukses);
    setTestName("");
    setTestWa("");
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-5 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--fk-border-default)] pb-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--fk-text-primary)]">
                Widget Lead Capture ke CRM &amp; Kanban
              </h2>
              <p className="text-xs text-[var(--fk-text-secondary)]">
                Pengunjung landing page mengisi form ini, data otomatis masuk ke Sales CRM, Inbox WA, &amp; papan Kanban.
              </p>
            </div>
            <Badge tone="plan">{leadWidget.jumlahLeadMasuk} lead masuk</Badge>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {WIDGET_TYPES.map((item) => {
              const active = leadWidget.tipe === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={active}
                  disabled={!canEdit}
                  onClick={() => updateLeadWidget({ tipe: item.key })}
                  className={`fk-interactive min-h-[32px] rounded-[7px] border px-2.5 text-xs font-medium ${
                    active
                      ? "border-[var(--fk-blue-600)] bg-[var(--fk-blue-50)] text-[var(--fk-blue-700)]"
                      : "border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] text-[var(--fk-text-secondary)]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="wg-title" className="mb-1 block text-xs font-semibold">
                Judul widget
              </label>
              <input
                id="wg-title"
                type="text"
                disabled={!canEdit}
                value={leadWidget.judul}
                onChange={(e) => updateLeadWidget({ judul: e.target.value })}
                className="min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px]"
              />
            </div>
            <div>
              <label htmlFor="wg-cta" className="mb-1 block text-xs font-semibold">
                Teks tombol kirim
              </label>
              <input
                id="wg-cta"
                type="text"
                disabled={!canEdit}
                value={leadWidget.teksTombol}
                onChange={(e) => updateLeadWidget({ teksTombol: e.target.value })}
                className="min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="wg-stage" className="mb-1 block text-xs font-semibold">
              Masuk otomatis ke kolom Kanban Sales
            </label>
            <select
              id="wg-stage"
              disabled={!canEdit}
              value={leadWidget.targetTahapKanban}
              onChange={(e) =>
                updateLeadWidget({
                  targetTahapKanban: e.target.value as "prospek" | "kualifikasi",
                })
              }
              className="min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px]"
            >
              <option value="prospek">Prospek (20%)</option>
              <option value="kualifikasi">Kualifikasi (40%)</option>
            </select>
          </div>

          <div className="space-y-2 text-xs">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={leadWidget.pasangDiLandingPage}
                disabled={!canEdit}
                onChange={(e) =>
                  updateLeadWidget({ pasangDiLandingPage: e.target.checked })
                }
                className="h-4 w-4 rounded border-[var(--fk-border-default)]"
              />
              <span>Pasang otomatis di tab Landing Page AI (`/brief`)</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={leadWidget.mintaEmail}
                disabled={!canEdit}
                onChange={(e) => updateLeadWidget({ mintaEmail: e.target.checked })}
                className="h-4 w-4 rounded border-[var(--fk-border-default)]"
              />
              <span>Minta kolom email</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={leadWidget.mintaPerusahaan}
                disabled={!canEdit}
                onChange={(e) => updateLeadWidget({ mintaPerusahaan: e.target.checked })}
                className="h-4 w-4 rounded border-[var(--fk-border-default)]"
              />
              <span>Minta kolom nama perusahaan (cocok untuk B2B)</span>
            </label>
          </div>
        </Card>

        <div className="space-y-4">
          <Card flat>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
                Uji Langsung Widget Lead
              </h2>
              <TransitionLink
                href="/penjualan"
                className="text-xs font-semibold text-[var(--fk-blue-700)] underline underline-offset-2"
              >
                Lihat di CRM &amp; Kanban
              </TransitionLink>
            </div>
            <form onSubmit={handleTestSubmit} className="space-y-2.5">
              <input
                type="text"
                aria-label="Nama uji lead"
                value={testName}
                onChange={(e) => setTestName(e.target.value)}
                placeholder="Nama prospek uji (cth: Andi Wijaya)"
                className="min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px]"
              />
              <input
                type="tel"
                aria-label="Nomor WA uji lead"
                value={testWa}
                onChange={(e) => setTestWa(e.target.value)}
                placeholder="Nomor WhatsApp (cth: 0812xxxx)"
                className="min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px]"
              />
              <Button type="submit" variant="primary" className="w-full">
                {leadWidget.teksTombol}
              </Button>
            </form>
            {testMsg ? (
              <p
                role="status"
                className="mt-2.5 rounded-[7px] border border-[var(--fk-green-200)] bg-[var(--fk-green-50)] px-3 py-2 text-xs text-[var(--fk-green-text)]"
              >
                {testMsg}
              </p>
            ) : null}
          </Card>

          <Card>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--fk-text-primary)]">
                <IconCode className="h-4 w-4 text-[var(--fk-text-secondary)]" />
                <span>Kode Embed Website Eksternal</span>
              </div>
              <Button
                variant="secondary"
                className="min-h-[30px] gap-1 px-2.5 text-xs sm:min-h-[28px]"
                onClick={handleCopyEmbed}
              >
                {copiedEmbed ? (
                  <IconCheck className="h-3.5 w-3.5 text-[var(--fk-green-text)]" />
                ) : (
                  <IconCopy className="h-3.5 w-3.5" />
                )}
                {copiedEmbed ? "Disalin" : "Salin kode"}
              </Button>
            </div>
            <pre className="overflow-x-auto rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3 font-mono text-[11px] leading-relaxed text-[var(--fk-text-primary)]">
              <code>{embedSnippet}</code>
            </pre>
          </Card>
        </div>
      </div>

      <Card>
        <div className="mb-4 flex items-center gap-2 border-b border-[var(--fk-border-default)] pb-3">
          <IconQrCode className="h-4 w-4 text-[var(--fk-text-secondary)]" />
          <div>
            <h2 className="text-base font-semibold text-[var(--fk-text-primary)]">
              Pembuat Tautan UTM &amp; QR Code Promo
            </h2>
            <p className="text-xs text-[var(--fk-text-secondary)]">
              Lacak asal pengunjung iklan dan unduh QR Code SVG untuk kemasan atau poster toko UMKM.
            </p>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_220px]">
          <div className="space-y-3">
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="utm-base" className="mb-1 block text-xs font-semibold">
                  URL tujuan landing page
                </label>
                <input
                  id="utm-base"
                  type="url"
                  value={utmBase}
                  onChange={(e) => setUtmBase(e.target.value)}
                  className="font-numeric min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-xs"
                />
              </div>
              <div>
                <label htmlFor="utm-src" className="mb-1 block text-xs font-semibold">
                  Sumber (utm_source)
                </label>
                <input
                  id="utm-src"
                  type="text"
                  value={utmSource}
                  onChange={(e) => setUtmSource(e.target.value)}
                  placeholder="instagram"
                  className="min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-xs"
                />
              </div>
              <div>
                <label htmlFor="utm-med" className="mb-1 block text-xs font-semibold">
                  Medium (utm_medium)
                </label>
                <input
                  id="utm-med"
                  type="text"
                  value={utmMedium}
                  onChange={(e) => setUtmMedium(e.target.value)}
                  placeholder="social / cpc / qr"
                  className="min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="utm-cmp" className="mb-1 block text-xs font-semibold">
                  Nama campaign (utm_campaign)
                </label>
                <input
                  id="utm-cmp"
                  type="text"
                  value={utmCampaign}
                  onChange={(e) => setUtmCampaign(e.target.value)}
                  className="min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="font-numeric min-w-0 break-all text-xs text-[var(--fk-text-primary)]">
                {utmUrl}
              </p>
              <Button
                variant="secondary"
                className="min-h-[32px] shrink-0 gap-1 px-2.5 text-xs sm:min-h-[28px]"
                onClick={handleCopyUtm}
              >
                {copiedUtm ? (
                  <IconCheck className="h-3.5 w-3.5 text-[var(--fk-green-text)]" />
                ) : (
                  <IconCopy className="h-3.5 w-3.5" />
                )}
                {copiedUtm ? "Disalin" : "Salin URL"}
              </Button>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-4">
            <QrCodeSvg
              value={utmUrl}
              label={`QR Code untuk tautan ${utmUrl}`}
              sizePx={148}
              downloadFilename={`qr-${utmCampaign || "promo"}.svg`}
            />
          </div>
        </div>
      </Card>
    </div>
  );
}
