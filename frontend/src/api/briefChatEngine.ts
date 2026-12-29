import type {
  BriefCalculated,
  BriefContent,
  BriefResponse,
  ProductCatalogItem,
  ProfileMock,
  ResearchFindingItem,
  StreamStep,
} from "./types.ts";

const REQUIRED_BRIEF_FIELDS: (keyof BriefContent)[] = [
  "nama_campaign",
  "tujuan",
  "audiens",
  "produk",
  "harga_normal",
  "diskon_persen",
  "diskon_sales_maks_persen",
  "kode_promo",
  "channel",
  "anggaran_rupiah",
  "tanggal_mulai",
  "tanggal_selesai",
  "target_reach",
  "target_klik_wa",
  "target_order",
];

const MONTH_NAME_MAP: Record<string, string> = {
  januari: "01",
  jan: "01",
  februari: "02",
  feb: "02",
  maret: "03",
  mar: "03",
  april: "04",
  apr: "04",
  mei: "05",
  juni: "06",
  jun: "06",
  juli: "07",
  jul: "07",
  agustus: "08",
  agu: "08",
  ags: "08",
  september: "09",
  sep: "09",
  oktober: "10",
  okt: "10",
  november: "11",
  nov: "11",
  desember: "12",
  des: "12",
};

const FIELD_HUMAN_NAMES: Record<keyof BriefContent, string> = {
  nama_campaign: "nama campaign",
  tujuan: "tujuan",
  audiens: "audiens",
  produk: "produk",
  harga_normal: "harga normal",
  diskon_persen: "diskon campaign",
  diskon_sales_maks_persen: "batas diskon Sales",
  kode_promo: "kode promo",
  channel: "kanal",
  anggaran_rupiah: "anggaran",
  tanggal_mulai: "tanggal mulai",
  tanggal_selesai: "tanggal selesai",
  target_reach: "target jangkauan",
  target_klik_wa: "target klik WA",
  target_order: "target pesanan",
};

const KNOWN_CHANNELS = [
  { key: "instagram", label: "Instagram" },
  { key: "tiktok", label: "TikTok" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "wa", label: "WhatsApp" },
  { key: "linkedin", label: "LinkedIn" },
  { key: "email", label: "Email" },
  { key: "youtube", label: "YouTube" },
  { key: "facebook", label: "Facebook" },
];

function formatRp(amount: number): string {
  return `Rp${new Intl.NumberFormat("id-ID").format(Math.round(amount))}`;
}

export function extractExplicitBudget(text: string): number | null {
  const normalized = text.replace(/\u00a0/g, " ");
  const hasBudgetKeyword =
    /\b(?:anggaran|budget|dana|biaya|modal|alokasi)\b/i.test(normalized);
  const hasCurrency = /\b(?:rp|idr)\.?\s*\d/i.test(normalized);
  const hasMoneyUnit = /\d\s*(?:jt|juta|rb|ribu|k)\b/i.test(normalized);

  if (!hasBudgetKeyword && !hasCurrency && !hasMoneyUnit) {
    return null;
  }

  const patterns: RegExp[] = [
    /(?:anggaran|budget|dana|biaya|modal|alokasi)[^0-9]{0,24}(?:rp\.?\s*)?(\d+(?:[.,]\d+)?)\s*(juta|jt|ribu|rb|k)\b/i,
    /(?:rp|idr)\.?\s*(\d+(?:[.,]\d+)?)\s*(juta|jt|ribu|rb|k)\b/i,
    /(\d+(?:[.,]\d+)?)\s*(juta|jt|ribu|rb|k)\b/i,
    /(?:rp|idr)\.?\s*(\d{1,3}(?:[.,]\d{3})+|\d{4,})/i,
    /(?:anggaran|budget|dana|biaya|modal|alokasi)[^0-9]{0,24}(\d{1,3}(?:[.,]\d{3})+|\d{4,})/i,
  ];

  for (const pattern of patterns) {
    const match = pattern.exec(normalized);
    if (!match) continue;
    const rawNum = match[1];
    const unit = (match[2] ?? "").toLowerCase();

    if (unit) {
      const value = Number(rawNum.replace(",", "."));
      if (!Number.isFinite(value) || value <= 0) continue;
      if (unit === "juta" || unit === "jt") return Math.round(value * 1_000_000);
      if (unit === "ribu" || unit === "rb" || unit === "k") {
        return Math.round(value * 1_000);
      }
    }

    const digits = rawNum.replace(/[^\d]/g, "");
    const value = Number(digits);
    if (Number.isFinite(value) && value >= 1000) {
      return Math.round(value);
    }
  }

  return null;
}

