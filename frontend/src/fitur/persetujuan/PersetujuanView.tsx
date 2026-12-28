"use client";

import { useState } from "react";
import {
  BRIEF_STATUS_META,
  formatNumberId,
  formatRupiah,
  MOCK_ERROR_SAMPLE,
} from "@/api/mock";
import { useAppState } from "@/komponen/AppContext";
import { IconCheck } from "@/komponen/icons";
import { Badge, Button, Card, DataStateView, PageHeader, RoleNotice } from "@/komponen/ui";

const QUICK_OWNER_NOTES = [
  "Anggaran perlu ditinjau ulang",
  "Turunkan target order ke 40",
  "Perjelas jadwal mulai & selesai",
];

export function PersetujuanView() {
  const {
    activeRole,
    setActiveRole,
    briefs,
    activeBriefIndex,
    setActiveBriefIndex,
    decideBrief,
    createNewBriefVersion,
    briefAiFeasibility,
    runCopilotPrompt,
    viewMode,
    setViewMode,
  } = useAppState();
  const [note, setNote] = useState("");
  const [errorText, setErrorText] = useState<string | null>(null);

  const brief = briefs[activeBriefIndex] ?? briefs[0];
  const isOwner = activeRole === "owner";
  const isKreatif = activeRole === "kreatif";
  const statusMeta = BRIEF_STATUS_META[brief.status];

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Persetujuan brief"
          description="Owner memeriksa target dan diskon sebelum brief dijalankan tim lain."
        />
        <DataStateView
          mode={viewMode}
          title="persetujuan brief"
          loadingLabel="versi brief"
          emptyTitle="Belum ada brief menunggu keputusan"
          emptyDescription="Brief muncul di sini setelah Tim Kreatif melengkapi seluruh isian wajib dan mengajukannya."
          emptyActionLabel="Kembali"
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
      setErrorText(res.error ?? "Keputusan gagal diproses.");
      return;
    }
    setErrorText(null);
    setNote("");
  }

  function handleNewVersion() {
    const res = createNewBriefVersion();
    if (!res.ok) {
      setErrorText(res.error ?? "Tidak dapat membuat versi baru.");
      return;
    }
    setErrorText(null);
  }

  return (
    <>
      <PageHeader
        title="Persetujuan brief"
        description="Perubahan setelah disetujui selalu menjadi versi baru dan wajib ditinjau ulang."
        actions={
          <>
            <Button
              variant="ai"
              onClick={() =>
                runCopilotPrompt(
                  "/persetujuan",
                  "Tinjau kelayakan dan risiko diskon brief aktif untuk Owner",
                )
              }
            >
              <span>Ringkas kelayakan AI</span>
            </Button>
            <Button variant="secondary" disabled={!isKreatif} onClick={handleNewVersion}>
              Buat versi baru
            </Button>
          </>
        }
      />

      <RoleNotice
        activeRole={activeRole}
        allowedRoles={["owner"]}
        actionLabel="menyetujui, meminta revisi, atau menolak brief"
        onSwitchRole={setActiveRole}
      />

      {errorText ? (
        <div
          role="alert"
          className="mb-5 rounded-[12px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] px-4 py-3 text-sm text-[var(--fk-red-700)]"
        >
          {errorText}
        </div>
      ) : null}

      {/* Automatic Rule Inspection Strip */}
      <div className="mb-5 flex flex-wrap gap-2">
        {[
          {
            label: `Diskon ${brief.isi.diskon_persen ?? 0}% ≤ batas ${brief.hitungan.batas_diskon_persen}%`,
            ok:
              brief.isi.diskon_persen === null ||
              brief.isi.diskon_persen <= brief.hitungan.batas_diskon_persen,
          },
          {
            label: brief.isi.anggaran_rupiah ? "Anggaran terisi" : "Anggaran belum diisi",
            ok: Boolean(brief.isi.anggaran_rupiah && brief.isi.anggaran_rupiah > 0),
          },
          {
            label: brief.hitungan.bisa_diajukan ? "Isian wajib lengkap" : "Masih ada isian kosong",
            ok: brief.hitungan.bisa_diajukan,
          },
        ].map((rule) => (
          <span
            key={rule.label}
            className={`inline-flex items-center gap-1.5 rounded-[7px] border px-2.5 py-1 text-xs font-medium ${
              rule.ok
                ? "border-[var(--fk-green-200)] bg-[var(--fk-green-50)] text-[var(--fk-green-text)]"
                : "border-[var(--fk-red-200)] bg-[var(--fk-red-50)] text-[var(--fk-red-700)]"
            }`}
          >
            {rule.ok ? <IconCheck className="h-3 w-3" /> : <span aria-hidden="true">!</span>}
            <span>{rule.label}</span>
          </span>
        ))}
      </div>

      <div
        className="mb-5 inline-flex flex-wrap gap-1 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)] p-0.5"
        role="tablist"
        aria-label="Versi brief"
      >
        {briefs.map((item, index) => {
          const active = index === activeBriefIndex;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveBriefIndex(index)}
              className={`fk-interactive inline-flex min-h-[34px] items-center gap-2 rounded-[6px] px-3 text-[13px] font-medium ${
                active
                  ? "bg-[var(--fk-bg-card)] text-[var(--fk-text-primary)]"
                  : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
              }`}
            >
              <span className="font-numeric">v{item.versi}</span>
              <span>{BRIEF_STATUS_META[item.status].label}</span>
            </button>
          );
        })}
      </div>

      <div className="space-y-6">
        {briefAiFeasibility ? (
          <Card className="border-[var(--fk-border-strong)] bg-[var(--fk-bg-highlight)]">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--fk-text-primary)]">
              <span>Ringkasan kelayakan AI</span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-[var(--fk-text-primary)]">
              {briefAiFeasibility}
            </p>
          </Card>
        ) : null}
        <Card>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-[var(--fk-text-primary)]">
                {brief.isi.nama_campaign ?? "Draf brief"}
              </h2>
              <p className="font-numeric text-xs text-[var(--fk-text-secondary)]">
                Versi {brief.versi} · {brief.id}
              </p>
            </div>
            <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
          </div>

          <dl className="grid gap-5 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-[var(--fk-text-secondary)]">Harga promo</dt>
              <dd className="font-numeric mt-1 text-lg font-semibold text-[var(--fk-text-primary)]">
                {formatRupiah(brief.hitungan.harga_promo)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--fk-text-secondary)]">Anggaran</dt>
              <dd className="font-numeric mt-1 text-lg font-semibold text-[var(--fk-text-primary)]">
                {formatRupiah(brief.isi.anggaran_rupiah)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--fk-text-secondary)]">Batas diskon Sales</dt>
              <dd className="font-numeric mt-1 text-lg font-semibold text-[var(--fk-text-primary)]">
                {brief.isi.diskon_sales_maks_persen !== null
                  ? `${brief.isi.diskon_sales_maks_persen}%`
                  : "Belum diisi"}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--fk-text-secondary)]">Target jangkauan</dt>
              <dd className="font-numeric mt-1 text-base font-medium text-[var(--fk-text-primary)]">
                {formatNumberId(brief.isi.target_reach)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--fk-text-secondary)]">Target klik WA</dt>
              <dd className="font-numeric mt-1 text-base font-medium text-[var(--fk-text-primary)]">
                {formatNumberId(brief.isi.target_klik_wa)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--fk-text-secondary)]">Target pesanan</dt>
              <dd className="font-numeric mt-1 text-base font-medium text-[var(--fk-text-primary)]">
                {formatNumberId(brief.isi.target_order)}
              </dd>
            </div>
          </dl>

          {brief.catatan || brief.diputuskan_oleh ? (
            <div className="mt-5 border-t border-[var(--fk-border-default)] pt-4 text-sm">
              {brief.catatan ? (
                <p className="text-[var(--fk-text-primary)]">{brief.catatan}</p>
              ) : null}
              {brief.diputuskan_oleh ? (
                <p className="font-numeric mt-1 text-xs text-[var(--fk-text-secondary)]">
                  Oleh ID: {brief.diputuskan_oleh}
                </p>
              ) : null}
            </div>
          ) : null}
        </Card>

        <Card flat>
          <h2 className="text-base font-bold text-[var(--fk-text-primary)]">
            Keputusan Owner
          </h2>
          <p className="mt-1 text-sm text-[var(--fk-text-secondary)]">
            Catatan wajib diisi saat meminta revisi atau menolak (maksimal 1.000 karakter).
          </p>

          <label
            htmlFor="owner-note"
            className="mt-4 block text-sm font-semibold text-[var(--fk-text-primary)]"
          >
            Catatan
          </label>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {QUICK_OWNER_NOTES.map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={!isOwner}
                onClick={() => setNote(preset)}
                className="fk-interactive min-h-[30px] rounded-[6px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-2.5 text-xs text-[var(--fk-text-secondary)] hover:border-[var(--fk-border-strong)] hover:text-[var(--fk-text-primary)] disabled:opacity-50"
              >
                {preset}
              </button>
            ))}
          </div>
          <textarea
            id="owner-note"
            rows={3}
            maxLength={1000}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            disabled={!isOwner}
            placeholder="Contoh: Target order diturunkan ke 40"
            className="mt-1.5 w-full rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-3 text-sm text-[var(--fk-text-primary)] disabled:bg-[var(--fk-bg-secondary)]"
          />
          <p className="font-numeric mt-1 text-right text-xs text-[var(--fk-text-secondary)]">
            {note.length} / 1.000
          </p>

          <div className="mt-4 flex flex-wrap gap-2.5">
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
        </Card>
      </div>
    </>
  );
}
