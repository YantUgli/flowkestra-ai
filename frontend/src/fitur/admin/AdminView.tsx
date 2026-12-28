"use client";

import { useState } from "react";
import { formatRupiah, MOCK_ERROR_SAMPLE } from "@/api/mock";
import {
  PLAN_META,
  SUBSCRIPTION_STATUS_META,
  summarizeSubscriptions,
} from "@/api/subscriptions";
import type { SubscriptionStatus } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { IconSparkle } from "@/komponen/icons";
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

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Admin & Langganan"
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
  const visibleItems =
    filter === "semua"
      ? subscriptions
      : subscriptions.filter((item) => item.status === filter);

  return (
    <>
      <PageHeader
        title="Beranda Admin: Langganan & Pembayaran"
        description="Portal khusus Admin Platform (terpisah dari ruang kerja perusahaan) untuk mengurus pembayaran, perpanjangan +30 hari, dan status kedaluwarsa penyewa."
        actions={
          <>
            <TransitionLink
              href="/masuk"
              className="fk-interactive inline-flex min-h-[44px] items-center rounded-[var(--fk-radius-control)] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-4 text-sm font-semibold text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-subtle)]"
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
              <IconSparkle className="h-4 w-4" />
              <span>Ringkas tagihan AI</span>
            </Button>
          </>
        }
      />

      {/* Unified hairline metrics */}
      <div className="mb-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_240px]">
        <Card flat className="flex items-center p-0 sm:p-0">
          <div className="grid w-full grid-cols-1 divide-y divide-[var(--fk-border-default)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="px-5 py-4">
              <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                Pelanggan aktif
              </p>
              <p className="font-numeric mt-1 text-2xl font-medium text-[var(--fk-text-primary)]">
                {summary.aktif}
              </p>
            </div>
            <div className="px-5 py-4">
              <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                Menunggu verifikasi bayar
              </p>
              <p className="font-numeric mt-1 text-2xl font-medium text-[var(--fk-text-primary)]">
                {summary.menungguBayar}
              </p>
            </div>
            <div className="px-5 py-4">
              <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                Segera / sudah kedaluwarsa
              </p>
              <p className="font-numeric mt-1 text-2xl font-medium text-[var(--fk-text-primary)]">
                {summary.perluTindakanExpired}
              </p>
            </div>
          </div>
        </Card>

        <Card dark className="flex flex-col justify-center p-5 sm:p-5">
          <p className="text-xs font-semibold tracking-[0.05em] text-[var(--fk-text-secondary)] uppercase">
            Tagihan aktif / bulan
          </p>
          <p className="font-numeric mt-1 text-xl font-medium text-[var(--fk-text-primary)]">
            {formatRupiah(summary.totalTagihanAktifRupiah)}
          </p>
        </Card>
      </div>

      {/* Concentric status filter */}
      <div
        role="group"
        aria-label="Saring status langganan"
        className="fk-frame-outer mb-6 flex flex-wrap gap-1 border border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)]"
      >
        {STATUS_FILTERS.map((item) => {
          const active = filter === item.value;
          return (
            <button
              key={item.value}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(item.value)}
              className={`fk-frame-inner fk-interactive min-h-[40px] whitespace-nowrap px-3.5 text-sm font-semibold ${
                active
                  ? "bg-[var(--fk-bg-card)] text-[var(--fk-text-primary)] shadow-[var(--fk-shadow-card)]"
                  : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <Card className="p-0 sm:p-0">
        <div
          className="fk-table-region px-5 py-2 sm:px-6"
          tabIndex={0}
          role="region"
          aria-labelledby="admin-subs-caption"
        >
          <table className="fk-table text-left text-sm">
            <caption id="admin-subs-caption" className="sr-only">
              Daftar status pembayaran dan masa berlaku langganan perusahaan
            </caption>
            <thead>
              <tr className="border-b border-[var(--fk-border-default)] text-xs font-semibold text-[var(--fk-text-secondary)]">
                <th scope="col" className="py-3.5 pr-4">
                  Perusahaan
                </th>
                <th scope="col" className="py-3.5 pr-4">
                  Paket
                </th>
                <th scope="col" className="py-3.5 pr-4">
                  Tagihan
                </th>
                <th scope="col" className="py-3.5 pr-4">
                  Masa berlaku
                </th>
                <th scope="col" className="py-3.5 pr-4">
                  Status
                </th>
                <th scope="col" className="py-3.5">
                  Tindakan
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--fk-border-default)]">
              {visibleItems.map((sub) => {
                const statusMeta = SUBSCRIPTION_STATUS_META[sub.status];
                const planMeta = PLAN_META[sub.paket];
                return (
                  <tr key={sub.id}>
                    <th
                      scope="row"
                      data-label="Perusahaan"
                      className="py-4 pr-4 align-top"
                    >
                      <div className="min-w-0">
                        <span className="block font-semibold text-[var(--fk-text-primary)]">
                          {sub.namaPerusahaan}
                        </span>
                        <span className="block text-xs font-normal text-[var(--fk-text-secondary)]">
                          {sub.emailPemilik}
                        </span>
                      </div>
                    </th>
                    <td data-label="Paket" className="py-4 pr-4 align-top">
                      <div>
                        <span className="block font-medium text-[var(--fk-text-primary)]">
                          {planMeta.label}
                        </span>
                        <span className="font-numeric block text-xs text-[var(--fk-text-secondary)]">
                          Maks. {sub.jumlahBisnisMaks} bisnis
                        </span>
                      </div>
                    </td>
                    <td
                      data-label="Tagihan"
                      className="font-numeric py-4 pr-4 align-top text-[var(--fk-text-primary)]"
                    >
                      {formatRupiah(sub.hargaBulananRupiah)}
                    </td>
                    <td
                      data-label="Masa berlaku"
                      className="font-numeric py-4 pr-4 align-top text-xs"
                    >
                      <div>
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
                    </td>
                    <td data-label="Status" className="py-4 pr-4 align-top">
                      <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                    </td>
                    <td data-label="Tindakan" className="py-4 align-top">
                      <div className="flex flex-wrap gap-1.5">
                        {sub.status !== "aktif" ? (
                          <Button
                            variant="primary"
                            className="min-h-[36px] px-3 text-xs"
                            onClick={() => confirmSubscriptionPayment(sub.id)}
                          >
                            Konfirmasi bayar
                          </Button>
                        ) : null}
                        <Button
                          variant="secondary"
                          className="min-h-[36px] px-3 text-xs"
                          onClick={() => extendSubscriptionDays(sub.id, 30)}
                        >
                          +30 hari
                        </Button>
                        {sub.status !== "kedaluwarsa" ? (
                          <Button
                            variant="secondary"
                            className="min-h-[36px] px-3 text-xs"
                            onClick={() => markSubscriptionExpired(sub.id)}
                          >
                            Kedaluwarsa
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
