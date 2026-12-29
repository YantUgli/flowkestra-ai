"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { useMemo, useState } from "react";
import { MOCK_ERROR_SAMPLE } from "@/api/mock";
import type { LogItem } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { DataTable } from "@/komponen/DataTable";
import { Badge, Button, DataStateView, PageHeader } from "@/komponen/ui";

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
  const { campaigns, logs, runCopilotPrompt, viewMode, setViewMode } = useAppState();
  const [filter, setFilter] = useState<CategoryFilter>("semua");
  const [campaignFilter, setCampaignFilter] = useState<string>("semua");

  const visibleLogs = useMemo(
    () =>
      logs.filter((entry) => {
        const matchCategory = filter === "semua" || entry.kategori === filter;
        const matchCampaign =
          campaignFilter === "semua" || entry.campaignId === campaignFilter;
        return matchCategory && matchCampaign;
      }),
    [campaignFilter, filter, logs],
  );

  const columns = useMemo<ColumnDef<LogItem, unknown>[]>(
    () => [
      {
        accessorKey: "pelaku",
        header: "Pelaku",
        cell: ({ row }) => (
          <span className="font-semibold text-[var(--fk-text-primary)]">
            {row.original.pelaku}
          </span>
        ),
      },
      {
        accessorKey: "kategori",
        header: "Kategori",
        cell: ({ row }) => {
          const cat = row.original.kategori;
          return (
            <Badge tone={CATEGORY_TONE[cat]}>
              {cat.charAt(0).toUpperCase() + cat.slice(1)}
            </Badge>
          );
        },
      },
      {
        accessorKey: "aksi",
        header: "Tindakan",
        cell: ({ row }) => (
          <span className="text-[var(--fk-text-primary)]">{row.original.aksi}</span>
        ),
      },
      {
        accessorKey: "waktu",
        header: "Waktu",
        cell: ({ row }) => (
          <span className="font-numeric text-xs text-[var(--fk-text-secondary)]">
            {row.original.waktu}
          </span>
        ),
      },
    ],
    [],
  );

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Riwayat Aktivitas"
          description="Jejak pelaku dan waktu setiap persetujuan serta perubahan di ruang campaign."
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

  return (
    <>
      <PageHeader
        title="Riwayat Aktivitas"
        description="Cari, urutkan, saring per kategori, atau ekspor CSV jejak audit sesi kerja ini."
        actions={
          <Button
            variant="ai"
            onClick={() =>
              runCopilotPrompt("/riwayat", "Ringkas audit log aktivitas terbaru")
            }
          >
            Ringkas jejak AI
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex flex-wrap gap-0.5 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)] p-0.5"
          role="group"
          aria-label="Saring kategori riwayat"
        >
          {CATEGORIES.map((item) => {
            const active = filter === item.value;
            return (
              <button
                key={item.value}
                type="button"
                onClick={() => setFilter(item.value)}
                aria-pressed={active}
                className={`fk-interactive min-h-[32px] whitespace-nowrap rounded-[6px] px-2.5 text-xs font-medium ${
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

        <div className="flex items-center gap-2">
          <label htmlFor="riwayat-campaign-filter" className="text-xs font-semibold text-[var(--fk-text-secondary)]">
            Campaign:
          </label>
          <select
            id="riwayat-campaign-filter"
            value={campaignFilter}
            onChange={(e) => setCampaignFilter(e.target.value)}
            className="min-h-[34px] rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-xs font-medium text-[var(--fk-text-primary)]"
          >
            <option value="semua">Semua campaign</option>
            {campaigns.map((camp) => (
              <option key={camp.id} value={camp.id}>
                {camp.nama}
              </option>
            ))}
          </select>
        </div>
      </div>

      <DataTable
        data={visibleLogs}
        columns={columns}
        caption="Log persetujuan dan perubahan campaign"
        searchPlaceholder="Cari pelaku, kategori, atau tindakan..."
        emptyText="Tidak ada aktivitas pada kategori atau kata kunci ini."
        exportFilename="flowkestra-riwayat.csv"
        exportHeaders={["Pelaku", "Kategori", "Tindakan", "Waktu"]}
        exportRow={(row) => [row.pelaku, row.kategori, row.aksi, row.waktu]}
      />
    </>
  );
}
