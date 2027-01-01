import type { KeyboardEvent, MouseEvent } from "react";
import MarkdownContent from "@/components/markdown-content.tsx";
import { cn } from "@/lib/utils.ts";

export type FormattedCardTextProps = {
  text: string;
  onEdit?: () => void;
  disabled?: boolean;
  className?: string;
};

/**
 * Displays card copy cleanly with formatted bold, italic, bullets, headings,
 * and links (no raw markdown symbols), while staying click-to-edit when enabled.
 */
export function FormattedCardText({
  text,
  onEdit,
  disabled = false,
  className,
}: FormattedCardTextProps) {
  const interactive = Boolean(onEdit && !disabled);

  const handleClick = (e: MouseEvent<HTMLDivElement>) => {
    if (!interactive || !onEdit) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("a, button")) return;
    onEdit();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!interactive || !onEdit) return;
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onEdit();
    }
  };

  if (!interactive) {
    return (
      <div
        className={cn(
          "rounded-lg bg-muted/25 px-3 py-2.5 text-sm leading-relaxed text-foreground/90",
          className,
        )}
      >
        <MarkdownContent text={text} className="text-foreground/90" />
      </div>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      title="Click to edit"
      className={cn(
        "w-full cursor-text rounded-lg border border-transparent bg-muted/25 px-3 py-2.5 text-left text-sm leading-relaxed text-foreground/90 transition-colors hover:border-border/60 hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        className,
      )}
    >
      <MarkdownContent text={text} className="text-foreground/90" />
    </div>
  );
}
