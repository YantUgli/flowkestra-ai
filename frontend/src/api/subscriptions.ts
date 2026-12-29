import { createEmptyBrief } from "./briefChatEngine.ts";
import { buildDefaultGrowthWorkbench } from "./growthWorkbench.ts";
import { buildDefaultRoleModules } from "./roleModules.ts";
import {
  buildDefaultIntegrations,
  buildDefaultRagDocuments,
  createDefaultRagSettings,
} from "./settingsRag.ts";
import { formatAuditTimestamp } from "./workspaceHelpers.ts";
import type {
  BusinessModel,
  BusinessWorkspace,
  PlanTier,
  ProductCatalogItem,
  SubscriptionStatus,
  TenantSubscription,
} from "./types.ts";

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
  extraProducts?: { nama: string; hargaNormal: number; batasDiskonPersen: number }[];
}): BusinessWorkspace {
  const cleanName = input.nama.trim() || "Perusahaan Baru";
  const modelBisnis: BusinessModel = input.modelBisnis ?? "umkm";
  const price = Math.max(1000, Math.round(input.hargaNormalRupiah || 100000));
  const cap = Math.max(0, Math.min(100, Math.round(input.batasDiskonPersen || 15)));
  const mainProductName = input.produkUtama.trim() || "Produk Utama";
  const createdTs = formatAuditTimestamp();

  const products: ProductCatalogItem[] = [
    {
      id: `${input.id}_prd_1`,
      nama: mainProductName,
      hargaNormal: price,
      batasDiskonPersen: cap,
    },
    ...(input.extraProducts ?? [])
      .filter((p) => p.nama.trim().length > 0 && p.hargaNormal > 0)
      .map((p, idx) => ({
        id: `${input.id}_prd_${idx + 2}`,
        nama: p.nama.trim(),
        hargaNormal: Math.round(p.hargaNormal),
        batasDiskonPersen: Math.max(0, Math.min(100, Math.round(p.batasDiskonPersen))),
      })),
  ];

  const productSummary = products
    .map(
      (p) =>
        `${p.nama} (Rp${new Intl.NumberFormat("id-ID").format(p.hargaNormal)}, maks ${p.batasDiskonPersen}%)`,
    )
    .join(", ");

  const firstCampaignId = `${input.id}_cmp_1`;
  const firstBriefId = `${input.id}_brf_1`;
  const blankBrief = createEmptyBrief({
    id: firstBriefId,
    campaignId: firstCampaignId,
    namaCampaign: null,
    batasDiskonPersen: cap,
  });

  const blankCaption = {
    id: `${input.id}_ast_1`,
    jenis: "caption" as const,
    brief_id: firstBriefId,
    brief_versi: 1,
    pelanggan: null,
    isi: "",
    diskon_persen: 0,
    status: "ditahan" as const,
    pelanggaran: [
      {
        aturan: "P-08",
        pesan: "Brief campaign perdana masih kosong dan belum disetujui Owner.",
      },
    ],
  };

  const blankSalesMessage = {
    id: `${input.id}_ast_2`,
    jenis: "pesan" as const,
    brief_id: firstBriefId,
    brief_versi: 1,
    pelanggan: null,
    isi: "",
    diskon_persen: 0,
    status: "ditahan" as const,
    pelanggaran: [
      {
        aturan: "P-08",
        pesan: "Brief campaign perdana masih kosong dan belum disetujui Owner.",
      },
    ],
  };

  const blankEvaluation = {
    campaign_id: firstCampaignId,
    selesai: false,
    tahap: [
      { tahap: "TOFU" as const, ukuran: "reach" as const, target: 0, hasil: null, status: "belum_bisa_dinilai" as const },
      { tahap: "MOFU" as const, ukuran: "klik_wa" as const, target: 0, hasil: null, status: "belum_bisa_dinilai" as const },
      { tahap: "BOFU" as const, ukuran: "order" as const, target: 0, hasil: null, status: "belum_bisa_dinilai" as const },
    ],
    omzet: 0,
    penjelasan: null,
    saran: null,
  };

  const promoCodeSeed = `${cleanName.replace(/[^a-zA-Z]/g, "").slice(0, 4).toUpperCase() || "PROMO"}${Math.min(10, cap)}`;

  return {
    id: input.id,
    nama: cleanName,
    inisial: makeInitials(cleanName),
    industri: input.industri.trim() || "Bisnis ritel & jasa",
    modelBisnis,
    onboardingDone: false,
    tourDone: false,
    products,
    campaigns: [
      {
        id: firstCampaignId,
        nama: "Campaign 1 (Draf)",
        status: "draf",
        briefs: [blankBrief],
        activeBriefIndex: 0,
        briefChat: [
          {
            id: `${input.id}_bc_1`,
            pengirim: "ai",
            nama: "Flowkestra",
            teks: `Ruang kerja ${cleanName} siap. Ceritakan campaign perdana Anda (produk, audiens, tujuan, diskon, kode promo, kanal, tanggal, anggaran, dan target). Saya tidak akan mengarang angka yang belum Anda sebut.`,
            waktu: createdTs,
          },
        ],
        streamSteps: [],
        researchFindings: [],
        tasks: [],
        captionAsset: blankCaption,
        captionAssets: [blankCaption],
        activeCaptionId: blankCaption.id,
        salesMessage: blankSalesMessage,
        salesMessages: [blankSalesMessage],
        activeSalesMessageId: blankSalesMessage.id,
        links: [],
        evaluation: blankEvaluation,
        lastReachReport: null,
      },
    ],
    activeCampaignId: firstCampaignId,
    researchFindings: [],
    lastCsvReport: null,
    lastReachReport: null,
    profile: {
      status: "draf",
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
          nilai: productSummary,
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
          nilai: "Belum diisi (lengkapi sebelum konfirmasi profil)",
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
        {
          kunci: "no_wa",
          label: "Nomor WhatsApp bisnis",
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
        isi: `Produk terdaftar: ${productSummary}. Batas diskon perusahaan ${cap}%. Lengkapi profil lalu gunakan Bangun pakai AI untuk analisis.`,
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
        isi: "Belum diisi. Susun brief campaign pertama untuk mengunci penawaran.",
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
    briefs: [blankBrief],
    activeBriefIndex: 0,
    briefChat: [
      {
        id: `${input.id}_bc_1`,
        pengirim: "ai",
        nama: "Flowkestra",
        teks: `Ruang kerja ${cleanName} siap. Ceritakan campaign perdana Anda (produk, audiens, tujuan, diskon, kode promo, kanal, tanggal, anggaran, dan target). Saya tidak akan mengarang angka yang belum Anda sebut.`,
        waktu: createdTs,
      },
    ],
    tasks: [],
    roleChat: {
      marketing: [
        {
          id: `${input.id}_mc_1`,
          pengirim: "ai",
          nama: "Flowkestra",
          teks: `Siap membantu tim Marketing ${cleanName}. Tunggu brief disetujui Owner sebelum membuat caption.`,
          waktu: createdTs,
        },
      ],
      sales: [
        {
          id: `${input.id}_sc_1`,
          pengirim: "ai",
          nama: "Flowkestra",
          teks: `Siap membantu tim Sales ${cleanName}. Batas diskon perusahaan saat ini ${cap}%.`,
          waktu: createdTs,
        },
      ],
    },
    captionAsset: blankCaption,
    captionAssets: [blankCaption],
    activeCaptionId: blankCaption.id,
    customers: [],
    salesMessage: blankSalesMessage,
    salesMessages: [blankSalesMessage],
    activeSalesMessageId: blankSalesMessage.id,
    links: [],
    evaluation: blankEvaluation,
    subAgents: [
      {
        id: "agent_utama",
        nama: "Flowkestra Utama",
        peranSasaran: "semua",
        ringkasan: `Asisten utama untuk memori perusahaan ${cleanName}.`,
        aturan: `Selalu patuhi batas diskon produk dan perusahaan (maks ${cap}%) serta jangan memutuskan persetujuan secara otomatis.`,
        bawaan: true,
      },
    ],
    activeAgentId: "agent_utama",
    meetingMessages: [
      {
        id: `${input.id}_mt_1`,
        pelaku: "Owner",
        peran: "owner",
        teks: `Ruang kerja ${cleanName} baru dibuat. Lengkapi profil bisnis lalu susun brief campaign perdana.`,
        waktu: createdTs,
      },
    ],
    meetingNotes: `1. Lengkapi kolom wajib profil bisnis ${cleanName}.\n2. Susun brief campaign perdana dari chat bersama AI.`,
    financeNote: {
      catatanAnggaran: `Batas diskon perusahaan ${cleanName} terkunci di ${cap}%.`,
      biayaProduksiPerUnit: "Belum diisi",
      targetBatasDiskon: `${cap}%`,
      statusTinjauan: "menunggu",
    },
    ...buildDefaultRoleModules({
      idPrefix: input.id,
      modelBisnis,
      companyName: cleanName,
      mainProduct: mainProductName,
      unitPrice: price,
      discountCap: cap,
      promoCode: promoCodeSeed,
    }),
    ...buildDefaultGrowthWorkbench({
      idPrefix: input.id,
      modelBisnis,
      companyName: cleanName,
      mainProduct: mainProductName,
      unitPrice: price,
      discountPct: Math.min(10, cap),
      promoCode: promoCodeSeed,
    }),
    ragSettings: createDefaultRagSettings(),
    ragDocuments: buildDefaultRagDocuments(
      cleanName,
      productSummary,
      cap,
    ),
    integrations: buildDefaultIntegrations(cleanName, false),
    logs: [
      {
        id: `${input.id}_log_1`,
        campaignId: firstCampaignId,
        kategori: "profil",
        pelaku: "Owner",
        peran: "owner",
        aksi: `Membuat ruang kerja perusahaan ${cleanName} dengan ${products.length} produk.`,
        waktu: createdTs,
      },
    ],
    copilotMessages: [
      {
        id: `${input.id}_cp_init`,
        pengirim: "ai",
        agentNama: "Flowkestra Utama",
        konteksRoute: "/",
        teks: `Memori ${cleanName} aktif (${products.length} produk terdaftar, profil masih draf). Lengkapi kolom wajib profil agar siap dikonfirmasi.`,
        waktu: createdTs,
      },
    ],
  };
}
