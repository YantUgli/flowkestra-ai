/**
 * Shared plain-Indonesian metadata for GIA's gentle, once-only first-visit welcome
 * across customizable workspace rooms/tabs.
 * Pure TypeScript so both Convex backend tools and React UI share one source of truth.
 */

export const CUSTOMIZABLE_AREA_KEYS = [
  "inbox",
  "pipeline",
  "contacts",
  "bookings",
  "catalog",
  "automations",
  "campaigns",
  "links",
  "forms",
  "chatbots",
  "broadcasts",
  "landing",
  "social",
  "calendar",
] as const;

export type CustomizableAreaKey = (typeof CUSTOMIZABLE_AREA_KEYS)[number];

const CUSTOMIZABLE_AREA_SET = new Set<string>(CUSTOMIZABLE_AREA_KEYS);

export function isCustomizableAreaKey(value: string | null | undefined): value is CustomizableAreaKey {
  return Boolean(value && CUSTOMIZABLE_AREA_SET.has(value));
}

export type AreaFirstVisitGuide = {
  key: CustomizableAreaKey;
  defaultLabel: string;
  section: "sales_ops" | "marketing" | "creative_social";
  whyEmpty: string;
  howPopulated: string;
  sampleSummary: string;
  canRenameTab: boolean;
  canCustomizeStages: boolean;
  connectPrompt: string;
};

