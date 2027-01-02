import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ExternalLink, FilePlus2, Save, Send } from "lucide-react";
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
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { LiveApiError } from "@/live/client.ts";
import {
  briefToFormState,
  canCreateVersion,
  canDecide,
  canEditBrief,
  diffBriefForm,
  EMPTY_VALUE_LABEL,
  formatDateId,
  formatRupiah,
  getErrorMessage,
  getFieldLabel,
  getSafeHttpUrl,
  hasChanges,
  type BriefFormState,
} from "@/live/forms.ts";
import { liveClient } from "@/live/session.ts";
import type {
  BriefResponse,
  BriefStatus,
  FindingResponse,
  LiveRole,
} from "@/live/types.ts";
import {
  BriefDecisionPanel,
  type BriefDecisionOutcome,
} from "./brief-decision-panel.tsx";
import { BriefSummary } from "./brief-summary.tsx";
import { ContinueAs } from "./continue-as.tsx";
import {
  BriefStatusBadge,
  LiveErrorState,
  LiveLoadingBlock,
} from "./live-page-shell.tsx";

interface FieldProps {
  id: keyof BriefFormState;
  label: string;
  hint?: string;
  placeholder?: string;
  type?: "text" | "date";
  multiline?: boolean;
  numeric?: boolean;
  value: string;
  error?: string;
  disabled: boolean;
  onChange: (field: keyof BriefFormState, value: string) => void;
}

