"use client";

import { useState, type FormEvent } from "react";
import { formatRupiah, MOCK_ERROR_SAMPLE } from "@/api/mock";
import { BUSINESS_MODEL_META } from "@/api/roleModules";
import type { BusinessModel } from "@/api/types";
import { getMissingMandatoryProfileFields } from "@/api/workspaceHelpers";
import { useAppState } from "@/komponen/AppContext";
import { IconPencil, IconPlus, IconTrash } from "@/komponen/icons";
import { TransitionLink } from "@/komponen/TransitionLink";
import { Badge, Button, Card, DataStateView, PageHeader, RoleNotice } from "@/komponen/ui";

export function ProfilView() {
  const {
    activeRole,
    setActiveRole,
    modelBisnis,
    setBusinessModel,
    profile,
    products,
    addProduct,
    updateProduct,
    deleteProduct,
    toggleProfileConfirm,
    updateProfileField,
    extractProfileFromUrlAction,
    setOnboardingOpen,
    runCopilotPrompt,
    viewMode,
    setViewMode,
  } = useAppState();
  const isOwner = activeRole === "owner";
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [draftValue, setDraftValue] = useState("");
  const [errorText, setErrorText] = useState<string | null>(null);

  const [newProdName, setNewProdName] = useState("");
  const [newProdPrice, setNewProdPrice] = useState("");
  const [newProdCap, setNewProdCap] = useState("15");
  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [extractUrl, setExtractUrl] = useState(profile.url_halaman || "/brand-contoh");
  const [editProdDraft, setEditProdDraft] = useState({
    nama: "",
    hargaNormal: "",
    batasDiskonPersen: "",
  });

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
  const missingMandatory = getMissingMandatoryProfileFields(profile, products);
  const completenessPct =
    profile.bagian.length > 0
      ? Math.round((filledCount / profile.bagian.length) * 100)
      : 0;

  function handleConfirmToggle() {
    const res = toggleProfileConfirm();
    if (!res.ok) {
      setErrorText(res.error ?? "Profil belum dapat dikonfirmasi.");
      return;
    }
    setErrorText(null);
  }

  function handleAddProduct(event: FormEvent) {
    event.preventDefault();
    const res = addProduct({
      nama: newProdName,
      hargaNormal: Number(newProdPrice.replace(/[^\d]/g, "")),
      batasDiskonPersen: Number(newProdCap.replace(/[^\d]/g, "")),
    });
    if (!res.ok) {
      setErrorText(res.error ?? "Gagal menambah produk.");
      return;
    }
    setErrorText(null);
    setNewProdName("");
    setNewProdPrice("");
    setNewProdCap("15");
  }

  function handleExtractUrl(event: FormEvent) {
    event.preventDefault();
    const res = extractProfileFromUrlAction(extractUrl);
    if (!res.ok) {
      setErrorText(res.error ?? "Gagal mengekstrak profil dari URL.");
      return;
    }
    setErrorText(null);
  }

  function handleSaveProduct(event: FormEvent, id: string) {
    event.preventDefault();
    const res = updateProduct(id, {
      nama: editProdDraft.nama,
      hargaNormal: Number(editProdDraft.hargaNormal.replace(/[^\d]/g, "")),
      batasDiskonPersen: Number(editProdDraft.batasDiskonPersen.replace(/[^\d]/g, "")),
    });
    if (!res.ok) {
      setErrorText(res.error ?? "Gagal menyimpan perubahan produk.");
      return;
    }
    setErrorText(null);
    setEditingProdId(null);
  }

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
              onClick={handleConfirmToggle}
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
        {profile.status !== "dikonfirmasi" && missingMandatory.length > 0 ? (
          <p className="mt-2.5 text-xs font-medium text-[var(--fk-red-700)]">
            Belum bisa dikonfirmasi. Kolom wajib kosong: {missingMandatory.join(", ")}.
          </p>
        ) : null}
      </Card>

      {/* URL Profile Extraction (FR-01) */}
      <Card flat className="mb-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
              Ambil draf profil dari URL halaman web (FR-01)
            </h2>
            <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
              Setiap isian hasil ekstraksi berlabel sumber URL dan status profil kembali ke draf agar ditinjau Owner. Isi halaman diperlakukan sebagai data (NFR-03).
            </p>
          </div>
          <TransitionLink
            href="/brand-contoh"
            className="text-xs font-semibold text-[var(--fk-blue-700)] underline underline-offset-2"
          >
            Buka /brand-contoh
          </TransitionLink>
        </div>
        <form onSubmit={handleExtractUrl} className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            aria-label="URL halaman web untuk ekstraksi profil"
            disabled={!isOwner}
            value={extractUrl}
            onChange={(e) => setExtractUrl(e.target.value)}
            placeholder="Contoh: /brand-contoh atau https://toko-anda.example"
            className="min-h-[38px] min-w-0 flex-1 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px] disabled:opacity-60"
          />
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={!isOwner}
              onClick={() => setExtractUrl("/brand-contoh")}
            >
              Isi /brand-contoh
            </Button>
            <Button type="submit" variant="ai" disabled={!isOwner}>
              Ambil dari URL
            </Button>
          </div>
        </form>
      </Card>

      {/* Multi-Product Catalog & Per-Product Baseline Discount Cap */}
      <Card className="mb-5">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2 border-b border-[var(--fk-border-default)] pb-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
              Daftar Produk &amp; Baseline Batas Diskon
            </h2>
            <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
              Setiap produk memiliki harga normal dan batas diskon maksimal sendiri. Brief campaign Tim Kreatif tidak boleh melewati baseline produk yang dipilih.
            </p>
          </div>
          <Badge tone="neutral">{products.length} produk</Badge>
        </div>

        <div className="divide-y divide-[var(--fk-border-default)] text-[13px]">
          {products.map((prod) => {
            const isEditingProd = editingProdId === prod.id;
            return (
              <div key={prod.id} className="py-3 first:pt-1">
                {isEditingProd ? (
                  <form
                    onSubmit={(e) => handleSaveProduct(e, prod.id)}
                    className="grid gap-2 sm:grid-cols-[1fr_140px_110px_auto]"
                  >
                    <input
                      type="text"
                      aria-label="Nama produk"
                      value={editProdDraft.nama}
                      onChange={(e) =>
                        setEditProdDraft((p) => ({ ...p, nama: e.target.value }))
                      }
                      className="min-h-[36px] rounded-[8px] border border-[var(--fk-border-strong)] bg-[var(--fk-bg-card)] px-2.5 text-[13px]"
                    />
                    <input
                      type="number"
                      min={1}
                      aria-label="Harga normal produk"
                      value={editProdDraft.hargaNormal}
                      onChange={(e) =>
                        setEditProdDraft((p) => ({ ...p, hargaNormal: e.target.value }))
                      }
                      className="font-numeric min-h-[36px] rounded-[8px] border border-[var(--fk-border-strong)] bg-[var(--fk-bg-card)] px-2.5 text-[13px]"
                    />
                    <input
                      type="number"
                      min={0}
                      max={100}
                      aria-label="Baseline batas diskon persen"
                      value={editProdDraft.batasDiskonPersen}
                      onChange={(e) =>
                        setEditProdDraft((p) => ({
                          ...p,
                          batasDiskonPersen: e.target.value,
                        }))
                      }
                      className="font-numeric min-h-[36px] rounded-[8px] border border-[var(--fk-border-strong)] bg-[var(--fk-bg-card)] px-2.5 text-[13px]"
                    />
                    <div className="flex gap-1.5">
                      <Button type="submit" variant="primary" className="min-h-[34px] px-2.5 text-xs sm:min-h-[32px]">
                        Simpan
                      </Button>
                      <Button variant="secondary" className="min-h-[34px] px-2.5 text-xs sm:min-h-[32px]" onClick={() => setEditingProdId(null)}>
                        Batal
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-[var(--fk-text-primary)]">
                        {prod.nama}
                      </p>
                      <p className="font-numeric mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                        Harga normal {formatRupiah(prod.hargaNormal)} · Baseline maks diskon{" "}
                        <strong className="text-[var(--fk-text-primary)]">
                          {prod.batasDiskonPersen}%
                        </strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="ghost"
                        disabled={!isOwner}
                        className="min-h-[32px] px-2 text-xs sm:min-h-[30px]"
                        onClick={() => {
                          setEditingProdId(prod.id);
                          setEditProdDraft({
                            nama: prod.nama,
                            hargaNormal: String(prod.hargaNormal),
                            batasDiskonPersen: String(prod.batasDiskonPersen),
                          });
                        }}
                      >
                        <IconPencil className="h-3.5 w-3.5" />
                        Sunting
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={!isOwner || products.length <= 1}
                        aria-label={`Hapus produk ${prod.nama}`}
                        className="min-h-[32px] px-2 text-xs text-[var(--fk-red-700)] hover:bg-[var(--fk-red-50)] sm:min-h-[30px]"
                        onClick={() => {
                          const res = deleteProduct(prod.id);
                          if (!res.ok) setErrorText(res.error ?? "Produk tidak dapat dihapus.");
                        }}
                      >
                        <IconTrash className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <form
          onSubmit={handleAddProduct}
          className="mt-3 grid gap-2 border-t border-[var(--fk-border-default)] pt-3 sm:grid-cols-[1fr_140px_110px_auto]"
        >
          <input
            type="text"
            aria-label="Nama produk baru"
            disabled={!isOwner}
            value={newProdName}
            onChange={(e) => setNewProdName(e.target.value)}
            placeholder="Tambah produk baru..."
            className="min-h-[38px] rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-[13px] disabled:opacity-60"
          />
          <input
            type="number"
            min={1000}
            aria-label="Harga normal produk baru"
            disabled={!isOwner}
            value={newProdPrice}
            onChange={(e) => setNewProdPrice(e.target.value)}
            placeholder="Harga (Rp)"
            className="font-numeric min-h-[38px] rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-[13px] disabled:opacity-60"
          />
          <input
            type="number"
            min={0}
            max={100}
            aria-label="Batas diskon produk baru persen"
            disabled={!isOwner}
            value={newProdCap}
            onChange={(e) => setNewProdCap(e.target.value)}
            placeholder="Maks %"
            className="font-numeric min-h-[38px] rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-[13px] disabled:opacity-60"
          />
          <Button type="submit" variant="primary" disabled={!isOwner}>
            <IconPlus className="h-3.5 w-3.5" />
            Tambah
          </Button>
        </form>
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
