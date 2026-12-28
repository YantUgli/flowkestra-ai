import type {
  BusinessModel,
  BusinessWorkspace,
  PlanTier,
  SubscriptionStatus,
  TenantSubscription,
} from "./types.ts";
import { buildDefaultGrowthWorkbench } from "./growthWorkbench.ts";
import { buildDefaultRoleModules } from "./roleModules.ts";
import {
  buildDefaultIntegrations,
  buildDefaultRagDocuments,
  createDefaultRagSettings,
} from "./settingsRag.ts";

export const PLAN_META: Record<
  PlanTier,
  { label: string; maksBisnis: number; hargaBulananRupiah: number; ringkasan: string }
> = {
  tunggal: {
    label: "Bisnis Tunggal",
    maksBisnis: 1,
    hargaBulananRupiah: 149000,
    ringkasan: "1 perusahaan, semua peran tim, AI kontekstual",
  },
  multi_bisnis: {
    label: "Multi-Bisnis",
    maksBisnis: 5,
    hargaBulananRupiah: 349000,
    ringkasan: "Hingga 5 perusahaan terpisah dalam 1 akun",
  },
  enterprise: {
    label: "Korporasi",
    maksBisnis: 20,
    hargaBulananRupiah: 890000,
    ringkasan: "Hingga 20 perusahaan, sub-agent tanpa batas",
  },
};

export const SUBSCRIPTION_STATUS_META: Record<
  SubscriptionStatus,
  { label: string; tone: "growth" | "plan" | "alert" | "neutral" }
> = {
  aktif: { label: "Aktif", tone: "growth" },
  menunggu_verifikasi: { label: "Menunggu bayar", tone: "plan" },
  masa_tenggang: { label: "Segera berakhir", tone: "alert" },
  kedaluwarsa: { label: "Kedaluwarsa", tone: "alert" },
};

export function extendIsoDate(isoDate: string, daysToAdd: number): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  parsed.setUTCDate(parsed.getUTCDate() + daysToAdd);
  return parsed.toISOString().slice(0, 10);
}

export function summarizeSubscriptions(items: TenantSubscription[]): {
  aktif: number;
  menungguBayar: number;
  perluTindakanExpired: number;
  totalTagihanAktifRupiah: number;
} {
  let aktif = 0;
  let menungguBayar = 0;
  let perluTindakanExpired = 0;
  let totalTagihanAktifRupiah = 0;

  for (const item of items) {
    if (item.status === "aktif") {
      aktif += 1;
      totalTagihanAktifRupiah += item.hargaBulananRupiah;
    } else if (item.status === "menunggu_verifikasi") {
      menungguBayar += 1;
    } else if (
      item.status === "masa_tenggang" ||
      item.status === "kedaluwarsa"
    ) {
      perluTindakanExpired += 1;
    }
  }

  return {
    aktif,
    menungguBayar,
    perluTindakanExpired,
    totalTagihanAktifRupiah,
  };
}

