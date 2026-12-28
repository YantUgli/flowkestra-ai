"use client";

import { useState, type FormEvent } from "react";
import { MOCK_ERROR_SAMPLE } from "@/api/mock";
import { BUSINESS_MODEL_META } from "@/api/roleModules";
import type { BusinessModel } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { IconPencil } from "@/komponen/icons";
import { Badge, Button, Card, DataStateView, PageHeader, RoleNotice } from "@/komponen/ui";

export function ProfilView() {
  const {
    activeRole,
    setActiveRole,
    modelBisnis,
    setBusinessModel,
    profile,
    toggleProfileConfirm,
    updateProfileField,
    setOnboardingOpen,
    runCopilotPrompt,
    viewMode,
    setViewMode,
  } = useAppState();
  const isOwner = activeRole === "owner";
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [draftValue, setDraftValue] = useState("");
  const [errorText, setErrorText] = useState<string | null>(null);

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Profil bisnis"
          description="Sumber memori perusahaan yang dibaca AI di seluruh menu."
        />
        <DataStateView
          mode={viewMode}
          title="profil bisnis"
          loadingLabel="profil bisnis"
          emptyTitle="Profil bisnis belum diisi"
          emptyDescription="Jalankan setup bisnis untuk memasukkan produk, pembeli utama, dan batas diskon."
          emptyActionLabel="Setup bisnis"
          onEmptyAction={() => {
            setViewMode("normal");
            setOnboardingOpen(true);
          }}
          errorCode={MOCK_ERROR_SAMPLE.error.kode}
          errorMessage={MOCK_ERROR_SAMPLE.error.pesan}
          onRetry={() => setViewMode("normal")}
        />
      </>
    );
  }

  const filledCount = profile.bagian.filter(
    (b) => !b.nilai.startsWith("Belum diisi"),
  ).length;
  const completenessPct =
    profile.bagian.length > 0
      ? Math.round((filledCount / profile.bagian.length) * 100)
      : 0;

  function handleStartEdit(kunci: string, currentVal: string) {
    setEditingKey(kunci);
    setDraftValue(currentVal.startsWith("Belum diisi") ? "" : currentVal);
    setErrorText(null);
  }

  function handleSaveField(event: FormEvent, kunci: string) {
    event.preventDefault();
    const res = updateProfileField(kunci, draftValue);
    if (!res.ok) {
      setErrorText(res.error ?? "Gagal menyimpan perubahan.");
      return;
    }
    setErrorText(null);
    setEditingKey(null);
    setDraftValue("");
  }

  const readField = (key: string) =>
    profile.bagian.find((b) => b.kunci === key)?.nilai ?? "Belum diisi";

  return (
    <>
      <PageHeader
        title="Profil bisnis"
        description="Informasi perusahaan beserta sumbernya. Profil yang belum dikonfirmasi tidak dipakai AI."
        actions={
          <>
            <Button
              variant="ai"
              onClick={() =>
                runCopilotPrompt(
                  "/profil",
                  "Lengkapi isian profil bisnis yang masih kosong memakai AI",
                )
              }
            >
              <span>Lengkapi draf AI</span>
            </Button>
            <Button variant="secondary" onClick={() => setOnboardingOpen(true)}>
              Setup bisnis
            </Button>
            <Button
              variant={profile.status === "dikonfirmasi" ? "secondary" : "primary"}
              disabled={!isOwner}
              onClick={toggleProfileConfirm}
            >
              {profile.status === "dikonfirmasi"
                ? "Kembalikan ke draf"
                : "Konfirmasi profil"}
            </Button>
          </>
        }
      />

      <RoleNotice
        activeRole={activeRole}
        allowedRoles={["owner"]}
        actionLabel="mengonfirmasi atau menyunting profil perusahaan"
        onSwitchRole={setActiveRole}
      />

      {errorText ? (
        <div
          role="alert"
          className="mb-4 rounded-[8px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] px-3.5 py-2.5 text-[13px] text-[var(--fk-red-700)]"
        >
          {errorText}
        </div>
      ) : null}

      {/* Completeness strip */}
      <Card flat className="mb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Badge tone={profile.status === "dikonfirmasi" ? "growth" : "neutral"}>
              {profile.status === "dikonfirmasi" ? "Terkonfirmasi" : "Draf"}
            </Badge>
            <span className="font-numeric text-xs text-[var(--fk-text-secondary)]">
              Versi {profile.versi}
              {profile.diperbarui_oleh ? ` · ${profile.diperbarui_oleh}` : ""}
            </span>
            {profile.url_halaman ? (
              <span className="text-xs text-[var(--fk-text-secondary)]">
                {profile.url_halaman}
              </span>
            ) : null}
            <div
              role="group"
              aria-label="Model bisnis perusahaan"
              className="inline-flex rounded-[7px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-0.5"
            >
              {(["b2c", "umkm", "b2b"] as BusinessModel[]).map((model) => {
                const active = modelBisnis === model;
                return (
                  <button
                    key={model}
                    type="button"
                    aria-pressed={active}
                    disabled={!isOwner}
                    onClick={() => setBusinessModel(model)}
                    className={`fk-interactive min-h-[26px] rounded-[5px] px-2 text-[11px] font-semibold disabled:opacity-60 ${
                      active
                        ? "bg-[var(--fk-blue-600)] text-white"
                        : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
                    }`}
                  >
                    {BUSINESS_MODEL_META[model].singkat}
                  </button>
                );
              })}
            </div>
          </div>
          <span className="font-numeric text-xs font-medium text-[var(--fk-text-primary)]">
            {filledCount}/{profile.bagian.length} terisi ({completenessPct}%)
          </span>
        </div>
        <div
          aria-hidden="true"
          className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--fk-bg-subtle)]"
        >
          <div
            className="h-full rounded-full bg-[var(--fk-blue-600)] transition-[width] duration-200"
            style={{ width: `${completenessPct}%` }}
          />
        </div>
      </Card>

      <Card className="mb-5 p-0 sm:p-0">
        <div
          className="fk-table-region px-4 py-1 sm:px-5"
          tabIndex={0}
          role="region"
          aria-labelledby="profil-table-caption"
        >
          <table className="fk-table text-left text-[13px]">
            <caption id="profil-table-caption" className="sr-only">
              Daftar informasi profil bisnis dan sumbernya
            </caption>
            <thead>
              <tr className="border-b border-[var(--fk-border-default)] text-xs font-medium text-[var(--fk-text-secondary)]">
                <th scope="col" className="py-3 pr-4">
                  Informasi
                </th>
                <th scope="col" className="py-3 pr-4">
                  Isi
                </th>
                <th scope="col" className="py-3 pr-4">
                  Sumber
                </th>
                <th scope="col" className="py-3 pr-4">
                  Status
                </th>
                <th scope="col" className="py-3 text-right">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--fk-border-default)]">
              {profile.bagian.map((item) => {
                const isMissing = item.nilai.startsWith("Belum diisi");
                const isEditing = editingKey === item.kunci;
                return (
                  <tr key={item.kunci}>
                    <th
                      scope="row"
                      data-label="Informasi"
                      className="py-3.5 pr-4 align-top font-medium text-[var(--fk-text-primary)]"
                    >
                      {item.label}
                    </th>
                    <td
                      data-label="Isi"
                      className="py-3.5 pr-4 align-top text-[var(--fk-text-primary)]"
                    >
                      {isEditing ? (
                        <form
                          onSubmit={(e) => handleSaveField(e, item.kunci)}
                          className="flex flex-col gap-2 sm:flex-row"
                        >
                          <label htmlFor={`prof-edit-${item.kunci}`} className="sr-only">
                            Ubah {item.label}
                          </label>
                          <input
                            id={`prof-edit-${item.kunci}`}
                            type="text"
                            value={draftValue}
                            onChange={(e) => setDraftValue(e.target.value)}
                            placeholder={`Isi ${item.label.toLowerCase()}`}
                            className="min-h-[36px] min-w-[200px] flex-1 rounded-[8px] border border-[var(--fk-border-strong)] bg-[var(--fk-bg-card)] px-2.5 text-[13px] text-[var(--fk-text-primary)]"
                          />
                          <div className="flex gap-1.5">
                            <Button
                              type="submit"
                              variant="primary"
                              className="min-h-[34px] px-2.5 text-xs sm:min-h-[32px]"
                            >
                              Simpan
                            </Button>
                            <Button
                              variant="secondary"
                              className="min-h-[34px] px-2.5 text-xs sm:min-h-[32px]"
                              onClick={() => {
                                setEditingKey(null);
                                setErrorText(null);
                              }}
                            >
                              Batal
                            </Button>
                          </div>
                        </form>
                      ) : (
                        <span
                          className={
                            isMissing
                              ? "text-[var(--fk-text-secondary)]"
                              : "text-[var(--fk-text-primary)]"
                          }
                        >
                          {item.nilai}
                        </span>
                      )}
                    </td>
                    <td
                      data-label="Sumber"
                      className="py-3.5 pr-4 align-top text-[var(--fk-text-secondary)]"
                    >
                      {item.sumber}
                    </td>
                    <td data-label="Status" className="py-3.5 pr-4 align-top">
                      {isMissing && item.wajib ? (
                        <Badge tone="alert">Belum lengkap</Badge>
                      ) : (
                        <Badge tone={isMissing ? "neutral" : "growth"}>
                          {isMissing ? "Opsional" : "Terisi"}
                        </Badge>
                      )}
                    </td>
                    <td data-label="Aksi" className="py-3.5 text-right align-top">
                      {isEditing ? null : (
                        <Button
                          variant="ghost"
                          disabled={!isOwner}
                          onClick={() => handleStartEdit(item.kunci, item.nilai)}
                          className="min-h-[32px] px-2 text-xs sm:min-h-[30px]"
                        >
                          <IconPencil className="h-3.5 w-3.5" />
                          <span>Sunting</span>
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card flat>
        <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
          Ringkasan memori untuk AI
        </h2>
        <p className="mt-1 text-xs text-[var(--fk-text-secondary)]">
          Aturan di bawah otomatis dibaca saat AI menyusun brief, caption, atau pesan penjualan.
        </p>
        <div className="mt-3 grid gap-3 text-[13px] sm:grid-cols-3">
          <div className="rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3">
            <p className="text-xs text-[var(--fk-text-secondary)]">Produk utama</p>
            <p className="mt-1 font-medium text-[var(--fk-text-primary)]">
              {readField("produk")}
            </p>
          </div>
          <div className="rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3">
            <p className="text-xs text-[var(--fk-text-secondary)]">Batas diskon perusahaan</p>
            <p className="font-numeric mt-1 font-medium text-[var(--fk-text-primary)]">
              {readField("batas_diskon_persen")}
            </p>
          </div>
          <div className="rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3">
            <p className="text-xs text-[var(--fk-text-secondary)]">Kata terlarang</p>
            <p className="mt-1 font-medium text-[var(--fk-text-primary)]">
              {readField("kata_terlarang")}
            </p>
          </div>
        </div>
      </Card>
    </>
  );
}
