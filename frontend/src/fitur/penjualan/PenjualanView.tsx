"use client";

import { useState, type ChangeEvent } from "react";
import { ASSET_STATUS_META, MOCK_ERROR_SAMPLE, SEGMENT_META } from "@/api/mock";
import { useAppState } from "@/komponen/AppContext";
import { IconSparkle } from "@/komponen/icons";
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

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="CRM & Penjualan WhatsApp"
          description="Impor CSV order, tinjau pelanggan yang waktunya membeli lagi, dan setujui pesan sebelum WhatsApp dibuka."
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
        description="Segmen pelanggan dihitung di server, dan pesan WhatsApp selalu dikirim manual oleh tim Sales."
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
            <IconSparkle className="h-4 w-4" />
            <span>Buat draf pesan AI</span>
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
          className="mb-5 rounded-[12px] bg-[var(--fk-red-50)] px-4 py-3 text-sm text-[var(--fk-red-700)]"
        >
          {errorText}
        </div>
      ) : null}

      {/* Single flat summary strip instead of 4 boxed KPI cards */}
      <Card flat className="mb-6 p-0 sm:p-0">
        <div className="grid grid-cols-2 divide-y divide-[var(--fk-border-default)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          {stageCounts.map((stage) => (
            <div key={stage.label} className="px-5 py-4">
              <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                {stage.label}
              </p>
              <p className="font-numeric mt-1 text-2xl font-medium text-[var(--fk-text-primary)]">
                {stage.count}
              </p>
            </div>
          ))}
        </div>
      </Card>

      <div className="space-y-6">
        <Card>
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-[var(--fk-text-primary)]">
                Daftar pelanggan bersegmen
              </h2>
              <p className="mt-0.5 text-sm text-[var(--fk-text-secondary)]">
                Nomor telepon asli disembunyikan pada pratinjau ini.
              </p>
            </div>
          </div>

          <div
            className="fk-table-region"
            tabIndex={0}
            role="region"
            aria-labelledby="pelanggan-table-caption"
          >
            <table className="fk-table text-left text-sm">
              <caption id="pelanggan-table-caption" className="sr-only">
                Daftar pelanggan beserta segmen dan izin dihubungi
              </caption>
              <thead>
                <tr className="border-b border-[var(--fk-border-default)] text-xs font-semibold text-[var(--fk-text-secondary)]">
                  <th scope="col" className="py-3 pr-4">
                    Pelanggan
                  </th>
                  <th scope="col" className="py-3 pr-4">
                    Segmen
                  </th>
                  <th scope="col" className="py-3 pr-4">
                    Alasan dari server
                  </th>
                  <th scope="col" className="py-3">
                    Izin dihubungi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--fk-border-default)]">
                {customers.map((customer) => {
                  const segMeta = SEGMENT_META[customer.segmen];
                  return (
                    <tr key={customer.id}>
                      <th
                        scope="row"
                        data-label="Pelanggan"
                        className="py-3.5 pr-4 font-semibold text-[var(--fk-text-primary)]"
                      >
                        {customer.nama}
                      </th>
                      <td data-label="Segmen" className="py-3.5 pr-4">
                        <Badge tone={segMeta.tone}>{segMeta.label}</Badge>
                      </td>
                      <td data-label="Alasan" className="py-3.5 pr-4 text-[var(--fk-text-primary)]">
                        {customer.alasan}
                      </td>
                      <td data-label="Izin dihubungi" className="py-3.5">
                        <Badge tone={customer.boleh_dihubungi ? "growth" : "alert"}>
                          {customer.boleh_dihubungi ? "Mengizinkan" : "Tidak mengizinkan"}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2 border-b border-[var(--fk-border-default)] pb-4">
            <div>
              <h2 className="text-lg font-bold text-[var(--fk-text-primary)]">
                Pesan penjualan untuk {salesMessage.pelanggan}
              </h2>
              <p className="font-numeric mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                Diskon {salesMessage.diskon_persen}% · Acuan brief v{salesMessage.brief_versi}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                className="min-h-[36px] px-3 text-xs"
                onClick={() =>
                  runCopilotPrompt(
                    "/penjualan",
                    "Susun ulang draf pesan penjualan Dewi sesuai aturan brief",
                  )
                }
              >
                <IconSparkle className="h-3.5 w-3.5 text-[var(--fk-purple-text)]" />
                <span>Susun ulang AI</span>
              </Button>
              <Badge tone={msgMeta.tone}>{msgMeta.label}</Badge>
            </div>
          </div>

          <p className="rounded-[12px] bg-[var(--fk-bg-secondary)] p-4 text-sm leading-relaxed text-[var(--fk-text-primary)]">
            {salesMessage.isi}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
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
                className="fk-interactive inline-flex min-h-[44px] shrink-0 items-center justify-center whitespace-nowrap rounded-[var(--fk-radius-control)] border border-[var(--fk-green-200)] bg-[var(--fk-green-50)] px-4 text-sm font-semibold text-[var(--fk-green-text)] hover:opacity-90"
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
          <h2 className="text-base font-bold text-[var(--fk-text-primary)]">
            Impor CSV riwayat order
          </h2>
          <p className="mt-1 text-sm text-[var(--fk-text-secondary)]">
            Kolom wajib: nomor, tanggal, nama, no HP, izin dihubungi, produk, jumlah, total,
            kode promo, dan dikomplain. Nilai izin kosong dianggap tidak mengizinkan.
          </p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <label
              htmlFor="csv-order-input"
              className={`fk-interactive inline-flex min-h-[44px] shrink-0 items-center justify-center whitespace-nowrap rounded-[var(--fk-radius-control)] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-4 text-sm font-semibold text-[var(--fk-text-primary)] ${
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
            <span className="text-sm text-[var(--fk-text-secondary)]">
              {selectedFile ? `Terpilih: ${selectedFile}` : "Belum ada berkas dipilih."}
            </span>
          </div>
        </Card>
      </div>
    </>
  );
}
