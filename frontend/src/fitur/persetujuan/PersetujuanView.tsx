"use client";

import { useState } from "react";
import { computeBriefVersionDiff } from "@/api/briefChatEngine";
import {
  ASSET_STATUS_META,
  BRIEF_STATUS_META,
  formatNumberId,
  formatRupiah,
  MOCK_ERROR_SAMPLE,
} from "@/api/mock";
import { calculateQuotationTotals } from "@/api/roleModules";
import { useAppState } from "@/komponen/AppContext";
import { IconCheck } from "@/komponen/icons";
import { TransitionLink } from "@/komponen/TransitionLink";
import {
  Badge,
  Button,
  Card,
  DataStateView,
  PageHeader,
  RoleNotice,
  WorkspaceTabs,
} from "@/komponen/ui";

const QUICK_OWNER_NOTES = [
  "Anggaran perlu ditinjau ulang",
  "Turunkan target order ke 40",
  "Perjelas jadwal mulai & selesai",
];

export function PersetujuanView() {
  const {
    activeRole,
    setActiveRole,
    campaigns,
    activeCampaignId,
    selectCampaign,
    mvpFocusMode,
    briefs,
    activeBriefIndex,
    setActiveBriefIndex,
    decideBrief,
    createNewBriefVersion,
    briefAiFeasibility,
    creativeAssets,
    updateCreativeAssetStatus,
    captionAsset,
    salesQuotations,
    convertQuotationToInvoice,
    invoices,
    markInvoicePaid,
    leadWidget,
    waGateway,
    landingPage,
    automationRules,
    toggleAutomationRule,
    runCopilotPrompt,
    viewMode,
    setViewMode,
  } = useAppState();
  const [note, setNote] = useState("");
  const [activeTab, setActiveTab] = useState<"brief" | "antrean" | "automasi">("brief");
  const [errorText, setErrorText] = useState<string | null>(null);

  const pendingAssets = creativeAssets.filter((a) => a.status === "menunggu_tinjau");
  const pendingQuotes = salesQuotations.filter((q) => q.status === "terkirim");
  const overdueInvoices = invoices.filter((i) => i.status === "jatuh_tempo");
  const captionNeedsAction = captionAsset.status === "ditahan" || captionAsset.status === "lolos";
  const crossQueueCount =
    pendingAssets.length +
    pendingQuotes.length +
    overdueInvoices.length +
    (captionNeedsAction ? 1 : 0);

  const brief = briefs[activeBriefIndex] ?? briefs[0];
  const isOwner = activeRole === "owner";
  const isKreatif = activeRole === "kreatif";
  const statusMeta = BRIEF_STATUS_META[brief.status];

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Persetujuan brief"
          description="Owner memeriksa target dan diskon sebelum brief dijalankan tim lain."
        />
        <DataStateView
          mode={viewMode}
          title="persetujuan brief"
          loadingLabel="versi brief"
          emptyTitle="Belum ada brief menunggu keputusan"
          emptyDescription="Brief muncul di sini setelah Tim Kreatif melengkapi seluruh isian wajib dan mengajukannya."
          emptyActionLabel="Kembali"
          onEmptyAction={() => setViewMode("normal")}
          errorCode={MOCK_ERROR_SAMPLE.error.kode}
          errorMessage={MOCK_ERROR_SAMPLE.error.pesan}
          onRetry={() => setViewMode("normal")}
        />
      </>
    );
  }

  function handleDecision(decision: "setujui" | "revisi" | "tolak") {
    const res = decideBrief(decision, note);
    if (!res.ok) {
      setErrorText(res.error ?? "Keputusan gagal diproses.");
      return;
    }
    setErrorText(null);
    setNote("");
  }

  function handleNewVersion() {
    const res = createNewBriefVersion();
    if (!res.ok) {
      setErrorText(res.error ?? "Tidak dapat membuat versi baru.");
      return;
    }
    setErrorText(null);
  }

  return (
    <>
      <PageHeader
        title="Persetujuan brief"
        description="Perubahan setelah disetujui selalu menjadi versi baru dan wajib ditinjau ulang."
        actions={
          <>
            <Button
              variant="ai"
              onClick={() =>
                runCopilotPrompt(
                  "/persetujuan",
                  "Tinjau kelayakan dan risiko diskon brief aktif untuk Owner",
                )
              }
            >
              <span>Ringkas kelayakan AI</span>
            </Button>
            <Button variant="secondary" disabled={!isKreatif} onClick={handleNewVersion}>
              Buat versi baru
            </Button>
          </>
        }
      />

      <RoleNotice
        activeRole={activeRole}
        allowedRoles={["owner"]}
        actionLabel="menyetujui, meminta revisi, atau menolak brief"
        onSwitchRole={setActiveRole}
      />

      {errorText ? (
        <div
          role="alert"
          className="mb-5 rounded-[12px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] px-4 py-3 text-sm text-[var(--fk-red-700)]"
        >
          {errorText}
        </div>
      ) : null}

      <WorkspaceTabs
        idPrefix="persetujuan"
        label="Bagian pusat persetujuan"
        activeTab={mvpFocusMode ? "brief" : activeTab}
        onChange={setActiveTab}
        tabs={
          mvpFocusMode
            ? [{ key: "brief", label: "Persetujuan Brief" }]
            : [
                { key: "brief", label: "Persetujuan Brief" },
                { key: "antrean", label: "Antrean Lintas Divisi (Usulan)", count: crossQueueCount },
                { key: "automasi", label: "Aturan Automasi (Usulan)" },
              ]
        }
      />

      {activeTab === "automasi" ? (
        <div role="tabpanel" aria-labelledby="persetujuan-tab-automasi" className="space-y-4">
          <Card flat className="p-0 sm:p-0">
            <div className="grid grid-cols-1 divide-y divide-[var(--fk-border-default)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              <div className="px-5 py-3.5">
                <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                  Lead masuk dari Widget
                </p>
                <p className="font-numeric mt-1 text-xl font-medium text-[var(--fk-text-primary)]">
                  {leadWidget.jumlahLeadMasuk}
                </p>
              </div>
              <div className="px-5 py-3.5">
                <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                  Gateway WA ({waGateway.engine})
                </p>
                <p className="mt-1 text-sm font-semibold text-[var(--fk-text-primary)]">
                  {waGateway.status === "terhubung"
                    ? "Terhubung"
                    : waGateway.status === "menunggu_qr"
                      ? "Menunggu QR"
                      : "Terputus"}
                </p>
              </div>
              <div className="px-5 py-3.5">
                <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                  Landing Page AI
                </p>
                <p className="mt-1 text-sm font-semibold text-[var(--fk-text-primary)]">
                  /{landingPage.slug} ({landingPage.status === "terbit" ? "Terbit" : "Draf"})
                </p>
              </div>
            </div>
          </Card>

          <Card className="divide-y divide-[var(--fk-border-default)] p-0 sm:p-0">
            {[
              {
                key: "widgetKeKanbanOtomatis" as const,
                judul: "Widget Lead Capture otomatis buat kartu Kanban Sales",
                desc: "Setiap prospek yang mengisi form di Landing Page AI atau kode embed langsung muncul di CRM, Inbox WA, dan papan Kanban.",
              },
              {
                key: "waWebhookSinkronKontak" as const,
                judul: "Webhook WhatsApp masuk otomatis sinkron ke kontak CRM",
                desc: "Saat pesan webhook diterima dari WAHA/Evolution API/Baileys, nama pengirim dicatat sebagai kontak CRM.",
              },
              {
                key: "invoiceLunasKeArusKas" as const,
                judul: "Invoice ditandai lunas otomatis tercatat di Arus Kas",
                desc: "Saat Finance/Owner menandai lunas faktur, nominal otomatis ditambahkan ke kas masuk kategori Penjualan.",
              },
            ].map((rule) => {
              const on = automationRules[rule.key];
              return (
                <div
                  key={rule.key}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-[13px] font-semibold text-[var(--fk-text-primary)]">
                      {rule.judul}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                      {rule.desc}
                    </p>
                  </div>
                  <Button
                    variant={on ? "primary" : "secondary"}
                    disabled={!isOwner}
                    aria-pressed={on}
                    className="min-h-[34px] shrink-0 px-3 text-xs sm:min-h-[32px]"
                    onClick={() => toggleAutomationRule(rule.key)}
                  >
                    {on ? "Aktif" : "Nonaktif"}
                  </Button>
                </div>
              );
            })}

            <div className="flex flex-col gap-2 bg-[var(--fk-bg-secondary)] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-[13px] font-semibold text-[var(--fk-text-primary)]">
                  Batas Keamanan NFR-01: Persetujuan &amp; Kirim Pesan Tetap Manual
                </p>
                <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                  AI tidak pernah menyetujui brief, mengirim WhatsApp massal, atau mengunggah konten tanpa klik manusia.
                </p>
              </div>
              <Badge tone="growth">Terkunci Aktif</Badge>
            </div>
          </Card>
        </div>
      ) : activeTab === "antrean" ? (
        <div
          role="tabpanel"
          aria-labelledby="persetujuan-tab-antrean"
          className="space-y-4"
        >
          <Card>
            <h2 className="mb-3 text-sm font-semibold text-[var(--fk-text-primary)]">
              Aset Kreatif Menunggu Tinjauan ({pendingAssets.length})
            </h2>
            {pendingAssets.length === 0 ? (
              <p className="text-xs text-[var(--fk-text-secondary)]">
                Semua aset kreatif sudah ditinjau.
              </p>
            ) : (
              <div className="divide-y divide-[var(--fk-border-default)] rounded-[8px] border border-[var(--fk-border-default)]">
                {pendingAssets.map((asset) => (
                  <div
                    key={asset.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-3.5 text-[13px]"
                  >
                    <div>
                      <p className="font-semibold text-[var(--fk-text-primary)]">
                        {asset.judul} ({asset.versi})
                      </p>
                      <p className="text-xs text-[var(--fk-text-secondary)]">
                        {asset.format} · {asset.kanal}
                      </p>
                    </div>
                    <Button
                      variant="primary"
                      disabled={!isOwner}
                      className="min-h-[32px] px-3 text-xs sm:min-h-[30px]"
                      onClick={() => updateCreativeAssetStatus(asset.id, "siap_pakai")}
                    >
                      Setujui aset
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
                  Status Caption Marketing
                </h2>
                <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                  {captionAsset.id} · Diskon {captionAsset.diskon_persen}%
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={ASSET_STATUS_META[captionAsset.status].tone}>
                  {ASSET_STATUS_META[captionAsset.status].label}
                </Badge>
                <TransitionLink
                  href="/caption"
                  className="fk-interactive inline-flex min-h-[32px] items-center rounded-[7px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-xs font-medium text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-subtle)] sm:min-h-[30px]"
                >
                  Buka Konten
                </TransitionLink>
              </div>
            </div>
          </Card>

          <Card>
            <h2 className="mb-3 text-sm font-semibold text-[var(--fk-text-primary)]">
              Penawaran Sales Menunggu Tagihan ({pendingQuotes.length})
            </h2>
            {pendingQuotes.length === 0 ? (
              <p className="text-xs text-[var(--fk-text-secondary)]">
                Tidak ada penawaran terkirim yang menunggu konversi tagihan.
              </p>
            ) : (
              <div className="divide-y divide-[var(--fk-border-default)] rounded-[8px] border border-[var(--fk-border-default)]">
                {pendingQuotes.map((qt) => (
                  <div
                    key={qt.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-3.5 text-[13px]"
                  >
                    <div>
                      <p className="font-semibold text-[var(--fk-text-primary)]">
                        {qt.nomor} · {qt.pelanggan}
                      </p>
                      <p className="font-numeric text-xs text-[var(--fk-text-secondary)]">
                        {formatRupiah(calculateQuotationTotals(qt).total)} · {qt.terminPembayaran}
                      </p>
                    </div>
                    <Button
                      variant="primary"
                      disabled={!isOwner}
                      className="min-h-[32px] px-3 text-xs sm:min-h-[30px]"
                      onClick={() => convertQuotationToInvoice(qt.id)}
                    >
                      Konversi ke tagihan
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <h2 className="mb-3 text-sm font-semibold text-[var(--fk-text-primary)]">
              Tagihan Finance Jatuh Tempo ({overdueInvoices.length})
            </h2>
            {overdueInvoices.length === 0 ? (
              <p className="text-xs text-[var(--fk-text-secondary)]">
                Tidak ada tagihan jatuh tempo.
              </p>
            ) : (
              <div className="divide-y divide-[var(--fk-border-default)] rounded-[8px] border border-[var(--fk-border-default)]">
                {overdueInvoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-3.5 text-[13px]"
                  >
                    <div>
                      <p className="font-semibold text-[var(--fk-text-primary)]">
                        {inv.nomor} · {inv.pelanggan}
                      </p>
                      <p className="font-numeric text-xs text-[var(--fk-red-700)]">
                        {formatRupiah(inv.totalRupiah)} · Jatuh tempo {inv.jatuhTempo}
                      </p>
                    </div>
                    <Button
                      variant="primary"
                      disabled={!isOwner}
                      className="min-h-[32px] px-3 text-xs sm:min-h-[30px]"
                      onClick={() => markInvoicePaid(inv.id)}
                    >
                      Tandai lunas
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      ) : (
      <>
      {/* Automatic Rule Inspection Strip */}
      <div className="mb-5 flex flex-wrap gap-2">
        {[
          {
            label: `Diskon ${brief.isi.diskon_persen ?? 0}% ≤ batas ${brief.hitungan.batas_diskon_persen}%`,
            ok:
              brief.isi.diskon_persen === null ||
              brief.isi.diskon_persen <= brief.hitungan.batas_diskon_persen,
          },
          {
            label: brief.isi.anggaran_rupiah ? "Anggaran terisi" : "Anggaran belum diisi",
            ok: Boolean(brief.isi.anggaran_rupiah && brief.isi.anggaran_rupiah > 0),
          },
          {
            label: brief.hitungan.bisa_diajukan ? "Isian wajib lengkap" : "Masih ada isian kosong",
            ok: brief.hitungan.bisa_diajukan,
          },
        ].map((rule) => (
          <span
            key={rule.label}
            className={`inline-flex items-center gap-1.5 rounded-[7px] border px-2.5 py-1 text-xs font-medium ${
              rule.ok
                ? "border-[var(--fk-green-200)] bg-[var(--fk-green-50)] text-[var(--fk-green-text)]"
                : "border-[var(--fk-red-200)] bg-[var(--fk-red-50)] text-[var(--fk-red-700)]"
            }`}
          >
            {rule.ok ? <IconCheck className="h-3 w-3" /> : <span aria-hidden="true">!</span>}
            <span>{rule.label}</span>
          </span>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="persetujuan-campaign-select" className="text-xs font-semibold text-[var(--fk-text-secondary)]">
            Campaign:
          </label>
          <select
            id="persetujuan-campaign-select"
            value={activeCampaignId}
            onChange={(e) => selectCampaign(e.target.value)}
            className="min-h-[34px] rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-[13px] font-medium text-[var(--fk-text-primary)]"
          >
            {campaigns.map((camp) => (
              <option key={camp.id} value={camp.id}>
                {camp.nama} ({camp.status})
              </option>
            ))}
          </select>
        </div>
        <p className="text-xs text-[var(--fk-text-secondary)]">
          Saat versi baru disetujui, versi sebelumnya otomatis menjadi Digantikan dan aset belum terpakai menjadi Kedaluwarsa.
        </p>
      </div>

      <div
        className="mb-5 inline-flex flex-wrap gap-1 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)] p-0.5"
        role="tablist"
        aria-label="Versi brief"
      >
        {briefs.map((item, index) => {
          const active = index === activeBriefIndex;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveBriefIndex(index)}
              className={`fk-interactive inline-flex min-h-[34px] items-center gap-2 rounded-[6px] px-3 text-[13px] font-medium ${
                active
                  ? "bg-[var(--fk-bg-card)] text-[var(--fk-text-primary)]"
                  : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
              }`}
            >
              <span className="font-numeric">v{item.versi}</span>
              <span>{BRIEF_STATUS_META[item.status].label}</span>
            </button>
          );
        })}
      </div>

      <div className="space-y-6">
        {activeBriefIndex > 0 ? (() => {
          const prevBrief = briefs[activeBriefIndex - 1];
          const diffRows = computeBriefVersionDiff(prevBrief, brief);
          return (
            <Card flat>
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
                  Perubahan dari v{prevBrief.versi} ke v{brief.versi}
                </h2>
                <Badge tone={diffRows.length > 0 ? "plan" : "neutral"}>
                  {diffRows.length} kolom berubah
                </Badge>
              </div>
              {diffRows.length === 0 ? (
                <p className="text-xs text-[var(--fk-text-secondary)]">
                  Belum ada perubahan nilai dari v{prevBrief.versi} ke v{brief.versi}.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] text-[var(--fk-text-secondary)]">
                      <tr>
                        <th scope="col" className="px-3 py-2 font-medium">Kolom</th>
                        <th scope="col" className="px-3 py-2 font-medium">v{prevBrief.versi}</th>
                        <th scope="col" className="px-3 py-2 font-medium">v{brief.versi}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--fk-border-default)]">
                      {diffRows.map((row) => (
                        <tr key={row.field}>
                          <td className="px-3 py-2 font-medium capitalize text-[var(--fk-text-primary)]">
                            {row.label}
                          </td>
                          <td className="font-numeric px-3 py-2 text-[var(--fk-text-secondary)]">
                            {row.before}
                          </td>
                          <td className="font-numeric px-3 py-2 font-semibold text-[var(--fk-blue-700)]">
                            {row.after}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          );
        })() : null}

        {briefAiFeasibility ? (
          <Card className="border-[var(--fk-border-strong)] bg-[var(--fk-bg-highlight)]">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--fk-text-primary)]">
              <span>Ringkasan kelayakan AI</span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-[var(--fk-text-primary)]">
              {briefAiFeasibility}
            </p>
          </Card>
        ) : null}
        <Card>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-[var(--fk-text-primary)]">
                {brief.isi.nama_campaign ?? "Draf brief"}
              </h2>
              <p className="font-numeric text-xs text-[var(--fk-text-secondary)]">
                Versi {brief.versi} · {brief.id}
              </p>
            </div>
            <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
          </div>

          <dl className="grid gap-5 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-[var(--fk-text-secondary)]">Harga promo</dt>
              <dd className="font-numeric mt-1 text-lg font-semibold text-[var(--fk-text-primary)]">
                {formatRupiah(brief.hitungan.harga_promo)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--fk-text-secondary)]">Anggaran</dt>
              <dd className="font-numeric mt-1 text-lg font-semibold text-[var(--fk-text-primary)]">
                {formatRupiah(brief.isi.anggaran_rupiah)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--fk-text-secondary)]">Batas diskon Sales</dt>
              <dd className="font-numeric mt-1 text-lg font-semibold text-[var(--fk-text-primary)]">
                {brief.isi.diskon_sales_maks_persen !== null
                  ? `${brief.isi.diskon_sales_maks_persen}%`
                  : "Belum diisi"}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--fk-text-secondary)]">Target jangkauan</dt>
              <dd className="font-numeric mt-1 text-base font-medium text-[var(--fk-text-primary)]">
                {formatNumberId(brief.isi.target_reach)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--fk-text-secondary)]">Target klik WA</dt>
              <dd className="font-numeric mt-1 text-base font-medium text-[var(--fk-text-primary)]">
                {formatNumberId(brief.isi.target_klik_wa)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--fk-text-secondary)]">Target pesanan</dt>
              <dd className="font-numeric mt-1 text-base font-medium text-[var(--fk-text-primary)]">
                {formatNumberId(brief.isi.target_order)}
              </dd>
            </div>
          </dl>

          {brief.catatan || brief.diputuskan_oleh ? (
            <div className="mt-5 border-t border-[var(--fk-border-default)] pt-4 text-sm">
              {brief.catatan ? (
                <p className="text-[var(--fk-text-primary)]">{brief.catatan}</p>
              ) : null}
              {brief.diputuskan_oleh ? (
                <p className="font-numeric mt-1 text-xs text-[var(--fk-text-secondary)]">
                  Oleh ID: {brief.diputuskan_oleh}
                </p>
              ) : null}
            </div>
          ) : null}
        </Card>

        <Card flat>
          <h2 className="text-base font-bold text-[var(--fk-text-primary)]">
            Keputusan Owner
          </h2>
          <p className="mt-1 text-sm text-[var(--fk-text-secondary)]">
            Catatan wajib diisi saat meminta revisi atau menolak (maksimal 1.000 karakter).
          </p>

          <label
            htmlFor="owner-note"
            className="mt-4 block text-sm font-semibold text-[var(--fk-text-primary)]"
          >
            Catatan
          </label>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {QUICK_OWNER_NOTES.map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={!isOwner}
                onClick={() => setNote(preset)}
                className="fk-interactive min-h-[30px] rounded-[6px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-2.5 text-xs text-[var(--fk-text-secondary)] hover:border-[var(--fk-border-strong)] hover:text-[var(--fk-text-primary)] disabled:opacity-50"
              >
                {preset}
              </button>
            ))}
          </div>
          <textarea
            id="owner-note"
            rows={3}
            maxLength={1000}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            disabled={!isOwner}
            placeholder="Contoh: Target order diturunkan ke 40"
            className="mt-1.5 w-full rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-3 text-sm text-[var(--fk-text-primary)] disabled:bg-[var(--fk-bg-secondary)]"
          />
          <p className="font-numeric mt-1 text-right text-xs text-[var(--fk-text-secondary)]">
            {note.length} / 1.000
          </p>

          <div className="mt-4 flex flex-wrap gap-2.5">
            <Button
              variant="primary"
              disabled={!isOwner}
              onClick={() => handleDecision("setujui")}
            >
              Setujui brief
            </Button>
            <Button
              variant="secondary"
              disabled={!isOwner}
              onClick={() => handleDecision("revisi")}
            >
              Minta revisi
            </Button>
            <Button
              variant="danger"
              disabled={!isOwner}
              onClick={() => handleDecision("tolak")}
            >
              Tolak brief
            </Button>
          </div>
        </Card>
      </div>
      </>
      )}
    </>
  );
}
