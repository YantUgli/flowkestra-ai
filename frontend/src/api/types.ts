export type Role = "owner" | "kreatif" | "marketing" | "sales" | "finance";

export type ViewMode = "normal" | "loading" | "empty" | "error";

export interface CompanyInfo {
  id: string;
  nama: string;
}

export interface AccountInfo {
  peran: Role;
  nama: string;
  token: string;
  usulan?: boolean;
}

export interface DemoResponse {
  perusahaan: CompanyInfo;
  akun: AccountInfo[];
  sisa_proses_ai: number;
}

export type BriefStatus =
  | "draf"
  | "diajukan"
  | "perlu_revisi"
  | "ditolak"
  | "disetujui"
  | "digantikan";

export interface BriefContent {
  nama_campaign: string | null;
  tujuan: string | null;
  audiens: string | null;
  produk: string | null;
  harga_normal: number | null;
  diskon_persen: number | null;
  diskon_sales_maks_persen: number | null;
  kode_promo: string | null;
  channel: string[];
  anggaran_rupiah: number | null;
  tanggal_mulai: string | null;
  tanggal_selesai: string | null;
  target_reach: number | null;
  target_klik_wa: number | null;
  target_order: number | null;
}

export interface BriefCalculated {
  harga_promo: number | null;
  batas_diskon_persen: number;
  bagian_kosong: string[];
  bisa_diajukan: boolean;
}

export interface BriefResponse {
  id: string;
  campaign_id: string;
  versi: number;
  status: BriefStatus;
  isi: BriefContent;
  hitungan: BriefCalculated;
  catatan: string | null;
  diputuskan_oleh: string | null;
  diputuskan_pada: string | null;
}

export interface AssetViolation {
  aturan: string;
  pesan: string;
}

export type AssetStatus =
  | "ditahan"
  | "lolos"
  | "disetujui"
  | "dipakai"
  | "kedaluwarsa";

export interface AssetItem {
  id: string;
  jenis: "caption" | "pesan";
  brief_id: string;
  brief_versi: number;
  pelanggan: string | null;
  isi: string;
  diskon_persen: number;
  status: AssetStatus;
  pelanggaran: AssetViolation[];
}

export type CustomerSegment =
  | "perlu_manusia"
  | "data_kurang"
  | "belum_waktunya"
  | "waktunya_beli"
  | "lama_hilang";

export interface CustomerItem {
  id: string;
  nama: string;
  boleh_dihubungi: boolean;
  segmen: CustomerSegment;
  alasan: string;
}

export type EvaluationStatus =
  | "tercapai"
  | "tidak_tercapai"
  | "belum_bisa_dinilai";

export interface EvaluationStage {
  tahap: "TOFU" | "MOFU" | "BOFU";
  ukuran: "reach" | "klik_wa" | "order";
  target: number;
  hasil: number | null;
  status: EvaluationStatus;
}

export interface EvaluationResponse {
  campaign_id: string;
  selesai: boolean;
  tahap: EvaluationStage[];
  omzet: number;
  penjelasan: string | null;
}

export interface StreamStep {
  urutan: number;
  nama: string;
  ringkasan: string;
}

export interface ProfileFieldView {
  kunci: string;
  label: string;
  nilai: string;
  sumber: string;
  wajib: boolean;
}

export interface ProfileMock {
  status: "draf" | "dikonfirmasi";
  versi: number;
  diperbarui_oleh: string | null;
  url_halaman: string;
  bagian: ProfileFieldView[];
}

export interface TaskItem {
  id: string;
  peran: "marketing" | "sales";
  judul: string;
  selesai: boolean;
}

export interface ChatMessage {
  id: string;
  pengirim: "pengguna" | "ai";
  nama: string;
  teks: string;
  waktu: string;
}

export interface CampaignLinkItem {
  id: string;
  kode: string;
  kanal: string;
  tujuan: "whatsapp" | "halaman";
  kunjungan: number | null;
}

