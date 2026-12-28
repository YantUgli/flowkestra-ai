"use client";

import { MOCK_ERROR_SAMPLE } from "@/api/mock";
import { useAppState } from "@/komponen/AppContext";
import { IconSparkle } from "@/komponen/icons";
import { Badge, Button, Card, DataStateView, PageHeader, RoleNotice } from "@/komponen/ui";

export function ProfilView() {
  const {
    activeRole,
    profile,
    toggleProfileConfirm,
    setOnboardingOpen,
    runCopilotPrompt,
    viewMode,
    setViewMode,
  } = useAppState();
  const isOwner = activeRole === "owner";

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
              <IconSparkle className="h-4 w-4" />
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
        actionLabel="mengonfirmasi profil perusahaan"
      />

      <div className="mb-5 flex flex-wrap items-center gap-3 text-sm text-[var(--fk-text-secondary)]">
        <Badge tone={profile.status === "dikonfirmasi" ? "growth" : "neutral"}>
          {profile.status === "dikonfirmasi" ? "Terkonfirmasi" : "Draf"}
        </Badge>
        <span className="font-numeric text-xs">
          Versi {profile.versi}
          {profile.diperbarui_oleh ? ` · ${profile.diperbarui_oleh}` : ""}
        </span>
        {profile.url_halaman ? (
          <span className="text-xs">{profile.url_halaman}</span>
        ) : null}
      </div>

      <Card className="p-0 sm:p-0">
        <div
          className="fk-table-region px-5 py-2 sm:px-6"
          tabIndex={0}
          role="region"
          aria-labelledby="profil-table-caption"
        >
          <table className="fk-table text-left text-sm">
            <caption id="profil-table-caption" className="sr-only">
              Daftar informasi profil bisnis dan sumbernya
            </caption>
            <thead>
              <tr className="border-b border-[var(--fk-border-default)] text-xs font-semibold text-[var(--fk-text-secondary)]">
                <th scope="col" className="py-3.5 pr-4">
                  Informasi
                </th>
                <th scope="col" className="py-3.5 pr-4">
                  Isi
                </th>
                <th scope="col" className="py-3.5 pr-4">
                  Sumber
                </th>
                <th scope="col" className="py-3.5">
                  Status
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
                      className="py-4 pr-4 font-semibold text-[var(--fk-text-primary)]"
                    >
                      {item.label}
                    </th>
                    <td
                      data-label="Isi"
                      className={`py-4 pr-4 ${
                        isMissing
                          ? "text-[var(--fk-text-secondary)]"
                          : "text-[var(--fk-text-primary)]"
                      }`}
                    >
                      {item.nilai}
                    </td>
                    <td
                      data-label="Sumber"
                      className="py-4 pr-4 text-[var(--fk-text-secondary)]"
                    >
                      {item.sumber}
                    </td>
                    <td data-label="Status" className="py-4">
                      {isMissing && item.wajib ? (
                        <Badge tone="alert">Belum lengkap</Badge>
                      ) : (
                        <Badge tone={isMissing ? "neutral" : "growth"}>
                          {isMissing ? "Opsional" : "Terisi"}
                        </Badge>
                      )}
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
