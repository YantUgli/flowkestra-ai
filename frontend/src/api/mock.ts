import type {
  ApiErrorResponse,
  AssetItem,
  AssetStatus,
  BriefResponse,
  BriefStatus,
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
} from "./types.ts";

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
};

export const MOCK_PROFILE: ProfileMock = {
  status: "dikonfirmasi",
  versi: 1,
  diperbarui_oleh: "Owner",
  url_halaman: "",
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
      nilai: "Serum Contoh 30 ml (Rp129.000)",
      sumber: "Contoh brief (§8.3)",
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
      nilai: "Belum diisi (lengkapi lewat Automate AI atau tugas 2.3)",
      sumber: "Menunggu input",
      wajib: false,
    },
    {
      kunci: "manfaat_boleh_diklaim",
      label: "Manfaat produk yang boleh diklaim",
      nilai: "Belum diisi (lengkapi lewat Automate AI atau tugas 2.3)",
      sumber: "Menunggu input",
      wajib: true,
    },
    {
      kunci: "kata_terlarang",
      label: "Kata terlarang",
      nilai: "Belum diisi (lengkapi lewat Automate AI atau tugas 2.3)",
      sumber: "Menunggu input",
      wajib: true,
    },
    {
      kunci: "no_wa",
      label: "Nomor WhatsApp bisnis",
      nilai: "Belum diisi (hanya nomor sintetis untuk demo)",
      sumber: "Menunggu input",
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
    kategori: "brief",
    pelaku: "Tim Kreatif",
    peran: "kreatif",
    aksi: "Membuat draf brief Serum Januari versi 1 (anggaran belum diisi).",
    waktu: "Data contoh §8.3",
  },
  {
    id: "log_2",
    kategori: "aset",
    pelaku: "Sistem pemeriksa",
    peran: "sistem",
    aksi: "Menahan caption Serum Januari karena pelanggaran P-01 (diskon 20% berbeda dari 10%).",
    waktu: "Data contoh §8.3",
  },
  {
    id: "log_3",
    kategori: "profil",
    pelaku: "Owner",
    peran: "owner",
    aksi: "Ruang demo contoh memuat akun siap pakai dan sisa 40 proses AI.",
    waktu: "Data contoh §8.3",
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
