import type {
  BrandSwatch,
  BusinessModel,
  CashflowCategory,
  CashflowEntryItem,
  ContentCalendarItem,
  ContentCalendarStatus,
  CreativeAssetItem,
  CreativeAssetStatus,
  DealStage,
  FinanceInvoiceItem,
  InvoiceStatus,
  PromoCodeItem,
  QuickReplyTemplate,
  Role,
  SalesDealItem,
  SalesQuotationItem,
} from "./types.ts";

export const BUSINESS_MODEL_META: Record<
  BusinessModel,
  { label: string; singkat: string; ringkasan: string; fokusUtama: string }
> = {
  b2c: {
    label: "B2C / Ritel Langsung",
    singkat: "B2C",
    ringkasan: "Volume order cepat lewat media sosial, marketplace, dan promo berkala.",
    fokusUtama: "Fokus: Kalender konten cepat, kode promo/voucher, dan repeat order WA.",
  },
  umkm: {
    label: "UMKM & Toko Lokal",
    singkat: "UMKM",
    ringkasan: "Operasional ringkas lintas tim dengan WA, kasir sederhana, dan arus kas harian.",
    fokusUtama: "Fokus: Balasan cepat WA, tagihan digital, dan pantauan kas masuk/keluar.",
  },
  b2b: {
    label: "B2B / Jasa & Korporasi",
    singkat: "B2B",
    ringkasan: "Siklus jual lebih panjang dengan penawaran harga, termin Net-30, dan PO.",
    fokusUtama: "Fokus: Pipeline deal 5 tahap, quotation PPN 11%, dan piutang jatuh tempo.",
  },
};

export interface RoleDirectoryItem {
  role: Role;
  label: string;
  href: string;
  ringkasan: string;
  fitur: [string, string, string];
}

export const ROLE_FEATURE_DIRECTORY: RoleDirectoryItem[] = [
  {
    role: "owner",
    label: "Owner",
    href: "/persetujuan",
    ringkasan: "Kendali penuh persetujuan lintas divisi dan arah model bisnis.",
    fitur: [
      "Antrean persetujuan lintas divisi (brief, aset kreatif, penawaran, tagihan)",
      "Pemantau performa funnel & omzet per periode (1H / 7H / 30H / 1Th)",
      "Pengunci aturan memori bisnis, batas diskon, dan riwayat audit",
    ],
  },
  {
    role: "kreatif",
    label: "Tim Kreatif",
    href: "/brief",
    ringkasan: "Pusat arahan visual, identitas merek, dan persetujuan versi aset.",
    fitur: [
      "Editor brief campaign lengkap dengan hitung harga promo otomatis",
      "Brand Kit (palet warna HEX, suara merek, daftar kata terlarang)",
      "Pustaka aset kreatif (DAM ringan) dengan status draf hingga siap pakai",
    ],
  },
  {
    role: "marketing",
    label: "Tim Marketing",
    href: "/caption",
    ringkasan: "Eksekusi konten terjadwal, kepatuhan promo, dan katalog voucher.",
    fitur: [
      "Guardrail caption live per platform (Instagram, TikTok, WhatsApp)",
      "Kalender konten lintas kanal & tahap funnel (TOFU / MOFU / BOFU)",
      "Katalog kode promo & voucher terkunci ke batas diskon perusahaan",
    ],
  },
  {
    role: "sales",
    label: "Tim Sales",
    href: "/penjualan",
    ringkasan: "Kelola prospek B2C/UMKM/B2B dari chat WA hingga faktur penawaran.",
    fitur: [
      "CRM pelanggan bersegmen + template balasan cepat WhatsApp",
      "Pipeline deal visual 5 tahap (Prospek sampai Menang) + nilai tertimbang",
      "Quotation / Penawaran harga (dukungan PPN 11% & Net-30) ke Invoice",
    ],
  },
  {
    role: "finance",
    label: "Tim Finance",
    href: "/finance",
    ringkasan: "Jaga margin, penagihan piutang, dan kesehatan arus kas bisnis.",
    fitur: [
      "Kalkulator Unit Economics (margin kotor, BEP, batas diskon aman)",
      "Tagihan & Piutang (AR) dengan status jatuh tempo dan pengingat WA",
      "Pencatatan arus kas masuk/keluar dengan grafik kategori Recharts",
    ],
  },
];

