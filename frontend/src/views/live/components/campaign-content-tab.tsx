import { useId, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/live/forms.ts";
import { liveClient } from "@/live/session.ts";
import type { LiveRole } from "@/live/types.ts";
import { useAction } from "@/live/use-action.ts";
import { useLiveResource } from "@/live/use-live.ts";
import { ActionError, AssetCard, RoleNotice } from "./campaign-shared.tsx";
import { LiveErrorState, LiveLoadingBlock, StreamStepsPanel } from "./live-page-shell.tsx";

function CaptionSection({ campaignId }: { campaignId: string }) {
  const assets = useLiveResource(() => liveClient().listAssets(campaignId), [campaignId]);
  const { busy, error, steps, run } = useAction();

  const create = async () => {
    if (await run("caption", (onEvent, signal) => liveClient().createCaption(campaignId, onEvent, signal))) assets.reload();
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Caption</h2>
        <Button type="button" disabled={busy !== null} onClick={() => void create()}>
          {busy && <Spinner />} Buat caption dengan AI
        </Button>
      </div>
      <StreamStepsPanel title="AI menulis caption" steps={steps} running={busy !== null} />
      <ActionError message={error} />
      {assets.error ? (
        <LiveErrorState message={getErrorMessage(assets.error)} onRetry={assets.reload} />
      ) : !assets.data ? (
        <LiveLoadingBlock rows={2} />
      ) : assets.data.length === 0 ? (
        <RoleNotice>Belum ada caption. Draf dari AI memakai penawaran di brief dan gaya bahasa di profil.</RoleNotice>
      ) : (
        assets.data.map((asset) => (
          <AssetCard key={`${asset.id}:${asset.isi}:${asset.status}`} asset={asset} onChanged={assets.reload} />
        ))
      )}
    </section>
  );
}

function LinkSection({ campaignId, role }: { campaignId: string; role: LiveRole }) {
  const channelId = useId();
  const targetId = useId();
  const [channel, setChannel] = useState("");
  const [target, setTarget] = useState<"whatsapp" | "halaman">("whatsapp");
  const links = useLiveResource(() => liveClient().listLinks(campaignId), [campaignId, role]);
  const { busy, error, run } = useAction();

  const create = async () => {
    const ok = await run("tautan", async () => {
      await liveClient().createLink(campaignId, channel.trim(), target);
    });
    if (!ok) return;
    setChannel("");
    links.reload();
  };

  const copy = async (url: string) => {
    if (await run("salin", () => navigator.clipboard.writeText(url))) toast.success("Tautan disalin");
  };

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Tautan campaign</h2>
        <p className="text-sm text-muted-foreground">Setiap klik dicatat sebelum pengunjung sampai ke tujuan.</p>
      </div>
      {role === "marketing" && (
        <form
          className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4"
          onSubmit={(event) => {
            event.preventDefault();
            void create();
          }}
        >
          <div className="min-w-40 flex-1 space-y-1.5">
            <Label htmlFor={channelId}>Kanal</Label>
            <Input id={channelId} value={channel} maxLength={50} placeholder="Instagram" onChange={(e) => setChannel(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={targetId}>Tujuan</Label>
            <select
              id={targetId}
              value={target}
              onChange={(event) => setTarget(event.target.value as "whatsapp" | "halaman")}
              className="h-9 rounded-md border bg-background px-3 text-sm"
            >
              <option value="whatsapp">WhatsApp</option>
              <option value="halaman">Halaman web</option>
            </select>
          </div>
          <Button type="submit" disabled={channel.trim() === "" || busy !== null}>
            {busy === "tautan" && <Spinner />} Buat tautan
          </Button>
        </form>
      )}
      <ActionError message={error} />
      {links.error ? (
        <LiveErrorState message={getErrorMessage(links.error)} onRetry={links.reload} />
      ) : !links.data ? (
        <LiveLoadingBlock rows={1} />
      ) : links.data.length === 0 ? (
        <RoleNotice>Belum ada tautan.</RoleNotice>
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {links.data.map((link) => {
            const url = liveClient().publicLink(link.kode);
            return (
              <li key={link.id} className="flex flex-wrap items-center gap-3 p-4 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{link.kanal}</p>
                  <p className="break-all text-muted-foreground">{url}</p>
                </div>
                <span className="tabular-nums">{link.kunjungan} klik</span>
                <Button type="button" variant="outline" size="sm" onClick={() => void copy(url)}>
                  Salin
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function CampaignContentTab({
  campaignId,
  role,
  hasActiveBrief,
}: {
  campaignId: string;
  role: LiveRole;
  hasActiveBrief: boolean;
}) {
  if (!hasActiveBrief) return <RoleNotice>Caption dan tautan dibuat setelah Owner menyetujui brief.</RoleNotice>;
  return (
    <div className="space-y-8">
      {role === "marketing" ? (
        <CaptionSection campaignId={campaignId} />
      ) : (
        <RoleNotice>Isi caption dikerjakan dan disetujui oleh Marketing. Statusnya terlihat di Peta campaign.</RoleNotice>
      )}
      <LinkSection campaignId={campaignId} role={role} />
    </div>
  );
}
