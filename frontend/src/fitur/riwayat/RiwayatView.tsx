"use client";

import { useState } from "react";
import { MOCK_ERROR_SAMPLE } from "@/api/mock";
import { useAppState } from "@/komponen/AppContext";
import { Badge, Card, DataStateView, PageHeader } from "@/komponen/ui";

const CATEGORIES = [
  { value: "semua", label: "Semua" },
  { value: "profil", label: "Profil" },
  { value: "brief", label: "Brief" },
  { value: "aset", label: "Aset" },
  { value: "strategi", label: "Strategi" },
  { value: "finance", label: "Finance" },
  { value: "meeting", label: "Meeting" },
  { value: "subagent", label: "Sub-Agent" },
  { value: "sistem", label: "Sistem" },
] as const;

type CategoryFilter = (typeof CATEGORIES)[number]["value"];

const CATEGORY_TONE = {
  profil: "plan",
  brief: "ai",
  aset: "growth",
  strategi: "plan",
  finance: "growth",
  meeting: "plan",
  subagent: "ai",
  sistem: "neutral",
} as const;

export function RiwayatView() {
  const { logs, viewMode, setViewMode } = useAppState();
  const [filter, setFilter] = useState<CategoryFilter>("semua");

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Riwayat aktivitas"
          description="Jejak pelaku dan waktu setiap persetujuan serta perubahan di ruang campaign (NFR-02)."
        />
        <DataStateView
          mode={viewMode}
          title="riwayat aktivitas"
          loadingLabel="riwayat aktivitas"
          emptyTitle="Belum ada riwayat aktivitas"
          emptyDescription="Setiap persetujuan brief, perubahan profil, dan pemeriksaan aset akan tercatat di halaman ini."
          emptyActionLabel="Kembali ke data contoh"
          onEmptyAction={() => setViewMode("normal")}
          errorCode={MOCK_ERROR_SAMPLE.error.kode}
          errorMessage={MOCK_ERROR_SAMPLE.error.pesan}
          onRetry={() => setViewMode("normal")}
        />
      </>
    );
  }

  const visibleLogs =
    filter === "semua" ? logs : logs.filter((entry) => entry.kategori === filter);

  return (
    <>
      <PageHeader
        title="Riwayat aktivitas"
        description="Semua perubahan penting selama simulasi tercatat langsung di daftar ini (NFR-02)."
      />

      <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Saring kategori riwayat">
        {CATEGORIES.map((item) => {
          const active = filter === item.value;
          return (
            <button
              key={item.value}
              type="button"
              onClick={() => setFilter(item.value)}
              aria-pressed={active}
              className={`min-h-[44px] rounded-[12px] border px-3.5 text-sm font-semibold ${
                active
                  ? "border-[var(--fk-blue-600)] bg-[var(--fk-blue-50)] text-[var(--fk-blue-700)]"
                  : "border-[var(--fk-border-default)] bg-white text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-secondary)]"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <Card>
        {visibleLogs.length === 0 ? (
          <div className="space-y-2 py-4">
            <p className="text-sm font-semibold text-[var(--fk-text-primary)]">
              Tidak ada aktivitas pada kategori ini.
            </p>
            <button
              type="button"
              onClick={() => setFilter("semua")}
              className="min-h-[44px] rounded-[12px] border border-[var(--fk-border-default)] bg-white px-4 text-sm font-semibold text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-secondary)]"
            >
              Tampilkan semua kategori
            </button>
          </div>
        ) : (
          <div
            className="fk-table-region"
            tabIndex={0}
            role="region"
            aria-labelledby="riwayat-table-caption"
          >
            <table className="fk-table text-left text-sm">
              <caption id="riwayat-table-caption" className="sr-only">
                Log persetujuan dan perubahan campaign
              </caption>
              <thead>
                <tr className="border-b border-[var(--fk-border-default)] text-xs font-semibold text-[var(--fk-text-secondary)]">
                  <th scope="col" className="py-3 pr-4">
                    Pelaku
                  </th>
                  <th scope="col" className="py-3 pr-4">
                    Kategori
                  </th>
                  <th scope="col" className="py-3 pr-4">
                    Tindakan
                  </th>
                  <th scope="col" className="py-3">
                    Waktu
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--fk-border-default)]">
                {visibleLogs.map((entry) => (
                  <tr key={entry.id}>
                    <th
                      scope="row"
                      data-label="Pelaku"
                      className="py-3.5 pr-4 font-semibold text-[var(--fk-text-primary)]"
                    >
                      {entry.pelaku}
                    </th>
                    <td data-label="Kategori" className="py-3.5 pr-4">
                      <Badge tone={CATEGORY_TONE[entry.kategori]}>
                        {entry.kategori.charAt(0).toUpperCase() + entry.kategori.slice(1)}
                      </Badge>
                    </td>
                    <td data-label="Tindakan" className="py-3.5 pr-4 text-[var(--fk-text-primary)]">
                      {entry.aksi}
                    </td>
                    <td
                      data-label="Waktu"
                      className="font-numeric py-3.5 text-xs text-[var(--fk-text-secondary)]"
                    >
                      {entry.waktu}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
