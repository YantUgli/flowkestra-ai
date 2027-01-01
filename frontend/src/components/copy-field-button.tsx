import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import { cn } from "@/lib/utils.ts";

type CopyFieldButtonProps = {
  value: string;
  label?: string;
  ariaLabel?: string;
  className?: string;
  size?: "sm" | "icon" | "default";
  variant?: "outline" | "secondary" | "ghost";
};

/**
 * Accessible copy-to-clipboard button:
 * - Never disables itself during feedback so keyboard focus and retries stay intact.
 * - Announces status via an external `role="status"` live region.
 */
export function CopyFieldButton({
  value,
  label = "Copy",
  ariaLabel,
  className,
  size = "sm",
  variant = "outline",
}: CopyFieldButtonProps) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const [statusMessage, setStatusMessage] = useState("");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAnnouncementRef = useRef("");

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const announce = (nextState: "copied" | "failed", rawMsg: string) => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
    }
    setState(nextState);
    const dedupedMsg =
      rawMsg === lastAnnouncementRef.current ? `${rawMsg}\u00A0` : rawMsg;
    lastAnnouncementRef.current = dedupedMsg;
    setStatusMessage(dedupedMsg);

    timerRef.current = setTimeout(() => {
      setState("idle");
      setStatusMessage("");
      timerRef.current = null;
    }, 2000);
  };

  const handleCopy = async () => {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard unavailable");
      }
      await navigator.clipboard.writeText(value);
      announce("copied", "Copied");
    } catch {
      announce("failed", "Copy failed");
    }
  };

  const visibleLabel =
    size === "icon"
      ? null
      : state === "copied"
        ? "Copied"
        : state === "failed"
          ? "Failed"
          : label;

  return (
    <span className="inline-flex shrink-0 items-center">
      <Button
        type="button"
        size={size}
        variant={variant}
        aria-label={size === "icon" ? (ariaLabel ?? label) : undefined}
        onClick={() => void handleCopy()}
        className={cn("min-h-7 min-w-7 cursor-pointer gap-1.5", className)}
      >
        {state === "copied" ? (
          <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
        ) : (
          <Copy className="size-3.5" aria-hidden="true" />
        )}
        {visibleLabel !== null && <span>{visibleLabel}</span>}
      </Button>
      <span className="sr-only" role="status">
        {statusMessage}
      </span>
    </span>
  );
}
