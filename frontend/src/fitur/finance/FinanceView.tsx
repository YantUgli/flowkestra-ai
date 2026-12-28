"use client";

import { useMemo, useState } from "react";
import { calculateTaxEstimate } from "@/api/growthWorkbench";
import { formatRupiah, MOCK_ERROR_SAMPLE } from "@/api/mock";
import type { FinanceNote } from "@/api/types";
import {
  calculateUnitEconomics,
  parseNumericRupiah,
} from "@/api/workspaceHelpers";
import { useAppState } from "@/komponen/AppContext";
import {
  FinanceUnitBarChart,
  type FinanceUnitPoint,
} from "@/komponen/DashboardCharts";
import {
  Badge,
  Button,
  Card,
  DataStateView,
  PageHeader,
  RoleNotice,
  WorkspaceTabs,
} from "@/komponen/ui";
import { FinanceCashflowPanel } from "./FinanceCashflowPanel";
import { FinanceInvoicesPanel } from "./FinanceInvoicesPanel";

const REVIEW_STATUS_META: Record<
  FinanceNote["statusTinjauan"],
  { label: string; tone: "neutral" | "growth" | "alert" }
> = {
  menunggu: { label: "Menunggu tinjauan", tone: "neutral" },
  sesuai_batas: { label: "Sesuai batas anggaran", tone: "growth" },
  perlu_penyesuaian: { label: "Perlu penyesuaian", tone: "alert" },
};