export const DEAL_STAGE_ORDER: DealStage[] = [
  "prospek",
  "kualifikasi",
  "penawaran",
  "negosiasi",
  "menang",
];

export const DEAL_STAGE_META: Record<
  DealStage,
  { label: string; probabilitas: number; tone: "neutral" | "plan" | "ai" | "growth" }
> = {
  prospek: { label: "Prospek", probabilitas: 20, tone: "neutral" },
  kualifikasi: { label: "Kualifikasi", probabilitas: 40, tone: "plan" },
  penawaran: { label: "Penawaran", probabilitas: 60, tone: "ai" },
  negosiasi: { label: "Negosiasi", probabilitas: 80, tone: "plan" },
  menang: { label: "Menang", probabilitas: 100, tone: "growth" },
};

export const CONTENT_STATUS_ORDER: ContentCalendarStatus[] = [
  "ide",
  "dijadwalkan",
  "siap_unggah",
  "tayang",
];

export const CONTENT_STATUS_META: Record<
  ContentCalendarStatus,
  { label: string; tone: "neutral" | "plan" | "ai" | "growth" }
> = {
  ide: { label: "Ide", tone: "neutral" },
  dijadwalkan: { label: "Dijadwalkan", tone: "plan" },
  siap_unggah: { label: "Siap unggah", tone: "ai" },
  tayang: { label: "Tayang", tone: "growth" },
};

export const CREATIVE_ASSET_STATUS_META: Record<
  CreativeAssetStatus,
  { label: string; tone: "neutral" | "plan" | "growth" }
> = {
  draf: { label: "Draf", tone: "neutral" },
  menunggu_tinjau: { label: "Menunggu tinjau", tone: "plan" },
  siap_pakai: { label: "Siap pakai", tone: "growth" },
};

export const INVOICE_STATUS_META: Record<
  InvoiceStatus,
  { label: string; tone: "plan" | "alert" | "growth" }
> = {
  belum_bayar: { label: "Belum bayar", tone: "plan" },
  jatuh_tempo: { label: "Jatuh tempo", tone: "alert" },
  lunas: { label: "Lunas", tone: "growth" },
};

export const CASHFLOW_CATEGORIES: CashflowCategory[] = [
  "Penjualan",
  "Iklan & Marketing",
  "Produksi / HPP",
  "Operasional & Logistik",
  "Software & SaaS",
];

export function calculateQuotationTotals(input: {
  jumlahUnit: number;
  hargaSatuan: number;
  diskonPersen: number;
  ppnPersen: number;
}): {
  subtotal: number;
  nominalDiskon: number;
  dpp: number;
  nominalPpn: number;
  total: number;
} {
  const qty = Math.max(0, Math.round(input.jumlahUnit || 0));
  const unitPrice = Math.max(0, Math.round(input.hargaSatuan || 0));
  const discPct = Math.max(0, Math.min(100, Number(input.diskonPersen || 0)));
  const ppnPct = Math.max(0, Math.min(100, Number(input.ppnPersen || 0)));

  const subtotal = qty * unitPrice;
  const nominalDiskon = Math.round(subtotal * (discPct / 100));
  const dpp = Math.max(0, subtotal - nominalDiskon);
  const nominalPpn = Math.round(dpp * (ppnPct / 100));
  const total = dpp + nominalPpn;

  return { subtotal, nominalDiskon, dpp, nominalPpn, total };
}

export function summarizePipeline(deals: SalesDealItem[]): {
  totalAktifRupiah: number;
  tertimbangRupiah: number;
  menangRupiah: number;
  jumlahAktif: number;
  jumlahMenang: number;
} {
  let totalAktifRupiah = 0;
  let tertimbangRupiah = 0;
  let menangRupiah = 0;
  let jumlahAktif = 0;
  let jumlahMenang = 0;

  for (const deal of deals) {
    const val = Math.max(0, Math.round(deal.nilaiRupiah || 0));
    if (deal.tahap === "menang") {
      menangRupiah += val;
      jumlahMenang += 1;
    } else {
      totalAktifRupiah += val;
      tertimbangRupiah += Math.round(val * (deal.probabilitasPersen / 100));
      jumlahAktif += 1;
    }
  }

  return {
    totalAktifRupiah,
    tertimbangRupiah,
    menangRupiah,
    jumlahAktif,
    jumlahMenang,
  };
}

