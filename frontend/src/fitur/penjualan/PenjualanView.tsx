"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { useMemo, useState, type ChangeEvent } from "react";
import { ASSET_STATUS_META, MOCK_ERROR_SAMPLE, SEGMENT_META } from "@/api/mock";
import type { CustomerItem } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { DataTable } from "@/komponen/DataTable";
import { Badge, Button, Card, DataStateView, PageHeader, RoleNotice } from "@/komponen/ui";

export function PenjualanView() {
  const {
    activeRole,
    customers,
    salesMessage,
    approveSalesMessage,
    markSalesMessageUsed,
    pushToast,
    runCopilotPrompt,
    viewMode,
    setViewMode,
  } = useAppState();
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  const isSales = activeRole === "sales";
  const msgMeta = ASSET_STATUS_META[salesMessage.status];

  const columns = useMemo<ColumnDef<CustomerItem, unknown>[]>(
    () => [
      {
        accessorKey: "nama",
        header: "Pelanggan",
        cell: ({ row }) => (
          <span className="font-medium text-[var(--fk-text-primary)]">
            {row.original.nama}
          </span>
        ),
      },
      {
        accessorKey: "segmen",
        header: "Segmen",
        cell: ({ row }) => {
          const segMeta = SEGMENT_META[row.original.segmen];
          return <Badge tone={segMeta.tone}>{segMeta.label}</Badge>;
        },
      },
      {
        accessorKey: "alasan",
        header: "Alasan dari server",
        cell: ({ row }) => (
          <span className="text-[var(--fk-text-secondary)]">
            {row.original.alasan}
          </span>
        ),
      },
      {
        accessorKey: "boleh_dihubungi",
        header: "Izin dihubungi",
        cell: ({ row }) => (
          <Badge tone={row.original.boleh_dihubungi ? "growth" : "alert"}>
            {row.original.boleh_dihubungi ? "Mengizinkan" : "Tidak mengizinkan"}
          </Badge>
        ),
      },
    ],
    [],
  );

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="CRM & Penjualan WhatsApp"
          description="Impor CSV order, tinjau segmen pelanggan, dan setujui pesan sebelum dikirim manual."
        />
        <DataStateView
          mode={viewMode}
          title="data penjualan"
          loadingLabel="daftar pelanggan dan pesan penjualan"
          emptyTitle="Belum ada riwayat order yang diimpor"
          emptyDescription="Tim Sales dapat mengunggah CSV order dengan kolom nomor, tanggal, nama, nomor HP, izin dihubungi, produk, jumlah, total, kode promo, dan komplain."
          emptyActionLabel="Kembali ke data contoh"
          onEmptyAction={() => setViewMode("normal")}
          errorCode={MOCK_ERROR_SAMPLE.error.kode}
          errorMessage={MOCK_ERROR_SAMPLE.error.pesan}
          onRetry={() => setViewMode("normal")}
        />
      </>
    );
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setSelectedFile(file.name);
    setErrorText(null);
    pushToast(`Berkas ${file.name} dipilih (pratinjau lokal).`);
  }

  function handleApprove() {
    const res = approveSalesMessage();
    setErrorText(res.ok ? null : (res.error ?? "Pesan belum dapat disetujui."));
  }

  function handleMarkSent() {
    const res = markSalesMessageUsed();
    setErrorText(res.ok ? null : (res.error ?? "Tidak dapat menandai dikirim."));
  }

  const encodedMessage = encodeURIComponent(salesMessage.isi);
  const waHref = `https://wa.me/?text=${encodedMessage}`;

  const stageCounts = [
    { label: "Perlu manual", count: customers.filter((c) => c.segmen === "perlu_manusia").length },
    { label: "Belum waktunya", count: customers.filter((c) => c.segmen === "belum_waktunya").length },
    { label: "Waktunya beli lagi", count: customers.filter((c) => c.segmen === "waktunya_beli").length },
    { label: "Lama tidak beli", count: customers.filter((c) => c.segmen === "lama_hilang").length },
  ];

  return (
    <>
      <PageHeader
        title="CRM & Penjualan WhatsApp"
        description="Segmen pelanggan dihitung di server dan pesan WhatsApp selalu dikirim manual oleh Sales."
        actions={
          <Button
            variant="ai"
            onClick={() =>
              runCopilotPrompt(
                "/penjualan",
                "Susun ulang draf pesan penjualan Dewi sesuai aturan brief",
              )
            }
          >
            Buat draf pesan AI
          </Button>
        }
      />

      <RoleNotice
        activeRole={activeRole}
        allowedRoles={["sales"]}
        actionLabel="mengimpor CSV order atau menyetujui pesan penjualan"
      />

      {errorText ? (
        <div
          role="alert"
          className="mb-5 rounded-[8px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] px-4 py-2.5 text-[13px] text-[var(--fk-red-700)]"
        >
          {errorText}
        </div>
      ) : null}

      <Card flat className="mb-5 p-0 sm:p-0">
        <div className="grid grid-cols-2 divide-y divide-[var(--fk-border-default)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          {stageCounts.map((stage) => (
            <div key={stage.label} className="px-4 py-3.5">
              <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                {stage.label}
              </p>
              <p className="font-numeric mt-1 text-xl font-medium text-[var(--fk-text-primary)]">
                {stage.count}
              </p>
            </div>
          ))}
        </div>
      </Card>

      <div className="space-y-5">
        <section aria-labelledby="pelanggan-heading">
          <div className="mb-2.5">
            <h2
              id="pelanggan-heading"
              className="text-sm font-semibold text-[var(--fk-text-primary)]"
            >
              Daftar pelanggan bersegmen
            </h2>
            <p className="text-xs text-[var(--fk-text-secondary)]">
              Nomor telepon asli disembunyikan pada pratinjau ini.
            </p>
          </div>
          <DataTable
            data={customers}
            columns={columns}
            caption="Daftar pelanggan beserta segmen dan izin dihubungi"
            searchPlaceholder="Cari nama atau alasan segmen..."
          />
        </section>

        <Card>
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2 border-b border-[var(--fk-border-default)] pb-3">
            <div>
              <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
                Pesan penjualan untuk {salesMessage.pelanggan}
              </h2>
              <p className="font-numeric mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                Diskon {salesMessage.diskon_persen}% · Acuan brief v{salesMessage.brief_versi}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                className="min-h-[34px] px-3 text-xs sm:min-h-[32px]"
                onClick={() =>
                  runCopilotPrompt(
                    "/penjualan",
                    "Susun ulang draf pesan penjualan Dewi sesuai aturan brief",
                  )
                }
              >
                Susun ulang AI
              </Button>
              <Badge tone={msgMeta.tone}>{msgMeta.label}</Badge>
            </div>
          </div>

          <p className="rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3.5 text-[13px] leading-relaxed text-[var(--fk-text-primary)]">
            {salesMessage.isi}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              disabled={
                !isSales ||
                salesMessage.status === "disetujui" ||
                salesMessage.status === "dipakai"
              }
              onClick={handleApprove}
            >
              Setujui pesan
            </Button>

            {salesMessage.status === "disetujui" || salesMessage.status === "dipakai" ? (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="fk-interactive inline-flex min-h-[44px] shrink-0 items-center justify-center whitespace-nowrap rounded-[var(--fk-radius-control)] border border-[var(--fk-green-200)] bg-[var(--fk-green-50)] px-3.5 text-[13px] font-medium text-[var(--fk-green-text)] hover:opacity-90 sm:min-h-[36px]"
              >
                Buka pratinjau WhatsApp
              </a>
            ) : (
              <Button variant="secondary" disabled>
                Buka WhatsApp (setujui dulu)
              </Button>
            )}

            <Button
              variant="secondary"
              disabled={!isSales || salesMessage.status !== "disetujui"}
              onClick={handleMarkSent}
            >
              Tandai sudah dikirim
            </Button>
          </div>
          <p className="mt-2.5 text-xs text-[var(--fk-text-secondary)]">
            Pengiriman selalu dilakukan manual oleh Sales. Nomor tujuan dikosongkan pada
            pratinjau ini agar tidak mengirim ke nomor asli.
          </p>
        </Card>

        <Card flat>
          <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
            Impor CSV riwayat order
          </h2>
          <p className="mt-1 text-xs text-[var(--fk-text-secondary)]">
            Kolom wajib: nomor, tanggal, nama, no HP, izin dihubungi, produk, jumlah, total,
            kode promo, dan dikomplain. Nilai izin kosong dianggap tidak mengizinkan.
          </p>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
            <label
              htmlFor="csv-order-input"
              className={`fk-interactive inline-flex min-h-[40px] shrink-0 items-center justify-center whitespace-nowrap rounded-[var(--fk-radius-control)] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3.5 text-[13px] font-medium text-[var(--fk-text-primary)] ${
                isSales ? "cursor-pointer hover:bg-[var(--fk-bg-subtle)]" : "opacity-60"
              }`}
            >
              Pilih berkas CSV order
            </label>
            <input
              id="csv-order-input"
              type="file"
              accept=".csv,text/csv"
              disabled={!isSales}
              onChange={handleFileChange}
              className="sr-only"
            />
            <span className="text-xs text-[var(--fk-text-secondary)]">
              {selectedFile ? `Terpilih: ${selectedFile}` : "Belum ada berkas dipilih."}
            </span>
          </div>
        </Card>
      </div>
    </>
  );
}
