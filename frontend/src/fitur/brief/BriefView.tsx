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
import { IconCheck, IconPencil, IconPlus } from "@/komponen/icons";
import {
  Badge,
  Button,
  Card,
  DataStateView,
  PageHeader,
  RoleNotice,
  WorkspaceTabs,
} from "@/komponen/ui";
import { BrandKitPanel } from "./BrandKitPanel";
import { LandingPageBuilderPanel } from "./LandingPageBuilderPanel";

export function BriefView() {
  const {
    activeRole,
    setActiveRole,
    products,
    campaigns,
    activeCampaignId,
    selectCampaign,
    createCampaign,
    mvpFocusMode,
    briefs,
    activeBriefIndex,
    setActiveBriefIndex,
    createNewBriefVersion,
    briefChat,
    streamSteps,
    researchFindings,
    fillBriefBudget,
    updateBriefFields,
    sendBriefChat,
    submitBrief,
    runCopilotPrompt,
    viewMode,
    setViewMode,
  } = useAppState();

  const [budgetInput, setBudgetInput] = useState("");
  const [chatDraft, setChatDraft] = useState("");
  const [newCampaignName, setNewCampaignName] = useState("");
  const [showNewCampaignForm, setShowNewCampaignForm] = useState(false);
  const [aiProcessingStep, setAiProcessingStep] = useState<string | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [activeTab, setActiveTab] = useState<"brief" | "landing" | "brandkit">("brief");
  const [errorText, setErrorText] = useState<string | null>(null);

  const brief = briefs[activeBriefIndex] ?? briefs[0];
  const isKreatif = activeRole === "kreatif";
  const isBriefLocked = brief.status !== "draf" && brief.status !== "perlu_revisi";
  const statusMeta = BRIEF_STATUS_META[brief.status];

  const [formState, setFormState] = useState({
    nama_campaign: brief.isi.nama_campaign ?? "",
    produk: brief.isi.produk ?? "",
    tujuan: brief.isi.tujuan ?? "",
    audiens: brief.isi.audiens ?? "",
    harga_normal: String(brief.isi.harga_normal ?? ""),
    diskon_persen: String(brief.isi.diskon_persen ?? ""),
    diskon_sales_maks_persen: String(brief.isi.diskon_sales_maks_persen ?? ""),
    kode_promo: brief.isi.kode_promo ?? "",
    anggaran_rupiah: String(brief.isi.anggaran_rupiah ?? ""),
    tanggal_mulai: brief.isi.tanggal_mulai ?? "",
    tanggal_selesai: brief.isi.tanggal_selesai ?? "",
    target_reach: String(brief.isi.target_reach ?? ""),
    target_klik_wa: String(brief.isi.target_klik_wa ?? ""),
    target_order: String(brief.isi.target_order ?? ""),
  });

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

  function openEditor() {
    setFormState({
      nama_campaign: brief.isi.nama_campaign ?? "",
      produk: brief.isi.produk ?? "",
      tujuan: brief.isi.tujuan ?? "",
      audiens: brief.isi.audiens ?? "",
      harga_normal: String(brief.isi.harga_normal ?? ""),
      diskon_persen: String(brief.isi.diskon_persen ?? ""),
      diskon_sales_maks_persen: String(brief.isi.diskon_sales_maks_persen ?? ""),
      kode_promo: brief.isi.kode_promo ?? "",
      anggaran_rupiah: String(brief.isi.anggaran_rupiah ?? ""),
      tanggal_mulai: brief.isi.tanggal_mulai ?? "",
      tanggal_selesai: brief.isi.tanggal_selesai ?? "",
      target_reach: String(brief.isi.target_reach ?? ""),
      target_klik_wa: String(brief.isi.target_klik_wa ?? ""),
      target_order: String(brief.isi.target_order ?? ""),
    });
    setErrorText(null);
    setEditMode(true);
  }

  function handleSaveFullBrief(event: FormEvent) {
    event.preventDefault();
    const parseOptNum = (v: string) => {
      const cleaned = v.replace(/[^\d]/g, "");
      return cleaned ? Number(cleaned) : null;
    };
    const res = updateBriefFields({
      nama_campaign: formState.nama_campaign.trim() || null,
      produk: formState.produk.trim() || null,
      tujuan: formState.tujuan.trim() || null,
      audiens: formState.audiens.trim() || null,
      harga_normal: parseOptNum(formState.harga_normal),
      diskon_persen: parseOptNum(formState.diskon_persen),
      diskon_sales_maks_persen: parseOptNum(formState.diskon_sales_maks_persen),
      kode_promo: formState.kode_promo.trim().toUpperCase() || null,
      anggaran_rupiah: parseOptNum(formState.anggaran_rupiah),
      tanggal_mulai: formState.tanggal_mulai.trim() || null,
      tanggal_selesai: formState.tanggal_selesai.trim() || null,
      target_reach: parseOptNum(formState.target_reach),
      target_klik_wa: parseOptNum(formState.target_klik_wa),
      target_order: parseOptNum(formState.target_order),
    });
    if (!res.ok) {
      setErrorText(res.error ?? "Gagal menyimpan perubahan brief.");
      return;
    }
    setErrorText(null);
    setEditMode(false);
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

  function handleCreateCampaign(event: FormEvent) {
    event.preventDefault();
    createCampaign(newCampaignName);
    setNewCampaignName("");
    setShowNewCampaignForm(false);
    setEditMode(false);
    setErrorText(null);
  }

  function handleNewVersion() {
    const res = createNewBriefVersion();
    if (!res.ok) {
      setErrorText(res.error ?? "Tidak dapat membuat versi baru.");
      return;
    }
    setErrorText(null);
  }

  function handleChatSubmit(event: FormEvent) {
    event.preventDefault();
    if (!chatDraft.trim()) return;
    const message = chatDraft;
    setChatDraft("");
    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) {
      sendBriefChat(message);
      return;
    }
    setAiProcessingStep("1/3 Menelusuri konteks produk & riset web...");
    window.setTimeout(() => {
      setAiProcessingStep("2/3 Memeriksa kutipan & baseline batas diskon...");
    }, 180);
    window.setTimeout(() => {
      sendBriefChat(message);
      setAiProcessingStep(null);
    }, 380);
  }

  const selectedProductObj = products.find(
    (p) => p.nama.toLowerCase() === formState.produk.toLowerCase(),
  );
  const effectiveFormCap =
    selectedProductObj?.batasDiskonPersen ?? brief.hitungan.batas_diskon_persen;
  const previewNormal = selectedProductObj
    ? selectedProductObj.hargaNormal
    : Number(formState.harga_normal.replace(/[^\d]/g, "")) || 0;
  const previewDisc = Number(formState.diskon_persen.replace(/[^\d]/g, "")) || 0;
  const previewPromoPrice =
    previewNormal > 0 ? Math.round(previewNormal * (1 - Math.min(100, previewDisc) / 100)) : 0;

  const readinessChecks = [
    {
      label: `Diskon ≤ batas (${brief.hitungan.batas_diskon_persen}%)`,
      ok:
        brief.isi.diskon_persen === null ||
        brief.isi.diskon_persen <= brief.hitungan.batas_diskon_persen,
    },
    {
      label: "Anggaran terisi",
      ok: Boolean(brief.isi.anggaran_rupiah && brief.isi.anggaran_rupiah > 0),
    },
    {
      label: "Target funnel lengkap",
      ok: Boolean(
        brief.isi.target_reach && brief.isi.target_klik_wa && brief.isi.target_order,
      ),
    },
  ];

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
        title="Brief Campaign"
        description="Pilih produk dari katalog (mengikuti baseline batas diskon produk), susun brief lewat chat AI, lalu ajukan ke Owner."
        actions={
          activeTab === "brief" ? (
            <>
              <Button
                variant="secondary"
                disabled={!isKreatif || isBriefLocked}
                onClick={() => (editMode ? setEditMode(false) : openEditor())}
              >
                <IconPencil className="h-3.5 w-3.5" />
                <span>{editMode ? "Lihat ringkasan" : "Sunting brief"}</span>
              </Button>
              <Button
                variant="ai"
                disabled={!isKreatif || isBriefLocked}
                onClick={() => runCopilotPrompt("/brief", "Isi anggaran brief 2500000")}
              >
                <span>Isi anggaran AI</span>
              </Button>
              {isBriefLocked ? (
                <Button variant="primary" disabled={!isKreatif} onClick={handleNewVersion}>
                  Buat versi baru
                </Button>
              ) : (
                <Button variant="primary" disabled={!isKreatif} onClick={handleSubmitBrief}>
                  Ajukan ke Owner
                </Button>
              )}
            </>
          ) : undefined
        }
      />

      <WorkspaceTabs
        idPrefix="brief"
        label="Modul Tim Kreatif"
        activeTab={mvpFocusMode ? "brief" : activeTab}
        onChange={setActiveTab}
        tabs={
          mvpFocusMode
            ? [{ key: "brief", label: "Brief Campaign" }]
            : [
                { key: "brief", label: "Brief Campaign" },
                { key: "landing", label: "Landing Page AI (Usulan)" },
                { key: "brandkit", label: "Brand Kit & Aset (Usulan)" },
              ]
        }
      />

      {activeTab === "landing" ? (
        <div role="tabpanel" aria-labelledby="brief-tab-landing">
          <LandingPageBuilderPanel />
        </div>
      ) : activeTab === "brandkit" ? (
        <div role="tabpanel" aria-labelledby="brief-tab-brandkit">
          <BrandKitPanel />
        </div>
      ) : (
        <>

      <RoleNotice
        activeRole={activeRole}
        allowedRoles={["kreatif"]}
        actionLabel="mengubah atau mengajukan brief"
        onSwitchRole={setActiveRole}
      />

      {errorText ? (
        <div
          role="alert"
          className="mb-5 rounded-[8px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] px-4 py-2.5 text-[13px] text-[var(--fk-red-700)]"
        >
          {errorText}
        </div>
      ) : null}

      {/* Campaign switcher + creator + version tabs */}
      <Card flat className="mb-4 p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="brief-campaign-select" className="text-xs font-semibold text-[var(--fk-text-secondary)]">
              Campaign:
            </label>
            <select
              id="brief-campaign-select"
              value={activeCampaignId}
              onChange={(e) => {
                selectCampaign(e.target.value);
                setEditMode(false);
                setErrorText(null);
              }}
              className="min-h-[34px] rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-[13px] font-medium text-[var(--fk-text-primary)]"
            >
              {campaigns.map((camp) => (
                <option key={camp.id} value={camp.id}>
                  {camp.nama} ({camp.status})
                </option>
              ))}
            </select>
            <Button
              variant="secondary"
              className="min-h-[34px] gap-1 px-2.5 text-xs sm:min-h-[32px]"
              onClick={() => setShowNewCampaignForm((prev) => !prev)}
            >
              <IconPlus className="h-3.5 w-3.5" />
              Buat campaign baru
            </Button>
          </div>

          <div
            className="inline-flex flex-wrap gap-1 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-0.5"
            role="tablist"
            aria-label="Versi brief"
          >
            {briefs.map((item, idx) => {
              const active = idx === activeBriefIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setActiveBriefIndex(idx);
                    setEditMode(false);
                  }}
                  className={`fk-interactive inline-flex min-h-[28px] items-center gap-1.5 rounded-[6px] px-2.5 text-xs font-medium ${
                    active
                      ? "bg-[var(--fk-bg-subtle)] text-[var(--fk-text-primary)]"
                      : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
                  }`}
                >
                  <span className="font-numeric">v{item.versi}</span>
                  <span>{BRIEF_STATUS_META[item.status].label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {showNewCampaignForm ? (
          <form
            onSubmit={handleCreateCampaign}
            className="mt-3 flex flex-col gap-2 border-t border-[var(--fk-border-default)] pt-3 sm:flex-row"
          >
            <input
              type="text"
              aria-label="Nama campaign baru"
              value={newCampaignName}
              onChange={(e) => setNewCampaignName(e.target.value)}
              placeholder="Nama campaign baru (opsional, mis. Toner Februari)"
              className="min-h-[36px] flex-1 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px]"
            />
            <div className="flex gap-1.5">
              <Button type="submit" variant="primary" className="min-h-[36px] px-3 text-xs sm:min-h-[34px]">
                Buat brief v1 kosong
              </Button>
              <Button
                variant="secondary"
                className="min-h-[36px] px-3 text-xs sm:min-h-[34px]"
                onClick={() => setShowNewCampaignForm(false)}
              >
                Batal
              </Button>
            </div>
          </form>
        ) : null}
      </Card>

      {isBriefLocked ? (
        <div
          role="status"
          className="mb-4 flex flex-col gap-2.5 rounded-[8px] border border-[var(--fk-border-strong)] bg-[var(--fk-bg-highlight)] px-4 py-3 text-[13px] text-[var(--fk-text-primary)] sm:flex-row sm:items-center sm:justify-between"
        >
          <span>
            Brief v{brief.versi} berstatus <strong>{statusMeta.label}</strong> dan terkunci agar acuan semua peran tidak berubah diam-diam.
          </span>
          <Button
            variant="primary"
            disabled={!isKreatif}
            className="min-h-[32px] shrink-0 px-3 text-xs sm:min-h-[30px]"
            onClick={handleNewVersion}
          >
            Buat versi baru (v{briefs[briefs.length - 1].versi + 1})
          </Button>
        </div>
      ) : null}

      {/* Submission Readiness Checklist */}
      <div className="mb-5 flex flex-wrap gap-2">
        {readinessChecks.map((chk) => (
          <span
            key={chk.label}
            className={`inline-flex items-center gap-1.5 rounded-[7px] border px-2.5 py-1 text-xs font-medium ${
              chk.ok
                ? "border-[var(--fk-green-200)] bg-[var(--fk-green-50)] text-[var(--fk-green-text)]"
                : "border-[var(--fk-red-200)] bg-[var(--fk-red-50)] text-[var(--fk-red-700)]"
            }`}
          >
            {chk.ok ? <IconCheck className="h-3 w-3" /> : <span aria-hidden="true">!</span>}
            <span>{chk.label}</span>
          </span>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)]">
        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--fk-border-default)] pb-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--fk-text-primary)]">
                {brief.isi.nama_campaign ?? "Draf brief"}
              </h2>
              <p className="font-numeric text-xs text-[var(--fk-text-secondary)]">
                Versi {brief.versi} · {brief.id}
              </p>
            </div>
            <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
          </div>

          {brief.hitungan.bagian_kosong.length > 0 && !editMode ? (
            <p className="mb-4 rounded-[8px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] px-3.5 py-2 text-[13px] font-medium text-[var(--fk-red-700)]">
              Belum lengkap: {brief.hitungan.bagian_kosong.map(getFieldLabel).join(", ")}.
            </p>
          ) : null}

          {editMode ? (
            <form onSubmit={handleSaveFullBrief} className="space-y-4 text-[13px]">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="brf-name" className="block text-xs font-semibold">
                    Nama campaign
                  </label>
                  <input
                    id="brf-name"
                    type="text"
                    value={formState.nama_campaign}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, nama_campaign: e.target.value }))
                    }
                    className="mt-1 min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3"
                  />
                </div>
                <div>
                  <label htmlFor="brf-produk" className="block text-xs font-semibold">
                    Produk (dari katalog perusahaan)
                  </label>
                  <select
                    id="brf-produk"
                    value={formState.produk}
                    onChange={(e) => {
                      const chosen = products.find((p) => p.nama === e.target.value);
                      setFormState((p) => ({
                        ...p,
                        produk: e.target.value,
                        harga_normal: chosen ? String(chosen.hargaNormal) : p.harga_normal,
                      }));
                    }}
                    className="mt-1 min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3"
                  >
                    <option value="">Pilih produk...</option>
                    {products.map((prod) => (
                      <option key={prod.id} value={prod.nama}>
                        {prod.nama} ({formatRupiah(prod.hargaNormal)}, maks diskon {prod.batasDiskonPersen}%)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="brf-kode" className="block text-xs font-semibold">
                    Kode promo
                  </label>
                  <input
                    id="brf-kode"
                    type="text"
                    value={formState.kode_promo}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, kode_promo: e.target.value }))
                    }
                    className="font-numeric mt-1 min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 uppercase"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="brf-tujuan" className="block text-xs font-semibold">
                    Tujuan campaign
                  </label>
                  <input
                    id="brf-tujuan"
                    type="text"
                    value={formState.tujuan}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, tujuan: e.target.value }))
                    }
                    className="mt-1 min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="brf-audiens" className="block text-xs font-semibold">
                    Audiens sasaran
                  </label>
                  <input
                    id="brf-audiens"
                    type="text"
                    value={formState.audiens}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, audiens: e.target.value }))
                    }
                    className="mt-1 min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3"
                  />
                </div>
                <div>
                  <label htmlFor="brf-normal" className="block text-xs font-semibold">
                    Harga normal (Rp)
                  </label>
                  <input
                    id="brf-normal"
                    type="number"
                    min={0}
                    step={1}
                    value={formState.harga_normal}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, harga_normal: e.target.value }))
                    }
                    className="font-numeric mt-1 min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3"
                  />
                </div>
                <div>
                  <label htmlFor="brf-disc" className="block text-xs font-semibold">
                    Diskon campaign (%)
                  </label>
                  <input
                    id="brf-disc"
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={formState.diskon_persen}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, diskon_persen: e.target.value }))
                    }
                    className="font-numeric mt-1 min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3"
                  />
                </div>
                <div>
                  <label htmlFor="brf-sales-disc" className="block text-xs font-semibold">
                    Diskon maks. Sales (%)
                  </label>
                  <input
                    id="brf-sales-disc"
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={formState.diskon_sales_maks_persen}
                    onChange={(e) =>
                      setFormState((p) => ({
                        ...p,
                        diskon_sales_maks_persen: e.target.value,
                      }))
                    }
                    className="font-numeric mt-1 min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3"
                  />
                </div>
                <div>
                  <label htmlFor="brf-budget" className="block text-xs font-semibold">
                    Anggaran (Rp)
                  </label>
                  <input
                    id="brf-budget"
                    type="number"
                    min={0}
                    step={1}
                    value={formState.anggaran_rupiah}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, anggaran_rupiah: e.target.value }))
                    }
                    className="font-numeric mt-1 min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3"
                  />
                </div>
                <div>
                  <label htmlFor="brf-start" className="block text-xs font-semibold">
                    Tanggal mulai
                  </label>
                  <input
                    id="brf-start"
                    type="date"
                    value={formState.tanggal_mulai}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, tanggal_mulai: e.target.value }))
                    }
                    className="font-numeric mt-1 min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3"
                  />
                </div>
                <div>
                  <label htmlFor="brf-end" className="block text-xs font-semibold">
                    Tanggal selesai
                  </label>
                  <input
                    id="brf-end"
                    type="date"
                    value={formState.tanggal_selesai}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, tanggal_selesai: e.target.value }))
                    }
                    className="font-numeric mt-1 min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3"
                  />
                </div>
                <div>
                  <label htmlFor="brf-reach" className="block text-xs font-semibold">
                    Target reach
                  </label>
                  <input
                    id="brf-reach"
                    type="number"
                    min={0}
                    value={formState.target_reach}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, target_reach: e.target.value }))
                    }
                    className="font-numeric mt-1 min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3"
                  />
                </div>
                <div>
                  <label htmlFor="brf-klik" className="block text-xs font-semibold">
                    Target klik WA
                  </label>
                  <input
                    id="brf-klik"
                    type="number"
                    min={0}
                    value={formState.target_klik_wa}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, target_klik_wa: e.target.value }))
                    }
                    className="font-numeric mt-1 min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="brf-order" className="block text-xs font-semibold">
                    Target pesanan
                  </label>
                  <input
                    id="brf-order"
                    type="number"
                    min={0}
                    value={formState.target_order}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, target_order: e.target.value }))
                    }
                    className="font-numeric mt-1 min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3"
                  />
                </div>
              </div>

              <div className="rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-highlight)] px-3.5 py-2.5 text-xs">
                Pratinjau harga promo hitung kode:{" "}
                <strong className="font-numeric text-[var(--fk-text-primary)]">
                  {previewPromoPrice > 0 ? formatRupiah(previewPromoPrice) : "Belum dapat dihitung"}
                </strong>{" "}
                · Baseline batas diskon produk:{" "}
                <strong className="font-numeric text-[var(--fk-text-primary)]">
                  {effectiveFormCap}%
                </strong>
              </div>

              <div className="flex justify-end gap-2 border-t border-[var(--fk-border-default)] pt-3">
                <Button variant="secondary" onClick={() => setEditMode(false)}>
                  Batal
                </Button>
                <Button type="submit" variant="primary">
                  Simpan perubahan brief
                </Button>
              </div>
            </form>
          ) : (
            <>
              <dl className="divide-y divide-[var(--fk-border-default)] text-[13px]">
                {rows.map((row) => (
                  <div
                    key={row.label}
                    className="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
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
                className="mt-4 border-t border-[var(--fk-border-default)] pt-4"
              >
                <label
                  htmlFor="brief-budget-input"
                  className="block text-xs font-semibold text-[var(--fk-text-primary)]"
                >
                  Isi cepat anggaran campaign (rupiah)
                </label>
                <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                  <input
                    id="brief-budget-input"
                    type="number"
                    min={1}
                    step={1}
                    inputMode="numeric"
                    value={budgetInput}
                    onChange={(event) => setBudgetInput(event.target.value)}
                    disabled={!isKreatif || isBriefLocked}
                    placeholder="Contoh: 2500000"
                    className="font-numeric min-h-[38px] min-w-0 flex-1 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px] text-[var(--fk-text-primary)] disabled:bg-[var(--fk-bg-secondary)]"
                  />
                  <Button type="submit" variant="secondary" disabled={!isKreatif || isBriefLocked}>
                    Simpan anggaran
                  </Button>
                </div>
              </form>
            </>
          )}
        </Card>

        <Card flat className="flex flex-col">
          <h2 className="mb-3 text-sm font-semibold text-[var(--fk-text-primary)]">
            Chat penyusunan brief &amp; riset web
          </h2>
          {aiProcessingStep ? (
            <p
              role="status"
              aria-live="polite"
              className="mb-3 rounded-[8px] border border-[var(--fk-border-strong)] bg-[var(--fk-bg-highlight)] px-3 py-2 text-xs font-medium text-[var(--fk-blue-700)]"
            >
              {aiProcessingStep}
            </p>
          ) : null}
          {streamSteps.length > 0 ? (
            <ol className="mb-3 space-y-1 text-xs text-[var(--fk-text-secondary)]">
              {streamSteps.map((step) => (
                <li key={step.urutan}>
                  <span className="font-numeric font-semibold">{step.urutan}.</span>{" "}
                  {step.ringkasan}
                </li>
              ))}
            </ol>
          ) : null}
          {researchFindings.length > 0 ? (
            <div className="mb-3 space-y-2 border-t border-[var(--fk-border-default)] pt-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--fk-text-secondary)]">
                Temuan Riset Berkutipan
              </p>
              {researchFindings.map((item) => (
                <div
                  key={item.id}
                  className="rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-2.5 text-xs"
                >
                  <p className="font-semibold text-[var(--fk-text-primary)]">{item.judul}</p>
                  <p className="mt-0.5 leading-relaxed text-[var(--fk-text-secondary)]">
                    {item.ringkasan}
                  </p>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-block text-[11px] font-medium text-[var(--fk-blue-700)] underline underline-offset-2"
                  >
                    {item.sumber}
                  </a>
                </div>
              ))}
            </div>
          ) : null}
          <div className="flex-1 space-y-2.5 border-t border-[var(--fk-border-default)] pt-3">
            {briefChat.map((message) => (
              <div key={message.id} className="space-y-0.5">
                <p className="text-[11px] font-semibold text-[var(--fk-text-secondary)]">
                  {message.nama}
                </p>
                <p
                  className={`rounded-[8px] px-3 py-2 text-[13px] leading-relaxed text-[var(--fk-text-primary)] ${
                    message.pengirim === "ai"
                      ? "bg-[var(--fk-bg-secondary)]"
                      : "bg-[var(--fk-blue-50)]"
                  }`}
                >
                  {message.teks}
                </p>
              </div>
            ))}
          </div>
          <form
            onSubmit={handleChatSubmit}
            className="mt-4 flex flex-col gap-2 border-t border-[var(--fk-border-default)] pt-3 sm:flex-row"
          >
            <label htmlFor="brief-chat-input" className="sr-only">
              Tambah catatan penyusunan brief
            </label>
            <input
              id="brief-chat-input"
              type="text"
              value={chatDraft}
              onChange={(e) => setChatDraft(e.target.value)}
              placeholder="Contoh: Audiensnya perempuan 20-30 tahun, anggaran 2.5 juta"
              className="min-h-[38px] min-w-0 flex-1 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px] text-[var(--fk-text-primary)]"
            />
            <Button type="submit" variant="ai">
              Kirim
            </Button>
          </form>
        </Card>
      </div>
        </>
      )}
    </>
  );
}