export function recomputeBriefCalculated(
  isi: BriefContent,
  batasDiskonPersen: number,
): BriefCalculated {
  const cap = Math.max(0, Math.min(100, Math.round(batasDiskonPersen)));
  const hargaPromo =
    isi.harga_normal !== null &&
    isi.harga_normal > 0 &&
    isi.diskon_persen !== null &&
    isi.diskon_persen >= 0 &&
    isi.diskon_persen <= 100
      ? Math.round(isi.harga_normal * (1 - isi.diskon_persen / 100))
      : null;

  const missing: string[] = [];
  for (const key of REQUIRED_BRIEF_FIELDS) {
    const val = isi[key];
    if (key === "channel") {
      if (!Array.isArray(val) || val.length === 0) missing.push(key);
    } else if (typeof val === "string") {
      if (!val.trim()) missing.push(key);
    } else if (val === null || val === undefined) {
      missing.push(key);
    } else if (
      typeof val === "number" &&
      key !== "diskon_persen" &&
      key !== "diskon_sales_maks_persen" &&
      val <= 0
    ) {
      missing.push(key);
    }
  }

  const campaignDiscValid =
    isi.diskon_persen === null || (isi.diskon_persen >= 0 && isi.diskon_persen <= cap);
  const salesDiscValid =
    isi.diskon_sales_maks_persen === null ||
    (isi.diskon_sales_maks_persen >= 0 && isi.diskon_sales_maks_persen <= cap);
  const salesCoversCampaign =
    isi.diskon_persen === null ||
    isi.diskon_sales_maks_persen === null ||
    isi.diskon_persen <= isi.diskon_sales_maks_persen;

  return {
    harga_promo: hargaPromo,
    batas_diskon_persen: cap,
    bagian_kosong: missing,
    bisa_diajukan:
      missing.length === 0 &&
      campaignDiscValid &&
      salesDiscValid &&
      salesCoversCampaign,
  };
}

export function createEmptyBrief(params: {
  id: string;
  campaignId: string;
  namaCampaign?: string | null;
  batasDiskonPersen: number;
}): BriefResponse {
  const isi: BriefContent = {
    nama_campaign: params.namaCampaign?.trim() || null,
    tujuan: null,
    audiens: null,
    produk: null,
    harga_normal: null,
    diskon_persen: null,
    diskon_sales_maks_persen: null,
    kode_promo: null,
    channel: [],
    anggaran_rupiah: null,
    tanggal_mulai: null,
    tanggal_selesai: null,
    target_reach: null,
    target_klik_wa: null,
    target_order: null,
  };

  return {
    id: params.id,
    campaign_id: params.campaignId,
    versi: 1,
    status: "draf",
    isi,
    hitungan: recomputeBriefCalculated(isi, params.batasDiskonPersen),
    catatan: null,
    diputuskan_oleh: null,
    diputuskan_pada: null,
  };
}

