import { Info } from "lucide-react";

export default function NotConnectedBanner() {
  return (
    <div
      role="status"
      className="flex shrink-0 items-center gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-900 dark:text-amber-200"
    >
      <Info className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
      <span>
        Halaman ini belum tersambung ke server. Datanya hanya tersimpan di browser ini.
      </span>
    </div>
  );
}
