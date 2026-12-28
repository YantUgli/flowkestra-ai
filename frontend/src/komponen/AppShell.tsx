"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { ROLE_META } from "@/api/mock";
import type { Role, ViewMode } from "@/api/types";
import { useAppState } from "./AppContext";
import {
  IconBrief,
  IconBuilding,
  IconCaption,
  IconChart,
  IconCheckShield,
  IconClose,
  IconHistory,
  IconHome,
  IconMenu,
  IconMessage,
  IconTasks,
} from "./icons";

interface NavItem {
  href: string;
  label: string;
  dotColor: string;
  icon: ComponentType<{ className?: string }>;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: "Persiapan",
    items: [
      { href: "/", label: "Beranda", dotColor: "#3B82F6", icon: IconHome },
      { href: "/profil", label: "Profil", dotColor: "#3B82F6", icon: IconBuilding },
      { href: "/brief", label: "Brief & Chat", dotColor: "#8B5CF6", icon: IconBrief },
      { href: "/persetujuan", label: "Persetujuan", dotColor: "#22C55E", icon: IconCheckShield },
    ],
  },
  {
    title: "Eksekusi",
    items: [
      { href: "/tugas", label: "Tugas & Chat", dotColor: "#3B82F6", icon: IconTasks },
      { href: "/caption", label: "Caption", dotColor: "#F04444", icon: IconCaption },
      { href: "/penjualan", label: "Penjualan", dotColor: "#22C55E", icon: IconMessage },
    ],
  },
  {
    title: "Evaluasi",
    items: [
      { href: "/evaluasi", label: "Tautan & Evaluasi", dotColor: "#3B82F6", icon: IconChart },
      { href: "/riwayat", label: "Riwayat", dotColor: "#94A3B8", icon: IconHistory },
    ],
  },
];

const VIEW_MODES: { value: ViewMode; label: string }[] = [
  { value: "normal", label: "Normal" },
  { value: "loading", label: "Memuat" },
  { value: "empty", label: "Kosong" },
  { value: "error", label: "Gagal" },
];

