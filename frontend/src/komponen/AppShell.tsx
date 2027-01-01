"use client";

import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import { ROLE_META } from "@/api/mock";
import { BUSINESS_MODEL_META } from "@/api/roleModules";
import type { Role, ViewMode } from "@/api/types";
import { AiCopilotPanel } from "./AiCopilotPanel";
import { useAppState } from "./AppContext";
import { BusinessSwitcherModal } from "./BusinessSwitcherModal";
import { CommandMenu } from "./CommandMenu";
import {
  IconBrief,
  IconBuilding,
  IconCaption,
  IconChart,
  IconCheck,
  IconCheckShield,
  IconChevronDown,
  IconClose,
  IconCompass,
  IconHistory,
  IconHome,
  IconLayers,
  IconMenu,
  IconMessage,
  IconPanelRight,
  IconPlus,
  IconSearch,
  IconSettings,
  IconSidebarCollapse,
  IconTasks,
  IconUsers,
  IconWallet,
} from "./icons";
import { FeatureTourOverlay } from "./FeatureTourOverlay";
import { OnboardingWizard } from "./OnboardingWizard";
import { isPointInSafeTriangle } from "./safeTriangle";
import { ThemeToggle } from "./ThemeToggle";
import { TransitionLink } from "./TransitionLink";
import { UndoToast } from "./UndoToast";
import { Badge, Button, StatusBanner } from "./ui";

interface NavItem {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string; weight?: "regular" | "fill" | "bold" }>;
}

const WORKSPACE_ITEMS: NavItem[] = [
  { href: "/", label: "Dashboard", icon: IconHome },
  { href: "/profil", label: "Profil Bisnis", icon: IconBuilding },
];

const ROLE_NAV_ITEMS: Record<Role, NavItem[]> = {
  owner: [
    { href: "/persetujuan", label: "Persetujuan Brief", icon: IconCheckShield },
    { href: "/evaluasi", label: "Evaluasi", icon: IconChart },
    { href: "/riwayat", label: "Riwayat", icon: IconHistory },
  ],
  kreatif: [
    { href: "/brief", label: "Brief Campaign", icon: IconBrief },
    { href: "/persetujuan", label: "Persetujuan Brief", icon: IconCheckShield },
    { href: "/tugas", label: "Tugas & Chat", icon: IconTasks },
  ],
  marketing: [
    { href: "/caption", label: "Caption (TOFU)", icon: IconCaption },
    { href: "/evaluasi", label: "Evaluasi", icon: IconChart },
    { href: "/tugas", label: "Tugas & Chat", icon: IconTasks },
  ],
  sales: [
    { href: "/penjualan", label: "CRM & Pesan WA", icon: IconMessage },
    { href: "/tugas", label: "Tugas & Chat", icon: IconTasks },
    { href: "/brief", label: "Brief Campaign", icon: IconBrief },
  ],
  finance: [
    { href: "/finance", label: "Finance & Kas", icon: IconWallet },
    { href: "/evaluasi", label: "Evaluasi", icon: IconChart },
    { href: "/persetujuan", label: "Persetujuan Brief", icon: IconCheckShield },
  ],
};

const MVP_ROUTE_ITEMS: NavItem[] = [
  { href: "/brief", label: "Brief Campaign", icon: IconBrief },
  { href: "/persetujuan", label: "Persetujuan Brief", icon: IconCheckShield },
  { href: "/tugas", label: "Tugas & Chat", icon: IconTasks },
  { href: "/caption", label: "Caption (TOFU)", icon: IconCaption },
  { href: "/penjualan", label: "CRM & Pesan WA", icon: IconMessage },
  { href: "/evaluasi", label: "Evaluasi", icon: IconChart },
  { href: "/riwayat", label: "Riwayat", icon: IconHistory },
];

const MVP_CORE_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Beranda",
    items: [
      { href: "/", label: "Beranda", icon: IconHome },
      { href: "/persetujuan", label: "Persetujuan", icon: IconCheckShield },
    ],
  },
  {
    label: "Campaign",
    items: [
      { href: "/brief", label: "Brief & Peta", icon: IconBrief },
      { href: "/evaluasi", label: "Evaluasi", icon: IconChart },
      { href: "/tugas", label: "Tugas", icon: IconTasks },
    ],
  },
  {
    label: "Studio",
    items: [{ href: "/caption", label: "Caption & Tautan", icon: IconCaption }],
  },
  {
    label: "Pelanggan",
    items: [{ href: "/penjualan", label: "Pelanggan & WA", icon: IconMessage }],
  },
  {
    label: "Perusahaan",
    items: [
      { href: "/profil", label: "Profil", icon: IconBuilding },
      { href: "/riwayat", label: "Riwayat", icon: IconHistory },
    ],
  },
];

const EXPANSION_ITEMS: NavItem[] = [
  { href: "/strategi", label: "Strategi", icon: IconCompass },
  { href: "/finance", label: "Finance & Kas", icon: IconWallet },
  { href: "/meeting", label: "Meeting Tim", icon: IconUsers },
  { href: "/subagent", label: "Sub-Agent", icon: IconLayers },
  { href: "/pengaturan", label: "Pengaturan", icon: IconSettings },
];

