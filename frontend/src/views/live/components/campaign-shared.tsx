import { useId, useRef, useState } from "react";
import { AlertCircle, Upload } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { ASSET_STATUS_LABELS } from "@/live/labels.ts";
import { liveClient } from "@/live/session.ts";
import type { AssetResponse, AssetStatus, ImportResponse } from "@/live/types.ts";
import { useAction } from "@/live/use-action.ts";

export function ActionError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <Alert variant="destructive" role="alert">
      <AlertCircle />
      <AlertDescription className="break-words">{message}</AlertDescription>
    </Alert>
  );
}

export function AssetStatusBadge({ status }: { status: AssetStatus | "belum_ada" }) {
  const variant =
    status === "ditahan" ? "destructive" : status === "disetujui" || status === "dipakai" ? "default" : "secondary";
  return <Badge variant={variant}>{ASSET_STATUS_LABELS[status]}</Badge>;
}

/** One caption or sales message: edit, see why it is held, approve, then use. */
export function AssetCard({ asset, onChanged }: { asset: AssetResponse; onChanged: () => void }) {
  const textId = useId();
  const [draft, setDraft] = useState(asset.isi);
  const { busy, error, run } = useAction();
  const editable = asset.status === "lolos" || asset.status === "ditahan" || asset.status === "disetujui";
  const dirty = draft.trim() !== asset.isi.trim();

  const act = async (name: string, work: () => Promise<unknown>) => {
    if (await run(name, async () => void (await work()))) onChanged();
  };

  const openWhatsApp = () => {
    // Opened before the request so the browser does not treat it as an unwanted pop-up
    const tab = window.open("", "_blank");
    void run("wa", async () => {
      try {
        const { url } = await liveClient().getWhatsAppLink(asset.id);
        if (tab) {
          tab.opener = null;
          tab.location.href = url;
        } else {
          window.location.href = url;
        }
      } catch (err) {
        tab?.close();
        throw err;
      }
    });
  };

  return (
    <article className="space-y-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <h3 className="font-medium">{asset.pelanggan ? `Pesan untuk ${asset.pelanggan.nama}` : "Caption"}</h3>
        <AssetStatusBadge status={asset.status} />
        <span className="text-xs text-muted-foreground">
          Diskon {asset.diskon_persen}% · brief versi {asset.brief_versi}
        </span>
      </div>
      {asset.pelanggaran.length > 0 && (
        <ul className="list-disc space-y-1 rounded-lg bg-destructive/10 py-2 pr-3 pl-7 text-sm text-destructive">
          {asset.pelanggaran.map((violation) => (
            <li key={violation.pesan}>{violation.pesan}</li>
          ))}
        </ul>
      )}
      <Label htmlFor={textId} className="sr-only">
        Isi teks
      </Label>
      <Textarea
        id={textId}
        value={draft}
        maxLength={2200}
        readOnly={!editable}
        onChange={(event) => setDraft(event.target.value)}
        className="min-h-28"
      />
      <ActionError message={error} />
      <div className="flex flex-wrap gap-2">
        {editable && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!dirty || draft.trim() === "" || busy !== null}
            onClick={() => void act("simpan", () => liveClient().updateAsset(asset.id, { isi: draft.trim() }))}
          >
            {busy === "simpan" && <Spinner />} Simpan dan periksa lagi
          </Button>
        )}
        {asset.status === "lolos" && (
          <Button
            type="button"
            size="sm"
            disabled={dirty || busy !== null}
            onClick={() => void act("setujui", () => liveClient().approveAsset(asset.id))}
          >
            {busy === "setujui" && <Spinner />} Setujui
          </Button>
        )}
        {asset.status === "disetujui" && asset.jenis === "pesan" && (
          <Button type="button" size="sm" disabled={dirty || busy !== null} onClick={openWhatsApp}>
            Buka WhatsApp
          </Button>
        )}
        {asset.status === "disetujui" && asset.jenis === "caption" && (
          <Button
            type="button"
            size="sm"
            disabled={dirty || busy !== null}
            onClick={() => void run("salin", () => navigator.clipboard.writeText(asset.isi))}
          >
            Salin teks
          </Button>
        )}
        {asset.status === "disetujui" && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={dirty || busy !== null}
            onClick={() => void act("pakai", () => liveClient().markAssetUsed(asset.id))}
          >
            {asset.jenis === "pesan" ? "Tandai terkirim" : "Tandai sudah diunggah"}
          </Button>
        )}
      </div>
    </article>
  );
}

export function CsvImport({
  title,
  columns,
  onImport,
  onDone,
}: {
  title: string;
  columns: string;
  onImport: (csv: Blob) => Promise<ImportResponse>;
  onDone: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<ImportResponse | null>(null);
  const { busy, error, run } = useAction();

  const handleFile = async (file: File) => {
    setResult(null);
    const ok = await run("impor", async () => setResult(await onImport(file)));
    if (inputRef.current) inputRef.current.value = "";
    if (ok) onDone();
  };

  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-medium">{title}</h2>
          <p className="text-xs break-words text-muted-foreground">Berkas CSV dengan kolom: {columns}</p>
        </div>
        <Button type="button" variant="outline" disabled={busy !== null} onClick={() => inputRef.current?.click()}>
          {busy ? <Spinner /> : <Upload />} Pilih berkas CSV
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          aria-label={title}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void handleFile(file);
          }}
        />
      </div>
      <ActionError message={error} />
      {result && (
        <div role="status" className="space-y-1 text-sm">
          <p>
            {result.baru} baris baru, {result.diperbarui} diperbarui, {result.bermasalah.length} bermasalah.
          </p>
          {result.bermasalah.slice(0, 20).map((row) => (
            <p key={row.baris} className="text-xs text-destructive">
              Baris {row.baris}: {row.masalah.join("; ")}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}

export function RoleNotice({ children }: { children: string }) {
  return <p className="rounded-xl border bg-muted/40 p-4 text-sm text-muted-foreground">{children}</p>;
}
