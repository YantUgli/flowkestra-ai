"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { useMemo, useState, type FormEvent } from "react";
import { formatRupiah } from "@/api/mock";
import {
  CONTENT_STATUS_META,
  CONTENT_STATUS_ORDER,
} from "@/api/roleModules";
import type { ContentCalendarItem } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { DataTable } from "@/komponen/DataTable";
import { IconCheck, IconCopy, IconPlus, IconTrash } from "@/komponen/icons";
import { Badge, Button, Card } from "@/komponen/ui";

const CHANNEL_OPTIONS: ContentCalendarItem["kanal"][] = [
  "Instagram",
  "TikTok",
  "WhatsApp",
  "LinkedIn",
  "Email",
];

export function ContentCalendarPanel() {
  const {
    activeRole,
    contentCalendar,
    addContentCalendarItem,
    updateContentStatus,
    deleteContentCalendarItem,
  } = useAppState();

  const [channelFilter, setChannelFilter] = useState<string>("semua");
  const [funnelFilter, setFunnelFilter] = useState<string>("semua");
  const [tanggal, setTanggal] = useState("2027-01-24");
  const [judul, setJudul] = useState("");
  const [kanal, setKanal] = useState<ContentCalendarItem["kanal"]>("Instagram");
  const [tahapFunnel, setTahapFunnel] = useState<ContentCalendarItem["tahapFunnel"]>("TOFU");
  const [format, setFormat] = useState("Reels / Carousel");
  const [errorText, setErrorText] = useState<string | null>(null);

  const canManage = activeRole === "marketing" || activeRole === "owner";

  const visibleItems = useMemo(
    () =>
      contentCalendar.filter((item) => {
        if (channelFilter !== "semua" && item.kanal !== channelFilter) return false;
        if (funnelFilter !== "semua" && item.tahapFunnel !== funnelFilter) return false;
        return true;
      }),
    [channelFilter, contentCalendar, funnelFilter],
  );

  const columns = useMemo<ColumnDef<ContentCalendarItem, unknown>[]>(
    () => [
      {
        accessorKey: "tanggal",
        header: "Jadwal",
        cell: ({ row }) => (
          <span className="font-numeric whitespace-nowrap text-xs text-[var(--fk-text-secondary)]">
            {row.original.tanggal}
          </span>
        ),
      },
      {
        accessorKey: "judul",
        header: "Materi konten",
        cell: ({ row }) => (
          <div className="min-w-0">
            <p className="font-medium text-[var(--fk-text-primary)]">{row.original.judul}</p>
            <p className="text-xs text-[var(--fk-text-secondary)]">{row.original.format}</p>
          </div>
        ),
      },
      {
        accessorKey: "kanal",
        header: "Kanal",
        cell: ({ row }) => <span className="text-[13px]">{row.original.kanal}</span>,
      },
      {
        accessorKey: "tahapFunnel",
        header: "Funnel",
        cell: ({ row }) => (
          <span className="font-numeric text-xs text-[var(--fk-text-secondary)]">
            {row.original.tahapFunnel}
          </span>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => {
          const meta = CONTENT_STATUS_META[row.original.status];
          return <Badge tone={meta.tone}>{meta.label}</Badge>;
        },
      },
      {
        id: "aksi",
        header: "Aksi",
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          const idx = CONTENT_STATUS_ORDER.indexOf(item.status);
          const nextStatus = CONTENT_STATUS_ORDER[idx + 1];
          return (
            <div className="flex flex-wrap gap-1.5">
              {nextStatus && canManage ? (
                <Button
                  variant="secondary"
                  className="min-h-[30px] px-2.5 text-xs sm:min-h-[28px]"
                  onClick={() => updateContentStatus(item.id, nextStatus)}
                >
                  Ke {CONTENT_STATUS_META[nextStatus].label}
                </Button>
              ) : null}
              {canManage ? (
                <Button
                  variant="ghost"
                  className="min-h-[30px] px-2 text-xs text-[var(--fk-red-700)] hover:bg-[var(--fk-red-50)] sm:min-h-[28px]"
                  aria-label={`Hapus jadwal ${item.judul}`}
                  onClick={() => deleteContentCalendarItem(item.id)}
                >
                  <IconTrash className="h-3.5 w-3.5" />
                </Button>
              ) : null}
            </div>
          );
        },
      },
    ],
    [canManage, deleteContentCalendarItem, updateContentStatus],
  );

  function handleAdd(event: FormEvent) {
    event.preventDefault();
    const res = addContentCalendarItem({
      tanggal,
      judul,
      kanal,
      tahapFunnel,
      format,
    });
    if (!res.ok) {
      setErrorText(res.error ?? "Gagal menambah jadwal konten.");
      return;
    }
    setErrorText(null);
    setJudul("");
  }

  return (
    <div className="space-y-5">
      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--fk-text-primary)]">
              Kalender Konten Lintas Kanal
            </h2>
            <p className="text-xs text-[var(--fk-text-secondary)]">
              Atur jadwal Instagram, TikTok, WhatsApp, LinkedIn, dan Email berdasarkan tahap funnel.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <label htmlFor="cc-filter-channel" className="sr-only">
              Saring kanal konten
            </label>
            <select
              id="cc-filter-channel"
              value={channelFilter}
              onChange={(event) => setChannelFilter(event.target.value)}
              className="min-h-[34px] rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-xs"
            >
              <option value="semua">Semua kanal</option>
              {CHANNEL_OPTIONS.map((ch) => (
                <option key={ch} value={ch}>
                  {ch}
                </option>
              ))}
            </select>
            <label htmlFor="cc-filter-funnel" className="sr-only">
              Saring tahap funnel
            </label>
            <select
              id="cc-filter-funnel"
              value={funnelFilter}
              onChange={(event) => setFunnelFilter(event.target.value)}
              className="min-h-[34px] rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-xs"
            >
              <option value="semua">Semua funnel</option>
              <option value="TOFU">TOFU</option>
              <option value="MOFU">MOFU</option>
              <option value="BOFU">BOFU</option>
            </select>
          </div>
        </div>

        <DataTable
          data={visibleItems}
          columns={columns}
          caption="Kalender konten lintas kanal"
          searchPlaceholder="Cari judul atau format konten..."
          exportFilename="flowkestra-kalender-konten.csv"
          exportHeaders={["Tanggal", "Judul", "Kanal", "Funnel", "Format", "Status"]}
          exportRow={(row) => [
            row.tanggal,
            row.judul,
            row.kanal,
            row.tahapFunnel,
            row.format,
            CONTENT_STATUS_META[row.status].label,
          ]}
        />

        {errorText ? (
          <p
            role="alert"
            className="mt-3 rounded-[8px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] px-3 py-2 text-xs text-[var(--fk-red-700)]"
          >
            {errorText}
          </p>
        ) : null}

        <form
          onSubmit={handleAdd}
          className="mt-4 grid gap-2.5 border-t border-[var(--fk-border-default)] pt-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          <div>
            <label htmlFor="cc-date" className="sr-only">
              Tanggal tayang
            </label>
            <input
              id="cc-date"
              type="date"
              value={tanggal}
              disabled={!canManage}
              onChange={(event) => setTanggal(event.target.value)}
              className="font-numeric min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-xs"
            />
          </div>
          <div>
            <label htmlFor="cc-title" className="sr-only">
              Judul konten
            </label>
            <input
              id="cc-title"
              type="text"
              value={judul}
              disabled={!canManage}
              onChange={(event) => setJudul(event.target.value)}
              placeholder="Contoh: Reels tips penggunaan pagi"
              className="min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px]"
            />
          </div>
          <div>
            <label htmlFor="cc-channel" className="sr-only">
              Kanal
            </label>
            <select
              id="cc-channel"
              value={kanal}
              disabled={!canManage}
              onChange={(event) =>
                setKanal(event.target.value as ContentCalendarItem["kanal"])
              }
              className="min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-xs"
            >
              {CHANNEL_OPTIONS.map((ch) => (
                <option key={ch} value={ch}>
                  {ch}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="cc-funnel" className="sr-only">
              Tahap funnel
            </label>
            <select
              id="cc-funnel"
              value={tahapFunnel}
              disabled={!canManage}
              onChange={(event) =>
                setTahapFunnel(event.target.value as ContentCalendarItem["tahapFunnel"])
              }
              className="min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-xs"
            >
              <option value="TOFU">TOFU</option>
              <option value="MOFU">MOFU</option>
              <option value="BOFU">BOFU</option>
            </select>
          </div>
          <div>
            <label htmlFor="cc-format" className="sr-only">
              Format
            </label>
            <input
              id="cc-format"
              type="text"
              value={format}
              disabled={!canManage}
              onChange={(event) => setFormat(event.target.value)}
              placeholder="Format"
              className="min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-xs"
            />
          </div>
          <Button type="submit" variant="primary" disabled={!canManage}>
            <IconPlus className="h-3.5 w-3.5" />
            Jadwalkan
          </Button>
        </form>
      </Card>
    </div>
  );
}

export function PromoCatalogPanel() {
  const {
    activeRole,
    briefs,
    activeBriefIndex,
    promoCodes,
    addPromoCode,
    togglePromoCode,
    pushToast,
  } = useAppState();

  const currentBrief = briefs[activeBriefIndex] ?? briefs[0];
  const discountCap = currentBrief?.hitungan.batas_diskon_persen ?? 15;
  const canManage = activeRole === "marketing" || activeRole === "owner";

  const [kode, setKode] = useState("");
  const [nama, setNama] = useState("");
  const [diskon, setDiskon] = useState(String(Math.min(10, discountCap)));
  const [minBelanja, setMinBelanja] = useState("100000");
  const [masaBerlaku, setMasaBerlaku] = useState("2027-02-28");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const res = addPromoCode({
      kode,
      nama,
      diskonPersen: Number(diskon),
      minBelanjaRupiah: Number(minBelanja),
      masaBerlaku,
    });
    if (!res.ok) {
      setErrorText(res.error ?? "Kode promo gagal dibuat.");
      return;
    }
    setErrorText(null);
    setKode("");
    setNama("");
  }

  return (
    <div className="space-y-5">
      <Card>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2 border-b border-[var(--fk-border-default)] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--fk-text-primary)]">
              Katalog Promo &amp; Voucher
            </h2>
            <p className="text-xs text-[var(--fk-text-secondary)]">
              Seluruh kode otomatis dijaga agar tidak melewati batas diskon perusahaan ({discountCap}%).
            </p>
          </div>
          <Badge tone="plan">Batas maks {discountCap}%</Badge>
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {promoCodes.map((promo) => {
            const isCopied = copiedId === promo.id;
            return (
              <div
                key={promo.id}
                className="flex flex-col justify-between gap-3 rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-numeric rounded-[6px] border border-[var(--fk-border-strong)] bg-[var(--fk-bg-card)] px-2 py-0.5 text-xs font-semibold text-[var(--fk-text-primary)]">
                      {promo.kode}
                    </span>
                    <Badge tone={promo.aktif ? "growth" : "neutral"}>
                      {promo.aktif ? "Aktif" : "Dijeda"}
                    </Badge>
                  </div>
                  <p className="mt-2.5 text-[13px] font-semibold text-[var(--fk-text-primary)]">
                    {promo.nama}
                  </p>
                  <p className="font-numeric mt-1 text-xs text-[var(--fk-text-secondary)]">
                    Diskon {promo.diskonPersen}% · Min. {formatRupiah(promo.minBelanjaRupiah)}
                  </p>
                  <p className="font-numeric mt-0.5 text-[11px] text-[var(--fk-text-secondary)]">
                    Berlaku s.d. {promo.masaBerlaku}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    className="min-h-[30px] gap-1 px-2.5 text-xs sm:min-h-[28px]"
                    onClick={() => {
                      if (typeof navigator !== "undefined" && navigator.clipboard) {
                        void navigator.clipboard.writeText(promo.kode);
                      }
                      setCopiedId(promo.id);
                      pushToast(`Kode promo ${promo.kode} disalin.`);
                      setTimeout(() => setCopiedId(null), 1600);
                    }}
                  >
                    {isCopied ? (
                      <IconCheck className="h-3.5 w-3.5 text-[var(--fk-green-text)]" />
                    ) : (
                      <IconCopy className="h-3.5 w-3.5" />
                    )}
                    {isCopied ? "Disalin" : "Salin kode"}
                  </Button>
                  {canManage ? (
                    <Button
                      variant="ghost"
                      className="min-h-[30px] px-2.5 text-xs sm:min-h-[28px]"
                      onClick={() => togglePromoCode(promo.id)}
                    >
                      {promo.aktif ? "Jeda" : "Aktifkan"}
                    </Button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>

        {errorText ? (
          <p
            role="alert"
            className="mt-4 rounded-[8px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] px-3 py-2 text-xs text-[var(--fk-red-700)]"
          >
            {errorText}
          </p>
        ) : null}

        <form
          onSubmit={handleSubmit}
          className="mt-4 grid gap-2.5 border-t border-[var(--fk-border-default)] pt-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          <div>
            <label htmlFor="prm-code" className="sr-only">
              Kode promo
            </label>
            <input
              id="prm-code"
              type="text"
              value={kode}
              disabled={!canManage}
              onChange={(event) => setKode(event.target.value)}
              placeholder="KODE10"
              className="font-numeric min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-xs uppercase"
            />
          </div>
          <div>
            <label htmlFor="prm-name" className="sr-only">
              Nama promo
            </label>
            <input
              id="prm-name"
              type="text"
              value={nama}
              disabled={!canManage}
              onChange={(event) => setNama(event.target.value)}
              placeholder="Contoh: Promo Akhir Bulan"
              className="min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px]"
            />
          </div>
          <div>
            <label htmlFor="prm-disc" className="sr-only">
              Diskon persen
            </label>
            <input
              id="prm-disc"
              type="number"
              min={0}
              max={100}
              value={diskon}
              disabled={!canManage}
              onChange={(event) => setDiskon(event.target.value)}
              placeholder="%"
              className="font-numeric min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-xs"
            />
          </div>
          <div>
            <label htmlFor="prm-min" className="sr-only">
              Minimum belanja Rupiah
            </label>
            <input
              id="prm-min"
              type="number"
              min={0}
              step={1000}
              value={minBelanja}
              disabled={!canManage}
              onChange={(event) => setMinBelanja(event.target.value)}
              placeholder="Min. Rp"
              className="font-numeric min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-xs"
            />
          </div>
          <div>
            <label htmlFor="prm-exp" className="sr-only">
              Berlaku sampai
            </label>
            <input
              id="prm-exp"
              type="date"
              value={masaBerlaku}
              disabled={!canManage}
              onChange={(event) => setMasaBerlaku(event.target.value)}
              className="font-numeric min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-xs"
            />
          </div>
          <Button type="submit" variant="primary" disabled={!canManage}>
            <IconPlus className="h-3.5 w-3.5" />
            Tambah
          </Button>
        </form>
      </Card>
    </div>
  );
}