export function makeInitials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "FK";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function buildBlankBusinessWorkspace(input: {
  id: string;
  nama: string;
  industri: string;
  produkUtama: string;
  hargaNormalRupiah: number;
  batasDiskonPersen: number;
  modelBisnis?: BusinessModel;
}): BusinessWorkspace {
  const cleanName = input.nama.trim() || "Perusahaan Baru";
  const modelBisnis: BusinessModel = input.modelBisnis ?? "umkm";
  const price = Math.max(1000, Math.round(input.hargaNormalRupiah || 100000));
  const cap = Math.max(0, Math.min(100, Math.round(input.batasDiskonPersen || 15)));
  const promoDiscount = Math.min(10, cap);
  const promoPrice = Math.round(price * (1 - promoDiscount / 100));
  const promoCode = `${cleanName.replace(/[^a-zA-Z]/g, "").slice(0, 4).toUpperCase() || "PROMO"}${promoDiscount}`;

  return {
    id: input.id,
    nama: cleanName,
    inisial: makeInitials(cleanName),
    industri: input.industri.trim() || "Bisnis ritel & jasa",
    modelBisnis,
    onboardingDone: false,
    tourDone: false,
    profile: {
      status: "dikonfirmasi",
      versi: 1,
      diperbarui_oleh: "Owner",
      url_halaman: "",
      bagian: [
        {
          kunci: "nama",
          label: "Nama perusahaan",
          nilai: cleanName,
          sumber: "Input tambah bisnis",
          wajib: true,
        },
        {
          kunci: "produk",
          label: "Produk utama dan harga normal",
          nilai: `${input.produkUtama.trim() || "Produk Utama"} (Rp${new Intl.NumberFormat("id-ID").format(price)})`,
          sumber: "Input tambah bisnis",
          wajib: true,
        },
        {
          kunci: "batas_diskon_persen",
          label: "Batas diskon perusahaan",
          nilai: `${cap}%`,
          sumber: "Input tambah bisnis",
          wajib: true,
        },
        {
          kunci: "pembeli_utama",
          label: "Pembeli utama",
          nilai: "Belum diisi (lengkapi lewat AI atau Setup bisnis)",
          sumber: "Menunggu input",
          wajib: true,
        },
        {
          kunci: "gaya_bahasa",
          label: "Gaya bahasa",
          nilai: "Belum diisi",
          sumber: "Menunggu input",
          wajib: false,
        },
        {
          kunci: "manfaat_boleh_diklaim",
          label: "Manfaat produk yang boleh diklaim",
          nilai: "Belum diisi",
          sumber: "Menunggu input",
          wajib: true,
        },
        {
          kunci: "kata_terlarang",
          label: "Kata terlarang",
          nilai: "Belum diisi",
          sumber: "Menunggu input",
          wajib: true,
        },
      ],
    },
    strategyBlocks: [
      {
        id: `${input.id}_audit_1`,
        tahap: "audit",
        kerangka: "SWOT",
        judul: `Kekuatan & batasan ${cleanName}`,
        isi: `Produk utama: ${input.produkUtama.trim() || "Produk Utama"}. Batas diskon perusahaan ${cap}%. Gunakan Bangun pakai AI untuk melengkapi analisis.`,
        diubahOleh: "contoh",
      },
      {
        id: `${input.id}_focus_1`,
        tahap: "focus",
        kerangka: "STP",
        judul: `Segmentasi pembeli ${cleanName}`,
        isi: "Belum diisi. Klik Bangun Focus pakai AI untuk menyusun target pembeli.",
        diubahOleh: "contoh",
      },
      {
        id: `${input.id}_execute_1`,
        tahap: "execute",
        kerangka: "4Ps + AIDA",
        judul: "Penawaran awal",
        isi: `Harga promo Rp${new Intl.NumberFormat("id-ID").format(promoPrice)} (diskon ${promoDiscount}%, kode ${promoCode}).`,
        diubahOleh: "contoh",
      },
      {
        id: `${input.id}_measure_1`,
        tahap: "measure",
        kerangka: "Pipeline & Unit Economics",
        judul: "Baseline pengukuran",
        isi: "Belum ada campaign selesai. Angka akan tercatat setelah campaign pertama dijalankan.",
        diubahOleh: "contoh",
      },
    ],
    briefs: [
      {
        id: `${input.id}_brf_1`,
        campaign_id: `${input.id}_cmp_1`,
        versi: 1,
        status: "draf",
        isi: {
          nama_campaign: `Promo Perdana ${cleanName}`,
          tujuan: "Menarik pembeli baru dan mengenalkan penawaran",
          audiens: "Pembeli potensial lokal dan online",
          produk: input.produkUtama.trim() || "Produk Utama",
          harga_normal: price,
          diskon_persen: promoDiscount,
          diskon_sales_maks_persen: cap,
          kode_promo: promoCode,
          channel: ["Instagram", "WhatsApp"],
          anggaran_rupiah: null,
          tanggal_mulai: "2027-01-18",
          tanggal_selesai: "2027-01-25",
          target_reach: 10000,
          target_klik_wa: 200,
          target_order: 40,
        },
        hitungan: {
          harga_promo: promoPrice,
          batas_diskon_persen: cap,
          bagian_kosong: ["anggaran_rupiah"],
          bisa_diajukan: false,
        },
        catatan: null,
        diputuskan_oleh: null,
        diputuskan_pada: null,
      },
    ],
    activeBriefIndex: 0,
    briefChat: [
      {
        id: `${input.id}_bc_1`,
        pengirim: "ai",
        nama: "Flowkestra",
        teks: `Ruang kerja ${cleanName} siap. Lengkapi anggaran pada draf brief perdana untuk diajukan ke Owner.`,
        waktu: "Baru dibuat",
      },
    ],
    tasks: [
      {
        id: `${input.id}_t_1`,
        peran: "marketing",
        judul: `Susun caption promo ${promoCode} dengan diskon ${promoDiscount}%`,
        selesai: false,
      },
      {
        id: `${input.id}_t_2`,
        peran: "sales",
        judul: "Impor daftar pelanggan awal untuk segmentasi CRM",
        selesai: false,
      },
    ],
    roleChat: {
      marketing: [
        {
          id: `${input.id}_mc_1`,
          pengirim: "ai",
          nama: "Flowkestra",
          teks: `Siap membantu tim Marketing ${cleanName}.`,
          waktu: "Siap",
        },
      ],
      sales: [
        {
          id: `${input.id}_sc_1`,
          pengirim: "ai",
          nama: "Flowkestra",
          teks: `Siap membantu tim Sales ${cleanName} dengan batas diskon ${cap}%.`,
          waktu: "Siap",
        },
      ],
    },
    captionAsset: {
      id: `${input.id}_ast_1`,
      jenis: "caption",
      brief_id: `${input.id}_brf_1`,
      brief_versi: 1,
      pelanggan: null,
      isi: `Promo spesial ${cleanName}! Pakai kode ${promoCode} untuk hemat ${promoDiscount}%.`,
      diskon_persen: promoDiscount,
      status: "lolos",
      pelanggaran: [],
    },
    customers: [],
    salesMessage: {
      id: `${input.id}_ast_2`,
      jenis: "pesan",
      brief_id: `${input.id}_brf_1`,
      brief_versi: 1,
      pelanggan: "Pelanggan Contoh",
      isi: `Halo, ada promo ${promoDiscount}% untuk ${input.produkUtama.trim() || "produk kami"} dengan kode ${promoCode}.`,
      diskon_persen: promoDiscount,
      status: "lolos",
      pelanggaran: [],
    },
    links: [
      {
        id: `${input.id}_lnk_1`,
        kode: `${promoCode.toLowerCase()}-ig`,
        kanal: "Instagram",
        tujuan: "whatsapp",
        kunjungan: null,
      },
    ],
    evaluation: {
      campaign_id: `${input.id}_cmp_0`,
      selesai: false,
      tahap: [
        { tahap: "TOFU", ukuran: "reach", target: 10000, hasil: null, status: "belum_bisa_dinilai" },
        { tahap: "MOFU", ukuran: "klik_wa", target: 200, hasil: null, status: "belum_bisa_dinilai" },
        { tahap: "BOFU", ukuran: "order", target: 40, hasil: null, status: "belum_bisa_dinilai" },
      ],
      omzet: 0,
      penjelasan: null,
    },
    subAgents: [
      {
        id: "agent_utama",
        nama: "Flowkestra Utama",
        peranSasaran: "semua",
        ringkasan: `Asisten utama untuk memori perusahaan ${cleanName}.`,
        aturan: `Selalu patuhi batas diskon ${cap}% dan jangan memutuskan persetujuan secara otomatis.`,
        bawaan: true,
      },
    ],
    activeAgentId: "agent_utama",
    meetingMessages: [
      {
        id: `${input.id}_mt_1`,
        pelaku: "Owner",
        peran: "owner",
        teks: `Ruang kerja ${cleanName} baru dibuat. Silakan koordinasikan campaign perdana.`,
        waktu: "Baru saja",
      },
    ],
    meetingNotes: `1. Lengkapi memori bisnis ${cleanName}.\n2. Tentukan anggaran campaign perdana.`,
    financeNote: {
      catatanAnggaran: `Batas diskon ${cleanName} terkunci di ${cap}%.`,
      biayaProduksiPerUnit: "Belum diisi",
      targetBatasDiskon: `${cap}%`,
      statusTinjauan: "menunggu",
    },
    ...buildDefaultRoleModules({
      idPrefix: input.id,
      modelBisnis,
      companyName: cleanName,
      mainProduct: input.produkUtama.trim() || "Produk Utama",
      unitPrice: price,
      discountCap: cap,
      promoCode,
    }),
    ...buildDefaultGrowthWorkbench({
      idPrefix: input.id,
      modelBisnis,
      companyName: cleanName,
      mainProduct: input.produkUtama.trim() || "Produk Utama",
      unitPrice: price,
      discountPct: promoDiscount,
      promoCode,
    }),
    ragSettings: createDefaultRagSettings(),
    ragDocuments: buildDefaultRagDocuments(
      cleanName,
      `${input.produkUtama.trim() || "Produk Utama"} (Rp${new Intl.NumberFormat("id-ID").format(price)})`,
      cap,
    ),
    integrations: buildDefaultIntegrations(cleanName, false),
    logs: [
      {
        id: `${input.id}_log_1`,
        kategori: "profil",
        pelaku: "Owner",
        peran: "owner",
        aksi: `Membuat ruang kerja perusahaan ${cleanName}.`,
        waktu: "Baru saja",
      },
    ],
    copilotMessages: [
      {
        id: `${input.id}_cp_init`,
        pengirim: "ai",
        agentNama: "Flowkestra Utama",
        konteksRoute: "/",
        teks: `Memori ${cleanName} aktif (${input.produkUtama.trim() || "Produk Utama"}, batas diskon ${cap}%). Saya siap membantu menyusun draf di setiap menu.`,
        waktu: "Siap",
      },
    ],
  };
}
