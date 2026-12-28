"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { useMemo, useState, type FormEvent } from "react";
import { formatRupiah } from "@/api/mock";
import { INVOICE_STATUS_META, summarizeInvoices } from "@/api/roleModules";
import type { FinanceInvoiceItem } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { DataTable } from "@/komponen/DataTable";
import { IconPlus, IconPrinter } from "@/komponen/icons";
import { Badge, Button, Card } from "@/komponen/ui";
import { InvoicePrintDialog } from "./InvoicePrintDialog";

export function FinanceInvoicesPanel() {
  const { activeRole, companyName, invoices, addInvoice, markInvoicePaid } = useAppState();
  const canManage = activeRole === "finance" || activeRole === "owner";

  const [pelanggan, setPelanggan] = useState("");
  const [sumber, setSumber] = useState("");
  const [totalRupiah, setTotalRupiah] = useState("1500000");
  const [termin, setTermin] = useState("Net-30");
  const [jatuhTempo, setJatuhTempo] = useState("2027-01-27");
  const [printTarget, setPrintTarget] = useState<FinanceInvoiceItem | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  const summary = useMemo(() => summarizeInvoices(invoices), [invoices]);

  const columns = useMemo<ColumnDef<FinanceInvoiceItem, unknown>[]>(
    () => [
      {
        accessorKey: "nomor",
        header: "Nomor",
        cell: ({ row }) => (
          <div>
            <span className="font-numeric font-semibold text-[var(--fk-text-primary)]">
              {row.original.nomor}
            </span>
            <span className="block text-[11px] text-[var(--fk-text-secondary)]">
              {row.original.sumber}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "pelanggan",
        header: "Pelanggan",
        cell: ({ row }) => (
          <span className="font-medium text-[var(--fk-text-primary)]">{row.original.pelanggan}</span>
        ),
      },
      {
        accessorKey: "totalRupiah",
        header: "Total",
        cell: ({ row }) => (
          <span className="font-numeric font-medium text-[var(--fk-text-primary)]">
            {formatRupiah(row.original.totalRupiah)}
          </span>
        ),
      },
      {
        accessorKey: "jatuhTempo",
        header: "Jatuh tempo",
        cell: ({ row }) => (
          <div className="font-numeric text-xs">
            <span className="block text-[var(--fk-text-primary)]">{row.original.jatuhTempo}</span>
            <span className="text-[var(--fk-text-secondary)]">{row.original.termin}</span>
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => {
          const meta = INVOICE_STATUS_META[row.original.status];
          return <Badge tone={meta.tone}>{meta.label}</Badge>;
        },
      },
      {
        id: "aksi",
        header: "Aksi",
        enableSorting: false,
        cell: ({ row }) => {
          const inv = row.original;
          const waText = encodeURIComponent(
            `Halo ${inv.pelanggan}, pengingat tagihan ${inv.nomor} sebesar ${formatRupiah(inv.totalRupiah)} dengan jatuh tempo ${inv.jatuhTempo}. Mohon konfirmasi jika sudah dibayar.`,
          );
          return (
            <div className="flex flex-wrap gap-1.5">
              <Button
                variant="secondary"
                className="min-h-[30px] gap-1 px-2.5 text-xs sm:min-h-[28px]"
                onClick={() => setPrintTarget(inv)}
              >
                <IconPrinter className="h-3.5 w-3.5" />
                Cetak / PDF
              </Button>
              {inv.status !== "lunas" && canManage ? (
                <Button
                  variant="primary"
                  className="min-h-[30px] px-2.5 text-xs sm:min-h-[28px]"
                  onClick={() => markInvoicePaid(inv.id)}
                >
                  Tandai lunas
                </Button>
              ) : null}
              {inv.status !== "lunas" ? (
                <a
                  href={`https://wa.me/?text=${waText}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="fk-interactive inline-flex min-h-[30px] items-center rounded-[7px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-xs font-medium text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-subtle)] sm:min-h-[28px]"
                >
                  Pengingat WA
                </a>
              ) : (
                <span className="font-numeric text-[11px] text-[var(--fk-text-secondary)]">
                  Dibayar {inv.dibayarPada}
                </span>
              )}
            </div>
          );
        },
      },
    ],
    [canManage, markInvoicePaid],
  );

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const res = addInvoice({
      pelanggan,
      sumber,
      totalRupiah: Number(totalRupiah),
      termin,
      jatuhTempo,
    });
    if (!res.ok) {
      setErrorText(res.error ?? "Gagal menambah tagihan.");
      return;
    }
    setErrorText(null);
    setPelanggan("");
    setSumber("");
  }

  return (
    <div className="space-y-5">
      <Card flat className="p-0 sm:p-0">
        <div className="grid grid-cols-1 divide-y divide-[var(--fk-border-default)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="px-5 py-3.5">
            <p className="text-xs font-medium text-[var(--fk-text-secondary)]">Total Lunas</p>
            <p className="font-numeric mt-1 whitespace-nowrap text-lg font-medium text-[var(--fk-green-text)]">
              {formatRupiah(summary.totalLunas)}
            </p>
          </div>
          <div className="px-5 py-3.5">
            <p className="text-xs font-medium text-[var(--fk-text-secondary)]">Belum Dibayar</p>
            <p className="font-numeric mt-1 whitespace-nowrap text-lg font-medium text-[var(--fk-text-primary)]">
              {formatRupiah(summary.totalBelumBayar)}
            </p>
          </div>
          <div className="px-5 py-3.5">
            <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
              Jatuh Tempo ({summary.jumlahJatuhTempo} faktur)
            </p>
            <p className="font-numeric mt-1 whitespace-nowrap text-lg font-medium text-[var(--fk-red-700)]">
              {formatRupiah(summary.totalJatuhTempo)}
            </p>
          </div>
        </div>
      </Card>

      <DataTable
        data={invoices}
        columns={columns}
        caption="Daftar tagihan dan piutang pelanggan"
        searchPlaceholder="Cari nomor invoice atau pelanggan..."
        exportFilename="flowkestra-tagihan.csv"
        exportHeaders={["Nomor", "Pelanggan", "Sumber", "Total", "Termin", "Jatuh Tempo", "Status"]}
        exportRow={(row) => [
          row.nomor,
          row.pelanggan,
          row.sumber,
          row.totalRupiah,
          row.termin,
          row.jatuhTempo,
          INVOICE_STATUS_META[row.status].label,
        ]}
      />

      <Card flat>
        <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
          Buat Tagihan Manual
        </h2>
        <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
          Menandai lunas sebuah tagihan otomatis mencatat kas masuk di tab Arus Kas.
        </p>
        {errorText ? (
          <p
            role="alert"
            className="mt-2 rounded-[8px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] px-3 py-2 text-xs text-[var(--fk-red-700)]"
          >
            {errorText}
          </p>
        ) : null}
        <form
          onSubmit={handleSubmit}
          className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3"
        >
          <div>
            <label htmlFor="inv-cust" className="mb-1 block text-xs font-medium text-[var(--fk-text-secondary)]">
              Pelanggan / klien
            </label>
            <input
              id="inv-cust"
              type="text"
              value={pelanggan}
              disabled={!canManage}
              onChange={(event) => setPelanggan(event.target.value)}
              placeholder="Pelanggan / klien"
              className="min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px]"
            />
          </div>
          <div>
            <label htmlFor="inv-src" className="mb-1 block text-xs font-medium text-[var(--fk-text-secondary)]">
              Referensi PO / sumber
            </label>
            <input
              id="inv-src"
              type="text"
              value={sumber}
              disabled={!canManage}
              onChange={(event) => setSumber(event.target.value)}
              placeholder="No. PO / sumber"
              className="min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px]"
            />
          </div>
          <div>
            <label htmlFor="inv-amt" className="mb-1 block text-xs font-medium text-[var(--fk-text-secondary)]">
              Nominal (Rp)
            </label>
            <input
              id="inv-amt"
              type="number"
              min={0}
              step={1000}
              value={totalRupiah}
              disabled={!canManage}
              onChange={(event) => setTotalRupiah(event.target.value)}
              className="font-numeric min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-xs"
            />
          </div>
          <div>
            <label htmlFor="inv-term" className="mb-1 block text-xs font-medium text-[var(--fk-text-secondary)]">
              Termin
            </label>
            <input
              id="inv-term"
              type="text"
              value={termin}
              disabled={!canManage}
              onChange={(event) => setTermin(event.target.value)}
              placeholder="Net-30"
              className="min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-xs"
            />
          </div>
          <div>
            <label htmlFor="inv-due" className="mb-1 block text-xs font-medium text-[var(--fk-text-secondary)]">
              Jatuh tempo
            </label>
            <input
              id="inv-due"
              type="date"
              value={jatuhTempo}
              disabled={!canManage}
              onChange={(event) => setJatuhTempo(event.target.value)}
              className="font-numeric min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-xs"
            />
          </div>
          <div className="flex items-end">
            <Button type="submit" variant="primary" disabled={!canManage} className="w-full">
              <IconPlus className="h-3.5 w-3.5" />
              Buat tagihan
            </Button>
          </div>
        </form>
      </Card>

      <InvoicePrintDialog
        invoice={printTarget}
        companyName={companyName}
        onClose={() => setPrintTarget(null)}
      />
    </div>
  );
}
