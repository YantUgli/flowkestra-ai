import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { Role } from "@/api/types";
import { ROLE_META } from "@/api/mock";
import { IconAlert } from "./icons";

export type BadgeTone = "plan" | "ai" | "alert" | "growth" | "neutral";

const BADGE_CLASSES: Record<BadgeTone, string> = {
  plan: "bg-[var(--fk-blue-50)] text-[var(--fk-blue-700)]",
  ai: "bg-[var(--fk-purple-50)] text-[var(--fk-purple-text)]",
  alert: "bg-[var(--fk-red-50)] text-[var(--fk-red-700)]",
  growth: "bg-[var(--fk-green-50)] text-[var(--fk-green-text)]",
  neutral: "bg-[var(--fk-bg-subtle)] text-[var(--fk-text-secondary)]",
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
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${BADGE_CLASSES[tone]}`}
    >
      <span aria-hidden="true" className="text-[11px] leading-none">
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
        className={`fk-squircle rounded-[var(--fk-radius-card)] border border-[var(--fk-border-highlight)] bg-[var(--fk-bg-highlight)] p-5 text-[var(--fk-text-primary)] shadow-[var(--fk-shadow-card)] sm:p-6 ${className}`}
      >
        {children}
      </section>
    );
  }
  return (
    <section
      className={`fk-squircle rounded-[var(--fk-radius-card)] bg-[var(--fk-bg-card)] p-5 sm:p-6 ${
        flat
          ? "border border-[var(--fk-border-default)]"
          : "border border-[var(--fk-border-default)] shadow-[var(--fk-shadow-card)]"
      } ${className}`}
    >
      {children}
    </section>
  );
}

type ButtonVariant = "primary" | "secondary" | "ai" | "danger" | "ghost";

const BUTTON_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[var(--fk-green-700)] text-white shadow-[var(--fk-shadow-cta)] hover:bg-[var(--fk-green-800)] active:translate-y-[0.5px] active:bg-[#14532D] disabled:bg-[var(--fk-bg-subtle)] disabled:text-[var(--fk-text-secondary)] disabled:shadow-none",
  secondary:
    "bg-[var(--fk-bg-card)] text-[var(--fk-text-primary)] border border-[var(--fk-border-default)] hover:border-[var(--fk-border-strong)] hover:bg-[var(--fk-bg-subtle)] active:translate-y-[0.5px] disabled:bg-[var(--fk-bg-secondary)] disabled:text-[var(--fk-text-secondary)]",
  ai: "bg-[var(--fk-purple-600)] text-white shadow-[var(--fk-shadow-ai)] hover:bg-[var(--fk-purple-700)] active:translate-y-[0.5px] disabled:bg-[var(--fk-bg-subtle)] disabled:text-[var(--fk-text-secondary)] disabled:shadow-none",
  danger:
    "bg-[var(--fk-red-solid)] text-white hover:bg-[#991B1B] active:translate-y-[0.5px] disabled:bg-[var(--fk-bg-subtle)] disabled:text-[var(--fk-text-secondary)]",
  ghost:
    "bg-transparent text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-subtle)] active:bg-[var(--fk-border-default)] disabled:text-[var(--fk-text-secondary)]",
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
      className={`fk-interactive inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--fk-radius-control)] px-4 py-2 text-sm font-semibold ${BUTTON_CLASSES[variant]} ${className}`}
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
    <div className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1
          tabIndex={-1}
          className="text-2xl font-bold tracking-tight text-[var(--fk-text-primary)] outline-none sm:text-[28px] sm:leading-[1.18]"
        >
          {title}
        </h1>
        <p className="mt-1.5 max-w-[62ch] text-sm leading-relaxed text-[var(--fk-text-secondary)]">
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
      className="mb-6 flex items-start gap-2.5 rounded-[var(--fk-radius-control)] bg-[var(--fk-bg-subtle)] px-4 py-3 text-sm text-[var(--fk-text-secondary)]"
    >
      <IconAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fk-text-primary)]" />
      <p>
        Anda sedang melihat sebagai{" "}
        <strong className="font-semibold text-[var(--fk-text-primary)]">
          {ROLE_META[activeRole].label}
        </strong>
        . Tindakan {actionLabel} hanya tersedia untuk{" "}
        <strong className="font-semibold text-[var(--fk-text-primary)]">{names}</strong>.
      </p>
    </div>
  );
}

export function CanvasSkeleton({ label }: { label: string }) {
  return (
    <div className="space-y-5" role="status" aria-label={`Memuat ${label}`}>
      <span className="sr-only">Memuat {label}...</span>
      <div className="flex gap-2">
        <div className="h-11 w-28 animate-pulse rounded-[10px] bg-[var(--fk-bg-subtle)]" />
        <div className="h-11 w-28 animate-pulse rounded-[10px] bg-[var(--fk-bg-subtle)]" />
        <div className="h-11 w-28 animate-pulse rounded-[10px] bg-[var(--fk-bg-subtle)]" />
      </div>
      <div className="rounded-[16px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-6">
        <div className="h-5 w-52 animate-pulse rounded-[8px] bg-[var(--fk-bg-subtle)]" />
        <div className="mt-2.5 h-4 w-3/4 animate-pulse rounded-[8px] bg-[var(--fk-bg-subtle)]" />
        <div className="mt-6 space-y-3">
          <div className="h-24 w-full animate-pulse rounded-[12px] bg-[var(--fk-bg-subtle)]" />
          <div className="h-24 w-full animate-pulse rounded-[12px] bg-[var(--fk-bg-subtle)]" />
        </div>
      </div>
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
        <div className="max-w-lg space-y-3 py-6">
          <h2 className="text-lg font-semibold text-[var(--fk-text-primary)]">{emptyTitle}</h2>
          <p className="text-sm leading-relaxed text-[var(--fk-text-secondary)]">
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
      <div className="max-w-lg space-y-3 py-6" role="alert">
        <div className="flex items-center gap-2 text-[var(--fk-red-700)]">
          <IconAlert className="h-5 w-5 shrink-0" />
          <h2 className="text-lg font-semibold">Gagal memuat {title}</h2>
        </div>
        <p className="text-sm leading-relaxed text-[var(--fk-text-secondary)]">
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
