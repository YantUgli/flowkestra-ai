"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { formatRupiah, ASSET_STATUS_META, MOCK_ERROR_SAMPLE, SEGMENT_META } from "@/api/mock";
import type { CustomerItem, CustomerSegment } from "@/api/types";
import { SAMPLE_ORDER_CSV_85 } from "@/api/workspaceHelpers";
import { useAppState } from "@/komponen/AppContext";
import { DataTable } from "@/komponen/DataTable";
import { IconCheck, IconClose, IconCopy, IconPlus } from "@/komponen/icons";
import { TransitionLink } from "@/komponen/TransitionLink";
import {
  Badge,
  Button,
  Card,
  DataStateView,
  PageHeader,
  RoleNotice,
  WorkspaceTabs,
} from "@/komponen/ui";
import { SalesPipelinePanel } from "./SalesPipelinePanel";
import { SalesQuotationPanel } from "./SalesQuotationPanel";
import { WhatsappGatewayPanel } from "./WhatsappGatewayPanel";

const SEGMENT_FILTERS: { key: CustomerSegment | "semua"; label: string }[] = [
  { key: "semua", label: "Semua" },
  { key: "waktunya_beli", label: "Waktunya beli" },
  { key: "perlu_manusia", label: "Perlu manual" },
  { key: "lama_hilang", label: "Lama hilang" },
  { key: "belum_waktunya", label: "Belum waktunya" },
];

