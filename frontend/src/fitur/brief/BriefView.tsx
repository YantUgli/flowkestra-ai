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
import { IconSparkle } from "@/komponen/icons";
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
    runCopilotPrompt,
    viewMode,
    setViewMode,
  } = useAppState();
  const [budgetInput, setBudgetInput] = useState("");
  const [errorText, setErrorText] = useState<string | null>(null);

  const brief = briefs[activeBriefIndex] ?? briefs[0];
  const isKreatif = activeRole === "kreatif";
  const statusMeta = BRIEF_STATUS_META[brief.status];

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Brief & Kreatif"
          description="Lengkapi detail campaign bersama AI sebelum diajukan ke Owner."
        />
        <DataStateView
          mode={viewMode}
          title="brief campaign"
          loadingLabel="brief campaign"
          emptyTitle="Belum ada draf brief"
          emptyDescription="Tim Kreatif dapat menyusun brief versi pertama dari percakapan."
          emptyActionLabel="Kembali ke brief"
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
      setErrorText(res.error ?? "Gagal menyimpan anggaran.");
      return;
    }
    setErrorText(null);
    setBudgetInput("");
  }

  function handleSubmitBrief() {
    const res = submitBrief();
    if (!res.ok) {
      setErrorText(res.error ?? "Brief belum dapat diajukan.");
      return;
    }
    setErrorText(null);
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
    { label: "Harga promo", value: formatRupiah(brief.hitungan.harga_promo), mono: true },
    {
      label: "Diskon maks. Sales",
      value:
        brief.isi.diskon_sales_maks_persen !== null
          ? `${brief.isi.diskon_sales_maks_persen}%`
          : "Belum diisi",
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
    { label: "Target klik WA", value: formatNumberId(brief.isi.target_klik_wa), mono: true },
    { label: "Target pesanan", value: formatNumberId(brief.isi.target_order), mono: true },
  ];

  return (
    <>
      <PageHeader
        title="Brief & Kreatif"
        description="Periksa angka dan target sebelum mengajukan brief ke Owner untuk disetujui."
        actions={
          <>
            <Button
              variant="ai"
              onClick={() => runCopilotPrompt("/brief", "Isi anggaran brief 2500000")}
            >
              <IconSparkle className="h-4 w-4" />
              <span>Isi anggaran pakai AI</span>
            </Button>
            <Button variant="primary" disabled={!isKreatif} onClick={handleSubmitBrief}>
              Ajukan ke Owner
            </Button>
          </>
        }
      />

      <RoleNotice
        activeRole={activeRole}
        allowedRoles={["kreatif"]}
        actionLabel="mengubah atau mengajukan brief"
      />

      {errorText ? (
        <div
          role="alert"
          className="mb-5 rounded-[12px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] px-4 py-3 text-sm text-[var(--fk-red-700)]"
        >
          {errorText}
        </div>
      ) : null}

      <div className="space-y-6">
        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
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

          {brief.hitungan.bagian_kosong.length > 0 ? (
            <p className="mb-4 rounded-[10px] bg-[var(--fk-red-50)] px-3.5 py-2.5 text-sm font-medium text-[var(--fk-red-700)]">
              Belum lengkap: {brief.hitungan.bagian_kosong.map(getFieldLabel).join(", ")}.
            </p>
          ) : null}

          <dl className="divide-y divide-[var(--fk-border-default)] text-sm">
            {rows.map((row) => (
              <div
                key={row.label}
                className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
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
            className="mt-5 border-t border-[var(--fk-border-default)] pt-5"
          >
            <label
              htmlFor="brief-budget-input"
              className="block text-sm font-semibold text-[var(--fk-text-primary)]"
            >
              Anggaran campaign (rupiah)
            </label>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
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
                className="font-numeric min-h-[44px] min-w-0 flex-1 rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-sm text-[var(--fk-text-primary)] disabled:bg-[var(--fk-bg-secondary)]"
              />
              <Button type="submit" variant="secondary" disabled={!isKreatif}>
                Simpan anggaran
              </Button>
            </div>
          </form>
        </Card>

        <Card flat>
          <h2 className="mb-3 text-base font-bold text-[var(--fk-text-primary)]">
            Riwayat penyusunan brief
          </h2>
          <ol className="mb-4 space-y-1.5 text-sm text-[var(--fk-purple-text)]">
            {streamSteps.map((step) => (
              <li key={step.urutan}>
                <span className="font-numeric font-semibold">{step.urutan}.</span>{" "}
                {step.ringkasan}
              </li>
            ))}
          </ol>
          <div className="space-y-3 border-t border-[var(--fk-border-default)] pt-4">
            {briefChat.map((message) => (
              <div key={message.id} className="space-y-1">
                <p className="text-xs font-semibold text-[var(--fk-text-primary)]">
                  {message.nama}
                </p>
                <p className="rounded-[12px] bg-[var(--fk-bg-secondary)] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--fk-text-primary)]">
                  {message.teks}
                </p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
