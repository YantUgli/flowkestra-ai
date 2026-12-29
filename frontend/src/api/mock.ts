import type {
  ApiErrorResponse,
  AssetItem,
  AssetStatus,
  BriefResponse,
  BriefStatus,
  BusinessWorkspace,
  CampaignLinkItem,
  ChatMessage,
  CustomerItem,
  CustomerSegment,
  DemoResponse,
  EvaluationResponse,
  EvaluationStatus,
  FinanceNote,
  LogItem,
  MeetingMessage,
  ProfileMock,
  Role,
  StrategyBlock,
  StrategyStageKey,
  StreamStep,
  SubAgentItem,
  TaskItem,
  TenantSubscription,
} from "./types.ts";
import { buildDefaultGrowthWorkbench } from "./growthWorkbench.ts";
import { buildDefaultRoleModules } from "./roleModules.ts";
import {
  buildDefaultIntegrations,
  buildDefaultRagDocuments,
  createDefaultRagSettings,
} from "./settingsRag.ts";

/**
 * Data tiruan inti berasal dari contoh JSON Rancangan Teknis Bagian 8.3 dan 8.4.
 * Modul usulan (Strategi 4 tahap, Finance, Meeting, Sub-Agent) ditandai jelas
 * dan mengacu pada keputusan/2026-12-28-ruang-kerja-agentic.md (status: usulan).
 */

export const MOCK_DEMO: DemoResponse = {
  perusahaan: {
    id: "prs_1",
    nama: "Brand Contoh",
  },
  akun: [
    { peran: "owner", nama: "Owner", token: "mock-token-owner" },
    { peran: "kreatif", nama: "Tim Kreatif", token: "mock-token-kreatif" },
    { peran: "marketing", nama: "Tim Marketing", token: "mock-token-marketing" },
    { peran: "sales", nama: "Tim Sales", token: "mock-token-sales" },
    {
      peran: "finance",
      nama: "Tim Finance (Usulan PRD)",
      token: "mock-token-finance",
      usulan: true,
    },
  ],
  sisa_proses_ai: 40,
};

export const ROLE_META: Record<
  Role,
  { label: string; singkat: string; ringkasan: string; berandaUtama: string; usulan?: boolean }
> = {
  owner: {
    label: "Owner",
    singkat: "OW",
    ringkasan: "Mengonfirmasi memori bisnis, memantau 4 tahap strategi, dan memutuskan brief.",
    berandaUtama: "/persetujuan",
  },
  kreatif: {
    label: "Tim Kreatif",
    singkat: "KR",
    ringkasan: "Menyusun konsep, brief campaign, dan materi kreatif bersama AI di kanvas.",
    berandaUtama: "/brief",
  },
  marketing: {
    label: "Tim Marketing",
    singkat: "MK",
    ringkasan: "Mengelola kanal, caption, tautan campaign, dan evaluasi jangkauan.",
    berandaUtama: "/caption",
  },
  sales: {
    label: "Tim Sales",
    singkat: "SL",
    ringkasan: "Mengelola daftar pelanggan CRM, impor order CSV, dan pesan WhatsApp.",
    berandaUtama: "/penjualan",
  },
  finance: {
    label: "Tim Finance",
    singkat: "FN",
    ringkasan: "Meninjau anggaran campaign, batas diskon, omzet, dan unit economics (usulan PRD).",
    berandaUtama: "/finance",
    usulan: true,
  },
};

export const STRATEGY_STAGE_META: Record<
  StrategyStageKey,
  { nomor: string; judul: string; kerangka: string; deskripsi: string; tujuanRoute: string }
> = {
  audit: {
    nomor: "1",
    judul: "Audit",
    kerangka: "SWOT, 3C, Five Forces",
    deskripsi: "Cek permintaan pasar, pesaing, dan batasan bisnis sebelum menyusun penawaran.",
    tujuanRoute: "/profil",
  },
  focus: {
    nomor: "2",
    judul: "Focus",
    kerangka: "STP (Segmenting, Targeting, Positioning)",
    deskripsi: "Kunci siapa pembeli utama dan alasan mereka memilih produk ini.",
    tujuanRoute: "/brief",
  },
  execute: {
    nomor: "3",
    judul: "Execute",
    kerangka: "4Ps/7Ps + RACE / AIDA",
    deskripsi: "Padukan penawaran, diskon, dan materi campaign ke kanal yang tepat.",
    tujuanRoute: "/caption",
  },
  measure: {
    nomor: "4",
    judul: "Measure & Iterate",
    kerangka: "Pipeline, Conversion, Retention, Unit Economics",
    deskripsi: "Pantau hasil tiap tahap, bandingkan dengan target, lalu tentukan perbaikan.",
    tujuanRoute: "/evaluasi",
  },
};

export const INITIAL_STRATEGY_BLOCKS: StrategyBlock[] = [
  {
    id: "str_audit_1",
    tahap: "audit",
    kerangka: "SWOT",
    judul: "Kekuatan & batasan dari memori perusahaan",
    isi: "Produk utama: Serum Contoh 30 ml (Rp129.000). Batas diskon perusahaan 15%. Data pesaing dan biaya produksi belum diisi, gunakan panel AI kanan untuk menyusun draf audit.",
    diubahOleh: "contoh",
  },
  {
    id: "str_audit_2",
    tahap: "audit",
    kerangka: "3C & Five Forces",
    judul: "Permintaan pasar & kompetitor",
    isi: "Belum ada catatan kompetitor. Minta AI di panel kanan atau sunting langsung di kanvas untuk mengisi analisis 3C / Five Forces.",
    diubahOleh: "contoh",
  },
  {
    id: "str_focus_1",
    tahap: "focus",
    kerangka: "STP",
    judul: "Target pembeli & posisi penawaran",
    isi: "Audiens brief aktif: perempuan 20-30 tahun dengan kulit kusam. Tujuan: pelanggan lama membeli lagi dan mendapat pembeli baru.",
    diubahOleh: "contoh",
  },
  {
    id: "str_execute_1",
    tahap: "execute",
    kerangka: "4Ps + AIDA / RACE",
    judul: "Penawaran & kanal campaign Serum Januari",
    isi: "Produk: Serum Contoh 30 ml. Harga promo Rp116.100 (diskon campaign 10%, maksimal Sales 15%). Kode promo GLOW10 di Instagram, TikTok, dan WhatsApp (2027-01-18 s.d. 2027-01-25).",
    diubahOleh: "contoh",
  },
  {
    id: "str_measure_1",
    tahap: "measure",
    kerangka: "Pipeline, Retention & Unit Economics",
    judul: "Hasil campaign Desember (acuan §8.3)",
    isi: "TOFU Reach: 14.200 / 20.000 (tidak tercapai). MOFU Klik WA: 318 / 300 (tercapai). BOFU Order: 64 / 60 (tercapai). Omzet: Rp7.430.400. Retensi contoh: Dewi biasanya membeli ulang tiap 32 hari. Biaya produksi (unit economics) belum diisi.",
    diubahOleh: "contoh",
  },
];

export const INITIAL_SUBAGENTS: SubAgentItem[] = [
  {
    id: "agent_utama",
    nama: "Flowkestra Utama",
    peranSasaran: "semua",
    ringkasan: "Orkestrator umum yang membaca memori bisnis dan konteks menu aktif.",
    aturan:
      "Selalu patuhi batas diskon perusahaan, jangan mengubah angka hitungan server, dan serahkan persetujuan akhir ke manusia.",
    bawaan: true,
  },
  {
    id: "agent_designer",
    nama: "Agent Designer",
    peranSasaran: "kreatif",
    ringkasan: "Membantu arahan visual, struktur hook konten, dan konsistensi brand (contoh usulan).",
    aturan:
      "Gunakan bahasa visual tenang dan ringkas. Satu pesan utama per konten, hindari klaim di luar manfaat profil, dan cek kesesuaian kode promo.",
  },
  {
    id: "agent_crm_sales",
    nama: "Agent CRM Sales",
    peranSasaran: "sales",
    ringkasan: "Menyusun pesan follow-up pelanggan sesuai segmen dan batas diskon Sales (contoh usulan).",
    aturan:
      "Jangan pernah hubungi pelanggan tanpa izin. Tawarkan maksimal 10% untuk waktunya beli lagi dan maksimal 15% untuk pelanggan lama hilang.",
  },
];

export const INITIAL_MEETING_MESSAGES: MeetingMessage[] = [
  {
    id: "mt_1",
    pelaku: "Owner",
    peran: "owner",
    teks: "Agenda rapat singkat: cek persiapan Serum Januari sebelum diajukan dan evaluasi jangkauan Desember.",
    waktu: "Contoh",
  },
  {
    id: "mt_2",
    pelaku: "Tim Kreatif",
    peran: "kreatif",
    teks: "Draf brief versi 1 sudah tersusun dengan harga promo Rp116.100, tinggal menunggu angka anggaran.",
    waktu: "Contoh",
  },
  {
    id: "mt_3",
    pelaku: "Tim Marketing",
    peran: "marketing",
    teks: "Siap. Mohon konfirmasi batas diskon agar caption tidak tertahan saat pemeriksaan.",
    waktu: "Contoh",
  },
];

