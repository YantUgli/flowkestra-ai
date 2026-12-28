"use client";

import { useEffect, useRef } from "react";
import { formatRupiah } from "@/api/mock";
import { INVOICE_STATUS_META } from "@/api/roleModules";
import type { FinanceInvoiceItem } from "@/api/types";
import { IconClose, IconPrinter } from "@/komponen/icons";
import { Button } from "@/komponen/ui";

export function InvoicePrintDialog({
  invoice,
  companyName,
  onClose,
}: {
  invoice: FinanceInvoiceItem | null;
  companyName: string;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (invoice && !dialog.open) {
      dialog.showModal();
    } else if (!invoice && dialog.open) {
      dialog.close();
    }
  }, [invoice]);

  function handlePrint() {
    if (typeof window !== "undefined") {
      window.print();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="invoice-print-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
      className="m-auto w-[min(640px,95dvw)] rounded-[12px] border border-[var(--fk-border-default)] bg-white p-0 text-[#111827] shadow-[var(--fk-shadow-float)] backdrop:bg-black/45"
    >
      {invoice ? (
        <div className="p-6">
          <div className="mb-4 flex items-center justify-between gap-2 border-b border-[#e2e8f0] pb-3 print:hidden">
            <h1 id="invoice-print-title" className="text-sm font-semibold text-[#0f172a]">
              Pratinjau Cetak Invoice PDF
            </h1>
            <div className="flex items-center gap-2">
              <Button variant="primary" className="min-h-[34px] gap-1.5 px-3 text-xs sm:min-h-[32px]" onClick={handlePrint}>
                <IconPrinter className="h-3.5 w-3.5" />
                Cetak / Simpan PDF
              </Button>
              <button
                type="button"
                aria-label="Tutup pratinjau invoice"
                onClick={onClose}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] text-[#475569] hover:bg-[#f1f5f9]"
              >
                <IconClose className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-lg font-bold tracking-tight text-[#0f172a]">
                  {companyName}
                </p>
                <p className="text-xs text-[#64748b]">Dokumen Tagihan Penjualan</p>
              </div>
              <div className="text-right">
                <p className="font-numeric text-base font-bold text-[#0f172a]">
                  {invoice.nomor}
                </p>
                <span className="mt-1 inline-block rounded-[5px] border border-[#cbd5e1] bg-[#f8fafc] px-2 py-0.5 text-[11px] font-semibold uppercase text-[#334155]">
                  {INVOICE_STATUS_META[invoice.status].label}
                </span>
              </div>
            </div>

            <div className="grid gap-4 rounded-[8px] border border-[#e2e8f0] bg-[#f8fafc] p-4 text-xs sm:grid-cols-2">
              <div>
                <p className="font-semibold text-[#64748b]">Ditagihkan kepada</p>
                <p className="mt-1 text-sm font-semibold text-[#0f172a]">{invoice.pelanggan}</p>
                <p className="mt-0.5 text-[#475569]">Referensi: {invoice.sumber}</p>
              </div>
              <div className="sm:text-right">
                <p className="font-semibold text-[#64748b]">Rincian Jatuh Tempo</p>
                <p className="font-numeric mt-1 text-[#0f172a]">Termin: {invoice.termin}</p>
                <p className="font-numeric mt-0.5 text-[#0f172a]">
                  Jatuh tempo: {invoice.jatuhTempo}
                </p>
                {invoice.dibayarPada ? (
                  <p className="font-numeric mt-0.5 font-semibold text-[#15803d]">
                    Lunas pada: {invoice.dibayarPada}
                  </p>
                ) : null}
              </div>
            </div>

            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#cbd5e1] text-[#64748b]">
                  <th className="py-2 font-semibold">Deskripsi</th>
                  <th className="py-2 text-right font-semibold">Jumlah</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-[#e2e8f0]">
                  <td className="py-3 text-[#0f172a]">
                    Pembayaran pesanan / kontrak ({invoice.sumber})
                  </td>
                  <td className="font-numeric py-3 text-right font-semibold text-[#0f172a]">
                    {formatRupiah(invoice.totalRupiah)}
                  </td>
                </tr>
              </tbody>
              <tfoot>
                <tr>
                  <td className="py-3 text-right text-sm font-semibold text-[#0f172a]">
                    Total Tagihan
                  </td>
                  <td className="font-numeric py-3 text-right text-base font-bold text-[#0f172a]">
                    {formatRupiah(invoice.totalRupiah)}
                  </td>
                </tr>
              </tfoot>
            </table>

            <p className="border-t border-[#e2e8f0] pt-3 text-[11px] text-[#64748b]">
              Dokumen ini dibuat dari Flowkestra ({companyName}). Harap sertakan nomor invoice{" "}
              <span className="font-numeric font-semibold">{invoice.nomor}</span> saat konfirmasi pembayaran.
            </p>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
