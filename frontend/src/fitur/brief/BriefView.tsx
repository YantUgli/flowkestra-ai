"use client";

import { useState, type FormEvent } from "react";
import {
  BRIEF_STATUS_META,
  formatNumberId,
  formatRupiah,
  getFieldLabel,
  MOCK_ERROR_BRIEF_INCOMPLETE,
} from "@/api/mock";
import { useAppState } from "@/komponen/AppContext";
import { Badge, Button, Card, DataStateView, PageHeader, RoleNotice } from "@/komponen/ui";

export function BriefView() {
  const {
    activeRole,
    briefs,
    activeBriefIndex,
    briefChat,
    streamSteps,
    fillBriefBudget,
    submitBrief,
    viewMode,
    setViewMode,
  } = useAppState();
  const [budgetInput, setBudgetInput] = useState("");
  const [feedback, setFeedback] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const brief = briefs[activeBriefIndex] ?? briefs[0];
  const isKreatif = activeRole === "kreatif";
  const statusMeta = BRIEF_STATUS_META[brief.status];

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Brief & chat Kreatif"
          description="Diskusikan ide campaign, pantau langkah AI, dan lengkapi brief sebelum diajukan ke Owner."
        />
        <DataStateView
          mode={viewMode}
          title="brief campaign"
          loadingLabel="brief dan langkah AI"
          emptyTitle="Belum ada draf brief"
          emptyDescription="Tim Kreatif dapat memulai percakapan untuk menyusun brief versi pertama."
          emptyActionLabel="Kembali ke data contoh"
          onEmptyAction={() => setViewMode("normal")}
          errorCode={MOCK_ERROR_BRIEF_INCOMPLETE.error.kode}
          errorMessage={MOCK_ERROR_BRIEF_INCOMPLETE.error.pesan}
          onRetry={() => setViewMode("normal")}
        />
      </>
    );
  }

  function handleSaveBudget(event: FormEvent) {
    event.preventDefault();
    const numeric = Number(budgetInput.replace(/[^\d]/g, ""));
    const res = fillBriefBudget(numeric);
    if (!res.ok) {
      setFeedback({ tone: "err", text: res.error ?? "Gagal menyimpan anggaran." });
      return;
    }
    setBudgetInput("");
    setFeedback({ tone: "ok", text: "Anggaran tersimpan (simulasi lokal). Brief siap diajukan." });
  }

  function handleSubmitBrief() {
    const res = submitBrief();
    if (!res.ok) {
      setFeedback({ tone: "err", text: res.error ?? "Brief belum dapat diajukan." });
      return;
    }
    setFeedback({ tone: "ok", text: `Brief versi ${brief.versi} diajukan ke Owner.` });
  }

  const rows = [
    { label: "Produk", value: brief.isi.produk ?? "Belum diisi", mono: false },
    { label: "Tujuan", value: brief.isi.tujuan ?? "Belum diisi", mono: false },
    { label: "Audiens", value: brief.isi.audiens ?? "Belum diisi", mono: false },
    { label: "Harga normal", value: formatRupiah(brief.isi.harga_normal), mono: true },
    {
      label: "Diskon campaign",
      value: brief.isi.diskon_persen !== null ? `${brief.isi.diskon_persen}%` : "Belum diisi",
      mono: true,
    },
    {
      label: "Harga promo (dari kode)",
      value: formatRupiah(brief.hitungan.harga_promo),
      mono: true,
    },
    {
      label: "Total diskon maks. Sales",
      value:
        brief.isi.diskon_sales_maks_persen !== null
          ? `${brief.isi.diskon_sales_maks_persen}%`
          : "Belum diisi",
      mono: true,
    },
    {
      label: "Batas diskon perusahaan",
      value: `${brief.hitungan.batas_diskon_persen}%`,
      mono: true,
    },
    { label: "Kode promo", value: brief.isi.kode_promo ?? "Belum diisi", mono: true },
    { label: "Kanal", value: brief.isi.channel.join(", "), mono: false },
    {
      label: "Periode",
      value:
        brief.isi.tanggal_mulai && brief.isi.tanggal_selesai
          ? `${brief.isi.tanggal_mulai} s.d. ${brief.isi.tanggal_selesai}`
          : "Belum diisi",
      mono: true,
    },
    { label: "Anggaran", value: formatRupiah(brief.isi.anggaran_rupiah), mono: true },
    { label: "Target jangkauan", value: formatNumberId(brief.isi.target_reach), mono: true },
    { label: "Target klik WhatsApp", value: formatNumberId(brief.isi.target_klik_wa), mono: true },
    { label: "Target pesanan", value: formatNumberId(brief.isi.target_order), mono: true },
  ];

  return (
    <>
      <PageHeader
        title="Brief & chat Kreatif"
        description="Contoh percakapan, progres langkah AI, dan draf brief Serum Januari (Rancangan Teknis Bagian 8.3 dan 8.4)."
        actions={
          <Button
            variant="primary"
            disabled={!isKreatif}
            onClick={handleSubmitBrief}
          >
            Ajukan ke Owner
          </Button>
        }
      />

      <RoleNotice
        activeRole={activeRole}
        allowedRoles={["kreatif"]}
        actionLabel="mengubah atau mengajukan brief"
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

      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        {/* Left: Chat & AI step timeline */}
        <div className="min-w-0 space-y-6">
          <Card>
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-[var(--fk-text-primary)]">
                Langkah proses AI
              </h2>
              <Badge tone="ai">Urutan langkah</Badge>
            </div>
            <ol className="space-y-3">
              {streamSteps.map((step) => (
                <li
                  key={step.urutan}
                  className="flex items-start gap-3 rounded-[12px] border border-[#DDD6FE] bg-[var(--fk-purple-50)] p-3.5"
                >
                  <span className="font-numeric inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--fk-purple-600)] text-xs font-medium text-white">
                    {step.urutan}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--fk-purple-600)]">
                      {step.nama === "cari_web" ? "Riset web" : "Pemeriksaan kutipan"}
                    </p>
                    <p className="mt-0.5 text-sm text-[var(--fk-text-primary)]">
                      {step.ringkasan}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
            <p className="mt-3 text-xs leading-relaxed text-[var(--fk-text-secondary)]">
              Contoh progres langkah kerja AI dari skenario demo (data tiruan).
            </p>
          </Card>

          <Card>
            <h2 className="mb-4 text-lg font-semibold text-[var(--fk-text-primary)]">
              Percakapan penyusunan brief
            </h2>
            <div className="space-y-3">
              {briefChat.map((message) => (
                <div
                  key={message.id}
                  className={`rounded-[12px] border p-3.5 ${
                    message.pengirim === "ai"
                      ? "border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)]"
                      : "border-[#BFDBFE] bg-[var(--fk-blue-50)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[var(--fk-text-primary)]">
                      {message.nama}
                    </span>
                    <span className="font-numeric text-[var(--fk-text-secondary)]">
                      {message.waktu}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--fk-text-primary)]">
                    {message.teks}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Right: Structured Brief */}
        <Card className="min-w-0">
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

          {brief.hitungan.bagian_kosong.length > 0 ? (
            <div className="mb-4 rounded-[12px] border border-[#FECACA] bg-[var(--fk-red-50)] p-3.5 text-sm text-[var(--fk-red-700)]">
              <p className="font-semibold">Bagian wajib belum lengkap:</p>
              <p className="mt-1">
                {brief.hitungan.bagian_kosong.map(getFieldLabel).join(", ")}.
                Lengkapi terlebih dahulu sebelum mengajukan ke Owner.
              </p>
            </div>
          ) : null}

          <dl className="divide-y divide-[var(--fk-border-default)] text-sm">
            {rows.map((row) => (
              <div
                key={row.label}
                className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
              >
                <dt className="text-[var(--fk-text-secondary)]">{row.label}</dt>
                <dd
                  className={`${
                    row.mono ? "font-numeric" : "font-medium"
                  } sm:text-right ${
                    row.value === "Belum diisi"
                      ? "font-semibold text-[var(--fk-red-700)]"
                      : "text-[var(--fk-text-primary)]"
                  }`}
                >
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>

          <form
            onSubmit={handleSaveBudget}
            className="mt-5 border-t border-[var(--fk-border-default)] pt-4"
          >
            <label
              htmlFor="brief-budget-input"
              className="block text-sm font-semibold text-[var(--fk-text-primary)]"
            >
              Lengkapi anggaran (rupiah)
            </label>
            <p className="mt-1 text-xs text-[var(--fk-text-secondary)]">
              Simulasi lokal untuk membuka tombol pengajuan ke Owner.
            </p>
            <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
              <input
                id="brief-budget-input"
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                value={budgetInput}
                onChange={(event) => setBudgetInput(event.target.value)}
                disabled={!isKreatif}
                placeholder="Contoh: 2500000"
                className="font-numeric min-h-[44px] min-w-0 flex-1 rounded-[12px] border border-[var(--fk-border-default)] bg-white px-3 text-sm text-[var(--fk-text-primary)] disabled:bg-[var(--fk-bg-secondary)]"
              />
              <Button type="submit" variant="secondary" disabled={!isKreatif}>
                Simpan anggaran
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </>
  );
}