function SidebarContent({
  onNavigate,
  onClose,
}: {
  onNavigate?: () => void;
  onClose?: () => void;
}) {
  const pathname = usePathname();
  const { accounts, activeRole, setActiveRole, companyName, sisaProsesAi } = useAppState();

  return (
    <div className="flex h-full flex-col px-4 py-4 text-white" data-surface="dark">
      <div className="mb-4 flex items-center justify-between gap-2 px-2">
        <Link
          href="/"
          onClick={onNavigate}
          className="flex min-h-[44px] items-center gap-3 rounded-[10px] pr-2"
        >
          <Image
            src="/brand/fk-logo-symbol-multicolor.svg"
            alt="Simbol Flowkestra"
            width={34}
            height={34}
            priority
            className="shrink-0"
          />
          <span className="leading-none">
            <span className="block font-display text-[17px] font-bold tracking-[0.06em] text-white">
              FLOWKESTRA
            </span>
            <span className="mt-1 block text-[11px] font-medium tracking-[0.08em] text-[var(--fk-deep-ink-muted)] uppercase">
              Ruang Campaign
            </span>
          </span>
        </Link>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup menu navigasi"
            className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] border border-[var(--fk-deep-ink-border)] text-white hover:bg-[var(--fk-deep-ink-elevated)]"
          >
            <IconClose className="h-5 w-5" />
          </button>
        ) : null}
      </div>

      <nav aria-label="Menu utama" className="fk-dark-scroll flex-1 space-y-3.5 overflow-y-auto pr-0.5">
        {NAV_GROUPS.map((group) => (
          <div key={group.title}>
            <p className="mb-1 px-3 text-[11px] font-semibold tracking-[0.06em] text-[var(--fk-deep-ink-muted)] uppercase">
              {group.title}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const isActive =
                  item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={isActive ? "page" : undefined}
                      className={`flex min-h-[44px] items-center gap-3 rounded-[12px] px-3 text-sm font-medium transition-colors ${
                        isActive
                          ? "bg-[var(--fk-deep-ink-elevated)] text-white ring-1 ring-[#334155]"
                          : "text-[#E2E8F0] hover:bg-[#111930] hover:text-white"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{
                          backgroundColor: isActive ? item.dotColor : "transparent",
                          border: isActive ? "none" : `1.5px solid ${item.dotColor}`,
                        }}
                      />
                      <Icon className="h-[18px] w-[18px] shrink-0 text-[#CBD5E1]" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="mt-3 space-y-2.5 border-t border-[var(--fk-deep-ink-border)] pt-3">
        <div className="rounded-[12px] border border-[var(--fk-deep-ink-border)] bg-[var(--fk-deep-ink-elevated)] px-3 py-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-xs font-medium text-[var(--fk-deep-ink-muted)]">Kuota AI</p>
            <p className="font-numeric text-sm font-medium text-white">
              {sisaProsesAi} tersisa
            </p>
          </div>
          <p className="mt-0.5 text-[11px] text-[var(--fk-deep-ink-muted)]">
            {companyName} (data tiruan)
          </p>
        </div>

        <div>
          <label
            htmlFor={onClose ? "role-select-mobile" : "role-select-desktop"}
            className="mb-1.5 flex items-center gap-2 px-1 text-xs font-medium text-[var(--fk-deep-ink-muted)]"
          >
            <span
              aria-hidden="true"
              className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[var(--fk-purple-600)] text-[11px] font-bold text-white"
            >
              {ROLE_META[activeRole].singkat}
            </span>
            <span>Peran aktif</span>
          </label>
          <select
            id={onClose ? "role-select-mobile" : "role-select-desktop"}
            value={activeRole}
            onChange={(event) => setActiveRole(event.target.value as Role)}
            className="min-h-[44px] w-full rounded-[12px] border border-[#334155] bg-[var(--fk-deep-ink-elevated)] px-3 text-sm font-medium text-white"
          >
            {accounts.map((account) => (
              <option key={account.peran} value={account.peran}>
                {account.nama}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { activeRole, viewMode, setViewMode, resetDemo } = useAppState();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const openDrawer = useCallback(async () => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    if (!dialog || !scroller) return;
    if (!dialog.open) {
      dialog.showModal();
    }
    if (!CSS.supports("scroll-initial-target", "nearest")) {
      scroller.scrollTo({ left: scroller.offsetWidth, behavior: "instant" });
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
    }
    scroller.scrollTo({ left: 0, behavior: "auto" });
  }, []);

  const closeDrawer = useCallback(() => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    if (!dialog || !scroller || !dialog.open) return;
    scroller.scrollTo({ left: scroller.offsetWidth, behavior: "auto" });
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    const sheet = sheetRef.current;
    if (!dialog || !sheet) return;

    const threshold = 1 / Math.max(window.innerWidth, 1);
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (!entry) return;
        if (entry.intersectionRatio < threshold && dialog.open) {
          dialog.close();
          setDrawerOpen(false);
          triggerRef.current?.focus();
        } else if (entry.intersectionRatio === 1) {
          setDrawerOpen(true);
        }
      },
      { root: dialog, threshold: [threshold, 1] },
    );
    observer.observe(sheet);

    const handleCancel = (event: Event) => {
      if (event.cancelable) {
        event.preventDefault();
        closeDrawer();
      }
    };
    const handleBackdropClick = (event: MouseEvent) => {
      if (event.target instanceof Node && !sheet.contains(event.target)) {
        closeDrawer();
      }
    };
    dialog.addEventListener("cancel", handleCancel);
    dialog.addEventListener("click", handleBackdropClick);

    return () => {
      observer.disconnect();
      dialog.removeEventListener("cancel", handleCancel);
      dialog.removeEventListener("click", handleBackdropClick);
    };
  }, [closeDrawer]);

  return (
    <div className="min-h-[100svh] bg-[var(--fk-bg-secondary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[10px] focus:bg-[var(--fk-blue-600)] focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white"
      >
        Lewati ke isi utama
      </a>

      {/* Persistent desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[264px] border-r border-[var(--fk-deep-ink-border)] bg-[var(--fk-deep-ink)] lg:block">
        <SidebarContent />
      </aside>

      {/* Mobile navigation drawer using top-layer <dialog> */}
      <dialog
        ref={dialogRef}
        className="fk-drawer"
        aria-label="Menu navigasi Flowkestra"
      >
        <div ref={scrollerRef} className="fk-drawer-scroller">
          <div ref={sheetRef} className="fk-drawer-sheet">
            <SidebarContent onNavigate={closeDrawer} onClose={closeDrawer} />
          </div>
        </div>
      </dialog>

      <div className="flex min-h-[100svh] min-w-0 flex-col lg:pl-[264px]">
        <header className="border-b border-[var(--fk-border-default)] bg-[var(--fk-bg-primary)] px-4 py-2.5 sm:sticky sm:top-0 sm:z-10 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                ref={triggerRef}
                type="button"
                onClick={openDrawer}
                aria-expanded={drawerOpen}
                aria-label="Buka menu navigasi"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] border border-[var(--fk-border-default)] bg-white px-3 text-sm font-semibold text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-secondary)] lg:hidden"
              >
                <IconMenu className="h-5 w-5" />
                <span>Menu</span>
              </button>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--fk-text-primary)]">
                  Data tiruan (§8.3)
                </p>
                <p className="text-xs text-[var(--fk-text-secondary)]">
                  Peran: {ROLE_META[activeRole].label}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={resetDemo}
              className="min-h-[44px] shrink-0 rounded-[12px] border border-[var(--fk-border-default)] bg-white px-3 text-xs font-semibold text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-secondary)] sm:order-3"
            >
              Ulang data
            </button>

            <div
              role="group"
              aria-label="Simulasi tampilan data"
              className="flex w-full items-center justify-between rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-1 sm:order-2 sm:w-auto sm:justify-start"
            >
              {VIEW_MODES.map((item) => {
                const active = viewMode === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setViewMode(item.value)}
                    aria-pressed={active}
                    className={`min-h-[44px] flex-1 rounded-[8px] px-2.5 text-xs font-semibold transition-colors sm:flex-none sm:px-3 ${
                      active
                        ? "bg-white text-[var(--fk-text-primary)] ring-1 ring-[var(--fk-border-default)]"
                        : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1200px] min-w-0 flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
