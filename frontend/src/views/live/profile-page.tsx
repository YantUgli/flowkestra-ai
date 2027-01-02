import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  Globe,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { LiveApiError } from "@/live/client.ts";
import {
  canEditProfile,
  diffProfileForm,
  EMPTY_VALUE_LABEL,
  formatDateId,
  getErrorMessage,
  getFieldLabel,
  hasChanges,
  profileToFormState,
  type ProductFormRow,
  type ProfileFormState,
} from "@/live/forms.ts";
import { liveClient } from "@/live/session.ts";
import type { LiveRole, ProfileResponse } from "@/live/types.ts";
import { useLiveResource, useLiveSession } from "@/live/use-live.ts";
import {
  LiveErrorState,
  LiveLoadingBlock,
  LiveNoSessionState,
  LivePageShell,
  ProfileStatusBadge,
  StreamStepsPanel,
  type StreamStepItem,
} from "./components/live-page-shell.tsx";

function EstimatedBadge({
  sources,
  field,
}: {
  sources: Record<string, string>;
  field: string;
}) {
  if (sources[field] !== "perkiraan") return null;
  return <Badge variant="outline">Perkiraan AI, cek lagi</Badge>;
}

function ProfileWorkspace({
  role,
  profile,
  onReload,
  onProfileSaved,
}: {
  role: LiveRole;
  profile: ProfileResponse | null;
  onReload: () => void;
  onProfileSaved: (next: ProfileResponse) => void;
}) {
  const urlInputId = useId();
  const editable = canEditProfile(role);
  const sources = profile?.sumber ?? {};

  const [form, setForm] = useState<ProfileFormState>(() =>
    profileToFormState(profile?.isi),
  );
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerErrorFields, setBannerErrorFields] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const [extractUrl, setExtractUrl] = useState(profile?.isi.url_halaman ?? "");
  const [extracting, setExtracting] = useState(false);
  const [extractSteps, setExtractSteps] = useState<StreamStepItem[]>([]);
  const [extractError, setExtractError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const diff = useMemo(
    () => diffProfileForm(profile?.isi, form),
    [profile?.isi, form],
  );
  const dirty = hasChanges(diff.changes) || Object.keys(diff.errors).length > 0;
  const busy = saving || confirming || extracting;

  const clearFieldError = (field: string) => {
    if (serverErrors[field]) {
      setServerErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    setBannerError(null);
    setBannerErrorFields([]);
  };

  const setTextField = (
    field: Exclude<keyof ProfileFormState, "produk">,
    value: string,
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    clearFieldError(field);
  };

  const updateProductRow = (
    index: number,
    key: keyof ProductFormRow,
    value: string,
  ) => {
    setForm((prev) => ({
      ...prev,
      produk: prev.produk.map((row, idx) =>
        idx === index ? { ...row, [key]: value } : row,
      ),
    }));
    clearFieldError("produk");
  };

  const addProductRow = () => {
    setForm((prev) => ({
      ...prev,
      produk: [...prev.produk, { nama: "", harga_normal: "" }],
    }));
    clearFieldError("produk");
  };

  const removeProductRow = (index: number) => {
    setForm((prev) => ({
      ...prev,
      produk: prev.produk.filter((_, idx) => idx !== index),
    }));
    clearFieldError("produk");
  };

  const applyServerError = (err: unknown) => {
    setBannerError(getErrorMessage(err));
    if (err instanceof LiveApiError) {
      if (err.rincian.length > 0) {
        const nextErrors: Record<string, string> = {};
        for (const field of err.rincian) {
          nextErrors[field] = "Wajib dilengkapi sebelum konfirmasi.";
        }
        setServerErrors(nextErrors);
        setBannerErrorFields(err.rincian);
      }
      if (err.status === 409) {
        toast.error(err.pesan);
        onReload();
      }
    }
  };

  const handleSave = async () => {
    if (!editable || busy) return;
    setBannerError(null);
    setBannerErrorFields([]);
    setServerErrors({});

    if (Object.keys(diff.errors).length > 0) {
      setBannerError("Periksa kolom yang ditandai sebelum menyimpan.");
      return;
    }
    if (!hasChanges(diff.changes)) return;

    const wasConfirmed = profile?.status === "dikonfirmasi";
    setSaving(true);
    try {
      const updated = await liveClient().updateProfile(diff.changes);
      toast.success(
        wasConfirmed
          ? "Draf versi baru disimpan. Konfirmasi ulang agar berlaku untuk campaign baru."
          : "Profil perusahaan disimpan.",
      );
      onProfileSaved(updated);
    } catch (err) {
      applyServerError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirm = async () => {
    if (!editable || busy || dirty || !profile || profile.status === "dikonfirmasi") {
      return;
    }
    setBannerError(null);
    setBannerErrorFields([]);
    setServerErrors({});
    setConfirming(true);
    try {
      const updated = await liveClient().confirmProfile();
      toast.success("Profil perusahaan dikonfirmasi.");
      onProfileSaved(updated);
    } catch (err) {
      applyServerError(err);
    } finally {
      setConfirming(false);
    }
  };

  const handleExtract = async () => {
    if (!editable || busy || dirty) return;
    const trimmedUrl = extractUrl.trim();
    if (trimmedUrl === "") {
      setExtractError("Masukkan alamat halaman web terlebih dahulu.");
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setExtractError(null);
    setExtractSteps([]);
    setExtracting(true);

    try {
      await liveClient().extractProfile(
        trimmedUrl,
        (event) => {
          if (event.event === "langkah") {
            setExtractSteps((prev) => [...prev, event.data]);
          }
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      toast.success("Data halaman web selesai diambil.");
      onReload();
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setExtractSteps([]);
      setExtractError(getErrorMessage(err));
      if (err instanceof LiveApiError && err.status === 409) {
        onReload();
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setExtracting(false);
    }
  };

  const fieldError = (field: string): string | undefined =>
    diff.errors[field] ?? serverErrors[field];

  const confirmDisabled =
    !editable ||
    busy ||
    dirty ||
    !profile ||
    profile.status === "dikonfirmasi";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-serif text-3xl font-semibold tracking-tight">
            Profil perusahaan
          </h1>
          <p className="text-sm text-muted-foreground">
            Acuan produk, batas diskon, dan gaya bahasa untuk semua campaign baru.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {profile ? (
            <>
              <ProfileStatusBadge status={profile.status} />
              <Badge variant="outline">Versi {profile.versi}</Badge>
            </>
          ) : (
            <Badge variant="outline">{EMPTY_VALUE_LABEL}</Badge>
          )}
        </div>
      </div>

      {profile?.dikonfirmasi_pada && (
        <p className="text-xs text-muted-foreground">
          Dikonfirmasi pada {formatDateId(profile.dikonfirmasi_pada)}. Mengubah profil ini akan membuat versi draf baru yang perlu dikonfirmasi lagi.
        </p>
      )}

      {!editable && (
        <Alert>
          <AlertCircle />
          <AlertDescription>
            Hanya Owner yang dapat mengubah, mengekstrak dari web, atau mengonfirmasi profil perusahaan.
          </AlertDescription>
        </Alert>
      )}

      <Card className="gap-4 py-5">
        <CardHeader className="px-4 pb-0 sm:px-6">
          <CardTitle className="text-base font-semibold">
            Isi dari halaman web
          </CardTitle>
          <CardDescription className="text-xs">
            AI membaca halaman web Anda untuk membantu mengisi nama, produk, pembeli utama, dan gaya bahasa.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 px-4 sm:px-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleExtract();
            }}
            className="space-y-2"
          >
            <Label htmlFor={urlInputId}>Alamat halaman web</Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id={urlInputId}
                type="url"
                value={extractUrl}
                onChange={(e) => {
                  setExtractUrl(e.target.value);
                  if (extractError) setExtractError(null);
                }}
                placeholder="https://contoh-usaha.id"
                disabled={!editable || busy || dirty}
                className="bg-background"
              />
              <Button
                type="submit"
                variant="outline"
                disabled={!editable || busy || dirty}
                className="shrink-0 cursor-pointer"
              >
                {extracting ? (
                  <Spinner className="size-3.5" />
                ) : (
                  <Globe className="size-3.5" />
                )}
                Ambil data
              </Button>
            </div>
            {editable && dirty && (
              <p className="text-xs text-muted-foreground">
                Simpan perubahan dulu.
              </p>
            )}
          </form>

          {extractError && (
            <Alert variant="destructive">
              <AlertDescription className="break-words">
                {extractError}
              </AlertDescription>
            </Alert>
          )}

          <StreamStepsPanel
            title={
              extracting
                ? "Sedang membaca halaman web..."
                : "Proses pembacaan selesai"
            }
            steps={extractSteps}
            running={extracting}
          />
        </CardContent>
      </Card>

      <Card className="gap-5 py-5">
        <CardHeader className="px-4 pb-0 sm:px-6">
          <CardTitle className="text-base font-semibold">Detail profil</CardTitle>
          <CardDescription className="text-xs">
            Kosongkan kolom untuk menghapus nilainya. Data yang belum diisi ditampilkan kosong sampai Anda simpan.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5 px-4 sm:px-6">
          {bannerError && (
            <Alert variant="destructive">
              <AlertCircle />
              <AlertTitle>Profil belum bisa disimpan atau dikonfirmasi</AlertTitle>
              <AlertDescription className="space-y-1 break-words">
                <p>{bannerError}</p>
                {bannerErrorFields.length > 0 && (
                  <p className="text-xs">
                    Periksa:{" "}
                    {bannerErrorFields
                      .map((field) => getFieldLabel(field, "profile"))
                      .join(", ")}
                  </p>
                )}
              </AlertDescription>
            </Alert>
          )}

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Label htmlFor="profile-nama">Nama perusahaan</Label>
              <EstimatedBadge sources={sources} field="nama" />
            </div>
            <Input
              id="profile-nama"
              value={form.nama}
              onChange={(e) => setTextField("nama", e.target.value)}
              placeholder={EMPTY_VALUE_LABEL}
              disabled={!editable || busy}
              aria-invalid={fieldError("nama") !== undefined}
              className="bg-background"
            />
            {fieldError("nama") && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {fieldError("nama")}
              </p>
            )}
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Label htmlFor="profile-produk-heading">Produk</Label>
                <EstimatedBadge sources={sources} field="produk" />
              </div>
              {editable && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={addProductRow}
                  className="cursor-pointer"
                >
                  <Plus className="size-3.5" />
                  Tambah produk
                </Button>
              )}
            </div>

            <div id="profile-produk-heading" className="space-y-2">
              {form.produk.length === 0 ? (
                <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
                  {EMPTY_VALUE_LABEL}
                </p>
              ) : (
                form.produk.map((row, index) => (
                  <div
                    key={index}
                    className="grid grid-cols-1 gap-2 rounded-lg border bg-muted/20 p-3 sm:grid-cols-[1fr_11rem_auto] sm:items-end"
                  >
                    <div className="min-w-0 space-y-1">
                      <Label htmlFor={`profile-produk-nama-${index}`}>
                        Nama produk {index + 1}
                      </Label>
                      <Input
                        id={`profile-produk-nama-${index}`}
                        value={row.nama}
                        onChange={(e) =>
                          updateProductRow(index, "nama", e.target.value)
                        }
                        placeholder="Contoh: Kopi Arabika 250g"
                        disabled={!editable || busy}
                        aria-invalid={fieldError("produk") !== undefined}
                        className="bg-background"
                      />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <Label htmlFor={`profile-produk-harga-${index}`}>
                        Harga normal (Rp)
                      </Label>
                      <Input
                        id={`profile-produk-harga-${index}`}
                        inputMode="numeric"
                        value={row.harga_normal}
                        onChange={(e) =>
                          updateProductRow(index, "harga_normal", e.target.value)
                        }
                        placeholder="Contoh: 75000"
                        disabled={!editable || busy}
                        aria-invalid={fieldError("produk") !== undefined}
                        className="bg-background"
                      />
                    </div>
                    {editable && (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        disabled={busy}
                        aria-label={`Hapus produk ${index + 1}`}
                        onClick={() => removeProductRow(index)}
                        className="cursor-pointer justify-self-end text-muted-foreground hover:text-destructive sm:justify-self-auto"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    )}
                  </div>
                ))
              )}
            </div>
            {fieldError("produk") && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {fieldError("produk")}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Label htmlFor="profile-pembeli-utama">Pembeli utama</Label>
              <EstimatedBadge sources={sources} field="pembeli_utama" />
            </div>
            <Textarea
              id="profile-pembeli-utama"
              value={form.pembeli_utama}
              onChange={(e) => setTextField("pembeli_utama", e.target.value)}
              placeholder={EMPTY_VALUE_LABEL}
              disabled={!editable || busy}
              aria-invalid={fieldError("pembeli_utama") !== undefined}
              className="min-h-18 bg-background"
            />
            {fieldError("pembeli_utama") && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {fieldError("pembeli_utama")}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Label htmlFor="profile-gaya-bahasa">Gaya bahasa</Label>
              <EstimatedBadge sources={sources} field="gaya_bahasa" />
            </div>
            <Textarea
              id="profile-gaya-bahasa"
              value={form.gaya_bahasa}
              onChange={(e) => setTextField("gaya_bahasa", e.target.value)}
              placeholder={EMPTY_VALUE_LABEL}
              disabled={!editable || busy}
              aria-invalid={fieldError("gaya_bahasa") !== undefined}
              className="min-h-18 bg-background"
            />
            {fieldError("gaya_bahasa") && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {fieldError("gaya_bahasa")}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Label htmlFor="profile-batas-diskon">Batas diskon (%)</Label>
                <EstimatedBadge sources={sources} field="batas_diskon_persen" />
              </div>
              <Input
                id="profile-batas-diskon"
                inputMode="numeric"
                value={form.batas_diskon_persen}
                onChange={(e) =>
                  setTextField("batas_diskon_persen", e.target.value)
                }
                placeholder="0 - 100"
                disabled={!editable || busy}
                aria-invalid={fieldError("batas_diskon_persen") !== undefined}
                className="bg-background"
              />
              {fieldError("batas_diskon_persen") && (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {fieldError("batas_diskon_persen")}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Label htmlFor="profile-no-wa">Nomor WhatsApp</Label>
                <EstimatedBadge sources={sources} field="no_wa" />
              </div>
              <Input
                id="profile-no-wa"
                value={form.no_wa}
                onChange={(e) => setTextField("no_wa", e.target.value)}
                placeholder="Contoh: 08123456789"
                disabled={!editable || busy}
                aria-invalid={fieldError("no_wa") !== undefined}
                className="bg-background"
              />
              {fieldError("no_wa") && (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {fieldError("no_wa")}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Label htmlFor="profile-manfaat">
                Manfaat yang boleh diklaim
              </Label>
              <EstimatedBadge sources={sources} field="manfaat_boleh_diklaim" />
            </div>
            <Textarea
              id="profile-manfaat"
              value={form.manfaat_boleh_diklaim}
              onChange={(e) =>
                setTextField("manfaat_boleh_diklaim", e.target.value)
              }
              placeholder="Satu manfaat per baris"
              disabled={!editable || busy}
              aria-invalid={fieldError("manfaat_boleh_diklaim") !== undefined}
              className="min-h-24 bg-background"
            />
            <p className="text-xs text-muted-foreground">Tulis satu poin per baris.</p>
            {fieldError("manfaat_boleh_diklaim") && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {fieldError("manfaat_boleh_diklaim")}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Label htmlFor="profile-kata-terlarang">Kata terlarang</Label>
              <EstimatedBadge sources={sources} field="kata_terlarang" />
            </div>
            <Textarea
              id="profile-kata-terlarang"
              value={form.kata_terlarang}
              onChange={(e) => setTextField("kata_terlarang", e.target.value)}
              placeholder="Satu kata atau frasa per baris"
              disabled={!editable || busy}
              aria-invalid={fieldError("kata_terlarang") !== undefined}
              className="min-h-24 bg-background"
            />
            <p className="text-xs text-muted-foreground">Tulis satu poin per baris.</p>
            {fieldError("kata_terlarang") && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {fieldError("kata_terlarang")}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Label htmlFor="profile-url-halaman">Alamat halaman</Label>
              <EstimatedBadge sources={sources} field="url_halaman" />
            </div>
            <Input
              id="profile-url-halaman"
              type="url"
              value={form.url_halaman}
              onChange={(e) => setTextField("url_halaman", e.target.value)}
              placeholder="https://contoh-usaha.id"
              disabled={!editable || busy}
              aria-invalid={fieldError("url_halaman") !== undefined}
              className="bg-background"
            />
            {fieldError("url_halaman") && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {fieldError("url_halaman")}
              </p>
            )}
          </div>

          {editable && (
            <div className="space-y-2 border-t pt-4">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={
                    busy ||
                    !hasChanges(diff.changes) ||
                    Object.keys(diff.errors).length > 0
                  }
                  onClick={() => void handleSave()}
                  className="cursor-pointer"
                >
                  {saving ? (
                    <Spinner className="size-3.5" />
                  ) : (
                    <Save className="size-3.5" />
                  )}
                  Simpan
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={confirmDisabled}
                  onClick={() => void handleConfirm()}
                  className="cursor-pointer"
                >
                  {confirming ? (
                    <Spinner className="size-3.5" />
                  ) : (
                    <CheckCircle2 className="size-3.5" />
                  )}
                  Konfirmasi profil
                </Button>
              </div>
              {dirty && (
                <p className="text-xs text-muted-foreground">
                  Simpan perubahan dulu.
                </p>
              )}
              {!dirty && !profile && (
                <p className="text-xs text-muted-foreground">
                  Isi dan simpan profil sebelum mengonfirmasi.
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function LiveProfileContent({
  companyId,
  role,
}: {
  companyId: string;
  role: LiveRole;
}) {
  const [formRev, setFormRev] = useState(0);
  const resource = useLiveResource<ProfileResponse | null>(
    () => liveClient().getProfile(),
    [companyId, role],
  );

  if (resource.loading && resource.data === null && !resource.error) {
    return (
      <div className="space-y-6">
        <h1 className="font-serif text-3xl font-semibold tracking-tight">
          Profil perusahaan
        </h1>
        <LiveLoadingBlock rows={4} />
      </div>
    );
  }

  if (resource.error) {
    return (
      <div className="space-y-6">
        <h1 className="font-serif text-3xl font-semibold tracking-tight">
          Profil perusahaan
        </h1>
        <LiveErrorState
          message={getErrorMessage(resource.error)}
          onRetry={resource.reload}
        />
      </div>
    );
  }

  const profile = resource.data;
  const formKey = `${companyId}:${role}:${profile?.id ?? "none"}:${profile?.versi ?? 0}:${profile?.status ?? "none"}:${formRev}`;

  return (
    <ProfileWorkspace
      key={formKey}
      role={role}
      profile={profile}
      onReload={() => {
        setFormRev((rev) => rev + 1);
        resource.reload();
      }}
      onProfileSaved={(next) => {
        resource.setData(next);
        setFormRev((rev) => rev + 1);
      }}
    />
  );
}

export default function LiveProfilePage() {
  const { workspaceId } = useParams();
  const session = useLiveSession();

  return (
    <LivePageShell
      breadcrumbs={[
        {
          label: session?.perusahaan.nama ?? "Ruang Demo",
          to: workspaceId ? `/w/${workspaceId}` : undefined,
        },
        { label: "Profil perusahaan" },
      ]}
      role={session?.peran}
    >
      {!session ? (
        <LiveNoSessionState />
      ) : (
        <LiveProfileContent
          key={`${session.perusahaan.id}:${session.peran}`}
          companyId={session.perusahaan.id}
          role={session.peran}
        />
      )}
    </LivePageShell>
  );
}
