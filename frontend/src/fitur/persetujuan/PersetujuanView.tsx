"use client";

import { useState } from "react";
import {
  BRIEF_STATUS_META,
  formatNumberId,
  formatRupiah,
  MOCK_ERROR_SAMPLE,
} from "@/api/mock";
import { useAppState } from "@/komponen/AppContext";
import { Badge, Button, Card, DataStateView, PageHeader, RoleNotice } from "@/komponen/ui";

export function PersetujuanView() {
  const {
    activeRole,
    briefs,
    activeBriefIndex,
    setActiveBriefIndex,
    decideBrief,
    createNewBriefVersion,
    viewMode,
    setViewMode,
  } = useAppState();
  const [note, setNote] = useState("");
  const [feedback, setFeedback] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const brief = briefs[activeBriefIndex] ?? briefs[0];
  const isOwner = activeRole === "owner";
  const isKreatif = activeRole === "kreatif";
  const statusMeta = BRIEF_STATUS_META[brief.status];

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Persetujuan brief"
          description="Owner memeriksa target, diskon, dan periode campaign sebelum menyetujui brief."
        />
        <DataStateView
          mode={viewMode}
          title="data persetujuan"
          loadingLabel="versi brief"
          emptyTitle="Belum ada brief yang menunggu keputusan"
          emptyDescription="Brief muncul di sini setelah Tim Kreatif melengkapi seluruh bagian wajib dan mengajukannya."
          emptyActionLabel="Kembali ke data contoh"
          onEmptyAction={() => setViewMode("normal")}
          errorCode={MOCK_ERROR_SAMPLE.error.kode}
          errorMessage={MOCK_ERROR_SAMPLE.error.pesan}
          onRetry={() => setViewMode("normal")}
        />
      </>
    );
  }

  function handleDecision(decision: "setujui" | "revisi" | "tolak") {
    const res = decideBrief(decision, note);
    if (!res.ok) {
      setFeedback({ tone: "err", text: res.error ?? "Keputusan gagal diproses." });
      return;
    }
    setNote("");
    const text =
      decision === "setujui"
        ? `Brief versi ${brief.versi} disetujui (simulasi lokal).`
        : decision === "revisi"
          ? `Permintaan revisi dikirim untuk versi ${brief.versi} (simulasi lokal).`
          : `Brief versi ${brief.versi} ditolak (simulasi lokal).`;
    setFeedback({ tone: "ok", text });
  }

  function handleNewVersion() {
    const res = createNewBriefVersion();
    if (!res.ok) {
      setFeedback({ tone: "err", text: res.error ?? "Tidak dapat membuat versi baru." });
      return;
    }
    setFeedback({ tone: "ok", text: "Versi brief baru dibuat sebagai draf." });
  }

  return (
    <>
      <PageHeader
        title="Persetujuan brief"
        description="Perubahan pada brief yang sudah disetujui selalu menjadi versi baru dan wajib disetujui ulang (FR-06, FR-07)."
        actions={
          <Button
            variant="secondary"
            disabled={!isKreatif}
            onClick={handleNewVersion}
          >
            Buat versi baru
          </Button>
        }
      />

      <RoleNotice
        activeRole={activeRole}
        allowedRoles={["owner"]}
        actionLabel="menyetujui, meminta revisi, atau menolak brief"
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

      <div className="mb-5 flex flex-wrap items-center gap-2" role="tablist" aria-label="Versi brief">
        {briefs.map((item, index) => {
          const active = index === activeBriefIndex;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveBriefIndex(index)}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-[12px] border px-3.5 text-sm font-semibold ${
                active
                  ? "border-[var(--fk-blue-600)] bg-[var(--fk-blue-50)] text-[var(--fk-blue-700)]"
                  : "border-[var(--fk-border-default)] bg-white text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-secondary)]"
              }`}
            >
              <span className="font-numeric">v{item.versi}</span>
              <span>{BRIEF_STATUS_META[item.status].label}</span>
            </button>
          );
        })}
      </div>

      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-[var(--fk-text-primary)]">
                {brief.isi.nama_campaign ?? "Draf brief"}
              </h2>
              <p className="font-numeric text-xs text-[var(--fk-text-secondary)]">
                Versi {brief.versi} · ID {brief.id}
              </p>
            </div>
            <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
          </div>

          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-[var(--fk-text-secondary)]">Harga promo</dt>
              <dd className="font-numeric mt-0.5 text-base font-semibold text-[var(--fk-text-primary)]">
                {formatRupiah(brief.hitungan.harga_promo)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--fk-text-secondary)]">Anggaran</dt>
              <dd className="font-numeric mt-0.5 text-base font-semibold text-[var(--fk-text-primary)]">
                {formatRupiah(brief.isi.anggaran_rupiah)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--fk-text-secondary)]">Target jangkauan</dt>
              <dd className="font-numeric mt-0.5 text-base font-semibold text-[var(--fk-text-primary)]">
                {formatNumberId(brief.isi.target_reach)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--fk-text-secondary)]">Target klik WhatsApp</dt>
              <dd className="font-numeric mt-0.5 text-base font-semibold text-[var(--fk-text-primary)]">
                {formatNumberId(brief.isi.target_klik_wa)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--fk-text-secondary)]">Target pesanan</dt>
              <dd className="font-numeric mt-0.5 text-base font-semibold text-[var(--fk-text-primary)]">
                {formatNumberId(brief.isi.target_order)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--fk-text-secondary)]">Diskon maksimal Sales</dt>
              <dd className="font-numeric mt-0.5 text-base font-semibold text-[var(--fk-text-primary)]">
                {brief.isi.diskon_sales_maks_persen !== null
                  ? `${brief.isi.diskon_sales_maks_persen}%`
                  : "Belum diisi"}
              </dd>
            </div>
          </dl>

          {brief.catatan || brief.diputuskan_oleh ? (
            <div className="mt-5 rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3.5 text-sm">
              <p className="font-semibold text-[var(--fk-text-primary)]">Keputusan terakhir</p>
              {brief.catatan ? (
                <p className="mt-1 text-[var(--fk-text-primary)]">{brief.catatan}</p>
              ) : null}
              {brief.diputuskan_oleh ? (
                <p className="font-numeric mt-1.5 text-xs text-[var(--fk-text-secondary)]">
                  Diputuskan oleh ID pengguna: {brief.diputuskan_oleh}
                </p>
              ) : null}
            </div>
          ) : null}
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-[var(--fk-text-primary)]">
            Keputusan Owner
          </h2>
          <p className="mt-1 text-sm text-[var(--fk-text-secondary)]">
            Catatan wajib diisi saat meminta revisi atau menolak (maksimal 1.000 karakter).
          </p>

          <label
            htmlFor="owner-note"
            className="mt-4 block text-sm font-semibold text-[var(--fk-text-primary)]"
          >
            Catatan keputusan
          </label>
          <textarea
            id="owner-note"
            rows={4}
            maxLength={1000}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            disabled={!isOwner}
            placeholder="Contoh: Target order terlalu tinggi, turunkan ke 40"
            className="mt-2 w-full rounded-[12px] border border-[var(--fk-border-default)] bg-white p-3 text-sm text-[var(--fk-text-primary)] disabled:bg-[var(--fk-bg-secondary)]"
          />
          <p className="font-numeric mt-1 text-right text-xs text-[var(--fk-text-secondary)]">
            {note.length} / 1.000 karakter
          </p>

          <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
            <Button
              variant="primary"
              disabled={!isOwner}
              onClick={() => handleDecision("setujui")}
            >
              Setujui brief
            </Button>
            <Button
              variant="secondary"
              disabled={!isOwner}
              onClick={() => handleDecision("revisi")}
            >
              Minta revisi
            </Button>
            <Button
              variant="danger"
              disabled={!isOwner}
              onClick={() => handleDecision("tolak")}
            >
              Tolak brief
            </Button>
          </div>

          {brief.status === "draf" ? (
            <p className="mt-3 text-xs leading-relaxed text-[var(--fk-text-secondary)]">
              Brief ini masih berstatus draf. Untuk menguji keputusan Owner, pindah ke Tim
              Kreatif, isi anggaran di Brief &amp; Chat, lalu ajukan brief.
            </p>
          ) : null}
        </Card>
      </div>
    </>
  );
}