export interface LogItem {
  id: string;
  kategori:
    | "profil"
    | "brief"
    | "aset"
    | "sistem"
    | "strategi"
    | "meeting"
    | "subagent"
    | "finance";
  pelaku: string;
  peran: string;
  aksi: string;
  waktu: string;
}

export type StrategyStageKey = "audit" | "focus" | "execute" | "measure";

export type DashboardRangeKey = "1d" | "7d" | "30d" | "1y";

export interface StrategyBlock {
  id: string;
  tahap: StrategyStageKey;
  kerangka: string;
  judul: string;
  isi: string;
  diubahOleh: "pengguna" | "ai" | "contoh";
}

export interface SubAgentItem {
  id: string;
  nama: string;
  peranSasaran: Role | "semua";
  ringkasan: string;
  aturan: string;
  bawaan?: boolean;
}

export interface MeetingMessage {
  id: string;
  pelaku: string;
  peran: Role | "ai";
  teks: string;
  waktu: string;
}

export interface FinanceNote {
  catatanAnggaran: string;
  biayaProduksiPerUnit: string;
  targetBatasDiskon: string;
  statusTinjauan: "menunggu" | "sesuai_batas" | "perlu_penyesuaian";
}

export interface CopilotImageAttachment {
  id: string;
  nama: string;
  ukuranByte: number;
  url: string;
}

export interface CopilotAudioAttachment {
  id: string;
  nama: string;
  durasiDetik: number;
  url: string;
  transkrip?: string;
  simulasi?: boolean;
}

export interface CopilotMessage {
  id: string;
  pengirim: "pengguna" | "ai";
  agentNama: string;
  konteksRoute: string;
  teks: string;
  langkahTool?: string[];
  gambar?: CopilotImageAttachment[];
  suara?: CopilotAudioAttachment;
  waktu: string;
}

export interface OnboardingInput {
  namaPerusahaan: string;
  punyaLandingPage: boolean;
  urlHalaman: string;
  produkUtama: string;
  pembeliUtama: string;
  batasDiskonPersen: string;
  manfaatBolehDiklaim: string;
  kataTerlarang: string;
  gayaBahasa: string;
}

export type PlanTier = "tunggal" | "multi_bisnis" | "enterprise";

export type SubscriptionStatus =
  | "aktif"
  | "menunggu_verifikasi"
  | "masa_tenggang"
  | "kedaluwarsa";

export interface TenantSubscription {
  id: string;
  businessId: string;
  namaPerusahaan: string;
  emailPemilik: string;
  paket: PlanTier;
  jumlahBisnisMaks: number;
  hargaBulananRupiah: number;
  status: SubscriptionStatus;
  kedaluwarsaPada: string;
  pembayaranTerakhirPada: string | null;
}

export interface AuthSession {
  sudahMasuk: boolean;
  email: string;
  namaPengguna: string;
  modePortal: "workspace" | "admin";
}

export interface BusinessWorkspace {
  id: string;
  nama: string;
  inisial: string;
  industri: string;
  onboardingDone: boolean;
  profile: ProfileMock;
  strategyBlocks: StrategyBlock[];
  briefs: BriefResponse[];
  activeBriefIndex: number;
  briefChat: ChatMessage[];
  tasks: TaskItem[];
  roleChat: Record<"marketing" | "sales", ChatMessage[]>;
  captionAsset: AssetItem;
  customers: CustomerItem[];
  salesMessage: AssetItem;
  links: CampaignLinkItem[];
  evaluation: EvaluationResponse;
  subAgents: SubAgentItem[];
  activeAgentId: string;
  meetingMessages: MeetingMessage[];
  meetingNotes: string;
  financeNote: FinanceNote;
  logs: LogItem[];
  copilotMessages: CopilotMessage[];
}

export interface ApiErrorBody {
  kode: string;
  pesan: string;
  rincian: string[];
}

export interface ApiErrorResponse {
  error: ApiErrorBody;
}