function extractDatesFromChat(text: string): {
  start: string | null;
  end: string | null;
} {
  const isoMatches = [...text.matchAll(/\b(\d{4}-\d{2}-\d{2})\b/g)].map((m) => m[1]);
  if (isoMatches.length >= 2) {
    return { start: isoMatches[0], end: isoMatches[1] };
  }
  if (isoMatches.length === 1) {
    return { start: isoMatches[0], end: null };
  }

  const rangeNamed =
    /\b(\d{1,2})\s*(?:-|s\.?d\.?|sampai(?:\s+dengan)?|hingga)\s*(\d{1,2})\s+([a-zA-Z]+)\s*(\d{4})?\b/i.exec(
      text,
    );
  if (rangeNamed) {
    const monthNum = MONTH_NAME_MAP[rangeNamed[3].toLowerCase()];
    if (monthNum) {
      const year = rangeNamed[4] ?? "2027";
      const d1 = rangeNamed[1].padStart(2, "0");
      const d2 = rangeNamed[2].padStart(2, "0");
      return {
        start: `${year}-${monthNum}-${d1}`,
        end: `${year}-${monthNum}-${d2}`,
      };
    }
  }

  return { start: null, end: null };
}

function extractChannels(text: string): string[] {
  const lower = text.toLowerCase();
  const found: string[] = [];
  for (const item of KNOWN_CHANNELS) {
    const re = new RegExp(`\\b${item.key}\\b`, "i");
    if (re.test(lower) && !found.includes(item.label)) {
      found.push(item.label);
    }
  }
  return found;
}

function extractCountTarget(text: string, pattern: RegExp): number | null {
  const match = pattern.exec(text);
  if (!match) return null;
  const raw = match[1];
  const unit = (match[2] ?? "").toLowerCase();
  if (unit === "rb" || unit === "ribu" || unit === "k") {
    const num = Number(raw.replace(",", "."));
    return Number.isFinite(num) && num > 0 ? Math.round(num * 1000) : null;
  }
  const digits = raw.replace(/[^\d]/g, "");
  const num = Number(digits);
  return Number.isFinite(num) && num > 0 ? Math.round(num) : null;
}

function buildResearchForBrief(
  companyName: string,
  productName: string | null,
  audiens: string | null,
): { steps: StreamStep[]; findings: ResearchFindingItem[] } {
  const subject = productName ?? companyName;
  const audienceText = audiens ?? "calon pembeli potensial";
  const steps: StreamStep[] = [
    {
      urutan: 1,
      nama: "cari_web",
      ringkasan: `Mencari tren konten dan penawaran untuk ${subject}`,
    },
    {
      urutan: 2,
      nama: "periksa_kutipan",
      ringkasan: "Memverifikasi 2 temuan contoh yang relevan dengan audiens",
    },
    {
      urutan: 3,
      nama: "susun_brief",
      ringkasan: `Menyusun kolom brief berdasarkan chat untuk ${companyName}`,
    },
  ];
  const findings: ResearchFindingItem[] = [
    {
      id: `rs_${Date.now()}_1`,
      judul: `Pola konten pendek efektif untuk ${audienceText}`,
      ringkasan: `Video 15-30 detik dengan perbandingan manfaat sebelum/sesudah dan satu ajakan WhatsApp cenderung menghasilkan klik lebih tinggi untuk ${subject}.`,
      sumber: "Riset Tren Digital Indonesia (Sintetis Demo)",
      url: "https://contoh-riset.flowkestra.local/tren-konten-2026",
      terverifikasi: true,
    },
    {
      id: `rs_${Date.now()}_2`,
      judul: "Kejelasan kode promo & batas waktu menaikkan rasio order",
      ringkasan:
        "Pesan yang mencantumkan harga normal, harga promo, kode promo tunggal, dan tanggal berakhir secara konsisten membantu menurunkan pertanyaan berulang di WhatsApp.",
      sumber: "Panduan Funnel TOFU-MOFU-BOFU (Sintetis Demo)",
      url: "https://contoh-riset.flowkestra.local/funnel-wa-conversion",
      terverifikasi: true,
    },
  ];
  return { steps, findings };
}

export interface BriefChatParseResult {
  updatedBrief: BriefResponse;
  changedFields: string[];
  rejectedReasons: string[];
  replyText: string;
  streamSteps?: StreamStep[];
  researchFindings?: ResearchFindingItem[];
}

