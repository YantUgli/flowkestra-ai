"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { useMemo, useState } from "react";
import { MOCK_ERROR_SAMPLE } from "@/api/mock";
import type { LogItem } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { DataTable } from "@/komponen/DataTable";
import {
  Badge,
  Button,
  DataStateView,
  PageHeader,
  SegmentedControl,
} from "@/komponen/ui";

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

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
        <SegmentedControl
          label="Saring kategori riwayat"
          size="sm"
          options={CATEGORIES.map((item) => ({ key: item.value, label: item.label }))}
          value={filter}
          onChange={setFilter}
        />

        <div className="flex items-center gap-2">
          <label
            htmlFor="riwayat-campaign-filter"
            className="text-xs font-medium text-[var(--fk-text-secondary)]"
          >
            Campaign
          </label>
          <select
            id="riwayat-campaign-filter"
            value={campaignFilter}
            onChange={(e) => setCampaignFilter(e.target.value)}
            className="fk-select font-medium"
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