export const INITIAL_MEETING_NOTES =
  "1. Lengkapi anggaran campaign Serum Januari sebelum diajukan ke Owner.\n2. Pastikan semua caption memakai diskon 10% dan kode GLOW10.\n3. Evaluasi Desember menunjukkan reach (14.200/20.000) perlu dinaikkan, sementara klik WA (318/300) dan order (64/60) sudah tercapai.";

export const INITIAL_FINANCE_NOTE: FinanceNote = {
  catatanAnggaran:
    "Anggaran campaign Serum Januari masih kosong di draf brief versi 1. Batas diskon perusahaan terkunci di 15%.",
  biayaProduksiPerUnit: "Belum diisi (isi untuk menghitung margin kotor)",
  targetBatasDiskon: "15% (dari profil perusahaan)",
  statusTinjauan: "menunggu",
};

export const FIELD_LABELS: Record<string, string> = {
  nama_campaign: "Nama campaign",
  tujuan: "Tujuan",
  audiens: "Audiens",
  produk: "Produk",
  harga_normal: "Harga normal",
  diskon_persen: "Diskon campaign",
  diskon_sales_maks_persen: "Total diskon maksimal Sales",
  kode_promo: "Kode promo",
  channel: "Kanal",
  anggaran_rupiah: "Anggaran",
  tanggal_mulai: "Tanggal mulai",
  tanggal_selesai: "Tanggal selesai",
  target_reach: "Target jangkauan",
  target_klik_wa: "Target klik WhatsApp",
  target_order: "Target pesanan",
};

export const BRIEF_STATUS_META: Record<
  BriefStatus,
  { label: string; tone: "plan" | "ai" | "alert" | "growth" | "neutral" }
> = {
  draf: { label: "Draf", tone: "neutral" },
  diajukan: { label: "Menunggu keputusan", tone: "plan" },
  perlu_revisi: { label: "Perlu revisi", tone: "alert" },
  ditolak: { label: "Ditolak", tone: "alert" },
  disetujui: { label: "Disetujui", tone: "growth" },
  digantikan: { label: "Digantikan", tone: "neutral" },
};

export const ASSET_STATUS_META: Record<
  AssetStatus,
  { label: string; tone: "plan" | "ai" | "alert" | "growth" | "neutral" }
> = {
  ditahan: { label: "Ditahan", tone: "alert" },
  lolos: { label: "Lolos pemeriksaan", tone: "plan" },
  disetujui: { label: "Disetujui", tone: "growth" },
  dipakai: { label: "Sudah dipakai", tone: "growth" },
  kedaluwarsa: { label: "Kedaluwarsa", tone: "neutral" },
};

export const SEGMENT_META: Record<
  CustomerSegment,
  { label: string; tindakan: string; tone: "plan" | "ai" | "alert" | "growth" | "neutral" }
> = {
  perlu_manusia: {
    label: "Perlu ditangani manual",
    tindakan: "Tangani langsung oleh Sales, tanpa pesan otomatis",
    tone: "alert",
  },
  data_kurang: {
    label: "Data belum cukup",
    tindakan: "Belum ada 3 tanggal order untuk dihitung",
    tone: "neutral",
  },
  belum_waktunya: {
    label: "Belum waktunya",
    tindakan: "Jangan dihubungi dulu",
    tone: "neutral",
  },
  waktunya_beli: {
    label: "Waktunya beli lagi",
    tindakan: "Ditawari diskon campaign",
    tone: "growth",
  },
  lama_hilang: {
    label: "Lama tidak beli",
    tindakan: "Boleh ditawari sampai total diskon maksimal Sales",
    tone: "plan",
  },
};

export const EVALUATION_STATUS_META: Record<
  EvaluationStatus,
  { label: string; tone: "plan" | "ai" | "alert" | "growth" | "neutral" }
> = {
  tercapai: { label: "Tercapai", tone: "growth" },
  tidak_tercapai: { label: "Tidak tercapai", tone: "alert" },
  belum_bisa_dinilai: { label: "Belum bisa dinilai", tone: "neutral" },
};

export const EVALUATION_STAGE_LABELS: Record<
  "reach" | "klik_wa" | "order",
  { judul: string; satuan: string }
> = {
  reach: { judul: "Jangkauan konten (Reach)", satuan: "orang" },
  klik_wa: { judul: "Klik ke WhatsApp", satuan: "klik" },
  order: { judul: "Pesanan berkode promo", satuan: "order" },
};

export const MOCK_BRIEF_V1: BriefResponse = {
  id: "brf_1",
  campaign_id: "cmp_1",
  versi: 1,
  status: "draf",
  isi: {
    nama_campaign: "Serum Januari",
    tujuan: "Pelanggan lama membeli lagi dan mendapat pembeli baru",
    audiens: "Perempuan 20-30 tahun dengan kulit kusam",
    produk: "Serum Contoh 30 ml",
    harga_normal: 129000,
    diskon_persen: 10,
    diskon_sales_maks_persen: 15,
    kode_promo: "GLOW10",
    channel: ["Instagram", "TikTok", "WhatsApp"],
    anggaran_rupiah: null,
    tanggal_mulai: "2027-01-18",
    tanggal_selesai: "2027-01-25",
    target_reach: 20000,
    target_klik_wa: 300,
    target_order: 60,
  },
  hitungan: {
    harga_promo: 116100,
    batas_diskon_persen: 15,
    bagian_kosong: ["anggaran_rupiah"],
    bisa_diajukan: false,
  },
  catatan: null,
  diputuskan_oleh: null,
  diputuskan_pada: null,
};

export const MOCK_ERROR_BRIEF_INCOMPLETE: ApiErrorResponse = {
  error: {
    kode: "BRIEF_BELUM_LENGKAP",
    pesan: "Lengkapi anggaran sebelum meminta persetujuan",
    rincian: ["anggaran_rupiah"],
  },
};

export const MOCK_ERROR_SAMPLE: ApiErrorResponse = {
  error: {
    kode: "MODEL_GAGAL",
    pesan: "Layanan belum bisa merespons saat ini. Periksa koneksi lalu coba lagi.",
    rincian: [],
  },
};

export const MOCK_STREAM_STEPS: StreamStep[] = [
  { urutan: 1, nama: "cari_web", ringkasan: "Mencari tren konten skincare 2026" },
  { urutan: 2, nama: "periksa_kutipan", ringkasan: "4 temuan cocok dengan sumber" },
];

export const MOCK_CAPTION_ASSET: AssetItem = {
  id: "ast_1",
  jenis: "caption",
  brief_id: "brf_1",
  brief_versi: 1,
  pelanggan: null,
  isi: "Diskon 20% khusus minggu ini! Pakai kode GLOW10",
  diskon_persen: 20,
  status: "ditahan",
  pelanggaran: [
    {
      aturan: "P-01",
      pesan: "Diskon 20% tidak sama dengan diskon campaign 10%",
    },
  ],
};

export const MOCK_CUSTOMERS: CustomerItem[] = [
  {
    id: "plg_1",
    nama: "Dewi",
    boleh_dihubungi: true,
    segmen: "waktunya_beli",
    alasan: "Biasanya beli tiap 32 hari, order terakhir 35 hari lalu",
  },
];

export const MOCK_SALES_MESSAGE: AssetItem = {
  id: "ast_2",
  jenis: "pesan",
  brief_id: "brf_1",
  brief_versi: 1,
  pelanggan: "Dewi",
  isi: "Halo Dewi, stok Serum Contoh 30 ml biasanya sudah hampir habis sekitar 32 hari. Selama 2027-01-18 sampai 2027-01-25 ada diskon 10% dengan kode GLOW10 (Rp116.100 dari Rp129.000). Mau dibantu pesan lagi?",
  diskon_persen: 10,
  status: "lolos",
  pelanggaran: [],
};

export const MOCK_EVALUATION_DEC: EvaluationResponse = {
  campaign_id: "cmp_0",
  selesai: true,
  tahap: [
    {
      tahap: "TOFU",
      ukuran: "reach",
      target: 20000,
      hasil: 14200,
      status: "tidak_tercapai",
    },
    {
      tahap: "MOFU",
      ukuran: "klik_wa",
      target: 300,
      hasil: 318,
      status: "tercapai",
    },
    {
      tahap: "BOFU",
      ukuran: "order",
      target: 60,
      hasil: 64,
      status: "tercapai",
    },
  ],
  omzet: 7430400,
  penjelasan: null,
  saran: null,
};

