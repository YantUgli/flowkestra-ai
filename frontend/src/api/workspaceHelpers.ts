import { checkAsset } from "./assetChecker.ts";
import type {
  BriefResponse,
  CsvImportReport,
  CsvProblemRow,
  CsvPromoSummaryItem,
  CustomerItem,
  CustomerSegment,
  ProductCatalogItem,
  ProfileMock,
  ReachImportReport,
  ReachProblemRow,
} from "./types.ts";

export interface UnitEconomicsInput {
  hargaNormal: number;
  diskonPersen: number;
  cogsRupiah: number | null;
  biayaAdminRupiah: number;
  anggaranRupiah: number;
  targetOrder: number;
}

export interface UnitEconomicsResult {
  hargaPromo: number;
  cogsRupiah: number | null;
  biayaAdminRupiah: number;
  totalBiayaPerUnit: number | null;
  marginPerUnit: number | null;
  marginPersen: number | null;
  breakEvenOrder: number | null;
  projectedRevenue: number;
  projectedNetProfit: number | null;
  safeMaxDiscountPercent: number | null;
}

const ID_SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

export function formatAuditTimestamp(date: Date = new Date()): string {
  // Format deterministik WIB (UTC+7)
  const wibMs = date.getTime() + 7 * 3_600_000;
  const wib = new Date(wibMs);
  const dd = String(wib.getUTCDate()).padStart(2, "0");
  const mon = ID_SHORT_MONTHS[wib.getUTCMonth()] ?? "Jan";
  const yyyy = wib.getUTCFullYear();
  const hh = String(wib.getUTCHours()).padStart(2, "0");
  const mm = String(wib.getUTCMinutes()).padStart(2, "0");
  return `${dd} ${mon} ${yyyy}, ${hh}:${mm} WIB`;
}

export function getMissingMandatoryProfileFields(
  profile: ProfileMock,
  products: ProductCatalogItem[],
): string[] {
  const missing: string[] = [];
  for (const field of profile.bagian) {
    if (!field.wajib) continue;
    const val = field.nilai.trim();
    if (!val || /^belum diisi/i.test(val)) {
      missing.push(field.label);
    }
  }
  if (products.length === 0) {
    missing.push("Daftar produk & baseline batas diskon");
  }
  return missing;
}

export function parseNumericRupiah(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed || /belum diisi/i.test(trimmed)) return null;
  const digits = trimmed.replace(/[^\d]/g, "");
  if (!digits) return null;
  const num = Number(digits);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num);
}

export function calculateUnitEconomics(
  input: UnitEconomicsInput,
): UnitEconomicsResult {
  const normal = Math.max(0, Math.round(input.hargaNormal || 0));
  const disc = Math.max(0, Math.min(100, Number(input.diskonPersen || 0)));
  const hargaPromo = Math.round(normal * (1 - disc / 100));
  const biayaAdmin = Math.max(0, Math.round(input.biayaAdminRupiah || 0));
  const anggaran = Math.max(0, Math.round(input.anggaranRupiah || 0));
  const targetOrder = Math.max(0, Math.round(input.targetOrder || 0));
  const cogs =
    input.cogsRupiah !== null && Number.isFinite(input.cogsRupiah) && input.cogsRupiah >= 0
      ? Math.round(input.cogsRupiah)
      : null;

  const totalBiayaPerUnit = cogs !== null ? cogs + biayaAdmin : null;
  const marginPerUnit = totalBiayaPerUnit !== null ? hargaPromo - totalBiayaPerUnit : null;
  const marginPersen =
    marginPerUnit !== null && hargaPromo > 0
      ? Number(((marginPerUnit / hargaPromo) * 100).toFixed(1))
      : null;
  const breakEvenOrder =
    marginPerUnit !== null && marginPerUnit > 0 && anggaran > 0
      ? Math.ceil(anggaran / marginPerUnit)
      : null;
  const projectedRevenue = hargaPromo * targetOrder;
  const projectedNetProfit =
    marginPerUnit !== null ? marginPerUnit * targetOrder - anggaran : null;
  const safeMaxDiscountPercent =
    cogs !== null && normal > 0
      ? Math.max(0, Math.floor(((normal - cogs - biayaAdmin) / normal) * 100))
      : null;

  return {
    hargaPromo,
    cogsRupiah: cogs,
    biayaAdminRupiah: biayaAdmin,
    totalBiayaPerUnit,
    marginPerUnit,
    marginPersen,
    breakEvenOrder,
    projectedRevenue,
    projectedNetProfit,
    safeMaxDiscountPercent,
  };
}

