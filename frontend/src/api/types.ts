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
  saran: string | null;
}

export interface ProductCatalogItem {
  id: string;
  nama: string;
  hargaNormal: number;
  batasDiskonPersen: number;
}

export interface ResearchFindingItem {
  id: string;
  judul: string;
  ringkasan: string;
  sumber: string;
  url: string;
  terverifikasi: boolean;
}

export interface CsvPromoSummaryItem {
  kodePromo: string;
  jumlahOrder: number;
  totalOmzet: number;
}

export interface CsvProblemRow {
  baris: number;
  alasan: string;
}

export interface CsvImportReport {
  namaBerkas: string;
  totalBaris: number;
  orderTersimpan: number;
  duplikatDilewati: number;
  pelangganTersegmen: number;
  pelangganTanpaIzin: number;
  totalOmzet: number;
  promoSummary: CsvPromoSummaryItem[];
  bermasalah: CsvProblemRow[];
}

export interface ReachProblemRow {
  baris: number;
  alasan: string;
}

export interface ReachImportReport {
  namaBerkas: string;
  baru: number;
  diperbarui: number;
  totalReachPeriode: number;
  diLuarPeriode: number;
  bermasalah: ReachProblemRow[];
}

export interface CampaignItem {
  id: string;
  nama: string;
  status: "draf" | "berjalan" | "selesai";
  briefs: BriefResponse[];
  activeBriefIndex: number;
  briefChat: ChatMessage[];
  streamSteps: StreamStep[];
  researchFindings: ResearchFindingItem[];
  tasks: TaskItem[];
  captionAsset: AssetItem;
  captionAssets: AssetItem[];
  activeCaptionId: string;
  salesMessage: AssetItem;
  salesMessages: AssetItem[];
  activeSalesMessageId: string;
  links: CampaignLinkItem[];
  evaluation: EvaluationResponse;
  lastReachReport: ReachImportReport | null;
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
  sumberKode?: string;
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
  rincian?: string;
  tahap?: "TOFU" | "MOFU" | "BOFU";
  statusKode?: string;
}

export interface ChatMessage {
  id: string;
  pengirim: "pengguna" | "ai";
  nama: string;
  teks: string;
  waktu: string;
  pilihan?: string[] | null;
}

export interface CampaignLinkItem {
  id: string;
  kode: string;
  kanal: string;
  tujuan: "whatsapp" | "halaman";
  kunjungan: number | null;
  url?: string;
}