export const AREA_FIRST_VISIT_GUIDES: Record<CustomizableAreaKey, AreaFirstVisitGuide> = {
  inbox: {
    key: "inbox",
    defaultLabel: "Inbox",
    section: "sales_ops",
    whyEmpty: "Kotak masuk masih kosong karena belum ada nomor WhatsApp atau formulir yang mengirim chat.",
    howPopulated: "Setelah WhatsApp tersambung (Pengaturan → Channels) atau formulir diterbitkan, percakapan pelanggan muncul di sini.",
    sampleSummary: "3 contoh percakapan pelanggan",
    canRenameTab: true,
    canCustomizeStages: false,
    connectPrompt: "Pandu saya menyambungkan WhatsApp atau formulir supaya chat pelanggan masuk ke kotak masuk.",
  },
  pipeline: {
    key: "pipeline",
    defaultLabel: "Pipeline",
    section: "sales_ops",
    whyEmpty: "Pipeline belum berisi transaksi karena belum ada calon pembeli yang ditambahkan atau masuk dari formulir dan WhatsApp.",
    howPopulated: "Calon pembeli dari WhatsApp, formulir, dan tautan booking masuk ke sini otomatis. Kamu juga bisa menambahkannya sendiri.",
    sampleSummary: "3–4 contoh transaksi di tahap penjualanmu",
    canRenameTab: true,
    canCustomizeStages: true,
    connectPrompt: "Bagaimana calon pembeli bisa masuk ke Pipeline secara otomatis?",
  },
  contacts: {
    key: "contacts",
    defaultLabel: "Contacts",
    section: "sales_ops",
    whyEmpty: "Daftar kontak masih kosong karena belum ada pelanggan yang mengirim pesan, mengisi formulir, atau diimpor.",
    howPopulated: "Kontak dibuat otomatis dari WhatsApp, formulir, dan booking. Kamu juga bisa mengimpor file CSV.",
    sampleSummary: "3–4 contoh kontak dan perusahaan",
    canRenameTab: true,
    canCustomizeStages: false,
    connectPrompt: "Tunjukkan cara tercepat menambah atau mengimpor kontak di sini.",
  },
  bookings: {
    key: "bookings",
    defaultLabel: "Booking Calendar",
    section: "sales_ops",
    whyEmpty: "Kalender booking masih kosong karena belum ada tautan booking, jam yang dibuka, atau sesi.",
    howPopulated: "Buat tautan booking atau buka jam di sini, bagikan tautannya, lalu janji yang dikonfirmasi langsung masuk ke kalender ini.",
    sampleSummary: "tautan booking, jam yang dibuka, dan 2 contoh booking",
    canRenameTab: true,
    canCustomizeStages: false,
    connectPrompt: "Bantu saya menyiapkan tautan booking pertama dan jam bukanya.",
  },
  catalog: {
    key: "catalog",
    defaultLabel: "Catalog",
    section: "sales_ops",
    whyEmpty: "Katalog masih kosong karena produk, layanan, atau paketmu belum ditambahkan.",
    howPopulated: "Dengan penawaran dan harga yang benar di sini, GIA dan tim AI bisa menyebut harga yang tepat di kotak masuk dan penawaran.",
    sampleSummary: "3 contoh layanan atau paket",
    canRenameTab: true,
    canCustomizeStages: false,
    connectPrompt: "Bantu saya memasukkan layanan, paket, dan harga kami ke Katalog.",
  },
  automations: {
    key: "automations",
    defaultLabel: "Automations",
    section: "sales_ops",
    whyEmpty: "Belum ada tindak lanjut otomatis yang menyala.",
    howPopulated: "Otomatisasi memantau calon pembeli baru atau chat yang belum dibalas, lalu menyiapkan draf tindak lanjut untuk kamu setujui.",
    sampleSummary: "2 draf otomatisasi tindak lanjut",
    canRenameTab: true,
    canCustomizeStages: false,
    connectPrompt: "Sarankan satu otomatisasi tindak lanjut yang paling berguna untuk usaha saya.",
  },
  campaigns: {
    key: "campaigns",
    defaultLabel: "Campaigns",
    section: "marketing",
    whyEmpty: "Kamu belum menjalankan campaign.",
    howPopulated: "Setiap campaign menghubungkan tujuan, penawaran, konten, formulir, dan tindak lanjut dalam satu alur 4 langkah.",
    sampleSummary: "1 contoh rencana campaign lengkap",
    canRenameTab: false,
    canCustomizeStages: false,
    connectPrompt: "Bantu saya merencanakan campaign pertama dalam 1 menit.",
  },
  links: {
    key: "links",
    defaultLabel: "Links",
    section: "marketing",
    whyEmpty: "Belum ada tautan WhatsApp yang dibuat.",
    howPopulated: "Buat tautan WhatsApp terlacak untuk bio Instagram, iklan, atau situsmu, lalu arahkan calon pembeli ke timmu.",
    sampleSummary: "2 contoh tautan WhatsApp terlacak",
    canRenameTab: false,
    canCustomizeStages: false,
    connectPrompt: "Bantu saya membuat tautan WhatsApp terlacak yang pertama.",
  },
  forms: {
    key: "forms",
    defaultLabel: "Forms",
    section: "marketing",
    whyEmpty: "Kamu belum punya formulir calon pembeli.",
    howPopulated: "Terbitkan formulir di sini, bagikan tautannya atau pasang di landing page, dan setiap isian langsung masuk ke Kontak dan Pipeline.",
    sampleSummary: "1 contoh formulir pertanyaan",
    canRenameTab: false,
    canCustomizeStages: false,
    connectPrompt: "Bantu saya membuat formulir calon pembeli yang pertama.",
  },
  chatbots: {
    key: "chatbots",
    defaultLabel: "AI Chatbot",
    section: "marketing",
    whyEmpty: "Chatbot AI untuk situsmu belum disiapkan.",
    howPopulated: "Atur widget chat di sini, lalu tempel satu potongan kode di situsmu untuk menjawab pengunjung dan mencatat calon pembeli 24 jam.",
    sampleSummary: "1 contoh chatbot situs",
    canRenameTab: false,
    canCustomizeStages: false,
    connectPrompt: "Bantu saya menyiapkan chatbot AI untuk situs kami.",
  },
  broadcasts: {
    key: "broadcasts",
    defaultLabel: "Broadcasts",
    section: "marketing",
    whyEmpty: "Belum ada draf pengumuman atau broadcast WhatsApp.",
    howPopulated: "Tulis broadcast untuk mengirim kabar atau penawaran ke kontak tertentu lewat nomor WhatsApp yang tersambung.",
    sampleSummary: "2 contoh draf broadcast",
    canRenameTab: false,
    canCustomizeStages: false,
    connectPrompt: "Bantu saya menulis broadcast WhatsApp untuk pelanggan kami.",
  },
  landing: {
    key: "landing",
    defaultLabel: "Landing Pages",
    section: "creative_social",
    whyEmpty: "Belum ada landing page yang dibuat.",
    howPopulated: "Ceritakan penawaranmu ke GIA, nanti saya buatkan draf landing page yang tersambung ke formulir atau WhatsApp.",
    sampleSummary: "1 contoh landing page",
    canRenameTab: false,
    canCustomizeStages: false,
    connectPrompt: "Bantu saya merancang landing page untuk penawaran utama kami.",
  },
  social: {
    key: "social",
    defaultLabel: "Media Studio",
    section: "creative_social",
    whyEmpty: "Belum ada draf konten di Media Studio.",
    howPopulated: "Minta GIA membuat carousel LinkedIn, konten Instagram, atau visual promo sesuai gaya bahasa usahamu.",
    sampleSummary: "2 contoh draf konten",
    canRenameTab: false,
    canCustomizeStages: false,
    connectPrompt: "Buatkan draf konten media sosial pertama sesuai usaha kami.",
  },
  calendar: {
    key: "calendar",
    defaultLabel: "Posting Calendar",
    section: "creative_social",
    whyEmpty: "Posting Calendar belum berisi konten terjadwal.",
    howPopulated: "Konten yang kamu buat di Media Studio atau rencanakan bersama GIA muncul di sini, lengkap dengan tautan persetujuan yang bisa dibagikan.",
    sampleSummary: "2 contoh konten terjadwal",
    canRenameTab: false,
    canCustomizeStages: false,
    connectPrompt: "Bantu saya menyusun jadwal konten mingguan yang realistis untuk usaha saya.",
  },
};
