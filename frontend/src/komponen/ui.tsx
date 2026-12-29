"use client";

import {
  useLayoutEffect,
  useRef,
  type ButtonHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import type { Role } from "@/api/types";
import { ROLE_META } from "@/api/mock";
import { IconAlert } from "./icons";
import { OdometerValue } from "./motionPrimitives";

export type BadgeTone = "plan" | "ai" | "alert" | "warning" | "growth" | "neutral";

const BADGE_CLASSES: Record<BadgeTone, string> = {
  plan: "border-[var(--fk-blue-200)] bg-[var(--fk-blue-50)] text-[var(--fk-blue-700)]",
  ai: "border-[var(--fk-blue-200)] bg-[var(--fk-blue-50)] text-[var(--fk-blue-700)]",
  warning: "border-[var(--fk-amber-200)] bg-[var(--fk-amber-50)] text-[var(--fk-amber-text)]",
  alert: "border-[var(--fk-red-200)] bg-[var(--fk-red-50)] text-[var(--fk-red-700)]",
  growth: "border-[var(--fk-green-200)] bg-[var(--fk-green-50)] text-[var(--fk-green-text)]",
  neutral: "border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)] text-[var(--fk-text-secondary)]",
};

const BADGE_DOT: Record<BadgeTone, string> = {
  plan: "bg-[var(--fk-blue-600)]",
  ai: "bg-[var(--fk-blue-600)]",
  warning: "bg-[var(--fk-amber-500)]",
  alert: "bg-[var(--fk-red-500)]",
  growth: "bg-[var(--fk-green-500)]",
  neutral: "bg-[var(--fk-text-secondary)]",
};

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: BadgeTone;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap ${BADGE_CLASSES[tone]}`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${BADGE_DOT[tone]}`}
      />
      <span>{children}</span>
    </span>
  );
}

export function Card({
  children,
  className = "",
  dark = false,
  flat = false,
}: {
  children: ReactNode;
  className?: string;
  dark?: boolean;
  flat?: boolean;
}) {
  if (dark) {
    return (
      <section
        className={`rounded-[var(--fk-radius-card)] border border-[var(--fk-border-highlight)] bg-[var(--fk-bg-highlight)] p-4 text-[var(--fk-text-primary)] sm:p-5 ${className}`}
      >
        {children}
      </section>
    );
  }
  return (
    <section
      className={`rounded-[var(--fk-radius-card)] border border-[var(--fk-border-default)] p-4 sm:p-5 ${
        flat
          ? "bg-[var(--fk-bg-card)]"
          : "bg-[var(--fk-bg-card)] shadow-[var(--fk-shadow-card)]"
      } ${className}`}
    >
      {children}
    </section>
  );
}

