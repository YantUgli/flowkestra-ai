"use client";

import { useMemo, useState, type FormEvent } from "react";
import { ASSET_STATUS_META, MOCK_ERROR_SAMPLE } from "@/api/mock";
import type { AssetItem, BriefResponse } from "@/api/types";
import {
  evaluateCaptionGuardrails,
  type CaptionPlatform,
} from "@/api/workspaceHelpers";
import { useAppState } from "@/komponen/AppContext";
import { IconCopy, IconPlus } from "@/komponen/icons";
import { AnimatedCheckmark } from "@/komponen/motionPrimitives";
import { TransitionLink } from "@/komponen/TransitionLink";
import {
  Badge,
  Button,
  Card,
  DataStateView,
  PageHeader,
  RoleNotice,
  StatusBanner,
  WorkspaceTabs,
} from "@/komponen/ui";
import { ContentCalendarPanel, PromoCatalogPanel } from "./MarketingModulesPanel";
import { MarketingWidgetPanel } from "./MarketingWidgetPanel";

const PLATFORMS: { key: CaptionPlatform; label: string }[] = [
  { key: "instagram", label: "Instagram" },
  { key: "tiktok", label: "TikTok" },
  { key: "whatsapp", label: "WhatsApp" },
];

const CAPTION_STEPS = [
  { code: "ditahan", label: "Ditahan", desc: "Melanggar minimal satu aturan brief." },
  {
    code: "lolos",
    label: "Lolos pemeriksaan",
    desc: "Sesuai brief, menunggu persetujuan Marketing.",
  },
  {
    code: "disetujui",
    label: "Disetujui",
    desc: "Siap diunggah manual ke media sosial.",
  },
  {
    code: "dipakai",
    label: "Sudah dipakai",
    desc: "Sudah dicatat diunggah oleh tim.",
  },
] as const;