export function summarizeInvoices(invoices: FinanceInvoiceItem[]): {
  totalLunas: number;
  totalBelumBayar: number;
  totalJatuhTempo: number;
  jumlahJatuhTempo: number;
} {
  let totalLunas = 0;
  let totalBelumBayar = 0;
  let totalJatuhTempo = 0;
  let jumlahJatuhTempo = 0;

  for (const inv of invoices) {
    const amt = Math.max(0, Math.round(inv.totalRupiah || 0));
    if (inv.status === "lunas") {
      totalLunas += amt;
    } else if (inv.status === "jatuh_tempo") {
      totalJatuhTempo += amt;
      jumlahJatuhTempo += 1;
    } else {
      totalBelumBayar += amt;
    }
  }

  return {
    totalLunas,
    totalBelumBayar,
    totalJatuhTempo,
    jumlahJatuhTempo,
  };
}

export function summarizeCashflow(entries: CashflowEntryItem[]): {
  totalMasuk: number;
  totalKeluar: number;
  arusKasBersih: number;
  perKategori: { kategori: CashflowCategory; masuk: number; keluar: number }[];
} {
  let totalMasuk = 0;
  let totalKeluar = 0;
  const bucket = new Map<CashflowCategory, { masuk: number; keluar: number }>();

  for (const cat of CASHFLOW_CATEGORIES) {
    bucket.set(cat, { masuk: 0, keluar: 0 });
  }

  for (const entry of entries) {
    const amt = Math.max(0, Math.round(entry.nominalRupiah || 0));
    const current = bucket.get(entry.kategori) ?? { masuk: 0, keluar: 0 };
    if (entry.jenis === "masuk") {
      totalMasuk += amt;
      current.masuk += amt;
    } else {
      totalKeluar += amt;
      current.keluar += amt;
    }
    bucket.set(entry.kategori, current);
  }

  const perKategori = CASHFLOW_CATEGORIES.map((kategori) => {
    const data = bucket.get(kategori) ?? { masuk: 0, keluar: 0 };
    return { kategori, masuk: data.masuk, keluar: data.keluar };
  }).filter((item) => item.masuk > 0 || item.keluar > 0);

  return {
    totalMasuk,
    totalKeluar,
    arusKasBersih: totalMasuk - totalKeluar,
    perKategori,
  };
}

