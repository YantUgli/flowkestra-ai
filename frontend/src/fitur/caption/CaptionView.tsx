"use client";

import { useState, type FormEvent } from "react";
import { ASSET_STATUS_META, MOCK_ERROR_SAMPLE } from "@/api/mock";
import type { AssetItem } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { IconSparkle } from "@/komponen/icons";
import { Badge, Button, Card, DataStateView, PageHeader, RoleNotice } from "@/komponen/ui";

function CaptionEditorForm({
  captionAsset,
  isMarketing,
  onCheck,
  onApprove,
  onMarkUsed,
}: {
  captionAsset: AssetItem;
  isMarketing: boolean;
  onCheck: (isi: string, diskon: number) => { ok: boolean; error?: string };
  onApprove: () => void;
  onMarkUsed: () => void;
}) {
  const [textDraft, setTextDraft] = useState(captionAsset.isi);
  const [discountDraft, setDiscountDraft] = useState(String(captionAsset.diskon_persen));

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    onCheck(textDraft, Number(discountDraft));
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="caption-text"
          className="block text-sm font-semibold text-[var(--fk-text-primary)]"
        >
          Teks caption
        </label>
        <textarea
          id="caption-text"
          rows={4}
          value={textDraft}
          onChange={(event) => setTextDraft(event.target.value)}
          disabled={!isMarketing}
          className="mt-1.5 w-full rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3.5 text-sm leading-relaxed text-[var(--fk-text-primary)] focus:bg-[var(--fk-bg-card)] disabled:opacity-70"
        />
      </div>

      <div>
        <label
          htmlFor="caption-discount"
          className="block text-sm font-semibold text-[var(--fk-text-primary)]"
        >
          Diskon yang ditulis di caption (%)
        </label>
        <input
          id="caption-discount"
          type="number"
          min={0}
          max={100}
          step={1}
          value={discountDraft}
          onChange={(event) => setDiscountDraft(event.target.value)}
          disabled={!isMarketing}
          className="font-numeric mt-1.5 min-h-[44px] w-full max-w-[160px] rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-sm text-[var(--fk-text-primary)] disabled:bg-[var(--fk-bg-secondary)]"
        />
      </div>

      <div className="flex flex-wrap gap-2.5 pt-1">
        <Button type="submit" variant="secondary" disabled={!isMarketing}>
          Simpan dan periksa ulang
        </Button>
        <Button
          variant="primary"
          disabled={
            !isMarketing ||
            captionAsset.status === "ditahan" ||
            captionAsset.status === "dipakai"
          }
          onClick={onApprove}
        >
          Setujui caption
        </Button>
        <Button
          variant="secondary"
          disabled={!isMarketing || captionAsset.status !== "disetujui"}
          onClick={onMarkUsed}
        >
          Tandai sudah diunggah
        </Button>
      </div>
    </form>
  );
}

const CAPTION_STEPS = [
  { code: "ditahan", label: "Ditahan", desc: "Melanggar minimal satu aturan brief." },
  {
    code: "lolos",
    label: "Lolos pemeriksaan",
    desc: "Sesuai brief, menunggu persetujuan Marketing.",
  },
  {
    code: "disetujui",
    label: "Disetujui",
    desc: "Siap diunggah manual ke media sosial.",
  },
  {
    code: "dipakai",
    label: "Sudah dipakai",
    desc: "Sudah dicatat diunggah oleh tim.",
  },
] as const;

