"use client";

import { useEffect, useRef, useState } from "react";
import { inferOnboardingSuggestion } from "@/api/settingsRag";
import { useAppState } from "./AppContext";
import { IconClose, IconSparkle } from "./icons";
import { Badge, Button } from "./ui";

function readField(
  bagian: { kunci: string; nilai: string }[],
  key: string,
  fallback = "",
): string {
  const found = bagian.find((item) => item.kunci === key)?.nilai ?? "";
  if (!found || found.startsWith("Belum diisi")) return fallback;
  return found;
}

export function OnboardingWizard() {
  const {
    onboardingOpen,
    setOnboardingOpen,
    activeBusiness,
    companyName,
    activeRole,
    completeOnboarding,
  } = useAppState();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [namaPerusahaan, setNamaPerusahaan] = useState(companyName);
  const [punyaLandingPage, setPunyaLandingPage] = useState(true);
  const [urlHalaman, setUrlHalaman] = useState("");
  const [produkUtama, setProdukUtama] = useState("");
  const [pembeliUtama, setPembeliUtama] = useState("");
  const [batasDiskonPersen, setBatasDiskonPersen] = useState("15");
  const [gayaBahasa, setGayaBahasa] = useState("");
  const [manfaatBolehDiklaim, setManfaatBolehDiklaim] = useState("");
  const [kataTerlarang, setKataTerlarang] = useState("");
  const [aiAssistNote, setAiAssistNote] = useState<string | null>(null);
  const [startTourAfter, setStartTourAfter] = useState(true);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (onboardingOpen && !dialog.open) {
      const parts = activeBusiness.profile.bagian;
      const existingUrl = activeBusiness.profile.url_halaman || "";
      const discountDigits = readField(parts, "batas_diskon_persen", "15").replace(
        /[^\d]/g,
        "",
      );
      setNamaPerusahaan(activeBusiness.nama);
      setPunyaLandingPage(true);
      setUrlHalaman(existingUrl);
      setProdukUtama(readField(parts, "produk", ""));
      setPembeliUtama(readField(parts, "pembeli_utama", ""));
      setBatasDiskonPersen(discountDigits || "15");
      setGayaBahasa(readField(parts, "gaya_bahasa", ""));
      setManfaatBolehDiklaim(readField(parts, "manfaat_boleh_diklaim", ""));
      setKataTerlarang(readField(parts, "kata_terlarang", ""));
      setAiAssistNote(null);
      setStartTourAfter(!activeBusiness.onboardingDone);
      setStep(1);
      setErrorText(null);
      dialog.showModal();
    } else if (!onboardingOpen && dialog.open) {
      dialog.close();
    }
  }, [activeBusiness, onboardingOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleCancel = (event: Event) => {
      event.preventDefault();
      setOnboardingOpen(false);
    };
    const handleBackdrop = (event: MouseEvent) => {
      if (event.target === dialog) {
        setOnboardingOpen(false);
      }
    };
    dialog.addEventListener("cancel", handleCancel);
    dialog.addEventListener("click", handleBackdrop);
    return () => {
      dialog.removeEventListener("cancel", handleCancel);
      dialog.removeEventListener("click", handleBackdrop);
    };
  }, [setOnboardingOpen]);

  function handleAiPrefill() {
    setErrorText(null);
    const suggestion = inferOnboardingSuggestion(
      namaPerusahaan || activeBusiness.nama,
      activeBusiness.industri,
      punyaLandingPage ? urlHalaman : "",
    );
    setProdukUtama((prev) => prev.trim() || suggestion.produkUtama);
    setPembeliUtama(suggestion.pembeliUtama);
    setBatasDiskonPersen((prev) => prev.trim() || suggestion.batasDiskonPersen);
    setGayaBahasa(suggestion.gayaBahasa);
    setManfaatBolehDiklaim(suggestion.manfaatBolehDiklaim);
    setKataTerlarang(suggestion.kataTerlarang);
    setAiAssistNote(suggestion.alasanAi);
    setStep(2);
  }

  function handleNextStep() {
    setErrorText(null);
    if (step === 1) {
      if (!namaPerusahaan.trim()) {
        setErrorText("Nama perusahaan wajib diisi.");
        return;
      }
      if (
        punyaLandingPage &&
        urlHalaman.trim() &&
        !urlHalaman.trim().startsWith("https://")
      ) {
        setErrorText("Tautan landing page harus diawali https://");
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      const num = Number(batasDiskonPersen);
      if (!Number.isFinite(num) || num < 0 || num > 100) {
        setErrorText("Batas diskon harus di antara 0 sampai 100.");
        return;
      }
      setStep(3);
    }
  }

  function handleSave() {
    completeOnboarding(
      {
        namaPerusahaan,
        punyaLandingPage,
        urlHalaman,
        produkUtama,
        pembeliUtama,
        batasDiskonPersen,
        gayaBahasa,
        manfaatBolehDiklaim,
        kataTerlarang,
      },
      { startTourAfter },
    );
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="onboarding-title"
      className="m-auto w-[min(640px,94dvw)] rounded-[20px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-0 text-[var(--fk-text-primary)] shadow-[var(--fk-shadow-overlay)] backdrop:bg-[var(--fk-backdrop)]"
    >
      <div className="flex items-start justify-between gap-3 border-b border-[var(--fk-border-default)] px-5 py-4 sm:px-6">
        <div>
          <h2 id="onboarding-title" className="text-xl font-bold text-[var(--fk-text-primary)]">
            Setup Bisnis Automate AI
          </h2>
          <p className="mt-1 text-xs text-[var(--fk-text-secondary)]">
            Langkah {step} dari 3: membangun memori perusahaan agar AI memahami konteks di
            semua menu.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOnboardingOpen(false)}
          aria-label="Tutup setup bisnis"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] hover:bg-[var(--fk-bg-subtle)]"
        >
          <IconClose className="h-5 w-5" />
        </button>
      </div>

      <div className="max-h-[70svh] overflow-y-auto px-5 py-5 sm:px-6">
        {errorText ? (
          <div
            role="alert"
            className="mb-4 rounded-[12px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] px-3.5 py-2.5 text-sm text-[var(--fk-red-700)]"
          >
            {errorText}
          </div>
        ) : null}

        {aiAssistNote ? (
          <div
            role="status"
            className="mb-4 rounded-[12px] border border-[var(--fk-purple-200)] bg-[var(--fk-purple-50)] px-3.5 py-2.5 text-xs text-[var(--fk-text-primary)]"
          >
            {aiAssistNote}
          </div>
        ) : null}

        {step === 1 ? (
          <div className="space-y-4">
            <div className="rounded-[12px] border border-[var(--fk-purple-200)] bg-[var(--fk-purple-50)] p-3.5 text-sm text-[var(--fk-text-primary)]">
              <p className="font-semibold text-[var(--fk-purple-text)]">
                Pertanyaan 1 dari AI
              </p>
              <p className="mt-1">
                Perusahaan apa yang sedang Anda kelola, dan apakah sudah memiliki landing
                page agar saya bisa membaca produk serta gaya bahasanya?
              </p>
            </div>

            <div>
              <label
                htmlFor="onb-company"
                className="block text-sm font-semibold text-[var(--fk-text-primary)]"
              >
                Nama perusahaan
              </label>
              <input
                id="onb-company"
                type="text"
                value={namaPerusahaan}
                onChange={(event) => setNamaPerusahaan(event.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)]"
              />
            </div>

            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold text-[var(--fk-text-primary)]">
                Apakah sudah punya landing page?
              </legend>
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] border border-[var(--fk-border-default)] px-3.5 text-sm">
                  <input
                    type="radio"
                    name="has-lp"
                    checked={punyaLandingPage}
                    onChange={() => setPunyaLandingPage(true)}
                    className="h-4 w-4 accent-[var(--fk-blue-600)]"
                  />
                  <span>Ya, ada tautan</span>
                </label>
                <label className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] border border-[var(--fk-border-default)] px-3.5 text-sm">
                  <input
                    type="radio"
                    name="has-lp"
                    checked={!punyaLandingPage}
                    onChange={() => setPunyaLandingPage(false)}
                    className="h-4 w-4 accent-[var(--fk-blue-600)]"
                  />
                  <span>Belum, isi manual</span>
                </label>
              </div>
            </fieldset>

            {punyaLandingPage ? (
              <div>
                <label
                  htmlFor="onb-url"
                  className="block text-sm font-semibold text-[var(--fk-text-primary)]"
                >
                  Alamat landing page (opsional untuk simulasi)
                </label>
                <input
                  id="onb-url"
                  type="url"
                  value={urlHalaman}
                  onChange={(event) => setUrlHalaman(event.target.value)}
                  placeholder="https://brand-contoh.example"
                  className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)]"
                />
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3">
              <p className="text-xs text-[var(--fk-text-secondary)]">
                Ingin lebih cepat? AI dapat menyarankan profil awal berdasarkan nama
                perusahaan dan industri Anda.
              </p>
              <Button variant="ai" onClick={handleAiPrefill}>
                <IconSparkle className="h-4 w-4" />
                <span>Isi saran otomatis AI</span>
              </Button>
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-4">
            <div className="rounded-[12px] border border-[var(--fk-purple-200)] bg-[var(--fk-purple-50)] p-3.5 text-sm text-[var(--fk-text-primary)]">
              <p className="font-semibold text-[var(--fk-purple-text)]">
                Pertanyaan 2 dari AI
              </p>
              <p className="mt-1">
                Lengkapi informasi penting yang jarang ada di website agar semua agen AI
                tidak mengarang klaim atau batas diskon.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="onb-produk" className="block text-sm font-semibold">
                  Produk utama &amp; harga normal
                </label>
                <input
                  id="onb-produk"
                  type="text"
                  value={produkUtama}
                  onChange={(event) => setProdukUtama(event.target.value)}
                  placeholder="Contoh: Paket Unggulan 1 Liter (Rp85.000)"
                  className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)]"
                />
              </div>

              <div>
                <label htmlFor="onb-pembeli" className="block text-sm font-semibold">
                  Pembeli utama
                </label>
                <input
                  id="onb-pembeli"
                  type="text"
                  value={pembeliUtama}
                  onChange={(event) => setPembeliUtama(event.target.value)}
                  placeholder="Contoh: Pekerja kantoran 22-35 tahun"
                  className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)]"
                />
              </div>

              <div>
                <label htmlFor="onb-diskon" className="block text-sm font-semibold">
                  Batas diskon perusahaan (%)
                </label>
                <input
                  id="onb-diskon"
                  type="number"
                  min={0}
                  max={100}
                  value={batasDiskonPersen}
                  onChange={(event) => setBatasDiskonPersen(event.target.value)}
                  className="font-numeric mt-1.5 min-h-[44px] w-full rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)]"
                />
              </div>

              <div>
                <label htmlFor="onb-gaya" className="block text-sm font-semibold">
                  Gaya bahasa brand
                </label>
                <input
                  id="onb-gaya"
                  type="text"
                  value={gayaBahasa}
                  onChange={(event) => setGayaBahasa(event.target.value)}
                  placeholder="Contoh: ramah, ringkas, informatif"
                  className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)]"
                />
              </div>

              <div>
                <label htmlFor="onb-larangan" className="block text-sm font-semibold">
                  Kata terlarang
                </label>
                <input
                  id="onb-larangan"
                  type="text"
                  value={kataTerlarang}
                  onChange={(event) => setKataTerlarang(event.target.value)}
                  placeholder="Contoh: pasti sembuh, permanen"
                  className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)]"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="onb-manfaat" className="block text-sm font-semibold">
                  Manfaat produk yang boleh diklaim
                </label>
                <textarea
                  id="onb-manfaat"
                  rows={2}
                  value={manfaatBolehDiklaim}
                  onChange={(event) => setManfaatBolehDiklaim(event.target.value)}
                  placeholder="Contoh: membantu menjaga kelembapan kulit kusam"
                  className="mt-1.5 w-full rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3 text-sm text-[var(--fk-text-primary)]"
                />
              </div>
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="plan">Siap disimpan</Badge>
              <Badge tone={activeRole === "owner" ? "growth" : "neutral"}>
                {activeRole === "owner"
                  ? "Langsung dikonfirmasi Owner"
                  : "Disimpan sebagai draf (menunggu Owner)"}
              </Badge>
            </div>
            <dl className="divide-y divide-[var(--fk-border-default)] rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-4 text-sm">
              {[
                ["Perusahaan", namaPerusahaan],
                [
                  "Sumber web",
                  punyaLandingPage && urlHalaman.trim()
                    ? urlHalaman.trim()
                    : "Input manual",
                ],
                ["Produk", produkUtama || "Belum diisi"],
                ["Pembeli utama", pembeliUtama || "Belum diisi"],
                ["Batas diskon", `${batasDiskonPersen || "0"}%`],
                ["Gaya bahasa", gayaBahasa || "Belum diisi"],
                ["Manfaat diklaim", manfaatBolehDiklaim || "Belum diisi"],
                ["Kata terlarang", kataTerlarang || "Belum diisi"],
              ].map(([label, val]) => (
                <div
                  key={label}
                  className="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:justify-between sm:gap-4"
                >
                  <dt className="text-[var(--fk-text-secondary)]">{label}</dt>
                  <dd className="font-medium text-[var(--fk-text-primary)] sm:text-right">
                    {val}
                  </dd>
                </div>
              ))}
            </dl>

            <label className="flex min-h-[44px] items-center gap-3 rounded-[12px] border border-[var(--fk-blue-200)] bg-[var(--fk-blue-50)] px-3.5 py-2.5 text-sm text-[var(--fk-text-primary)]">
              <input
                type="checkbox"
                checked={startTourAfter}
                onChange={(event) => setStartTourAfter(event.target.checked)}
                className="h-4 w-4 shrink-0 accent-[var(--fk-blue-600)]"
              />
              <span>
                Setelah memori tersimpan, langsung buka tutorial fitur interaktif (Next /
                Back per menu)
              </span>
            </label>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--fk-border-default)] px-5 py-3.5 sm:px-6">
        <Button
          variant="secondary"
          disabled={step === 1}
          onClick={() => setStep((prev) => (prev === 3 ? 2 : 1))}
        >
          Kembali
        </Button>
        {step < 3 ? (
          <Button variant="primary" onClick={handleNextStep}>
            Lanjut
          </Button>
        ) : (
          <Button variant="primary" onClick={handleSave}>
            {startTourAfter
              ? "Simpan & Mulai Tutorial Fitur"
              : "Simpan ke Memori Bisnis"}
          </Button>
        )}
      </div>
    </dialog>
  );
}
