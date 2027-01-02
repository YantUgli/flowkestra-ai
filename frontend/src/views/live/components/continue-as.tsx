import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button.tsx";
import { setLiveRole } from "@/live/session.ts";
import type { LiveRole, LiveSession } from "@/live/types.ts";
import { useLiveSession } from "@/live/use-live.ts";

const ROLE_LABELS: Record<LiveRole, string> = {
  owner: "Owner",
  kreatif: "Kreatif",
  marketing: "Marketing",
  sales: "Sales",
};

export function canContinueAs(
  session: LiveSession | null,
  role: LiveRole,
): boolean {
  if (!session || session.peran === role) return false;
  return session.akun.some((acc) => acc.peran === role);
}

export function ContinueAs({
  role,
  to,
  label,
}: {
  role: LiveRole;
  to?: string;
  label?: string;
}) {
  const session = useLiveSession();
  const navigate = useNavigate();

  if (!canContinueAs(session, role)) return null;

  const handleClick = () => {
    setLiveRole(role);
    if (to) navigate(to);
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={handleClick}
      className="cursor-pointer"
    >
      {label ?? `Lanjut sebagai ${ROLE_LABELS[role]}`}
    </Button>
  );
}
