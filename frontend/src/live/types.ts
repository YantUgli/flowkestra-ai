export type LiveRole = "owner" | "kreatif" | "marketing" | "sales";

export interface CompanyInfo {
  id: string;
  nama: string;
}

export interface AccountInfo {
  peran: LiveRole;
  nama: string;
  token: string;
}

export interface DemoResponse {
  perusahaan: CompanyInfo;
  akun: AccountInfo[];
  sisa_proses_ai: number;
}

export interface MeResponse {
  nama: string;
  peran: LiveRole;
  perusahaan: CompanyInfo;
}

export interface ProductInfo {
  nama: string;
  harga_normal?: number | null;
}

export interface ProductChange {
  nama: string;
  harga_normal?: number | null;
}

export interface ProfileContent {
  nama?: string | null;
  produk?: ProductInfo[] | null;
  pembeli_utama?: string | null;
  gaya_bahasa?: string | null;
  batas_diskon_persen?: number | null;
  manfaat_boleh_diklaim?: string[] | null;
  kata_terlarang?: string[] | null;
  no_wa?: string | null;
  url_halaman?: string | null;
}

export interface ProfileChanges {
  nama?: string | null;
  produk?: ProductChange[] | null;
  pembeli_utama?: string | null;
  gaya_bahasa?: string | null;
  batas_diskon_persen?: number | null;
  manfaat_boleh_diklaim?: string[] | null;
  kata_terlarang?: string[] | null;
  no_wa?: string | null;
  url_halaman?: string | null;
}

export interface ProfileResponse {
  id: string;
  versi: number;
  status: "draf" | "dikonfirmasi";
  isi: ProfileContent;
  sumber: Record<string, string>;
  dikonfirmasi_oleh: string | null;
  dikonfirmasi_pada: string | null;
}

export type BriefStatus =
  | "draf"
  | "menunggu"
  | "perlu_revisi"
  | "disetujui"
  | "ditolak"
  | "digantikan";

export interface BriefSummary {
  id: string;
  versi: number;
  status: BriefStatus;
}

export interface BriefCalculation {
  harga_promo: number | null;
  batas_diskon_persen: number | null;
  bagian_kosong: string[];
  bisa_diajukan: boolean;
}

export interface BriefContent {
  nama_campaign?: string | null;
  tujuan?: string | null;
  audiens?: string | null;
  produk?: string | null;
  harga_normal?: number | null;
  diskon_persen?: number | null;
  diskon_sales_maks_persen?: number | null;
  kode_promo?: string | null;
  channel?: string[] | null;
  anggaran_rupiah?: number | null;
  tanggal_mulai?: string | null;
  tanggal_selesai?: string | null;
  target_reach?: number | null;
  target_klik_wa?: number | null;
  target_order?: number | null;
}

export type BriefChanges = BriefContent;

export interface BriefResponse {
  id: string;
  campaign_id: string;
  versi: number;
  status: BriefStatus;
  isi: BriefContent;
  hitungan: BriefCalculation;
  catatan: string | null;
  diputuskan_oleh: string | null;
  diputuskan_pada: string | null;
}

export interface CampaignSummary {
  id: string;
  nama: string;
  dibuat_pada: string;
  brief_terakhir: BriefSummary | null;
}

export interface CampaignResponse {
  id: string;
  nama: string;
  dibuat_pada: string;
  brief_terakhir: BriefSummary | null;
  brief_aktif: BriefResponse | null;
  brief_dikerjakan: BriefResponse | null;
}

export interface MessageResponse {
  id: string;
  dari: "pengguna" | "ai";
  isi: string;
  pilihan: string[] | null;
  dibuat_pada: string;
}

export interface FindingResponse {
  id: string;
  pernyataan: string;
  kutipan: string;
  url: string;
}

export interface QueueItem {
  jenis: "profil" | "brief" | "caption" | "pesan";
  id: string;
  campaign_id: string | null;
  judul: string;
  status: "draf" | "menunggu" | "perlu_revisi" | "ditahan" | "lolos";
  alasan: string;
}

