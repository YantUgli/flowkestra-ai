"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/components/AuthProvider";
import { BrandMark, IconMoon, IconSun } from "@/components/Icons";

type AuthTab = "login" | "register";

export default function AuthPage() {
  const router = useRouter();
  const { user, workspaces, loading, theme, toggleTheme, setSession } = useAuth();

  const [tab, setTab] = useState<AuthTab>("login");
  const [name, setName] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && user && workspaces.length > 0) {
      router.replace(`/w/${workspaces[0].id}`);
    }
  }, [loading, user, workspaces, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError("Email dan kata sandi wajib diisi.");
      return;
    }
    if (tab === "register") {
      if (!name.trim()) {
        setError("Nama lengkap wajib diisi.");
        return;
      }
      if (password.length < 8) {
        setError("Kata sandi minimal 8 karakter.");
        return;
      }
    }

    setBusy(true);
    try {
      if (tab === "login") {
        const res = await api.auth.login({ email: email.trim(), password });
        await setSession(res.token, res.user);
        const list = await api.workspaces.list();
        if (list.length > 0) {
          router.replace(`/w/${list[0].id}`);
        } else {
          router.replace("/");
        }
      } else {
        const res = await api.auth.register({
          name: name.trim(),
          email: email.trim(),
          password,
          workspace_name: workspaceName.trim() || undefined,
        });
        await setSession(res.token, res.user);
        if (res.default_workspace) {
          router.replace(`/w/${res.default_workspace.id}`);
        } else {
          router.replace("/");
        }
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Terjadi kesalahan saat memproses autentikasi.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg)] text-[var(--text)]">
      <header className="flex h-16 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-8">
        <div className="flex items-center gap-2.5">
          <BrandMark className="h-7 w-7" />
          <span className="font-[family-name:var(--font-display)] text-lg font-semibold tracking-tight">
            Flowkestra
          </span>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === "light" ? "Aktifkan mode gelap" : "Aktifkan mode terang"}
          className="fk-btn fk-btn-secondary fk-btn-sm"
        >
          {theme === "light" ? <IconMoon /> : <IconSun />}
          <span>{theme === "light" ? "Gelap" : "Terang"}</span>
        </button>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center px-4 py-10 sm:px-8">
        <div className="grid w-full gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
          <section className="space-y-4">
            <h1 className="text-3xl font-bold leading-tight sm:text-4xl">
              Fondasi pengetahuan, aturan, dan tata kelola tim dalam satu workspace.
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-[var(--text-muted)]">
              Kelola dokumen internal, memori perusahaan yang diaudit, SOP aktif, peran anggota,
              serta ekspor kepatuhan UU PDP No. 27/2022 dari backend FastAPI lokal Anda.
            </p>
            <div className="grid gap-3 pt-2 sm:grid-cols-2">
              <div className="fk-panel-subtle p-4">
                <p className="text-sm font-semibold text-[var(--text)]">Knowledge Vault</p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                  Indeks dokumen per potongan dengan cakupan org, tim, dan restricted.
                </p>
              </div>
              <div className="fk-panel-subtle p-4">
                <p className="text-sm font-semibold text-[var(--text)]">Guardrails Memori</p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                  Blokir otomatis API key, nomor kartu Luhn, dan catat riwayat keputusan.
                </p>
              </div>
            </div>
          </section>

          <section className="fk-panel p-6 sm:p-7">
            <div role="tablist" aria-label="Pilih mode autentikasi" className="fk-tablist mb-5">
              <button
                type="button"
                role="tab"
                id="tab-login"
                aria-selected={tab === "login"}
                aria-controls="panel-auth"
                onClick={() => {
                  setTab("login");
                  setError(null);
                }}
                className="fk-tab flex-1 justify-center"
              >
                Masuk
              </button>
              <button
                type="button"
                role="tab"
                id="tab-register"
                aria-selected={tab === "register"}
                aria-controls="panel-auth"
                onClick={() => {
                  setTab("register");
                  setError(null);
                }}
                className="fk-tab flex-1 justify-center"
              >
                Daftar Akun
              </button>
            </div>

            <div
              id="panel-auth"
              role="tabpanel"
              aria-labelledby={tab === "login" ? "tab-login" : "tab-register"}
            >
              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                {error && (
                  <p role="alert" className="fk-alert fk-alert-error">
                    {error}
                  </p>
                )}

                {tab === "register" && (
                  <>
                    <div className="space-y-1.5">
                      <label htmlFor="auth-name" className="block text-sm font-medium">
                        Nama lengkap
                      </label>
                      <input
                        id="auth-name"
                        name="name"
                        autoComplete="name"
                        className="fk-input"
                        placeholder="Nama Anda"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="auth-ws" className="block text-sm font-medium">
                        Nama workspace (opsional)
                      </label>
                      <input
                        id="auth-ws"
                        name="workspaceName"
                        className="fk-input"
                        placeholder="Contoh: Studio Kreatif"
                        value={workspaceName}
                        onChange={(e) => setWorkspaceName(e.target.value)}
                      />
                    </div>
                  </>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="auth-email" className="block text-sm font-medium">
                    Email
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    name="email"
                    autoComplete="email"
                    className="fk-input"
                    placeholder="email@domain.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="auth-password" className="block text-sm font-medium">
                    Kata sandi
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    name="password"
                    autoComplete={tab === "login" ? "current-password" : "new-password"}
                    className="fk-input"
                    placeholder={tab === "register" ? "Minimal 8 karakter" : "Masukkan kata sandi"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>

                <button type="submit" disabled={busy} className="fk-btn fk-btn-primary w-full">
                  {busy
                    ? "Memproses..."
                    : tab === "login"
                      ? "Masuk ke Workspace"
                      : "Buat Akun & Workspace"}
                </button>
              </form>
            </div>

            <p className="mt-5 border-t border-[var(--border)] pt-4 text-xs text-[var(--text-subtle)]">
              Dengan masuk atau mendaftar, Anda menyetujui{" "}
              <Link href="/legal" className="font-semibold text-[var(--accent-text)] underline">
                Kebijakan Privasi & Ketentuan UU PDP
              </Link>
              .
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