export function parseBriefChatMessage(input: {
  text: string;
  brief: BriefResponse;
  products: ProductCatalogItem[];
  companyDiscountCap: number;
  companyName: string;
}): BriefChatParseResult {
  const text = input.text.trim();
  const lower = text.toLowerCase();
  const nextIsi: BriefContent = {
    ...input.brief.isi,
    channel: [...input.brief.isi.channel],
  };
  let nextCap = input.brief.hitungan.batas_diskon_persen || input.companyDiscountCap;
  const changedFields: string[] = [];
  const rejectedReasons: string[] = [];

  // 1. Product match from company catalog binds normal price and product baseline cap
  const matchedProduct = input.products.find((p) =>
    lower.includes(p.nama.toLowerCase()),
  );
  if (matchedProduct) {
    nextIsi.produk = matchedProduct.nama;
    nextIsi.harga_normal = matchedProduct.hargaNormal;
    nextCap = matchedProduct.batasDiskonPersen;
    changedFields.push(
      `produk (${matchedProduct.nama}, harga ${formatRp(matchedProduct.hargaNormal)}, batas diskon ${matchedProduct.batasDiskonPersen}%)`,
    );
  } else {
    const productByClause = input.products.find((p) => {
      const firstWord = p.nama.toLowerCase().split(/\s+/)[0];
      return firstWord && firstWord.length >= 4 && lower.includes(firstWord);
    });
    if (productByClause && !nextIsi.produk) {
      nextIsi.produk = productByClause.nama;
      nextIsi.harga_normal = productByClause.hargaNormal;
      nextCap = productByClause.batasDiskonPersen;
      changedFields.push(
        `produk (${productByClause.nama}, harga ${formatRp(productByClause.hargaNormal)}, batas diskon ${productByClause.batasDiskonPersen}%)`,
      );
    }
  }

  // 2. Audience (must NOT leak digits like "20-30" into budget!)
  const audiensMatch =
    /(?:audiens(?:nya)?|target(?:\s+pembeli|\s+pasar)?|segmen(?:nya)?|pembeli(?:nya)?)\s*(?:adalah|yaitu|:|=)?\s*([^.,;\n]+)/i.exec(
      text,
    );
  if (audiensMatch) {
    const value = audiensMatch[1].trim();
    if (value.length >= 3) {
      nextIsi.audiens = value.charAt(0).toUpperCase() + value.slice(1);
      changedFields.push(`audiens ("${nextIsi.audiens}")`);
    }
  }

  // 3. Purpose / goal
  const tujuanMatch =
    /(?:tujuan(?:nya)?|goal(?:nya)?|fokus(?:nya)?)\s*(?:adalah|yaitu|:|=)?\s*([^.,;\n]+)/i.exec(
      text,
    );
  if (tujuanMatch) {
    const value = tujuanMatch[1].trim();
    if (value.length >= 3) {
      nextIsi.tujuan = value.charAt(0).toUpperCase() + value.slice(1);
      changedFields.push(`tujuan ("${nextIsi.tujuan}")`);
    }
  }

  // 4. Campaign name (only set when explicitly mentioned or suggest if creating brief)
  const namaMatch =
    /(?:nama\s+campaign|campaign\s+bernama|judul\s+campaign)\s*(?:adalah|yaitu|:|=)?\s*([^.,;\n]+)/i.exec(
      text,
    );
  if (namaMatch) {
    const value = namaMatch[1].trim();
    if (value.length >= 3) {
      nextIsi.nama_campaign = value;
      changedFields.push(`nama campaign ("${value}")`);
    }
  } else if (
    !nextIsi.nama_campaign &&
    /(?:buatkan|buat|susun)\s+brief/i.test(text) &&
    nextIsi.produk
  ) {
    nextIsi.nama_campaign = `Campaign ${nextIsi.produk.split(/\s+/).slice(0, 2).join(" ")}`;
    changedFields.push(`nama campaign saran ("${nextIsi.nama_campaign}")`);
  }

  // 5. Explicit budget (never matches age ranges like "20-30 tahun")
  const explicitBudget = extractExplicitBudget(text);
  if (explicitBudget !== null) {
    nextIsi.anggaran_rupiah = explicitBudget;
    changedFields.push(`anggaran (${formatRp(explicitBudget)})`);
  }

  // 6. Sales max discount & campaign discount validated against product baseline cap
  const salesDiscMatch =
    /(?:maks(?:imal)?\s+(?:diskon\s+)?sales|diskon\s+(?:sales\s+)?maks(?:imal)?(?:\s+sales)?)\s*(?:adalah|yaitu|:|=)?\s*(\d{1,3})\s*%/i.exec(
      text,
    );
  if (salesDiscMatch) {
    const val = Number(salesDiscMatch[1]);
    if (val > nextCap) {
      rejectedReasons.push(
        `Diskon maksimal Sales ${val}% ditolak karena melebihi baseline batas diskon produk (${nextCap}%).`,
      );
    } else if (nextIsi.diskon_persen !== null && val < nextIsi.diskon_persen) {
      rejectedReasons.push(
        `Diskon maksimal Sales ${val}% tidak boleh lebih kecil dari diskon campaign (${nextIsi.diskon_persen}%).`,
      );
    } else {
      nextIsi.diskon_sales_maks_persen = val;
      changedFields.push(`batas diskon Sales (${val}%)`);
    }
  }

  const campaignDiscMatch =
    /(?:diskon(?:\s+campaign)?|potongan)\s*(?:sebesar|adalah|:|=)?\s*(\d{1,3})\s*%/i.exec(
      text,
    );
  if (campaignDiscMatch) {
    const val = Number(campaignDiscMatch[1]);
    if (val > nextCap) {
      rejectedReasons.push(
        `Diskon campaign ${val}% ditolak karena melebihi baseline batas diskon produk (${nextCap}%).`,
      );
    } else if (
      nextIsi.diskon_sales_maks_persen !== null &&
      val > nextIsi.diskon_sales_maks_persen
    ) {
      rejectedReasons.push(
        `Diskon campaign ${val}% tidak boleh melebihi batas diskon Sales (${nextIsi.diskon_sales_maks_persen}%).`,
      );
    } else {
      nextIsi.diskon_persen = val;
      changedFields.push(`diskon campaign (${val}%)`);
    }
  }

  // 7. Promo code
  const codeMatch =
    /\b(?:kode\s+promo|kode|voucher|kupon)\s*(?:adalah|:|=)?\s*([A-Za-z0-9_-]{3,20})\b/i.exec(
      text,
    );
  if (codeMatch) {
    const rawCode = codeMatch[1].toUpperCase();
    if (!["YANG", "PROMO", "UNTUK", "INI", "ITU"].includes(rawCode)) {
      nextIsi.kode_promo = rawCode;
      changedFields.push(`kode promo (${rawCode})`);
    }
  }

  // 8. Channels
  const channels = extractChannels(text);
  if (channels.length > 0) {
    const merged = [...new Set([...nextIsi.channel, ...channels])];
    nextIsi.channel = merged;
    changedFields.push(`kanal (${channels.join(", ")})`);
  }

  // 9. Dates
  const { start, end } = extractDatesFromChat(text);
  if (start) {
    nextIsi.tanggal_mulai = start;
    changedFields.push(`tanggal mulai (${start})`);
  }
  if (end) {
    nextIsi.tanggal_selesai = end;
    changedFields.push(`tanggal selesai (${end})`);
  }

  // 10. Funnel targets
  const targetReach = extractCountTarget(
    text,
    /(?:target\s+)?(?:reach|jangkauan)\s*(?:sebesar|:|=)?\s*(\d+(?:[.,]\d+)*)\s*(rb|ribu|k)?/i,
  );
  if (targetReach !== null) {
    nextIsi.target_reach = targetReach;
    changedFields.push(
      `target jangkauan (${new Intl.NumberFormat("id-ID").format(targetReach)})`,
    );
  }
  const targetKlik = extractCountTarget(
    text,
    /(?:target\s+)?(?:klik\s*(?:wa|whatsapp)?|kunjungan)\s*(?:sebesar|:|=)?\s*(\d+(?:[.,]\d+)*)\s*(rb|ribu|k)?/i,
  );
  if (targetKlik !== null) {
    nextIsi.target_klik_wa = targetKlik;
    changedFields.push(
      `target klik WA (${new Intl.NumberFormat("id-ID").format(targetKlik)})`,
    );
  }
  const targetOrder = extractCountTarget(
    text,
    /(?:target\s+)?(?:order|pesanan)\s*(?:sebesar|:|=)?\s*(\d+(?:[.,]\d+)*)\s*(rb|ribu|k)?/i,
  );
  if (targetOrder !== null) {
    nextIsi.target_order = targetOrder;
    changedFields.push(
      `target pesanan (${new Intl.NumberFormat("id-ID").format(targetOrder)})`,
    );
  }

  const nextCalculated = recomputeBriefCalculated(nextIsi, nextCap);
  const updatedBrief: BriefResponse = {
    ...input.brief,
    isi: nextIsi,
    hitungan: nextCalculated,
  };

  const shouldResearch =
    /(?:buatkan|buat|susun|riset|cari|tren|ide|brief)/i.test(text);
  const research = shouldResearch
    ? buildResearchForBrief(input.companyName, nextIsi.produk, nextIsi.audiens)
    : null;

  const replyParts: string[] = [];
  if (changedFields.length > 0) {
    replyParts.push(`Diperbarui di draf brief v${updatedBrief.versi}: ${changedFields.join(", ")}.`);
  }
  if (rejectedReasons.length > 0) {
    replyParts.push(rejectedReasons.join(" "));
  }
  if (nextCalculated.harga_promo !== null && changedFields.some((f) => f.includes("diskon") || f.includes("produk"))) {
    replyParts.push(
      `Harga promo dihitung kode: ${formatRp(nextCalculated.harga_promo)} (batas diskon produk ${nextCap}%).`,
    );
  }
  if (research) {
    replyParts.push(
      "Saya juga melampirkan 2 temuan riset pendukung beserta tautan sumber di panel proses AI.",
    );
  }
  if (changedFields.length === 0 && rejectedReasons.length === 0 && !research) {
    replyParts.push(`Catatan untuk brief v${updatedBrief.versi} ${input.companyName} tersimpan.`);
  }

  if (nextCalculated.bagian_kosong.length > 0) {
    const labels = nextCalculated.bagian_kosong
      .slice(0, 4)
      .map((k) => FIELD_HUMAN_NAMES[k as keyof BriefContent] ?? k);
    const more =
      nextCalculated.bagian_kosong.length > 4
        ? ` (+${nextCalculated.bagian_kosong.length - 4} kolom lain)`
        : "";
    replyParts.push(
      `Bagian yang masih perlu dilengkapi: ${labels.join(", ")}${more}.`,
    );
  } else {
    replyParts.push(
      `Seluruh kolom wajib brief v${updatedBrief.versi} lengkap dan siap diajukan ke Owner.`,
    );
  }

  return {
    updatedBrief,
    changedFields,
    rejectedReasons,
    replyText: replyParts.join(" "),
    streamSteps: research?.steps,
    researchFindings: research?.findings,
  };
}

