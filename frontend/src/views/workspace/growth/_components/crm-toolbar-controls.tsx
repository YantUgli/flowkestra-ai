import { type ReactNode, useState } from "react";
import { Filter, Kanban, LayoutList, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip.tsx";
import { cn } from "@/lib/utils.ts";
import { CALM_INK_BTN_CLASS } from "./crm-shared-ui.tsx";

const ICON_BTN_BASE =
  "relative size-8 cursor-pointer border-border/75 bg-card/45 text-muted-foreground hover:border-foreground/25 hover:bg-card/80 hover:text-foreground";

export function CalmToolbarHeader({
  left,
  right,
  className,
}: {
  left: ReactNode;
  right: ReactNode;
  className?: string;
}) {
  return (
    <TooltipProvider delayDuration={150}>
      <div
        className={cn(
          "@container flex min-h-12 shrink-0 items-center justify-between gap-2 border-b border-border/70 bg-background px-4 py-2",
          className,
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">{left}</div>
        <div className="flex shrink-0 items-center gap-1.5">{right}</div>
      </div>
    </TooltipProvider>
  );
}

export function CalmTooltipIconButton({
  label,
  icon,
  onClick,
  disabled,
  variant = "outline",
  active = false,
  badgeCount,
  className,
  "aria-label": ariaLabel,
}: {
  label: string;
  icon: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  variant?: "outline" | "ink";
  active?: boolean;
  badgeCount?: number;
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          size="icon"
          variant={variant === "ink" ? "default" : "outline"}
          disabled={disabled}
          onClick={onClick}
          aria-label={ariaLabel ?? label}
          className={cn(
            variant === "ink"
              ? `size-8 ${CALM_INK_BTN_CLASS}`
              : ICON_BTN_BASE,
            active &&
              variant === "outline" &&
              "border-foreground/35 bg-muted/60 text-foreground",
            className,
          )}
        >
          {icon}
          {typeof badgeCount === "number" && badgeCount > 0 && (
            <span className="absolute -top-1 -right-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-foreground px-1 text-[10px] font-semibold text-background tabular-nums">
              {badgeCount}
            </span>
          )}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}

export function CalmViewModeSwitch({
  value,
  onValueChange,
}: {
  value: "board" | "table";
  onValueChange: (next: "board" | "table") => void;
}) {
  const isBoard = value === "board";
  const nextMode = isBoard ? "table" : "board";
  const label = isBoard ? "Switch to List view" : "Switch to Board view";

  return (
    <CalmTooltipIconButton
      label={label}
      icon={
        isBoard ? (
          <LayoutList className="size-3.5" />
        ) : (
          <Kanban className="size-3.5" />
        )
      }
      onClick={() => onValueChange(nextMode)}
    />
  );
}

export function CalmSearchPopover({
  value,
  onChange,
  placeholder,
  tooltipLabel = "Search",
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  tooltipLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const hasQuery = value.trim().length > 0;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip open={open ? false : undefined}>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label={tooltipLabel}
              className={cn(
                ICON_BTN_BASE,
                hasQuery && "border-foreground/35 bg-muted/60 text-foreground",
              )}
            >
              <Search className="size-3.5" />
              {hasQuery && (
                <span
                  aria-hidden="true"
                  className="absolute top-1 right-1 size-1.5 rounded-full bg-foreground"
                />
              )}
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom">
          {hasQuery ? `${tooltipLabel}: "${value.trim()}"` : tooltipLabel}
        </TooltipContent>
      </Tooltip>

      <PopoverContent
        align="end"
        sideOffset={6}
        className="w-72 border-border/80 bg-popover p-2 shadow-lg"
      >
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" />
          <Input
            autoFocus
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") setOpen(false);
            }}
            placeholder={placeholder}
            className="h-8 border-border/75 bg-card/50 pr-7 pl-8 text-xs"
          />
          {value && (
            <button
              type="button"
              onClick={() => onChange("")}
              aria-label="Clear search"
              className="absolute right-1.5 flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-3" />
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function CalmDropdownIconButton({
  label,
  icon,
  variant = "outline",
  children,
  contentClassName,
  "aria-label": ariaLabel,
}: {
  label: string;
  icon: ReactNode;
  variant?: "outline" | "ink";
  children: ReactNode;
  contentClassName?: string;
  "aria-label"?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <Tooltip open={open ? false : undefined}>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size="icon"
              variant={variant === "ink" ? "default" : "outline"}
              aria-label={ariaLabel ?? label}
              className={cn(
                variant === "ink"
                  ? `size-8 ${CALM_INK_BTN_CLASS}`
                  : ICON_BTN_BASE,
              )}
            >
              {icon}
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom">{label}</TooltipContent>
      </Tooltip>

      <DropdownMenuContent
        align="end"
        sideOffset={6}
        className={cn("w-48 bg-popover", contentClassName)}
      >
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function CalmFilterPopoverButton({
  activeCount,
  tooltipLabel = "Filter",
  children,
  contentClassName,
}: {
  activeCount: number;
  tooltipLabel?: string;
  children: ReactNode;
  contentClassName?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip open={open ? false : undefined}>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label={tooltipLabel}
              className={cn(
                ICON_BTN_BASE,
                activeCount > 0 &&
                  "border-foreground/35 bg-muted/60 text-foreground",
              )}
            >
              <Filter className="size-3.5" />
              {activeCount > 0 && (
                <span className="absolute -top-1 -right-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-foreground px-1 text-[10px] font-semibold text-background tabular-nums">
                  {activeCount}
                </span>
              )}
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom">{tooltipLabel}</TooltipContent>
      </Tooltip>

      <PopoverContent
        align="end"
        sideOffset={6}
        className={cn("w-64 space-y-3 bg-popover p-3", contentClassName)}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}
