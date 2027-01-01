import { cn } from "@/lib/utils.ts";

/** Three-tier funnel icon used consistently across Campaigns and Campaign Overview. */
export function FunnelIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={cn("size-4 shrink-0", className)}
    >
      <polygon points="2,3 22,3 19.2,8 4.8,8" />
      <polygon points="5.9,10 18.1,10 15.6,14.8 8.4,14.8" />
      <polygon points="9.5,16.8 14.5,16.8 13.4,21 10.6,21" />
    </svg>
  );
}
