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
import { Badge, Button, Card, DataStateView, PageHeader } from "@/komponen/ui";

export function EvaluasiView() {
  const {
    activeRole,
    links,
    addLink,
    evaluation,
    generateEvaluationSummary,
    viewMode,
    setViewMode,
  } = useAppState();
  const [kanalDraft, setKanalDraft] = useState("");
  const [feedback, setFeedback] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const isMarketing = activeRole === "marketing";
  const isOwner = activeRole === "owner";

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Tautan & evaluasi campaign"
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
      setFeedback({ tone: "err", text: res.error ?? "Gagal membuat tautan." });
      return;
    }
    setKanalDraft("");
    setFeedback({ tone: "ok", text: "Tautan campaign ditambahkan (simulasi lokal)." });
  }

  return (
    <>
      <PageHeader
        title="Tautan & evaluasi campaign"
        description="Evaluasi campaign Desember yang sudah selesai memakai contoh JSON Rancangan Teknis Bagian 8.3 (FR-12, FR-17, FR-20)."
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

      {feedback ? (
        <div
          role={feedback.tone === "err" ? "alert" : "status"}
          className={`mb-5 rounded-[12px] border px-4 py-3 text-sm ${
            feedback.tone === "err"
              ? "border-[#FECACA] bg-[var(--fk-red-50)] text-[var(--fk-red-700)]"
              : "border-[#BBF7D0] bg-[var(--fk-green-50)] text-[var(--fk-green-700)]"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <div className="space-y-6">
        <div className="grid gap-6 2xl:grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)]">
          <Card>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-[var(--fk-text-primary)]">
                  Target vs hasil campaign Desember
                </h2>
                <p className="font-numeric text-xs text-[var(--fk-text-secondary)]">
                  Campaign {evaluation.campaign_id} · Status: Selesai
                </p>
              </div>
              <Badge tone="neutral">Status dihitung kode</Badge>
            </div>

            <div className="space-y-5">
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
                  <div
                    key={item.tahap}
                    className="rounded-[12px] border border-[var(--fk-border-default)] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold tracking-[0.06em] text-[var(--fk-text-secondary)] uppercase">
                          {item.tahap}
                        </p>
                        <h3 className="font-sans text-base font-semibold text-[var(--fk-text-primary)]">
                          {info.judul}
                        </h3>
                      </div>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </div>

                    <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 text-sm">
                      <span className="font-numeric text-lg font-medium text-[var(--fk-text-primary)]">
                        {formatNumberId(item.hasil)} {info.satuan}
                      </span>
                      <span className="font-numeric text-xs text-[var(--fk-text-secondary)]">
                        Target: {formatNumberId(item.target)} {info.satuan}
                      </span>
                    </div>

                    <div
                      aria-hidden="true"
                      className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#E4E7EC]"
                    >
                      <div
                        className="h-full rounded-full"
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
              <p className="text-xs font-semibold tracking-[0.06em] text-[var(--fk-deep-ink-muted)] uppercase">
                Omzet campaign Desember
              </p>
              <p className="font-numeric mt-2 text-3xl font-medium text-white">
                {formatRupiah(evaluation.omzet)}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-[var(--fk-deep-ink-muted)]">
                Berasal dari order berkode promo pada contoh evaluasi Rancangan Teknis
                Bagian 8.3.
              </p>
            </Card>

            <Card>
              <h2 className="text-base font-semibold text-[var(--fk-text-primary)]">
                Penjelasan evaluasi
              </h2>
              {evaluation.penjelasan ? (
                <p className="mt-2 text-sm leading-relaxed text-[var(--fk-text-primary)]">
                  {evaluation.penjelasan}
                </p>
              ) : (
                <p className="mt-2 text-sm leading-relaxed text-[var(--fk-text-secondary)]">
                  Belum ada ringkasan. {isOwner ? "Klik Buat ringkasan AI di atas untuk melihat simulasi penjelasan." : "Ganti peran ke Owner untuk membuat ringkasan AI."}
                </p>
              )}
            </Card>
          </div>
        </div>

        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-[var(--fk-text-primary)]">
                Tautan campaign (MOFU)
              </h2>
              <p className="text-sm text-[var(--fk-text-secondary)]">
                Kunjungan dicatat di server lewat jalur /t/kode sebelum pengunjung diarahkan
                ke WhatsApp.
              </p>
            </div>
            <Badge tone="plan">{links.length} tautan</Badge>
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
              className="min-h-[44px] min-w-0 flex-1 rounded-[12px] border border-[var(--fk-border-default)] bg-white px-3 text-sm text-[var(--fk-text-primary)] disabled:bg-[var(--fk-bg-secondary)]"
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