export const MOCK_PROFILE: ProfileMock = {
  status: "dikonfirmasi",
  versi: 1,
  diperbarui_oleh: "Owner",
  url_halaman: "https://brand-contoh.example",
  bagian: [
    {
      kunci: "nama",
      label: "Nama perusahaan",
      nilai: "Brand Contoh",
      sumber: "Data ruang demo (§8.3)",
      wajib: true,
    },
    {
      kunci: "produk",
      label: "Produk utama dan harga normal",
      nilai: "Serum Contoh 30 ml (Rp129.000), Toner Hydrating 100 ml (Rp95.000)",
      sumber: "Katalog produk contoh (§8.3)",
      wajib: true,
    },
    {
      kunci: "batas_diskon_persen",
      label: "Batas diskon perusahaan",
      nilai: "15%",
      sumber: "Contoh hitungan brief (§8.3)",
      wajib: true,
    },
    {
      kunci: "pembeli_utama",
      label: "Pembeli utama",
      nilai: "Perempuan 20-30 tahun dengan kulit kusam",
      sumber: "Input manual Owner",
      wajib: true,
    },
    {
      kunci: "gaya_bahasa",
      label: "Gaya bahasa",
      nilai: "Ramah, ringkas, dan fokus manfaat harian produk",
      sumber: "Input manual Owner",
      wajib: false,
    },
    {
      kunci: "manfaat_boleh_diklaim",
      label: "Manfaat produk yang boleh diklaim",
      nilai: "Membantu melembapkan dan membuat kulit tampak lebih cerah terawat",
      sumber: "Profil terkonfirmasi (sintetis)",
      wajib: true,
    },
    {
      kunci: "kata_terlarang",
      label: "Kata terlarang",
      nilai: "pasti sembuh, permanen, obat jerawat, instan dalam 1 malam",
      sumber: "Profil terkonfirmasi (sintetis)",
      wajib: true,
    },
    {
      kunci: "no_wa",
      label: "Nomor WhatsApp bisnis",
      nilai: "0800-0000-0001 (nomor sintetis demo)",
      sumber: "Profil terkonfirmasi (sintetis)",
      wajib: true,
    },
  ],
};

export const MOCK_TASKS: TaskItem[] = [
  {
    id: "tgs_1",
    peran: "marketing",
    judul: "Susun caption promo Serum Januari dengan diskon 10% dan kode GLOW10",
    selesai: false,
  },
  {
    id: "tgs_2",
    peran: "marketing",
    judul: "Buat tautan campaign untuk Instagram dan TikTok",
    selesai: false,
  },
  {
    id: "tgs_3",
    peran: "sales",
    judul: "Impor CSV riwayat order untuk melihat pelanggan yang waktunya beli lagi",
    selesai: false,
  },
  {
    id: "tgs_4",
    peran: "sales",
    judul: "Tinjau dan setujui pesan WhatsApp sebelum dikirim ke pelanggan",
    selesai: false,
  },
];

export const MOCK_BRIEF_CHAT: ChatMessage[] = [
  {
    id: "msg_1",
    pengirim: "pengguna",
    nama: "Tim Kreatif",
    teks: "Buatkan brief campaign Serum Januari untuk pelanggan lama dan pembeli baru di Instagram, TikTok, dan WhatsApp. Diskon campaign 10%, maksimal Sales 15%, kode GLOW10.",
    waktu: "Contoh §8.3",
  },
  {
    id: "msg_2",
    pengirim: "ai",
    nama: "Flowkestra",
    teks: "Draf brief versi 1 sudah disusun dengan harga promo Rp116.100 dari harga normal Rp129.000. Berapa anggarannya?",
    waktu: "Contoh §8.4",
  },
];

export const MOCK_ROLE_CHAT: Record<"marketing" | "sales", ChatMessage[]> = {
  marketing: [
    {
      id: "m_1",
      pengirim: "ai",
      nama: "Flowkestra",
      teks: "Ruang kerja Marketing membaca profil dan brief aktif. Sebelum membuat caption, pastikan brief sudah disetujui Owner.",
      waktu: "Contoh",
    },
  ],
  sales: [
    {
      id: "s_1",
      pengirim: "pengguna",
      nama: "Tim Sales",
      teks: "Berapa total diskon maksimal yang boleh saya berikan?",
      waktu: "Contoh FR-09",
    },
    {
      id: "s_2",
      pengirim: "ai",
      nama: "Flowkestra",
      teks: "Sesuai brief Serum Januari, total diskon maksimal Sales adalah 15% (sudah termasuk diskon campaign 10%).",
      waktu: "Contoh §8.3",
    },
  ],
};

export const MOCK_LINKS: CampaignLinkItem[] = [
  {
    id: "lnk_1",
    kode: "glow-ig",
    kanal: "Instagram",
    tujuan: "whatsapp",
    kunjungan: null,
  },
  {
    id: "lnk_2",
    kode: "glow-tt",
    kanal: "TikTok",
    tujuan: "whatsapp",
    kunjungan: null,
  },
];

export const MOCK_LOGS: LogItem[] = [
  {
    id: "log_1",
    campaignId: "cmp_1",
    kategori: "brief",
    pelaku: "Tim Kreatif",
    peran: "kreatif",
    aksi: "Membuat draf brief Serum Januari versi 1 (anggaran belum diisi).",
    waktu: "28 Des 2026, 14:20 WIB",
  },
  {
    id: "log_2",
    campaignId: "cmp_1",
    kategori: "aset",
    pelaku: "Sistem pemeriksa",
    peran: "sistem",
    aksi: "Menahan caption Serum Januari karena pelanggaran P-01 (diskon 20% berbeda dari 10%).",
    waktu: "28 Des 2026, 14:05 WIB",
  },
  {
    id: "log_3",
    campaignId: "cmp_0",
    kategori: "profil",
    pelaku: "Owner",
    peran: "owner",
    aksi: "Mengonfirmasi profil Brand Contoh beserta 2 produk dan batas diskon masing-masing.",
    waktu: "28 Des 2026, 13:40 WIB",
  },
];

export function formatRupiah(amount: number | null): string {
  if (amount === null) return "Belum diisi";
  return `Rp${new Intl.NumberFormat("id-ID").format(amount)}`;
}

export function formatNumberId(value: number | null): string {
  if (value === null) return "Belum ada data";
  return new Intl.NumberFormat("id-ID").format(value);
}

export function getFieldLabel(key: string): string {
  return FIELD_LABELS[key] ?? "Isian belum lengkap";
}

const MOCK_BRAND_CONTOH_RESEARCH = [
  {
    id: "rs_bc_1",
    judul: "Konten edukasi singkat menaikkan klik WA skincare lokal",
    ringkasan:
      "Video singkat 15-30 detik dengan perbandingan manfaat harian dan satu ajakan WhatsApp efektif untuk audiens perempuan 20-30 tahun.",
    sumber: "Riset Tren Digital Indonesia (Sintetis Demo)",
    url: "https://contoh-riset.flowkestra.local/tren-skincare-2026",
    terverifikasi: true,
  },
  {
    id: "rs_bc_2",
    judul: "Konsistensi kode promo & periode menurunkan kebingungan pembeli",
    ringkasan:
      "Menyebut harga normal Rp129.000, harga promo Rp116.100, dan kode GLOW10 secara konsisten mempercepat keputusan checkout.",
    sumber: "Panduan Funnel TOFU-MOFU-BOFU (Sintetis Demo)",
    url: "https://contoh-riset.flowkestra.local/funnel-wa-conversion",
    terverifikasi: true,
  },
];

const MOCK_DEC_BRIEF: BriefResponse = {
  id: "brf_0",
  campaign_id: "cmp_0",
  versi: 1,
  status: "disetujui",
  isi: {
    nama_campaign: "Campaign Desember",
    tujuan: "Menutup target akhir tahun dan repeat order",
    audiens: "Perempuan 20-30 tahun pelanggan skincare",
    produk: "Serum Contoh 30 ml",
    harga_normal: 129000,
    diskon_persen: 10,
    diskon_sales_maks_persen: 15,
    kode_promo: "GLOW10",
    channel: ["Instagram", "TikTok", "WhatsApp"],
    anggaran_rupiah: 2200000,
    tanggal_mulai: "2026-12-01",
    tanggal_selesai: "2026-12-15",
    target_reach: 20000,
    target_klik_wa: 300,
    target_order: 60,
  },
  hitungan: {
    harga_promo: 116100,
    batas_diskon_persen: 15,
    bagian_kosong: [],
    bisa_diajukan: true,
  },
  catatan: "Disetujui untuk penutupan campaign Desember.",
  diputuskan_oleh: "usr_owner_mock",
  diputuskan_pada: "2026-11-29T09:00:00Z",
};

