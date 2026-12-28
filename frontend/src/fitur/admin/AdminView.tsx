"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { useMemo, useState } from "react";
import { formatRupiah, MOCK_ERROR_SAMPLE } from "@/api/mock";
import {
  PLAN_META,
  SUBSCRIPTION_STATUS_META,
  summarizeSubscriptions,
} from "@/api/subscriptions";
import type { SubscriptionStatus, TenantSubscription } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { DataTable } from "@/komponen/DataTable";
import { TransitionLink } from "@/komponen/TransitionLink";
import { Badge, Button, Card, DataStateView, PageHeader } from "@/komponen/ui";

const STATUS_FILTERS: { value: SubscriptionStatus | "semua"; label: string }[] = [
  { value: "semua", label: "Semua" },
  { value: "aktif", label: "Aktif" },
  { value: "menunggu_verifikasi", label: "Menunggu bayar" },
  { value: "masa_tenggang", label: "Segera berakhir" },
  { value: "kedaluwarsa", label: "Kedaluwarsa" },
];

export function AdminView() {
  const {
    subscriptions,
    confirmSubscriptionPayment,
    extendSubscriptionDays,
    markSubscriptionExpired,
    runCopilotPrompt,
    viewMode,
    setViewMode,
  } = useAppState();
  const [filter, setFilter] = useState<SubscriptionStatus | "semua">("semua");

  const visibleItems = useMemo(
    () =>
      filter === "semua"
        ? subscriptions
        : subscriptions.filter((item) => item.status === filter),
    [filter, subscriptions],
  );

  const columns = useMemo<ColumnDef<TenantSubscription, unknown>[]>(
    () => [
      {
        accessorKey: "namaPerusahaan",
        header: "Perusahaan",
        cell: ({ row }) => (
          <div className="min-w-0">
            <span className="block font-medium text-[var(--fk-text-primary)]">
              {row.original.namaPerusahaan}
            </span>
            <span className="block text-xs text-[var(--fk-text-secondary)]">
              {row.original.emailPemilik}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "paket",
        header: "Paket",
        cell: ({ row }) => {
          const planMeta = PLAN_META[row.original.paket];
          return (
            <div>
              <span className="block font-medium text-[var(--fk-text-primary)]">
                {planMeta.label}
              </span>
              <span className="font-numeric block text-xs text-[var(--fk-text-secondary)]">
                Maks. {row.original.jumlahBisnisMaks} bisnis
              </span>
            </div>
          );
        },
      },
      {
        accessorKey: "hargaBulananRupiah",
        header: "Tagihan",
        cell: ({ row }) => (
          <span className="font-numeric text-[var(--fk-text-primary)]">
            {formatRupiah(row.original.hargaBulananRupiah)}
          </span>
        ),
      },
      {
        accessorKey: "kedaluwarsaPada",
        header: "Masa berlaku",
        cell: ({ row }) => {
          const sub = row.original;
          return (
            <div className="font-numeric text-xs">
              <span
                className={
                  sub.status === "kedaluwarsa" || sub.status === "masa_tenggang"
                    ? "font-semibold text-[var(--fk-red-700)]"
                    : "text-[var(--fk-text-primary)]"
                }
              >
                s.d. {sub.kedaluwarsaPada}
              </span>
              <span className="mt-0.5 block text-[var(--fk-text-secondary)]">
                {sub.pembayaranTerakhirPada
                  ? `Bayar: ${sub.pembayaranTerakhirPada}`
                  : "Belum ada bukti bayar"}
              </span>
            </div>
          );
        },
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => {
          const statusMeta = SUBSCRIPTION_STATUS_META[row.original.status];
          return <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>;
        },
      },
      {
        id: "tindakan",
        header: "Tindakan",
        enableSorting: false,
        cell: ({ row }) => {
          const sub = row.original;
          return (
            <div className="flex flex-wrap gap-1.5">
              {sub.status !== "aktif" ? (
                <Button
                  variant="primary"
                  className="min-h-[32px] px-2.5 text-xs sm:min-h-[30px]"
                  onClick={() => confirmSubscriptionPayment(sub.id)}
                >
                  Konfirmasi bayar
                </Button>
              ) : null}
              <Button
                variant="secondary"
                className="min-h-[32px] px-2.5 text-xs sm:min-h-[30px]"
                onClick={() => extendSubscriptionDays(sub.id, 30)}
              >
                +30 hari
              </Button>
              {sub.status !== "kedaluwarsa" ? (
                <Button
                  variant="secondary"
                  className="min-h-[32px] px-2.5 text-xs sm:min-h-[30px]"
                  onClick={() => markSubscriptionExpired(sub.id)}
                >
                  Kedaluwarsa
                </Button>
              ) : null}
            </div>
          );
        },
      },
    ],
    [confirmSubscriptionPayment, extendSubscriptionDays, markSubscriptionExpired],
  );

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Beranda Admin"
          description="Kelola konfirmasi pembayaran, perpanjangan paket, dan status kedaluwarsa pelanggan."
        />
        <DataStateView
          mode={viewMode}
          title="admin langganan"
          loadingLabel="daftar langganan pelanggan"
          emptyTitle="Belum ada pelanggan terdaftar"
          emptyDescription="Pelanggan yang membeli paket di halaman Masuk & Daftar akan tercatat di sini."
          emptyActionLabel="Kembali ke data contoh"
          onEmptyAction={() => setViewMode("normal")}
          errorCode={MOCK_ERROR_SAMPLE.error.kode}
          errorMessage={MOCK_ERROR_SAMPLE.error.pesan}
          onRetry={() => setViewMode("normal")}
        />
      </>
    );
  }

  const summary = summarizeSubscriptions(subscriptions);

  return (
    <>
      <PageHeader
        title="Beranda Admin: Langganan"
        description="Kelola pembayaran, perpanjangan masa aktif, dan status penyewa secara terpisah dari ruang kerja perusahaan."
        actions={
          <>
            <TransitionLink
              href="/masuk"
              className="fk-interactive inline-flex min-h-[44px] items-center rounded-[var(--fk-radius-control)] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3.5 text-[13px] font-medium text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-subtle)] sm:min-h-[36px]"
            >
              Halaman Daftar &amp; Beli
            </TransitionLink>
            <Button
              variant="ai"
              onClick={() =>
                runCopilotPrompt(
                  "/admin",
                  "Ringkas status langganan dan akun mendekati kedaluwarsa",
                )
              }
            >
              Ringkas tagihan AI
            </Button>
          </>
        }
      />

      <Card flat className="mb-5 p-0 sm:p-0">
        <div className="grid divide-y divide-[var(--fk-border-default)] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
          <div className="bg-[var(--fk-bg-highlight)] px-5 py-4 lg:col-span-4">
            <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
              Tagihan aktif / bulan
            </p>
            <p className="font-numeric mt-1 text-2xl font-medium text-[var(--fk-text-primary)]">
              {formatRupiah(summary.totalTagihanAktifRupiah)}
            </p>
          </div>
          <div className="grid grid-cols-1 divide-y divide-[var(--fk-border-default)] sm:grid-cols-3 sm:divide-x sm:divide-y-0 lg:col-span-8">
            <div className="px-5 py-4">
              <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                Pelanggan aktif
              </p>
              <p className="font-numeric mt-1 text-xl font-medium text-[var(--fk-text-primary)]">
                {summary.aktif}
              </p>
            </div>
            <div className="px-5 py-4">
              <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                Menunggu verifikasi
              </p>
              <p className="font-numeric mt-1 text-xl font-medium text-[var(--fk-text-primary)]">
                {summary.menungguBayar}
              </p>
            </div>
            <div className="px-5 py-4">
              <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                Segera / kedaluwarsa
              </p>
              <p className="font-numeric mt-1 text-xl font-medium text-[var(--fk-text-primary)]">
                {summary.perluTindakanExpired}
              </p>
            </div>
          </div>
        </div>
      </Card>

      <div
        role="group"
        aria-label="Saring status langganan"
        className="mb-4 inline-flex flex-wrap rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)] p-0.5"
      >
        {STATUS_FILTERS.map((item) => {
          const active = filter === item.value;
          return (
            <button
              key={item.value}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(item.value)}
              className={`fk-interactive min-h-[34px] whitespace-nowrap rounded-[6px] px-3 text-[13px] font-medium ${
                active
                  ? "bg-[var(--fk-bg-card)] text-[var(--fk-text-primary)]"
                  : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <DataTable
        data={visibleItems}
        columns={columns}
        caption="Daftar status pembayaran dan masa berlaku langganan perusahaan"
        searchPlaceholder="Cari nama perusahaan atau email..."
        exportFilename="flowkestra-langganan.csv"
        exportHeaders={["Perusahaan", "Email", "Paket", "Tagihan", "Kedaluwarsa", "Status"]}
        exportRow={(row) => [
          row.namaPerusahaan,
          row.emailPemilik,
          PLAN_META[row.paket].label,
          row.hargaBulananRupiah,
          row.kedaluwarsaPada,
          SUBSCRIPTION_STATUS_META[row.status].label,
        ]}
      />
    </>
  );
}