export function CaptionView() {
  const {
    activeRole,
    captionAsset,
    updateCaption,
    advanceCaptionStatus,
    runCopilotPrompt,
    viewMode,
    setViewMode,
  } = useAppState();
  const [errorText, setErrorText] = useState<string | null>(null);

  const isMarketing = activeRole === "marketing";
  const statusMeta = ASSET_STATUS_META[captionAsset.status];

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Caption konten (TOFU)"
          description="Caption diperiksa terhadap brief sebelum dapat disetujui dan diunggah manual."
        />
        <DataStateView
          mode={viewMode}
          title="caption konten"
          loadingLabel="caption dan hasil pemeriksaan"
          emptyTitle="Belum ada caption yang dibuat"
          emptyDescription="Tim Marketing dapat menyusun caption setelah brief berstatus disetujui."
          emptyActionLabel="Kembali ke data contoh"
          onEmptyAction={() => setViewMode("normal")}
          errorCode={MOCK_ERROR_SAMPLE.error.kode}
          errorMessage={MOCK_ERROR_SAMPLE.error.pesan}
          onRetry={() => setViewMode("normal")}
        />
      </>
    );
  }

  function handleCheck(isi: string, parsedDiscount: number) {
    if (!Number.isFinite(parsedDiscount) || parsedDiscount < 0 || parsedDiscount > 100) {
      setErrorText("Masukkan angka diskon antara 0 sampai 100.");
      return { ok: false, error: "Diskon tidak valid." };
    }
    setErrorText(null);
    updateCaption(isi, parsedDiscount);
    return { ok: true };
  }

  function handleApprove() {
    const res = advanceCaptionStatus("disetujui");
    setErrorText(res.ok ? null : (res.error ?? "Caption belum dapat disetujui."));
  }

  function handleMarkUsed() {
    const res = advanceCaptionStatus("dipakai");
    setErrorText(res.ok ? null : (res.error ?? "Caption belum dapat ditandai dipakai."));
  }

  return (
    <>
      <PageHeader
        title="Caption konten (TOFU)"
        description="Aset yang melanggar diskon, harga, kode promo, tanggal, atau kata terlarang ditahan sampai diperbaiki."
        actions={
          <Button
            variant="ai"
            onClick={() =>
              runCopilotPrompt(
                "/caption",
                "Perbaiki draf caption agar sesuai diskon campaign 10%",
              )
            }
          >
            <IconSparkle className="h-4 w-4" />
            <span>Perbaiki pakai AI</span>
          </Button>
        }
      />

      <RoleNotice
        activeRole={activeRole}
        allowedRoles={["marketing"]}
        actionLabel="mengubah atau menyetujui caption"
      />

      {errorText ? (
        <div
          role="alert"
          className="mb-5 rounded-[12px] bg-[var(--fk-red-50)] px-4 py-3 text-sm text-[var(--fk-red-700)]"
        >
          {errorText}
        </div>
      ) : null}

      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1.25fr)_minmax(0,0.8fr)]">
        <Card>
          <div className="mb-5 flex flex-wrap items-start justify-between gap-2 border-b border-[var(--fk-border-default)] pb-4">
            <div>
              <h2 className="text-lg font-bold text-[var(--fk-text-primary)]">
                Caption Serum Januari
              </h2>
              <p className="font-numeric mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                {captionAsset.id} · Acuan brief v{captionAsset.brief_versi}
              </p>
            </div>
            <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
          </div>

          {captionAsset.pelanggaran.length > 0 ? (
            <div
              role="alert"
              className="mb-5 flex flex-col gap-3 rounded-[12px] bg-[var(--fk-red-50)] p-4 text-sm text-[var(--fk-red-700)] sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="font-semibold">Alasan caption ditahan</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-5">
                  {captionAsset.pelanggaran.map((violation) => (
                    <li key={violation.aturan}>
                      <span className="font-numeric font-medium">{violation.aturan}</span>:{" "}
                      {violation.pesan}
                    </li>
                  ))}
                </ul>
              </div>
              <Button
                variant="ai"
                className="min-h-[38px] shrink-0 px-3 text-xs"
                onClick={() =>
                  runCopilotPrompt(
                    "/caption",
                    "Perbaiki draf caption agar sesuai diskon campaign 10%",
                  )
                }
              >
                <IconSparkle className="h-3.5 w-3.5" />
                <span>Perbaiki ke 10% (AI)</span>
              </Button>
            </div>
          ) : null}

          <CaptionEditorForm
            key={`${captionAsset.isi}|${captionAsset.diskon_persen}`}
            captionAsset={captionAsset}
            isMarketing={isMarketing}
            onCheck={handleCheck}
            onApprove={handleApprove}
            onMarkUsed={handleMarkUsed}
          />
        </Card>

        <Card flat>
          <h2 className="text-base font-bold text-[var(--fk-text-primary)]">
            Alur status aset
          </h2>
          <p className="mt-1 text-sm text-[var(--fk-text-secondary)]">
            Sesuaikan diskon ke 10% atau minta Asisten AI memperbaikinya di panel kanan.
          </p>
          <ol className="mt-4 divide-y divide-[var(--fk-border-default)] text-sm">
            {CAPTION_STEPS.map((step, index) => {
              const current = captionAsset.status === step.code;
              return (
                <li
                  key={step.code}
                  className={`flex gap-3 py-3 first:pt-1 last:pb-1 ${
                    current ? "text-[var(--fk-text-primary)]" : "text-[var(--fk-text-secondary)]"
                  }`}
                >
                  <span
                    className={`font-numeric mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                      current
                        ? "bg-[var(--fk-blue-600)] text-white"
                        : "bg-[var(--fk-bg-subtle)] text-[var(--fk-text-secondary)]"
                    }`}
                  >
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={`font-semibold ${
                        current ? "text-[var(--fk-blue-700)]" : "text-[var(--fk-text-primary)]"
                      }`}
                    >
                      {step.label}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">{step.desc}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </Card>
      </div>
    </>
  );
}