export function answerRoleQuestion(input: {
  role: "marketing" | "sales";
  text: string;
  companyName: string;
  profile: ProfileMock;
  products: ProductCatalogItem[];
  brief: BriefResponse | null;
}): string {
  const lower = input.text.toLowerCase();
  const brief = input.brief;
  const readProfile = (key: string) => {
    const val = input.profile.bagian.find((b) => b.kunci === key)?.nilai ?? "";
    if (!val || val.startsWith("Belum diisi")) return null;
    return val;
  };

  const parts: string[] = [];

  if (/(?:diskon|potongan|promo\s*maks|batas\s*diskon)/i.test(lower)) {
    const salesMax = brief?.isi.diskon_sales_maks_persen;
    const campDisc = brief?.isi.diskon_persen;
    const cap = brief?.hitungan.batas_diskon_persen;
    if (/(?:maks|boleh|sales|paling\s+besar|tertinggi)/i.test(lower)) {
      if (salesMax !== null && salesMax !== undefined) {
        parts.push(
          `Berdasarkan brief ${brief?.isi.nama_campaign ?? "aktif"} (v${brief?.versi ?? 1}), total diskon maksimal yang boleh diberikan Tim Sales adalah ${salesMax}% (sudah termasuk diskon campaign ${campDisc ?? 0}%).`,
        );
      } else {
        const companyCap = readProfile("batas_diskon_persen");
        parts.push(
          companyCap
            ? `Batas diskon di brief aktif belum diisi. Batas diskon perusahaan pada profil adalah ${companyCap}.`
            : "Batas diskon belum tercantum di brief maupun profil perusahaan.",
        );
      }
    } else if (campDisc !== null && campDisc !== undefined) {
      parts.push(
        `Diskon campaign aktif (${brief?.isi.nama_campaign ?? "-"}) adalah ${campDisc}% (batas diskon produk ${cap ?? campDisc}%, maks Sales ${salesMax ?? campDisc}%).`,
      );
    } else {
      parts.push("Besaran diskon campaign belum diisi di brief aktif.");
    }
  }

  if (/\bharga\b/i.test(lower)) {
    if (brief?.isi.harga_normal !== null && brief?.isi.harga_normal !== undefined) {
      const promoText =
        brief.hitungan.harga_promo !== null
          ? formatRp(brief.hitungan.harga_promo)
          : "belum dihitung";
      parts.push(
        `Harga normal ${brief.isi.produk ?? "produk"} adalah ${formatRp(brief.isi.harga_normal)}, dan harga promo hitung kode ${promoText}.`,
      );
    } else {
      parts.push("Harga produk belum tercantum pada brief aktif.");
    }
  }

  if (/(?:kode\s*promo|kode|voucher|kupon)/i.test(lower)) {
    parts.push(
      brief?.isi.kode_promo
        ? `Kode promo resmi brief aktif adalah ${brief.isi.kode_promo}.`
        : "Kode promo belum ditetapkan di brief aktif.",
    );
  }

  if (/(?:tanggal|jadwal|periode|mulai|selesai|kapan)/i.test(lower)) {
    parts.push(
      brief?.isi.tanggal_mulai && brief?.isi.tanggal_selesai
        ? `Periode campaign berjalan dari ${brief.isi.tanggal_mulai} sampai ${brief.isi.tanggal_selesai}.`
        : "Tanggal mulai dan selesai belum diisi di brief aktif.",
    );
  }

  if (/(?:target|reach|jangkauan|klik|order|pesanan)/i.test(lower)) {
    if (brief) {
      parts.push(
        `Target brief ${brief.isi.nama_campaign ?? "aktif"}: reach ${brief.isi.target_reach ?? "belum diisi"}, klik WA ${brief.isi.target_klik_wa ?? "belum diisi"}, pesanan ${brief.isi.target_order ?? "belum diisi"}.`,
      );
    } else {
      parts.push("Belum ada target karena brief aktif belum tersedia.");
    }
  }

  if (/(?:kata\s*terlarang|larangan|dilarang|klaim)/i.test(lower)) {
    const forbidden = readProfile("kata_terlarang");
    const allowed = readProfile("manfaat_boleh_diklaim");
    if (forbidden || allowed) {
      parts.push(
        `${forbidden ? `Kata terlarang: ${forbidden}.` : ""}${allowed ? ` Manfaat yang boleh diklaim: ${allowed}.` : ""}`.trim(),
      );
    } else {
      parts.push("Daftar kata terlarang dan klaim yang diizinkan belum diisi di profil perusahaan.");
    }
  }

  if (/(?:audiens|pembeli|siapa|kanal|channel|platform)/i.test(lower)) {
    const audiens = brief?.isi.audiens ?? readProfile("pembeli_utama");
    const channels = brief?.isi.channel.length ? brief.isi.channel.join(", ") : null;
    if (audiens || channels) {
      parts.push(
        `${audiens ? `Audiens sasaran: ${audiens}.` : ""}${channels ? ` Kanal aktif: ${channels}.` : ""}`.trim(),
      );
    }
  }

  if (/(?:produk|katalog|daftar\s+produk)/i.test(lower)) {
    if (input.products.length > 0) {
      const list = input.products
        .map(
          (p) =>
            `${p.nama} (${formatRp(p.hargaNormal)}, maks diskon ${p.batasDiskonPersen}%)`,
        )
        .join("; ");
      parts.push(`Produk ${input.companyName}: ${list}.`);
    } else {
      parts.push("Belum ada produk terdaftar di profil perusahaan.");
    }
  }

  if (parts.length === 0) {
    return `Saya belum menemukan jawaban pasti untuk pertanyaan itu di profil ${input.companyName} maupun brief aktif. Coba tanyakan tentang diskon maksimal, harga promo, kode promo, periode, target, kanal, atau kata terlarang.`;
  }

  if (brief && brief.status !== "disetujui") {
    parts.push(
      `Catatan: brief ${brief.isi.nama_campaign ?? "aktif"} v${brief.versi} masih berstatus "${brief.status}". Tunggu persetujuan Owner sebelum memakai aset ke pelanggan.`,
    );
  }

  return parts.join(" ");
}