export interface DecisionRequest {
  keputusan: "setujui" | "revisi" | "tolak";
  catatan?: string | null;
}

export interface ProcessFailure {
  kode: string;
  pesan: string;
}

export interface ProcessStep {
  urutan: number;
  nama: string;
  ringkasan: string;
  status: "selesai" | "diulang" | "gagal";
  durasi_ms: number;
}

export interface ProcessResponse {
  id: string;
  jenis:
    | "ekstrak_profil"
    | "susun_brief"
    | "susun_tugas"
    | "jawab_chat"
    | "buat_caption"
    | "buat_pesan"
    | "jelaskan_evaluasi";
  status: "berjalan" | "selesai" | "gagal";
  galat: ProcessFailure | null;
  mulai: string;
  selesai: string | null;
  langkah: ProcessStep[];
}

export interface ErrorBody {
  kode: string;
  pesan: string;
  rincian: string[];
}

export interface LiveSession {
  baseUrl: string;
  perusahaan: CompanyInfo;
  akun: AccountInfo[];
  peran: LiveRole;
  /** Email session of the workspace owner, kept so the owner stays signed in as themselves. */
  homeToken?: string;
}

export type AssetStatus = "lolos" | "ditahan" | "disetujui" | "dipakai" | "kedaluwarsa";
export type FunnelStage = "TOFU" | "MOFU" | "BOFU";
export type ResultStatus = "tercapai" | "tidak_tercapai" | "belum_bisa_dinilai";
export type ResultMetric = "reach" | "klik_wa" | "order";
export type CustomerSegment =
  | "perlu_manusia"
  | "data_kurang"
  | "belum_waktunya"
  | "waktunya_beli"
  | "lama_hilang";

export interface Violation {
  aturan: string;
  pesan: string;
}

export interface AssetResponse {
  id: string;
  jenis: "caption" | "pesan";
  brief_id: string;
  brief_versi: number;
  pelanggan: { id: string; nama: string } | null;
  isi: string;
  diskon_persen: number;
  status: AssetStatus;
  pelanggaran: Violation[];
}

export interface AssetChanges {
  isi?: string;
  diskon_persen?: number;
}

export interface LinkResponse {
  id: string;
  kanal: string;
  kode: string;
  kunjungan: number;
  tujuan: "whatsapp" | "halaman";
  url: string;
}

export interface TaskResponse {
  id: string;
  judul: string;
  rincian: string;
  peran: "marketing" | "sales";
  status: "belum" | "selesai";
  tahap: "tofu" | "mofu" | "bofu";
}

export interface StageResult {
  ukuran: ResultMetric;
  target: number;
  hasil: number | null;
  status: ResultStatus;
}

export interface StageCard {
  tahap: FunnelStage;
  status: AssetStatus | "belum_ada";
  alasan: string | null;
  hasil: StageResult;
  tugas: { id: string; judul: string; peran: "marketing" | "sales"; status: "belum" | "selesai" }[];
  aset: { id: string; jenis: "caption" | "pesan"; status: AssetStatus }[];
  tautan: LinkResponse[];
}

export interface EvaluationResponse {
  campaign_id: string;
  selesai: boolean;
  omzet: number;
  tahap: (StageResult & { tahap: FunnelStage })[];
  penjelasan?: string | null;
  saran?: string | null;
}

export interface ImportResponse {
  baru: number;
  diperbarui: number;
  bermasalah: { baris: number; masalah: string[] }[];
}

export interface CustomerResponse {
  id: string;
  nama: string;
  segmen: CustomerSegment;
  alasan: string;
  boleh_dihubungi: boolean;
}

export interface LogEntry {
  id: number;
  aksi: string;
  objek: string;
  objek_id: string;
  isi_diubah: boolean;
  pada: string;
  pelaku: { id: string; nama: string; peran: LiveRole } | null;
  sebelum: Record<string, unknown> | null;
  sesudah: Record<string, unknown> | null;
}
