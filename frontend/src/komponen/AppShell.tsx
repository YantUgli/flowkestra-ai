"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import { ROLE_META } from "@/api/mock";
import type { Role, ViewMode } from "@/api/types";
import { AiCopilotPanel } from "./AiCopilotPanel";
import { useAppState } from "./AppContext";
import {
  IconBrief,
  IconBuilding,
  IconCaption,
  IconChart,
  IconCheckShield,
  IconClose,
  IconCompass,
  IconHistory,
  IconHome,
  IconLayers,
  IconMenu,
  IconMessage,
  IconPanelRight,
  IconTasks,
  IconUsers,
  IconWallet,
} from "./icons";
import { OnboardingWizard } from "./OnboardingWizard";

interface NavItem {
  href: string;
  label: string;
  dotColor: string;
  icon: ComponentType<{ className?: string }>;
  usulan?: boolean;
}

const WORKSPACE_ITEMS: NavItem[] = [
  { href: "/", label: "Dashboard", dotColor: "#3B82F6", icon: IconHome },
  { href: "/profil", label: "Memori & Setup AI", dotColor: "#8B5CF6", icon: IconBuilding },
];

const ROLE_NAV_ITEMS: Record<Role, NavItem[]> = {
  owner: [
    { href: "/persetujuan", label: "Persetujuan Brief", dotColor: "#22C55E", icon: IconCheckShield },
    { href: "/evaluasi", label: "Evaluasi & Omzet", dotColor: "#3B82F6", icon: IconChart },
    { href: "/finance", label: "Finance", dotColor: "#22C55E", icon: IconWallet, usulan: true },
    { href: "/riwayat", label: "Riwayat", dotColor: "#94A3B8", icon: IconHistory },
  ],
  kreatif: [
    { href: "/brief", label: "Brief & Kreatif", dotColor: "#8B5CF6", icon: IconBrief },
    { href: "/persetujuan", label: "Persetujuan", dotColor: "#22C55E", icon: IconCheckShield },
    { href: "/tugas", label: "Tugas & Chat", dotColor: "#3B82F6", icon: IconTasks },
  ],
  marketing: [
    { href: "/caption", label: "Caption", dotColor: "#F04444", icon: IconCaption },
    { href: "/evaluasi", label: "Tautan & Evaluasi", dotColor: "#3B82F6", icon: IconChart },
    { href: "/tugas", label: "Tugas Marketing", dotColor: "#3B82F6", icon: IconTasks },
  ],
  sales: [
    { href: "/penjualan", label: "CRM & Penjualan", dotColor: "#22C55E", icon: IconMessage },
    { href: "/tugas", label: "Tugas Sales", dotColor: "#3B82F6", icon: IconTasks },
    { href: "/brief", label: "Brief & Kreatif", dotColor: "#8B5CF6", icon: IconBrief },
  ],
  finance: [
    { href: "/finance", label: "Finance", dotColor: "#22C55E", icon: IconWallet, usulan: true },
    { href: "/evaluasi", label: "Evaluasi & Omzet", dotColor: "#3B82F6", icon: IconChart },
    { href: "/persetujuan", label: "Persetujuan Brief", dotColor: "#22C55E", icon: IconCheckShield },
  ],
};

const ALL_ROUTE_ITEMS: NavItem[] = [
  { href: "/brief", label: "Brief & Kreatif", dotColor: "#8B5CF6", icon: IconBrief },
  { href: "/persetujuan", label: "Persetujuan", dotColor: "#22C55E", icon: IconCheckShield },
  { href: "/tugas", label: "Tugas & Chat", dotColor: "#3B82F6", icon: IconTasks },
  { href: "/caption", label: "Caption", dotColor: "#F04444", icon: IconCaption },
  { href: "/penjualan", label: "CRM & Penjualan", dotColor: "#22C55E", icon: IconMessage },
  { href: "/finance", label: "Finance", dotColor: "#22C55E", icon: IconWallet, usulan: true },
  { href: "/evaluasi", label: "Tautan & Evaluasi", dotColor: "#3B82F6", icon: IconChart },
  { href: "/riwayat", label: "Riwayat", dotColor: "#94A3B8", icon: IconHistory },
];

