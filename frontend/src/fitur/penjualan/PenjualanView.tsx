"use client";

import { useState, type ChangeEvent } from "react";
import { ASSET_STATUS_META, MOCK_ERROR_SAMPLE, SEGMENT_META } from "@/api/mock";
import { useAppState } from "@/komponen/AppContext";
import { Badge, Button, Card, DataStateView, PageHeader, RoleNotice } from "@/komponen/ui";

export function PenjualanView() {
  const {
    activeRole,
    customers,
    salesMessage,
    approveSalesMessage,
    markSalesMessageUsed,
    viewMode,
    setViewMode,
  } = useAppState();
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const isSales = activeRole === "sales";
  const msgMeta = ASSET_STATUS_META[salesMessage.status];

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Penjualan & WhatsApp (BOFU)"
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
    setFeedback({
      tone: "ok",
      text: `Berkas ${file.name} dipilih (pratinjau lokal). Impor CSV sungguhan terhubung ke backend pada tugas 5.3.`,
    });
  }

  function handleApprove() {
    const res = approveSalesMessage();
    if (!res.ok) {
      setFeedback({ tone: "err", text: res.error ?? "Pesan belum dapat disetujui." });
      return;
    }
    setFeedback({ tone: "ok", text: "Pesan disetujui. Tautan pratinjau WhatsApp kini aktif." });
  }

  function handleMarkSent() {
    const res = markSalesMessageUsed();
    if (!res.ok) {
      setFeedback({ tone: "err", text: res.error ?? "Tidak dapat menandai dikirim." });
      return;
    }
    setFeedback({ tone: "ok", text: "Pesan ditandai sudah dikirim manual oleh Sales." });
  }

  const encodedMessage = encodeURIComponent(salesMessage.isi);
  const waHref = `https://wa.me/?text=${encodedMessage}`;

  return (
    <>
      <PageHeader
        title="CRM & penjualan WhatsApp (BOFU)"
        description="Segmen pelanggan dihitung kode di server, dan pesan WhatsApp selalu dikirim manual oleh Sales (FR-13, FR-14, FR-18)."
      />

      <RoleNotice
        activeRole={activeRole}
        allowedRoles={["sales"]}
        actionLabel="mengimpor CSV order atau menyetujui pesan penjualan"
      />

      <Card className="mb-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[var(--fk-text-primary)]">
            Ringkasan tahap CRM pelanggan
          </h2>
          <Badge tone="neutral">Usulan perluasan CRM</Badge>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Perlu manual", count: customers.filter((c) => c.segmen === "perlu_manusia").length },
            { label: "Belum waktunya", count: customers.filter((c) => c.segmen === "belum_waktunya").length },
            { label: "Waktunya beli lagi", count: customers.filter((c) => c.segmen === "waktunya_beli").length },
            { label: "Lama tidak beli", count: customers.filter((c) => c.segmen === "lama_hilang").length },
          ].map((stage) => (
            <div
              key={stage.label}
              className="rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3.5 py-3"
            >
              <p className="text-xs text-[var(--fk-text-secondary)]">{stage.label}</p>
              <p className="font-numeric mt-1 text-xl font-medium text-[var(--fk-text-primary)]">
                {stage.count}
              </p>
            </div>
          ))}
        </div>
      </Card>

      {feedback ? (
        <div
          role={feedback.tone === "err" ? "alert" : "status"}
          className={`mb-5 rounded-[12px] border px-4 py-3 text-sm ${
            feedback.tone === "err"
              ? "border-[#FECACA] bg-[var(--fk-red-50)] text-[var(--fk-red-700)]"
              : "border-[#BBF7D0] bg-[var(--fk-green-50)] text-[var(--fk-green-700)]"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <div className="space-y-6">
        <Card>
          <h2 className="text-lg font-semibold text-[var(--fk-text-primary)]">
            Impor CSV riwayat order
          </h2>
          <p className="mt-1 text-sm text-[var(--fk-text-secondary)]">
            Kolom sesuai Rancangan Teknis Bagian 8.5: nomor, tanggal, nama, no HP,
            izin dihubungi, produk, jumlah, total, kode promo, dan dikomplain.
            Nilai izin yang kosong dianggap tidak mengizinkan.
          </p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <label
              htmlFor="csv-order-input"
              className={`inline-flex min-h-[44px] items-center justify-center rounded-[12px] border border-[var(--fk-border-default)] bg-white px-4 text-sm font-semibold text-[var(--fk-text-primary)] ${
                isSales ? "hover:bg-[var(--fk-bg-secondary)]" : "opacity-60"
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

        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-[var(--fk-text-primary)]">
                Daftar pelanggan bersegmen
              </h2>
              <p className="text-sm text-[var(--fk-text-secondary)]">
                Contoh JSON dari Rancangan Teknis Bagian 8.3 (nomor asli tidak ditampilkan).
              </p>
            </div>
            <Badge tone="neutral">{customers.length} pelanggan contoh</Badge>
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
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-[var(--fk-text-primary)]">
                Pesan penjualan untuk {salesMessage.pelanggan}
              </h2>
              <p className="font-numeric text-xs text-[var(--fk-text-secondary)]">
                Diskon {salesMessage.diskon_persen}% · Acuan brief versi {salesMessage.brief_versi}
              </p>
            </div>
            <Badge tone={msgMeta.tone}>{msgMeta.label}</Badge>
          </div>

          <p className="rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-4 text-sm leading-relaxed text-[var(--fk-text-primary)]">
            {salesMessage.isi}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <Button
              variant="primary"
              disabled={!isSales || salesMessage.status === "disetujui" || salesMessage.status === "dipakai"}
              onClick={handleApprove}
            >
              Setujui pesan
            </Button>

            {salesMessage.status === "disetujui" || salesMessage.status === "dipakai" ? (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center rounded-[12px] border border-[var(--fk-green-700)] bg-[var(--fk-green-50)] px-4 text-sm font-semibold text-[var(--fk-green-700)] hover:bg-[#DCFCE7]"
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
            Pengiriman selalu dilakukan manual oleh Sales. Pada data tiruan ini nomor tujuan
            dikosongkan agar tidak mengirim ke nomor asli.
          </p>
        </Card>
      </div>
    </>
  );
}
