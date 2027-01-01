"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { api, ApiError, type NotificationItem } from "@/lib/api";
import { useAuth } from "./AuthProvider";
import {
  BrandMark,
  IconBell,
  IconBuilding,
  IconClose,
  IconGrid,
  IconLayout,
  IconLogout,
  IconMegaphone,
  IconMenu,
  IconMoon,
  IconPlus,
  IconShield,
  IconSun,
  IconUsers,
} from "./Icons";

interface AppShellProps {
  workspaceId: string;
  children: React.ReactNode;
}

export function AppShell({ workspaceId, children }: AppShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, workspaces, loading, theme, toggleTheme, refreshWorkspaces, logout } = useAuth();

  const drawerRef = useRef<HTMLDialogElement>(null);
  const createDialogRef = useRef<HTMLDialogElement>(null);
  const bellWrapRef = useRef<HTMLDivElement>(null);

  const [notifOpen, setNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifError, setNotifError] = useState<string | null>(null);

  const [newWsName, setNewWsName] = useState("");
  const [newWsIndustry, setNewWsIndustry] = useState("");
  const [newWsType, setNewWsType] = useState<"b2c" | "b2b" | "both">("b2c");
  const [wsBusy, setWsBusy] = useState(false);
  const [wsError, setWsError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/auth");
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (!user || !workspaceId) return;
    let active = true;
    api.notifications
      .unreadCount(workspaceId)
      .then((res) => {
        if (active) setUnreadCount(res.count);
      })
      .catch(() => {
        // Keep previous count quietly
      });
    return () => {
      active = false;
    };
  }, [user, workspaceId]);

  useEffect(() => {
    if (!notifOpen || !user || !workspaceId) return;
    let active = true;
    api.notifications
      .list(workspaceId)
      .then((items) => {
        if (!active) return;
        setNotifications(items);
        setUnreadCount(items.filter((i) => i.read_at === null).length);
      })
      .catch((err) => {
        if (!active) return;
        setNotifError(err instanceof ApiError ? err.message : "Gagal memuat notifikasi.");
      })
      .finally(() => {
        if (active) setNotifLoading(false);
      });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setNotifOpen(false);
    };
    const onClickOutside = (e: MouseEvent) => {
      if (bellWrapRef.current && !bellWrapRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mousedown", onClickOutside);
    return () => {
      active = false;
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mousedown", onClickOutside);
    };
  }, [notifOpen, user, workspaceId]);

  const handleMarkAllRead = async () => {
    try {
      await api.notifications.markAllRead(workspaceId);
      const now = Date.now();
      setNotifications((prev) => prev.map((n) => ({ ...n, read_at: n.read_at ?? now })));
      setUnreadCount(0);
    } catch (err) {
      setNotifError(err instanceof ApiError ? err.message : "Gagal menandai semua terbaca.");
    }
  };

  const handleMarkOneRead = async (id: string) => {
    try {
      await api.notifications.markRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read_at: n.read_at ?? Date.now() } : n)),
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // Ignore single read failure
    }
  };

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWsName.trim()) {
      setWsError("Nama workspace wajib diisi.");
      return;
    }
    setWsBusy(true);
    setWsError(null);
    try {
      const created = await api.workspaces.create({
        name: newWsName.trim(),
        industry: newWsIndustry.trim() || undefined,
        customer_type: newWsType,
      });
      await refreshWorkspaces();
      setNewWsName("");
      setNewWsIndustry("");
      createDialogRef.current?.close();
      drawerRef.current?.close();
      router.push(`/w/${created.id}`);
    } catch (err) {
      setWsError(err instanceof ApiError ? err.message : "Gagal membuat workspace.");
    } finally {
      setWsBusy(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    router.replace("/auth");
  };

  const activeWorkspace = workspaces.find((w) => w.id === workspaceId);
  const overviewHref = `/w/${workspaceId}`;
  const companyHref = `/w/${workspaceId}/company`;
  const marketingHref = `/w/${workspaceId}/marketing`;
  const creativeHref = `/w/${workspaceId}/creative`;
  const salesHref = `/w/${workspaceId}/sales`;
  const isOverview = pathname === overviewHref;
  const isCompany = pathname.startsWith(companyHref);
  const isMarketing = pathname.startsWith(marketingHref);
  const isCreative = pathname.startsWith(creativeHref);
  const isSales = pathname.startsWith(salesHref);

  const closeDrawer = () => {
    drawerRef.current?.close();
  };

  const renderNavBody = (inDrawer: boolean) => (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-2">
          <Link
            href={overviewHref}
            onClick={inDrawer ? closeDrawer : undefined}
            className="flex items-center gap-2.5 font-semibold text-[var(--text)]"
          >
            <BrandMark className="h-7 w-7 shrink-0" />
            <span className="font-[family-name:var(--font-display)] text-lg tracking-tight">
              Flowkestra
            </span>
          </Link>
          {inDrawer && (
            <button
              type="button"
              onClick={closeDrawer}
              aria-label="Tutup menu navigasi"
              className="fk-btn fk-btn-ghost fk-btn-sm px-2"
            >
              <IconClose />
            </button>
          )}
        </div>

        <div className="space-y-2">
          <label htmlFor={inDrawer ? "ws-switcher-m" : "ws-switcher"} className="block text-xs font-semibold text-[var(--text-subtle)]">
            Workspace aktif
          </label>
          <select
            id={inDrawer ? "ws-switcher-m" : "ws-switcher"}
            className="fk-select text-sm"
            value={workspaceId}
            onChange={(e) => {
              const target = e.target.value;
              if (inDrawer) closeDrawer();
              router.push(`/w/${target}`);
            }}
          >
            {workspaces.length === 0 && <option value={workspaceId}>Memuat...</option>}
            {workspaces.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.name} ({ws.role})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => createDialogRef.current?.showModal()}
            className="fk-btn fk-btn-secondary w-full justify-start text-sm"
          >
            <IconPlus />
            <span>Buat workspace baru</span>
          </button>
        </div>

        <nav aria-label="Navigasi workspace" className="space-y-1">
          <p className="px-2 pb-1 text-xs font-semibold text-[var(--text-subtle)]">Fondasi</p>
          <Link
            href={overviewHref}
            onClick={inDrawer ? closeDrawer : undefined}
            aria-current={isOverview ? "page" : undefined}
            className={`flex min-h-[44px] items-center gap-2.5 rounded-[var(--radius-control)] px-3 text-sm font-medium transition-colors ${
              isOverview
                ? "bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]"
                : "text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
            }`}
          >
            <IconGrid />
            <span>Ringkasan Workspace</span>
          </Link>
          <Link
            href={companyHref}
            onClick={inDrawer ? closeDrawer : undefined}
            aria-current={isCompany ? "page" : undefined}
            className={`flex min-h-[44px] items-center gap-2.5 rounded-[var(--radius-control)] px-3 text-sm font-medium transition-colors ${
              isCompany
                ? "bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]"
                : "text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
            }`}
          >
            <IconBuilding />
            <span>Company Hub</span>
          </Link>

          <p className="px-2 pb-1 pt-3 text-xs font-semibold text-[var(--text-subtle)]">
            Marketing
          </p>
          <Link
            href={marketingHref}
            onClick={inDrawer ? closeDrawer : undefined}
            aria-current={isMarketing ? "page" : undefined}
            className={`flex min-h-[44px] items-center gap-2.5 rounded-[var(--radius-control)] px-3 text-sm font-medium transition-colors ${
              isMarketing
                ? "bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]"
                : "text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
            }`}
          >
            <IconMegaphone />
            <span>Marketing Studio</span>
          </Link>

          <p className="px-2 pb-1 pt-3 text-xs font-semibold text-[var(--text-subtle)]">
            Creative & Docs
          </p>
          <Link
            href={creativeHref}
            onClick={inDrawer ? closeDrawer : undefined}
            aria-current={isCreative ? "page" : undefined}
            className={`flex min-h-[44px] items-center gap-2.5 rounded-[var(--radius-control)] px-3 text-sm font-medium transition-colors ${
              isCreative
                ? "bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]"
                : "text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
            }`}
          >
            <IconLayout />
            <span>Creative & Docs</span>
          </Link>

          <p className="px-2 pb-1 pt-3 text-xs font-semibold text-[var(--text-subtle)]">
            Sales & Ops
          </p>
          <Link
            href={salesHref}
            onClick={inDrawer ? closeDrawer : undefined}
            aria-current={isSales ? "page" : undefined}
            className={`flex min-h-[44px] items-center gap-2.5 rounded-[var(--radius-control)] px-3 text-sm font-medium transition-colors ${
              isSales
                ? "bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]"
                : "text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
            }`}
          >
            <IconUsers />
            <span>Sales & Ops CRM</span>
          </Link>

          <p className="px-2 pb-1 pt-3 text-xs font-semibold text-[var(--text-subtle)]">
            Kepatuhan
          </p>
          <Link
            href="/legal"
            onClick={inDrawer ? closeDrawer : undefined}
            className="flex min-h-[44px] items-center gap-2.5 rounded-[var(--radius-control)] px-3 text-sm font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
          >
            <IconShield />
            <span>Privasi & UU PDP</span>
          </Link>
        </nav>
      </div>

      <div className="space-y-3 border-t border-[var(--border)] pt-4">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-[var(--text)]">
            {user?.display_name || user?.name || "Akun"}
          </p>
          <p className="truncate text-xs text-[var(--text-subtle)]">{user?.email}</p>
        </div>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="fk-btn fk-btn-secondary w-full justify-start text-sm"
        >
          <IconLogout />
          <span>Keluar</span>
        </button>
      </div>
    </div>
  );

  if (loading || !user) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--bg)] p-6">
        <p className="text-sm text-[var(--text-muted)]">Memverifikasi sesi akun...</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh bg-[var(--bg)] text-[var(--text)]">
      <aside className="hidden w-64 shrink-0 border-r border-[var(--border)] bg-[var(--surface)] lg:block">
        <div className="sticky top-0 h-dvh overflow-y-auto">{renderNavBody(false)}</div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => drawerRef.current?.showModal()}
              aria-label="Buka menu navigasi"
              className="fk-btn fk-btn-secondary px-2.5 lg:hidden"
            >
              <IconMenu />
            </button>
            <div className="min-w-0">
              <p className="truncate font-[family-name:var(--font-display)] text-sm font-semibold text-[var(--text)] sm:text-base">
                {activeWorkspace?.name || "Workspace"}
              </p>
              <p className="truncate text-xs text-[var(--text-subtle)]">
                {isCompany
                  ? "Company Hub"
                  : isMarketing
                    ? "Marketing Studio"
                    : isCreative
                      ? "Creative & Docs"
                      : isSales
                        ? "Sales & Ops CRM"
                        : "Ringkasan"}
                {activeWorkspace?.role ? ` · ${activeWorkspace.role}` : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "light" ? "Aktifkan mode gelap" : "Aktifkan mode terang"}
              className="fk-btn fk-btn-secondary px-3"
              title={theme === "light" ? "Mode gelap" : "Mode terang"}
            >
              {theme === "light" ? <IconMoon /> : <IconSun />}
              <span className="hidden sm:inline">{theme === "light" ? "Gelap" : "Terang"}</span>
            </button>

            <div className="relative" ref={bellWrapRef}>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((prev) => {
                    const next = !prev;
                    if (next) {
                      setNotifLoading(true);
                      setNotifError(null);
                    }
                    return next;
                  });
                }}
                aria-label={`Notifikasi${unreadCount > 0 ? `, ${unreadCount} belum dibaca` : ""}`}
                aria-expanded={notifOpen}
                className="fk-btn fk-btn-secondary relative px-3"
              >
                <IconBell />
                {unreadCount > 0 && (
                  <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[11px] font-bold leading-none text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  role="dialog"
                  aria-label="Daftar notifikasi"
                  className="absolute right-0 mt-2 w-[min(360px,calc(100vw-24px))] rounded-[var(--radius-panel)] border border-[var(--border-strong)] bg-[var(--surface)] p-3 shadow-[var(--shadow-overlay)]"
                >
                  <div className="mb-2 flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2">
                    <h2 className="text-sm font-semibold text-[var(--text)]">Notifikasi</h2>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleMarkAllRead()}
                        className="fk-btn fk-btn-ghost fk-btn-sm text-xs"
                      >
                        Tandai semua dibaca
                      </button>
                    )}
                  </div>

                  {notifLoading && (
                    <p className="py-4 text-center text-sm text-[var(--text-muted)]">
                      Memuat notifikasi...
                    </p>
                  )}
                  {notifError && <p className="fk-alert fk-alert-error text-xs">{notifError}</p>}
                  {!notifLoading && !notifError && notifications.length === 0 && (
                    <p className="py-4 text-center text-sm text-[var(--text-muted)]">
                      Belum ada notifikasi di workspace ini.
                    </p>
                  )}
                  {!notifLoading && !notifError && notifications.length > 0 && (
                    <ul className="max-h-72 divide-y divide-[var(--border)] overflow-y-auto">
                      {notifications.map((n) => (
                        <li key={n.id} className="py-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p
                                className={`text-sm ${
                                  n.read_at === null
                                    ? "font-semibold text-[var(--text)]"
                                    : "font-medium text-[var(--text-muted)]"
                                }`}
                              >
                                {n.title}
                              </p>
                              <p className="mt-0.5 text-xs text-[var(--text-subtle)]">
                                {n.summary}
                              </p>
                            </div>
                            {n.read_at === null && (
                              <button
                                type="button"
                                onClick={() => void handleMarkOneRead(n.id)}
                                className="fk-btn fk-btn-ghost fk-btn-sm shrink-0 text-xs"
                              >
                                Baca
                              </button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
          {children}
        </main>
      </div>

      <dialog
        ref={drawerRef}
        className="fk-drawer"
        aria-label="Menu navigasi mobile"
        onClick={(e) => {
          if (e.target === drawerRef.current) drawerRef.current.close();
        }}
      >
        {renderNavBody(true)}
      </dialog>

      <dialog
        ref={createDialogRef}
        className="fk-dialog"
        aria-labelledby="create-ws-title"
        onClick={(e) => {
          if (e.target === createDialogRef.current) createDialogRef.current.close();
        }}
      >
        <form onSubmit={handleCreateWorkspace} className="space-y-4 p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 id="create-ws-title" className="text-lg font-semibold">
              Buat Workspace Baru
            </h2>
            <button
              type="button"
              onClick={() => createDialogRef.current?.close()}
              aria-label="Tutup dialog"
              className="fk-btn fk-btn-ghost fk-btn-sm px-2"
            >
              <IconClose />
            </button>
          </div>
          {wsError && (
            <p role="alert" className="fk-alert fk-alert-error">
              {wsError}
            </p>
          )}
          <div className="space-y-1.5">
            <label htmlFor="new-ws-name" className="block text-sm font-medium">
              Nama workspace
            </label>
            <input
              id="new-ws-name"
              className="fk-input"
              placeholder="Contoh: Kopi Nusantara"
              value={newWsName}
              onChange={(e) => setNewWsName(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="new-ws-industry" className="block text-sm font-medium">
              Industri (opsional)
            </label>
            <input
              id="new-ws-industry"
              className="fk-input"
              placeholder="Contoh: Kuliner, Skincare, Jasa B2B"
              value={newWsIndustry}
              onChange={(e) => setNewWsIndustry(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="new-ws-type" className="block text-sm font-medium">
              Tipe pelanggan
            </label>
            <select
              id="new-ws-type"
              className="fk-select"
              value={newWsType}
              onChange={(e) => setNewWsType(e.target.value as "b2c" | "b2b" | "both")}
            >
              <option value="b2c">B2C</option>
              <option value="b2b">B2B</option>
              <option value="both">B2C dan B2B</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => createDialogRef.current?.close()}
              className="fk-btn fk-btn-secondary"
            >
              Batal
            </button>
            <button type="submit" disabled={wsBusy} className="fk-btn fk-btn-primary">
              {wsBusy ? "Membuat..." : "Buat Workspace"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