const AGENT_COLLAB_ITEMS: NavItem[] = [
  { href: "/meeting", label: "Meeting Tim", dotColor: "#3B82F6", icon: IconUsers, usulan: true },
  { href: "/subagent", label: "Sub-Agent", dotColor: "#8B5CF6", icon: IconLayers, usulan: true },
];

const VIEW_MODES: { value: ViewMode; label: string }[] = [
  { value: "normal", label: "Normal" },
  { value: "loading", label: "Memuat" },
  { value: "empty", label: "Kosong" },
  { value: "error", label: "Gagal" },
];

function NavLinkRow({
  item,
  pathname,
  onNavigate,
}: {
  item: NavItem;
  pathname: string;
  onNavigate?: () => void;
}) {
  const isActive = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
  const Icon = item.icon;
  return (
    <li>
      <Link
        href={item.href}
        onClick={onNavigate}
        aria-current={isActive ? "page" : undefined}
        className={`flex min-h-[44px] items-center justify-between gap-2 rounded-[12px] px-3 text-sm font-medium transition-colors ${
          isActive
            ? "bg-[var(--fk-deep-ink-elevated)] text-white ring-1 ring-[#334155]"
            : "text-[#E2E8F0] hover:bg-[#111930] hover:text-white"
        }`}
      >
        <span className="flex min-w-0 items-center gap-2.5">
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
        </span>
        {item.usulan ? (
          <span className="shrink-0 rounded-full border border-[#475569] px-1.5 py-0.5 text-[10px] font-semibold text-[#CBD5E1]">
            PRD
          </span>
        ) : null}
      </Link>
    </li>
  );
}