export function PenjualanView() {
  const {
    activeRole,
    setActiveRole,
    mvpFocusMode,
    briefs,
    activeBriefIndex,
    customers,
    lastCsvReport,
    quickReplies,
    addCustomer,
    importCustomersCsv,
    selectSalesCustomer,
    salesMessage,
    salesMessages,
    activeSalesMessageId,
    selectSalesMessage,
    updateSalesMessage,
    approveSalesMessage,
    markSalesMessageUsed,
    pushToast,
    runCopilotPrompt,
    viewMode,
    setViewMode,
  } = useAppState();

  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [segmentFilter, setSegmentFilter] = useState<CustomerSegment | "semua">("semua");
  const [activeTab, setActiveTab] = useState<"crm" | "inbox" | "pipeline" | "quotation">(
    "crm",
  );
  const [copiedReplyId, setCopiedReplyId] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [msgDraftText, setMsgDraftText] = useState(salesMessage.isi);
  const [msgDraftDisc, setMsgDraftDisc] = useState(String(salesMessage.diskon_persen));
  const [lastSyncedMsgKey, setLastSyncedMsgKey] = useState(
    `${salesMessage.id}|${salesMessage.isi}|${salesMessage.diskon_persen}`,
  );
  const currentMsgKey = `${salesMessage.id}|${salesMessage.isi}|${salesMessage.diskon_persen}`;
  if (currentMsgKey !== lastSyncedMsgKey) {
    setLastSyncedMsgKey(currentMsgKey);
    setMsgDraftText(salesMessage.isi);
    setMsgDraftDisc(String(salesMessage.diskon_persen));
  }

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [newName, setNewName] = useState("");
  const [newSegment, setNewSegment] = useState<CustomerSegment>("waktunya_beli");
  const [newReason, setNewReason] = useState("");
  const [newConsent, setNewConsent] = useState(true);
  const [modalError, setModalError] = useState<string | null>(null);

  const canManage = activeRole === "sales" || activeRole === "owner";
  const isSales = activeRole === "sales";
  const approvedBrief = briefs.find((b) => b.status === "disetujui") ?? null;
  const activeBriefForSales = approvedBrief ?? briefs[activeBriefIndex] ?? briefs[0] ?? null;
  const hasApprovedBrief = Boolean(approvedBrief);
  const activeCustomerObj = customers.find((c) => c.nama === salesMessage.pelanggan);
  const maxSalesPct =
    activeBriefForSales?.isi.diskon_sales_maks_persen ??
    activeBriefForSales?.hitungan.batas_diskon_persen ??
    15;
  const msgMeta = ASSET_STATUS_META[salesMessage.status];

  const visibleCustomers = useMemo(
    () =>
      segmentFilter === "semua"
        ? customers
        : customers.filter((c) => c.segmen === segmentFilter),
    [customers, segmentFilter],
  );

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
        header: "Alasan segmen",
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
      {
        id: "tindakan",
        header: "Tindakan",
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          const isSelected = salesMessage.pelanggan === item.nama;
          return (
            <Button
              variant={isSelected ? "primary" : "secondary"}
              className="min-h-[32px] px-2.5 text-xs sm:min-h-[30px]"
              onClick={() => {
                const res = selectSalesCustomer(item.id);
                setErrorText(res.ok ? null : (res.error ?? "Tidak dapat memilih pelanggan."));
              }}
            >
              {isSelected ? "Aktif di draf" : "Buat pesan"}
            </Button>
          );
        },
      },
    ],
    [salesMessage.pelanggan, selectSalesCustomer],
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
          emptyDescription="Tim Sales dapat mengunggah CSV order dengan kolom nama, tanggal, izin dihubungi, produk, dan komplain."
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
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === "string" ? reader.result : "";
      const res = importCustomersCsv(content, file.name);
      setErrorText(res.ok ? null : (res.error ?? "CSV tidak dapat dibaca."));
    };
    reader.onerror = () => {
      setErrorText("Gagal membaca berkas CSV.");
    };
    reader.readAsText(file, "utf-8");
    event.target.value = "";
  }

  function handleOpenModal() {
    setModalError(null);
    setNewName("");
    setNewSegment("waktunya_beli");
    setNewReason("");
    setNewConsent(true);
    dialogRef.current?.showModal();
  }

  function handleAddCustomer(event: FormEvent) {
    event.preventDefault();
    const res = addCustomer({
      nama: newName,
      segmen: newSegment,
      alasan: newReason,
      boleh_dihubungi: newConsent,
    });
    if (!res.ok) {
      setModalError(res.error ?? "Gagal menambah pelanggan.");
      return;
    }
    setModalError(null);
    dialogRef.current?.close();
  }

  function handleSaveSalesMessage(event: FormEvent) {
    event.preventDefault();
    const res = updateSalesMessage(msgDraftText, Number(msgDraftDisc));
    setErrorText(res.ok ? null : (res.error ?? "Gagal memeriksa ulang pesan."));
  }

  function handleLoadSampleCsv() {
    setSelectedFile("contoh-order-8.5.csv");
    const res = importCustomersCsv(SAMPLE_ORDER_CSV_85, "contoh-order-8.5.csv");
    setErrorText(res.ok ? null : (res.error ?? "Contoh CSV gagal dimuat."));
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

  const stageCounts: { key: CustomerSegment | "semua"; label: string; count: number }[] = [
    { key: "perlu_manusia", label: "Perlu manual", count: customers.filter((c) => c.segmen === "perlu_manusia").length },
    { key: "belum_waktunya", label: "Belum waktunya", count: customers.filter((c) => c.segmen === "belum_waktunya").length },
    { key: "waktunya_beli", label: "Waktunya beli lagi", count: customers.filter((c) => c.segmen === "waktunya_beli").length },
    { key: "lama_hilang", label: "Lama tidak beli", count: customers.filter((c) => c.segmen === "lama_hilang").length },
  ];

  return (
    <>
      <PageHeader
        title="CRM & Pipeline Penjualan"
        description="Kelola pelanggan WhatsApp, pipeline deal visual 5 tahap, dan penawaran harga (quotation) untuk B2C, UMKM, dan B2B."
        actions={
          activeTab === "crm" ? (
            <>
              <Button
                variant="secondary"
                disabled={!canManage}
                onClick={handleOpenModal}
              >
                <IconPlus className="h-3.5 w-3.5" />
                Tambah pelanggan
              </Button>
              <Button
                variant="ai"
                disabled={!isSales}
                onClick={() =>
                  runCopilotPrompt(
                    "/penjualan",
                    `Susun ulang draf pesan penjualan ${salesMessage.pelanggan ?? "pelanggan"} sesuai aturan brief`,
                  )
                }
              >
                Buat draf pesan AI
              </Button>
            </>
          ) : undefined
        }
      />

      <RoleNotice
        activeRole={activeRole}
        allowedRoles={["sales", "owner"]}
        actionLabel="mengelola pelanggan, pipeline deal, atau penawaran harga"
        onSwitchRole={setActiveRole}
      />

      {!hasApprovedBrief ? (
        <div
          role="status"
          className="mb-4 flex flex-col gap-2 rounded-[8px] border border-[var(--fk-border-strong)] bg-[var(--fk-bg-highlight)] px-4 py-3 text-[13px] text-[var(--fk-text-primary)] sm:flex-row sm:items-center sm:justify-between"
        >
          <span>
            <strong>Satu Acuan (BRIEF_BELUM_DISETUJUI):</strong> Brief campaign aktif belum disetujui Owner. Persetujuan pesan &amp; tautan WhatsApp dikunci sampai Owner menyetujui brief.
          </span>
          <TransitionLink
            href="/persetujuan"
            className="shrink-0 text-xs font-semibold text-[var(--fk-blue-700)] underline underline-offset-2"
          >
            Buka Persetujuan Brief
          </TransitionLink>
        </div>
      ) : null}

      <WorkspaceTabs
        idPrefix="sales"
        label="Modul Tim Sales"
        activeTab={mvpFocusMode ? "crm" : activeTab}
        onChange={setActiveTab}
        tabs={
          mvpFocusMode
            ? [{ key: "crm", label: "CRM & Pesan WA (BOFU)" }]
            : [
                { key: "crm", label: "CRM & Pesan WA (BOFU)" },
                { key: "inbox", label: "Inbox WA (Usulan)" },
                { key: "pipeline", label: "Kanban Deal (Usulan)" },
                { key: "quotation", label: "Penawaran (Usulan)" },
              ]
        }
      />

      {activeTab === "inbox" ? (
        <div role="tabpanel" aria-labelledby="sales-tab-inbox">
          <WhatsappGatewayPanel onOpenKanban={() => setActiveTab("pipeline")} />
        </div>
      ) : activeTab === "pipeline" ? (
        <div role="tabpanel" aria-labelledby="sales-tab-pipeline">
          <SalesPipelinePanel onOpenQuotation={() => setActiveTab("quotation")} />
        </div>
      ) : activeTab === "quotation" ? (
        <div role="tabpanel" aria-labelledby="sales-tab-quotation">
          <SalesQuotationPanel />
        </div>
      ) : (
        <>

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
          {stageCounts.map((stage) => {
            const active = segmentFilter === stage.key;
            return (
              <button
                key={stage.key}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  setSegmentFilter((prev) => (prev === stage.key ? "semua" : stage.key))
                }
                className={`fk-interactive px-4 py-3.5 text-left ${
                  active ? "bg-[var(--fk-bg-highlight)]" : "hover:bg-[var(--fk-bg-subtle)]"
                }`}
              >
                <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                  {stage.label}
                </p>
                <p className="font-numeric mt-1 text-xl font-medium text-[var(--fk-text-primary)]">
                  {stage.count}
                </p>
              </button>
            );
          })}
        </div>
      </Card>

      <div className="space-y-5">
        <section aria-labelledby="pelanggan-heading">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                id="pelanggan-heading"
                className="text-sm font-semibold text-[var(--fk-text-primary)]"
              >
                Daftar pelanggan bersegmen
              </h2>
              <p className="text-xs text-[var(--fk-text-secondary)]">
                Klik Buat pesan pada pelanggan yang mengizinkan dihubungi. Nomor asli tetap disembunyikan.
              </p>
            </div>
            <div
              role="group"
              aria-label="Saring segmen pelanggan"
              className="inline-flex flex-wrap rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)] p-0.5"
            >
              {SEGMENT_FILTERS.map((item) => {
                const active = segmentFilter === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSegmentFilter(item.key)}
                    className={`fk-interactive min-h-[30px] whitespace-nowrap rounded-[6px] px-2.5 text-xs font-medium ${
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
          </div>

          <DataTable
            data={visibleCustomers}
            columns={columns}
            caption="Daftar pelanggan beserta segmen dan izin dihubungi"
            searchPlaceholder="Cari nama atau alasan segmen..."
            exportFilename="flowkestra-pelanggan.csv"
            exportHeaders={["Pelanggan", "Segmen", "Alasan", "Izin dihubungi"]}
            exportRow={(row) => [
              row.nama,
              SEGMENT_META[row.segmen].label,
              row.alasan,
              row.boleh_dihubungi ? "Ya" : "Tidak",
            ]}
          />
        </section>

        <Card>
          {salesMessages.length > 1 ? (
            <div
              role="tablist"
              aria-label="Arsip pesan per pelanggan"
              className="mb-3 flex flex-wrap gap-1 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)] p-0.5"
            >
              {salesMessages.map((msg) => {
                const selected = msg.id === activeSalesMessageId;
                return (
                  <button
                    key={msg.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => selectSalesMessage(msg.id)}
                    className={`fk-interactive inline-flex min-h-[28px] items-center gap-1 rounded-[6px] px-2.5 text-xs font-medium ${
                      selected
                        ? "bg-[var(--fk-bg-card)] text-[var(--fk-text-primary)]"
                        : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
                    }`}
                  >
                    <span>{msg.pelanggan ?? "Draf"}</span>
                    <span className="font-numeric text-[11px] opacity-80">
                      ({msg.diskon_persen}%, {ASSET_STATUS_META[msg.status].label})
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}

          <div className="mb-3 flex flex-wrap items-start justify-between gap-2 border-b border-[var(--fk-border-default)] pb-3">
            <div>
              <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
                Pesan penjualan untuk {salesMessage.pelanggan ?? "pelanggan"}
              </h2>
              <p className="font-numeric mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                Diskon {salesMessage.diskon_persen}% · Acuan brief v{salesMessage.brief_versi}
                {activeCustomerObj
                  ? ` · Segmen: ${SEGMENT_META[activeCustomerObj.segmen].label}`
                  : ""}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {activeCustomerObj?.segmen === "lama_hilang" ? (
                <Button
                  variant="secondary"
                  disabled={!isSales}
                  className="min-h-[34px] px-3 text-xs sm:min-h-[32px]"
                  onClick={() =>
                    selectSalesCustomer(activeCustomerObj.id, { useMaxSalesDiscount: true })
                  }
                >
                  Pakai maks Sales ({maxSalesPct}%)
                </Button>
              ) : null}
              <Button
                variant="secondary"
                disabled={!isSales}
                className="min-h-[34px] px-3 text-xs sm:min-h-[32px]"
                onClick={() =>
                  runCopilotPrompt(
                    "/penjualan",
                    `Susun ulang draf pesan penjualan ${salesMessage.pelanggan ?? "pelanggan"} sesuai aturan brief`,
                  )
                }
              >
                Susun ulang AI
              </Button>
              <Badge tone={msgMeta.tone}>{msgMeta.label}</Badge>
            </div>
          </div>

          {salesMessage.pelanggaran.length > 0 ? (
            <div
              role="alert"
              className="mb-3 rounded-[8px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] p-3 text-xs text-[var(--fk-red-700)]"
            >
              <p className="font-semibold">Alasan pesan ditahan:</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {salesMessage.pelanggaran.map((v, i) => (
                  <li key={`${v.aturan}-${i}`}>
                    <span className="font-numeric font-semibold">{v.aturan}</span>: {v.pesan}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <form onSubmit={handleSaveSalesMessage} className="space-y-3">
            <textarea
              aria-label="Isi pesan WhatsApp penjualan"
              rows={3}
              disabled={!isSales}
              value={msgDraftText}
              onChange={(e) => setMsgDraftText(e.target.value)}
              className="w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3 text-[13px] leading-relaxed text-[var(--fk-text-primary)] focus:bg-[var(--fk-bg-card)] disabled:opacity-75"
            />
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <label htmlFor="sales-disc-input" className="block text-xs font-semibold">
                  Diskon pesan (%)
                </label>
                <input
                  id="sales-disc-input"
                  type="number"
                  min={0}
                  max={100}
                  disabled={!isSales}
                  value={msgDraftDisc}
                  onChange={(e) => setMsgDraftDisc(e.target.value)}
                  className="font-numeric mt-1 min-h-[36px] w-[110px] rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-[13px] disabled:bg-[var(--fk-bg-secondary)]"
                />
              </div>
              <Button type="submit" variant="secondary" disabled={!isSales}>
                Simpan &amp; periksa ulang
              </Button>
            </div>
          </form>

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--fk-border-default)] pt-3">
            <Button
              variant="primary"
              disabled={
                !isSales ||
                !hasApprovedBrief ||
                salesMessage.status === "ditahan" ||
                salesMessage.status === "disetujui" ||
                salesMessage.status === "dipakai"
              }
              onClick={handleApprove}
            >
              Setujui pesan
            </Button>

            {hasApprovedBrief &&
            (salesMessage.status === "disetujui" || salesMessage.status === "dipakai") ? (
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
                {hasApprovedBrief
                  ? "Buka WhatsApp (setujui dulu)"
                  : "Buka WhatsApp (brief belum disetujui)"}
              </Button>
            )}

            <Button
              variant="secondary"
              disabled={!isSales || !hasApprovedBrief || salesMessage.status !== "disetujui"}
              onClick={handleMarkSent}
            >
              Tandai sudah dikirim
            </Button>
          </div>
          {!isSales ? (
            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-[var(--fk-text-secondary)]">
              <span>Menyunting dan menyetujui pesan WhatsApp hanya dilakukan Tim Sales.</span>
              <button
                type="button"
                onClick={() => setActiveRole("sales")}
                className="font-semibold text-[var(--fk-blue-700)] underline underline-offset-2 hover:text-[var(--fk-blue-600)]"
              >
                Beralih ke Tim Sales
              </button>
            </div>
          ) : (
            <p className="mt-2.5 text-xs text-[var(--fk-text-secondary)]">
              Setiap perubahan isi pesan akan diperiksa ulang dan mengembalikan status ke Lolos/Ditahan sebelum dapat disetujui ulang.
            </p>
          )}
        </Card>

        <Card flat>
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
              Template Balasan Cepat WhatsApp
            </h2>
            <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
              Salin pesan siap pakai untuk follow-up B2C, UMKM, maupun penawaran B2B.
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {quickReplies.map((tpl) => {
              const isCopied = copiedReplyId === tpl.id;
              return (
                <div
                  key={tpl.id}
                  className="flex flex-col justify-between gap-3 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-3.5"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--fk-text-secondary)]">
                        {tpl.kategori}
                      </span>
                      <span className="text-[10px] font-medium text-[var(--fk-blue-700)]">
                        {tpl.cocokUntuk.map((m) => m.toUpperCase()).join(" · ")}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[13px] font-semibold text-[var(--fk-text-primary)]">
                      {tpl.judul}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--fk-text-secondary)]">
                      {tpl.isi}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    className="min-h-[30px] w-full gap-1.5 text-xs sm:min-h-[28px]"
                    onClick={() => {
                      if (typeof navigator !== "undefined" && navigator.clipboard) {
                        void navigator.clipboard.writeText(tpl.isi);
                      }
                      setCopiedReplyId(tpl.id);
                      pushToast(`Template "${tpl.judul}" disalin.`);
                      setTimeout(() => setCopiedReplyId(null), 1600);
                    }}
                  >
                    {isCopied ? (
                      <IconCheck className="h-3.5 w-3.5 text-[var(--fk-green-text)]" />
                    ) : (
                      <IconCopy className="h-3.5 w-3.5" />
                    )}
                    {isCopied ? "Disalin" : "Salin balasan"}
                  </Button>
                </div>
              );
            })}
          </div>
        </Card>

        <Card flat>
          <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
            Impor CSV riwayat order (§8.5)
          </h2>
          <p className="mt-1 text-xs text-[var(--fk-text-secondary)]">
            Kolom §8.5: nomor, tanggal, nama, no_hp, boleh_dihubungi, produk, jumlah, total, kode_promo, dikomplain. Duplikat (nomor, produk) dilewati otomatis.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <label
              htmlFor="csv-order-input"
              className={`fk-interactive inline-flex min-h-[40px] shrink-0 items-center justify-center whitespace-nowrap rounded-[var(--fk-radius-control)] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3.5 text-[13px] font-medium text-[var(--fk-text-primary)] ${
                canManage ? "cursor-pointer hover:bg-[var(--fk-bg-subtle)]" : "opacity-60"
              }`}
            >
              Pilih berkas CSV order
            </label>
            <input
              id="csv-order-input"
              type="file"
              accept=".csv,text/csv"
              disabled={!canManage}
              onChange={handleFileChange}
              className="sr-only"
            />
            <Button
              variant="secondary"
              disabled={!canManage}
              onClick={handleLoadSampleCsv}
            >
              Muat contoh CSV order (§8.5)
            </Button>
            <span className="text-xs text-[var(--fk-text-secondary)]">
              {selectedFile ? `Terakhir diimpor: ${selectedFile}` : "Belum ada berkas diimpor."}
            </span>
          </div>

          {lastCsvReport ? (
            <div className="mt-4 space-y-3 border-t border-[var(--fk-border-default)] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--fk-text-secondary)]">
                  Ringkasan Impor CSV: {lastCsvReport.namaBerkas}
                </h3>
                <span className="font-numeric text-xs font-semibold text-[var(--fk-text-primary)]">
                  Total omzet {formatRupiah(lastCsvReport.totalOmzet)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                <div className="rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-2.5">
                  <p className="text-[var(--fk-text-secondary)]">Order tersimpan</p>
                  <p className="font-numeric mt-0.5 text-base font-semibold">{lastCsvReport.orderTersimpan}</p>
                </div>
                <div className="rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-2.5">
                  <p className="text-[var(--fk-text-secondary)]">Duplikat dilewati</p>
                  <p className="font-numeric mt-0.5 text-base font-semibold">{lastCsvReport.duplikatDilewati}</p>
                </div>
                <div className="rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-2.5">
                  <p className="text-[var(--fk-text-secondary)]">Pelanggan tersegmen</p>
                  <p className="font-numeric mt-0.5 text-base font-semibold">{lastCsvReport.pelangganTersegmen}</p>
                </div>
                <div className="rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-2.5">
                  <p className="text-[var(--fk-text-secondary)]">Tanpa izin WA</p>
                  <p className="font-numeric mt-0.5 text-base font-semibold">{lastCsvReport.pelangganTanpaIzin}</p>
                </div>
              </div>

              <div className="overflow-x-auto rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] text-[var(--fk-text-secondary)]">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">Kode promo</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">Jumlah order</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">Total omzet</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--fk-border-default)]">
                    {lastCsvReport.promoSummary.map((row) => (
                      <tr key={row.kodePromo}>
                        <td className="font-numeric px-3 py-2 font-semibold text-[var(--fk-text-primary)]">
                          {row.kodePromo}
                        </td>
                        <td className="font-numeric px-3 py-2 text-right text-[var(--fk-text-primary)]">
                          {row.jumlahOrder}
                        </td>
                        <td className="font-numeric px-3 py-2 text-right text-[var(--fk-text-primary)]">
                          {formatRupiah(row.totalOmzet)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {lastCsvReport.bermasalah.length > 0 ? (
                <div className="rounded-[8px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] p-2.5 text-xs text-[var(--fk-red-700)]">
                  <p className="font-semibold">Baris bermasalah ({lastCsvReport.bermasalah.length}):</p>
                  <ul className="mt-1 list-disc pl-4">
                    {lastCsvReport.bermasalah.map((b) => (
                      <li key={b.baris}>
                        Baris {b.baris}: {b.alasan}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}
        </Card>
      </div>
        </>
      )}

      <dialog
        ref={dialogRef}
        aria-labelledby="add-customer-title"
        className="w-full max-w-md rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-elevated)] p-0 text-[var(--fk-text-primary)] shadow-[var(--fk-shadow-float)] backdrop:bg-black/40"
      >
        <form onSubmit={handleAddCustomer} className="space-y-4 p-5">
          <div className="flex items-start justify-between gap-2 border-b border-[var(--fk-border-default)] pb-3">
            <div>
              <h2 id="add-customer-title" className="text-base font-semibold">
                Tambah pelanggan baru
              </h2>
              <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                Catat pelanggan sintetis atau uji ke daftar CRM lokal.
              </p>
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Tutup dialog"
              className="fk-interactive rounded-[6px] p-1 text-[var(--fk-text-secondary)] hover:bg-[var(--fk-bg-subtle)] hover:text-[var(--fk-text-primary)]"
            >
              <IconClose className="h-4 w-4" />
            </button>
          </div>

          {modalError ? (
            <p
              role="alert"
              className="rounded-[8px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] px-3 py-2 text-xs text-[var(--fk-red-700)]"
            >
              {modalError}
            </p>
          ) : null}

          <div>
            <label htmlFor="cust-name" className="block text-xs font-semibold">
              Nama pelanggan
            </label>
            <input
              id="cust-name"
              type="text"
              required
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              placeholder="Contoh: Rina Sari"
              className="mt-1 min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px]"
            />
          </div>

          <div>
            <label htmlFor="cust-seg" className="block text-xs font-semibold">
              Segmen awal
            </label>
            <select
              id="cust-seg"
              value={newSegment}
              onChange={(event) => setNewSegment(event.target.value as CustomerSegment)}
              className="mt-1 min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px]"
            >
              <option value="waktunya_beli">Waktunya beli lagi</option>
              <option value="belum_waktunya">Belum waktunya</option>
              <option value="lama_hilang">Lama tidak beli</option>
              <option value="perlu_manusia">Perlu manual</option>
            </select>
          </div>

          <div>
            <label htmlFor="cust-reason" className="block text-xs font-semibold">
              Alasan / catatan order terakhir
            </label>
            <input
              id="cust-reason"
              type="text"
              value={newReason}
              onChange={(event) => setNewReason(event.target.value)}
              placeholder="Contoh: Order terakhir 35 hari lalu"
              className="mt-1 min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px]"
            />
          </div>

          <label className="flex items-center gap-2 text-[13px]">
            <input
              type="checkbox"
              checked={newConsent}
              onChange={(event) => setNewConsent(event.target.checked)}
              className="h-4 w-4 rounded border-[var(--fk-border-default)]"
            />
            Pelanggan mengizinkan dihubungi lewat WhatsApp
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => dialogRef.current?.close()}
            >
              Batal
            </Button>
            <Button type="submit" variant="primary">
              Simpan pelanggan
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
