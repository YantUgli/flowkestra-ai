"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { useMemo, useState, type FormEvent } from "react";
import { formatRupiah } from "@/api/mock";
import { CASHFLOW_CATEGORIES, summarizeCashflow } from "@/api/roleModules";
import type { CashflowCategory, CashflowEntryItem, CashflowType } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { CashflowCategoryChart } from "@/komponen/DashboardCharts";
import { DataTable } from "@/komponen/DataTable";
import { IconPlus, IconTrash } from "@/komponen/icons";
import { Badge, Button, Card } from "@/komponen/ui";

export function FinanceCashflowPanel() {
  const { activeRole, cashflowEntries, addCashflowEntry, deleteCashflowEntry } =
    useAppState();
  const canManage = activeRole === "finance" || activeRole === "owner";

  const [tanggal, setTanggal] = useState("2026-12-28");
  const [jenis, setJenis] = useState<CashflowType>("keluar");
  const [kategori, setKategori] = useState<CashflowCategory>("Iklan & Marketing");
  const [keterangan, setKeterangan] = useState("");
  const [nominal, setNominal] = useState("250000");
  const [errorText, setErrorText] = useState<string | null>(null);

  const summary = useMemo(() => summarizeCashflow(cashflowEntries), [cashflowEntries]);

  const columns = useMemo<ColumnDef<CashflowEntryItem, unknown>[]>(
    () => [
      {
        accessorKey: "tanggal",
        header: "Tanggal",
        cell: ({ row }) => (
          <span className="font-numeric whitespace-nowrap text-xs text-[var(--fk-text-secondary)]">
            {row.original.tanggal}
          </span>
        ),
      },
      {
        accessorKey: "keterangan",
        header: "Keterangan",
        cell: ({ row }) => (
          <span className="font-medium text-[var(--fk-text-primary)]">{row.original.keterangan}</span>
        ),
      },
      {
        accessorKey: "kategori",
        header: "Kategori",
        cell: ({ row }) => (
          <span className="text-xs text-[var(--fk-text-secondary)]">{row.original.kategori}</span>
        ),
      },
      {
        accessorKey: "jenis",
        header: "Jenis",
        cell: ({ row }) => (
          <Badge tone={row.original.jenis === "masuk" ? "growth" : "alert"}>
            {row.original.jenis === "masuk" ? "Masuk" : "Keluar"}
          </Badge>
        ),
      },
      {
        accessorKey: "nominalRupiah",
        header: "Nominal",
        cell: ({ row }) => (
          <span
            className={`font-numeric font-medium ${
              row.original.jenis === "masuk"
                ? "text-[var(--fk-green-text)]"
                : "text-[var(--fk-red-700)]"
            }`}
          >
            {row.original.jenis === "masuk" ? "+" : "-"}
            {formatRupiah(row.original.nominalRupiah)}
          </span>
        ),
      },
      {
        id: "aksi",
        header: "",
        enableSorting: false,
        cell: ({ row }) =>
          canManage ? (
            <Button
              variant="ghost"
              className="min-h-[30px] px-2 text-xs text-[var(--fk-red-700)] hover:bg-[var(--fk-red-50)] sm:min-h-[28px]"
              aria-label={`Hapus catatan ${row.original.keterangan}`}
              onClick={() => deleteCashflowEntry(row.original.id)}
            >
              <IconTrash className="h-3.5 w-3.5" />
            </Button>
          ) : null,
      },
    ],
    [canManage, deleteCashflowEntry],
  );

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const res = addCashflowEntry({
      tanggal,
      jenis,
      kategori,
      keterangan,
      nominalRupiah: Number(nominal),
    });
    if (!res.ok) {
      setErrorText(res.error ?? "Catatan arus kas gagal disimpan.");
      return;
    }
    setErrorText(null);
    setKeterangan("");
  }

  return (
    <div className="space-y-5">
      <Card flat className="p-0 sm:p-0">
        <div className="grid grid-cols-1 divide-y divide-[var(--fk-border-default)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="px-5 py-3.5">
            <p className="text-xs font-medium text-[var(--fk-text-secondary)]">Total Kas Masuk</p>
            <p className="font-numeric mt-1 whitespace-nowrap text-lg font-medium text-[var(--fk-green-text)]">
              {formatRupiah(summary.totalMasuk)}
            </p>
          </div>
          <div className="px-5 py-3.5">
            <p className="text-xs font-medium text-[var(--fk-text-secondary)]">Total Kas Keluar</p>
            <p className="font-numeric mt-1 whitespace-nowrap text-lg font-medium text-[var(--fk-red-700)]">
              {formatRupiah(summary.totalKeluar)}
            </p>
          </div>
          <div className="px-5 py-3.5">
            <p className="text-xs font-medium text-[var(--fk-text-secondary)]">Arus Kas Bersih</p>
            <p
              className={`font-numeric mt-1 whitespace-nowrap text-lg font-medium ${
                summary.arusKasBersih >= 0
                  ? "text-[var(--fk-text-primary)]"
                  : "text-[var(--fk-red-700)]"
              }`}
            >
              {summary.arusKasBersih < 0 ? "-" : ""}
              {formatRupiah(Math.abs(summary.arusKasBersih))}
            </p>
          </div>
        </div>
      </Card>

      <Card>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
              Kas Masuk vs Keluar per Kategori
            </h2>
            <p className="text-xs text-[var(--fk-text-secondary)]">
              Dihitung langsung dari catatan arus kas dan tagihan lunas.
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-[var(--fk-text-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: "var(--fk-chart-good)" }}
              />
              Masuk
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: "var(--fk-chart-bad)" }}
              />
              Keluar
            </span>
          </div>
        </div>
        <CashflowCategoryChart data={summary.perKategori} heightClass="h-[230px]" />
      </Card>

      <Card flat>
        <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
          Catat Pemasukan / Pengeluaran
        </h2>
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
            <label htmlFor="cf-date" className="mb-1 block text-xs font-medium text-[var(--fk-text-secondary)]">
              Tanggal
            </label>
            <input
              id="cf-date"
              type="date"
              value={tanggal}
              disabled={!canManage}
              onChange={(event) => setTanggal(event.target.value)}
              className="font-numeric min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-xs"
            />
          </div>
          <div>
            <label htmlFor="cf-type" className="mb-1 block text-xs font-medium text-[var(--fk-text-secondary)]">
              Jenis
            </label>
            <select
              id="cf-type"
              value={jenis}
              disabled={!canManage}
              onChange={(event) => setJenis(event.target.value as CashflowType)}
              className="min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-xs"
            >
              <option value="masuk">Masuk</option>
              <option value="keluar">Keluar</option>
            </select>
          </div>
          <div>
            <label htmlFor="cf-cat" className="mb-1 block text-xs font-medium text-[var(--fk-text-secondary)]">
              Kategori
            </label>
            <select
              id="cf-cat"
              value={kategori}
              disabled={!canManage}
              onChange={(event) => setKategori(event.target.value as CashflowCategory)}
              className="min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-xs"
            >
              {CASHFLOW_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2 lg:col-span-2">
            <label htmlFor="cf-desc" className="mb-1 block text-xs font-medium text-[var(--fk-text-secondary)]">
              Keterangan
            </label>
            <input
              id="cf-desc"
              type="text"
              value={keterangan}
              disabled={!canManage}
              onChange={(event) => setKeterangan(event.target.value)}
              placeholder="Contoh: Biaya iklan Meta Ads"
              className="min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px]"
            />
          </div>
          <div>
            <label htmlFor="cf-amt" className="mb-1 block text-xs font-medium text-[var(--fk-text-secondary)]">
              Nominal (Rp)
            </label>
            <input
              id="cf-amt"
              type="number"
              min={0}
              step={1000}
              value={nominal}
              disabled={!canManage}
              onChange={(event) => setNominal(event.target.value)}
              className="font-numeric min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-xs"
            />
          </div>
          <div className="flex justify-end sm:col-span-2 lg:col-span-3">
            <Button type="submit" variant="primary" disabled={!canManage}>
              <IconPlus className="h-3.5 w-3.5" />
              Catat transaksi
            </Button>
          </div>
        </form>
      </Card>

      <DataTable
        data={cashflowEntries}
        columns={columns}
        caption="Buku catatan arus kas masuk dan keluar"
        searchPlaceholder="Cari keterangan atau kategori kas..."
        exportFilename="flowkestra-arus-kas.csv"
        exportHeaders={["Tanggal", "Jenis", "Kategori", "Keterangan", "Nominal"]}
        exportRow={(row) => [
          row.tanggal,
          row.jenis === "masuk" ? "Masuk" : "Keluar",
          row.kategori,
          row.keterangan,
          row.nominalRupiah,
        ]}
      />
    </div>
  );
}
