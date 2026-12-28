"use client";

import { useRef, type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode } from "react";
import type { Role } from "@/api/types";
import { ROLE_META } from "@/api/mock";
import { IconAlert } from "./icons";

export type BadgeTone = "plan" | "ai" | "alert" | "growth" | "neutral";

const BADGE_CLASSES: Record<BadgeTone, string> = {
  plan: "border-[var(--fk-blue-200)] bg-[var(--fk-blue-50)] text-[var(--fk-blue-700)]",
  ai: "border-[var(--fk-purple-200)] bg-[var(--fk-purple-50)] text-[var(--fk-purple-text)]",
  alert: "border-[var(--fk-red-200)] bg-[var(--fk-red-50)] text-[var(--fk-red-700)]",
  growth: "border-[var(--fk-green-200)] bg-[var(--fk-green-50)] text-[var(--fk-green-text)]",
  neutral: "border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)] text-[var(--fk-text-secondary)]",
};

const BADGE_MARK: Record<BadgeTone, string> = {
  plan: "●",
  ai: "◆",
  alert: "!",
  growth: "✓",
  neutral: "○",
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
      className={`inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${BADGE_CLASSES[tone]}`}
    >
      <span aria-hidden="true" className="text-[10px] leading-none">
        {BADGE_MARK[tone]}
      </span>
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
      className={`rounded-[var(--fk-radius-card)] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-4 sm:p-5 ${
        flat ? "" : ""
      } ${className}`}
    >
      {children}
    </section>
  );
}

type ButtonVariant = "primary" | "secondary" | "ai" | "danger" | "ghost";

const BUTTON_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "border border-transparent bg-[var(--fk-blue-600)] text-white hover:bg-[#1d4ed8] active:bg-[#1e40af] disabled:border-[var(--fk-border-default)] disabled:bg-[var(--fk-bg-subtle)] disabled:text-[var(--fk-text-secondary)]",
  secondary:
    "border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] text-[var(--fk-text-primary)] hover:border-[var(--fk-border-strong)] hover:bg-[var(--fk-bg-subtle)] active:bg-[var(--fk-border-default)] disabled:bg-[var(--fk-bg-secondary)] disabled:text-[var(--fk-text-secondary)]",
  ai: "border border-[var(--fk-border-strong)] bg-[var(--fk-bg-subtle)] text-[var(--fk-text-primary)] hover:border-[var(--fk-blue-600)] hover:bg-[var(--fk-bg-card)] active:bg-[var(--fk-bg-subtle)] disabled:border-[var(--fk-border-default)] disabled:bg-[var(--fk-bg-secondary)] disabled:text-[var(--fk-text-secondary)]",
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
      className={`fk-interactive inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--fk-radius-control)] px-3.5 py-1.5 text-[13px] font-medium sm:min-h-[36px] ${BUTTON_CLASSES[variant]} ${className}`}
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
    <div className="mb-5 flex flex-col gap-3 border-b border-[var(--fk-border-default)] pb-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1
          tabIndex={-1}
          className="text-xl font-semibold tracking-[-0.025em] text-[var(--fk-text-primary)] outline-none sm:text-[22px] sm:leading-[1.2]"
        >
          {title}
        </h1>
        <p className="mt-1 max-w-[66ch] text-[13px] leading-relaxed text-[var(--fk-text-secondary)]">
          {description}
        </p>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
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
    <div
      role="status"
      className="mb-5 flex flex-col gap-2.5 rounded-[var(--fk-radius-control)] border border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)] px-3.5 py-2.5 text-[13px] text-[var(--fk-text-secondary)] sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-2.5">
        <IconAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fk-text-primary)]" />
        <p>
          Anda melihat sebagai{" "}
          <strong className="font-semibold text-[var(--fk-text-primary)]">
            {ROLE_META[activeRole].label}
          </strong>
          . Tindakan {actionLabel} hanya untuk{" "}
          <strong className="font-semibold text-[var(--fk-text-primary)]">{names}</strong>.
        </p>
      </div>
      {onSwitchRole && targetRole ? (
        <Button
          variant="secondary"
          className="min-h-[34px] shrink-0 self-start px-3 py-1 text-xs sm:min-h-[32px] sm:self-auto"
          onClick={() => onSwitchRole(targetRole)}
        >
          Beralih ke {ROLE_META[targetRole].label}
        </Button>
      ) : null}
    </div>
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
      <div className="rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-5">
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
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);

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
      role="tablist"
      aria-label={label}
      className="mb-5 flex overflow-x-auto border-b border-[var(--fk-border-default)]"
    >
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
            className={`fk-interactive relative inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap px-3.5 text-[13px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--fk-blue-600)] ${
              active
                ? "text-[var(--fk-text-primary)] after:absolute after:inset-x-0 after:bottom-0 after:border-b-2 after:border-[var(--fk-blue-600)]"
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
          <h2 className="text-base font-semibold text-[var(--fk-text-primary)]">{emptyTitle}</h2>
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
          <h2 className="text-base font-semibold">Gagal memuat {title}</h2>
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