export const INITIAL_BUSINESSES: BusinessWorkspace[] = [
  {
    id: "prs_1",
    nama: "Brand Contoh",
    inisial: "BC",
    industri: "Skincare & Perawatan Diri",
    modelBisnis: "b2c",
    onboardingDone: false,
    tourDone: false,
    products: [
      {
        id: "prd_bc_1",
        nama: "Serum Contoh 30 ml",
        hargaNormal: 129000,
        batasDiskonPersen: 15,
      },
      {
        id: "prd_bc_2",
        nama: "Toner Hydrating 100 ml",
        hargaNormal: 95000,
        batasDiskonPersen: 10,
      },
    ],
    campaigns: [
      {
        id: "cmp_1",
        nama: "Serum Januari",
        status: "draf",
        briefs: [MOCK_BRIEF_V1],
        activeBriefIndex: 0,
        briefChat: MOCK_BRIEF_CHAT,
        streamSteps: MOCK_STREAM_STEPS,
        researchFindings: MOCK_BRAND_CONTOH_RESEARCH,
        tasks: MOCK_TASKS,
        captionAsset: MOCK_CAPTION_ASSET,
        captionAssets: [MOCK_CAPTION_ASSET],
        activeCaptionId: MOCK_CAPTION_ASSET.id,
        salesMessage: MOCK_SALES_MESSAGE,
        salesMessages: [MOCK_SALES_MESSAGE],
        activeSalesMessageId: MOCK_SALES_MESSAGE.id,
        links: MOCK_LINKS,
        lastReachReport: null,
        evaluation: {
          campaign_id: "cmp_1",
          selesai: false,
          tahap: [
            { tahap: "TOFU", ukuran: "reach", target: 20000, hasil: null, status: "belum_bisa_dinilai" },
            { tahap: "MOFU", ukuran: "klik_wa", target: 300, hasil: null, status: "belum_bisa_dinilai" },
            { tahap: "BOFU", ukuran: "order", target: 60, hasil: null, status: "belum_bisa_dinilai" },
          ],
          omzet: 0,
          penjelasan: null,
          saran: null,
        },
      },
      {
        id: "cmp_0",
        nama: "Campaign Desember",
        status: "selesai",
        briefs: [MOCK_DEC_BRIEF],
        activeBriefIndex: 0,
        briefChat: [
          {
            id: "dec_msg_1",
            pengirim: "ai",
            nama: "Flowkestra",
            teks: "Campaign Desember telah selesai dijalankan dan siap dievaluasi.",
            waktu: "16 Des 2026, 09:00 WIB",
          },
        ],
        streamSteps: MOCK_STREAM_STEPS,
        researchFindings: MOCK_BRAND_CONTOH_RESEARCH,
        tasks: [
          {
            id: "dec_t_1",
            peran: "marketing",
            judul: "Unggah laporan jangkauan konten Desember",
            selesai: true,
          },
          {
            id: "dec_t_2",
            peran: "sales",
            judul: "Rekap CSV order berkode GLOW10 Desember",
            selesai: true,
          },
        ],
        captionAsset: {
          id: "dec_ast_1",
          jenis: "caption",
          brief_id: "brf_0",
          brief_versi: 1,
          pelanggan: null,
          isi: "Promo Desember Serum Contoh 30 ml diskon 10% (Rp116.100). Kode GLOW10 berlaku 1-15 Desember 2026.",
          diskon_persen: 10,
          status: "dipakai",
          pelanggaran: [],
        },
        captionAssets: [
          {
            id: "dec_ast_1",
            jenis: "caption",
            brief_id: "brf_0",
            brief_versi: 1,
            pelanggan: null,
            isi: "Promo Desember Serum Contoh 30 ml diskon 10% (Rp116.100). Kode GLOW10 berlaku 1-15 Desember 2026.",
            diskon_persen: 10,
            status: "dipakai",
            pelanggaran: [],
          },
        ],
        activeCaptionId: "dec_ast_1",
        salesMessage: {
          id: "dec_ast_2",
          jenis: "pesan",
          brief_id: "brf_0",
          brief_versi: 1,
          pelanggan: "Dewi",
          isi: "Halo Dewi, promo Desember Serum Contoh 30 ml hemat 10% dengan kode GLOW10 (Rp116.100).",
          diskon_persen: 10,
          status: "dipakai",
          pelanggaran: [],
        },
        salesMessages: [
          {
            id: "dec_ast_2",
            jenis: "pesan",
            brief_id: "brf_0",
            brief_versi: 1,
            pelanggan: "Dewi",
            isi: "Halo Dewi, promo Desember Serum Contoh 30 ml hemat 10% dengan kode GLOW10 (Rp116.100).",
            diskon_persen: 10,
            status: "dipakai",
            pelanggaran: [],
          },
        ],
        activeSalesMessageId: "dec_ast_2",
        links: [
          { id: "dec_lnk_1", kode: "dec-ig", kanal: "Instagram", tujuan: "whatsapp", kunjungan: 198 },
          { id: "dec_lnk_2", kode: "dec-tt", kanal: "TikTok", tujuan: "whatsapp", kunjungan: 120 },
        ],
        lastReachReport: null,
        evaluation: MOCK_EVALUATION_DEC,
      },
    ],
    activeCampaignId: "cmp_1",
    researchFindings: MOCK_BRAND_CONTOH_RESEARCH,
    lastCsvReport: null,
    lastReachReport: null,
    profile: MOCK_PROFILE,
    strategyBlocks: INITIAL_STRATEGY_BLOCKS,
    briefs: [MOCK_BRIEF_V1],
    activeBriefIndex: 0,
    briefChat: MOCK_BRIEF_CHAT,
    tasks: MOCK_TASKS,
    roleChat: MOCK_ROLE_CHAT,
    captionAsset: MOCK_CAPTION_ASSET,
    captionAssets: [MOCK_CAPTION_ASSET],
    activeCaptionId: MOCK_CAPTION_ASSET.id,
    customers: MOCK_CUSTOMERS,
    salesMessage: MOCK_SALES_MESSAGE,
    salesMessages: [MOCK_SALES_MESSAGE],
    activeSalesMessageId: MOCK_SALES_MESSAGE.id,
    links: MOCK_LINKS,
    evaluation: MOCK_EVALUATION_DEC,
    subAgents: INITIAL_SUBAGENTS,
    activeAgentId: "agent_utama",
    meetingMessages: INITIAL_MEETING_MESSAGES,
    meetingNotes: INITIAL_MEETING_NOTES,
    financeNote: INITIAL_FINANCE_NOTE,
    ...buildDefaultRoleModules({
      idPrefix: "bc",
      modelBisnis: "b2c",
      companyName: "Brand Contoh",
      mainProduct: "Serum Contoh 30 ml",
      unitPrice: 129000,
      discountCap: 15,
      promoCode: "GLOW10",
    }),
    ...buildDefaultGrowthWorkbench({
      idPrefix: "bc",
      modelBisnis: "b2c",
      companyName: "Brand Contoh",
      mainProduct: "Serum Contoh 30 ml",
      unitPrice: 129000,
      discountPct: 10,
      promoCode: "GLOW10",
    }),
    ragSettings: createDefaultRagSettings(),
    ragDocuments: buildDefaultRagDocuments(
      "Brand Contoh",
      "Serum Contoh 30 ml (Rp129.000)",
      15,
      "https://brand-contoh.example",
    ),
    integrations: buildDefaultIntegrations("Brand Contoh", true),
    logs: MOCK_LOGS,
    copilotMessages: [
      {
        id: "cp_init",
        pengirim: "ai",
        agentNama: "Flowkestra Utama",
        konteksRoute: "/",
        teks: "Saya mengikuti konteks halaman yang Anda buka dan memori perusahaan aktif. Minta saya menyusun draf di kanvas. Keputusan setujui, kirim, atau unggah tetap Anda klik sendiri.",
        waktu: "Siap",
      },
    ],
  },
  {
    id: "prs_2",
    nama: "Kopi Nusantara",
    inisial: "KN",
    industri: "Kopi & Minuman",
    modelBisnis: "umkm",
    onboardingDone: true,
    tourDone: true,
    products: [
      {
        id: "prd_kn_1",
        nama: "Kopi Susu Gula Aren 1 Liter",
        hargaNormal: 85000,
        batasDiskonPersen: 20,
      },
      {
        id: "prd_kn_2",
        nama: "Cold Brew Arabika 500 ml",
        hargaNormal: 55000,
        batasDiskonPersen: 15,
      },
    ],
    campaigns: [
      {
        id: "kn_cmp_1",
        nama: "Bundling Kopi Kantor",
        status: "draf",
        briefs: [
          {
            id: "kn_brf_1",
            campaign_id: "kn_cmp_1",
            versi: 1,
            status: "diajukan",
            isi: {
              nama_campaign: "Bundling Kopi Kantor",
              tujuan: "Meningkatkan repeat order pelanggan literan",
              audiens: "Pekerja kantoran usia 23-35 tahun",
              produk: "Kopi Susu Gula Aren 1 Liter",
              harga_normal: 85000,
              diskon_persen: 15,
              diskon_sales_maks_persen: 20,
              kode_promo: "NGOPIDULU",
              channel: ["Instagram", "WhatsApp"],
              anggaran_rupiah: 1800000,
              tanggal_mulai: "2027-01-12",
              tanggal_selesai: "2027-01-19",
              target_reach: 12000,
              target_klik_wa: 200,
              target_order: 50,
            },
            hitungan: {
              harga_promo: 72250,
              batas_diskon_persen: 20,
              bagian_kosong: [],
              bisa_diajukan: true,
            },
            catatan: null,
            diputuskan_oleh: null,
            diputuskan_pada: null,
          },
        ],
        activeBriefIndex: 0,
        briefChat: [
          {
            id: "kn_bc_1",
            pengirim: "pengguna",
            nama: "Tim Kreatif",
            teks: "Brief Bundling Kopi Kantor sudah diisi lengkap Rp1.800.000 dan siap ditinjau Owner.",
            waktu: "27 Des 2026, 15:10 WIB",
          },
        ],
        streamSteps: MOCK_STREAM_STEPS,
        researchFindings: [],
        tasks: [
          {
            id: "kn_t_1",
            peran: "marketing",
            judul: "Terbitkan foto menu literan dengan kode NGOPIDULU (diskon 15%)",
            selesai: false,
          },
          {
            id: "kn_t_2",
            peran: "sales",
            judul: "Sapa pelanggan paket kantor menjelang hari Senin",
            selesai: false,
          },
        ],
        captionAsset: {
          id: "kn_ast_1",
          jenis: "caption",
          brief_id: "kn_brf_1",
          brief_versi: 1,
          pelanggan: null,
          isi: "Stok kopi seminggu cukup pakai Kopi Susu 1L, hemat 15% dengan kode NGOPIDULU!",
          diskon_persen: 15,
          status: "lolos",
          pelanggaran: [],
        },
        captionAssets: [
          {
            id: "kn_ast_1",
            jenis: "caption",
            brief_id: "kn_brf_1",
            brief_versi: 1,
            pelanggan: null,
            isi: "Stok kopi seminggu cukup pakai Kopi Susu 1L, hemat 15% dengan kode NGOPIDULU!",
            diskon_persen: 15,
            status: "lolos",
            pelanggaran: [],
          },
        ],
        activeCaptionId: "kn_ast_1",
        salesMessage: {
          id: "kn_ast_2",
          jenis: "pesan",
          brief_id: "kn_brf_1",
          brief_versi: 1,
          pelanggan: "Rina",
          isi: "Halo Rina, stok Kopi Susu 1L untuk minggu ini ada diskon 15% pakai kode NGOPIDULU (Rp72.250). Mau dikirim Senin pagi?",
          diskon_persen: 15,
          status: "lolos",
          pelanggaran: [],
        },
        salesMessages: [
          {
            id: "kn_ast_2",
            jenis: "pesan",
            brief_id: "kn_brf_1",
            brief_versi: 1,
            pelanggan: "Rina",
            isi: "Halo Rina, stok Kopi Susu 1L untuk minggu ini ada diskon 15% pakai kode NGOPIDULU (Rp72.250). Mau dikirim Senin pagi?",
            diskon_persen: 15,
            status: "lolos",
            pelanggaran: [],
          },
        ],
        activeSalesMessageId: "kn_ast_2",
        links: [
          {
            id: "kn_lnk_1",
            kode: "ngopi-ig",
            kanal: "Instagram",
            tujuan: "whatsapp",
            kunjungan: 245,
          },
        ],
        lastReachReport: null,
        evaluation: {
          campaign_id: "kn_cmp_0",
          selesai: true,
          tahap: [
            { tahap: "TOFU", ukuran: "reach", target: 12000, hasil: 11400, status: "tidak_tercapai" },
            { tahap: "MOFU", ukuran: "klik_wa", target: 200, hasil: 245, status: "tercapai" },
            { tahap: "BOFU", ukuran: "order", target: 50, hasil: 52, status: "tercapai" },
          ],
          omzet: 3757000,
          penjelasan: null,
          saran: null,
        },
      },
    ],
    activeCampaignId: "kn_cmp_1",
    researchFindings: [],
    lastCsvReport: null,
    lastReachReport: null,
    profile: {
      status: "dikonfirmasi",
      versi: 1,
      diperbarui_oleh: "Owner",
      url_halaman: "https://kopi-nusantara.example",
      bagian: [
        {
          kunci: "nama",
          label: "Nama perusahaan",
          nilai: "Kopi Nusantara",
          sumber: "Brand Guidelines Figma (contoh)",
          wajib: true,
        },
        {
          kunci: "produk",
          label: "Produk utama dan harga normal",
          nilai: "Kopi Susu Gula Aren 1 Liter (Rp85.000), Cold Brew Arabika 500 ml (Rp55.000)",
          sumber: "Katalog contoh",
          wajib: true,
        },
        {
          kunci: "batas_diskon_persen",
          label: "Batas diskon perusahaan",
          nilai: "20%",
          sumber: "Aturan Owner",
          wajib: true,
        },
        {
          kunci: "pembeli_utama",
          label: "Pembeli utama",
          nilai: "Pekerja kantoran & komunitas kopi rumahan",
          sumber: "Input Owner",
          wajib: true,
        },
        {
          kunci: "gaya_bahasa",
          label: "Gaya bahasa",
          nilai: "Hangat, santai, dan langsung ke rasa",
          sumber: "Input Owner",
          wajib: false,
        },
        {
          kunci: "manfaat_boleh_diklaim",
          label: "Manfaat produk yang boleh diklaim",
          nilai: "100% arabika & robusta panggang segar tiap minggu",
          sumber: "Profil terkonfirmasi",
          wajib: true,
        },
        {
          kunci: "kata_terlarang",
          label: "Kata terlarang",
          nilai: "tanpa kafein sama sekali, menyembuhkan maag",
          sumber: "Profil terkonfirmasi",
          wajib: true,
        },
        {
          kunci: "no_wa",
          label: "Nomor WhatsApp bisnis",
          nilai: "0800-0000-0002 (nomor sintetis demo)",
          sumber: "Profil terkonfirmasi",
          wajib: true,
        },
      ],
    },
    strategyBlocks: [
      {
        id: "kn_audit_1",
        tahap: "audit",
        kerangka: "SWOT",
        judul: "Posisi produk Kopi Susu 1 Liter",
        isi: "Harga Rp85.000 cocok untuk stok kulkas mingguan pekerja kantoran. Batas diskon perusahaan maksimal 20%.",
        diubahOleh: "contoh",
      },
      {
        id: "kn_focus_1",
        tahap: "focus",
        kerangka: "STP",
        judul: "Segmentasi pelanggan kantoran",
        isi: "Fokus pembeli ulang setiap 7 hari untuk kebutuhan meja kerja.",
        diubahOleh: "contoh",
      },
      {
        id: "kn_execute_1",
        tahap: "execute",
        kerangka: "4Ps + AIDA",
        judul: "Bundling Kopi Januari",
        isi: "Paket Kopi Susu 1 Liter diskon 15% kode NGOPIDULU (Rp72.250).",
        diubahOleh: "contoh",
      },
      {
        id: "kn_measure_1",
        tahap: "measure",
        kerangka: "Pipeline & Retention",
        judul: "Evaluasi bulan lalu",
        isi: "Reach 11.400 / 12.000, klik WA 245 / 200, pesanan 52 / 50, omzet Rp3.757.000.",
        diubahOleh: "contoh",
      },
    ],
    briefs: [
      {
        id: "kn_brf_1",
        campaign_id: "kn_cmp_1",
        versi: 1,
        status: "diajukan",
        isi: {
          nama_campaign: "Bundling Kopi Kantor",
          tujuan: "Meningkatkan repeat order pelanggan literan",
          audiens: "Pekerja kantoran usia 23-35 tahun",
          produk: "Kopi Susu Gula Aren 1 Liter",
          harga_normal: 85000,
          diskon_persen: 15,
          diskon_sales_maks_persen: 20,
          kode_promo: "NGOPIDULU",
          channel: ["Instagram", "WhatsApp"],
          anggaran_rupiah: 1800000,
          tanggal_mulai: "2027-01-12",
          tanggal_selesai: "2027-01-19",
          target_reach: 12000,
          target_klik_wa: 200,
          target_order: 50,
        },
        hitungan: {
          harga_promo: 72250,
          batas_diskon_persen: 20,
          bagian_kosong: [],
          bisa_diajukan: true,
        },
        catatan: null,
        diputuskan_oleh: null,
        diputuskan_pada: null,
      },
    ],
    activeBriefIndex: 0,
    briefChat: [
      {
        id: "kn_bc_1",
        pengirim: "pengguna",
        nama: "Tim Kreatif",
        teks: "Brief Bundling Kopi Kantor sudah diisi lengkap Rp1.800.000 dan siap ditinjau Owner.",
        waktu: "Contoh",
      },
    ],
    tasks: [
      {
        id: "kn_t_1",
        peran: "marketing",
        judul: "Terbitkan foto menu literan dengan kode NGOPIDULU (diskon 15%)",
        selesai: false,
      },
      {
        id: "kn_t_2",
        peran: "sales",
        judul: "Sapa pelanggan paket kantor menjelang hari Senin",
        selesai: false,
      },
    ],
    roleChat: {
      marketing: [
        {
          id: "kn_mc_1",
          pengirim: "ai",
          nama: "Flowkestra",
          teks: "Kopi Nusantara aktif. Pastikan setiap materi menggunakan diskon 15% kode NGOPIDULU.",
          waktu: "Contoh",
        },
      ],
      sales: [
        {
          id: "kn_sc_1",
          pengirim: "ai",
          nama: "Flowkestra",
          teks: "Batas diskon maksimal Sales Kopi Nusantara adalah 20%.",
          waktu: "Contoh",
        },
      ],
    },
    captionAsset: {
      id: "kn_ast_1",
      jenis: "caption",
      brief_id: "kn_brf_1",
      brief_versi: 1,
      pelanggan: null,
      isi: "Stok kopi seminggu cukup pakai Kopi Susu 1L, hemat 15% dengan kode NGOPIDULU!",
      diskon_persen: 15,
      status: "lolos",
      pelanggaran: [],
    },
    captionAssets: [
      {
        id: "kn_ast_1",
        jenis: "caption",
        brief_id: "kn_brf_1",
        brief_versi: 1,
        pelanggan: null,
        isi: "Stok kopi seminggu cukup pakai Kopi Susu 1L, hemat 15% dengan kode NGOPIDULU!",
        diskon_persen: 15,
        status: "lolos",
        pelanggaran: [],
      },
    ],
    activeCaptionId: "kn_ast_1",
    customers: [
      {
        id: "kn_plg_1",
        nama: "Rina",
        boleh_dihubungi: true,
        segmen: "waktunya_beli",
        alasan: "Order literan rutin tiap 7 hari, pesanan terakhir 8 hari lalu",
      },
    ],
    salesMessage: {
      id: "kn_ast_2",
      jenis: "pesan",
      brief_id: "kn_brf_1",
      brief_versi: 1,
      pelanggan: "Rina",
      isi: "Halo Rina, stok Kopi Susu 1L untuk minggu ini ada diskon 15% pakai kode NGOPIDULU (Rp72.250). Mau dikirim Senin pagi?",
      diskon_persen: 15,
      status: "lolos",
      pelanggaran: [],
    },
    salesMessages: [
      {
        id: "kn_ast_2",
        jenis: "pesan",
        brief_id: "kn_brf_1",
        brief_versi: 1,
        pelanggan: "Rina",
        isi: "Halo Rina, stok Kopi Susu 1L untuk minggu ini ada diskon 15% pakai kode NGOPIDULU (Rp72.250). Mau dikirim Senin pagi?",
        diskon_persen: 15,
        status: "lolos",
        pelanggaran: [],
      },
    ],
    activeSalesMessageId: "kn_ast_2",
    links: [
      {
        id: "kn_lnk_1",
        kode: "ngopi-ig",
        kanal: "Instagram",
        tujuan: "whatsapp",
        kunjungan: 245,
      },
    ],
    evaluation: {
      campaign_id: "kn_cmp_0",
      selesai: true,
      tahap: [
        { tahap: "TOFU", ukuran: "reach", target: 12000, hasil: 11400, status: "tidak_tercapai" },
        { tahap: "MOFU", ukuran: "klik_wa", target: 200, hasil: 245, status: "tercapai" },
        { tahap: "BOFU", ukuran: "order", target: 50, hasil: 52, status: "tercapai" },
      ],
      omzet: 3757000,
      penjelasan: null,
      saran: null,
    },
    subAgents: [
      {
        id: "agent_utama",
        nama: "Flowkestra Utama",
        peranSasaran: "semua",
        ringkasan: "Asisten umum untuk Kopi Nusantara.",
        aturan: "Selalu gunakan diskon maksimal 20% dan kode NGOPIDULU untuk campaign saat ini.",
        bawaan: true,
      },
    ],
    activeAgentId: "agent_utama",
    meetingMessages: [
      {
        id: "kn_mt_1",
        pelaku: "Owner",
        peran: "owner",
        teks: "Brief Bundling Kopi Kantor siap ditinjau agar bisa jalan minggu ini.",
        waktu: "Contoh",
      },
    ],
    meetingNotes: "1. Tinjau brief Bundling Kopi Kantor.\n2. Siapkan pengingat Senin untuk pelanggan rutin.",
    financeNote: {
      catatanAnggaran: "Anggaran Bundling Kopi Kantor Rp1.800.000 masih di bawah batas diskon 20%.",
      biayaProduksiPerUnit: "Rp34.000 (contoh internal)",
      targetBatasDiskon: "20% (dari profil Kopi Nusantara)",
      statusTinjauan: "sesuai_batas",
    },
    ...buildDefaultRoleModules({
      idPrefix: "kn",
      modelBisnis: "umkm",
      companyName: "Kopi Nusantara",
      mainProduct: "Kopi Susu Gula Aren 1 Liter",
      unitPrice: 85000,
      discountCap: 20,
      promoCode: "NGOPIDULU",
    }),
    ...buildDefaultGrowthWorkbench({
      idPrefix: "kn",
      modelBisnis: "umkm",
      companyName: "Kopi Nusantara",
      mainProduct: "Kopi Susu Gula Aren 1 Liter",
      unitPrice: 85000,
      discountPct: 15,
      promoCode: "NGOPIDULU",
    }),
    ragSettings: createDefaultRagSettings(),
    ragDocuments: buildDefaultRagDocuments(
      "Kopi Nusantara",
      "Kopi Susu Gula Aren 1 Liter (Rp85.000)",
      20,
      "https://kopi-nusantara.example",
    ),
    integrations: buildDefaultIntegrations("Kopi Nusantara", false),
    logs: [
      {
        id: "kn_log_1",
        kategori: "brief",
        pelaku: "Tim Kreatif",
        peran: "kreatif",
        aksi: "Mengajukan brief Bundling Kopi Kantor versi 1 ke Owner.",
        waktu: "27 Des 2026, 15:12 WIB",
      },
    ],
    copilotMessages: [
      {
        id: "kn_cp_init",
        pengirim: "ai",
        agentNama: "Flowkestra Utama",
        konteksRoute: "/",
        teks: "Memori Kopi Nusantara aktif (Kopi Susu 1 Liter, kode NGOPIDULU, diskon 15%). Apa yang ingin disusun hari ini?",
        waktu: "Siap",
      },
    ],
  },
  {
    id: "prs_3",
    nama: "Artha Solusi",
    inisial: "AS",
    industri: "Kemasan & Supply B2B",
    modelBisnis: "b2b",
    onboardingDone: true,
    tourDone: true,
    products: [
      {
        id: "prd_as_1",
        nama: "Paket Karton Food-Grade 100 pcs",
        hargaNormal: 2400000,
        batasDiskonPersen: 12,
      },
      {
        id: "prd_as_2",
        nama: "Box Corrugated Custom 250 pcs",
        hargaNormal: 5200000,
        batasDiskonPersen: 10,
      },
    ],
    campaigns: [
      {
        id: "as_cmp_1",
        nama: "Kontrak Kemasan Q1 2027",
        status: "berjalan",
        briefs: [
          {
            id: "as_brf_1",
            campaign_id: "as_cmp_1",
            versi: 1,
            status: "disetujui",
            isi: {
              nama_campaign: "Kontrak Kemasan Q1 2027",
              tujuan: "Menambah 8 klien kontrak baru termin Net-30",
              audiens: "Purchasing & operasional F&B skala menengah",
              produk: "Paket Karton Food-Grade 100 pcs",
              harga_normal: 2400000,
              diskon_persen: 10,
              diskon_sales_maks_persen: 12,
              kode_promo: "ARTHA10",
              channel: ["LinkedIn", "Email", "WhatsApp"],
              anggaran_rupiah: 4500000,
              tanggal_mulai: "2027-01-05",
              tanggal_selesai: "2027-02-28",
              target_reach: 15000,
              target_klik_wa: 120,
              target_order: 8,
            },
            hitungan: {
              harga_promo: 2160000,
              batas_diskon_persen: 12,
              bagian_kosong: [],
              bisa_diajukan: true,
            },
            catatan: "Disetujui untuk penawaran B2B Q1.",
            diputuskan_oleh: "Owner",
            diputuskan_pada: "2026-12-27",
          },
        ],
        activeBriefIndex: 0,
        briefChat: [
          {
            id: "as_bc_1",
            pengirim: "pengguna",
            nama: "Tim Kreatif",
            teks: "Brief Kontrak Kemasan Q1 2027 sudah disetujui dengan kode ARTHA10 dan batas diskon 12%.",
            waktu: "27 Des 2026, 11:20 WIB",
          },
        ],
        streamSteps: MOCK_STREAM_STEPS,
        researchFindings: [],
        tasks: [
          {
            id: "as_t_1",
            peran: "marketing",
            judul: "Terbitkan studi kasus pengadaan di LinkedIn dan kirim katalog ke daftar prospek",
            selesai: false,
          },
          {
            id: "as_t_2",
            peran: "sales",
            judul: "Konversi quotation CV Maju Bersama menjadi tagihan Net-30",
            selesai: false,
          },
        ],
        captionAsset: {
          id: "as_ast_1",
          jenis: "caption",
          brief_id: "as_brf_1",
          brief_versi: 1,
          pelanggan: null,
          isi: "Jaga kelancaran stok kemasan food-grade usaha Anda di Q1 dengan termin Net-30 dan faktur PPN. Hemat 10% dengan kode ARTHA10.",
          diskon_persen: 10,
          status: "lolos",
          pelanggaran: [],
        },
        captionAssets: [
          {
            id: "as_ast_1",
            jenis: "caption",
            brief_id: "as_brf_1",
            brief_versi: 1,
            pelanggan: null,
            isi: "Jaga kelancaran stok kemasan food-grade usaha Anda di Q1 dengan termin Net-30 dan faktur PPN. Hemat 10% dengan kode ARTHA10.",
            diskon_persen: 10,
            status: "lolos",
            pelanggaran: [],
          },
        ],
        activeCaptionId: "as_ast_1",
        salesMessage: {
          id: "as_ast_2",
          jenis: "pesan",
          brief_id: "as_brf_1",
          brief_versi: 1,
          pelanggan: "CV Maju Bersama",
          isi: "Halo Bu Nadia, izin menindaklanjuti proposal Paket Karton Food-Grade 100 pcs dengan diskon kontrak Q1 10% (kode ARTHA10) dan termin Net-30.",
          diskon_persen: 10,
          status: "lolos",
          pelanggaran: [],
        },
        salesMessages: [
          {
            id: "as_ast_2",
            jenis: "pesan",
            brief_id: "as_brf_1",
            brief_versi: 1,
            pelanggan: "CV Maju Bersama",
            isi: "Halo Bu Nadia, izin menindaklanjuti proposal Paket Karton Food-Grade 100 pcs dengan diskon kontrak Q1 10% (kode ARTHA10) dan termin Net-30.",
            diskon_persen: 10,
            status: "lolos",
            pelanggaran: [],
          },
        ],
        activeSalesMessageId: "as_ast_2",
        links: [
          {
            id: "as_lnk_1",
            kode: "artha-li",
            kanal: "LinkedIn",
            tujuan: "halaman",
            kunjungan: 142,
          },
        ],
        lastReachReport: null,
        evaluation: {
          campaign_id: "as_cmp_0",
          selesai: true,
          tahap: [
            { tahap: "TOFU", ukuran: "reach", target: 15000, hasil: 16200, status: "tercapai" },
            { tahap: "MOFU", ukuran: "klik_wa", target: 120, hasil: 142, status: "tercapai" },
            { tahap: "BOFU", ukuran: "order", target: 8, hasil: 8, status: "tercapai" },
          ],
          omzet: 19200000,
          penjelasan: null,
          saran: null,
        },
      },
    ],
    activeCampaignId: "as_cmp_1",
    researchFindings: [],
    lastCsvReport: null,
    lastReachReport: null,
    profile: {
      status: "dikonfirmasi",
      versi: 1,
      diperbarui_oleh: "Owner",
      url_halaman: "https://artha-solusi.example",
      bagian: [
        {
          kunci: "nama",
          label: "Nama perusahaan",
          nilai: "Artha Solusi",
          sumber: "Profil terkonfirmasi",
          wajib: true,
        },
        {
          kunci: "produk",
          label: "Produk utama dan harga normal",
          nilai: "Paket Karton Food-Grade 100 pcs (Rp2.400.000), Box Corrugated Custom 250 pcs (Rp5.200.000)",
          sumber: "Profil terkonfirmasi",
          wajib: true,
        },
        {
          kunci: "batas_diskon_persen",
          label: "Batas diskon perusahaan",
          nilai: "12%",
          sumber: "Profil terkonfirmasi",
          wajib: true,
        },
        {
          kunci: "pembeli_utama",
          label: "Pembeli utama",
          nilai: "Manajer pengadaan F&B, hotel, dan pabrik makanan skala menengah",
          sumber: "Profil terkonfirmasi",
          wajib: true,
        },
        {
          kunci: "gaya_bahasa",
          label: "Gaya bahasa",
          nilai: "Lugas, profesional, fokus kepastian jadwal kirim dan termin Net-30",
          sumber: "Profil terkonfirmasi",
          wajib: false,
        },
        {
          kunci: "manfaat_boleh_diklaim",
          label: "Manfaat produk yang boleh diklaim",
          nilai: "Sertifikasi food-grade, pengiriman terjadwal mingguan, faktur pajak PPN",
          sumber: "Profil terkonfirmasi",
          wajib: true,
        },
        {
          kunci: "kata_terlarang",
          label: "Kata terlarang",
          nilai: "dijamin termurah se-Indonesia, bebas risiko 100%",
          sumber: "Profil terkonfirmasi",
          wajib: true,
        },
        {
          kunci: "no_wa",
          label: "Nomor WhatsApp bisnis",
          nilai: "0800-0000-0003 (nomor sintetis demo)",
          sumber: "Profil terkonfirmasi",
          wajib: true,
        },
      ],
    },
    strategyBlocks: [
      {
        id: "as_audit_1",
        tahap: "audit",
        kerangka: "SWOT",
        judul: "Kekuatan supply B2B Artha Solusi",
        isi: "Paket Karton Food-Grade 100 pcs (Rp2.400.000) dengan termin Net-30 dan faktur PPN. Batas diskon perusahaan 12%.",
        diubahOleh: "contoh",
      },
      {
        id: "as_focus_1",
        tahap: "focus",
        kerangka: "STP",
        judul: "Target pengadaan korporasi",
        isi: "Fokus pada manajer purchasing hotel, katering, dan produsen makanan.",
        diubahOleh: "contoh",
      },
      {
        id: "as_execute_1",
        tahap: "execute",
        kerangka: "4Ps + AIDA",
        judul: "Penawaran kontrak Q1 2027",
        isi: "Diskon kontrak perdana 10% dengan kode ARTHA10 (Rp2.160.000 sebelum PPN 11%), saluran LinkedIn, Email, dan WhatsApp Sales.",
        diubahOleh: "contoh",
      },
      {
        id: "as_measure_1",
        tahap: "measure",
        kerangka: "Pipeline & AR",
        judul: "Evaluasi kuartal berjalan",
        isi: "Omzet Rp19.200.000 dari kontrak PO Q4. Fokus berikutnya percepat penagihan piutang jatuh tempo.",
        diubahOleh: "contoh",
      },
    ],
    briefs: [
      {
        id: "as_brf_1",
        campaign_id: "as_cmp_1",
        versi: 1,
        status: "disetujui",
        isi: {
          nama_campaign: "Kontrak Kemasan Q1 2027",
          tujuan: "Menambah 8 klien kontrak baru termin Net-30",
          audiens: "Purchasing & operasional F&B skala menengah",
          produk: "Paket Karton Food-Grade 100 pcs",
          harga_normal: 2400000,
          diskon_persen: 10,
          diskon_sales_maks_persen: 12,
          kode_promo: "ARTHA10",
          channel: ["LinkedIn", "Email", "WhatsApp"],
          anggaran_rupiah: 4500000,
          tanggal_mulai: "2027-01-05",
          tanggal_selesai: "2027-02-28",
          target_reach: 15000,
          target_klik_wa: 120,
          target_order: 8,
        },
        hitungan: {
          harga_promo: 2160000,
          batas_diskon_persen: 12,
          bagian_kosong: [],
          bisa_diajukan: true,
        },
        catatan: "Disetujui untuk penawaran B2B Q1.",
        diputuskan_oleh: "Owner",
        diputuskan_pada: "2026-12-27",
      },
    ],
    activeBriefIndex: 0,
    briefChat: [
      {
        id: "as_bc_1",
        pengirim: "pengguna",
        nama: "Tim Kreatif",
        teks: "Brief Kontrak Kemasan Q1 2027 sudah disetujui dengan kode ARTHA10 dan batas diskon 12%.",
        waktu: "Contoh",
      },
    ],
    tasks: [
      {
        id: "as_t_1",
        peran: "marketing",
        judul: "Terbitkan studi kasus pengadaan di LinkedIn dan kirim katalog ke daftar prospek",
        selesai: false,
      },
      {
        id: "as_t_2",
        peran: "sales",
        judul: "Konversi quotation CV Maju Bersama menjadi tagihan Net-30",
        selesai: false,
      },
    ],
    roleChat: {
      marketing: [
        {
          id: "as_mc_1",
          pengirim: "ai",
          nama: "Flowkestra",
          teks: "Ruang kerja B2B Artha Solusi aktif. Gunakan bahasa profesional dan sertakan syarat termin Net-30.",
          waktu: "Contoh",
        },
      ],
      sales: [
        {
          id: "as_sc_1",
          pengirim: "ai",
          nama: "Flowkestra",
          teks: "Pipeline B2B aktif. Batas diskon maksimal Sales 12% dengan kode ARTHA10.",
          waktu: "Contoh",
        },
      ],
    },
    captionAsset: {
      id: "as_ast_1",
      jenis: "caption",
      brief_id: "as_brf_1",
      brief_versi: 1,
      pelanggan: null,
      isi: "Jaga kelancaran stok kemasan food-grade usaha Anda di Q1 dengan termin Net-30 dan faktur PPN. Hemat 10% dengan kode ARTHA10.",
      diskon_persen: 10,
      status: "lolos",
      pelanggaran: [],
    },
    captionAssets: [
      {
        id: "as_ast_1",
        jenis: "caption",
        brief_id: "as_brf_1",
        brief_versi: 1,
        pelanggan: null,
        isi: "Jaga kelancaran stok kemasan food-grade usaha Anda di Q1 dengan termin Net-30 dan faktur PPN. Hemat 10% dengan kode ARTHA10.",
        diskon_persen: 10,
        status: "lolos",
        pelanggaran: [],
      },
    ],
    activeCaptionId: "as_ast_1",
    customers: [
      {
        id: "as_plg_1",
        nama: "CV Maju Bersama",
        boleh_dihubungi: true,
        segmen: "waktunya_beli",
        alasan: "Restock karton bulanan, quotation Q1 sudah terkirim",
      },
      {
        id: "as_plg_2",
        nama: "Hotel Senja",
        boleh_dihubungi: true,
        segmen: "waktunya_beli",
        alasan: "Tahap negosiasi vendor tahunan 2027",
      },
      {
        id: "as_plg_3",
        nama: "PT Sinar Pangan",
        boleh_dihubungi: false,
        segmen: "perlu_manusia",
        alasan: "Menunggu konfirmasi resmi email procurement sebelum follow-up WA",
      },
    ],
    salesMessage: {
      id: "as_ast_2",
      jenis: "pesan",
      brief_id: "as_brf_1",
      brief_versi: 1,
      pelanggan: "CV Maju Bersama",
      isi: "Halo Bu Nadia, izin menindaklanjuti proposal Paket Karton Food-Grade 100 pcs dengan diskon kontrak Q1 10% (kode ARTHA10) dan termin Net-30.",
      diskon_persen: 10,
      status: "lolos",
      pelanggaran: [],
    },
    salesMessages: [
      {
        id: "as_ast_2",
        jenis: "pesan",
        brief_id: "as_brf_1",
        brief_versi: 1,
        pelanggan: "CV Maju Bersama",
        isi: "Halo Bu Nadia, izin menindaklanjuti proposal Paket Karton Food-Grade 100 pcs dengan diskon kontrak Q1 10% (kode ARTHA10) dan termin Net-30.",
        diskon_persen: 10,
        status: "lolos",
        pelanggaran: [],
      },
    ],
    activeSalesMessageId: "as_ast_2",
    links: [
      {
        id: "as_lnk_1",
        kode: "artha-li",
        kanal: "LinkedIn",
        tujuan: "halaman",
        kunjungan: 142,
      },
    ],
    evaluation: {
      campaign_id: "as_cmp_0",
      selesai: true,
      tahap: [
        { tahap: "TOFU", ukuran: "reach", target: 15000, hasil: 16200, status: "tercapai" },
        { tahap: "MOFU", ukuran: "klik_wa", target: 120, hasil: 142, status: "tercapai" },
        { tahap: "BOFU", ukuran: "order", target: 8, hasil: 8, status: "tercapai" },
      ],
      omzet: 19200000,
      penjelasan: null,
      saran: null,
    },
    subAgents: [
      {
        id: "agent_utama",
        nama: "Flowkestra Utama",
        peranSasaran: "semua",
        ringkasan: "Asisten utama untuk operasional B2B Artha Solusi.",
        aturan: "Gunakan termin Net-30, sertakan PPN 11% pada quotation B2B, dan kunci batas diskon 12%.",
        bawaan: true,
      },
    ],
    activeAgentId: "agent_utama",
    meetingMessages: [
      {
        id: "as_mt_1",
        pelaku: "Owner",
        peran: "owner",
        teks: "Prioritas minggu ini: selesaikan penawaran Hotel Senja dan tagih piutang jatuh tempo.",
        waktu: "Contoh",
      },
    ],
    meetingNotes: "1. Follow-up proposal Hotel Senja.\n2. Konversi quotation CV Maju Bersama ke tagihan Net-30.",
    financeNote: {
      catatanAnggaran: "Anggaran Q1 Rp4.500.000 sudah disetujui Owner.",
      biayaProduksiPerUnit: "1450000",
      targetBatasDiskon: "12% (dari profil Artha Solusi)",
      statusTinjauan: "sesuai_batas",
    },
    ...buildDefaultRoleModules({
      idPrefix: "as",
      modelBisnis: "b2b",
      companyName: "Artha Solusi",
      mainProduct: "Paket Karton Food-Grade 100 pcs",
      unitPrice: 2400000,
      discountCap: 12,
      promoCode: "ARTHA10",
    }),
    ...buildDefaultGrowthWorkbench({
      idPrefix: "as",
      modelBisnis: "b2b",
      companyName: "Artha Solusi",
      mainProduct: "Paket Karton Food-Grade 100 pcs",
      unitPrice: 2400000,
      discountPct: 10,
      promoCode: "ARTHA10",
    }),
    ragSettings: createDefaultRagSettings(),
    ragDocuments: buildDefaultRagDocuments(
      "Artha Solusi",
      "Paket Karton Food-Grade 100 pcs (Rp2.400.000)",
      12,
      "https://artha-solusi.example",
    ),
    integrations: buildDefaultIntegrations("Artha Solusi", false),
    logs: [
      {
        id: "as_log_1",
        kategori: "brief",
        pelaku: "Owner",
        peran: "owner",
        aksi: "Menyetujui brief Kontrak Kemasan Q1 2027.",
        waktu: "27 Des 2026, 11:30 WIB",
      },
    ],
    copilotMessages: [
      {
        id: "as_cp_init",
        pengirim: "ai",
        agentNama: "Flowkestra Utama",
        konteksRoute: "/",
        teks: "Ruang kerja B2B Artha Solusi aktif (Paket Karton Food-Grade, kode ARTHA10, diskon maks 12%, PPN 11%). Apa yang ingin disiapkan?",
        waktu: "Siap",
      },
    ],
  },
];

