import { EMPTY_VALUE_LABEL, formatDateId, formatRupiah } from "./forms.ts";
import { formatNumber } from "./labels.ts";
import type { BriefResponse } from "./types.ts";

export interface BriefSummaryRow {
  label: string;
  value: string;
  note?: string;
}

export interface BriefSummaryView {
  rows: BriefSummaryRow[];
  projection: string | null;
}

export const REVISION_REASONS = [
  "Diskon terlalu besar.",
  "Biaya terlalu tinggi.",
  "Tanggal kurang pas.",
  "Target terlalu tinggi.",
] as const;

function isFiniteNumber(value: number | null | undefined): value is number {
  return value !== null && value !== undefined && Number.isFinite(value);
}

function formatValidDate(raw: string | null | undefined): string | null {
  const formatted = formatDateId(raw);
  return formatted === EMPTY_VALUE_LABEL ? null : formatted;
}

function buildPriceValue(
  normalPrice: number | null | undefined,
  promoPrice: number | null | undefined,
): string {
  if (!isFiniteNumber(normalPrice)) {
    return EMPTY_VALUE_LABEL;
  }
  if (!isFiniteNumber(promoPrice) || promoPrice === normalPrice) {
    return formatRupiah(normalPrice);
  }
  return `${formatRupiah(normalPrice)} menjadi ${formatRupiah(promoPrice)}`;
}

function buildDiscountRow(
  discount: number | null | undefined,
  limit: number | null | undefined,
  salesMax: number | null | undefined,
): BriefSummaryRow {
  if (!isFiniteNumber(discount)) {
    return { label: "Diskon", value: EMPTY_VALUE_LABEL };
  }

  let value: string;
  if (discount === 0) {
    value = "Tanpa diskon";
  } else if (!isFiniteNumber(limit)) {
    value = `${discount}%`;
  } else if (discount < limit) {
    value = `${discount}%, masih di bawah batas Anda ${limit}%`;
  } else if (discount === limit) {
    value = `${discount}%, sama dengan batas Anda`;
  } else {
    value = `${discount}%, di atas batas Anda ${limit}%`;
  }

  if (isFiniteNumber(salesMax) && salesMax > discount) {
    return {
      label: "Diskon",
      value,
      note: `Sales boleh memberi sampai total ${salesMax}%.`,
    };
  }
  return { label: "Diskon", value };
}

function buildPeriodValue(
  start: string | null | undefined,
  end: string | null | undefined,
): string {
  const startLabel = formatValidDate(start);
  const endLabel = formatValidDate(end);
  if (startLabel && endLabel) {
    return startLabel === endLabel ? startLabel : `${startLabel} sampai ${endLabel}`;
  }
  return startLabel ?? endLabel ?? EMPTY_VALUE_LABEL;
}

export function summarizeBrief(brief: BriefResponse): BriefSummaryView {
  const { isi, hitungan } = brief;
  const product = isi.produk?.trim();
  const budget = isi.anggaran_rupiah;
  const targetOrder = isi.target_order;

  const rows: BriefSummaryRow[] = [
    {
      label: "Menjual",
      value: product ? product : EMPTY_VALUE_LABEL,
    },
    {
      label: "Harga",
      value: buildPriceValue(isi.harga_normal, hitungan.harga_promo),
    },
    buildDiscountRow(
      isi.diskon_persen,
      hitungan.batas_diskon_persen,
      isi.diskon_sales_maks_persen,
    ),
    {
      label: "Biaya",
      value: !isFiniteNumber(budget)
        ? EMPTY_VALUE_LABEL
        : budget === 0
          ? "Tanpa biaya"
          : formatRupiah(budget),
    },
    {
      label: "Waktu",
      value: buildPeriodValue(isi.tanggal_mulai, isi.tanggal_selesai),
    },
  ];

  const projection =
    isFiniteNumber(hitungan.harga_promo) &&
    isFiniteNumber(targetOrder) &&
    targetOrder > 0
      ? `Kalau target ${formatNumber(targetOrder)} order tercapai, penjualannya sekitar ${formatRupiah(hitungan.harga_promo * targetOrder)}.`
      : null;

  return { rows, projection };
}

export function hasReason(note: string, reason: string): boolean {
  return note.split(/\r?\n/).some((line) => line.trim() === reason);
}

export function toggleReason(note: string, reason: string): string {
  const lines = note.split(/\r?\n/);
  if (lines.some((line) => line.trim() === reason)) {
    return lines.filter((line) => line.trim() !== reason).join("\n");
  }
  if (note.trim() === "") {
    return reason;
  }
  const base = note.endsWith("\r\n")
    ? note.slice(0, -2)
    : note.endsWith("\n")
      ? note.slice(0, -1)
      : note;
  return `${base}\n${reason}`;
}
