"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { useMemo, useState, type FormEvent } from "react";
import { formatRupiah } from "@/api/mock";
import { calculateQuotationTotals } from "@/api/roleModules";
import type { SalesQuotationItem } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { DataTable } from "@/komponen/DataTable";
import { IconPlus } from "@/komponen/icons";
import { Badge, Button, Card } from "@/komponen/ui";

const QT_STATUS_META: Record<
  SalesQuotationItem["status"],
  { label: string; tone: "neutral" | "plan" | "growth" }
> = {
  draf: { label: "Draf", tone: "neutral" },
  terkirim: { label: "Terkirim", tone: "plan" },
  disetujui: { label: "Disetujui", tone: "growth" },
  jadi_tagihan: { label: "Jadi Tagihan", tone: "growth" },
};

export function SalesQuotationPanel() {
  const {
    activeRole,
    modelBisnis,
    briefs,
    activeBriefIndex,
    salesQuotations,
    addSalesQuotation,
    convertQuotationToInvoice,
  } = useAppState();

  const currentBrief = briefs[activeBriefIndex] ?? briefs[0];
  const discountCap = currentBrief?.hitungan.batas_diskon_persen ?? 15;
  const canManage = activeRole === "sales" || activeRole === "owner";

  const [pelanggan, setPelanggan] = useState("");
  const [deskripsiItem, setDeskripsiItem] = useState(currentBrief?.isi.produk ?? "Produk Utama");
  const [jumlahUnit, setJumlahUnit] = useState(modelBisnis === "b2b" ? "10" : "5");
  const [hargaSatuan, setHargaSatuan] = useState(String(currentBrief?.isi.harga_normal ?? 100000));
  const [diskonPersen, setDiskonPersen] = useState(String(Math.min(10, discountCap)));
  const [ppnPersen, setPpnPersen] = useState(modelBisnis === "b2b" ? "11" : "0");
  const [terminPembayaran, setTerminPembayaran] = useState(
    modelBisnis === "b2b" ? "Net-30" : "Lunas di awal",
  );
  const [noPo, setNoPo] = useState("");
  const [errorText, setErrorText] = useState<string | null>(null);

  const previewTotals = useMemo(
    () =>
      calculateQuotationTotals({
        jumlahUnit: Number(jumlahUnit),
        hargaSatuan: Number(hargaSatuan),
        diskonPersen: Number(diskonPersen),
        ppnPersen: Number(ppnPersen),
      }),
    [diskonPersen, hargaSatuan, jumlahUnit, ppnPersen],
  );

  const columns = useMemo<ColumnDef<SalesQuotationItem, unknown>[]>(
    () => [
      {
        accessorKey: "nomor",
        header: "Nomor",
        cell: ({ row }) => (
          <div>
            <span className="font-numeric font-semibold text-[var(--fk-text-primary)]">
              {row.original.nomor}
            </span>
            <span className="font-numeric block text-[11px] text-[var(--fk-text-secondary)]">
              {row.original.dibuatPada}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "pelanggan",
        header: "Pelanggan / Klien",
        cell: ({ row }) => (
          <div>
            <p className="font-medium text-[var(--fk-text-primary)]">{row.original.pelanggan}</p>
            <p className="text-xs text-[var(--fk-text-secondary)]">
              {row.original.deskripsiItem} ({row.original.jumlahUnit} unit)
            </p>
          </div>
        ),
      },
      {
        accessorKey: "terminPembayaran",
        header: "Termin / PO",
        cell: ({ row }) => (
          <div className="text-xs">
            <span className="block text-[var(--fk-text-primary)]">{row.original.terminPembayaran}</span>
            <span className="font-numeric text-[var(--fk-text-secondary)]">
              PO: {row.original.noPo || "-"}
            </span>
          </div>
        ),
      },
      {
        id: "total",
        header: "Total (PPN)",
        cell: ({ row }) => {
          const calc = calculateQuotationTotals(row.original);
          return (
            <div className="font-numeric text-xs">
              <span className="block font-medium text-[var(--fk-text-primary)]">
                {formatRupiah(calc.total)}
              </span>
              <span className="text-[var(--fk-text-secondary)]">
                PPN {row.original.ppnPersen}%
              </span>
            </div>
          );
        },
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => {
          const meta = QT_STATUS_META[row.original.status];
          return <Badge tone={meta.tone}>{meta.label}</Badge>;
        },
      },
      {
        id: "aksi",
        header: "Aksi",
        enableSorting: false,
        cell: ({ row }) => {
          const qt = row.original;
          const calc = calculateQuotationTotals(qt);
          const waText = encodeURIComponent(
            `Penawaran ${qt.nomor} untuk ${qt.pelanggan}: ${qt.deskripsiItem} (${qt.jumlahUnit} unit), termin ${qt.terminPembayaran}, total ${formatRupiah(calc.total)}.`,
          );
          return (
            <div className="flex flex-wrap gap-1.5">
              {qt.status !== "jadi_tagihan" ? (
                <Button
                  variant="primary"
                  className="min-h-[30px] px-2.5 text-xs sm:min-h-[28px]"
                  onClick={() => {
                    const res = convertQuotationToInvoice(qt.id);
                    setErrorText(res.ok ? null : (res.error ?? "Gagal konversi ke tagihan."));
                  }}
                >
                  Konversi ke Tagihan
                </Button>
              ) : null}
              <a
                href={`https://wa.me/?text=${waText}`}
                target="_blank"
                rel="noopener noreferrer"
                className="fk-interactive inline-flex min-h-[30px] items-center rounded-[7px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-xs font-medium text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-subtle)] sm:min-h-[28px]"
              >
                Pratinjau WA
              </a>
            </div>
          );
        },
      },
    ],
    [convertQuotationToInvoice],
  );

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const res = addSalesQuotation({
      pelanggan,
      deskripsiItem,
      jumlahUnit: Number(jumlahUnit),
      hargaSatuan: Number(hargaSatuan),
      diskonPersen: Number(diskonPersen),
      ppnPersen: Number(ppnPersen),
      terminPembayaran,
      noPo,
    });
    if (!res.ok) {
      setErrorText(res.error ?? "Gagal membuat penawaran.");
      return;
    }
    setErrorText(null);
    setPelanggan("");
    setNoPo("");
  }

  return (
    <div className="space-y-5">
      <Card>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2 border-b border-[var(--fk-border-default)] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--fk-text-primary)]">
              Buat Penawaran Harga (Quotation)
            </h2>
            <p className="text-xs text-[var(--fk-text-secondary)]">
              Dukung PPN 11% dan termin Net-30 untuk B2B, atau 0% lunas di awal untuk B2C/UMKM.
            </p>
          </div>
          <Badge tone="plan">Diskon maks {discountCap}%</Badge>
        </div>

        {errorText ? (
          <p
            role="alert"
            className="mb-4 rounded-[8px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] px-3 py-2 text-xs text-[var(--fk-red-700)]"
          >
            {errorText}
          </p>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="qt-cust" className="block text-xs font-semibold">
                Pelanggan / Perusahaan
              </label>
              <input
                id="qt-cust"
                type="text"
                value={pelanggan}
                disabled={!canManage}
                onChange={(event) => setPelanggan(event.target.value)}
                placeholder="Contoh: PT Maju Sejahtera"
                className="mt-1 min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px]"
              />
            </div>
            <div>
              <label htmlFor="qt-item" className="block text-xs font-semibold">
                Deskripsi item / paket
              </label>
              <input
                id="qt-item"
                type="text"
                value={deskripsiItem}
                disabled={!canManage}
                onChange={(event) => setDeskripsiItem(event.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px]"
              />
            </div>
            <div>
              <label htmlFor="qt-term" className="block text-xs font-semibold">
                Termin pembayaran
              </label>
              <select
                id="qt-term"
                value={terminPembayaran}
                disabled={!canManage}
                onChange={(event) => setTerminPembayaran(event.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px]"
              >
                <option value="Lunas di awal">Lunas di awal</option>
                <option value="DP 50%">DP 50%</option>
                <option value="Net-14">Net-14</option>
                <option value="Net-30">Net-30</option>
                <option value="Net-60">Net-60</option>
              </select>
            </div>
            <div>
              <label htmlFor="qt-po" className="block text-xs font-semibold">
                No. PO (opsional B2B)
              </label>
              <input
                id="qt-po"
                type="text"
                value={noPo}
                disabled={!canManage}
                onChange={(event) => setNoPo(event.target.value)}
                placeholder="PO-2027-01"
                className="font-numeric mt-1 min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px]"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="qt-qty" className="block text-xs font-semibold">
                Jumlah unit
              </label>
              <input
                id="qt-qty"
                type="number"
                min={1}
                value={jumlahUnit}
                disabled={!canManage}
                onChange={(event) => setJumlahUnit(event.target.value)}
                className="font-numeric mt-1 min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px]"
              />
            </div>
            <div>
              <label htmlFor="qt-price" className="block text-xs font-semibold">
                Harga satuan (Rp)
              </label>
              <input
                id="qt-price"
                type="number"
                min={0}
                step={1000}
                value={hargaSatuan}
                disabled={!canManage}
                onChange={(event) => setHargaSatuan(event.target.value)}
                className="font-numeric mt-1 min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px]"
              />
            </div>
            <div>
              <label htmlFor="qt-disc" className="block text-xs font-semibold">
                Diskon (%)
              </label>
              <input
                id="qt-disc"
                type="number"
                min={0}
                max={100}
                value={diskonPersen}
                disabled={!canManage}
                onChange={(event) => setDiskonPersen(event.target.value)}
                className="font-numeric mt-1 min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px]"
              />
            </div>
            <div>
              <label htmlFor="qt-ppn" className="block text-xs font-semibold">
                PPN (%)
              </label>
              <select
                id="qt-ppn"
                value={ppnPersen}
                disabled={!canManage}
                onChange={(event) => setPpnPersen(event.target.value)}
                className="font-numeric mt-1 min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px]"
              >
                <option value="0">0% (Non-PKP / UMKM)</option>
                <option value="11">11% (PPN B2B)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-3 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="font-numeric flex flex-wrap gap-x-5 gap-y-1 text-xs text-[var(--fk-text-secondary)]">
              <span>Subtotal: {formatRupiah(previewTotals.subtotal)}</span>
              <span>Diskon: -{formatRupiah(previewTotals.nominalDiskon)}</span>
              <span>PPN: {formatRupiah(previewTotals.nominalPpn)}</span>
              <span className="font-semibold text-[var(--fk-text-primary)]">
                Total: {formatRupiah(previewTotals.total)}
              </span>
            </div>
            <Button type="submit" variant="primary" disabled={!canManage}>
              <IconPlus className="h-3.5 w-3.5" />
              Simpan penawaran
            </Button>
          </div>
        </form>
      </Card>

      <DataTable
        data={salesQuotations}
        columns={columns}
        caption="Daftar penawaran harga (quotation) dan status konversi tagihan"
        searchPlaceholder="Cari nomor, pelanggan, atau item..."
        exportFilename="flowkestra-penawaran.csv"
        exportHeaders={["Nomor", "Pelanggan", "Item", "Unit", "Termin", "PO", "Total", "Status"]}
        exportRow={(row) => [
          row.nomor,
          row.pelanggan,
          row.deskripsiItem,
          row.jumlahUnit,
          row.terminPembayaran,
          row.noPo || "-",
          calculateQuotationTotals(row).total,
          QT_STATUS_META[row.status].label,
        ]}
      />
    </div>
  );
}
