import { cn } from "@/lib/utils.ts";

export default function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <img
        src="/brand/fk-logo-symbol-multicolor.svg"
        alt=""
        width={26}
        height={26}
        className="size-[26px] shrink-0 object-contain"
      />
      <span className="font-serif text-lg font-semibold tracking-tight">
        Flowkestra
      </span>
    </span>
  );
}