export interface BriefDiffRow {
  field: string;
  label: string;
  before: string;
  after: string;
}

function formatDiffValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "Belum diisi";
  if (Array.isArray(value)) return value.length > 0 ? value.join(", ") : "Belum diisi";
  if (typeof value === "number") {
    if (key === "harga_normal" || key === "harga_promo" || key === "anggaran_rupiah") {
      return formatRp(value);
    }
    if (
      key === "diskon_persen" ||
      key === "diskon_sales_maks_persen" ||
      key === "batas_diskon_persen"
    ) {
      return `${value}%`;
    }
    return new Intl.NumberFormat("id-ID").format(value);
  }
  return String(value);
}

export function computeBriefVersionDiff(
  previous: BriefResponse,
  current: BriefResponse,
): BriefDiffRow[] {
  const rows: BriefDiffRow[] = [];
  const checkKeys: (keyof BriefContent)[] = [
    "nama_campaign",
    "produk",
    "harga_normal",
    "diskon_persen",
    "diskon_sales_maks_persen",
    "kode_promo",
    "channel",
    "anggaran_rupiah",
    "tanggal_mulai",
    "tanggal_selesai",
    "target_reach",
    "target_klik_wa",
    "target_order",
    "audiens",
    "tujuan",
  ];
  for (const key of checkKeys) {
    const before = formatDiffValue(key, previous.isi[key]);
    const after = formatDiffValue(key, current.isi[key]);
    if (before !== after) {
      rows.push({
        field: key,
        label: FIELD_HUMAN_NAMES[key] ?? key,
        before,
        after,
      });
    }
  }
  const promoBefore = formatDiffValue("harga_promo", previous.hitungan.harga_promo);
  const promoAfter = formatDiffValue("harga_promo", current.hitungan.harga_promo);
  if (promoBefore !== promoAfter) {
    rows.push({
      field: "harga_promo",
      label: "harga promo",
      before: promoBefore,
      after: promoAfter,
    });
  }
  const capBefore = formatDiffValue(
    "batas_diskon_persen",
    previous.hitungan.batas_diskon_persen,
  );
  const capAfter = formatDiffValue(
    "batas_diskon_persen",
    current.hitungan.batas_diskon_persen,
  );
  if (capBefore !== capAfter) {
    rows.push({
      field: "batas_diskon_persen",
      label: "baseline diskon produk",
      before: capBefore,
      after: capAfter,
    });
  }
  return rows;
}