export type CaptionPlatform = "instagram" | "tiktok" | "whatsapp";

export const PLATFORM_CHAR_LIMITS: Record<CaptionPlatform, number> = {
  instagram: 2200,
  tiktok: 4000,
  whatsapp: 1000,
};

export interface GuardrailCheckItem {
  id: string;
  label: string;
  pass: boolean;
  detail: string;
}

export interface CaptionGuardrailResult {
  checks: GuardrailCheckItem[];
  charCount: number;
  charLimit: number;
  allPass: boolean;
}

export function evaluateCaptionGuardrails(input: {
  isi: string;
  diskonPersen: number;
  briefDiskonPersen: number | null;
  kodePromo: string | null;
  kataTerlarangCsv: string;
  platform: CaptionPlatform;
  brief?: BriefResponse | null;
  enforceApprovedBrief?: boolean;
}): CaptionGuardrailResult {
  const text = input.isi ?? "";
  const lower = text.toLowerCase();
  const charCount = text.trim().length;
  const charLimit = PLATFORM_CHAR_LIMITS[input.platform];
  const withinLimit = charCount > 0 && charCount <= charLimit;

  if (input.brief) {
    const violations = checkAsset({
      jenis: "caption",
      isi: text,
      diskonPersen: input.diskonPersen,
      brief: input.brief,
      kataTerlarangCsv: input.kataTerlarangCsv,
      enforceApprovedBrief: input.enforceApprovedBrief ?? false,
    });
    const byRule = (rule: string) => violations.filter((v) => v.aturan === rule);
    const cleanCode = (input.kodePromo ?? "").trim();
    const hasCode = !cleanCode || lower.includes(cleanCode.toLowerCase());

    const checks: GuardrailCheckItem[] = [
      {
        id: "P-01",
        label: "P-01 Diskon input sesuai brief",
        pass: byRule("P-01").length === 0,
        detail:
          byRule("P-01")[0]?.pesan ?? `Sesuai (${input.diskonPersen}%)`,
      },
      {
        id: "P-02",
        label: "P-02 Persentase di teks sesuai",
        pass: byRule("P-02").length === 0,
        detail:
          byRule("P-02")[0]?.pesan ?? "Persentase di teks cocok dengan diskon aset",
      },
      {
        id: "P-03",
        label: "P-03 Harga di teks sesuai brief",
        pass: byRule("P-03").length === 0,
        detail:
          byRule("P-03")[0]?.pesan ?? "Tidak ada harga yang menyimpang",
      },
      {
        id: "P-04",
        label: "P-04 Kode promo konsisten",
        pass: byRule("P-04").length === 0 && hasCode,
        detail:
          byRule("P-04")[0]?.pesan ??
          (!cleanCode
            ? "Brief belum menetapkan kode promo"
            : hasCode
              ? `Kode ${cleanCode} sesuai`
              : `Tambahkan kode ${cleanCode}`),
      },
      {
        id: "P-05",
        label: "P-05 Tanggal sesuai periode",
        pass: byRule("P-05").length === 0,
        detail:
          byRule("P-05")[0]?.pesan ?? "Tidak ada tanggal di luar periode campaign",
      },
      {
        id: "P-06",
        label: "P-06 Bebas kata terlarang",
        pass: byRule("P-06").length === 0,
        detail:
          byRule("P-06")[0]?.pesan ?? "Tidak ada klaim terlarang terdeteksi",
      },
      {
        id: "panjang_karakter",
        label: `Batas karakter (${input.platform})`,
        pass: withinLimit,
        detail:
          charCount === 0
            ? "Teks caption masih kosong"
            : `${charCount} / ${charLimit} karakter`,
      },
    ];

    if (input.enforceApprovedBrief) {
      checks.push({
        id: "P-08",
        label: "P-08 Brief acuan disetujui",
        pass: byRule("P-08").length === 0,
        detail: byRule("P-08")[0]?.pesan ?? "Brief aktif sudah disetujui Owner",
      });
    }

    return {
      checks,
      charCount,
      charLimit,
      allPass: checks.every((c) => c.pass),
    };
  }

  const discountMatch =
    input.briefDiskonPersen === null ||
    Number(input.diskonPersen) === Number(input.briefDiskonPersen);

  const cleanCode = (input.kodePromo ?? "").trim();
  const hasCode = !cleanCode || lower.includes(cleanCode.toLowerCase());

  const forbiddenTerms = input.kataTerlarangCsv
    .split(/[,;\n]+/)
    .map((term) => term.trim().toLowerCase())
    .filter((term) => term.length >= 2 && !term.startsWith("belum diisi"));
  const hitForbidden = forbiddenTerms.filter((term) => lower.includes(term));

  const checks: GuardrailCheckItem[] = [
    {
      id: "P-01",
      label: "Diskon sesuai brief",
      pass: discountMatch,
      detail: discountMatch
        ? `Sesuai (${input.diskonPersen}%)`
        : `Tertulis ${input.diskonPersen}%, seharusnya ${input.briefDiskonPersen}%`,
    },
    {
      id: "kode_promo",
      label: "Kode promo tercantum",
      pass: hasCode,
      detail: !cleanCode
        ? "Brief belum menetapkan kode promo"
        : hasCode
          ? `Kode ${cleanCode} ditemukan`
          : `Tambahkan kode ${cleanCode}`,
    },
    {
      id: "kata_terlarang",
      label: "Bebas kata terlarang",
      pass: hitForbidden.length === 0,
      detail:
        hitForbidden.length === 0
          ? "Tidak ada klaim terlarang terdeteksi"
          : `Ditemukan: ${hitForbidden.join(", ")}`,
    },
    {
      id: "panjang_karakter",
      label: `Batas karakter (${input.platform})`,
      pass: withinLimit,
      detail:
        charCount === 0
          ? "Teks caption masih kosong"
          : `${charCount} / ${charLimit} karakter`,
    },
  ];

  return {
    checks,
    charCount,
    charLimit,
    allPass: checks.every((c) => c.pass),
  };
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export const SAMPLE_ORDER_CSV_85 = [
  "nomor,tanggal,nama,no_hp,boleh_dihubungi,produk,jumlah,total,kode_promo,dikomplain",
  "ORD-1001,2026-10-01,Dewi,080000000101,ya,Serum Contoh 30 ml,1,116100,GLOW10,tidak",
  "ORD-1002,2026-11-02,Dewi,080000000101,ya,Serum Contoh 30 ml,1,116100,GLOW10,tidak",
  "ORD-1003,2026-11-23,Dewi,080000000101,ya,Serum Contoh 30 ml,2,232200,GLOW10,tidak",
  "ORD-1004,2026-08-10,Budi,080000000102,ya,Toner Hydrating 100 ml,1,85500,TONER10,tidak",
  "ORD-1005,2026-12-20,Sari,080000000103,ya,Serum Contoh 30 ml,1,129000,,ya",
  "ORD-1006,2026-12-18,Andi,080000000104,tidak,Serum Contoh 30 ml,1,116100,GLOW10,tidak",
  "ORD-1003,2026-11-23,Dewi,080000000101,ya,Serum Contoh 30 ml,2,232200,GLOW10,tidak",
].join("\n");

function parseMoneyCell(raw: string): number | null {
  const cleaned = raw.trim().replace(/[^0-9]/g, "");
  if (!cleaned) return null;
  const val = Number(cleaned);
  return Number.isFinite(val) && val >= 0 ? Math.round(val) : null;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

export function parseOrderCsvText(
  csvText: string,
  fileName = "order.csv",
): {
  ok: boolean;
  customers: Omit<CustomerItem, "id">[];
  report?: CsvImportReport;
  error?: string;
} {
  const lines = csvText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return {
      ok: false,
      customers: [],
      error: "CSV minimal harus memuat baris header dan 1 baris data order.",
    };
  }

  const firstLine = lines[0];
  const delimiter =
    firstLine.split(";").length > firstLine.split(",").length ? ";" : ",";
  const headers = splitCsvLine(firstLine, delimiter).map((h) =>
    h.toLowerCase().replace(/[^a-z0-9_]+/g, "_"),
  );

  const nameIdx = headers.findIndex((h) => h.includes("nama"));
  if (nameIdx < 0) {
    return {
      ok: false,
      customers: [],
      error: "Kolom wajib 'nama' tidak ditemukan pada header CSV.",
    };
  }
  const nomorIdx = headers.findIndex((h) => h === "nomor" || h.includes("no_order"));
  const tanggalIdx = headers.findIndex((h) => h.includes("tanggal") || h.includes("tgl"));
  const hpIdx = headers.findIndex((h) => h.includes("hp") || h.includes("wa") || h.includes("telp"));
  const izinIdx = headers.findIndex(
    (h) => h.includes("boleh_dihubungi") || h.includes("izin"),
  );
  const produkIdx = headers.findIndex((h) => h.includes("produk"));
  const totalIdx = headers.findIndex((h) => h.includes("total") || h.includes("omzet"));
  const kodeIdx = headers.findIndex((h) => h.includes("kode_promo") || h === "kode");
  const komplainIdx = headers.findIndex((h) => h.includes("komplain"));

  const isRichFormat = nomorIdx >= 0 || totalIdx >= 0 || kodeIdx >= 0;
  const nowMs = Date.parse("2026-12-28T00:00:00Z");

  const seenDedup = new Set<string>();
  const bermasalah: CsvProblemRow[] = [];
  const promoMap = new Map<string, { count: number; total: number }>();

  interface CustomerAgg {
    nama: string;
    bolehDihubungi: boolean;
    adaKomplain: boolean;
    produkTerakhir: string;
    orderDates: number[];
    dateLabels: string[];
  }
  const customerMap = new Map<string, CustomerAgg>();

  let duplikatDilewati = 0;
  let orderTersimpan = 0;
  let totalOmzet = 0;
  let pelangganTanpaIzin = 0;

  for (let i = 1; i < lines.length; i += 1) {
    const cells = splitCsvLine(lines[i], delimiter);
    const nama = (cells[nameIdx] ?? "").trim();
    if (!nama) {
      bermasalah.push({ baris: i + 1, alasan: "Kolom nama kosong." });
      continue;
    }
    const nomor = nomorIdx >= 0 ? (cells[nomorIdx] ?? "").trim() : "";
    const produk = produkIdx >= 0 ? (cells[produkIdx] ?? "").trim() : "";
    if (nomor) {
      const dedupKey = `${nomor.toLowerCase()}::${produk.toLowerCase()}`;
      if (seenDedup.has(dedupKey)) {
        duplikatDilewati += 1;
        continue;
      }
      seenDedup.add(dedupKey);
    }

    const totalVal = totalIdx >= 0 ? parseMoneyCell(cells[totalIdx] ?? "") : 0;
    if (totalIdx >= 0 && totalVal === null) {
      bermasalah.push({ baris: i + 1, alasan: `Nilai total tidak valid untuk ${nama}.` });
      continue;
    }

    const izinRaw = izinIdx >= 0 ? (cells[izinIdx] ?? "").trim().toLowerCase() : "";
    const bolehDihubungi = ["ya", "yes", "true", "1", "izin", "mengizinkan"].includes(
      izinRaw,
    );
    if (!bolehDihubungi) pelangganTanpaIzin += 1;

    const komplainRaw =
      komplainIdx >= 0 ? (cells[komplainIdx] ?? "").trim().toLowerCase() : "";
    const adaKomplain = ["ya", "yes", "true", "1"].includes(komplainRaw);

    const tanggalRaw = tanggalIdx >= 0 ? (cells[tanggalIdx] ?? "").trim() : "";
    const parsedTs = tanggalRaw ? Date.parse(tanggalRaw) : Number.NaN;

    const kodeRaw =
      kodeIdx >= 0 ? (cells[kodeIdx] ?? "").trim().toUpperCase() : "";
    const promoKey = kodeRaw || "(Tanpa kode)";
    const amount = totalVal ?? 0;

    orderTersimpan += 1;
    totalOmzet += amount;

    const existingPromo = promoMap.get(promoKey) ?? { count: 0, total: 0 };
    existingPromo.count += 1;
    existingPromo.total += amount;
    promoMap.set(promoKey, existingPromo);

    const hpKey = hpIdx >= 0 ? (cells[hpIdx] ?? "").trim() : "";
    const custKey = isRichFormat
      ? `${nama.toLowerCase()}::${hpKey}`
      : `${nama.toLowerCase()}::row_${i}`;
    const existing = customerMap.get(custKey) ?? {
      nama,
      bolehDihubungi,
      adaKomplain: false,
      produkTerakhir: produk,
      orderDates: [],
      dateLabels: [],
    };
    existing.bolehDihubungi = existing.bolehDihubungi && bolehDihubungi;
    if (izinRaw === "") existing.bolehDihubungi = false;
    existing.adaKomplain = existing.adaKomplain || adaKomplain;
    if (produk) existing.produkTerakhir = produk;
    if (Number.isFinite(parsedTs)) {
      existing.orderDates.push(parsedTs);
      existing.dateLabels.push(tanggalRaw);
    }
    customerMap.set(custKey, existing);
  }

  const parsedCustomers: Omit<CustomerItem, "id">[] = [];
  for (const agg of customerMap.values()) {
    let segmen: CustomerSegment = "waktunya_beli";
    let alasan = agg.produkTerakhir
      ? `Diimpor dari CSV (${agg.produkTerakhir})`
      : "Diimpor dari berkas CSV order";

    if (agg.adaKomplain) {
      segmen = "perlu_manusia";
      alasan = "Ada catatan komplain pada CSV, perlu tinjauan manual Sales";
    } else if (isRichFormat) {
      const uniqueDates = [...new Set(agg.orderDates)].sort((a, b) => a - b);
      if (uniqueDates.length < 3) {
        segmen = "data_kurang";
        alasan = `Baru tercatat ${uniqueDates.length} tanggal order (minimal 3 untuk hitung median)`;
      } else {
        const gaps: number[] = [];
        for (let idx = 1; idx < uniqueDates.length; idx += 1) {
          gaps.push(Math.max(1, Math.round((uniqueDates[idx] - uniqueDates[idx - 1]) / 86_400_000)));
        }
        const med = median(gaps);
        const lastTs = uniqueDates[uniqueDates.length - 1];
        const daysSince = Math.max(0, Math.floor((nowMs - lastTs) / 86_400_000));
        const ratio = med > 0 ? daysSince / med : 1;
        if (ratio < 0.9) {
          segmen = "belum_waktunya";
          alasan = `Median ${Math.round(med)} hari, order terakhir ${daysSince} hari lalu (rasio ${ratio.toFixed(2)})`;
        } else if (ratio <= 1.5) {
          segmen = "waktunya_beli";
          alasan = `Median ${Math.round(med)} hari, order terakhir ${daysSince} hari lalu (rasio ${ratio.toFixed(2)})`;
        } else {
          segmen = "lama_hilang";
          alasan = `Median ${Math.round(med)} hari, order terakhir ${daysSince} hari lalu (rasio ${ratio.toFixed(2)})`;
        }
      }
    } else if (agg.orderDates.length > 0) {
      const lastTs = agg.orderDates[agg.orderDates.length - 1];
      const days = Math.max(0, Math.floor((nowMs - lastTs) / 86_400_000));
      if (days > 90) {
        segmen = "lama_hilang";
        alasan = `Terakhir order ${days} hari lalu (${agg.dateLabels[agg.dateLabels.length - 1]})`;
      } else if (days < 20) {
        segmen = "belum_waktunya";
        alasan = `Order masih baru (${days} hari lalu)`;
      } else {
        segmen = "waktunya_beli";
        alasan = `Berjarak ${days} hari sejak order terakhir`;
      }
    }

    parsedCustomers.push({
      nama: agg.nama,
      segmen,
      alasan,
      boleh_dihubungi: agg.bolehDihubungi,
    });
  }

  if (orderTersimpan === 0) {
    return {
      ok: false,
      customers: [],
      error: "Tidak ada baris order valid yang dapat diimpor.",
    };
  }

  const promoSummary: CsvPromoSummaryItem[] = [...promoMap.entries()]
    .map(([kodePromo, stats]) => ({
      kodePromo,
      jumlahOrder: stats.count,
      totalOmzet: stats.total,
    }))
    .sort((a, b) => b.totalOmzet - a.totalOmzet || b.jumlahOrder - a.jumlahOrder);

  const report: CsvImportReport = {
    namaBerkas: fileName,
    totalBaris: lines.length - 1,
    orderTersimpan,
    duplikatDilewati,
    pelangganTersegmen: parsedCustomers.length,
    pelangganTanpaIzin,
    totalOmzet,
    promoSummary,
    bermasalah,
  };

  return { ok: true, customers: parsedCustomers, report };
}

export const SAMPLE_REACH_CSV = [
  "tanggal,reach",
  "2027-01-18,3200",
  "2027-01-19,4100",
  "2027-01-20,3800",
  "2027-01-21,4900",
  "2027-01-21,5400",
  "2027-01-22,4700",
  "2027-02-01,1200",
].join("\n");

export function parseReachCsvText(
  csvText: string,
  options?: {
    start?: string | null;
    end?: string | null;
    fileName?: string;
  },
): {
  ok: boolean;
  totalReach: number;
  report?: ReachImportReport;
  error?: string;
} {
  const lines = csvText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return {
      ok: false,
      totalReach: 0,
      error: "CSV reach minimal memuat header tanggal,reach dan 1 baris data.",
    };
  }

  const firstLine = lines[0];
  const delimiter =
    firstLine.split(";").length > firstLine.split(",").length ? ";" : ",";
  const headers = splitCsvLine(firstLine, delimiter).map((h) =>
    h.toLowerCase().replace(/[^a-z0-9_]+/g, "_"),
  );
  const dateIdx = headers.findIndex((h) => h.includes("tanggal") || h.includes("tgl") || h === "date");
  const reachIdx = headers.findIndex((h) => h.includes("reach") || h.includes("jangkauan"));
  if (dateIdx < 0 || reachIdx < 0) {
    return {
      ok: false,
      totalReach: 0,
      error: "Header CSV reach wajib memuat kolom 'tanggal' dan 'reach'.",
    };
  }

  const startMs = options?.start ? Date.parse(options.start) : Number.NaN;
  const endMs = options?.end ? Date.parse(options.end) : Number.NaN;
  const dateValues = new Map<string, number>();
  const bermasalah: ReachProblemRow[] = [];
  let baru = 0;
  let diperbarui = 0;
  let diLuarPeriode = 0;

  for (let i = 1; i < lines.length; i += 1) {
    const cells = splitCsvLine(lines[i], delimiter);
    const rawDate = (cells[dateIdx] ?? "").trim();
    const rawReach = (cells[reachIdx] ?? "").trim().replace(/[^0-9]/g, "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      bermasalah.push({ baris: i + 1, alasan: `Format tanggal tidak valid: "${rawDate || "(kosong)"}"` });
      continue;
    }
    const reachNum = rawReach ? Number(rawReach) : Number.NaN;
    if (!Number.isFinite(reachNum) || reachNum < 0) {
      bermasalah.push({ baris: i + 1, alasan: `Angka reach tidak valid pada ${rawDate}.` });
      continue;
    }
    const dateMs = Date.parse(rawDate);
    if (!Number.isFinite(dateMs)) {
      bermasalah.push({ baris: i + 1, alasan: `Tanggal tidak terbaca: "${rawDate}".` });
      continue;
    }

    if (dateValues.has(rawDate)) {
      diperbarui += 1;
      const prev = dateValues.get(rawDate) ?? 0;
      dateValues.set(rawDate, Math.max(prev, Math.round(reachNum)));
    } else {
      baru += 1;
      dateValues.set(rawDate, Math.round(reachNum));
    }
  }

  if (dateValues.size === 0) {
    return {
      ok: false,
      totalReach: 0,
      error: "Tidak ada baris reach valid yang dapat dihitung.",
    };
  }

  let totalReachPeriode = 0;
  for (const [isoDate, value] of dateValues.entries()) {
    const ms = Date.parse(isoDate);
    const outOfStart = Number.isFinite(startMs) && ms < startMs;
    const outOfEnd = Number.isFinite(endMs) && ms > endMs;
    if (outOfStart || outOfEnd) {
      diLuarPeriode += 1;
      continue;
    }
    totalReachPeriode += value;
  }

  return {
    ok: true,
    totalReach: totalReachPeriode,
    report: {
      namaBerkas: options?.fileName ?? "reach.csv",
      baru,
      diperbarui,
      totalReachPeriode,
      diLuarPeriode,
      bermasalah,
    },
  };
}