export function buildDefaultRoleModules(input: {
  idPrefix: string;
  modelBisnis: BusinessModel;
  companyName: string;
  mainProduct: string;
  unitPrice: number;
  discountCap: number;
  promoCode: string;
}): {
  brandSwatches: BrandSwatch[];
  creativeAssets: CreativeAssetItem[];
  contentCalendar: ContentCalendarItem[];
  promoCodes: PromoCodeItem[];
  salesDeals: SalesDealItem[];
  salesQuotations: SalesQuotationItem[];
  quickReplies: QuickReplyTemplate[];
  invoices: FinanceInvoiceItem[];
  cashflowEntries: CashflowEntryItem[];
} {
  const { idPrefix, modelBisnis, companyName, mainProduct, unitPrice, discountCap, promoCode } =
    input;
  const safePromoDisc = Math.min(10, discountCap);
  const safeLoyaltyDisc = Math.min(Math.max(5, Math.floor(discountCap * 0.6)), discountCap);
  const safeBundleDisc = Math.min(discountCap, Math.max(safePromoDisc, Math.min(12, discountCap)));

  const brandSwatches: BrandSwatch[] =
    modelBisnis === "b2b"
      ? [
          { nama: "Navy Utama", hex: "#1E3A5F", pakaiUntuk: "Header proposal & LinkedIn" },
          { nama: "Slate Netral", hex: "#475569", pakaiUntuk: "Teks pendukung & tabel" },
          { nama: "Biru Aksen", hex: "#2563EB", pakaiUntuk: "Tombol CTA & penanda grafik" },
          { nama: "Kertas Bersih", hex: "#F8FAFC", pakaiUntuk: "Latar dokumen PDF" },
        ]
      : modelBisnis === "umkm"
        ? [
            { nama: "Cokelat Kopi", hex: "#4A3222", pakaiUntuk: "Identitas utama & label botol" },
            { nama: "Krem Hangat", hex: "#F5EFE6", pakaiUntuk: "Latar menu & katalog WA" },
            { nama: "Hijau Segar", hex: "#15803D", pakaiUntuk: "Status promo aktif & siap kirim" },
            { nama: "Tinta Gelap", hex: "#111827", pakaiUntuk: "Harga & teks utama" },
          ]
        : [
            { nama: "Ink Utama", hex: "#111827", pakaiUntuk: "Judul utama & tipografi kemasan" },
            { nama: "Biru Fokus", hex: "#2563EB", pakaiUntuk: "Tombol beli & penanda diskon" },
            { nama: "Hijau Lolos", hex: "#15803D", pakaiUntuk: "Status stok & klaim aman" },
            { nama: "Abu Kanvas", hex: "#F3F4F6", pakaiUntuk: "Latar feed & carousel edukasi" },
          ];

  const creativeAssets: CreativeAssetItem[] = [
    {
      id: `${idPrefix}_cr_1`,
      judul:
        modelBisnis === "b2b"
          ? `Company Profile & Deck ${companyName}`
          : `Carousel Edukasi ${mainProduct}`,
      format: modelBisnis === "b2b" ? "PDF Deck 12 hal" : "Feed IG 4:5 (5 slide)",
      versi: "v2",
      kanal: modelBisnis === "b2b" ? "LinkedIn & Email" : "Instagram",
      modelBisnis,
      status: "menunggu_tinjau",
      catatanRevisi: "Pastikan batas diskon sesuai memori perusahaan.",
    },
    {
      id: `${idPrefix}_cr_2`,
      judul:
        modelBisnis === "b2b"
          ? "Template Proposal Harga Net-30"
          : `Poster Promo ${promoCode}`,
      format: modelBisnis === "b2b" ? "Dokumen A4" : "Story 9:16",
      versi: "v1",
      kanal: modelBisnis === "b2b" ? "WhatsApp & Email" : "Instagram & TikTok",
      modelBisnis,
      status: "siap_pakai",
      catatanRevisi: "Sudah selaras dengan palet merek.",
    },
  ];

  const contentCalendar: ContentCalendarItem[] =
    modelBisnis === "b2b"
      ? [
          {
            id: `${idPrefix}_cc_1`,
            tanggal: "2027-01-12",
            judul: "Studi kasus efisiensi pengadaan untuk klien industri",
            kanal: "LinkedIn",
            tahapFunnel: "TOFU",
            format: "Artikel singkat",
            status: "dijadwalkan",
            catatan: "Tautkan ke form permintaan sampel.",
          },
          {
            id: `${idPrefix}_cc_2`,
            tanggal: "2027-01-16",
            judul: "Ringkasan katalog grosir & syarat termin Net-30",
            kanal: "Email",
            tahapFunnel: "MOFU",
            format: "Newsletter B2B",
            status: "siap_unggah",
            catatan: "Kirim ke daftar prospek kualifikasi.",
          },
          {
            id: `${idPrefix}_cc_3`,
            tanggal: "2027-01-20",
            judul: `Tindak lanjut penawaran kontrak Q1 (${promoCode})`,
            kanal: "WhatsApp",
            tahapFunnel: "BOFU",
            format: "Pesan personal Sales",
            status: "ide",
            catatan: "Wajib pakai persetujuan Sales.",
          },
        ]
      : [
          {
            id: `${idPrefix}_cc_1`,
            tanggal: "2027-01-18",
            judul: `Video pendek demo ${mainProduct}`,
            kanal: "TikTok",
            tahapFunnel: "TOFU",
            format: "Reels / Short 30d",
            status: "dijadwalkan",
            catatan: "Tonjolkan 1 manfaat utama di 3 detik pertama.",
          },
          {
            id: `${idPrefix}_cc_2`,
            tanggal: "2027-01-20",
            judul: `Carousel testimoni & cara pakai ${mainProduct}`,
            kanal: "Instagram",
            tahapFunnel: "MOFU",
            format: "Feed 5 slide",
            status: "siap_unggah",
            catatan: `Cantumkan kode ${promoCode} (${safePromoDisc}%).`,
          },
          {
            id: `${idPrefix}_cc_3`,
            tanggal: "2027-01-23",
            judul: "Pengingat akhir promo ke pelanggan lama",
            kanal: "WhatsApp",
            tahapFunnel: "BOFU",
            format: "Pesan personal",
            status: "ide",
            catatan: "Kirim hanya ke kontak dengan izin aktif.",
          },
        ];

  const promoCodes: PromoCodeItem[] = [
    {
      id: `${idPrefix}_prm_1`,
      kode: promoCode,
      nama: modelBisnis === "b2b" ? "Kontrak Perdana Q1" : "Promo Utama Campaign",
      diskonPersen: safePromoDisc,
      minBelanjaRupiah: modelBisnis === "b2b" ? unitPrice * 5 : unitPrice,
      targetModel: modelBisnis,
      masaBerlaku: "2027-01-31",
      aktif: true,
    },
    {
      id: `${idPrefix}_prm_2`,
      kode: `${promoCode.slice(0, 4)}VIP`,
      nama: modelBisnis === "b2b" ? "Repeat Order Klien Aktif" : "Khusus Repeat Order",
      diskonPersen: safeLoyaltyDisc,
      minBelanjaRupiah: modelBisnis === "b2b" ? unitPrice * 3 : unitPrice * 2,
      targetModel: modelBisnis,
      masaBerlaku: "2027-02-28",
      aktif: true,
    },
    {
      id: `${idPrefix}_prm_3`,
      kode: `${promoCode.slice(0, 4)}BND`,
      nama: modelBisnis === "b2b" ? "Paket Grosir Tahunan" : "Bundling Hemat",
      diskonPersen: safeBundleDisc,
      minBelanjaRupiah: modelBisnis === "b2b" ? unitPrice * 10 : unitPrice * 3,
      targetModel: modelBisnis,
      masaBerlaku: "2027-03-15",
      aktif: false,
    },
  ];

  const salesDeals: SalesDealItem[] =
    modelBisnis === "b2b"
      ? [
          {
            id: `${idPrefix}_dl_1`,
            judul: "Kontrak Kemasan PT Sinar Pangan",
            kontak: "Hendra (Procurement)",
            modelBisnis: "b2b",
            nilaiRupiah: unitPrice * 15,
            tahap: "prospek",
            probabilitasPersen: 20,
            targetTutup: "2027-02-10",
            catatan: "Minta katalog spesifikasi & MOQ.",
          },
          {
            id: `${idPrefix}_dl_2`,
            judul: "Supply Triwulan CV Maju Bersama",
            kontak: "Nadia (Operasional)",
            modelBisnis: "b2b",
            nilaiRupiah: unitPrice * 10,
            tahap: "penawaran",
            probabilitasPersen: 60,
            targetTutup: "2027-01-25",
            catatan: "Proposal Net-30 sudah dikirim.",
          },
          {
            id: `${idPrefix}_dl_3`,
            judul: "Vendor Tahunan Hotel Senja",
            kontak: "Bima (Purchasing)",
            modelBisnis: "b2b",
            nilaiRupiah: unitPrice * 20,
            tahap: "negosiasi",
            probabilitasPersen: 80,
            targetTutup: "2027-01-18",
            catatan: "Cek final jadwal kirim mingguan.",
          },
          {
            id: `${idPrefix}_dl_4`,
            judul: "Restock Januari Kafe Pagi",
            kontak: "Sinta (Manajer)",
            modelBisnis: "b2b",
            nilaiRupiah: unitPrice * 5,
            tahap: "menang",
            probabilitasPersen: 100,
            targetTutup: "2026-12-26",
            catatan: "PO sudah diterbitkan.",
          },
        ]
      : modelBisnis === "umkm"
        ? [
            {
              id: `${idPrefix}_dl_1`,
              judul: "Pesanan Snack Rapat Dinas",
              kontak: "Pak Arman",
              modelBisnis: "umkm",
              nilaiRupiah: unitPrice * 25,
              tahap: "kualifikasi",
              probabilitasPersen: 40,
              targetTutup: "2027-01-10",
              catatan: "Tanya jam pengiriman pagi.",
            },
            {
              id: `${idPrefix}_dl_2`,
              judul: "Langganan Mingguan Studio Karya",
              kontak: "Mila",
              modelBisnis: "umkm",
              nilaiRupiah: unitPrice * 12,
              tahap: "penawaran",
              probabilitasPersen: 60,
              targetTutup: "2027-01-08",
              catatan: "Kirim opsi bundling 4 minggu.",
            },
            {
              id: `${idPrefix}_dl_3`,
              judul: "Order Acara Komunitas",
              kontak: "Dika",
              modelBisnis: "umkm",
              nilaiRupiah: unitPrice * 18,
              tahap: "menang",
              probabilitasPersen: 100,
              targetTutup: "2026-12-27",
              catatan: "Sudah DP 50%.",
            },
          ]
        : [
            {
              id: `${idPrefix}_dl_1`,
              judul: "Bundling Reseller Kota Bandung",
              kontak: "Laras",
              modelBisnis: "b2c",
              nilaiRupiah: unitPrice * 20,
              tahap: "prospek",
              probabilitasPersen: 20,
              targetTutup: "2027-01-22",
              catatan: "Tertarik paket 20 pcs.",
            },
            {
              id: `${idPrefix}_dl_2`,
              judul: "Pre-order Komunitas Skincare",
              kontak: "Dewi",
              modelBisnis: "b2c",
              nilaiRupiah: unitPrice * 10,
              tahap: "penawaran",
              probabilitasPersen: 60,
              targetTutup: "2027-01-14",
              catatan: `Tawarkan kode ${promoCode}.`,
            },
            {
              id: `${idPrefix}_dl_3`,
              judul: "Repeat Order Grup Pelanggan",
              kontak: "Novi",
              modelBisnis: "b2c",
              nilaiRupiah: unitPrice * 6,
              tahap: "menang",
              probabilitasPersen: 100,
              targetTutup: "2026-12-27",
              catatan: "Pembayaran terkonfirmasi.",
            },
          ];

  const defaultQty = modelBisnis === "b2b" ? 10 : modelBisnis === "umkm" ? 12 : 5;
  const defaultPpn = modelBisnis === "b2b" ? 11 : 0;
  const defaultTerms = modelBisnis === "b2b" ? "Net-30" : "Lunas di awal";
  const q1Totals = calculateQuotationTotals({
    jumlahUnit: defaultQty,
    hargaSatuan: unitPrice,
    diskonPersen: safePromoDisc,
    ppnPersen: defaultPpn,
  });

  const salesQuotations: SalesQuotationItem[] = [
    {
      id: `${idPrefix}_qt_1`,
      nomor: `QT-${idPrefix.toUpperCase()}-001`,
      pelanggan: modelBisnis === "b2b" ? "CV Maju Bersama" : modelBisnis === "umkm" ? "Studio Karya" : "Dewi",
      modelBisnis,
      deskripsiItem: mainProduct,
      jumlahUnit: defaultQty,
      hargaSatuan: unitPrice,
      diskonPersen: safePromoDisc,
      ppnPersen: defaultPpn,
      terminPembayaran: defaultTerms,
      noPo: modelBisnis === "b2b" ? "PO-MB-2027-01" : "-",
      status: "terkirim",
      dibuatPada: "2026-12-27",
    },
  ];

  const quickReplies: QuickReplyTemplate[] = [
    {
      id: `${idPrefix}_qr_1`,
      kategori: "Follow-up",
      judul: "Tanya kebutuhan stok / order ulang",
      isi: `Halo Kak, mau memastikan apakah stok ${mainProduct} masih aman? Jika perlu restock, tersedia diskon ${safePromoDisc}% dengan kode ${promoCode}.`,
      cocokUntuk: ["b2c", "umkm"],
    },
    {
      id: `${idPrefix}_qr_2`,
      kategori: "Penawaran",
      judul: "Kirim ringkasan katalog & harga",
      isi: `Berikut ringkasan penawaran ${mainProduct} dari ${companyName} (harga normal Rp${new Intl.NumberFormat("id-ID").format(unitPrice)}, diskon maksimal ${discountCap}% sesuai volume). Boleh dibantu jumlah kebutuhan dan jadwal pengiriman?`,
      cocokUntuk: ["b2b", "umkm"],
    },
    {
      id: `${idPrefix}_qr_3`,
      kategori: "Tagihan",
      judul: "Pengingat jatuh tempo ramah",
      isi: `Halo Kak, sekadar mengingatkan tagihan pesanan di ${companyName} akan segera jatuh tempo. Mohon kabari jika sudah melakukan transfer atau butuh salinan invoice.`,
      cocokUntuk: ["b2b", "umkm", "b2c"],
    },
  ];

  const invoices: FinanceInvoiceItem[] = [
    {
      id: `${idPrefix}_inv_1`,
      nomor: `INV-${idPrefix.toUpperCase()}-101`,
      pelanggan: modelBisnis === "b2b" ? "Kafe Pagi" : modelBisnis === "umkm" ? "Dika (Komunitas)" : "Pelanggan Batch Des",
      sumber: "Order Terkonfirmasi",
      totalRupiah: q1Totals.total,
      termin: defaultTerms,
      jatuhTempo: "2026-12-20",
      status: "lunas",
      dibayarPada: "2026-12-19",
    },
    {
      id: `${idPrefix}_inv_2`,
      nomor: `INV-${idPrefix.toUpperCase()}-102`,
      pelanggan: modelBisnis === "b2b" ? "Hotel Senja" : modelBisnis === "umkm" ? "Pak Arman" : "Reseller Surabaya",
      sumber: modelBisnis === "b2b" ? "PO-HS-88" : "Order WhatsApp",
      totalRupiah: Math.round(unitPrice * (modelBisnis === "b2b" ? 8 : 6)),
      termin: defaultTerms,
      jatuhTempo: "2026-12-24",
      status: "jatuh_tempo",
      dibayarPada: null,
    },
  ];

  const cashflowEntries: CashflowEntryItem[] = [
    {
      id: `${idPrefix}_cf_1`,
      tanggal: "2026-12-19",
      jenis: "masuk",
      kategori: "Penjualan",
      keterangan: `Pelunasan ${invoices[0].nomor}`,
      nominalRupiah: invoices[0].totalRupiah,
    },
    {
      id: `${idPrefix}_cf_2`,
      tanggal: "2026-12-20",
      jenis: "keluar",
      kategori: "Produksi / HPP",
      keterangan: `Pembelian bahan & produksi ${mainProduct}`,
      nominalRupiah: Math.round(invoices[0].totalRupiah * 0.42),
    },
    {
      id: `${idPrefix}_cf_3`,
      tanggal: "2026-12-22",
      jenis: "keluar",
      kategori: "Iklan & Marketing",
      keterangan: "Anggaran promosi digital Desember",
      nominalRupiah: Math.round(unitPrice * (modelBisnis === "b2b" ? 1.5 : 4)),
    },
    {
      id: `${idPrefix}_cf_4`,
      tanggal: "2026-12-25",
      jenis: "keluar",
      kategori: "Operasional & Logistik",
      keterangan: "Biaya pengemasan & ekspedisi",
      nominalRupiah: Math.round(unitPrice * (modelBisnis === "b2b" ? 0.5 : 1.5)),
    },
  ];

  return {
    brandSwatches,
    creativeAssets,
    contentCalendar,
    promoCodes,
    salesDeals,
    salesQuotations,
    quickReplies,
    invoices,
    cashflowEntries,
  };
}