const PAGE_TITLES: Record<string, string> = {
  "/": "Dashboard",
  "/strategi": "Strategi (Ekspansi)",
  "/profil": "Profil Bisnis",
  "/brief": "Brief Campaign",
  "/persetujuan": "Persetujuan Brief",
  "/tugas": "Tugas & Chat",
  "/caption": "Caption (TOFU)",
  "/penjualan": "CRM & Pesan WA (BOFU)",
  "/evaluasi": "Evaluasi",
  "/finance": "Finance & Kas (Ekspansi)",
  "/meeting": "Meeting Tim (Ekspansi)",
  "/subagent": "Sub-Agent (Ekspansi)",
  "/pengaturan": "Pengaturan (Ekspansi)",
  "/admin": "Beranda Admin",
  "/masuk": "Masuk & Daftar",
  "/riwayat": "Riwayat",
};

function NavRow({
  item,
  pathname,
  collapsed = false,
  onNavigate,
}: {
  item: NavItem;
  pathname: string;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const isActive = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
  const Icon = item.icon;
  return (
    <li>
      <TransitionLink
        href={item.href}
        data-tour-target={`nav-${item.href}`}
        onClick={onNavigate}
        title={collapsed ? item.label : undefined}
        aria-label={collapsed ? item.label : undefined}
        aria-current={isActive ? "page" : undefined}
        className={`fk-interactive relative flex h-[36px] items-center rounded-[8px] text-[13px] ${
          collapsed ? "justify-center px-0" : "gap-2.5 px-2.5"
        } ${
          isActive
            ? "bg-[var(--fk-bg-sidebar-elevated)] font-semibold text-[var(--fk-text-sidebar-active)] before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-r-full before:bg-[var(--fk-blue-600)]"
            : "font-medium text-[var(--fk-text-sidebar)] hover:bg-[var(--fk-bg-sidebar-hover)] hover:text-[var(--fk-text-primary)]"
        }`}
      >
        <Icon className="h-[17px] w-[17px] shrink-0" weight={isActive ? "fill" : "regular"} />
        {collapsed ? null : <span className="truncate">{item.label}</span>}
      </TransitionLink>
    </li>
  );
}

function BusinessSwitcher({
  collapsed = false,
  onOpenAddBusiness,
  onNavigate,
}: {
  collapsed?: boolean;
  onOpenAddBusiness: () => void;
  onNavigate?: () => void;
}) {
  const { businesses, activeBusiness, switchBusiness } = useAppState();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const handleOutside = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node | null)) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", handleKey);
    document.addEventListener("mousedown", handleOutside);
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.removeEventListener("mousedown", handleOutside);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative mb-4">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`Ganti perusahaan aktif (${activeBusiness.nama})`}
        title={collapsed ? activeBusiness.nama : undefined}
        onClick={() => setOpen((prev) => !prev)}
        className={`fk-interactive flex min-h-[40px] w-full items-center rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] py-1.5 text-left hover:border-[var(--fk-border-strong)] ${
          collapsed ? "justify-center px-0" : "justify-between gap-2 px-2"
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className="font-numeric inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] bg-[var(--fk-blue-600)] text-[11px] font-bold text-white"
          >
            {activeBusiness.inisial}
          </span>
          {collapsed ? null : (
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-semibold leading-tight text-[var(--fk-text-primary)]">
                {activeBusiness.nama}
              </span>
              <span className="block truncate text-[11px] text-[var(--fk-text-secondary)]">
                {BUSINESS_MODEL_META[activeBusiness.modelBisnis].singkat} · {businesses.length} bisnis
              </span>
            </span>
          )}
        </div>
        {collapsed ? null : (
          <IconChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-[var(--fk-text-secondary)] transition-transform duration-150 ${
              open ? "rotate-180" : ""
            }`}
          />
        )}
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Daftar perusahaan"
          className={`fk-popover-enter origin-top absolute top-full z-40 mt-1.5 rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-1.5 shadow-[var(--fk-shadow-float)] ${
            collapsed ? "left-0 w-[220px]" : "left-0 right-0"
          }`}
        >
          <p className="px-2.5 pb-1 pt-1 text-[11px] font-semibold text-[var(--fk-text-secondary)]">
            Ganti perusahaan
          </p>
          {businesses.map((biz) => {
            const selected = biz.id === activeBusiness.id;
            return (
              <button
                key={biz.id}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                onClick={() => {
                  switchBusiness(biz.id);
                  setOpen(false);
                  onNavigate?.();
                }}
                className={`fk-interactive flex min-h-[40px] w-full items-center justify-between gap-2 rounded-[9px] px-2.5 text-left text-sm ${
                  selected
                    ? "bg-[var(--fk-bg-subtle)] font-semibold text-[var(--fk-text-primary)]"
                    : "text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-secondary)]"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="font-numeric inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] bg-[var(--fk-bg-subtle)] text-[10px] font-bold text-[var(--fk-text-secondary)]">
                    {biz.inisial}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate">{biz.nama}</span>
                    <span className="block text-[10px] font-normal text-[var(--fk-text-secondary)]">
                      {BUSINESS_MODEL_META[biz.modelBisnis].singkat}
                    </span>
                  </span>
                </span>
                {selected ? (
                  <IconCheck className="fk-pop-check h-3.5 w-3.5 shrink-0 text-[var(--fk-green-text)]" />
                ) : null}
              </button>
            );
          })}
          <div className="my-1 border-t border-[var(--fk-border-default)]" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onNavigate?.();
              onOpenAddBusiness();
            }}
            className="fk-interactive flex min-h-[40px] w-full items-center gap-2 rounded-[9px] px-2.5 text-left text-sm font-semibold text-[var(--fk-blue-600)] hover:bg-[var(--fk-blue-50)]"
          >
            <IconPlus className="h-4 w-4 shrink-0" />
            <span>Tambah perusahaan</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}

function RoleFlyout({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const {
    accounts,
    activeRole,
    setActiveRole,
    companyName,
    mvpFocusMode,
    setOnboardingOpen,
    signOutSession,
  } = useAppState();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const exitPointRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerMove = (event: PointerEvent) => {
      const origin = exitPointRef.current;
      const menu = menuRef.current;
      const trigger = triggerRef.current;
      if (!origin || !menu || !trigger) return;
      const target = event.target as Node | null;
      if (menu.contains(target) || trigger.contains(target)) {
        exitPointRef.current = { x: event.clientX, y: event.clientY };
        return;
      }
      const rect = menu.getBoundingClientRect();
      if (
        !isPointInSafeTriangle(
          { x: event.clientX, y: event.clientY },
          origin,
          rect,
        )
      ) {
        setOpen(false);
        exitPointRef.current = null;
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        triggerRef.current &&
        !triggerRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("pointermove", handlePointerMove);
    document.addEventListener("keydown", handleKey);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("keydown", handleKey);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [open]);

  return (
    <div
      className="relative"
      onPointerLeave={(event) => {
        if (open) {
          exitPointRef.current = { x: event.clientX, y: event.clientY };
        }
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`Ganti peran (${ROLE_META[activeRole].label})`}
        title={collapsed ? ROLE_META[activeRole].label : undefined}
        onClick={() => setOpen((prev) => !prev)}
        className={`fk-interactive flex min-h-[42px] w-full items-center rounded-[8px] py-1.5 text-left hover:bg-[var(--fk-bg-sidebar-hover)] ${
          collapsed ? "justify-center px-0" : "gap-2.5 px-2"
        }`}
      >
        <span
          aria-hidden="true"
          className="font-numeric inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--fk-border-strong)] bg-[var(--fk-bg-card)] text-[11px] font-semibold text-[var(--fk-text-primary)]"
        >
          {ROLE_META[activeRole].singkat}
        </span>
        {collapsed ? null : (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold leading-tight text-[var(--fk-text-sidebar-active)]">
              {ROLE_META[activeRole].label}
            </span>
            <span className="block truncate text-[11px] text-[var(--fk-text-sidebar-muted)]">
              {companyName}
            </span>
          </span>
        )}
      </button>

      {open ? (
        <div
          ref={menuRef}
          role="menu"
          aria-label="Pilih peran aktif"
          className="fk-popover-enter origin-bottom absolute bottom-full left-0 z-40 mb-2 w-full min-w-[220px] rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-1.5 shadow-[var(--fk-shadow-float)]"
        >
          <p className="px-2.5 pb-1 pt-1.5 text-xs font-medium text-[var(--fk-text-secondary)]">
            Peran MVP
          </p>
          {accounts
            .filter((acc) => !acc.usulan)
            .map((acc) => {
              const selected = acc.peran === activeRole;
              return (
                <button
                  key={acc.peran}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  onClick={() => {
                    setActiveRole(acc.peran);
                    setOpen(false);
                  }}
                  className={`fk-interactive flex min-h-[38px] w-full items-center justify-between gap-2 rounded-[9px] px-2.5 text-left text-sm ${
                    selected
                      ? "bg-[var(--fk-bg-subtle)] font-semibold text-[var(--fk-text-primary)]"
                      : "text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-secondary)]"
                  }`}
                >
                  <span className="truncate">{ROLE_META[acc.peran].label}</span>
                  {selected ? (
                    <IconCheck className="fk-pop-check h-3.5 w-3.5 shrink-0 text-[var(--fk-green-text)]" />
                  ) : null}
                </button>
              );
            })}
          {mvpFocusMode ? null : (
            <>
              <div className="my-1 border-t border-[var(--fk-border-default)]" />
              <p className="px-2.5 pb-1 pt-1 text-[11px] font-medium text-[var(--fk-text-secondary)]">
                Usulan (Di luar MVP)
              </p>
              {accounts
                .filter((acc) => Boolean(acc.usulan))
                .map((acc) => {
                  const selected = acc.peran === activeRole;
                  return (
                    <button
                      key={acc.peran}
                      type="button"
                      role="menuitemradio"
                      aria-checked={selected}
                      onClick={() => {
                        setActiveRole(acc.peran);
                        setOpen(false);
                      }}
                      className={`fk-interactive flex min-h-[38px] w-full items-center justify-between gap-2 rounded-[9px] px-2.5 text-left text-sm ${
                        selected
                          ? "bg-[var(--fk-bg-subtle)] font-semibold text-[var(--fk-text-primary)]"
                          : "text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-secondary)]"
                      }`}
                    >
                      <span className="truncate">{ROLE_META[acc.peran].label}</span>
                      {selected ? (
                        <IconCheck className="fk-pop-check h-3.5 w-3.5 shrink-0 text-[var(--fk-green-text)]" />
                      ) : null}
                    </button>
                  );
                })}
              <TransitionLink
                href="/masuk"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onNavigate?.();
                }}
                className="fk-interactive flex min-h-[38px] w-full items-center rounded-[9px] px-2.5 text-left text-sm text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-secondary)]"
              >
                Masuk / Beli paket (Usulan)
              </TransitionLink>
            </>
          )}
          <div className="my-1 border-t border-[var(--fk-border-default)]" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onNavigate?.();
              setOnboardingOpen(true);
            }}
            className="fk-interactive flex min-h-[38px] w-full items-center rounded-[9px] px-2.5 text-left text-sm text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-secondary)]"
          >
            Setup profil bisnis
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onNavigate?.();
              signOutSession();
              router.push("/masuk");
            }}
            className="fk-interactive flex min-h-[40px] w-full items-center rounded-[9px] px-2.5 text-left text-sm text-[var(--fk-red-700)] hover:bg-[var(--fk-red-50)]"
          >
            Keluar akun
          </button>
        </div>
      ) : null}
    </div>
  );
}

function SidebarContent({
  collapsed = false,
  onToggleCollapse,
  onNavigate,
  onClose,
  onOpenAddBusiness,
}: {
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
  onClose?: () => void;
  onOpenAddBusiness: () => void;
}) {
  const pathname = usePathname();
  const { activeRole, mvpFocusMode } = useAppState();
  const isOnExpansionRoute = EXPANSION_ITEMS.some((item) =>
    pathname.startsWith(item.href),
  );
  const [showOther, setShowOther] = useState(false);
  const [showExpansion, setShowExpansion] = useState(isOnExpansionRoute);

  const roleItems = ROLE_NAV_ITEMS[activeRole];
  const roleHrefs = new Set(roleItems.map((item) => item.href));
  const extraItems = MVP_ROUTE_ITEMS.filter((item) => !roleHrefs.has(item.href));

  return (
    <div
      className={`fk-sidebar-eased flex h-full flex-col py-3.5 text-[var(--fk-text-primary)] ${
        collapsed ? "px-2" : "px-3"
      }`}
    >
      <div
        className={`mb-3.5 flex items-center gap-2 ${
          collapsed ? "flex-col justify-center px-0" : "justify-between px-1.5"
        }`}
      >
        <TransitionLink
          href="/"
          onClick={onNavigate}
          aria-label="Beranda Flowkestra"
          className="flex min-h-[36px] items-center gap-2 rounded-[8px]"
        >
          <Image
            src="/brand/fk-logo-symbol-multicolor.svg"
            alt="Logo Flowkestra"
            width={24}
            height={24}
            priority
            className="shrink-0"
          />
          {collapsed ? null : (
            <span className="font-display text-[15px] font-bold tracking-[0.04em] text-[var(--fk-text-sidebar-active)]">
              FLOWKESTRA
            </span>
          )}
        </TransitionLink>

        {onToggleCollapse ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Bentangkan sidebar" : "Ciutkan sidebar"}
            title={collapsed ? "Bentangkan sidebar" : "Ciutkan sidebar"}
            className="fk-interactive inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] text-[var(--fk-text-sidebar-muted)] hover:bg-[var(--fk-bg-sidebar-hover)] hover:text-[var(--fk-text-sidebar-active)]"
          >
            <IconSidebarCollapse className="h-[17px] w-[17px]" />
          </button>
        ) : null}

        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup menu"
            className="fk-hit-slop inline-flex h-9 w-9 items-center justify-center rounded-[8px] text-[var(--fk-text-sidebar)] hover:bg-[var(--fk-bg-sidebar-hover)] hover:text-[var(--fk-text-sidebar-active)]"
          >
            <IconClose className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      <BusinessSwitcher
        collapsed={collapsed}
        onOpenAddBusiness={onOpenAddBusiness}
        onNavigate={onNavigate}
      />

      <nav aria-label="Navigasi utama" className="fk-scroll flex-1 space-y-5 overflow-y-auto">
        {mvpFocusMode ? (
          MVP_CORE_GROUPS.map((group) => (
            <div key={group.label}>
              {collapsed ? null : (
                <p className="mb-1 px-2.5 text-[11px] font-medium text-[var(--fk-text-sidebar-muted)]">
                  {group.label}
                </p>
              )}
              <ul className="space-y-0.5">
                {group.items.map((item) => (
                  <NavRow
                    key={item.href}
                    item={item}
                    pathname={pathname}
                    collapsed={collapsed}
                    onNavigate={onNavigate}
                  />
                ))}
              </ul>
            </div>
          ))
        ) : (
          <>
            <div>
              {collapsed ? null : (
                <p className="mb-1 px-2.5 text-[11px] font-medium text-[var(--fk-text-sidebar-muted)]">
                  Inti MVP
                </p>
              )}
              <ul className="space-y-0.5">
                {WORKSPACE_ITEMS.map((item) => (
                  <NavRow
                    key={item.href}
                    item={item}
                    pathname={pathname}
                    collapsed={collapsed}
                    onNavigate={onNavigate}
                  />
                ))}
              </ul>
            </div>

            <div>
              {collapsed ? null : (
                <p className="mb-1 px-2.5 text-[11px] font-medium text-[var(--fk-text-sidebar-muted)]">
                  Peran: {ROLE_META[activeRole].label}
                </p>
              )}
              <ul className="space-y-0.5">
                {roleItems.map((item) => (
                  <NavRow
                    key={item.href}
                    item={item}
                    pathname={pathname}
                    collapsed={collapsed}
                    onNavigate={onNavigate}
                  />
                ))}
              </ul>
              {collapsed ? null : (
                <>
                  <button
                    type="button"
                    aria-expanded={showOther}
                    onClick={() => setShowOther((prev) => !prev)}
                    className="fk-interactive mt-1 flex min-h-[34px] w-full items-center justify-between rounded-[8px] px-2.5 text-xs font-medium text-[var(--fk-text-sidebar-muted)] hover:bg-[var(--fk-bg-sidebar-hover)] hover:text-[var(--fk-text-sidebar-active)]"
                  >
                    <span>
                      {showOther
                        ? "Tutup modul MVP lain"
                        : `Modul MVP lain (${extraItems.length})`}
                    </span>
                    <IconChevronDown
                      className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
                        showOther ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  <div className="fk-collapse" data-open={showOther ? "true" : "false"}>
                    <div className="fk-collapse-inner" inert={!showOther}>
                      <ul className="mt-1 space-y-0.5">
                        {extraItems.map((item) => (
                          <NavRow
                            key={item.href}
                            item={item}
                            pathname={pathname}
                            collapsed={collapsed}
                            onNavigate={onNavigate}
                          />
                        ))}
                      </ul>
                    </div>
                  </div>
                </>
              )}
            </div>
          </>
        )}

        {mvpFocusMode ? null : (
          <div className="border-t border-[var(--fk-border-default)] pt-3">
            {collapsed ? (
              <ul className="space-y-0.5">
                {EXPANSION_ITEMS.map((item) => (
                  <NavRow
                    key={item.href}
                    item={item}
                    pathname={pathname}
                    collapsed={collapsed}
                    onNavigate={onNavigate}
                  />
                ))}
              </ul>
            ) : (
              <>
                <button
                  type="button"
                  aria-expanded={showExpansion || isOnExpansionRoute}
                  onClick={() => setShowExpansion((prev) => !prev)}
                  className="fk-interactive flex min-h-[34px] w-full items-center justify-between rounded-[8px] px-2.5 text-[11px] font-medium text-[var(--fk-text-sidebar-muted)] hover:bg-[var(--fk-bg-sidebar-hover)] hover:text-[var(--fk-text-sidebar-active)]"
                >
                  <span>Ekspansi (Di luar MVP)</span>
                  <IconChevronDown
                    className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
                      showExpansion || isOnExpansionRoute ? "rotate-180" : ""
                    }`}
                  />
                </button>
                <div
                  className="fk-collapse"
                  data-open={showExpansion || isOnExpansionRoute ? "true" : "false"}
                >
                  <div
                    className="fk-collapse-inner"
                    inert={!(showExpansion || isOnExpansionRoute)}
                  >
                    <ul className="mt-1 space-y-0.5">
                      {EXPANSION_ITEMS.map((item) => (
                        <NavRow
                          key={item.href}
                          item={item}
                          pathname={pathname}
                          collapsed={collapsed}
                          onNavigate={onNavigate}
                        />
                      ))}
                    </ul>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </nav>

      <div className="mt-3 border-t border-[var(--fk-border-default)] pt-3">
        <RoleFlyout collapsed={collapsed} onNavigate={onNavigate} />
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    apiMode,
    liveApiBaseUrl,
    liveConnecting,
    authSession,
    activeBusiness,
    signOutSession,
    setCommandOpen,
    setViewMode,
    motionPreference,
    systemReducedMotion,
    setMotionPreference,
  } = useAppState();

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
  const [desktopAiOpen, setDesktopAiOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [addBusinessOpen, setAddBusinessOpen] = useState(false);
  const [adminAiOpen, setAdminAiOpen] = useState(false);

  const isAuthPage = pathname.startsWith("/masuk");
  const isPublicBrandPage = pathname.startsWith("/brand-contoh");
  const isAdminPage = pathname.startsWith("/admin");

  const currentTitle =
    PAGE_TITLES[pathname] ??
    Object.entries(PAGE_TITLES).find(
      ([path]) => path !== "/" && pathname.startsWith(path),
    )?.[1] ??
    "Flowkestra";

  /* Support QA preview via URL query ?state=loading|empty|error without cluttering UI */
  useEffect(() => {
    if (typeof window === "undefined") return;
    window.scrollTo({ top: 0, behavior: "instant" });
    const raw = new URLSearchParams(window.location.search).get("state");
    if (raw === "loading" || raw === "empty" || raw === "error" || raw === "normal") {
      setViewMode(raw as ViewMode);
    } else {
      setViewMode("normal");
    }
  }, [pathname, setViewMode]);

  const openLeftDrawer = useCallback(async () => {
    const dialog = leftDialogRef.current;
    const scroller = leftScrollerRef.current;
    if (!dialog || !scroller) return;
    if (!dialog.open) dialog.showModal();
    if (!CSS.supports("scroll-initial-target", "nearest")) {
      scroller.scrollTo({ left: scroller.offsetWidth, behavior: "instant" });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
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
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }
    scroller.scrollTo({ left: scroller.scrollWidth, behavior: "auto" });
  }, []);

  const closeRightDrawer = useCallback(() => {
    const dialog = rightDialogRef.current;
    const scroller = rightScrollerRef.current;
    if (!dialog || !scroller || !dialog.open) return;
    scroller.scrollTo({ left: 0, behavior: "auto" });
  }, []);

  const toggleAiAny = useCallback(() => {
    if (typeof window !== "undefined" && window.innerWidth >= 768) {
      setDesktopAiOpen((prev) => !prev);
      return;
    }
    if (rightDrawerOpen) closeRightDrawer();
    else openRightDrawer();
  }, [closeRightDrawer, openRightDrawer, rightDrawerOpen]);

  /* Global keyboard shortcuts (Ctrl+K, Ctrl+I, and G+<key> sequences) */
  useEffect(() => {
    let pendingG = false;
    let gTimer = 0;

    const handleKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen(true);
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "i") {
        event.preventDefault();
        toggleAiAny();
        return;
      }

      const target = event.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (isTyping || event.metaKey || event.ctrlKey || event.altKey) return;

      const key = event.key.toLowerCase();
      if (key === "g" && !pendingG) {
        pendingG = true;
        window.clearTimeout(gTimer);
        gTimer = window.setTimeout(() => {
          pendingG = false;
        }, 900);
        return;
      }

      if (pendingG) {
        pendingG = false;
        window.clearTimeout(gTimer);
        const map: Record<string, string> = {
          d: "/",
          t: "/strategi",
          b: "/brief",
          c: "/caption",
          p: "/penjualan",
          e: "/evaluasi",
          f: "/finance",
          m: "/meeting",
          s: "/subagent",
          k: "/pengaturan",
          a: "/admin",
        };
        if (map[key]) {
          event.preventDefault();
          router.push(map[key]);
        }
      }
    };

    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("keydown", handleKey);
      window.clearTimeout(gTimer);
    };
  }, [router, setCommandOpen, toggleAiAny]);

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
    const onCancel = (event: Event) => {
      if (event.cancelable) {
        event.preventDefault();
        closeLeftDrawer();
      }
    };
    const onClick = (event: MouseEvent) => {
      if (event.target instanceof Node && !sheet.contains(event.target)) closeLeftDrawer();
    };
    dialog.addEventListener("cancel", onCancel);
    dialog.addEventListener("click", onClick);
    return () => {
      observer.disconnect();
      dialog.removeEventListener("cancel", onCancel);
      dialog.removeEventListener("click", onClick);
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
    const onCancel = (event: Event) => {
      if (event.cancelable) {
        event.preventDefault();
        closeRightDrawer();
      }
    };
    const onClick = (event: MouseEvent) => {
      if (event.target instanceof Node && !sheet.contains(event.target)) closeRightDrawer();
    };
    dialog.addEventListener("cancel", onCancel);
    dialog.addEventListener("click", onClick);
    return () => {
      observer.disconnect();
      dialog.removeEventListener("cancel", onCancel);
      dialog.removeEventListener("click", onClick);
    };
  }, [closeRightDrawer]);

  if (isAuthPage || isPublicBrandPage) {
    return (
      <>
        {children}
        <CommandMenu onToggleAi={toggleAiAny} />
        <OnboardingWizard />
        <BusinessSwitcherModal
          open={addBusinessOpen}
          onClose={() => setAddBusinessOpen(false)}
        />
        <UndoToast />
      </>
    );
  }

  /* Separate Admin Platform Portal (no company workspace sidebar mixed in) */
  if (isAdminPage) {
    return (
      <div className="min-h-[100svh] bg-[var(--fk-bg-secondary)]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[10px] focus:bg-[var(--fk-blue-600)] focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white"
        >
          Lewati ke isi utama
        </a>

        {adminAiOpen ? (
          <aside
            aria-label="Panel Asisten AI Admin"
            className="fk-panel-slide-right fixed inset-y-0 right-0 z-20 hidden w-[300px] border-l border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] md:block lg:w-[312px] xl:w-[348px]"
          >
            <AiCopilotPanel
              idPrefix="admin-copilot"
              onClose={() => setAdminAiOpen(false)}
            />
          </aside>
        ) : null}

        <dialog
          ref={rightDialogRef}
          className="fk-drawer fk-drawer-right"
          aria-label="Panel Asisten AI"
        >
          <div ref={rightScrollerRef} className="fk-drawer-scroller-right">
            <div ref={rightSheetRef} className="fk-drawer-sheet-right">
              <AiCopilotPanel
                idPrefix="admin-mobile-copilot"
                onClose={closeRightDrawer}
                onNavigate={closeRightDrawer}
              />
            </div>
          </div>
        </dialog>

        <div
          className={`flex min-h-[100svh] min-w-0 flex-col ${
            adminAiOpen ? "md:pr-[300px] lg:pr-[312px] xl:pr-[348px]" : ""
          }`}
        >
          <header className="fk-safe-top sticky top-0 z-10 flex min-h-[52px] items-center justify-between gap-2 border-b border-[var(--fk-border-default)] bg-[var(--fk-bg-topbar)] px-4 pb-1.5 sm:gap-3 sm:px-6">
            <div className="flex min-w-0 shrink-0 items-center gap-2 sm:gap-3">
              <TransitionLink
                href="/admin"
                className="flex min-h-[44px] shrink-0 items-center gap-2 rounded-[10px]"
              >
                <Image
                  src="/brand/fk-logo-symbol-multicolor.svg"
                  alt="Logo Flowkestra"
                  width={28}
                  height={28}
                  priority
                  className="shrink-0"
                />
                <span className="hidden font-display text-base font-bold tracking-[0.04em] text-[var(--fk-text-primary)] sm:inline">
                  FLOWKESTRA
                </span>
              </TransitionLink>
              <Badge tone="plan">Admin</Badge>
              <span className="hidden truncate text-xs text-[var(--fk-text-secondary)] md:inline">
                {authSession.modePortal === "admin"
                  ? authSession.email
                  : "Simulasi Admin Langganan"}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <ThemeToggle />

              <button
                ref={rightTriggerRef}
                type="button"
                onClick={openRightDrawer}
                aria-expanded={rightDrawerOpen}
                aria-label="Buka Asisten AI"
                className="fk-interactive inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[8px] bg-[var(--fk-blue-600)] px-3 text-[13px] font-medium text-white hover:bg-[#1d4ed8] md:hidden"
              >
                <IconPanelRight className="h-4 w-4 shrink-0" />
                <span>AI</span>
              </button>

              <button
                type="button"
                onClick={() => setAdminAiOpen((prev) => !prev)}
                aria-expanded={adminAiOpen}
                className="fk-interactive fk-pressable hidden h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px] font-medium text-[var(--fk-text-primary)] hover:border-[var(--fk-border-strong)] hover:bg-[var(--fk-bg-secondary)] md:inline-flex"
              >
                <IconPanelRight className="h-4 w-4 shrink-0" />
                <span>{adminAiOpen ? "Tutup AI" : "Asisten AI"}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  signOutSession();
                  router.push("/masuk");
                }}
                aria-label="Keluar ke halaman masuk"
                className="fk-interactive fk-pressable inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px] font-medium text-[var(--fk-text-primary)] hover:border-[var(--fk-border-strong)] hover:bg-[var(--fk-bg-secondary)] sm:px-3.5"
              >
                <span>Keluar</span>
                <span className="hidden sm:inline">&nbsp;ke Masuk</span>
              </button>
            </div>
          </header>

          <main
            id="main-content"
            tabIndex={-1}
            className="fk-main-canvas mx-auto w-full max-w-[1120px] min-w-0 flex-1 px-4 py-6 outline-none sm:px-8 sm:py-8"
          >
            {systemReducedMotion && motionPreference === "system" ? (
              <StatusBanner
                tone="info"
                action={
                  <Button
                    variant="primary"
                    className="h-8 px-3 text-xs sm:h-8"
                    onClick={() => setMotionPreference("full")}
                  >
                    Aktifkan animasi di aplikasi
                  </Button>
                }
              >
                Animasi Windows sedang nonaktif sehingga gerak aplikasi dijeda otomatis.
              </StatusBanner>
            ) : null}
            <div key={pathname} className="fk-route-enter">
              {children}
            </div>
          </main>
        </div>

        <CommandMenu onToggleAi={() => setAdminAiOpen((prev) => !prev)} />
        <UndoToast />
      </div>
    );
  }

  return (
    <div className="min-h-[100svh] bg-[var(--fk-bg-secondary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[10px] focus:bg-[var(--fk-blue-600)] focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white"
      >
        Lewati ke isi utama
      </a>

      <aside
        className={`fixed inset-y-0 left-0 z-20 hidden border-r border-[var(--fk-border-default)] bg-[var(--fk-bg-sidebar)] transition-[width] duration-150 lg:block ${
          sidebarCollapsed ? "lg:w-[60px]" : "lg:w-[220px]"
        }`}
      >
        <SidebarContent
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
          onOpenAddBusiness={() => setAddBusinessOpen(true)}
        />
      </aside>

      <dialog ref={leftDialogRef} className="fk-drawer" aria-label="Menu navigasi">
        <div ref={leftScrollerRef} className="fk-drawer-scroller">
          <div ref={leftSheetRef} className="fk-drawer-sheet">
            <SidebarContent
              onNavigate={closeLeftDrawer}
              onClose={closeLeftDrawer}
              onOpenAddBusiness={() => setAddBusinessOpen(true)}
            />
          </div>
        </div>
      </dialog>

      {desktopAiOpen ? (
        <aside
          aria-label="Panel Asisten AI"
          className="fk-panel-slide-right fixed inset-y-0 right-0 z-20 hidden w-[312px] border-l border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] md:block xl:w-[332px]"
        >
          <AiCopilotPanel
            idPrefix="desktop-copilot"
            onClose={() => setDesktopAiOpen(false)}
          />
        </aside>
      ) : null}

      <dialog
        ref={rightDialogRef}
        className="fk-drawer fk-drawer-right"
        aria-label="Panel Asisten AI"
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

      <div
        className={`flex min-h-[100svh] min-w-0 flex-col transition-[padding] duration-150 ${
          sidebarCollapsed ? "lg:pl-[60px]" : "lg:pl-[220px]"
        } ${desktopAiOpen ? "md:pr-[312px] xl:pr-[332px]" : ""}`}
      >
        <header className="fk-safe-top sticky top-0 z-10 flex min-h-[52px] items-center justify-between gap-3 border-b border-[var(--fk-border-default)] bg-[var(--fk-bg-topbar)] px-4 pb-1.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <button
              ref={leftTriggerRef}
              type="button"
              onClick={openLeftDrawer}
              aria-expanded={leftDrawerOpen}
              aria-label="Buka menu navigasi"
              className="fk-interactive inline-flex min-h-[38px] items-center gap-1.5 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-[13px] font-medium text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-subtle)] lg:hidden"
            >
              <IconMenu className="h-4 w-4" />
              <span className="hidden sm:inline">Menu</span>
            </button>
            <div className="flex min-w-0 items-center gap-1.5 text-[13px]">
              <span className="hidden truncate text-[var(--fk-text-secondary)] sm:inline">
                {activeBusiness.nama}
              </span>
              <span aria-hidden="true" className="hidden text-[var(--fk-border-strong)] sm:inline">
                /
              </span>
              <p className="truncate font-semibold text-[var(--fk-text-primary)]">
                {currentTitle}
              </p>
              {liveApiBaseUrl ? (
                <span
                  title={
                    apiMode === "live"
                      ? `Terhubung ke ${liveApiBaseUrl}`
                      : "Menampilkan data contoh lokal"
                  }
                  className={`hidden whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium lg:inline-flex ${
                    apiMode === "live"
                      ? "border-[var(--fk-green-200)] bg-[var(--fk-green-50)] text-[var(--fk-green-text)]"
                      : "border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)] text-[var(--fk-text-secondary)]"
                  }`}
                >
                  {liveConnecting
                    ? "Menghubungkan..."
                    : apiMode === "live"
                      ? "API Live"
                      : "Data Contoh"}
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Buka pencarian cepat (Ctrl K)"
              className="fk-interactive inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-[13px] text-[var(--fk-text-secondary)] hover:border-[var(--fk-border-strong)] hover:text-[var(--fk-text-primary)]"
            >
              <IconSearch className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Cari halaman atau aksi...</span>
              <kbd className="font-numeric hidden rounded-[4px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--fk-text-secondary)] sm:inline">
                Ctrl K
              </kbd>
            </button>

            <ThemeToggle />

            <button
              ref={rightTriggerRef}
              type="button"
              onClick={openRightDrawer}
              aria-expanded={rightDrawerOpen}
              aria-label="Buka Asisten AI"
              className="fk-interactive inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[8px] bg-[var(--fk-blue-600)] px-3 text-[13px] font-medium text-white hover:bg-[#1d4ed8] md:hidden"
            >
              <IconPanelRight className="h-4 w-4 shrink-0" />
              <span>AI</span>
            </button>

            <button
              type="button"
              data-tour-target="topbar-ai-toggle"
              onClick={() => setDesktopAiOpen((prev) => !prev)}
              aria-expanded={desktopAiOpen}
              aria-pressed={desktopAiOpen}
              aria-label="Asisten AI"
              className={`fk-interactive hidden h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-[8px] border px-3 text-[13px] font-medium md:inline-flex ${
                desktopAiOpen
                  ? "border-[var(--fk-blue-200)] bg-[var(--fk-blue-50)] text-[var(--fk-blue-700)]"
                  : "border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] text-[var(--fk-text-primary)] hover:border-[var(--fk-border-strong)] hover:bg-[var(--fk-bg-secondary)]"
              }`}
            >
              <IconPanelRight className="h-4 w-4 shrink-0" />
              <span>Asisten AI</span>
              <kbd
                className={`font-numeric rounded-[4px] px-1.5 py-0.5 text-[10px] font-medium ${
                  desktopAiOpen
                    ? "border border-[var(--fk-blue-200)] bg-[var(--fk-bg-card)] text-[var(--fk-blue-700)]"
                    : "border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] text-[var(--fk-text-secondary)]"
                }`}
              >
                Ctrl I
              </kbd>
            </button>
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="fk-main-canvas mx-auto w-full max-w-[1160px] min-w-0 flex-1 px-4 py-5 outline-none sm:px-7 sm:py-6"
        >
          {systemReducedMotion && motionPreference === "system" ? (
            <StatusBanner
              tone="info"
              action={
                <Button
                  variant="primary"
                  className="h-8 px-3 text-xs sm:h-8"
                  onClick={() => setMotionPreference("full")}
                >
                  Aktifkan animasi di aplikasi
                </Button>
              }
            >
              Animasi Windows sedang nonaktif sehingga gerak aplikasi dijeda otomatis.
            </StatusBanner>
          ) : null}
          <div key={pathname} className="fk-route-enter">
            {children}
          </div>
        </main>
      </div>

      <CommandMenu onToggleAi={toggleAiAny} />
      <OnboardingWizard />
      <FeatureTourOverlay />
      <BusinessSwitcherModal
        open={addBusinessOpen}
        onClose={() => setAddBusinessOpen(false)}
      />
      <UndoToast />
    </div>
  );
}