export function SectionHeader({
  title,
  description,
  actions,
  className = "",
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`mb-3 flex flex-wrap items-start justify-between gap-2 ${className}`}
    >
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold leading-snug text-[var(--fk-text-primary)]">
          {title}
        </h2>
        {description ? (
          <p className="mt-0.5 text-xs leading-relaxed text-[var(--fk-text-secondary)]">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function MetricStrip({
  items,
  className = "",
}: {
  items: {
    label: string;
    value: string;
    note?: string;
    tone?: "default" | "highlight" | "warning" | "danger" | "good";
    active?: boolean;
    onClick?: () => void;
  }[];
  className?: string;
}) {
  const colsClass =
    items.length === 4
      ? "grid-cols-2 sm:grid-cols-4"
      : items.length === 3
        ? "grid-cols-1 sm:grid-cols-3"
        : "grid-cols-1 sm:grid-cols-2";

  return (
    <div
      className={`grid overflow-hidden rounded-[var(--fk-radius-card)] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] shadow-[var(--fk-shadow-card)] ${colsClass} ${className}`}
    >
      {items.map((item, idx) => {
        const valueColor =
          item.tone === "danger"
            ? "text-[var(--fk-red-700)]"
            : item.tone === "good"
              ? "text-[var(--fk-green-text)]"
              : item.tone === "warning"
                ? "text-[var(--fk-amber-text)]"
                : "text-[var(--fk-text-primary)]";
        const baseCell = `flex flex-col justify-center px-4 py-3.5 text-left ${
          idx > 0
            ? "border-t border-[var(--fk-border-default)] sm:border-l sm:border-t-0"
            : ""
        } ${
          items.length === 4 && idx === 1
            ? "border-l border-t-0 border-[var(--fk-border-default)]"
            : ""
        } ${
          items.length === 4 && idx === 3
            ? "border-l border-[var(--fk-border-default)]"
            : ""
        } ${
          item.active
            ? "bg-[var(--fk-blue-50)]"
            : item.tone === "highlight"
              ? "bg-[var(--fk-bg-highlight)]"
              : ""
        }`;

        if (item.onClick) {
          return (
            <button
              key={item.label}
              type="button"
              aria-pressed={item.active}
              onClick={item.onClick}
              className={`fk-interactive fk-pressable ${baseCell} hover:bg-[var(--fk-bg-secondary)]`}
            >
              <span className="text-xs font-medium text-[var(--fk-text-secondary)]">
                {item.label}
              </span>
              <span className={`font-numeric mt-1 text-xl font-semibold tracking-tight ${valueColor}`}>
                {/\d/.test(item.value) ? <OdometerValue value={item.value} /> : item.value}
              </span>
              {item.note ? (
                <span className="mt-0.5 text-[11px] text-[var(--fk-text-secondary)]">
                  {item.note}
                </span>
              ) : null}
            </button>
          );
        }

        return (
          <div key={item.label} className={baseCell}>
            <p className="text-xs font-medium text-[var(--fk-text-secondary)]">
              {item.label}
            </p>
            <p className={`font-numeric mt-1 text-xl font-semibold tracking-tight ${valueColor}`}>
              {/\d/.test(item.value) ? <OdometerValue value={item.value} /> : item.value}
            </p>
            {item.note ? (
              <p className="mt-0.5 text-[11px] text-[var(--fk-text-secondary)]">
                {item.note}
              </p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  size = "md",
  className = "",
}: {
  label: string;
  options: { key: T; label: string; badge?: string }[];
  value: T;
  onChange: (key: T) => void;
  size?: "sm" | "md";
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLSpanElement>(null);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const mountedRef = useRef(false);
  const heightCls = size === "sm" ? "h-[28px] px-2.5 text-xs" : "h-[30px] px-3 text-[13px]";

  useLayoutEffect(() => {
    const container = containerRef.current;
    const thumb = thumbRef.current;
    if (!container || !thumb) return;

    const placeThumb = (instant: boolean) => {
      const idx = options.findIndex((o) => o.key === value);
      const btn = idx >= 0 ? buttonRefs.current[idx] : null;
      if (!btn) {
        thumb.style.opacity = "0";
        return;
      }
      if (instant) thumb.style.transition = "none";
      thumb.style.width = `${btn.offsetWidth}px`;
      thumb.style.height = `${btn.offsetHeight}px`;
      thumb.style.transform = `translate3d(${btn.offsetLeft}px, ${btn.offsetTop}px, 0)`;
      thumb.style.opacity = "1";
      container.dataset.sliding = "true";
      if (instant) {
        requestAnimationFrame(() => {
          if (thumbRef.current) thumbRef.current.style.transition = "";
        });
      }
    };

    placeThumb(!mountedRef.current);
    mountedRef.current = true;

    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => placeThumb(true))
        : null;
    ro?.observe(container);
    return () => ro?.disconnect();
  }, [options, value, size]);

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex = index;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % options.length;
    else if (event.key === "ArrowLeft")
      nextIndex = (index - 1 + options.length) % options.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = options.length - 1;
    else return;
    event.preventDefault();
    const nextOpt = options[nextIndex];
    if (!nextOpt) return;
    onChange(nextOpt.key);
    buttonRefs.current[nextIndex]?.focus();
  }

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={label}
      className={`group relative inline-flex flex-wrap items-center gap-0.5 rounded-[var(--fk-radius-control)] border border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)] p-[3px] ${className}`}
    >
      <span
        ref={thumbRef}
        aria-hidden="true"
        style={{ opacity: 0 }}
        className="pointer-events-none absolute left-0 top-0 z-0 rounded-[var(--fk-radius-inner)] bg-[var(--fk-bg-card)] shadow-[var(--fk-shadow-control)] transition-[transform,width,height,opacity] duration-[180ms] ease-[var(--fk-ease-flow)] motion-reduce:transition-none"
      />
      {options.map((opt, index) => {
        const active = value === opt.key;
        return (
          <button
            key={opt.key}
            ref={(el) => {
              buttonRefs.current[index] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(opt.key)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={`fk-interactive fk-pressable relative z-10 inline-flex items-center gap-1.5 whitespace-nowrap rounded-[var(--fk-radius-inner)] font-medium ${heightCls} ${
              active
                ? "bg-[var(--fk-bg-card)] text-[var(--fk-text-primary)] shadow-[var(--fk-shadow-control)] group-data-[sliding=true]:bg-transparent group-data-[sliding=true]:shadow-none"
                : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
            }`}
          >
            <span>{opt.label}</span>
            {opt.badge ? (
              <span className="font-numeric text-[11px] font-normal text-[var(--fk-text-secondary)]">
                {opt.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function StatusBanner({
  tone = "info",
  children,
  action,
  className = "",
}: {
  tone?: "info" | "warning" | "danger";
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const styles =
    tone === "danger"
      ? "border-[var(--fk-red-200)] bg-[var(--fk-red-50)] text-[var(--fk-red-700)]"
      : tone === "warning"
        ? "border-[var(--fk-amber-200)] bg-[var(--fk-amber-50)] text-[var(--fk-amber-text)]"
        : "border-[var(--fk-blue-200)] bg-[var(--fk-blue-50)] text-[var(--fk-blue-700)]";
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={`mb-4 flex flex-col gap-2.5 rounded-[var(--fk-radius-control)] border px-3.5 py-2.5 text-[13px] sm:flex-row sm:items-center sm:justify-between ${styles} ${className}`}
    >
      <div className="flex min-w-0 items-start gap-2">
        <IconAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <div className="min-w-0 leading-snug">{children}</div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

type ButtonVariant = "primary" | "secondary" | "ai" | "danger" | "ghost";

const BUTTON_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "border border-transparent bg-[var(--fk-blue-600)] text-white hover:bg-[#1d4ed8] active:bg-[#1e40af] disabled:border-[var(--fk-border-default)] disabled:bg-[var(--fk-bg-subtle)] disabled:text-[var(--fk-text-secondary)]",
  secondary:
    "border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] text-[var(--fk-text-primary)] hover:border-[var(--fk-border-strong)] hover:bg-[var(--fk-bg-secondary)] active:bg-[var(--fk-bg-subtle)] disabled:bg-[var(--fk-bg-subtle)] disabled:text-[var(--fk-text-secondary)]",
  ai: "border border-[var(--fk-blue-200)] bg-[var(--fk-blue-50)] text-[var(--fk-blue-700)] hover:border-[var(--fk-blue-600)] hover:bg-[var(--fk-bg-card)] active:bg-[var(--fk-blue-50)] disabled:border-[var(--fk-border-default)] disabled:bg-[var(--fk-bg-subtle)] disabled:text-[var(--fk-text-secondary)]",
  danger:
    "border border-transparent bg-[var(--fk-red-solid)] text-white hover:bg-[#991b1b] active:bg-[#7f1d1d] disabled:bg-[var(--fk-bg-subtle)] disabled:text-[var(--fk-text-secondary)]",
  ghost:
    "border border-transparent bg-transparent text-[var(--fk-text-secondary)] hover:bg-[var(--fk-bg-subtle)] hover:text-[var(--fk-text-primary)] active:bg-[var(--fk-border-default)] disabled:text-[var(--fk-text-secondary)]",
};

export function Button({
  variant = "secondary",
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return (
    <button
      type={type}
      className={`fk-interactive fk-pressable inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--fk-radius-control)] px-3.5 text-[13px] font-medium sm:h-9 ${BUTTON_CLASSES[variant]} ${className}`}
      {...props}
    />
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 border-b border-[var(--fk-border-default)] pb-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h1
          tabIndex={-1}
          className="text-xl font-semibold tracking-[-0.025em] text-[var(--fk-text-primary)] outline-none sm:text-[22px] sm:leading-[1.25]"
        >
          {title}
        </h1>
        <p className="mt-0.5 max-w-[64ch] text-[13px] leading-snug text-[var(--fk-text-secondary)]">
          {description}
        </p>
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
          {actions}
        </div>
      ) : null}
    </div>
  );
}

export function RoleNotice({
  activeRole,
  allowedRoles,
  actionLabel,
  onSwitchRole,
}: {
  activeRole: Role;
  allowedRoles: Role[];
  actionLabel: string;
  onSwitchRole?: (role: Role) => void;
}) {
  if (allowedRoles.includes(activeRole)) return null;
  const names = allowedRoles.map((r) => ROLE_META[r].label).join(" atau ");
  const targetRole = allowedRoles[0];
  return (
    <StatusBanner
      tone="info"
      action={
        onSwitchRole && targetRole ? (
          <Button
            variant="secondary"
            className="h-8 px-3 text-xs sm:h-8"
            onClick={() => onSwitchRole(targetRole)}
          >
            Beralih ke {ROLE_META[targetRole].label}
          </Button>
        ) : undefined
      }
    >
      Melihat sebagai{" "}
      <strong className="font-semibold">{ROLE_META[activeRole].label}</strong>.
      Tindakan {actionLabel} khusus{" "}
      <strong className="font-semibold">{names}</strong>.
    </StatusBanner>
  );
}

export function CanvasSkeleton({ label }: { label: string }) {
  return (
    <div className="space-y-4" role="status" aria-label={`Memuat ${label}`}>
      <span className="sr-only">Memuat {label}...</span>
      <div className="flex gap-2">
        <div className="h-9 w-24 animate-pulse rounded-[8px] bg-[var(--fk-bg-subtle)]" />
        <div className="h-9 w-24 animate-pulse rounded-[8px] bg-[var(--fk-bg-subtle)]" />
        <div className="h-9 w-24 animate-pulse rounded-[8px] bg-[var(--fk-bg-subtle)]" />
      </div>
      <div className="rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-5">
        <div className="h-4 w-48 animate-pulse rounded-[6px] bg-[var(--fk-bg-subtle)]" />
        <div className="mt-2 h-3.5 w-2/3 animate-pulse rounded-[6px] bg-[var(--fk-bg-subtle)]" />
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div className="h-44 animate-pulse rounded-[8px] bg-[var(--fk-bg-subtle)]" />
          <div className="h-44 animate-pulse rounded-[8px] bg-[var(--fk-bg-subtle)]" />
        </div>
      </div>
    </div>
  );
}

export function WorkspaceTabs<T extends string>({
  label,
  tabs,
  activeTab,
  onChange,
  idPrefix,
}: {
  label: string;
  tabs: { key: T; label: string; count?: number }[];
  activeTab: T;
  onChange: (key: T) => void;
  idPrefix: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const mountedRef = useRef(false);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const indicator = indicatorRef.current;
    if (!container || !indicator) return;

    const placeIndicator = (instant: boolean) => {
      const idx = tabs.findIndex((t) => t.key === activeTab);
      const btn = idx >= 0 ? buttonRefs.current[idx] : null;
      if (!btn) {
        indicator.style.opacity = "0";
        return;
      }
      if (instant) indicator.style.transition = "none";
      indicator.style.width = `${btn.offsetWidth}px`;
      indicator.style.transform = `translate3d(${btn.offsetLeft}px, 0, 0)`;
      indicator.style.opacity = "1";
      container.dataset.sliding = "true";
      if (instant) {
        requestAnimationFrame(() => {
          if (indicatorRef.current) indicatorRef.current.style.transition = "";
        });
      }
    };

    placeIndicator(!mountedRef.current);
    mountedRef.current = true;

    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => placeIndicator(true))
        : null;
    ro?.observe(container);
    return () => ro?.disconnect();
  }, [activeTab, tabs]);

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex = index;
    if (event.key === "ArrowRight") {
      nextIndex = (index + 1) % tabs.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (index - 1 + tabs.length) % tabs.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = tabs.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    const targetTab = tabs[nextIndex];
    if (targetTab) {
      onChange(targetTab.key);
      buttonRefs.current[nextIndex]?.focus();
    }
  }

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={label}
      className="group fk-no-scrollbar relative mb-5 flex gap-1 overflow-x-auto border-b border-[var(--fk-border-default)]"
    >
      <span
        ref={indicatorRef}
        aria-hidden="true"
        style={{ opacity: 0 }}
        className="pointer-events-none absolute bottom-0 left-0 h-[2px] rounded-t-full bg-[var(--fk-blue-600)] transition-[transform,width,opacity] duration-[190ms] ease-[var(--fk-ease-flow)] motion-reduce:transition-none"
      />
      {tabs.map((tab, index) => {
        const active = activeTab === tab.key;
        return (
          <button
            key={tab.key}
            ref={(el) => {
              buttonRefs.current[index] = el;
            }}
            id={`${idPrefix}-tab-${tab.key}`}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(tab.key)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={`fk-interactive fk-pressable relative inline-flex h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap px-2.5 text-[13px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--fk-blue-600)] sm:px-3 ${
              active
                ? "text-[var(--fk-text-primary)] after:absolute after:inset-x-0 after:bottom-0 after:border-b-2 after:border-[var(--fk-blue-600)] group-data-[sliding=true]:after:opacity-0"
                : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
            }`}
          >
            <span>{tab.label}</span>
            {typeof tab.count === "number" ? (
              <span
                className={`font-numeric rounded-[5px] px-1.5 py-0.5 text-[11px] leading-none ${
                  active
                    ? "bg-[var(--fk-blue-50)] text-[var(--fk-blue-700)]"
                    : "bg-[var(--fk-bg-subtle)] text-[var(--fk-text-secondary)]"
                }`}
              >
                {tab.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function DataStateView({
  mode,
  title,
  loadingLabel,
  emptyTitle,
  emptyDescription,
  emptyActionLabel,
  onEmptyAction,
  errorCode,
  errorMessage,
  onRetry,
}: {
  mode: "loading" | "empty" | "error";
  title: string;
  loadingLabel: string;
  emptyTitle: string;
  emptyDescription: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  errorCode: string;
  errorMessage: string;
  onRetry: () => void;
}) {
  if (mode === "loading") {
    return <CanvasSkeleton label={loadingLabel} />;
  }

  if (mode === "empty") {
    return (
      <Card flat>
        <div className="max-w-lg space-y-2.5 py-4">
          <h2 className="text-[15px] font-semibold text-[var(--fk-text-primary)]">{emptyTitle}</h2>
          <p className="text-[13px] leading-relaxed text-[var(--fk-text-secondary)]">
            {emptyDescription}
          </p>
          {emptyActionLabel && onEmptyAction ? (
            <div className="pt-2">
              <Button variant="primary" onClick={onEmptyAction}>
                {emptyActionLabel}
              </Button>
            </div>
          ) : null}
        </div>
      </Card>
    );
  }

  return (
    <Card flat>
      <div className="max-w-lg space-y-2.5 py-4" role="alert">
        <div className="flex items-center gap-2 text-[var(--fk-red-700)]">
          <IconAlert className="h-4 w-4 shrink-0" />
          <h2 className="text-[15px] font-semibold">Gagal memuat {title}</h2>
        </div>
        <p className="text-[13px] leading-relaxed text-[var(--fk-text-secondary)]">
          {errorMessage}
        </p>
        <p className="font-numeric text-xs text-[var(--fk-text-secondary)]">
          Kode: {errorCode}
        </p>
        <div className="pt-2">
          <Button variant="secondary" onClick={onRetry}>
            Muat ulang
          </Button>
        </div>
      </div>
    </Card>
  );
}
