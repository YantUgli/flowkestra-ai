"use client";

import { useState, type FormEvent } from "react";
import { ASSET_STATUS_META, MOCK_ERROR_SAMPLE } from "@/api/mock";
import type { AssetItem } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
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
          className="mt-1.5 w-full rounded-[12px] border border-[var(--fk-border-default)] bg-white p-3 text-sm text-[var(--fk-text-primary)] disabled:bg-[var(--fk-bg-secondary)]"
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
          value={discountDraft}
          onChange={(event) => setDiscountDraft(event.target.value)}
          disabled={!isMarketing}
          className="font-numeric mt-1.5 min-h-[44px] w-full max-w-[160px] rounded-[12px] border border-[var(--fk-border-default)] bg-white px-3 text-sm text-[var(--fk-text-primary)] disabled:bg-[var(--fk-bg-secondary)]"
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

export function CaptionView() {
  const {
    activeRole,
    captionAsset,
    updateCaption,
    advanceCaptionStatus,
    viewMode,
    setViewMode,
  } = useAppState();
  const [feedback, setFeedback] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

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
      setFeedback({ tone: "err", text: "Masukkan angka diskon antara 0 sampai 100." });
      return { ok: false, error: "Diskon tidak valid." };
    }
    updateCaption(isi, parsedDiscount);
    setFeedback({
      tone: "ok",
      text: "Pemeriksaan simulasi dijalankan. Pada versi tersambung API, pemeriksaan selalu dilakukan di backend.",
    });
    return { ok: true };
  }

  function handleApprove() {
    const res = advanceCaptionStatus("disetujui");
    if (!res.ok) {
      setFeedback({ tone: "err", text: res.error ?? "Caption belum dapat disetujui." });
      return;
    }
    setFeedback({ tone: "ok", text: "Caption disetujui dan siap diunggah manual." });
  }

  function handleMarkUsed() {
    const res = advanceCaptionStatus("dipakai");
    if (!res.ok) {
      setFeedback({ tone: "err", text: res.error ?? "Caption belum dapat ditandai dipakai." });
      return;
    }
    setFeedback({ tone: "ok", text: "Caption ditandai sudah diunggah manual." });
  }

  return (
    <>
      <PageHeader
        title="Caption konten (TOFU)"
        description="Aset yang melanggar aturan diskon, harga, kode promo, tanggal, atau kata terlarang ditahan sampai diperbaiki (FR-11, FR-15)."
      />

      <RoleNotice
        activeRole={activeRole}
        allowedRoles={["marketing"]}
        actionLabel="mengubah atau menyetujui caption"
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

      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)]">
        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-[var(--fk-text-primary)]">
                Caption Serum Januari
              </h2>
              <p className="font-numeric text-xs text-[var(--fk-text-secondary)]">
                ID {captionAsset.id} · Acuan brief versi {captionAsset.brief_versi}
              </p>
            </div>
            <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
          </div>

          {captionAsset.pelanggaran.length > 0 ? (
            <div
              role="alert"
              className="mb-5 rounded-[12px] border border-[#FECACA] bg-[var(--fk-red-50)] p-4 text-sm text-[var(--fk-red-700)]"
            >
              <p className="font-semibold">Alasan caption ditahan:</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                {captionAsset.pelanggaran.map((violation) => (
                  <li key={violation.aturan}>
                    <span className="font-numeric font-medium">{violation.aturan}</span>:{" "}
                    {violation.pesan}
                  </li>
                ))}
              </ul>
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

        <Card>
          <h2 className="text-base font-semibold text-[var(--fk-text-primary)]">
            Alur status aset
          </h2>
          <p className="mt-1 text-sm text-[var(--fk-text-secondary)]">
            Ubah teks ke 10% atau minta Asisten AI di panel kanan memperbaikinya untuk
            melihat status berpindah dari ditahan ke lolos pemeriksaan.
          </p>
          <ol className="mt-4 space-y-2.5 text-sm">
            {[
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
            ].map((step) => {
              const current = captionAsset.status === step.code;
              return (
                <li
                  key={step.code}
                  className={`rounded-[12px] border p-3 ${
                    current
                      ? "border-[var(--fk-blue-600)] bg-[var(--fk-blue-50)]"
                      : "border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)]"
                  }`}
                >
                  <p className="font-semibold text-[var(--fk-text-primary)]">{step.label}</p>
                  <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">{step.desc}</p>
                </li>
              );
            })}
          </ol>
        </Card>
      </div>
    </>
  );
}