function BriefField({
  id,
  label,
  hint,
  placeholder,
  type = "text",
  multiline = false,
  numeric = false,
  value,
  error,
  disabled,
  onChange,
}: FieldProps) {
  const inputId = `brief-field-${id}`;
  const errorId = `brief-error-${id}`;
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={inputId}>{label}</Label>
      {multiline ? (
        <Textarea
          id={inputId}
          value={value}
          onChange={(e) => onChange(id, e.target.value)}
          placeholder={placeholder ?? EMPTY_VALUE_LABEL}
          disabled={disabled}
          aria-invalid={error !== undefined}
          aria-describedby={error ? errorId : undefined}
          className="min-h-18 bg-background"
        />
      ) : (
        <Input
          id={inputId}
          type={type}
          inputMode={numeric ? "numeric" : undefined}
          value={value}
          onChange={(e) => onChange(id, e.target.value)}
          placeholder={placeholder ?? EMPTY_VALUE_LABEL}
          disabled={disabled}
          aria-invalid={error !== undefined}
          aria-describedby={error ? errorId : undefined}
          className="bg-background"
        />
      )}
      {hint && !error && (
        <p className="text-xs text-muted-foreground">{hint}</p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function CampaignBriefPanel({
  workspaceId,
  campaignId,
  role,
  brief,
  latestStatus,
  aiWorking,
  onDirtyChange,
  onBriefUpdated,
  onBriefDecided,
  onReloadCampaign,
}: {
  workspaceId: string;
  campaignId: string;
  role: LiveRole;
  brief: BriefResponse | null;
  latestStatus: BriefStatus | null;
  aiWorking: boolean;
  onDirtyChange: (dirty: boolean) => void;
  onBriefUpdated: () => void;
  onBriefDecided: (updated: BriefResponse, outcome: BriefDecisionOutcome) => void;
  onReloadCampaign: () => void;
}) {
  const [form, setForm] = useState<BriefFormState>(() =>
    briefToFormState(brief?.isi),
  );
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerErrorFields, setBannerErrorFields] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [creatingVersion, setCreatingVersion] = useState(false);

  const editable = canEditBrief(role, brief?.status);
  const allowNewVersion = canCreateVersion(role, latestStatus);
  const allowDecide = canDecide(role, brief?.status);

  const diff = useMemo(
    () => diffBriefForm(brief?.isi, form),
    [brief?.isi, form],
  );
  const dirty = hasChanges(diff.changes) || Object.keys(diff.errors).length > 0;
  // The AI writes to the same brief, so manual edits wait until it is done.
  const busy = saving || submitting || creatingVersion || aiWorking;

  const handleChange = (field: keyof BriefFormState, value: string) => {
    const nextForm = { ...form, [field]: value };
    setForm(nextForm);
    setBannerError(null);
    setBannerErrorFields([]);
    if (serverErrors[field]) {
      setServerErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    const nextDiff = diffBriefForm(brief?.isi, nextForm);
    onDirtyChange(
      hasChanges(nextDiff.changes) || Object.keys(nextDiff.errors).length > 0,
    );
  };

  const applyServerError = (err: unknown) => {
    const message = getErrorMessage(err);
    setBannerError(message);
    if (err instanceof LiveApiError) {
      if (err.rincian.length > 0) {
        const nextErrors: Record<string, string> = {};
        for (const field of err.rincian) {
          nextErrors[field] =
            err.kode === "BRIEF_BELUM_LENGKAP"
              ? "Wajib dilengkapi sebelum diajukan."
              : "Periksa nilai kolom ini.";
        }
        setServerErrors(nextErrors);
        setBannerErrorFields(err.rincian);
      }
      if (err.status === 409) {
        // The reload remounts this panel, so the banner alone would vanish.
        toast.error(message);
        onDirtyChange(false);
        onReloadCampaign();
      }
    }
  };

  const handleSave = async () => {
    if (!brief || !editable || busy) return;
    setBannerError(null);
    setBannerErrorFields([]);
    setServerErrors({});

    if (Object.keys(diff.errors).length > 0) {
      setBannerError("Periksa kolom yang ditandai sebelum menyimpan.");
      return;
    }
    if (!hasChanges(diff.changes)) return;

    setSaving(true);
    try {
      await liveClient().updateBrief(brief.id, diff.changes);
      toast.success("Brief disimpan.");
      onDirtyChange(false);
      onBriefUpdated();
    } catch (err) {
      applyServerError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async () => {
    if (!brief || !editable || dirty || !brief.hitungan.bisa_diajukan || busy) {
      return;
    }
    setBannerError(null);
    setBannerErrorFields([]);
    setServerErrors({});
    setSubmitting(true);
    try {
      await liveClient().submitBrief(brief.id);
      toast.success("Brief diajukan ke Owner.");
      onDirtyChange(false);
      onBriefUpdated();
    } catch (err) {
      applyServerError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateVersion = async () => {
    if (!allowNewVersion || busy) return;
    setBannerError(null);
    setBannerErrorFields([]);
    setServerErrors({});
    setCreatingVersion(true);
    try {
      await liveClient().createBriefVersion(campaignId);
      toast.success("Versi brief baru dibuat.");
      onDirtyChange(false);
      onBriefUpdated();
    } catch (err) {
      applyServerError(err);
    } finally {
      setCreatingVersion(false);
    }
  };

  const fieldError = (key: keyof BriefFormState): string | undefined =>
    diff.errors[key] ?? serverErrors[key];

  if (!brief) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Brief campaign</CardTitle>
          <CardDescription>
            Belum ada brief untuk campaign ini.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {role === "kreatif" ? (
            <p className="text-sm text-muted-foreground">
              Gunakan chat AI di samping untuk mulai menyusun brief.
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              Hanya Kreatif yang dapat menyusun brief untuk campaign ini.
            </p>
          )}
        </CardContent>
      </Card>
    );
  }

  const missingCount = brief.hitungan.bagian_kosong.length;
  const profileLimitMissing = bannerErrorFields.includes("batas_diskon_persen");

  const briefCard = (
    <Card className="min-w-0 gap-5 py-5">
      <CardHeader className="px-4 pb-0 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <CardTitle className="text-base font-semibold">
              Brief campaign
            </CardTitle>
            <CardDescription className="text-xs">
              Versi {brief.versi}
              {brief.diputuskan_pada
                ? ` · Diputuskan ${formatDateId(brief.diputuskan_pada)}`
                : ""}
            </CardDescription>
          </div>
          <BriefStatusBadge status={brief.status} />
        </div>
      </CardHeader>

      <CardContent className="space-y-5 px-4 sm:px-6">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div className="rounded-lg border bg-muted/30 px-3 py-2">
            <p className="text-[11px] text-muted-foreground">Harga promo</p>
            <p className="text-sm font-semibold tabular-nums text-foreground">
              {formatRupiah(brief.hitungan.harga_promo)}
            </p>
          </div>
          <div className="rounded-lg border bg-muted/30 px-3 py-2">
            <p className="text-[11px] text-muted-foreground">
              Batas diskon perusahaan
            </p>
            <p className="text-sm font-semibold tabular-nums text-foreground">
              {brief.hitungan.batas_diskon_persen !== null
                ? `${brief.hitungan.batas_diskon_persen}%`
                : EMPTY_VALUE_LABEL}
            </p>
          </div>
          <div className="rounded-lg border bg-muted/30 px-3 py-2">
            <p className="text-[11px] text-muted-foreground">Kelengkapan</p>
            <p className="text-sm font-semibold tabular-nums text-foreground">
              {missingCount === 0
                ? "Semua lengkap"
                : `${missingCount} bagian kosong`}
            </p>
          </div>
        </div>

        {brief.catatan && (
          <Alert>
            <AlertCircle />
            <AlertTitle>Catatan Owner</AlertTitle>
            <AlertDescription className="break-words text-foreground">
              {brief.catatan}
            </AlertDescription>
          </Alert>
        )}

        {bannerError && (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertTitle>Tidak dapat memproses brief</AlertTitle>
            <AlertDescription className="space-y-2 break-words">
              <p>{bannerError}</p>
              {bannerErrorFields.length > 0 && (
                <p className="text-xs">
                  Periksa:{" "}
                  {bannerErrorFields
                    .map((field) => getFieldLabel(field, "brief"))
                    .join(", ")}
                </p>
              )}
              {profileLimitMissing && (
                <Link
                  to={`/w/${workspaceId}/live/profil`}
                  className="inline-flex text-xs font-medium underline underline-offset-4"
                >
                  Buka profil perusahaan
                </Link>
              )}
            </AlertDescription>
          </Alert>
        )}

        {!editable && role !== "kreatif" && (
          <p className="rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
            Hanya Kreatif yang dapat mengubah, mengajukan, atau membuat versi brief baru.
          </p>
        )}
        {!editable && role === "kreatif" && brief.status === "menunggu" && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 px-3 py-2">
            <p className="text-xs text-muted-foreground">
              Brief sedang menunggu keputusan Owner dan tidak bisa diubah sementara.
            </p>
            <ContinueAs role="owner" label="Putuskan sebagai Owner" />
          </div>
        )}
        {!editable && role === "kreatif" && brief.status !== "menunggu" && (
          <p className="rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
            Brief ini sudah terkunci. Buat versi baru jika perlu mengubah isinya.
          </p>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <BriefField
              id="nama_campaign"
              label="Nama campaign"
              value={form.nama_campaign}
              error={fieldError("nama_campaign")}
              disabled={!editable || busy}
              onChange={handleChange}
            />
          </div>
          <div className="sm:col-span-2">
            <BriefField
              id="tujuan"
              label="Tujuan"
              multiline
              value={form.tujuan}
              error={fieldError("tujuan")}
              disabled={!editable || busy}
              onChange={handleChange}
            />
          </div>
          <div className="sm:col-span-2">
            <BriefField
              id="audiens"
              label="Audiens"
              multiline
              value={form.audiens}
              error={fieldError("audiens")}
              disabled={!editable || busy}
              onChange={handleChange}
            />
          </div>
          <BriefField
            id="produk"
            label="Produk"
            value={form.produk}
            error={fieldError("produk")}
            disabled={!editable || busy}
            onChange={handleChange}
          />
          <BriefField
            id="kode_promo"
            label="Kode promo"
            value={form.kode_promo}
            error={fieldError("kode_promo")}
            disabled={!editable || busy}
            onChange={handleChange}
          />
          <BriefField
            id="harga_normal"
            label="Harga normal (Rp)"
            numeric
            placeholder="Contoh: 150000"
            value={form.harga_normal}
            error={fieldError("harga_normal")}
            disabled={!editable || busy}
            onChange={handleChange}
          />
          <BriefField
            id="anggaran_rupiah"
            label="Anggaran (Rp)"
            numeric
            placeholder="Contoh: 2000000"
            value={form.anggaran_rupiah}
            error={fieldError("anggaran_rupiah")}
            disabled={!editable || busy}
            onChange={handleChange}
          />
          <BriefField
            id="diskon_persen"
            label="Diskon campaign (%)"
            numeric
            placeholder="Contoh: 10"
            value={form.diskon_persen}
            error={fieldError("diskon_persen")}
            disabled={!editable || busy}
            onChange={handleChange}
          />
          <BriefField
            id="diskon_sales_maks_persen"
            label="Diskon maksimal Sales (%)"
            numeric
            placeholder="Contoh: 15"
            value={form.diskon_sales_maks_persen}
            error={fieldError("diskon_sales_maks_persen")}
            disabled={!editable || busy}
            onChange={handleChange}
          />
          <div className="sm:col-span-2">
            <BriefField
              id="channel"
              label="Channel"
              hint="Pisahkan dengan koma, misalnya: Instagram, WhatsApp."
              placeholder="Contoh: Instagram, TikTok, WhatsApp"
              value={form.channel}
              error={fieldError("channel")}
              disabled={!editable || busy}
              onChange={handleChange}
            />
          </div>
          <BriefField
            id="tanggal_mulai"
            label="Tanggal mulai"
            type="date"
            value={form.tanggal_mulai}
            error={fieldError("tanggal_mulai")}
            disabled={!editable || busy}
            onChange={handleChange}
          />
          <BriefField
            id="tanggal_selesai"
            label="Tanggal selesai"
            type="date"
            value={form.tanggal_selesai}
            error={fieldError("tanggal_selesai")}
            disabled={!editable || busy}
            onChange={handleChange}
          />
          <BriefField
            id="target_reach"
            label="Target reach"
            numeric
            value={form.target_reach}
            error={fieldError("target_reach")}
            disabled={!editable || busy}
            onChange={handleChange}
          />
          <BriefField
            id="target_klik_wa"
            label="Target klik WhatsApp"
            numeric
            value={form.target_klik_wa}
            error={fieldError("target_klik_wa")}
            disabled={!editable || busy}
            onChange={handleChange}
          />
          <BriefField
            id="target_order"
            label="Target order"
            numeric
            value={form.target_order}
            error={fieldError("target_order")}
            disabled={!editable || busy}
            onChange={handleChange}
          />
        </div>

        {(editable || allowNewVersion) && (
          <div className="space-y-2 border-t pt-4">
            <div className="flex flex-wrap items-center gap-2">
              {editable && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy || !hasChanges(diff.changes) || Object.keys(diff.errors).length > 0}
                    onClick={() => void handleSave()}
                    className="cursor-pointer"
                  >
                    {saving ? <Spinner className="size-3.5" /> : <Save className="size-3.5" />}
                    Simpan
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy || dirty || !brief.hitungan.bisa_diajukan}
                    onClick={() => void handleSubmit()}
                    className="cursor-pointer"
                  >
                    {submitting ? (
                      <Spinner className="size-3.5" />
                    ) : (
                      <Send className="size-3.5" />
                    )}
                    Ajukan ke Owner
                  </Button>
                </>
              )}
              {allowNewVersion && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void handleCreateVersion()}
                  className="cursor-pointer"
                >
                  {creatingVersion ? (
                    <Spinner className="size-3.5" />
                  ) : (
                    <FilePlus2 className="size-3.5" />
                  )}
                  Buat versi baru
                </Button>
              )}
            </div>
            {editable && dirty && (
              <p className="text-xs text-muted-foreground">
                Simpan perubahan brief dulu sebelum mengajukan ke Owner.
              </p>
            )}
            {editable && !dirty && !brief.hitungan.bisa_diajukan && missingCount > 0 && (
              <p className="text-xs text-muted-foreground">
                Lengkapi {missingCount} bagian kosong agar brief bisa diajukan.
              </p>
            )}
          </div>
        )}

      </CardContent>
    </Card>
  );

  if (!allowDecide) {
    return briefCard;
  }

  return (
    <div className="space-y-6">
      <section className="space-y-4 rounded-xl border bg-card p-4 sm:p-6">
        <h2 className="text-base font-semibold">Keputusan Anda</h2>
        <BriefSummary brief={brief} />
        <BriefDecisionPanel
          briefId={brief.id}
          label={`Brief versi ${brief.versi}`}
          onDecided={onBriefDecided}
          onConflict={onReloadCampaign}
        />
      </section>
      {briefCard}
    </div>
  );
}

export function CampaignFindingsCard({
  findings,
  loading,
  error,
  onRetry,
}: {
  findings: FindingResponse[] | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  return (
    <Card className="min-w-0 gap-4 py-5">
      <CardHeader className="px-4 pb-0 sm:px-6">
        <CardTitle className="text-base font-semibold">Temuan riset</CardTitle>
        <CardDescription className="text-xs">
          Fakta dan kutipan sumber yang ditemukan AI selama proses penyusunan brief.
        </CardDescription>
      </CardHeader>
      <CardContent className="px-4 sm:px-6">
        {loading && !findings ? (
          <LiveLoadingBlock rows={2} />
        ) : error ? (
          <LiveErrorState message={error} onRetry={onRetry} />
        ) : !findings || findings.length === 0 ? (
          <Empty className="border py-8">
            <EmptyHeader>
              <EmptyTitle className="text-base">Belum ada temuan riset</EmptyTitle>
              <EmptyDescription>
                Temuan sumber akan muncul di sini setelah AI melakukan riset untuk campaign ini.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="space-y-3">
            {findings.map((item) => {
              const safeUrl = getSafeHttpUrl(item.url);
              return (
                <li
                  key={item.id}
                  className="min-w-0 space-y-2 rounded-lg border bg-muted/20 p-3.5 text-sm"
                >
                  <p className="break-words font-medium text-foreground">
                    {item.pernyataan}
                  </p>
                  {item.kutipan && (
                    <blockquote className="border-l-2 border-border pl-3 text-xs break-words text-muted-foreground">
                      {item.kutipan}
                    </blockquote>
                  )}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge variant="outline">Sumber</Badge>
                    {safeUrl ? (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-w-0 items-center gap-1 break-all text-primary hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        <span className="break-all">{safeUrl}</span>
                        <ExternalLink className="size-3 shrink-0" />
                      </a>
                    ) : (
                      <span className="break-all text-muted-foreground">
                        {item.url || EMPTY_VALUE_LABEL}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
