import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { Role } from "@/api/types";
import { ROLE_META } from "@/api/mock";
import { IconAlert } from "./icons";

export type BadgeTone = "plan" | "ai" | "alert" | "growth" | "neutral";

const BADGE_CLASSES: Record<BadgeTone, string> = {
  plan: "bg-[var(--fk-blue-50)] text-[var(--fk-blue-700)] border border-[#BFDBFE]",
  ai: "bg-[var(--fk-purple-50)] text-[var(--fk-purple-600)] border border-[#DDD6FE]",
  alert: "bg-[var(--fk-red-50)] text-[var(--fk-red-700)] border border-[#FECACA]",
  growth: "bg-[var(--fk-green-50)] text-[var(--fk-green-700)] border border-[#BBF7D0]",
  neutral: "bg-[var(--fk-bg-secondary)] text-[var(--fk-text-secondary)] border border-[var(--fk-border-default)]",
};

const BADGE_SYMBOL: Record<BadgeTone, string> = {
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
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap ${BADGE_CLASSES[tone]}`}
    >
      <span aria-hidden="true" className="text-[11px] leading-none">
        {BADGE_SYMBOL[tone]}
      </span>
      <span>{children}</span>
    </span>
  );
}

export function Card({
  children,
  className = "",
  dark = false,
}: {
  children: ReactNode;
  className?: string;
  dark?: boolean;
}) {
  return (
    <section
      data-surface={dark ? "dark" : undefined}
      className={
        dark
          ? `rounded-2xl border border-[var(--fk-deep-ink-border)] bg-[var(--fk-deep-ink)] p-5 text-white sm:p-6 ${className}`
          : `rounded-2xl border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-5 sm:p-6 ${className}`
      }
    >
      {children}
    </section>
  );
}

type ButtonVariant = "primary" | "secondary" | "ai" | "danger" | "ghost";

const BUTTON_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[var(--fk-green-700)] text-white hover:bg-[var(--fk-green-800)] active:bg-[#14532D] disabled:bg-[#E4E7EC] disabled:text-[#667085]",
  secondary:
    "bg-white text-[var(--fk-text-primary)] border border-[var(--fk-border-default)] hover:bg-[var(--fk-bg-secondary)] active:bg-[#E4E7EC] disabled:bg-[var(--fk-bg-secondary)] disabled:text-[#667085]",
  ai: "bg-[var(--fk-purple-600)] text-white hover:bg-[#5B21B6] active:bg-[#4C1D95] disabled:bg-[#E4E7EC] disabled:text-[#667085]",
  danger:
    "bg-[var(--fk-red-700)] text-white hover:bg-[#991B1B] active:bg-[#7F1D1D] disabled:bg-[#E4E7EC] disabled:text-[#667085]",
  ghost:
    "bg-transparent text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-secondary)] active:bg-[#E4E7EC] disabled:text-[#667085]",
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
      className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[12px] px-4 py-2 text-sm font-semibold transition-colors ${BUTTON_CLASSES[variant]} ${className}`}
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
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--fk-text-primary)] sm:text-[28px] sm:leading-tight">
          {title}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[var(--fk-text-secondary)]">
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
}: {
  activeRole: Role;
  allowedRoles: Role[];
  actionLabel: string;
}) {
  if (allowedRoles.includes(activeRole)) return null;
  const names = allowedRoles.map((r) => ROLE_META[r].label).join(" atau ");
  return (
    <div
      role="status"
      className="mb-5 flex items-start gap-3 rounded-[12px] border border-[#BFDBFE] bg-[var(--fk-blue-50)] px-4 py-3 text-sm text-[var(--fk-blue-700)]"
    >
      <IconAlert className="mt-0.5 h-4 w-4 shrink-0" />
      <p>
        Peran aktif Anda adalah <strong>{ROLE_META[activeRole].label}</strong>.{" "}
        Tindakan {actionLabel} hanya boleh dilakukan oleh{" "}
        <strong>{names}</strong>. Hak akses tetap diperiksa ulang oleh server.
      </p>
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
    return (
      <Card>
        <p className="mb-4 text-sm font-medium text-[var(--fk-text-secondary)]" role="status">
          Memuat {loadingLabel}...
        </p>
        <div className="space-y-3" aria-hidden="true">
          <div className="h-6 w-48 animate-pulse rounded-[8px] bg-[#E4E7EC]" />
          <div className="h-4 w-full animate-pulse rounded-[8px] bg-[#EEF2F6]" />
          <div className="h-24 w-full animate-pulse rounded-[12px] bg-[#EEF2F6]" />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="h-20 animate-pulse rounded-[12px] bg-[#EEF2F6]" />
            <div className="h-20 animate-pulse rounded-[12px] bg-[#EEF2F6]" />
          </div>
        </div>
      </Card>
    );
  }

  if (mode === "empty") {
    return (
      <Card>
        <div className="max-w-lg space-y-3 py-4">
          <h2 className="text-lg font-semibold text-[var(--fk-text-primary)]">{emptyTitle}</h2>
          <p className="text-sm leading-relaxed text-[var(--fk-text-secondary)]">
            {emptyDescription}
          </p>
          {emptyActionLabel && onEmptyAction ? (
            <div className="pt-1">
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
    <Card>
      <div className="max-w-lg space-y-3 py-4" role="alert">
        <div className="flex items-center gap-2 text-[var(--fk-red-700)]">
          <IconAlert className="h-5 w-5 shrink-0" />
          <h2 className="text-lg font-semibold">Gagal memuat {title}</h2>
        </div>
        <p className="text-sm leading-relaxed text-[var(--fk-text-secondary)]">
          {errorMessage}
        </p>
        <p className="font-numeric text-xs text-[var(--fk-text-secondary)]">
          Kode gangguan: {errorCode}
        </p>
        <div className="pt-1">
          <Button variant="secondary" onClick={onRetry}>
            Muat ulang tampilan
          </Button>
        </div>
      </div>
    </Card>
  );
}
