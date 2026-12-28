import type { CustomerItem, CustomerSegment } from "./types.ts";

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
}): CaptionGuardrailResult {
  const text = input.isi ?? "";
  const lower = text.toLowerCase();
  const charCount = text.trim().length;
  const charLimit = PLATFORM_CHAR_LIMITS[input.platform];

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

  const withinLimit = charCount > 0 && charCount <= charLimit;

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

export function parseOrderCsvText(csvText: string): {
  ok: boolean;
  customers: Omit<CustomerItem, "id">[];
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
      error: "CSV minimal harus memuat baris header dan 1 baris data pelanggan.",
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
  const izinIdx = headers.findIndex((h) => h.includes("izin"));
  const komplainIdx = headers.findIndex((h) => h.includes("komplain"));
  const tanggalIdx = headers.findIndex((h) => h.includes("tanggal") || h.includes("tgl"));
  const produkIdx = headers.findIndex((h) => h.includes("produk"));

  const nowMs = Date.parse("2026-12-28T00:00:00Z");
  const parsed: Omit<CustomerItem, "id">[] = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cells = splitCsvLine(lines[i], delimiter);
    const nama = (cells[nameIdx] ?? "").trim();
    if (!nama) continue;

    const izinRaw = izinIdx >= 0 ? (cells[izinIdx] ?? "").trim().toLowerCase() : "";
    const bolehDihubungi = ["ya", "yes", "true", "1", "izin", "mengizinkan"].includes(
      izinRaw,
    );

    const komplainRaw =
      komplainIdx >= 0 ? (cells[komplainIdx] ?? "").trim().toLowerCase() : "";
    const adaKomplain = ["ya", "yes", "true", "1"].includes(komplainRaw);

    const tanggalRaw = tanggalIdx >= 0 ? (cells[tanggalIdx] ?? "").trim() : "";
    const produkRaw = produkIdx >= 0 ? (cells[produkIdx] ?? "").trim() : "";

    let segmen: CustomerSegment = "waktunya_beli";
    let alasan = produkRaw
      ? `Diimpor dari CSV (${produkRaw})`
      : "Diimpor dari berkas CSV order";

    if (adaKomplain) {
      segmen = "perlu_manusia";
      alasan = "Ada catatan komplain pada CSV, perlu tinjauan manual Sales";
    } else if (tanggalRaw) {
      const ts = Date.parse(tanggalRaw);
      if (Number.isFinite(ts)) {
        const days = Math.max(0, Math.floor((nowMs - ts) / 86_400_000));
        if (days > 90) {
          segmen = "lama_hilang";
          alasan = `Terakhir order ${days} hari lalu (${tanggalRaw})`;
        } else if (days < 20) {
          segmen = "belum_waktunya";
          alasan = `Order masih baru (${days} hari lalu)`;
        } else {
          segmen = "waktunya_beli";
          alasan = `Berjarak ${days} hari sejak order terakhir`;
        }
      }
    }

    parsed.push({
      nama,
      segmen,
      alasan,
      boleh_dihubungi: bolehDihubungi,
    });
  }

  if (parsed.length === 0) {
    return {
      ok: false,
      customers: [],
      error: "Tidak ada baris pelanggan valid yang dapat diimpor.",
    };
  }

  return { ok: true, customers: parsed };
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
