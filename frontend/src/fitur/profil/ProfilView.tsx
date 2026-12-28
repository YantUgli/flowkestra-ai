"use client";

import { MOCK_ERROR_SAMPLE } from "@/api/mock";
import { useAppState } from "@/komponen/AppContext";
import { Badge, Button, Card, DataStateView, PageHeader, RoleNotice } from "@/komponen/ui";

export function ProfilView() {
  const {
    activeRole,
    profile,
    toggleProfileConfirm,
    setOnboardingOpen,
    viewMode,
    setViewMode,
  } = useAppState();
  const isOwner = activeRole === "owner";

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Profil perusahaan"
          description="Konteks bisnis yang diisi sekali dan dikonfirmasi Owner sebelum dipakai AI."
        />
        <DataStateView
          mode={viewMode}
          title="profil perusahaan"
          loadingLabel="profil perusahaan"
          emptyTitle="Profil perusahaan belum diisi"
          emptyDescription="Owner dapat mengisi profil dari halaman landing page atau secara manual."
          emptyActionLabel="Kembali ke data contoh"
          onEmptyAction={() => setViewMode("normal")}
          errorCode={MOCK_ERROR_SAMPLE.error.kode}
          errorMessage={MOCK_ERROR_SAMPLE.error.pesan}
          onRetry={() => setViewMode("normal")}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Memori & profil perusahaan"
        description="Setiap informasi menyertakan sumbernya dan dipakai sebagai memori AI di seluruh menu. Profil yang belum dikonfirmasi tidak dipakai AI (FR-04)."
        actions={
          <>
            <Button variant="ai" onClick={() => setOnboardingOpen(true)}>
              Jalankan Setup Automate AI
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
        actionLabel="mengonfirmasi profil perusahaan"
      />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Badge tone={profile.status === "dikonfirmasi" ? "growth" : "neutral"}>
          {profile.status === "dikonfirmasi" ? "Sudah dikonfirmasi" : "Draf"}
        </Badge>
        <span className="font-numeric text-xs text-[var(--fk-text-secondary)]">
          Versi {profile.versi}
          {profile.diperbarui_oleh ? ` · Oleh ${profile.diperbarui_oleh}` : ""}
        </span>
        {profile.url_halaman ? (
          <span className="text-xs text-[var(--fk-text-secondary)]">
            Landing page: {profile.url_halaman}
          </span>
        ) : null}
      </div>

      <Card>
        <div
          className="fk-table-region"
          tabIndex={0}
          role="region"
          aria-labelledby="profil-table-caption"
        >
          <table className="fk-table text-left text-sm">
            <caption
              id="profil-table-caption"
              className="sr-only"
            >
              Daftar informasi profil perusahaan beserta sumbernya
            </caption>
            <thead>
              <tr className="border-b border-[var(--fk-border-default)] text-xs font-semibold text-[var(--fk-text-secondary)]">
                <th scope="col" className="py-3 pr-4">
                  Informasi
                </th>
                <th scope="col" className="py-3 pr-4">
                  Isi saat ini
                </th>
                <th scope="col" className="py-3 pr-4">
                  Sumber
                </th>
                <th scope="col" className="py-3">
                  Sifat
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--fk-border-default)]">
              {profile.bagian.map((item) => {
                const isMissing = item.nilai.startsWith("Belum diisi");
                return (
                  <tr key={item.kunci}>
                    <th
                      scope="row"
                      data-label="Informasi"
                      className="py-3.5 pr-4 font-semibold text-[var(--fk-text-primary)]"
                    >
                      {item.label}
                    </th>
                    <td
                      data-label="Isi saat ini"
                      className={`py-3.5 pr-4 ${
                        isMissing
                          ? "italic text-[var(--fk-text-secondary)]"
                          : "text-[var(--fk-text-primary)]"
                      }`}
                    >
                      {item.nilai}
                    </td>
                    <td data-label="Sumber" className="py-3.5 pr-4 text-[var(--fk-text-secondary)]">
                      {item.sumber}
                    </td>
                    <td data-label="Sifat" className="py-3.5">
                      <Badge tone={item.wajib ? "plan" : "neutral"}>
                        {item.wajib ? "Wajib" : "Opsional"}
                      </Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
