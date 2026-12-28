"use client";

import { formatRupiah, MOCK_ERROR_SAMPLE } from "@/api/mock";
import type { FinanceNote } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { Badge, Button, Card, DataStateView, PageHeader, RoleNotice } from "@/komponen/ui";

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
    briefs,
    activeBriefIndex,
    evaluation,
    financeNote,
    updateFinanceNote,
    runCopilotPrompt,
    viewMode,
    setViewMode,
  } = useAppState();

  const currentBrief = briefs[activeBriefIndex] ?? briefs[0];
  const canEdit = activeRole === "finance" || activeRole === "owner";
  const statusMeta = REVIEW_STATUS_META[financeNote.statusTinjauan];

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Anggaran & Finance"
          description="Tinjau anggaran campaign, batas diskon perusahaan, omzet, dan kesiapan data unit economics."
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
        title="Anggaran & Finance"
        description="Modul ini merupakan usulan perluasan PRD (keputusan/2026-12-28-ruang-kerja-agentic.md). Angka acuan diambil dari contoh §8.3 tanpa mengarang biaya."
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

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Badge tone="neutral">Usulan PRD</Badge>
        <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
      </div>

      <RoleNotice
        activeRole={activeRole}
        allowedRoles={["finance", "owner"]}
        actionLabel="mengubah tinjauan Finance"
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4 sm:p-4">
          <p className="text-xs text-[var(--fk-text-secondary)]">Anggaran brief aktif</p>
          <p className="font-numeric mt-1 text-lg font-medium text-[var(--fk-text-primary)]">
            {formatRupiah(currentBrief.isi.anggaran_rupiah)}
          </p>
        </Card>
        <Card className="p-4 sm:p-4">
          <p className="text-xs text-[var(--fk-text-secondary)]">Harga normal / promo</p>
          <p className="font-numeric mt-1 text-base font-medium text-[var(--fk-text-primary)]">
            {formatRupiah(currentBrief.isi.harga_normal)} /{" "}
            {formatRupiah(currentBrief.hitungan.harga_promo)}
          </p>
        </Card>
        <Card className="p-4 sm:p-4">
          <p className="text-xs text-[var(--fk-text-secondary)]">Batas diskon perusahaan</p>
          <p className="font-numeric mt-1 text-lg font-medium text-[var(--fk-text-primary)]">
            {currentBrief.hitungan.batas_diskon_persen}%
          </p>
        </Card>
        <Card dark className="p-4 sm:p-4">
          <p className="text-xs text-[var(--fk-deep-ink-muted)]">Omzet Desember (§8.3)</p>
          <p className="font-numeric mt-1 text-lg font-medium text-white">
            {formatRupiah(evaluation.omzet)}
          </p>
        </Card>
      </div>

      <Card>
        <h2 className="text-lg font-bold text-[var(--fk-text-primary)]">
          Kanvas tinjauan anggaran &amp; unit economics
        </h2>
        <p className="mt-1 text-sm text-[var(--fk-text-secondary)]">
          Perhitungan margin kotor memerlukan biaya produksi asli dari perusahaan. Isi
          hanya angka yang benar atau biarkan kosong.
        </p>

        <div className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="finance-cogs"
              className="block text-sm font-semibold text-[var(--fk-text-primary)]"
            >
              Biaya produksi per unit
            </label>
            <input
              id="finance-cogs"
              type="text"
              value={financeNote.biayaProduksiPerUnit}
              disabled={!canEdit}
              onChange={(event) =>
                updateFinanceNote({ biayaProduksiPerUnit: event.target.value })
              }
              className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-[var(--fk-border-default)] bg-white px-3 text-sm text-[var(--fk-text-primary)] disabled:bg-[var(--fk-bg-secondary)]"
            />
          </div>

          <div>
            <label
              htmlFor="finance-note"
              className="block text-sm font-semibold text-[var(--fk-text-primary)]"
            >
              Catatan anggaran &amp; diskon
            </label>
            <textarea
              id="finance-note"
              rows={4}
              value={financeNote.catatanAnggaran}
              disabled={!canEdit}
              onChange={(event) =>
                updateFinanceNote({ catatanAnggaran: event.target.value })
              }
              className="mt-1.5 w-full rounded-[12px] border border-[var(--fk-border-default)] bg-white p-3 text-sm leading-relaxed text-[var(--fk-text-primary)] disabled:bg-[var(--fk-bg-secondary)]"
            />
          </div>

          <div>
            <p className="mb-2 text-sm font-semibold text-[var(--fk-text-primary)]">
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
    </>
  );
}