export interface ExtractedProfileDraft {
  ok: boolean;
  normalizedUrl: string;
  fields: Record<string, string>;
  products?: ProductCatalogItem[];
  sourceLabel: string;
  error?: string;
}

export function extractProfileFromUrl(rawUrl: string): ExtractedProfileDraft {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      ok: false,
      normalizedUrl: "",
      fields: {},
      sourceLabel: "",
      error: "Masukkan URL halaman web atau gunakan /brand-contoh.",
    };
  }

  const isLocalBrand =
    trimmed === "/brand-contoh" ||
    trimmed.endsWith("/brand-contoh") ||
    /brand-contoh\.example/i.test(trimmed);

  const isHttp = /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(trimmed);
  if (!isLocalBrand && !isHttp) {
    return {
      ok: false,
      normalizedUrl: trimmed,
      fields: {},
      sourceLabel: "",
      error: "URL harus diawali http://, https://, atau rute lokal /brand-contoh.",
    };
  }

  const sourceLabel = `Diekstrak dari ${trimmed}`;
  if (isLocalBrand) {
    return {
      ok: true,
      normalizedUrl: trimmed,
      sourceLabel,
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
      fields: {
        nama: "Brand Contoh",
        produk:
          "Serum Contoh 30 ml (Rp129.000, maks 15%), Toner Hydrating 100 ml (Rp95.000, maks 10%)",
        pembeli_utama: "Perempuan 20-30 tahun dengan kulit kusam yang mencari rutinitas harian sederhana",
        gaya_bahasa: "Ramah, ringkas, jujur, dan fokus manfaat harian produk",
        manfaat_boleh_diklaim: "Membantu melembapkan dan membuat kulit tampak lebih cerah terawat",
        kata_terlarang: "pasti sembuh, permanen, obat jerawat, instan dalam 1 malam",
        no_wa: "0800-0000-0001 (nomor sintetis demo)",
      },
    };
  }

  let hostLabel = trimmed;
  try {
    hostLabel = new URL(trimmed).hostname.replace(/^www\./, "");
  } catch {
    hostLabel = trimmed;
  }

  return {
    ok: true,
    normalizedUrl: trimmed,
    sourceLabel,
    fields: {
      nama: hostLabel.split(".")[0].replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      gaya_bahasa: "Lugas dan informatif (tautan sumber diperlakukan sebagai data, NFR-03)",
    },
  };
}

export function sanitizeCsvCell(value: string | number): string {
  const str = String(value ?? "");
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  const escaped = neutralized.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function buildCsvString(
  headers: string[],
  rows: (string | number)[][],
): string {
  const headerLine = headers.map(sanitizeCsvCell).join(",");
  const bodyLines = rows.map((row) => row.map(sanitizeCsvCell).join(","));
  return [headerLine, ...bodyLines].join("\r\n");
}

export function exportRowsToCsv(
  filename: string,
  headers: string[],
  rows: (string | number)[][],
): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const csv = buildCsvString(headers, rows);
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
