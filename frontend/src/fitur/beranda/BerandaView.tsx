"use client";

import Link from "next/link";
import {
  ASSET_STATUS_META,
  BRIEF_STATUS_META,
  EVALUATION_STATUS_META,
  formatNumberId,
  formatRupiah,
  MOCK_ERROR_SAMPLE,
  ROLE_META,
} from "@/api/mock";
import { useAppState } from "@/komponen/AppContext";
import { Badge, Card, DataStateView, PageHeader } from "@/komponen/ui";

export function BerandaView() {
  const {
    activeRole,
    briefs,
    activeBriefIndex,
    captionAsset,
    evaluation,
    logs,
    profile,
    salesMessage,
    sisaProsesAi,
    viewMode,
    setViewMode,
  } = useAppState();

  const currentBrief = briefs[activeBriefIndex] ?? briefs[0];
  const briefMeta = BRIEF_STATUS_META[currentBrief.status];
  const captionMeta = ASSET_STATUS_META[captionAsset.status];
  const salesMeta = ASSET_STATUS_META[salesMessage.status];
  const tofu = evaluation.tahap.find((item) => item.tahap === "TOFU");

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Ringkasan campaign"
          description="Pantau status setiap tahap campaign dari satu brief yang sama."
        />
        <DataStateView
          mode={viewMode}
          title="ringkasan campaign"
          loadingLabel="ringkasan campaign"
          emptyTitle="Belum ada campaign yang berjalan"
          emptyDescription="Mulai dari profil perusahaan yang sudah dikonfirmasi Owner, lalu susun brief pertama di halaman Brief & Chat."
          emptyActionLabel="Buka Brief & Chat"
          onEmptyAction={() => setViewMode("normal")}
          errorCode={MOCK_ERROR_SAMPLE.error.kode}
          errorMessage={MOCK_ERROR_SAMPLE.error.pesan}
          onRetry={() => setViewMode("normal")}
        />
      </>
    );
  }

  const stages = [
    {
      step: "1",
      title: "Profil perusahaan",
      detail: `${profile.bagian.filter((b) => !b.nilai.startsWith("Belum diisi")).length} dari ${profile.bagian.length} informasi terisi (acuan contoh §8.3)`,
      statusLabel: profile.status === "dikonfirmasi" ? "Dikonfirmasi" : "Draf",
      tone: profile.status === "dikonfirmasi" ? ("growth" as const) : ("neutral" as const),
      href: "/profil",
      cta: "Lihat profil",
    },
    {
      step: "2",
      title: `Brief: ${currentBrief.isi.nama_campaign ?? "Tanpa nama"} (v${currentBrief.versi})`,
      detail:
        currentBrief.hitungan.bagian_kosong.length > 0
          ? "Anggaran belum diisi sehingga belum bisa diajukan ke Owner."
          : `Anggaran ${formatRupiah(currentBrief.isi.anggaran_rupiah)}, harga promo ${formatRupiah(currentBrief.hitungan.harga_promo)}.`,
      statusLabel: briefMeta.label,
      tone: briefMeta.tone,
      href: "/brief",
      cta: "Lengkapi brief",
    },
    {
      step: "3",
      title: "Persetujuan Owner",
      detail:
        currentBrief.status === "disetujui"
          ? `Brief versi ${currentBrief.versi} sudah disetujui dan siap dipakai tim.`
          : "Tim Marketing dan Sales menunggu brief berstatus disetujui.",
      statusLabel: currentBrief.status === "diajukan" ? "Perlu keputusan" : briefMeta.label,
      tone: currentBrief.status === "diajukan" ? ("plan" as const) : briefMeta.tone,
      href: "/persetujuan",
      cta: "Tinjau brief",
    },
    {
      step: "4",
      title: "Caption konten (TOFU)",
      detail:
        captionAsset.status === "ditahan"
          ? captionAsset.pelanggaran[0]?.pesan ?? "Ada pelanggaran aturan brief."
          : "Caption sudah sesuai aturan diskon campaign.",
      statusLabel: captionMeta.label,
      tone: captionMeta.tone,
      href: "/caption",
      cta: captionAsset.status === "ditahan" ? "Perbaiki caption" : "Buka caption",
    },
    {
      step: "5",
      title: "Pesan penjualan (BOFU)",
      detail: `Pesan untuk ${salesMessage.pelanggan ?? "pelanggan"} dengan diskon ${salesMessage.diskon_persen}%. WhatsApp dibuka manual oleh Sales.`,
      statusLabel: salesMeta.label,
      tone: salesMeta.tone,
      href: "/penjualan",
      cta: "Buka penjualan",
    },
    {
      step: "6",
      title: "Evaluasi campaign Desember",
      detail: tofu
        ? `Jangkauan ${formatNumberId(tofu.hasil)} dari target ${formatNumberId(tofu.target)}. Omzet ${formatRupiah(evaluation.omzet)}.`
        : `Omzet ${formatRupiah(evaluation.omzet)}.`,
      statusLabel: tofu ? EVALUATION_STATUS_META[tofu.status].label : "Selesai",
      tone: tofu ? EVALUATION_STATUS_META[tofu.status].tone : ("neutral" as const),
      href: "/evaluasi",
      cta: "Lihat evaluasi",
    },
  ];

  return (
    <>
      <PageHeader
        title="Ringkasan campaign"
        description="Satu alur kerja dari profil perusahaan sampai evaluasi campaign Desember (data contoh Rancangan Teknis Bagian 8.3)."
        actions={
          <Link
            href="/brief"
            className="inline-flex min-h-[44px] items-center justify-center rounded-[12px] bg-[var(--fk-green-700)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--fk-green-800)]"
          >
            Buka Brief &amp; Chat
          </Link>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Lit focus region: the 6-stage campaign orchestration flow */}
        <Card className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-[var(--fk-text-primary)]">
                Alur demo Flowkestra
              </h2>
              <p className="text-sm text-[var(--fk-text-secondary)]">
                Pilih satu tahap untuk memeriksa atau mencoba perubahan simulasi.
              </p>
            </div>
            <Badge tone="plan">6 tahap</Badge>
          </div>

          <ol className="divide-y divide-[var(--fk-border-default)]">
            {stages.map((item) => (
              <li
                key={item.step}
                className="flex flex-col gap-3 py-4 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="font-numeric mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] text-xs font-medium text-[var(--fk-text-primary)]"
                  >
                    {item.step}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-sans text-sm font-semibold text-[var(--fk-text-primary)]">
                        {item.title}
                      </h3>
                      <Badge tone={item.tone}>{item.statusLabel}</Badge>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-[var(--fk-text-secondary)]">
                      {item.detail}
                    </p>
                  </div>
                </div>
                <Link
                  href={item.href}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[12px] border border-[var(--fk-border-default)] bg-white px-3.5 text-sm font-semibold text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-secondary)]"
                >
                  {item.cta}
                </Link>
              </li>
            ))}
          </ol>
        </Card>

        {/* Right rail: active role context + recent activity */}
        <div className="min-w-0 space-y-6">
          <Card dark>
            <p className="text-xs font-semibold tracking-[0.06em] text-[var(--fk-deep-ink-muted)] uppercase">
              Ruang peran aktif
            </p>
            <h2 className="mt-2 text-xl font-bold text-white">
              {ROLE_META[activeRole].label}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#CBD5E1]">
              {ROLE_META[activeRole].ringkasan}
            </p>
            <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-[var(--fk-deep-ink-border)] pt-4">
              <div>
                <dt className="text-xs text-[var(--fk-deep-ink-muted)]">Kuota AI</dt>
                <dd className="font-numeric mt-1 text-xl font-medium text-white">
                  {sisaProsesAi}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--fk-deep-ink-muted)]">Harga promo</dt>
                <dd className="font-numeric mt-1 text-xl font-medium text-white">
                  {formatRupiah(currentBrief.hitungan.harga_promo)}
                </dd>
              </div>
            </dl>
            <p className="mt-4 text-xs leading-relaxed text-[var(--fk-deep-ink-muted)]">
              Ganti peran lewat menu di bagian bawah sidebar untuk melihat tampilan Owner,
              Tim Kreatif, Tim Marketing, dan Tim Sales.
            </p>
          </Card>

          <Card>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--fk-text-primary)]">
                Aktivitas terbaru
              </h2>
              <Link
                href="/riwayat"
                className="text-xs font-semibold text-[var(--fk-blue-600)] hover:underline"
              >
                Lihat semua
              </Link>
            </div>
            <ul className="space-y-3">
              {logs.slice(0, 4).map((entry) => (
                <li
                  key={entry.id}
                  className="border-b border-[var(--fk-border-default)] pb-3 last:border-0 last:pb-0"
                >
                  <p className="text-sm text-[var(--fk-text-primary)]">{entry.aksi}</p>
                  <p className="font-numeric mt-1 text-xs text-[var(--fk-text-secondary)]">
                    {entry.pelaku} · {entry.waktu}
                  </p>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
