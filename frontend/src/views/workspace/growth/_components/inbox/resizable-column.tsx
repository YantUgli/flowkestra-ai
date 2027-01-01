import { cn } from "@/lib/utils.ts";
import type { PersistedColumnWidth } from "./inbox-helpers.ts";

export function ColumnResizeHandle({
  ariaLabel,
  handleSide,
  column,
}: {
  ariaLabel: string;
  handleSide: "left" | "right";
  column: PersistedColumnWidth;
}) {
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={ariaLabel}
      aria-valuemin={column.minWidth}
      aria-valuemax={column.maxWidth}
      aria-valuenow={column.width}
      title="Drag to resize · Double-click to reset"
      onPointerDown={(e) => {
        e.preventDefault();
        column.startDrag(e.clientX);
      }}
      onDoubleClick={column.resetWidth}
      onKeyDown={(e) => {
        const widenKey = handleSide === "right" ? "ArrowRight" : "ArrowLeft";
        const narrowKey = handleSide === "right" ? "ArrowLeft" : "ArrowRight";
        if (e.key === widenKey) {
          e.preventDefault();
          column.updateWidth(column.width + 24);
        } else if (e.key === narrowKey) {
          e.preventDefault();
          column.updateWidth(column.width - 24);
        }
      }}
      className={cn(
        "group hidden lg:block absolute inset-y-0 z-20 w-1.5 cursor-col-resize select-none focus-visible:outline-none",
        handleSide === "right" ? "right-0 translate-x-1/2" : "left-0 -translate-x-1/2",
      )}
    >
      <div
        className={cn(
          "mx-auto h-full w-px transition-colors group-hover:w-0.5 group-hover:bg-primary/60 group-focus-visible:w-0.5 group-focus-visible:bg-primary",
          column.dragging && "w-0.5 bg-primary",
        )}
      />
    </div>
  );
}
