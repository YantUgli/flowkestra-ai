import { useEffect, useRef, type ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils.ts";

export function SetupHeading({
  title,
  help,
}: {
  title: string;
  help: string;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <div className="space-y-1.5">
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="font-serif text-3xl font-semibold tracking-tight text-foreground focus:outline-none"
      >
        {title}
      </h1>
      <p className="text-sm text-muted-foreground">{help}</p>
    </div>
  );
}

export function SetupProgress({
  current,
  total,
}: {
  current: number;
  total: number;
}) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">
        Pertanyaan {current} dari {total}
      </p>
      <div
        role="progressbar"
        aria-label="Kemajuan persiapan usaha"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={current}
        aria-valuetext={`Pertanyaan ${current} dari ${total}`}
        className="h-1.5 overflow-hidden rounded-full bg-primary/20"
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] motion-reduce:transition-none"
          style={{ width: `${(current / total) * 100}%` }}
        />
      </div>
    </div>
  );
}

export function SetupSourceNote({
  sources,
  field,
}: {
  sources: Record<string, string>;
  field: string;
}) {
  const source = sources[field];
  if (!source || source === "manual") return null;
  return (
    <p className="text-xs text-muted-foreground">
      {source === "perkiraan"
        ? "Perkiraan dari halaman web Anda, tolong cek."
        : "Kami isi dari halaman web Anda, tolong cek."}
    </p>
  );
}

export function SetupFieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-xs font-medium text-destructive">
      {message}
    </p>
  );
}

export function SetupChoiceChip({
  type,
  name,
  value,
  checked,
  disabled,
  invalid,
  onChange,
  label,
  description,
  className,
}: {
  type: "radio" | "checkbox";
  name?: string;
  value?: string;
  checked: boolean;
  disabled?: boolean;
  invalid?: boolean;
  onChange: () => void;
  label: string;
  description?: ReactNode;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "relative flex min-h-11 w-full cursor-pointer items-start gap-3 rounded-lg border bg-card px-3.5 py-2.5 text-sm transition-colors",
        "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-background",
        checked
          ? "border-primary bg-primary/5 font-semibold text-foreground"
          : "border-border hover:border-primary/40 text-foreground",
        invalid && !checked && "border-destructive",
        disabled && "cursor-not-allowed opacity-50 hover:border-border",
        className,
      )}
    >
      <input
        type={type}
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        className="sr-only"
      />
      <span
        aria-hidden="true"
        className={cn(
          "mt-0.5 flex size-4 shrink-0 items-center justify-center border",
          type === "radio" ? "rounded-full" : "rounded",
          checked
            ? "border-primary bg-primary text-primary-foreground"
            : "border-muted-foreground/50 bg-background",
        )}
      >
        {checked && <Check className="size-3 stroke-[3]" />}
      </span>
      <span className="min-w-0 flex-1 space-y-0.5">
        <span className="block leading-snug">{label}</span>
        {description !== undefined && (
          <span className="block text-xs font-normal text-muted-foreground">
            {description}
          </span>
        )}
      </span>
    </label>
  );
}
