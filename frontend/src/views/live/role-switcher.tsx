import { setLiveRole } from "../../live/session.ts";
import { useLiveSession } from "../../live/use-live.ts";
import type { LiveRole } from "../../live/types.ts";

const ROLE_LABELS: Record<LiveRole, string> = {
  owner: "Owner",
  kreatif: "Kreatif",
  marketing: "Marketing",
  sales: "Sales",
};

export default function RoleSwitcher() {
  const session = useLiveSession();
  if (!session || session.akun.length <= 1) return null;

  return (
    <div className="space-y-1 px-2 pt-2">
      <label
        htmlFor="live-role-switcher"
        className="block text-[11px] font-medium text-muted-foreground"
      >
        Bekerja sebagai
      </label>
      <select
        id="live-role-switcher"
        value={session.peran}
        onChange={(e) => {
          const nextRole = e.target.value as LiveRole;
          setLiveRole(nextRole);
        }}
        className="h-8 w-full cursor-pointer rounded-md border border-sidebar-border bg-background px-2 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {session.akun.map((account) => (
          <option key={account.peran} value={account.peran}>
            {ROLE_LABELS[account.peran]}
          </option>
        ))}
      </select>
    </div>
  );
}
