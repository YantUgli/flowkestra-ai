import type { AssetStatus, CustomerSegment, FunnelStage, LogEntry, ResultMetric, ResultStatus } from "./types.ts";

export const STAGE_LABELS: Record<FunnelStage, string> = {
  TOFU: "Orang mulai mengenal",
  MOFU: "Orang mulai tertarik",
  BOFU: "Orang membeli",
};

export const METRIC_LABELS: Record<ResultMetric, string> = {
  reach: "Reach",
  klik_wa: "Klik WhatsApp",
  order: "Order",
};

export const ASSET_STATUS_LABELS: Record<AssetStatus | "belum_ada", string> = {
  belum_ada: "Belum dikerjakan",
  ditahan: "Ditahan",
  lolos: "Menunggu persetujuan",
  disetujui: "Disetujui",
  dipakai: "Sudah dipakai",
  kedaluwarsa: "Perlu dibuat ulang",
};

export const RESULT_STATUS_LABELS: Record<ResultStatus, string> = {
  tercapai: "Tercapai",
  tidak_tercapai: "Tidak tercapai",
  belum_bisa_dinilai: "Belum bisa dinilai",
};

/** In the order Sales should work through them. */
export const SEGMENTS: { key: CustomerSegment; label: string; canMessage: boolean }[] = [
  { key: "waktunya_beli", label: "Waktunya membeli lagi", canMessage: true },
  { key: "lama_hilang", label: "Lama tidak membeli", canMessage: true },
  { key: "perlu_manusia", label: "Pernah komplain, tangani langsung", canMessage: false },
  { key: "belum_waktunya", label: "Belum waktunya", canMessage: false },
  { key: "data_kurang", label: "Data belum cukup", canMessage: false },
];

const ACTION_WORDS: Record<string, string> = {
  setujui: "menyetujui",
  tolak: "menolak",
  revisi: "meminta revisi",
  ajukan: "mengajukan",
  ubah: "mengubah",
  buat: "membuat",
  susun: "menyusun",
  gantikan: "mengganti",
  tahan: "menahan",
  buka: "membuka",
  impor: "mengimpor",
  konfirmasi: "mengonfirmasi",
  tandai: "menandai",
};

/** "ajukan_brief" reads as "mengajukan brief". Unknown actions stay readable instead of disappearing. */
export function describeAction(entry: Pick<LogEntry, "aksi">): string {
  const [verb, ...rest] = entry.aksi.split("_");
  return [ACTION_WORDS[verb] ?? verb, ...rest].join(" ");
}

export function formatNumber(value: number | null): string {
  return value === null ? "Belum ada data" : value.toLocaleString("id-ID");
}