function CaptionWorkspacePanel({
  captionAsset,
  isMarketing,
  hasApprovedBrief,
  refBrief,
  briefDiskonPersen,
  kodePromo,
  kataTerlarangCsv,
  onCheck,
  onApprove,
  onMarkUsed,
  onCopy,
  copied,
  onAskAiFix,
}: {
  captionAsset: AssetItem;
  isMarketing: boolean;
  hasApprovedBrief: boolean;
  refBrief: BriefResponse | null;
  briefDiskonPersen: number | null;
  kodePromo: string | null;
  kataTerlarangCsv: string;
  onCheck: (isi: string, diskon: number) => { ok: boolean; error?: string };
  onApprove: () => void;
  onMarkUsed: () => void;
  onCopy: (text: string) => void;
  copied: boolean;
  onAskAiFix: () => void;
}) {
  const [textDraft, setTextDraft] = useState(captionAsset.isi);
  const [discountDraft, setDiscountDraft] = useState(String(captionAsset.diskon_persen));
  const [platform, setPlatform] = useState<CaptionPlatform>("instagram");

  const parsedDiscount = Number(discountDraft);
  const liveGuardrail = useMemo(
    () =>
      evaluateCaptionGuardrails({
        isi: textDraft,
        diskonPersen: Number.isFinite(parsedDiscount) ? parsedDiscount : 0,
        briefDiskonPersen,
        kodePromo,
        kataTerlarangCsv,
        platform,
        brief: refBrief,
        enforceApprovedBrief: true,
      }),
    [
      briefDiskonPersen,
      kataTerlarangCsv,
      kodePromo,
      parsedDiscount,
      platform,
      refBrief,
      textDraft,
    ],
  );

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    onCheck(textDraft, Number(discountDraft));
  }

  return (
    <div className="grid gap-5 2xl:grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)]">
      <Card>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2 border-b border-[var(--fk-border-default)] pb-3.5">
          <div>
            <h2 className="text-[15px] font-semibold text-[var(--fk-text-primary)]">
              Caption campaign
            </h2>
            <p className="font-numeric mt-0.5 text-xs text-[var(--fk-text-secondary)]">
              Acuan brief v{captionAsset.brief_versi}
            </p>
          </div>
          <Badge tone={ASSET_STATUS_META[captionAsset.status].tone}>
            {ASSET_STATUS_META[captionAsset.status].label}
          </Badge>
        </div>

        {captionAsset.pelanggaran.length > 0 ? (
          <div
            role="alert"
            className="mb-4 flex flex-col gap-3 rounded-[8px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] p-3.5 text-[13px] text-[var(--fk-red-700)] sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <p className="font-semibold">Alasan caption ditahan</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs">
                {captionAsset.pelanggaran.map((violation) => (
                  <li key={violation.aturan}>
                    <span className="font-numeric font-medium">{violation.aturan}</span>:{" "}
                    {violation.pesan}
                  </li>
                ))}
              </ul>
            </div>
            <Button
              variant="ai"
              className="min-h-[34px] shrink-0 px-3 text-xs sm:min-h-[32px]"
              onClick={onAskAiFix}
            >
              Perbaiki ke 10% (AI)
            </Button>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="caption-text"
                className="block text-[13px] font-semibold text-[var(--fk-text-primary)]"
              >
                Teks caption
              </label>
              <span
                className={`font-numeric text-xs ${
                  liveGuardrail.charCount > liveGuardrail.charLimit
                    ? "font-semibold text-[var(--fk-red-700)]"
                    : "text-[var(--fk-text-secondary)]"
                }`}
              >
                {liveGuardrail.charCount} / {liveGuardrail.charLimit} karakter
              </span>
            </div>
            <textarea
              id="caption-text"
              rows={5}
              value={textDraft}
              onChange={(event) => setTextDraft(event.target.value)}
              disabled={!isMarketing}
              className="mt-1.5 w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3 text-[13px] leading-relaxed text-[var(--fk-text-primary)] focus:bg-[var(--fk-bg-card)] disabled:opacity-70"
            />
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <label
                htmlFor="caption-discount"
                className="block text-[13px] font-semibold text-[var(--fk-text-primary)]"
              >
                Diskon yang ditulis di caption (%)
              </label>
              <input
                id="caption-discount"
                type="number"
                min={0}
                max={100}
                step={1}
                value={discountDraft}
                onChange={(event) => setDiscountDraft(event.target.value)}
                disabled={!isMarketing}
                className="font-numeric mt-1.5 min-h-[40px] w-full max-w-[160px] rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px] text-[var(--fk-text-primary)] disabled:bg-[var(--fk-bg-secondary)]"
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              className="min-h-[40px] gap-1.5 px-3 text-xs sm:min-h-[36px]"
              onClick={() => onCopy(textDraft)}
            >
              {copied ? (
                <AnimatedCheckmark className="h-3.5 w-3.5 text-[var(--fk-green-text)]" />
              ) : (
                <IconCopy className="h-3.5 w-3.5" />
              )}
              {copied ? "Disalin" : "Salin teks"}
            </Button>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <Button type="submit" variant="secondary" disabled={!isMarketing}>
              Simpan dan periksa ulang
            </Button>
            <Button
              variant="primary"
              disabled={
                !isMarketing ||
                !hasApprovedBrief ||
                captionAsset.status === "ditahan" ||
                captionAsset.status === "dipakai"
              }
              onClick={onApprove}
            >
              Setujui caption
            </Button>
            <Button
              variant="secondary"
              disabled={!isMarketing || !hasApprovedBrief || captionAsset.status !== "disetujui"}
              onClick={onMarkUsed}
            >
              Tandai sudah diunggah
            </Button>
          </div>
        </form>
      </Card>

      <div className="space-y-4">
        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
                Inspektor Guardrail (Live)
              </h2>
              <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                Diperiksa langsung saat Anda mengetik draf.
              </p>
            </div>
            <Badge tone={liveGuardrail.allPass ? "growth" : "alert"}>
              {liveGuardrail.allPass ? "Siap disimpan" : "Perlu revisi"}
            </Badge>
          </div>

          <ul className="divide-y divide-[var(--fk-border-default)] text-[13px]">
            {liveGuardrail.checks.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="font-medium text-[var(--fk-text-primary)]">{item.label}</p>
                  <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                    {item.detail}
                  </p>
                </div>
                <Badge tone={item.pass ? "growth" : "alert"}>
                  {item.pass ? "Lolos" : "Cek"}
                </Badge>
              </li>
            ))}
          </ul>
        </Card>

        <Card flat>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
              Pratinjau platform
            </h2>
            <div
              role="group"
              aria-label="Pilih pratinjau platform caption"
              className="inline-flex rounded-[7px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-0.5"
            >
              {PLATFORMS.map((item) => {
                const active = platform === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setPlatform(item.key)}
                    className={`fk-interactive min-h-[28px] whitespace-nowrap rounded-[5px] px-2.5 text-xs font-medium ${
                      active
                        ? "bg-[var(--fk-bg-subtle)] text-[var(--fk-text-primary)]"
                        : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-3.5 text-[13px]">
            <p className="mb-1.5 text-xs font-semibold text-[var(--fk-text-secondary)]">
              {platform === "instagram"
                ? "@brandcontoh · Postingan feed"
                : platform === "tiktok"
                  ? "@brandcontoh · Deskripsi video"
                  : "Pesan broadcast WhatsApp"}
            </p>
            <p className="whitespace-pre-wrap break-words leading-relaxed text-[var(--fk-text-primary)]">
              {textDraft.trim() || "Teks caption masih kosong."}
            </p>
          </div>
        </Card>

        <Card flat>
          <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
            Alur status aset
          </h2>
          <ol className="mt-3 divide-y divide-[var(--fk-border-default)] text-xs">
            {CAPTION_STEPS.map((step, index) => {
              const current = captionAsset.status === step.code;
              return (
                <li key={step.code} className="flex gap-2.5 py-2.5 first:pt-0 last:pb-0">
                  <span
                    className={`font-numeric flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                      current
                        ? "bg-[var(--fk-blue-600)] text-white"
                        : "bg-[var(--fk-bg-card)] text-[var(--fk-text-secondary)]"
                    }`}
                  >
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={`font-semibold ${
                        current ? "text-[var(--fk-blue-700)]" : "text-[var(--fk-text-primary)]"
                      }`}
                    >
                      {step.label}
                    </p>
                    <p className="text-[var(--fk-text-secondary)]">{step.desc}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </Card>
      </div>
    </div>
  );
}

export function CaptionView() {
  const {
    activeRole,
    setActiveRole,
    mvpFocusMode,
    briefs,
    activeBriefIndex,
    profile,
    captionAsset,
    captionAssets,
    activeCaptionId,
    selectCaptionAsset,
    createCaptionAsset,
    updateCaption,
    advanceCaptionStatus,
    pushToast,
    runCopilotPrompt,
    viewMode,
    apiMode,
    liveBusyLabel,
    generateCaptionWithAi,
    setViewMode,
  } = useAppState();
  const [errorText, setErrorText] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<"caption" | "widget" | "kalender" | "promo">(
    "caption",
  );

  const isMarketing = activeRole === "marketing";
  const approvedBrief = briefs.find((b) => b.status === "disetujui") ?? null;
  const currentBrief = approvedBrief ?? briefs[activeBriefIndex] ?? briefs[0] ?? null;
  const hasApprovedBrief = Boolean(approvedBrief);
  const kataTerlarangCsv =
    profile.bagian.find((b) => b.kunci === "kata_terlarang")?.nilai ?? "";

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Caption konten (TOFU)"
          description="Caption diperiksa terhadap brief sebelum dapat disetujui dan diunggah manual."
        />
        <DataStateView
          mode={viewMode}
          title="caption konten"
          loadingLabel="caption dan hasil pemeriksaan"
          emptyTitle="Belum ada caption yang dibuat"
          emptyDescription="Tim Marketing dapat menyusun caption setelah brief berstatus disetujui."
          emptyActionLabel="Kembali ke data contoh"
          onEmptyAction={() => setViewMode("normal")}
          errorCode={MOCK_ERROR_SAMPLE.error.kode}
          errorMessage={MOCK_ERROR_SAMPLE.error.pesan}
          onRetry={() => setViewMode("normal")}
        />
      </>
    );
  }

  function handleCheck(isi: string, parsedDiscount: number) {
    if (!Number.isFinite(parsedDiscount) || parsedDiscount < 0 || parsedDiscount > 100) {
      setErrorText("Masukkan angka diskon antara 0 sampai 100.");
      return { ok: false, error: "Diskon tidak valid." };
    }
    setErrorText(null);
    const res = updateCaption(isi, parsedDiscount);
    if (!res.ok) {
      setErrorText(res.error ?? "Caption gagal diperiksa.");
      return res;
    }
    return { ok: true };
  }

  function handleApprove() {
    const res = advanceCaptionStatus("disetujui");
    setErrorText(res.ok ? null : (res.error ?? "Caption belum dapat disetujui."));
  }

  function handleMarkUsed() {
    const res = advanceCaptionStatus("dipakai");
    setErrorText(res.ok ? null : (res.error ?? "Caption belum dapat ditandai dipakai."));
  }

  function handleCopy(text: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(text);
    }
    setCopied(true);
    pushToast("Teks caption disalin ke papan klip.");
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <>
      <PageHeader
        title="Studio: Caption & Tautan"
        description="Caption diperiksa penuh terhadap aturan P-01 sampai P-08 dari brief yang disetujui Owner."
        actions={
          <>
            <TransitionLink
              href="/evaluasi"
              className="fk-interactive inline-flex h-10 items-center whitespace-nowrap rounded-[var(--fk-radius-control)] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3.5 text-[13px] font-medium text-[var(--fk-text-primary)] hover:border-[var(--fk-border-strong)] hover:bg-[var(--fk-bg-secondary)] sm:h-9"
            >
              Kelola tautan campaign
            </TransitionLink>
            <Button
              variant="ai"
              disabled={!isMarketing || Boolean(liveBusyLabel)}
              onClick={() => {
                if (apiMode === "live") {
                  void generateCaptionWithAi();
                  return;
                }
                runCopilotPrompt(
                  "/caption",
                  "Perbaiki draf caption agar sesuai diskon campaign aktif",
                );
              }}
            >
              {apiMode === "live" ? "Buat caption pakai AI" : "Perbaiki pakai AI"}
            </Button>
          </>
        }
      />

      {!hasApprovedBrief ? (
        <StatusBanner
          tone="warning"
          action={
            <TransitionLink
              href="/persetujuan"
              className="fk-interactive inline-flex h-8 items-center rounded-[var(--fk-radius-control)] border border-[var(--fk-amber-200)] bg-[var(--fk-bg-card)] px-3 text-xs font-medium text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-secondary)]"
            >
              Buka Persetujuan
            </TransitionLink>
          }
        >
          Brief campaign aktif belum disetujui Owner. Persetujuan dan unggah caption dibuka setelah brief disetujui.
        </StatusBanner>
      ) : null}

      <RoleNotice
        activeRole={activeRole}
        allowedRoles={["marketing", "owner"]}
        actionLabel="mengubah caption, jadwal konten, atau kode promo"
        onSwitchRole={setActiveRole}
      />

      <WorkspaceTabs
        idPrefix="marketing"
        label="Modul Tim Marketing"
        activeTab={mvpFocusMode ? "caption" : activeTab}
        onChange={setActiveTab}
        tabs={
          mvpFocusMode
            ? [{ key: "caption", label: "Caption (TOFU)" }]
            : [
                { key: "caption", label: "Caption (TOFU)" },
                { key: "widget", label: "Widget & UTM" },
                { key: "kalender", label: "Kalender" },
                { key: "promo", label: "Promo" },
              ]
        }
      />

      {activeTab === "widget" ? (
        <div key="widget" className="fk-tab-panel" role="tabpanel" aria-labelledby="marketing-tab-widget">
          <MarketingWidgetPanel />
        </div>
      ) : activeTab === "kalender" ? (
        <div key="kalender" className="fk-tab-panel" role="tabpanel" aria-labelledby="marketing-tab-kalender">
          <ContentCalendarPanel />
        </div>
      ) : activeTab === "promo" ? (
        <div key="promo" className="fk-tab-panel" role="tabpanel" aria-labelledby="marketing-tab-promo">
          <PromoCatalogPanel />
        </div>
      ) : (
        <>

      {errorText ? (
        <div
          role="alert"
          className="mb-5 rounded-[8px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] px-4 py-2.5 text-[13px] text-[var(--fk-red-700)]"
        >
          {errorText}
        </div>
      ) : null}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Daftar caption dalam campaign"
          className="inline-flex flex-wrap gap-1 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)] p-0.5"
        >
          {captionAssets.map((item, idx) => {
            const active = item.id === activeCaptionId;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectCaptionAsset(item.id)}
                className={`fk-interactive inline-flex min-h-[30px] items-center gap-1.5 rounded-[6px] px-2.5 text-xs font-medium ${
                  active
                    ? "bg-[var(--fk-bg-card)] text-[var(--fk-text-primary)]"
                    : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
                }`}
              >
                <span>Caption #{idx + 1}</span>
                <span className="text-[11px] opacity-80">
                  ({ASSET_STATUS_META[item.status].label})
                </span>
              </button>
            );
          })}
        </div>
        <Button
          variant="secondary"
          disabled={!isMarketing}
          className="min-h-[32px] gap-1 px-2.5 text-xs sm:min-h-[30px]"
          onClick={() => {
            const res = createCaptionAsset();
            if (!res.ok) setErrorText(res.error ?? "Gagal menambah slot caption.");
          }}
        >
          <IconPlus className="h-3.5 w-3.5" />
          Tambah caption
        </Button>
      </div>

      <CaptionWorkspacePanel
        key={`${captionAsset.id}|${captionAsset.isi}|${captionAsset.diskon_persen}|${currentBrief?.status ?? "none"}`}
        captionAsset={captionAsset}
        isMarketing={isMarketing}
        hasApprovedBrief={hasApprovedBrief}
        refBrief={currentBrief}
        briefDiskonPersen={currentBrief?.isi.diskon_persen ?? null}
        kodePromo={currentBrief?.isi.kode_promo ?? null}
        kataTerlarangCsv={kataTerlarangCsv}
        onCheck={handleCheck}
        onApprove={handleApprove}
        onMarkUsed={handleMarkUsed}
        onCopy={handleCopy}
        copied={copied}
        onAskAiFix={() =>
          runCopilotPrompt(
            "/caption",
            "Perbaiki draf caption agar sesuai diskon campaign aktif",
          )
        }
      />
        </>
      )}
    </>
  );
}
