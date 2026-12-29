"use client";

import { useMemo, useState, type FormEvent } from "react";
import { formatRupiah } from "@/api/mock";
import {
  DEAL_STAGE_META,
  DEAL_STAGE_ORDER,
  summarizePipeline,
} from "@/api/roleModules";
import type { DealSource, DealStage } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { IconDragHandle, IconPlus, IconTrash } from "@/komponen/icons";
import { CollapsibleRow } from "@/komponen/motionPrimitives";
import { Badge, Button, Card } from "@/komponen/ui";

const SOURCE_META: Record<DealSource, { label: string; tone: "neutral" | "plan" | "growth" }> = {
  manual: { label: "Manual", tone: "neutral" },
  widget_lp: { label: "Widget LP", tone: "plan" },
  whatsapp_inbox: { label: "Inbox WA", tone: "growth" },
};

const SOURCE_FILTERS: { key: DealSource | "semua"; label: string }[] = [
  { key: "semua", label: "Semua sumber" },
  { key: "widget_lp", label: "Widget LP" },
  { key: "whatsapp_inbox", label: "Inbox WA" },
  { key: "manual", label: "Manual" },
];

export function SalesPipelinePanel({
  onOpenQuotation,
}: {
  onOpenQuotation?: () => void;
}) {
  const {
    activeRole,
    salesDeals,
    addSalesDeal,
    moveSalesDealStage,
    deleteSalesDeal,
  } = useAppState();

  const [judul, setJudul] = useState("");
  const [kontak, setKontak] = useState("");
  const [nilai, setNilai] = useState("1500000");
  const [targetTutup, setTargetTutup] = useState("2027-01-31");
  const [sourceFilter, setSourceFilter] = useState<DealSource | "semua">("semua");
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<DealStage | null>(null);
  const [justMovedId, setJustMovedId] = useState<string | null>(null);
  const [deletingIds, setDeletingIds] = useState<string[]>([]);
  const [errorText, setErrorText] = useState<string | null>(null);

  function moveWithSettle(dealId: string, nextStage: DealStage) {
    moveSalesDealStage(dealId, nextStage);
    setJustMovedId(dealId);
    window.setTimeout(() => {
      setJustMovedId((prev) => (prev === dealId ? null : prev));
    }, 280);
  }

  function requestDeleteDeal(dealId: string) {
    setDeletingIds((prev) => (prev.includes(dealId) ? prev : [...prev, dealId]));
  }

  function finishDeleteDeal(dealId: string) {
    setDeletingIds((prev) => prev.filter((id) => id !== dealId));
    deleteSalesDeal(dealId);
  }

  const canManage = activeRole === "sales" || activeRole === "owner";

  const visibleDeals = useMemo(
    () =>
      sourceFilter === "semua"
        ? salesDeals
        : salesDeals.filter((d) => (d.sumber ?? "manual") === sourceFilter),
    [salesDeals, sourceFilter],
  );

  const summary = useMemo(() => summarizePipeline(visibleDeals), [visibleDeals]);

  function handleAdd(event: FormEvent) {
    event.preventDefault();
    const res = addSalesDeal({
      judul,
      kontak,
      nilaiRupiah: Number(nilai),
      targetTutup,
    });
    if (!res.ok) {
      setErrorText(res.error ?? "Gagal menambah peluang baru.");
      return;
    }
    setErrorText(null);
    setJudul("");
    setKontak("");
  }

  return (
    <div className="space-y-5">
      <Card flat className="p-0 sm:p-0">
        <div className="grid grid-cols-2 divide-y divide-[var(--fk-border-default)] lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          <div className="px-4 py-3.5">
            <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
              Total Pipeline Aktif
            </p>
            <p className="font-numeric mt-1 whitespace-nowrap text-lg font-medium text-[var(--fk-text-primary)]">
              {formatRupiah(summary.totalAktifRupiah)}
            </p>
          </div>
          <div className="px-4 py-3.5">
            <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
              Proyeksi Tertimbang
            </p>
            <p className="font-numeric mt-1 whitespace-nowrap text-lg font-medium text-[var(--fk-blue-700)]">
              {formatRupiah(summary.tertimbangRupiah)}
            </p>
          </div>
          <div className="px-4 py-3.5">
            <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
              Deal Menang
            </p>
            <p className="font-numeric mt-1 whitespace-nowrap text-lg font-medium text-[var(--fk-green-text)]">
              {formatRupiah(summary.menangRupiah)}
            </p>
          </div>
          <div className="px-4 py-3.5">
            <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
              Jumlah Aktif / Menang
            </p>
            <p className="font-numeric mt-1 whitespace-nowrap text-lg font-medium text-[var(--fk-text-primary)]">
              {summary.jumlahAktif} / {summary.jumlahMenang}
            </p>
          </div>
        </div>
      </Card>

      <Card>
        <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
          Tambah Peluang (Deal) Baru
        </h2>
        {errorText ? (
          <p
            role="alert"
            className="mt-2 rounded-[8px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] px-3 py-2 text-xs text-[var(--fk-red-700)]"
          >
            {errorText}
          </p>
        ) : null}
        <form onSubmit={handleAdd} className="mt-3 grid gap-2.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="dl-title"
              className="mb-1 block text-xs font-medium text-[var(--fk-text-secondary)]"
            >
              Judul peluang
            </label>
            <input
              id="dl-title"
              type="text"
              value={judul}
              disabled={!canManage}
              onChange={(event) => setJudul(event.target.value)}
              placeholder="Contoh: Paket Catering Kantor Q1"
              className="min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px]"
            />
          </div>
          <div>
            <label
              htmlFor="dl-contact"
              className="mb-1 block text-xs font-medium text-[var(--fk-text-secondary)]"
            >
              Nama kontak / PIC
            </label>
            <input
              id="dl-contact"
              type="text"
              value={kontak}
              disabled={!canManage}
              onChange={(event) => setKontak(event.target.value)}
              placeholder="Nama kontak / PIC"
              className="min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px]"
            />
          </div>
          <div>
            <label
              htmlFor="dl-val"
              className="mb-1 block text-xs font-medium text-[var(--fk-text-secondary)]"
            >
              Nilai deal (Rp)
            </label>
            <input
              id="dl-val"
              type="number"
              min={0}
              step={50000}
              value={nilai}
              disabled={!canManage}
              onChange={(event) => setNilai(event.target.value)}
              placeholder="Nilai Rp"
              className="font-numeric min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-xs"
            />
          </div>
          <div>
            <label
              htmlFor="dl-date"
              className="mb-1 block text-xs font-medium text-[var(--fk-text-secondary)]"
            >
              Target tutup
            </label>
            <input
              id="dl-date"
              type="date"
              value={targetTutup}
              disabled={!canManage}
              onChange={(event) => setTargetTutup(event.target.value)}
              className="font-numeric min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-xs"
            />
          </div>
          <div className="flex justify-end sm:col-span-2">
            <Button type="submit" variant="primary" disabled={!canManage}>
              <IconPlus className="h-3.5 w-3.5" />
              Tambah deal
            </Button>
          </div>
        </form>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Saring sumber prospek Kanban"
          className="inline-flex flex-wrap rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)] p-0.5"
        >
          {SOURCE_FILTERS.map((item) => {
            const active = sourceFilter === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={active}
                onClick={() => setSourceFilter(item.key)}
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
        <p className="text-xs text-[var(--fk-text-secondary)]">
          Seret kartu antar kolom atau gunakan tombol Mundur / Maju.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-5">
        {DEAL_STAGE_ORDER.map((stage, stageIdx) => {
          const meta = DEAL_STAGE_META[stage];
          const stageDeals = visibleDeals.filter((d) => d.tahap === stage);
          const stageTotal = stageDeals.reduce((sum, d) => sum + d.nilaiRupiah, 0);
          const isDropZone = dropTarget === stage;
          return (
            <section
              key={stage}
              aria-label={`Tahap ${meta.label}`}
              onDragOver={(event) => {
                if (!canManage) return;
                event.preventDefault();
                if (dropTarget !== stage) setDropTarget(stage);
              }}
              onDragLeave={() => {
                if (dropTarget === stage) setDropTarget(null);
              }}
              onDrop={(event) => {
                if (!canManage) return;
                event.preventDefault();
                const droppedId = event.dataTransfer.getData("text/plain") || draggingId;
                setDropTarget(null);
                setDraggingId(null);
                if (droppedId) moveWithSettle(droppedId, stage);
              }}
              className={`flex flex-col rounded-[10px] border p-3 transition-[transform,border-color,background-color,box-shadow] duration-150 ${
                isDropZone
                  ? "fk-drop-zone-active"
                  : "border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)]"
              }`}
            >
              <div className="mb-3 flex items-center justify-between gap-2 border-b border-[var(--fk-border-default)] pb-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="truncate text-xs font-semibold text-[var(--fk-text-primary)]">
                      {meta.label}
                    </h3>
                    <span className="font-numeric rounded-[5px] bg-[var(--fk-bg-card)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--fk-text-secondary)]">
                      {stageDeals.length}
                    </span>
                  </div>
                  <p className="font-numeric mt-0.5 text-[11px] text-[var(--fk-text-secondary)]">
                    {formatRupiah(stageTotal)}
                  </p>
                </div>
                <Badge tone={meta.tone}>{meta.probabilitas}%</Badge>
              </div>

              <div className="flex-1 space-y-2.5">
                {stageDeals.length === 0 ? (
                  <p className="rounded-[8px] border border-dashed border-[var(--fk-border-strong)] p-3 text-center text-[11px] text-[var(--fk-text-secondary)]">
                    {isDropZone ? "Lepaskan di sini" : "Kosong"}
                  </p>
                ) : (
                  stageDeals.map((deal) => {
                    const prevStage = DEAL_STAGE_ORDER[stageIdx - 1];
                    const nextStage = DEAL_STAGE_ORDER[stageIdx + 1];
                    const src = SOURCE_META[deal.sumber ?? "manual"];
                    const isLifted = draggingId === deal.id;
                    const isSettling = justMovedId === deal.id;
                    const isDeleting = deletingIds.includes(deal.id);
                    return (
                      <CollapsibleRow
                        key={deal.id}
                        deleting={isDeleting}
                        onCollapsed={() => finishDeleteDeal(deal.id)}
                      >
                        <article
                          draggable={canManage}
                          onDragStart={(event) => {
                            setDraggingId(deal.id);
                            event.dataTransfer.setData("text/plain", deal.id);
                            event.dataTransfer.effectAllowed = "move";
                          }}
                          onDragEnd={() => {
                            setDraggingId(null);
                            setDropTarget(null);
                          }}
                          className={`rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-3 transition-[transform,opacity,box-shadow] duration-150 ${
                            canManage ? "cursor-grab active:cursor-grabbing" : ""
                          } ${isLifted ? "fk-drag-lifted" : ""} ${
                            isSettling ? "fk-drop-settle" : ""
                          }`}
                        >
                        <div className="mb-1.5 flex items-center justify-between gap-1">
                          <Badge tone={src.tone}>{src.label}</Badge>
                          {canManage ? (
                            <IconDragHandle className="h-3.5 w-3.5 text-[var(--fk-text-secondary)]" />
                          ) : null}
                        </div>
                        <p className="text-[13px] font-semibold leading-snug text-[var(--fk-text-primary)]">
                          {deal.judul}
                        </p>
                        <p className="mt-1 text-xs text-[var(--fk-text-secondary)]">
                          {deal.kontak}
                        </p>
                        <p className="font-numeric mt-1.5 text-sm font-medium text-[var(--fk-text-primary)]">
                          {formatRupiah(deal.nilaiRupiah)}
                        </p>
                        <p className="font-numeric mt-0.5 text-[11px] text-[var(--fk-text-secondary)]">
                          Target: {deal.targetTutup}
                        </p>

                        {canManage ? (
                          <div className="mt-2.5 flex flex-wrap items-center gap-1 border-t border-[var(--fk-border-default)] pt-2">
                            {prevStage ? (
                              <Button
                                variant="ghost"
                                className="min-h-[28px] px-2 py-0.5 text-[11px] sm:min-h-[26px]"
                                onClick={() => moveWithSettle(deal.id, prevStage)}
                              >
                                Mundur
                              </Button>
                            ) : null}
                            {nextStage ? (
                              <Button
                                variant="secondary"
                                className="min-h-[28px] px-2 py-0.5 text-[11px] sm:min-h-[26px]"
                                onClick={() => moveWithSettle(deal.id, nextStage)}
                              >
                                Maju
                              </Button>
                            ) : null}
                            {onOpenQuotation && stage === "penawaran" ? (
                              <Button
                                variant="ghost"
                                className="min-h-[28px] px-2 py-0.5 text-[11px] text-[var(--fk-blue-700)] sm:min-h-[26px]"
                                onClick={onOpenQuotation}
                              >
                                Penawaran
                              </Button>
                            ) : null}
                            <button
                              type="button"
                              aria-label={`Hapus deal ${deal.judul}`}
                              onClick={() => requestDeleteDeal(deal.id)}
                              className="fk-interactive fk-pressable ml-auto rounded-[6px] p-1 text-[var(--fk-text-secondary)] hover:bg-[var(--fk-red-50)] hover:text-[var(--fk-red-700)]"
                            >
                              <IconTrash className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : null}
                        </article>
                      </CollapsibleRow>
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