function SidebarContent({
  onNavigate,
  onClose,
}: {
  onNavigate?: () => void;
  onClose?: () => void;
}) {
  const pathname = usePathname();
  const { accounts, activeRole, setActiveRole, companyName, sisaProsesAi } = useAppState();
  const [showAllMenus, setShowAllMenus] = useState(false);

  const roleItems = ROLE_NAV_ITEMS[activeRole];
  const activeRoleHrefs = new Set(roleItems.map((i) => i.href));
  const extraItems = ALL_ROUTE_ITEMS.filter((i) => !activeRoleHrefs.has(i.href));

  return (
    <div className="flex h-full flex-col px-3.5 py-4 text-white" data-surface="dark">
      <div className="mb-4 flex items-center justify-between gap-2 px-1.5">
        <Link
          href="/"
          onClick={onNavigate}
          className="flex min-h-[44px] items-center gap-2.5 rounded-[10px] pr-1"
        >
          <Image
            src="/brand/fk-logo-symbol-multicolor.svg"
            alt="Simbol Flowkestra"
            width={32}
            height={32}
            priority
            className="shrink-0"
          />
          <span className="leading-none">
            <span className="block font-display text-[16px] font-bold tracking-[0.06em] text-white">
              FLOWKESTRA
            </span>
            <span className="mt-1 block text-[10px] font-medium tracking-[0.08em] text-[var(--fk-deep-ink-muted)] uppercase">
              Ruang Agentic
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

      <nav
        aria-label="Menu utama"
        className="fk-dark-scroll flex-1 space-y-3.5 overflow-y-auto pr-0.5"
      >
        <div>
          <p className="mb-1 px-3 text-[11px] font-semibold tracking-[0.06em] text-[var(--fk-deep-ink-muted)] uppercase">
            Workspace
          </p>
          <ul className="space-y-0.5">
            {WORKSPACE_ITEMS.map((item) => (
              <NavLinkRow
                key={item.href}
                item={item}
                pathname={pathname}
                onNavigate={onNavigate}
              />
            ))}
          </ul>
        </div>

        <div>
          <p className="mb-1 px-3 text-[11px] font-semibold tracking-[0.06em] text-[var(--fk-deep-ink-muted)] uppercase">
            Menu {ROLE_META[activeRole].label}
          </p>
          <ul className="space-y-0.5">
            {roleItems.map((item) => (
              <NavLinkRow
                key={item.href}
                item={item}
                pathname={pathname}
                onNavigate={onNavigate}
              />
            ))}
          </ul>

          <button
            type="button"
            aria-expanded={showAllMenus}
            onClick={() => setShowAllMenus((prev) => !prev)}
            className="mt-1 flex min-h-[44px] w-full items-center justify-between rounded-[10px] px-3 text-xs font-semibold text-[var(--fk-deep-ink-muted)] hover:bg-[#111930] hover:text-white"
          >
            <span>{showAllMenus ? "Sembunyikan menu lain" : "Semua menu peran"}</span>
            <span aria-hidden="true">{showAllMenus ? "−" : "+"}</span>
          </button>
          {showAllMenus ? (
            <ul className="mt-1 space-y-0.5 border-l border-[var(--fk-deep-ink-border)] pl-2">
              {extraItems.map((item) => (
                <NavLinkRow
                  key={item.href}
                  item={item}
                  pathname={pathname}
                  onNavigate={onNavigate}
                />
              ))}
            </ul>
          ) : null}
        </div>

        <div>
          <p className="mb-1 px-3 text-[11px] font-semibold tracking-[0.06em] text-[var(--fk-deep-ink-muted)] uppercase">
            Kolaborasi &amp; Agent
          </p>
          <ul className="space-y-0.5">
            {AGENT_COLLAB_ITEMS.map((item) => (
              <NavLinkRow
                key={item.href}
                item={item}
                pathname={pathname}
                onNavigate={onNavigate}
              />
            ))}
          </ul>
        </div>
      </nav>

      <div className="mt-3 space-y-2.5 border-t border-[var(--fk-deep-ink-border)] pt-3">
        <div className="rounded-[12px] border border-[var(--fk-deep-ink-border)] bg-[var(--fk-deep-ink-elevated)] px-3 py-2">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-xs font-medium text-[var(--fk-deep-ink-muted)]">Kuota AI</p>
            <p className="font-numeric text-sm font-medium text-white">
              {sisaProsesAi} tersisa
            </p>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-[var(--fk-deep-ink-muted)]">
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
  const { activeRole, viewMode, setViewMode, resetDemo, setOnboardingOpen } = useAppState();
  const leftDialogRef = useRef<HTMLDialogElement>(null);
  const leftScrollerRef = useRef<HTMLDivElement>(null);
  const leftSheetRef = useRef<HTMLDivElement>(null);
  const leftTriggerRef = useRef<HTMLButtonElement>(null);
  const [leftDrawerOpen, setLeftDrawerOpen] = useState(false);

  const rightDialogRef = useRef<HTMLDialogElement>(null);
  const rightScrollerRef = useRef<HTMLDivElement>(null);
  const rightSheetRef = useRef<HTMLDivElement>(null);
  const rightTriggerRef = useRef<HTMLButtonElement>(null);
  const [rightDrawerOpen, setRightDrawerOpen] = useState(false);
  const [desktopAiOpen, setDesktopAiOpen] = useState(true);

  const openLeftDrawer = useCallback(async () => {
    const dialog = leftDialogRef.current;
    const scroller = leftScrollerRef.current;
    if (!dialog || !scroller) return;
    if (!dialog.open) dialog.showModal();
    if (!CSS.supports("scroll-initial-target", "nearest")) {
      scroller.scrollTo({ left: scroller.offsetWidth, behavior: "instant" });
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
    }
    scroller.scrollTo({ left: 0, behavior: "auto" });
  }, []);

  const closeLeftDrawer = useCallback(() => {
    const dialog = leftDialogRef.current;
    const scroller = leftScrollerRef.current;
    if (!dialog || !scroller || !dialog.open) return;
    scroller.scrollTo({ left: scroller.offsetWidth, behavior: "auto" });
  }, []);

  const openRightDrawer = useCallback(async () => {
    const dialog = rightDialogRef.current;
    const scroller = rightScrollerRef.current;
    if (!dialog || !scroller) return;
    if (!dialog.open) dialog.showModal();
    if (!CSS.supports("scroll-initial-target", "nearest")) {
      scroller.scrollTo({ left: 0, behavior: "instant" });
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
    }
    scroller.scrollTo({ left: scroller.scrollWidth, behavior: "auto" });
  }, []);

  const closeRightDrawer = useCallback(() => {
    const dialog = rightDialogRef.current;
    const scroller = rightScrollerRef.current;
    if (!dialog || !scroller || !dialog.open) return;
    scroller.scrollTo({ left: 0, behavior: "auto" });
  }, []);

  useEffect(() => {
    const dialog = leftDialogRef.current;
    const sheet = leftSheetRef.current;
    if (!dialog || !sheet) return;
    const threshold = 1 / Math.max(window.innerWidth, 1);
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (!entry) return;
        if (entry.intersectionRatio < threshold && dialog.open) {
          dialog.close();
          setLeftDrawerOpen(false);
          leftTriggerRef.current?.focus();
        } else if (entry.intersectionRatio === 1) {
          setLeftDrawerOpen(true);
        }
      },
      { root: dialog, threshold: [threshold, 1] },
    );
    observer.observe(sheet);

    const handleCancel = (event: Event) => {
      if (event.cancelable) {
        event.preventDefault();
        closeLeftDrawer();
      }
    };
    const handleBackdrop = (event: MouseEvent) => {
      if (event.target instanceof Node && !sheet.contains(event.target)) {
        closeLeftDrawer();
      }
    };
    dialog.addEventListener("cancel", handleCancel);
    dialog.addEventListener("click", handleBackdrop);
    return () => {
      observer.disconnect();
      dialog.removeEventListener("cancel", handleCancel);
      dialog.removeEventListener("click", handleBackdrop);
    };
  }, [closeLeftDrawer]);

  useEffect(() => {
    const dialog = rightDialogRef.current;
    const sheet = rightSheetRef.current;
    if (!dialog || !sheet) return;
    const threshold = 1 / Math.max(window.innerWidth, 1);
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (!entry) return;
        if (entry.intersectionRatio < threshold && dialog.open) {
          dialog.close();
          setRightDrawerOpen(false);
          rightTriggerRef.current?.focus();
        } else if (entry.intersectionRatio === 1) {
          setRightDrawerOpen(true);
        }
      },
      { root: dialog, threshold: [threshold, 1] },
    );
    observer.observe(sheet);

    const handleCancel = (event: Event) => {
      if (event.cancelable) {
        event.preventDefault();
        closeRightDrawer();
      }
    };
    const handleBackdrop = (event: MouseEvent) => {
      if (event.target instanceof Node && !sheet.contains(event.target)) {
        closeRightDrawer();
      }
    };
    dialog.addEventListener("cancel", handleCancel);
    dialog.addEventListener("click", handleBackdrop);
    return () => {
      observer.disconnect();
      dialog.removeEventListener("cancel", handleCancel);
      dialog.removeEventListener("click", handleBackdrop);
    };
  }, [closeRightDrawer]);

  function handleAiToggle() {
    if (typeof window !== "undefined" && window.innerWidth >= 1280) {
      setDesktopAiOpen((prev) => !prev);
      return;
    }
    if (rightDrawerOpen) {
      closeRightDrawer();
    } else {
      openRightDrawer();
    }
  }

  return (
    <div className="min-h-[100svh] bg-[var(--fk-bg-secondary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[10px] focus:bg-[var(--fk-blue-600)] focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white"
      >
        Lewati ke isi utama
      </a>

      {/* Left persistent sidebar (desktop >= 1024px) */}
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[252px] border-r border-[var(--fk-deep-ink-border)] bg-[var(--fk-deep-ink)] lg:block">
        <SidebarContent />
      </aside>

      {/* Left navigation drawer (mobile / tablet < 1024px) */}
      <dialog ref={leftDialogRef} className="fk-drawer" aria-label="Menu navigasi Flowkestra">
        <div ref={leftScrollerRef} className="fk-drawer-scroller">
          <div ref={leftSheetRef} className="fk-drawer-sheet">
            <SidebarContent onNavigate={closeLeftDrawer} onClose={closeLeftDrawer} />
          </div>
        </div>
      </dialog>

      {/* Right persistent AI Copilot panel (desktop >= 1280px) */}
      {desktopAiOpen ? (
        <aside
          aria-label="Panel Asisten AI"
          className="fixed inset-y-0 right-0 z-20 hidden w-[328px] border-l border-[var(--fk-border-default)] bg-white xl:block"
        >
          <AiCopilotPanel
            idPrefix="desktop-copilot"
            onClose={() => setDesktopAiOpen(false)}
          />
        </aside>
      ) : null}

      {/* Right AI Copilot drawer (mobile / tablet < 1280px) */}
      <dialog
        ref={rightDialogRef}
        className="fk-drawer fk-drawer-right"
        aria-label="Panel chat Asisten AI"
      >
        <div ref={rightScrollerRef} className="fk-drawer-scroller-right">
          <div ref={rightSheetRef} className="fk-drawer-sheet-right">
            <AiCopilotPanel
              idPrefix="mobile-copilot"
              onClose={closeRightDrawer}
              onNavigate={closeRightDrawer}
            />
          </div>
        </div>
      </dialog>

      {/* Center workspace canvas */}
      <div
        className={`flex min-h-[100svh] min-w-0 flex-col lg:pl-[252px] ${
          desktopAiOpen ? "xl:pr-[328px]" : ""
        }`}
      >
        <header className="border-b border-[var(--fk-border-default)] bg-[var(--fk-bg-primary)] px-4 py-2.5 sm:sticky sm:top-0 sm:z-10 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <button
                ref={leftTriggerRef}
                type="button"
                onClick={openLeftDrawer}
                aria-expanded={leftDrawerOpen}
                aria-label="Buka menu navigasi"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] border border-[var(--fk-border-default)] bg-white px-3 text-sm font-semibold text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-secondary)] lg:hidden"
              >
                <IconMenu className="h-5 w-5" />
                <span>Menu</span>
              </button>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[var(--fk-text-primary)]">
                  Data tiruan (§8.3)
                </p>
                <p className="truncate text-xs text-[var(--fk-text-secondary)]">
                  Peran: {ROLE_META[activeRole].label}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:order-3">
              <button
                type="button"
                onClick={() => setOnboardingOpen(true)}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[12px] border border-[#DDD6FE] bg-[var(--fk-purple-50)] px-3 text-xs font-semibold text-[var(--fk-purple-600)] hover:bg-[#EDE9FE]"
              >
                <IconCompass className="h-4 w-4 shrink-0" />
                <span>Setup AI</span>
              </button>
              <button
                type="button"
                onClick={resetDemo}
                className="min-h-[44px] shrink-0 whitespace-nowrap rounded-[12px] border border-[var(--fk-border-default)] bg-white px-3 text-xs font-semibold text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-secondary)]"
              >
                Ulang
              </button>
              <button
                ref={rightTriggerRef}
                type="button"
                onClick={openRightDrawer}
                aria-expanded={rightDrawerOpen}
                aria-label="Buka panel chat AI"
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[12px] border border-[var(--fk-purple-600)] bg-[var(--fk-purple-600)] px-3 text-xs font-semibold text-white hover:bg-[#5B21B6] xl:hidden"
              >
                <IconPanelRight className="h-4 w-4 shrink-0" />
                <span>Chat AI</span>
              </button>
              <button
                type="button"
                onClick={handleAiToggle}
                aria-expanded={desktopAiOpen}
                aria-label="Buka atau tutup panel chat AI"
                className={`hidden min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[12px] border px-3 text-xs font-semibold xl:inline-flex ${
                  desktopAiOpen
                    ? "border-[var(--fk-border-default)] bg-white text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-secondary)]"
                    : "border-[var(--fk-purple-600)] bg-[var(--fk-purple-600)] text-white hover:bg-[#5B21B6]"
                }`}
              >
                <IconPanelRight className="h-4 w-4 shrink-0" />
                <span>{desktopAiOpen ? "Tutup AI" : "Chat AI"}</span>
              </button>
            </div>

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
                    className={`min-h-[44px] flex-1 rounded-[8px] px-2 text-xs font-semibold transition-colors sm:flex-none sm:px-2.5 ${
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
          className="mx-auto w-full max-w-[1040px] min-w-0 flex-1 px-4 py-6 sm:px-6 sm:py-7"
        >
          {children}
        </main>
      </div>

      <OnboardingWizard />
    </div>
  );
}
