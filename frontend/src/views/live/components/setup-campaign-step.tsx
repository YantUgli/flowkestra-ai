import { useId, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/live/forms.ts";
import { liveClientFor, setLiveRole } from "@/live/session.ts";
import { ActionError } from "./campaign-shared.tsx";
import { SetupHeading } from "./setup-shared.tsx";

export function SetupCampaignStep({
  workspaceId,
  hasCreativeAccount,
}: {
  workspaceId: string;
  hasCreativeAccount: boolean;
}) {
  const navigate = useNavigate();
  const nameInputId = useId();
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (creating) return;
    setError(null);
    setCreating(true);
    try {
      const trimmed = name.trim();
      const created = await liveClientFor("kreatif").createCampaign(
        trimmed === "" ? undefined : trimmed,
      );
      setLiveRole("kreatif");
      navigate(`/w/${workspaceId}/live/campaign/${created.id}`);
    } catch (err) {
      setError(getErrorMessage(err));
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <SetupHeading
        title="Usaha Anda sudah siap"
        help="Sekarang buat campaign pertama. Tugas Kreatif untuk sementara Anda yang pegang. Ceritakan idenya, lalu AI menyusun rancangannya."
      />

      {hasCreativeAccount ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void handleSubmit();
          }}
          className="space-y-5"
        >
          <div className="space-y-1.5">
            <Label htmlFor={nameInputId}>Nama campaign</Label>
            <Input
              id={nameInputId}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (error) setError(null);
              }}
              placeholder="Contoh: Promo Akhir Bulan"
              disabled={creating}
              className="h-11 bg-background"
            />
          </div>

          <ActionError message={error} />

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button
              type="submit"
              disabled={creating}
              className="min-h-11 cursor-pointer"
            >
              {creating && <Spinner className="size-4" />}
              Buat campaign
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={creating}
              onClick={() => navigate(`/w/${workspaceId}`)}
              className="min-h-11 cursor-pointer text-muted-foreground"
            >
              Nanti saja
            </Button>
          </div>
        </form>
      ) : (
        <div className="pt-1">
          <Button asChild className="min-h-11">
            <Link to={`/w/${workspaceId}/live/campaign`}>Buka campaign</Link>
          </Button>
        </div>
      )}
    </div>
  );
}