export function FinanceView() {
  const {
    activeRole,
    setActiveRole,
    modelBisnis,
    briefs,
    activeBriefIndex,
    evaluation,
    financeNote,
    updateFinanceNote,
    invoices,
    runCopilotPrompt,
    viewMode,
    setViewMode,
  } = useAppState();
  const [adminFeeDraft, setAdminFeeDraft] = useState("5000");
  const [activeTab, setActiveTab] = useState<"economics" | "invoices" | "cashflow">("economics");
  const overdueCount = invoices.filter((i) => i.status === "jatuh_tempo").length;
  const taxEstimate = useMemo(
    () => calculateTaxEstimate(evaluation.omzet, modelBisnis),
    [evaluation.omzet, modelBisnis],
  );

  const currentBrief = briefs[activeBriefIndex] ?? briefs[0];
  const canEdit = activeRole === "finance" || activeRole === "owner";
  const statusMeta = REVIEW_STATUS_META[financeNote.statusTinjauan];

  const cogsNumeric = useMemo(
    () => parseNumericRupiah(financeNote.biayaProduksiPerUnit),
    [financeNote.biayaProduksiPerUnit],
  );
  const adminNumeric = useMemo(
    () => parseNumericRupiah(adminFeeDraft) ?? 0,
    [adminFeeDraft],
  );

  const unitEcon = useMemo(
    () =>
      calculateUnitEconomics({
        hargaNormal: currentBrief.isi.harga_normal ?? 0,
        diskonPersen: currentBrief.isi.diskon_persen ?? 0,
        cogsRupiah: cogsNumeric,
        biayaAdminRupiah: adminNumeric,
        anggaranRupiah: currentBrief.isi.anggaran_rupiah ?? 0,
        targetOrder: currentBrief.isi.target_order ?? 0,
      }),
    [adminNumeric, cogsNumeric, currentBrief],
  );

  const chartData = useMemo<FinanceUnitPoint[]>(() => {
    if (unitEcon.totalBiayaPerUnit === null || unitEcon.marginPerUnit === null) {
      return [];
    }
    return [
      { label: "Harga promo", nilai: unitEcon.hargaPromo, warna: "promo" },
      { label: "Total biaya", nilai: unitEcon.totalBiayaPerUnit, warna: "biaya" },
      {
        label: unitEcon.marginPerUnit >= 0 ? "Margin/unit" : "Rugi/unit",
        nilai: unitEcon.marginPerUnit,
        warna: unitEcon.marginPerUnit >= 0 ? "margin" : "rugi",
      },
    ];
  }, [unitEcon]);

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Anggaran & Finance"
          description="Tinjau anggaran campaign, batas diskon perusahaan, omzet, dan kalkulator unit economics."
        />
        <DataStateView
          mode={viewMode}
          title="ruang Finance"
          loadingLabel="catatan anggaran dan unit economics"
          emptyTitle="Belum ada catatan Finance"
          emptyDescription="Tim Finance dapat mengisi biaya produksi per unit dan tinjauan anggaran campaign."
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
        title="Finance & Arus Kas"
        description="Kalkulator margin & titik impas, manajemen tagihan/piutang (AR), serta pencatatan arus kas masuk dan keluar."
        actions={
          <Button
            variant="ai"
            onClick={() =>
              runCopilotPrompt(
                "/finance",
                "Susun catatan tinjauan anggaran dan batas diskon di kanvas Finance",
              )
            }
          >
            Susun catatan dengan AI
          </Button>
        }
      />

      <RoleNotice
        activeRole={activeRole}
        allowedRoles={["finance", "owner"]}
        actionLabel="mengubah tinjauan Finance, tagihan, atau arus kas"
        onSwitchRole={setActiveRole}
      />

      <WorkspaceTabs
        idPrefix="finance"
        label="Modul Tim Finance"
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { key: "economics", label: "Unit Economics" },
          { key: "invoices", label: "Tagihan & Piutang", count: overdueCount || undefined },
          { key: "cashflow", label: "Arus Kas & Pengeluaran" },
        ]}
      />

      {activeTab === "invoices" ? (
        <div role="tabpanel" aria-labelledby="finance-tab-invoices">
          <FinanceInvoicesPanel />
        </div>
      ) : activeTab === "cashflow" ? (
        <div role="tabpanel" aria-labelledby="finance-tab-cashflow">
          <FinanceCashflowPanel />
        </div>
      ) : (
        <>

      <div className="mb-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_240px]">
        <Card flat className="flex items-center p-0 sm:p-0">
          <div className="grid w-full grid-cols-1 divide-y divide-[var(--fk-border-default)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="px-5 py-4">
              <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                Anggaran brief aktif
              </p>
              <p className="font-numeric mt-1 text-lg font-medium text-[var(--fk-text-primary)]">
                {formatRupiah(currentBrief.isi.anggaran_rupiah)}
              </p>
            </div>
            <div className="px-5 py-4">
              <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                Normal / promo ({currentBrief.isi.diskon_persen}%)
              </p>
              <p className="font-numeric mt-1 text-base font-medium text-[var(--fk-text-primary)]">
                {formatRupiah(currentBrief.isi.harga_normal)} /{" "}
                {formatRupiah(unitEcon.hargaPromo)}
              </p>
            </div>
            <div className="px-5 py-4">
              <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                Batas diskon profil
              </p>
              <p className="font-numeric mt-1 text-lg font-medium text-[var(--fk-text-primary)]">
                {currentBrief.hitungan.batas_diskon_persen}%
              </p>
            </div>
          </div>
        </Card>

        <Card dark className="flex flex-col justify-center p-5 sm:p-5">
          <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
            Omzet Desember
          </p>
          <p className="font-numeric mt-1 text-xl font-medium text-[var(--fk-text-primary)]">
            {formatRupiah(evaluation.omzet)}
          </p>
        </Card>
      </div>

      <div className="grid gap-5 2xl:grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)]">
        <Card>
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2 border-b border-[var(--fk-border-default)] pb-3.5">
            <div>
              <h2 className="text-base font-semibold text-[var(--fk-text-primary)]">
                Kalkulator Unit Economics
              </h2>
              <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                Margin kotor hanya dihitung setelah biaya produksi asli diisi (tidak dikarang).
              </p>
            </div>
            <Badge tone={unitEcon.marginPerUnit === null ? "neutral" : unitEcon.marginPerUnit >= 0 ? "growth" : "alert"}>
              {unitEcon.marginPerUnit === null
                ? "Menunggu HPP"
                : unitEcon.marginPerUnit >= 0
                  ? "Margin positif"
                  : "Margin negatif"}
            </Badge>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="finance-cogs"
                className="block text-[13px] font-semibold text-[var(--fk-text-primary)]"
              >
                Biaya produksi / unit (Rp)
              </label>
              <input
                id="finance-cogs"
                type="text"
                inputMode="numeric"
                value={financeNote.biayaProduksiPerUnit}
                disabled={!canEdit}
                placeholder="Contoh: 45000"
                onChange={(event) =>
                  updateFinanceNote({ biayaProduksiPerUnit: event.target.value })
                }
                className="font-numeric mt-1.5 min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px] text-[var(--fk-text-primary)] disabled:bg-[var(--fk-bg-secondary)]"
              />
            </div>

            <div>
              <label
                htmlFor="finance-admin"
                className="block text-[13px] font-semibold text-[var(--fk-text-primary)]"
              >
                Biaya kirim / admin per order (Rp)
              </label>
              <input
                id="finance-admin"
                type="number"
                min={0}
                step={500}
                value={adminFeeDraft}
                disabled={!canEdit}
                onChange={(event) => setAdminFeeDraft(event.target.value)}
                className="font-numeric mt-1.5 min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px] text-[var(--fk-text-primary)] disabled:bg-[var(--fk-bg-secondary)]"
              />
            </div>
          </div>

          {unitEcon.marginPerUnit === null ? (
            <div className="mt-4 rounded-[8px] border border-dashed border-[var(--fk-border-strong)] bg-[var(--fk-bg-secondary)] p-4 text-[13px] text-[var(--fk-text-secondary)]">
              Masukkan angka biaya produksi (HPP) per unit di kolom atas, misalnya{" "}
              <span className="font-numeric font-medium text-[var(--fk-text-primary)]">
                45000
              </span>
              , untuk melihat perhitungan margin kotor, titik impas order, proyeksi laba bersih,
              serta grafik perbandingan unit economics.
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-4">
                <div className="rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3.5">
                  <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                    Margin kotor / unit
                  </p>
                  <p
                    className={`font-numeric mt-1 whitespace-nowrap text-lg font-medium ${
                      unitEcon.marginPerUnit >= 0
                        ? "text-[var(--fk-green-text)]"
                        : "text-[var(--fk-red-700)]"
                    }`}
                  >
                    {formatRupiah(unitEcon.marginPerUnit)}
                  </p>
                  <p className="font-numeric mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                    {unitEcon.marginPersen ?? 0}% dari harga promo
                  </p>
                </div>

                <div className="rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3.5">
                  <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                    Titik impas (BEP)
                  </p>
                  <p className="font-numeric mt-1 whitespace-nowrap text-lg font-medium text-[var(--fk-text-primary)]">
                    {unitEcon.breakEvenOrder !== null
                      ? `${unitEcon.breakEvenOrder} order`
                      : "Isi anggaran"}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                    Untuk tutup anggaran
                  </p>
                </div>

                <div className="rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3.5">
                  <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                    Proyeksi laba bersih
                  </p>
                  <p
                    className={`font-numeric mt-1 whitespace-nowrap text-lg font-medium ${
                      (unitEcon.projectedNetProfit ?? 0) >= 0
                        ? "text-[var(--fk-text-primary)]"
                        : "text-[var(--fk-red-700)]"
                    }`}
                  >
                    {unitEcon.projectedNetProfit !== null
                      ? formatRupiah(unitEcon.projectedNetProfit)
                      : "-"}
                  </p>
                  <p className="font-numeric mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                    Target {currentBrief.isi.target_order ?? 0} order
                  </p>
                </div>

                <div className="rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3.5">
                  <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                    Batas diskon aman
                  </p>
                  <p className="font-numeric mt-1 whitespace-nowrap text-lg font-medium text-[var(--fk-text-primary)]">
                    {unitEcon.safeMaxDiscountPercent ?? 0}%
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                    Agar margin tidak minus
                  </p>
                </div>
              </div>

              <div className="border-t border-[var(--fk-border-default)] pt-4">
                <p className="mb-2 text-xs font-semibold text-[var(--fk-text-primary)]">
                  Perbandingan harga promo vs biaya per unit (Rp)
                </p>
                <FinanceUnitBarChart data={chartData} heightClass="h-[220px]" />
              </div>
            </div>
          )}
        </Card>

        <Card>
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2 border-b border-[var(--fk-border-default)] pb-3.5">
            <div>
              <h2 className="text-base font-semibold text-[var(--fk-text-primary)]">
                Catatan &amp; keputusan Finance
              </h2>
              <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                Rangkuman kesesuaian anggaran untuk ditinjau Owner.
              </p>
            </div>
            <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
          </div>

          <div className="space-y-4">
            <div>
              <label
                htmlFor="finance-note"
                className="block text-[13px] font-semibold text-[var(--fk-text-primary)]"
              >
                Catatan anggaran &amp; diskon
              </label>
              <textarea
                id="finance-note"
                rows={6}
                value={financeNote.catatanAnggaran}
                disabled={!canEdit}
                onChange={(event) =>
                  updateFinanceNote({ catatanAnggaran: event.target.value })
                }
                className="mt-1.5 w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3 text-[13px] leading-relaxed text-[var(--fk-text-primary)] focus:bg-[var(--fk-bg-card)] disabled:opacity-70"
              />
            </div>

            <div>
              <p className="mb-2 text-[13px] font-semibold text-[var(--fk-text-primary)]">
                Status tinjauan Finance
              </p>
              <div className="flex flex-wrap gap-2">
                {(["menunggu", "sesuai_batas", "perlu_penyesuaian"] as const).map((status) => {
                  const active = financeNote.statusTinjauan === status;
                  return (
                    <Button
                      key={status}
                      variant={active ? "primary" : "secondary"}
                      disabled={!canEdit}
                      aria-pressed={active}
                      onClick={() => updateFinanceNote({ statusTinjauan: status })}
                    >
                      {REVIEW_STATUS_META[status].label}
                    </Button>
                  );
                })}
              </div>
            </div>
          </div>
        </Card>
      </div>

      <Card flat className="mt-5">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
              Simulasi Estimasi Pajak (UMKM 0,5% vs PKP 11%)
            </h2>
            <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
              {taxEstimate.rekomendasi}
            </p>
          </div>
          <span className="font-numeric text-xs text-[var(--fk-text-secondary)]">
            Basis omzet: {formatRupiah(taxEstimate.omzetRupiah)}
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-3.5">
            <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
              PPh Final UMKM (0,5%)
            </p>
            <p className="font-numeric mt-1 text-lg font-medium text-[var(--fk-text-primary)]">
              {formatRupiah(taxEstimate.pphFinalUmkm)}
            </p>
          </div>
          <div className="rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-3.5">
            <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
              Estimasi PPN PKP (11%)
            </p>
            <p className="font-numeric mt-1 text-lg font-medium text-[var(--fk-text-primary)]">
              {formatRupiah(taxEstimate.ppnPkp)}
            </p>
          </div>
        </div>
      </Card>
        </>
      )}
    </>
  );
}
