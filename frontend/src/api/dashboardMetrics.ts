import type {
  BusinessWorkspace,
  DashboardRangeKey,
  EvaluationStatus,
} from "./types.ts";

export interface TrendPoint {
  label: string;
  klikWa: number;
  order: number;
}

export interface PeriodTrendResult {
  title: string;
  subtitle: string;
  isDerivedBreakdown: boolean;
  totalClicks: number;
  totalOrders: number;
  points: TrendPoint[];
}

export interface FunnelComparisonPoint {
  tahap: string;
  label: string;
  capaianPersen: number;
  targetPersen: 100;
  hasil: number;
  target: number;
  status: EvaluationStatus;
}

export interface DashboardActionRow {
  id: string;
  item: string;
  keterangan: string;
  tahap: string;
  statusLabel: string;
  statusTone: "plan" | "ai" | "alert" | "growth" | "neutral";
  prioritasSkor: number;
  href: string;
  ctaLabel: string;
  aiPrompt: string | null;
}

/**
 * Distributes an integer total across buckets using fixed weights so that
 * the rounded sum always reconciles strictly to `total`.
 */
function allocateIntegerTotal(total: number, weights: number[]): number[] {
  const safeTotal = Math.max(0, Math.round(total));
  if (weights.length === 0) return [];
  const weightSum = weights.reduce((acc, w) => acc + Math.max(0, w), 0);
  if (safeTotal === 0 || weightSum === 0) {
    return weights.map(() => 0);
  }
  const raw = weights.map((w) => (safeTotal * Math.max(0, w)) / weightSum);
  const floors = raw.map((val) => Math.floor(val));
  let remainder = safeTotal - floors.reduce((acc, val) => acc + val, 0);

  const byFraction = raw
    .map((val, idx) => ({ idx, frac: val - floors[idx] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < byFraction.length && remainder > 0; i += 1) {
    floors[byFraction[i].idx] += 1;
    remainder -= 1;
  }
  return floors;
}

export function buildPeriodTrendSeries(
  ws: BusinessWorkspace,
  range: DashboardRangeKey,
): PeriodTrendResult {
  const brief = ws.briefs[ws.activeBriefIndex] ?? ws.briefs[0];
  const recordedClicks =
    ws.evaluation.tahap.find((t) => t.ukuran === "klik_wa")?.hasil ?? 0;
  const recordedOrders =
    ws.evaluation.tahap.find((t) => t.ukuran === "order")?.hasil ?? 0;

  if (range === "1d") {
    const readyFollowUp = ws.customers.filter(
      (c) => c.segmen === "waktunya_beli",
    ).length;
    const openTasks = ws.tasks.filter((t) => !t.selesai).length;
    const followSeries = allocateIntegerTotal(readyFollowUp, [2, 2, 1, 1]);
    const taskSeries = allocateIntegerTotal(openTasks, [3, 2, 2, 1]);
    const labels = ["09:00", "12:00", "15:00", "18:00"];
    return {
      title: "Antrean follow-up & tugas hari ini",
      subtitle:
        "CSV order harian belum terhubung; grafik menampilkan sebaran antrean aktif saat ini.",
      isDerivedBreakdown: true,
      totalClicks: readyFollowUp,
      totalOrders: openTasks,
      points: labels.map((label, idx) => ({
        label,
        klikWa: followSeries[idx] ?? 0,
        order: taskSeries[idx] ?? 0,
      })),
    };
  }

  if (range === "7d") {
    const targetClicks = brief?.isi.target_klik_wa ?? 0;
    const targetOrders = brief?.isi.target_order ?? 0;
    const weights = [0.9, 1.15, 1.35, 1.2, 1.1, 0.85, 0.75];
    const clicks = allocateIntegerTotal(targetClicks, weights);
    const orders = allocateIntegerTotal(targetOrders, [0.7, 0.95, 1.25, 1.3, 1.2, 0.9, 0.8]);
    const labels = ["H1", "H2", "H3", "H4", "H5", "H6", "H7"];
    return {
      title: "Kurva target klik & pesanan (7 hari)",
      subtitle: `Distribusi target draf brief v${brief?.versi ?? 1} (${brief?.isi.kode_promo ?? "promo"}).`,
      isDerivedBreakdown: true,
      totalClicks: targetClicks,
      totalOrders: targetOrders,
      points: labels.map((label, idx) => ({
        label,
        klikWa: clicks[idx] ?? 0,
        order: orders[idx] ?? 0,
      })),
    };
  }

  if (range === "1y") {
    return {
      title: "Akumulasi klik WA & pesanan per kuartal",
      subtitle:
        "Hanya campaign Desember yang tercatat pada Q4; kuartal lain menunggu data riwayat.",
      isDerivedBreakdown: false,
      totalClicks: recordedClicks,
      totalOrders: recordedOrders,
      points: [
        { label: "Q1", klikWa: 0, order: 0 },
        { label: "Q2", klikWa: 0, order: 0 },
        { label: "Q3", klikWa: 0, order: 0 },
        { label: "Q4", klikWa: recordedClicks, order: recordedOrders },
      ],
    };
  }

  const weekClickWeights = [0.19, 0.28, 0.31, 0.22];
  const weekOrderWeights = [0.17, 0.26, 0.33, 0.24];
  const weekClicks = allocateIntegerTotal(recordedClicks, weekClickWeights);
  const weekOrders = allocateIntegerTotal(recordedOrders, weekOrderWeights);
  const labels = ["Minggu 1", "Minggu 2", "Minggu 3", "Minggu 4"];
  return {
    title: "Distribusi klik WA & pesanan per minggu (30 hari)",
    subtitle: "Diturunkan dari total campaign tercatat §8.3 agar jumlahnya cocok 100%.",
    isDerivedBreakdown: true,
    totalClicks: recordedClicks,
    totalOrders: recordedOrders,
    points: labels.map((label, idx) => ({
      label,
      klikWa: weekClicks[idx] ?? 0,
      order: weekOrders[idx] ?? 0,
    })),
  };
}

export function buildFunnelComparisonData(
  ws: BusinessWorkspace,
): FunnelComparisonPoint[] {
  const shortLabels: Record<string, string> = {
    reach: "Reach",
    klik_wa: "Klik WA",
    order: "Pesanan",
  };
  return ws.evaluation.tahap.map((item) => {
    const hasil = item.hasil ?? 0;
    const capaianPersen =
      item.hasil !== null && item.target > 0
        ? Math.round((hasil / item.target) * 100)
        : 0;
    return {
      tahap: item.tahap,
      label: `${item.tahap} (${shortLabels[item.ukuran] ?? item.ukuran})`,
      capaianPersen,
      targetPersen: 100,
      hasil,
      target: item.target,
      status: item.status,
    };
  });
}

const BRIEF_STATUS_LABELS: Record<string, { label: string; tone: DashboardActionRow["statusTone"] }> = {
  draf: { label: "Draf", tone: "neutral" },
  diajukan: { label: "Menunggu Owner", tone: "plan" },
  disetujui: { label: "Disetujui", tone: "growth" },
  revisi: { label: "Perlu revisi", tone: "alert" },
  ditolak: { label: "Ditolak", tone: "alert" },
};

const ASSET_STATUS_LABELS: Record<string, { label: string; tone: DashboardActionRow["statusTone"] }> = {
  ditahan: { label: "Ditahan", tone: "alert" },
  lolos: { label: "Lolos cek", tone: "plan" },
  disetujui: { label: "Disetujui", tone: "growth" },
  dipakai: { label: "Dipakai", tone: "neutral" },
};

export function buildDashboardActionRows(ws: BusinessWorkspace): DashboardActionRow[] {
  const brief = ws.briefs[ws.activeBriefIndex] ?? ws.briefs[0];
  const briefStatus = BRIEF_STATUS_LABELS[brief?.status ?? "draf"] ?? {
    label: "Draf",
    tone: "neutral" as const,
  };
  const captionStatus = ASSET_STATUS_LABELS[ws.captionAsset.status] ?? {
    label: ws.captionAsset.status,
    tone: "neutral" as const,
  };
  const salesStatus = ASSET_STATUS_LABELS[ws.salesMessage.status] ?? {
    label: ws.salesMessage.status,
    tone: "neutral" as const,
  };
  const filledProfileCount = ws.profile.bagian.filter(
    (b) => !b.nilai.startsWith("Belum diisi"),
  ).length;
  const connectedCount = ws.integrations.filter((i) => i.status === "terhubung").length;
  const tofu = ws.evaluation.tahap.find((t) => t.tahap === "TOFU");

  const rows: DashboardActionRow[] = [];

  if (brief && brief.hitungan.bagian_kosong.length > 0) {
    rows.push({
      id: "act-budget",
      item: "Anggaran campaign belum diisi",
      keterangan: `Brief ${brief.isi.nama_campaign ?? "aktif"} versi ${brief.versi}`,
      tahap: "Brief",
      statusLabel: "Perlu diisi",
      statusTone: "alert",
      prioritasSkor: 1,
      href: "/brief",
      ctaLabel: "Lengkapi",
      aiPrompt: null,
    });
  }

  if (ws.captionAsset.status === "ditahan") {
    rows.push({
      id: "act-caption-hold",
      item: "Caption ditahan sistem",
      keterangan: ws.captionAsset.pelanggaran[0]?.pesan ?? "Diskon tidak sesuai brief",
      tahap: "TOFU",
      statusLabel: "Ditahan",
      statusTone: "alert",
      prioritasSkor: 1,
      href: "/caption",
      ctaLabel: "Perbaiki AI",
      aiPrompt: "Perbaiki draf caption agar sesuai diskon campaign 10%",
    });
  }

  if (tofu && tofu.status === "tidak_tercapai") {
    rows.push({
      id: "act-tofu-eval",
      item: "Reach Desember di bawah target",
      keterangan: `${new Intl.NumberFormat("id-ID").format(tofu.hasil ?? 0)} dari ${new Intl.NumberFormat("id-ID").format(tofu.target)} orang`,
      tahap: "Evaluasi",
      statusLabel: "Tidak tercapai",
      statusTone: "plan",
      prioritasSkor: 2,
      href: "/evaluasi",
      ctaLabel: "Tinjau",
      aiPrompt: null,
    });
  }

  rows.push(
    {
      id: "mod-strategi",
      item: "Strategi 4 tahap",
      keterangan: `${ws.strategyBlocks.length} blok dokumen Markdown aktif`,
      tahap: "Strategi",
      statusLabel: "Siap disunting",
      statusTone: "plan",
      prioritasSkor: 3,
      href: "/strategi",
      ctaLabel: "Buka",
      aiPrompt: null,
    },
    {
      id: "mod-profil",
      item: "Profil bisnis & memori AI",
      keterangan: `${filledProfileCount}/${ws.profile.bagian.length} informasi terisi`,
      tahap: "Memori",
      statusLabel: ws.profile.status === "dikonfirmasi" ? "Terkonfirmasi" : "Draf",
      statusTone: ws.profile.status === "dikonfirmasi" ? "growth" : "neutral",
      prioritasSkor: ws.profile.status === "dikonfirmasi" ? 4 : 2,
      href: "/profil",
      ctaLabel: "Kelola",
      aiPrompt: null,
    },
    {
      id: "mod-brief",
      item: brief?.isi.nama_campaign ?? "Brief campaign aktif",
      keterangan: `Versi ${brief?.versi ?? 1}, diskon ${brief?.isi.diskon_persen ?? 0}%`,
      tahap: "Brief",
      statusLabel: briefStatus.label,
      statusTone: briefStatus.tone,
      prioritasSkor: 3,
      href: "/brief",
      ctaLabel: "Buka",
      aiPrompt: null,
    },
    {
      id: "mod-caption",
      item: "Status caption utama",
      keterangan: ws.captionAsset.pelanggaran[0]?.pesan ?? `Diskon ${ws.captionAsset.diskon_persen}%`,
      tahap: "TOFU",
      statusLabel: captionStatus.label,
      statusTone: captionStatus.tone,
      prioritasSkor: ws.captionAsset.status === "ditahan" ? 1 : 4,
      href: "/caption",
      ctaLabel: "Periksa",
      aiPrompt: null,
    },
    {
      id: "mod-sales",
      item: "Pesan follow-up pelanggan",
      keterangan: `Untuk ${ws.salesMessage.pelanggan ?? "pelanggan aktif"}`,
      tahap: "BOFU",
      statusLabel: salesStatus.label,
      statusTone: salesStatus.tone,
      prioritasSkor: 4,
      href: "/penjualan",
      ctaLabel: "Buka CRM",
      aiPrompt: null,
    },
    {
      id: "mod-integrations",
      item: "Koneksi kanal iklan & RAG",
      keterangan: `${connectedCount} kanal terhubung, ${ws.ragDocuments.filter((d) => d.aktif).length} sumber RAG`,
      tahap: "Pengaturan",
      statusLabel: connectedCount > 0 ? "Terhubung" : "Belum ada",
      statusTone: connectedCount > 0 ? "growth" : "neutral",
      prioritasSkor: 5,
      href: "/pengaturan",
      ctaLabel: "Atur",
      aiPrompt: null,
    },
  );

  return rows;
}