export const INITIAL_SUBSCRIPTIONS: TenantSubscription[] = [
  {
    id: "sub_1",
    businessId: "prs_1",
    namaPerusahaan: "Brand Contoh",
    emailPemilik: "owner@brand-contoh.example",
    paket: "multi_bisnis",
    jumlahBisnisMaks: 5,
    hargaBulananRupiah: 349000,
    status: "aktif",
    kedaluwarsaPada: "2027-02-01",
    pembayaranTerakhirPada: "2026-12-28",
  },
  {
    id: "sub_2",
    businessId: "prs_2",
    namaPerusahaan: "Kopi Nusantara",
    emailPemilik: "owner@brand-contoh.example",
    paket: "multi_bisnis",
    jumlahBisnisMaks: 5,
    hargaBulananRupiah: 349000,
    status: "aktif",
    kedaluwarsaPada: "2027-02-01",
    pembayaranTerakhirPada: "2026-12-28",
  },
  {
    id: "sub_artha",
    businessId: "prs_3",
    namaPerusahaan: "Artha Solusi",
    emailPemilik: "owner@brand-contoh.example",
    paket: "enterprise",
    jumlahBisnisMaks: 20,
    hargaBulananRupiah: 890000,
    status: "aktif",
    kedaluwarsaPada: "2027-02-15",
    pembayaranTerakhirPada: "2026-12-28",
  },
  {
    id: "sub_3",
    businessId: "prs_ext_3",
    namaPerusahaan: "Studio Rona",
    emailPemilik: "keuangan@studio-rona.example",
    paket: "tunggal",
    jumlahBisnisMaks: 1,
    hargaBulananRupiah: 149000,
    status: "menunggu_verifikasi",
    kedaluwarsaPada: "2027-01-05",
    pembayaranTerakhirPada: null,
  },
  {
    id: "sub_4",
    businessId: "prs_ext_4",
    namaPerusahaan: "Klinik Sehat Mandiri",
    emailPemilik: "admin@klinik-sehat.example",
    paket: "multi_bisnis",
    jumlahBisnisMaks: 5,
    hargaBulananRupiah: 349000,
    status: "masa_tenggang",
    kedaluwarsaPada: "2026-12-31",
    pembayaranTerakhirPada: "2026-11-30",
  },
  {
    id: "sub_5",
    businessId: "prs_ext_5",
    namaPerusahaan: "Batik Senja Solo",
    emailPemilik: "pemilik@batik-senja.example",
    paket: "tunggal",
    jumlahBisnisMaks: 1,
    hargaBulananRupiah: 149000,
    status: "kedaluwarsa",
    kedaluwarsaPada: "2026-12-19",
    pembayaranTerakhirPada: "2026-11-19",
  },
];
