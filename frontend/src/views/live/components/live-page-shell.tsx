import { Fragment, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, CheckCircle2, RefreshCw, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils.ts";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty.tsx";
import { Separator } from "@/components/ui/separator.tsx";
import { SidebarTrigger } from "@/components/ui/sidebar.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import {
  getBriefStatusBadgeVariant,
  getBriefStatusLabel,
  getProfileStatusLabel,
  getQueueStatusLabel,
} from "@/live/forms.ts";
import type { LiveStreamEvent } from "@/live/client.ts";
import type { BriefStatus, LiveRole, ProfileResponse, QueueItem } from "@/live/types.ts";

export interface LiveBreadcrumbItem {
  label: string;
  to?: string;
}

const ROLE_LABELS: Record<LiveRole, string> = {
  owner: "Owner",
  kreatif: "Kreatif",
  marketing: "Marketing",
  sales: "Sales",
};

export function LivePageShell({
  breadcrumbs,
  role,
  children,
  maxWidth = "default",
}: {
  breadcrumbs: LiveBreadcrumbItem[];
  role?: LiveRole;
  children: ReactNode;
  maxWidth?: "default" | "wide";
}) {
  return (
    <div className="flex h-full min-w-0 flex-col bg-background text-foreground">
      <header className="flex h-12 shrink-0 items-center gap-2 overflow-hidden border-b px-3">
        <SidebarTrigger className="shrink-0 cursor-pointer" />
        <Separator orientation="vertical" className="h-4! shrink-0" />
        <nav
          aria-label="Breadcrumb"
          className="flex min-w-0 flex-1 items-center gap-1.5 text-sm"
        >
          {breadcrumbs.map((item, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <Fragment key={`${idx}-${item.label}`}>
                {idx > 0 && (
                  <span
                    aria-hidden="true"
                    className="shrink-0 select-none text-muted-foreground/50"
                  >
                    /
                  </span>
                )}
                {item.to && !isLast ? (
                  <Link
                    to={item.to}
                    className="min-w-0 truncate text-muted-foreground transition-colors hover:text-foreground focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    {item.label}
                  </Link>
                ) : (
                  <span
                    className={cn(
                      "min-w-0 truncate",
                      isLast ? "font-medium text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {item.label}
                  </span>
                )}
              </Fragment>
            );
          })}
        </nav>
        {role && (
          <Badge variant="outline" className="shrink-0 text-[11px]">
            {ROLE_LABELS[role]}
          </Badge>
        )}
      </header>
      <main className="min-w-0 flex-1 overflow-auto">
        <div
          className={cn(
            "mx-auto w-full min-w-0 px-4 py-6 sm:py-8 md:px-8",
            maxWidth === "wide" ? "max-w-7xl" : "max-w-3xl",
          )}
        >
          {children}
        </div>
      </main>
    </div>
  );
}

export function LiveNoSessionState() {
  return (
    <Empty className="border bg-card">
      <EmptyHeader>
        <EmptyTitle>Sesi ruang demo belum aktif</EmptyTitle>
        <EmptyDescription>
          Buka ruang demo dari halaman utama untuk mulai memakai data langsung dari server.
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

export function LiveLoadingBlock({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Memuat data">
      {Array.from({ length: rows }).map((_, index) => (
        <Skeleton key={index} className="h-20 w-full rounded-xl" />
      ))}
    </div>
  );
}

export function LiveErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <Alert variant="destructive">
      <AlertCircle />
      <AlertTitle>Gagal memuat data</AlertTitle>
      <AlertDescription className="w-full space-y-3">
        <p className="break-words">{message}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRetry}
          className="cursor-pointer text-foreground"
        >
          <RotateCcw className="size-3.5" />
          Coba lagi
        </Button>
      </AlertDescription>
    </Alert>
  );
}

export function BriefStatusBadge({ status }: { status: BriefStatus }) {
  return (
    <Badge variant={getBriefStatusBadgeVariant(status)}>
      {getBriefStatusLabel(status)}
    </Badge>
  );
}

export function ProfileStatusBadge({
  status,
}: {
  status: ProfileResponse["status"];
}) {
  return (
    <Badge variant={status === "dikonfirmasi" ? "default" : "secondary"}>
      {getProfileStatusLabel(status)}
    </Badge>
  );
}

export function QueueStatusBadge({ status }: { status: QueueItem["status"] }) {
  const variant =
    status === "lolos"
      ? "default"
      : status === "ditahan"
        ? "destructive"
        : status === "menunggu" || status === "perlu_revisi"
          ? "secondary"
          : "outline";
  return <Badge variant={variant}>{getQueueStatusLabel(status)}</Badge>;
}

export type StreamStepItem = Extract<LiveStreamEvent, { event: "langkah" }>["data"];

export function StreamStepsPanel({
  title,
  steps,
  running,
}: {
  title: string;
  steps: StreamStepItem[];
  running: boolean;
}) {
  if (!running && steps.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="space-y-2 rounded-lg border bg-muted/40 p-3 text-sm"
    >
      <div className="flex items-center gap-2 font-medium text-foreground">
        {running ? (
          <Spinner className="size-3.5 text-primary" />
        ) : (
          <CheckCircle2 className="size-3.5 text-primary" />
        )}
        <span>{title}</span>
      </div>
      {steps.length > 0 && (
        <ol className="space-y-1.5 text-xs text-muted-foreground">
          {steps.map((step) => (
            <li
              key={`${step.urutan}-${step.nama}`}
              className="flex min-w-0 items-start gap-2"
            >
              {step.status === "gagal" ? (
                <AlertCircle className="mt-0.5 size-3.5 shrink-0 text-destructive" />
              ) : step.status === "diulang" ? (
                <RefreshCw className="mt-0.5 size-3.5 shrink-0 text-foreground" />
              ) : (
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-primary" />
              )}
              <span className="min-w-0 break-words">
                <strong className="font-medium text-foreground">
                  {step.ringkasan}
                </strong>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
