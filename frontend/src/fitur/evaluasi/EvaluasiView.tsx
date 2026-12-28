"use client";

import { useMemo, useState, type FormEvent } from "react";
import { buildFunnelComparisonData } from "@/api/dashboardMetrics";
import {
  EVALUATION_STAGE_LABELS,
  EVALUATION_STATUS_META,
  formatNumberId,
  formatRupiah,
  MOCK_ERROR_SAMPLE,
} from "@/api/mock";
import { useAppState } from "@/komponen/AppContext";
import { FunnelTargetBarChart } from "@/komponen/DashboardCharts";
import { Badge, Button, Card, DataStateView, PageHeader } from "@/komponen/ui";

export function EvaluasiView() {
  const {
    activeBusiness,
    activeRole,
    links,
    addLink,
    evaluation,
    generateEvaluationSummary,
    runCopilotPrompt,
    viewMode,
    setViewMode,
  } = useAppState();
  const [kanalDraft, setKanalDraft] = useState("");
  const [errorText, setErrorText] = useState<string | null>(null);

  const isMarketing = activeRole === "marketing";
  const isOwner = activeRole === "owner";

  const funnelData = useMemo(
    () => buildFunnelComparisonData(activeBusiness),
    [activeBusiness],
  );

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Tautan & Evaluasi"
          description="Pantau tautan per kanal serta bandingkan target dengan hasil setiap tahap."
        />
        <DataStateView
          mode={viewMode}
          title="tautan dan evaluasi"
          loadingLabel="evaluasi campaign Desember"
          emptyTitle="Belum ada hasil evaluasi"
          emptyDescription="Impor reach dan order berkode promo untuk melihat perbandingan target dengan hasil."
          emptyActionLabel="Kembali ke data contoh"
          onEmptyAction={() => setViewMode("normal")}
          errorCode={MOCK_ERROR_SAMPLE.error.kode}
          errorMessage={MOCK_ERROR_SAMPLE.error.pesan}
          onRetry={() => setViewMode("normal")}
        />
      </>
    );
  }

  function handleAddLink(event: FormEvent) {
    event.preventDefault();
    const res = addLink(kanalDraft, "whatsapp");
    if (!res.ok) {
      setErrorText(res.error ?? "Gagal membuat tautan.");
      return;
    }
    setErrorText(null);
    setKanalDraft("");
  }

  return (
    <>
      <PageHeader
        title="Tautan & Evaluasi"
        description="Perbandingan target dengan hasil campaign Desember serta daftar tautan pelacakan per kanal."
        actions={
          <Button
            variant="ai"
            disabled={!isOwner}
            onClick={generateEvaluationSummary}
          >
            Buat ringkasan AI
          </Button>
        }
      />

      {errorText ? (
        <div
          role="alert"
          className="mb-5 rounded-[8px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] px-4 py-2.5 text-[13px] text-[var(--fk-red-700)]"
        >
          {errorText}
        </div>
      ) : null}

      <div className="space-y-5">
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)]">
          <Card className="min-w-0">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--fk-border-default)] pb-3">
              <div>
                <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
                  Target vs hasil campaign Desember (%)
                </h2>
                <p className="font-numeric mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                  {evaluation.campaign_id} · Status: Selesai
                </p>
              </div>
            </div>

            <FunnelTargetBarChart data={funnelData} heightClass="h-[220px]" />

            <div className="mt-4 divide-y divide-[var(--fk-border-default)] border-t border-[var(--fk-border-default)]">
              {evaluation.tahap.map((item) => {
                const meta = EVALUATION_STATUS_META[item.status];
                const info = EVALUATION_STAGE_LABELS[item.ukuran];
                return (
                  <div
                    key={item.tahap}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13px]"
                  >
                    <div>
                      <span className="font-numeric mr-2 text-xs text-[var(--fk-text-secondary)]">
                        {item.tahap}
                      </span>
                      <span className="font-medium text-[var(--fk-text-primary)]">
                        {info.judul}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-numeric text-xs text-[var(--fk-text-secondary)]">
                        {formatNumberId(item.hasil)} / {formatNumberId(item.target)} {info.satuan}
                      </span>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <div className="space-y-4">
            <Card dark>
              <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
                Omzet campaign Desember
              </p>
              <p className="font-numeric mt-1.5 text-2xl font-medium text-[var(--fk-text-primary)]">
                {formatRupiah(evaluation.omzet)}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--fk-text-secondary)]">
                Dari order berkode promo pada laporan evaluasi Desember.
              </p>
            </Card>

            <Card flat>
              <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
                Ringkasan evaluasi
              </h2>
              {evaluation.penjelasan ? (
                <p className="mt-2 text-[13px] leading-relaxed text-[var(--fk-text-primary)]">
                  {evaluation.penjelasan}
                </p>
              ) : (
                <p className="mt-2 text-[13px] leading-relaxed text-[var(--fk-text-secondary)]">
                  {isOwner
                    ? "Klik Buat ringkasan AI di atas untuk menyusun penjelasan dari angka evaluasi."
                    : "Ganti peran ke Owner untuk membuat ringkasan AI."}
                </p>
              )}
            </Card>
          </div>
        </div>

        <Card>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
                Tautan campaign (MOFU)
              </h2>
              <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                Kunjungan dicatat lewat jalur /t/kode sebelum pengunjung diarahkan ke WhatsApp.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="font-numeric text-xs text-[var(--fk-text-secondary)]">
                {links.length} tautan
              </span>
              <Button
                variant="secondary"
                className="min-h-[34px] px-3 text-xs sm:min-h-[32px]"
                onClick={() =>
                  runCopilotPrompt(
                    "/evaluasi",
                    "Usulkan tautan kanal tambahan di MOFU",
                  )
                }
              >
                Usulkan tautan AI
              </Button>
            </div>
          </div>

          <div
            className="fk-table-region rounded-[8px] border border-[var(--fk-border-default)]"
            tabIndex={0}
            role="region"
            aria-labelledby="tautan-table-caption"
          >
            <table className="fk-table text-left text-[13px]">
              <caption id="tautan-table-caption" className="sr-only">
                Daftar tautan campaign per kanal
              </caption>
              <thead>
                <tr className="border-b border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] text-xs font-medium text-[var(--fk-text-secondary)]">
                  <th scope="col" className="px-4 py-2.5">
                    Kanal
                  </th>
                  <th scope="col" className="px-4 py-2.5">
                    Kode tautan
                  </th>
                  <th scope="col" className="px-4 py-2.5">
                    Tujuan
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right">
                    Kunjungan
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--fk-border-default)]">
                {links.map((link) => (
                  <tr key={link.id}>
                    <th
                      scope="row"
                      data-label="Kanal"
                      className="px-4 py-3 font-medium text-[var(--fk-text-primary)]"
                    >
                      {link.kanal}
                    </th>
                    <td
                      data-label="Kode tautan"
                      className="font-numeric px-4 py-3 text-[var(--fk-text-primary)]"
                    >
                      /t/{link.kode}
                    </td>
                    <td
                      data-label="Tujuan"
                      className="px-4 py-3 text-[var(--fk-text-secondary)]"
                    >
                      {link.tujuan === "whatsapp" ? "WhatsApp" : "Halaman promo"}
                    </td>
                    <td
                      data-label="Kunjungan"
                      className="font-numeric px-4 py-3 text-right text-[var(--fk-text-secondary)]"
                    >
                      {formatNumberId(link.kunjungan)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <form
            onSubmit={handleAddLink}
            className="mt-4 flex flex-col gap-2 border-t border-[var(--fk-border-default)] pt-4 sm:flex-row"
          >
            <label htmlFor="new-link-channel" className="sr-only">
              Nama kanal baru
            </label>
            <input
              id="new-link-channel"
              type="text"
              value={kanalDraft}
              onChange={(event) => setKanalDraft(event.target.value)}
              disabled={!isMarketing}
              placeholder="Contoh: YouTube Shorts"
              className="min-h-[40px] min-w-0 flex-1 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px] text-[var(--fk-text-primary)] disabled:bg-[var(--fk-bg-secondary)]"
            />
            <Button type="submit" variant="secondary" disabled={!isMarketing}>
              Buat tautan
            </Button>
          </form>
        </Card>
      </div>
    </>
  );
}
