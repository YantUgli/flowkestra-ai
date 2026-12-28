"use client";

import { useState, type FormEvent } from "react";
import {
  EVALUATION_STAGE_LABELS,
  EVALUATION_STATUS_META,
  formatNumberId,
  formatRupiah,
  MOCK_ERROR_SAMPLE,
} from "@/api/mock";
import { useAppState } from "@/komponen/AppContext";
import { IconSparkle } from "@/komponen/icons";
import { Badge, Button, Card, DataStateView, PageHeader } from "@/komponen/ui";

export function EvaluasiView() {
  const {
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
            <IconSparkle className="h-4 w-4" />
            <span>Buat ringkasan AI</span>
          </Button>
        }
      />

      {errorText ? (
        <div
          role="alert"
          className="mb-5 rounded-[12px] bg-[var(--fk-red-50)] px-4 py-3 text-sm text-[var(--fk-red-700)]"
        >
          {errorText}
        </div>
      ) : null}

      <div className="space-y-6">
        <div className="grid gap-6 2xl:grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)]">
          <Card>
            <div className="mb-4 border-b border-[var(--fk-border-default)] pb-4">
              <h2 className="text-lg font-bold text-[var(--fk-text-primary)]">
                Target vs hasil campaign Desember
              </h2>
              <p className="font-numeric mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                {evaluation.campaign_id} · Status: Selesai
              </p>
            </div>

            <div className="divide-y divide-[var(--fk-border-default)]">
              {evaluation.tahap.map((item) => {
                const meta = EVALUATION_STATUS_META[item.status];
                const info = EVALUATION_STAGE_LABELS[item.ukuran];
                const widthPercent =
                  item.hasil !== null && item.target > 0
                    ? Math.min(100, Math.round((item.hasil / item.target) * 100))
                    : 0;
                const barColor =
                  item.status === "tercapai"
                    ? "var(--fk-green-700)"
                    : item.status === "tidak_tercapai"
                      ? "var(--fk-red-600)"
                      : "var(--fk-blue-600)";

                return (
                  <div key={item.tahap} className="py-4 first:pt-1 last:pb-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold tracking-[0.05em] text-[var(--fk-text-secondary)] uppercase">
                          {item.tahap}
                        </p>
                        <h3 className="font-sans text-base font-semibold text-[var(--fk-text-primary)]">
                          {info.judul}
                        </h3>
                      </div>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-baseline justify-between gap-2 text-sm">
                      <span className="font-numeric text-lg font-medium text-[var(--fk-text-primary)]">
                        {formatNumberId(item.hasil)} {info.satuan}
                      </span>
                      <span className="font-numeric text-xs text-[var(--fk-text-secondary)]">
                        Target {formatNumberId(item.target)} {info.satuan}
                      </span>
                    </div>

                    <div
                      aria-hidden="true"
                      className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--fk-bg-subtle)]"
                    >
                      <div
                        className="h-full rounded-full transition-[width] duration-300 ease-out"
                        style={{ width: `${widthPercent}%`, backgroundColor: barColor }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <div className="space-y-6">
            <Card dark>
              <p className="text-xs font-semibold tracking-[0.06em] text-[var(--fk-text-secondary)] uppercase">
                Omzet campaign Desember
              </p>
              <p className="font-numeric mt-2 text-3xl font-medium text-[var(--fk-text-primary)]">
                {formatRupiah(evaluation.omzet)}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-[var(--fk-text-secondary)]">
                Dari order berkode promo pada laporan evaluasi Desember.
              </p>
            </Card>

            <Card flat>
              <h2 className="text-base font-bold text-[var(--fk-text-primary)]">
                Ringkasan evaluasi
              </h2>
              {evaluation.penjelasan ? (
                <p className="mt-2 text-sm leading-relaxed text-[var(--fk-text-primary)]">
                  {evaluation.penjelasan}
                </p>
              ) : (
                <p className="mt-2 text-sm leading-relaxed text-[var(--fk-text-secondary)]">
                  {isOwner
                    ? "Klik Buat ringkasan AI di atas untuk menyusun penjelasan dari angka evaluasi."
                    : "Ganti peran ke Owner untuk membuat ringkasan AI."}
                </p>
              )}
            </Card>
          </div>
        </div>

        <Card>
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-[var(--fk-text-primary)]">
                Tautan campaign (MOFU)
              </h2>
              <p className="mt-0.5 text-sm text-[var(--fk-text-secondary)]">
                Kunjungan dicatat lewat jalur /t/kode sebelum pengunjung diarahkan ke WhatsApp.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="font-numeric text-xs font-medium text-[var(--fk-text-secondary)]">
                {links.length} tautan
              </span>
              <Button
                variant="secondary"
                className="min-h-[36px] px-3 text-xs"
                onClick={() =>
                  runCopilotPrompt(
                    "/evaluasi",
                    "Usulkan tautan kanal tambahan di MOFU",
                  )
                }
              >
                <IconSparkle className="h-3.5 w-3.5 text-[var(--fk-purple-text)]" />
                <span>Usulkan tautan AI</span>
              </Button>
            </div>
          </div>

          <div
            className="fk-table-region"
            tabIndex={0}
            role="region"
            aria-labelledby="tautan-table-caption"
          >
            <table className="fk-table text-left text-sm">
              <caption id="tautan-table-caption" className="sr-only">
                Daftar tautan campaign per kanal
              </caption>
              <thead>
                <tr className="border-b border-[var(--fk-border-default)] text-xs font-semibold text-[var(--fk-text-secondary)]">
                  <th scope="col" className="py-3 pr-4">
                    Kanal
                  </th>
                  <th scope="col" className="py-3 pr-4">
                    Kode tautan
                  </th>
                  <th scope="col" className="py-3 pr-4">
                    Tujuan
                  </th>
                  <th scope="col" className="py-3 text-right">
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
                      className="py-3 pr-4 font-semibold text-[var(--fk-text-primary)]"
                    >
                      {link.kanal}
                    </th>
                    <td
                      data-label="Kode tautan"
                      className="font-numeric py-3 pr-4 text-[var(--fk-text-primary)]"
                    >
                      /t/{link.kode}
                    </td>
                    <td data-label="Tujuan" className="py-3 pr-4 text-[var(--fk-text-secondary)]">
                      {link.tujuan === "whatsapp" ? "WhatsApp" : "Halaman promo"}
                    </td>
                    <td
                      data-label="Kunjungan"
                      className="font-numeric py-3 text-right text-[var(--fk-text-secondary)]"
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
            className="mt-5 flex flex-col gap-2 border-t border-[var(--fk-border-default)] pt-4 sm:flex-row"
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
              className="min-h-[44px] min-w-0 flex-1 rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-sm text-[var(--fk-text-primary)] disabled:bg-[var(--fk-bg-secondary)]"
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