export interface LogItem {
  id: string;
  campaignId?: string;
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

export type RagRetrievalMode = "hibrida" | "semantik" | "kata_kunci";

export interface RagSettings {
  aktif: boolean;
  modeRetrieval: RagRetrievalMode;
  ukuranChunkToken: 300 | 500 | 800;
  overlapToken: number;
  topK: number;
  ambangKemiripan: number;
  sertakanSitasi: boolean;
  prioritaskanStrategiTerbaru: boolean;
}

export type RagDocumentCategory = "produk" | "sop" | "brand" | "campaign" | "url";

export interface RagDocumentItem {
  id: string;
  judul: string;
  kategori: RagDocumentCategory;
  ringkasan: string;
  konten: string;
  jumlahChunk: number;
  aktif: boolean;
  terakhirDiindeks: string;
}

export type IntegrationCode =
  | "google_ads"
  | "meta_ads"
  | "tiktok_ads"
  | "ga4"
  | "whatsapp"
  | "custom";

export type IntegrationStatus = "terhubung" | "belum_terhubung" | "perlu_ulang";

export interface ChannelIntegrationItem {
  id: string;
  kode: IntegrationCode;
  nama: string;
  kategori: "Iklan Berbayar" | "Analitik" | "Pesan & CRM" | "API Kustom";
  deskripsi: string;
  status: IntegrationStatus;
  accountIdLabel: string;
  accountIdValue: string;
  endpointUrl?: string;
  sinkronJadwal: "15m" | "1j" | "harian";
  izinData: string[];
  terakhirSinkron: string | null;
  dilarangKirimOtomatis?: boolean;
}

export type BusinessModel = "b2c" | "umkm" | "b2b";

export type DealStage =
  | "prospek"
  | "kualifikasi"
  | "penawaran"
  | "negosiasi"
  | "menang";

export type DealSource = "manual" | "widget_lp" | "whatsapp_inbox";

export interface SalesDealItem {
  id: string;
  judul: string;
  kontak: string;
  modelBisnis: BusinessModel;
  nilaiRupiah: number;
  tahap: DealStage;
  probabilitasPersen: number;
  targetTutup: string;
  catatan: string;
  sumber?: DealSource;
}

export interface SalesQuotationItem {
  id: string;
  nomor: string;
  pelanggan: string;
  modelBisnis: BusinessModel;
  deskripsiItem: string;
  jumlahUnit: number;
  hargaSatuan: number;
  diskonPersen: number;
  ppnPersen: number;
  terminPembayaran: string;
  noPo: string;
  status: "draf" | "terkirim" | "disetujui" | "jadi_tagihan";
  dibuatPada: string;
  invoiceId?: string;
}

export interface QuickReplyTemplate {
  id: string;
  kategori: string;
  judul: string;
  isi: string;
  cocokUntuk: BusinessModel[];
}

export type ContentCalendarStatus =
  | "ide"
  | "dijadwalkan"
  | "siap_unggah"
  | "tayang";

export interface ContentCalendarItem {
  id: string;
  tanggal: string;
  judul: string;
  kanal: "Instagram" | "TikTok" | "WhatsApp" | "LinkedIn" | "Email";
  tahapFunnel: "TOFU" | "MOFU" | "BOFU";
  format: string;
  status: ContentCalendarStatus;
  catatan: string;
}

export interface PromoCodeItem {
  id: string;
  kode: string;
  nama: string;
  diskonPersen: number;
  minBelanjaRupiah: number;
  targetModel: BusinessModel;
  masaBerlaku: string;
  aktif: boolean;
}

export interface BrandSwatch {
  nama: string;
  hex: string;
  pakaiUntuk: string;
}

export type CreativeAssetStatus = "draf" | "menunggu_tinjau" | "siap_pakai";

export interface CreativeAssetItem {
  id: string;
  judul: string;
  format: string;
  versi: string;
  kanal: string;
  modelBisnis: BusinessModel;
  status: CreativeAssetStatus;
  catatanRevisi: string;
}

export type InvoiceStatus = "belum_bayar" | "jatuh_tempo" | "lunas";

export interface FinanceInvoiceItem {
  id: string;
  nomor: string;
  pelanggan: string;
  sumber: string;
  totalRupiah: number;
  termin: string;
  jatuhTempo: string;
  status: InvoiceStatus;
  dibayarPada: string | null;
}

export type CashflowType = "masuk" | "keluar";

export type CashflowCategory =
  | "Penjualan"
  | "Iklan & Marketing"
  | "Produksi / HPP"
  | "Operasional & Logistik"
  | "Software & SaaS";

export interface CashflowEntryItem {
  id: string;
  tanggal: string;
  jenis: CashflowType;
  kategori: CashflowCategory;
  keterangan: string;
  nominalRupiah: number;
}

export type WaGatewayEngine = "waha" | "evolution_api" | "baileys";

export interface WaGatewayConfig {
  engine: WaGatewayEngine;
  baseUrl: string;
  sessionName: string;
  apiKey: string;
  webhookUrl: string;
  status: "terputus" | "menunggu_qr" | "terhubung";
  nomorTerhubung: string;
  lastEventAt: string | null;
}

export interface WaInboxMessage {
  id: string;
  arah: "masuk" | "keluar";
  teks: string;
  waktu: string;
  statusKirim?: "diterima" | "terkirim_manual";
}

export interface WaInboxThread {
  id: string;
  nama: string;
  nomorMask: string;
  label: string;
  belumDibaca: number;
  dealId?: string;
  pesan: WaInboxMessage[];
}

export type LandingTemplateType = "b2c_promo" | "umkm_katalog" | "b2b_solusi";

export interface LandingPageDraft {
  judulHalaman: string;
  slug: string;
  template: LandingTemplateType;
  status: "draf" | "terbit";
  variasiAktif: "A" | "B";
  headlineA: string;
  headlineB: string;
  subheadline: string;
  badgePromo: string;
  manfaat: string[];
  ctaLabel: string;
  testimoni: string;
  warnaAksen: string;
  pasangWidgetAktif: boolean;
  terakhirDiubahOleh: "ai" | "pengguna";
}

export type LeadWidgetType = "form_inline" | "floating_wa" | "promo_bar";

export interface LeadWidgetConfig {
  aktif: boolean;
  pasangDiLandingPage: boolean;
  tipe: LeadWidgetType;
  judul: string;
  deskripsi: string;
  teksTombol: string;
  targetTahapKanban: "prospek" | "kualifikasi";
  mintaEmail: boolean;
  mintaPerusahaan: boolean;
  pesanSukses: string;
  jumlahLeadMasuk: number;
}

export interface AutomationRulesState {
  widgetKeKanbanOtomatis: boolean;
  waWebhookSinkronKontak: boolean;
  invoiceLunasKeArusKas: boolean;
}

export interface BusinessWorkspace {
  id: string;
  nama: string;
  inisial: string;
  industri: string;
  modelBisnis: BusinessModel;
  onboardingDone: boolean;
  tourDone: boolean;
  products: ProductCatalogItem[];
  campaigns: CampaignItem[];
  activeCampaignId: string;
  researchFindings: ResearchFindingItem[];
  lastCsvReport: CsvImportReport | null;
  lastReachReport: ReachImportReport | null;
  profile: ProfileMock;
  strategyBlocks: StrategyBlock[];
  briefs: BriefResponse[];
  activeBriefIndex: number;
  briefChat: ChatMessage[];
  tasks: TaskItem[];
  roleChat: Record<"marketing" | "sales", ChatMessage[]>;
  captionAsset: AssetItem;
  captionAssets: AssetItem[];
  activeCaptionId: string;
  customers: CustomerItem[];
  salesMessage: AssetItem;
  salesMessages: AssetItem[];
  activeSalesMessageId: string;
  links: CampaignLinkItem[];
  evaluation: EvaluationResponse;
  subAgents: SubAgentItem[];
  activeAgentId: string;
  meetingMessages: MeetingMessage[];
  meetingNotes: string;
  financeNote: FinanceNote;
  brandSwatches: BrandSwatch[];
  creativeAssets: CreativeAssetItem[];
  contentCalendar: ContentCalendarItem[];
  promoCodes: PromoCodeItem[];
  salesDeals: SalesDealItem[];
  salesQuotations: SalesQuotationItem[];
  quickReplies: QuickReplyTemplate[];
  invoices: FinanceInvoiceItem[];
  cashflowEntries: CashflowEntryItem[];
  waGateway: WaGatewayConfig;
  waThreads: WaInboxThread[];
  landingPage: LandingPageDraft;
  leadWidget: LeadWidgetConfig;
  automationRules: AutomationRulesState;
  ragSettings: RagSettings;
  ragDocuments: RagDocumentItem[];
  integrations: ChannelIntegrationItem[];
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
