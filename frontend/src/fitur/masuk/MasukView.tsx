"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { formatRupiah, ROLE_META } from "@/api/mock";
import { PLAN_META } from "@/api/subscriptions";
import type { PlanTier, Role } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { ThemeToggle } from "@/komponen/ThemeToggle";
import { TransitionLink } from "@/komponen/TransitionLink";
import { Badge, Button, Card } from "@/komponen/ui";

const PLAN_ORDER: PlanTier[] = ["tunggal", "multi_bisnis", "enterprise"];

export function MasukView() {
  const router = useRouter();
  const { businesses, signInSession, signUpPurchaseBusiness } = useAppState();

  const [tab, setTab] = useState<"masuk" | "daftar">("masuk");
  const [loginEmail, setLoginEmail] = useState("owner@brand-contoh.example");
  const [loginPassword, setLoginPassword] = useState("");
  const [portalMode, setPortalMode] = useState<"workspace" | "admin">("workspace");
  const [loginRole, setLoginRole] = useState<Role>("owner");
  const [loginBusinessId, setLoginBusinessId] = useState<string>(
    businesses[0]?.id ?? "prs_1",
  );

  const [signupCompany, setSignupCompany] = useState("");
  const [signupProduct, setSignupProduct] = useState("Produk Utama");
  const [signupPrice, setSignupPrice] = useState("100000");
  const [signupCap, setSignupCap] = useState("15");
  const [signupEmail, setSignupEmail] = useState("");
  const [selectedPlan, setSelectedPlan] = useState<PlanTier>("multi_bisnis");
  const [errorText, setErrorText] = useState<string | null>(null);

  function handleLoginSubmit(event: FormEvent) {
    event.preventDefault();
    if (!loginEmail.trim() || !loginEmail.includes("@")) {
      setErrorText("Masukkan alamat email yang valid.");
      return;
    }
    setErrorText(null);
    signInSession({
      email: loginEmail,
      modePortal: portalMode,
      role: portalMode === "workspace" ? loginRole : undefined,
      businessId: portalMode === "workspace" ? loginBusinessId : undefined,
    });
    router.push(portalMode === "admin" ? "/admin" : "/");
  }

  function handleSignupSubmit(event: FormEvent) {
    event.preventDefault();
    const res = signUpPurchaseBusiness({
      namaPerusahaan: signupCompany,
      produkUtama: signupProduct,
      hargaNormalRupiah: Number(signupPrice.replace(/[^\d]/g, "")) || 100000,
      batasDiskonPersen: Number(signupCap.replace(/[^\d]/g, "")) || 15,
      email: signupEmail,
      paket: selectedPlan,
    });
    if (!res.ok) {
      setErrorText(res.error ?? "Pendaftaran belum dapat diproses.");
      return;
    }
    setErrorText(null);
    router.push("/");
  }

  return (
    <div className="min-h-[100svh] bg-[var(--fk-bg-secondary)] px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-[1040px]">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <TransitionLink href="/" className="flex min-h-[44px] items-center gap-2.5">
            <Image
              src="/brand/fk-logo-symbol-multicolor.svg"
              alt="Logo Flowkestra"
              width={32}
              height={32}
              priority
            />
            <span className="font-display text-lg font-bold tracking-[0.04em] text-[var(--fk-text-primary)]">
              FLOWKESTRA
            </span>
          </TransitionLink>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <TransitionLink
              href="/"
              className="fk-interactive inline-flex min-h-[44px] items-center rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-4 text-sm font-semibold text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-subtle)]"
            >
              Kembali ke ruang kerja
            </TransitionLink>
          </div>
        </header>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-start">
          {/* Left column: Value & Plan Overview */}
          <div className="space-y-6">
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-[var(--fk-text-primary)]">
                Satu ruang kerja AI untuk semua perusahaan Anda
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--fk-text-secondary)]">
                Kelola memori bisnis, strategi 4 tahap, persetujuan brief, dan CRM penjualan
                dari satu akun. Halaman ini adalah prototipe alur masuk &amp; pembelian paket
                (usulan perluasan PRD).
              </p>
            </div>

            <Card flat className="p-0 sm:p-0">
              <div className="divide-y divide-[var(--fk-border-default)]">
                {PLAN_ORDER.map((tier) => {
                  const meta = PLAN_META[tier];
                  const isChosen = tab === "daftar" && selectedPlan === tier;
                  return (
                    <div
                      key={tier}
                      className={`px-5 py-4 ${
                        isChosen ? "bg-[var(--fk-blue-50)]" : ""
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <h2 className="text-base font-bold text-[var(--fk-text-primary)]">
                            {meta.label}
                          </h2>
                          {tier === "multi_bisnis" ? (
                            <Badge tone="plan">Populer</Badge>
                          ) : null}
                        </div>
                        <span className="font-numeric text-sm font-semibold text-[var(--fk-text-primary)]">
                          {formatRupiah(meta.hargaBulananRupiah)}/bln
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[var(--fk-text-secondary)]">
                        {meta.ringkasan}
                      </p>
                    </div>
                  );
                })}
              </div>
            </Card>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  signInSession({
                    email: "owner@brand-contoh.example",
                    namaPengguna: "Owner",
                    modePortal: "workspace",
                    role: "owner",
                    businessId: businesses[0]?.id,
                  });
                  router.push("/");
                }}
              >
                Masuk Owner (Beranda Perusahaan)
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  signInSession({
                    email: "marketing@brand-contoh.example",
                    namaPengguna: "Tim Marketing",
                    modePortal: "workspace",
                    role: "marketing",
                    businessId: businesses[0]?.id,
                  });
                  router.push("/");
                }}
              >
                Masuk Karyawan (Marketing)
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  signInSession({
                    email: "admin@flowkestra.example",
                    namaPengguna: "Admin Platform",
                    modePortal: "admin",
                  });
                  router.push("/admin");
                }}
              >
                Masuk Admin (Beranda Admin)
              </Button>
            </div>
          </div>

          {/* Right column: Sign In / Sign Up Form */}
          <Card>
            <div
              role="tablist"
              aria-label="Pilih masuk atau daftar akun"
              className="fk-frame-outer mb-6 grid grid-cols-2 gap-1 border border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === "masuk"}
                onClick={() => {
                  setTab("masuk");
                  setErrorText(null);
                }}
                className={`fk-frame-inner fk-interactive min-h-[42px] text-sm font-semibold ${
                  tab === "masuk"
                    ? "bg-[var(--fk-bg-card)] text-[var(--fk-text-primary)] shadow-[var(--fk-shadow-card)]"
                    : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
                }`}
              >
                Masuk akun
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "daftar"}
                onClick={() => {
                  setTab("daftar");
                  setErrorText(null);
                }}
                className={`fk-frame-inner fk-interactive min-h-[42px] text-sm font-semibold ${
                  tab === "daftar"
                    ? "bg-[var(--fk-bg-card)] text-[var(--fk-text-primary)] shadow-[var(--fk-shadow-card)]"
                    : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
                }`}
              >
                Daftar &amp; beli paket
              </button>
            </div>

            {errorText ? (
              <div
                role="alert"
                className="mb-4 rounded-[10px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] px-3.5 py-2.5 text-sm text-[var(--fk-red-700)]"
              >
                {errorText}
              </div>
            ) : null}

            {tab === "masuk" ? (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label htmlFor="login-email" className="block text-sm font-semibold">
                    Email
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    value={loginEmail}
                    onChange={(event) => setLoginEmail(event.target.value)}
                    placeholder="owner@brand-contoh.example"
                    className="mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)] focus:bg-[var(--fk-bg-card)]"
                  />
                </div>

                <div>
                  <label htmlFor="login-password" className="block text-sm font-semibold">
                    Kata sandi
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    autoComplete="current-password"
                    value={loginPassword}
                    onChange={(event) => setLoginPassword(event.target.value)}
                    placeholder="Masukkan kata sandi simulasi"
                    className="mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)] focus:bg-[var(--fk-bg-card)]"
                  />
                </div>

                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold">Masuk sebagai</legend>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex min-h-[44px] items-center gap-2 rounded-[10px] border border-[var(--fk-border-default)] px-3 text-sm">
                      <input
                        type="radio"
                        name="portal"
                        checked={portalMode === "workspace"}
                        onChange={() => setPortalMode("workspace")}
                        className="h-4 w-4 accent-[var(--fk-blue-600)]"
                      />
                      <span>Owner / Karyawan</span>
                    </label>
                    <label className="flex min-h-[44px] items-center gap-2 rounded-[10px] border border-[var(--fk-border-default)] px-3 text-sm">
                      <input
                        type="radio"
                        name="portal"
                        checked={portalMode === "admin"}
                        onChange={() => setPortalMode("admin")}
                        className="h-4 w-4 accent-[var(--fk-blue-600)]"
                      />
                      <span>Admin Platform</span>
                    </label>
                  </div>
                </fieldset>

                {portalMode === "workspace" ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="login-biz" className="block text-sm font-semibold">
                        Perusahaan
                      </label>
                      <select
                        id="login-biz"
                        value={loginBusinessId}
                        onChange={(event) => setLoginBusinessId(event.target.value)}
                        className="mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)]"
                      >
                        {businesses.map((biz) => (
                          <option key={biz.id} value={biz.id}>
                            {biz.nama}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="login-role" className="block text-sm font-semibold">
                        Peran di perusahaan
                      </label>
                      <select
                        id="login-role"
                        value={loginRole}
                        onChange={(event) => setLoginRole(event.target.value as Role)}
                        className="mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)]"
                      >
                        {(["owner", "kreatif", "marketing", "sales", "finance"] as Role[]).map(
                          (role) => (
                            <option key={role} value={role}>
                              {ROLE_META[role].label}
                            </option>
                          ),
                        )}
                      </select>
                    </div>
                  </div>
                ) : (
                  <p className="rounded-[10px] bg-[var(--fk-bg-secondary)] px-3 py-2.5 text-xs text-[var(--fk-text-secondary)]">
                    Akun Admin diarahkan langsung ke Beranda Admin (/admin) terpisah dari
                    ruang kerja perusahaan untuk mengelola langganan, verifikasi pembayaran, dan
                    masa kedaluwarsa.
                  </p>
                )}

                <Button type="submit" variant="primary" className="w-full">
                  Masuk ke {portalMode === "admin" ? "Beranda Admin" : "Beranda Perusahaan"}
                </Button>
              </form>
            ) : (
              <form onSubmit={handleSignupSubmit} className="space-y-4">
                <div>
                  <label htmlFor="signup-company" className="block text-sm font-semibold">
                    Nama perusahaan pertama
                  </label>
                  <input
                    id="signup-company"
                    type="text"
                    value={signupCompany}
                    onChange={(event) => setSignupCompany(event.target.value)}
                    placeholder="Contoh: Batik Ranu"
                    className="mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)] focus:bg-[var(--fk-bg-card)]"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="signup-product" className="block text-sm font-semibold">
                      Produk utama
                    </label>
                    <input
                      id="signup-product"
                      type="text"
                      value={signupProduct}
                      onChange={(event) => setSignupProduct(event.target.value)}
                      className="mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)] focus:bg-[var(--fk-bg-card)]"
                    />
                  </div>
                  <div>
                    <label htmlFor="signup-cap" className="block text-sm font-semibold">
                      Batas diskon (%)
                    </label>
                    <input
                      id="signup-cap"
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      value={signupCap}
                      onChange={(event) => setSignupCap(event.target.value)}
                      className="font-numeric mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)] focus:bg-[var(--fk-bg-card)]"
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="signup-price" className="block text-sm font-semibold">
                      Harga normal (Rp)
                    </label>
                    <input
                      id="signup-price"
                      type="number"
                      min={1000}
                      step={1}
                      value={signupPrice}
                      onChange={(event) => setSignupPrice(event.target.value)}
                      className="font-numeric mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)] focus:bg-[var(--fk-bg-card)]"
                    />
                  </div>
                  <div>
                    <label htmlFor="signup-email" className="block text-sm font-semibold">
                      Email pemilik akun
                    </label>
                    <input
                      id="signup-email"
                      type="email"
                      autoComplete="email"
                      value={signupEmail}
                      onChange={(event) => setSignupEmail(event.target.value)}
                      placeholder="pemilik@batik-ranu.example"
                      className="mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)] focus:bg-[var(--fk-bg-card)]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="signup-plan" className="block text-sm font-semibold">
                    Paket langganan (simulasi)
                  </label>
                  <select
                    id="signup-plan"
                    value={selectedPlan}
                    onChange={(event) => setSelectedPlan(event.target.value as PlanTier)}
                    className="mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)]"
                  >
                    {PLAN_ORDER.map((tier) => (
                      <option key={tier} value={tier}>
                        {PLAN_META[tier].label} ({formatRupiah(PLAN_META[tier].hargaBulananRupiah)}/bln)
                      </option>
                    ))}
                  </select>
                </div>

                <Button type="submit" variant="primary" className="w-full">
                  Buat akun &amp; catat tagihan ke Admin
                </Button>
              </form>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
