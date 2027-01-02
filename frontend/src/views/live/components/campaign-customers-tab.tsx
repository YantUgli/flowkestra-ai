import { useState } from "react";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/live/forms.ts";
import { SEGMENTS } from "@/live/labels.ts";
import { liveClient } from "@/live/session.ts";
import type { LiveRole } from "@/live/types.ts";
import { useAction } from "@/live/use-action.ts";
import { useLiveResource } from "@/live/use-live.ts";
import { ActionError, AssetCard, CsvImport, RoleNotice } from "./campaign-shared.tsx";
import { LiveErrorState, LiveLoadingBlock, StreamStepsPanel } from "./live-page-shell.tsx";

const MAX_PER_REQUEST = 5;

function CustomerWorkspace({ campaignId, hasActiveBrief }: { campaignId: string; hasActiveBrief: boolean }) {
  const customers = useLiveResource(() => liveClient().listCustomers(), [campaignId]);
  const assets = useLiveResource(() => liveClient().listAssets(campaignId), [campaignId]);
  const [selected, setSelected] = useState<string[]>([]);
  const { busy, error, steps, run } = useAction();

  const toggle = (id: string) =>
    setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));

  const create = async () => {
    const ok = await run("pesan", (onEvent, signal) =>
      liveClient().createSalesMessages(campaignId, selected, onEvent, signal),
    );
    if (!ok) return;
    setSelected([]);
    assets.reload();
  };

  return (
    <div className="space-y-6">
      <CsvImport
        title="Impor riwayat order"
        columns="nomor, tanggal, nama, no_hp, boleh_dihubungi, produk, jumlah, total, kode_promo, dikomplain"
        onImport={(csv) => liveClient().importOrders(csv)}
        onDone={customers.reload}
      />
      {customers.error ? (
        <LiveErrorState message={getErrorMessage(customers.error)} onRetry={customers.reload} />
      ) : !customers.data ? (
        <LiveLoadingBlock />
      ) : customers.data.length === 0 ? (
        <RoleNotice>Belum ada pelanggan. Impor riwayat order dulu.</RoleNotice>
      ) : (
        <>
          {SEGMENTS.map((segment) => {
            const members = customers.data!.filter((customer) => customer.segmen === segment.key);
            if (members.length === 0) return null;
            return (
              <section key={segment.key} className="space-y-2">
                <h2 className="font-medium">
                  {segment.label} <span className="text-muted-foreground">({members.length})</span>
                </h2>
                <ul className="divide-y rounded-xl border bg-card">
                  {members.map((customer) => {
                    const allowed = segment.canMessage && customer.boleh_dihubungi;
                    const checked = selected.includes(customer.id);
                    return (
                      <li key={customer.id} className="p-3 text-sm">
                        <label className="flex items-start gap-3">
                          {segment.canMessage && (
                            <Checkbox
                              checked={checked}
                              disabled={
                                !allowed || !hasActiveBrief || busy !== null || (!checked && selected.length >= MAX_PER_REQUEST)
                              }
                              onCheckedChange={() => toggle(customer.id)}
                            />
                          )}
                          <span className="min-w-0">
                            <span className="font-medium">{customer.nama}</span>
                            <span className="block text-muted-foreground">
                              {customer.boleh_dihubungi ? customer.alasan : "Tidak mengizinkan dihubungi"}
                            </span>
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" disabled={selected.length === 0 || busy !== null} onClick={() => void create()}>
              {busy && <Spinner />} Buat pesan dengan AI ({selected.length})
            </Button>
            <span className="text-xs text-muted-foreground">
              {hasActiveBrief ? `Paling banyak ${MAX_PER_REQUEST} pelanggan sekali jalan.` : "Pesan dibuat setelah brief disetujui."}
            </span>
          </div>
        </>
      )}
      <StreamStepsPanel title="AI menulis pesan" steps={steps} running={busy !== null} />
      <ActionError message={error} />
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Pesan WhatsApp</h2>
        {assets.error ? (
          <LiveErrorState message={getErrorMessage(assets.error)} onRetry={assets.reload} />
        ) : !assets.data ? (
          <LiveLoadingBlock rows={1} />
        ) : assets.data.length === 0 ? (
          <RoleNotice>Belum ada pesan. Pesan selalu dikirim sendiri oleh Sales, bukan oleh AI.</RoleNotice>
        ) : (
          assets.data.map((asset) => (
            <AssetCard key={`${asset.id}:${asset.isi}:${asset.status}`} asset={asset} onChanged={assets.reload} />
          ))
        )}
      </section>
    </div>
  );
}

export function CampaignCustomersTab(props: { campaignId: string; role: LiveRole; hasActiveBrief: boolean }) {
  if (props.role !== "sales") {
    return <RoleNotice>Data pelanggan dan pesan WhatsApp hanya dibuka oleh Sales. Statusnya terlihat di Peta campaign.</RoleNotice>;
  }
  return <CustomerWorkspace campaignId={props.campaignId} hasActiveBrief={props.hasActiveBrief} />;
}
