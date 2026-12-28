"use client";

import { useState, type FormEvent } from "react";
import { CREATIVE_ASSET_STATUS_META } from "@/api/roleModules";
import type { CreativeAssetStatus } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { IconCheck, IconCopy, IconPalette, IconPlus } from "@/komponen/icons";
import { Badge, Button, Card } from "@/komponen/ui";

const STATUS_FILTERS: { key: CreativeAssetStatus | "semua"; label: string }[] = [
  { key: "semua", label: "Semua" },
  { key: "draf", label: "Draf" },
  { key: "menunggu_tinjau", label: "Menunggu tinjau" },
  { key: "siap_pakai", label: "Siap pakai" },
];

export function BrandKitPanel() {
  const {
    activeRole,
    profile,
    brandSwatches,
    creativeAssets,
    addCreativeAsset,
    updateCreativeAssetStatus,
    pushToast,
  } = useAppState();

  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<CreativeAssetStatus | "semua">("semua");
  const [judul, setJudul] = useState("");
  const [format, setFormat] = useState("Feed IG 4:5");
  const [kanal, setKanal] = useState("Instagram");
  const [versi, setVersi] = useState("v1");
  const [catatanRevisi, setCatatanRevisi] = useState("");
  const [errorText, setErrorText] = useState<string | null>(null);

  const canAdd = activeRole === "kreatif" || activeRole === "owner";
  const isOwner = activeRole === "owner";

  const gayaBahasa =
    profile.bagian.find((b) => b.kunci === "gaya_bahasa")?.nilai ?? "Belum diisi";
  const manfaatKlaim =
    profile.bagian.find((b) => b.kunci === "manfaat_boleh_diklaim")?.nilai ?? "Belum diisi";
  const kataTerlarang =
    profile.bagian.find((b) => b.kunci === "kata_terlarang")?.nilai ?? "Belum diisi";

  const visibleAssets =
    statusFilter === "semua"
      ? creativeAssets
      : creativeAssets.filter((item) => item.status === statusFilter);

  function handleCopyHex(hex: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(hex);
    }
    setCopiedHex(hex);
    pushToast(`Kode warna ${hex} disalin.`);
    setTimeout(() => setCopiedHex(null), 1600);
  }

  function handleAddAsset(event: FormEvent) {
    event.preventDefault();
    const res = addCreativeAsset({ judul, format, kanal, versi, catatanRevisi });
    if (!res.ok) {
      setErrorText(res.error ?? "Gagal menambah aset kreatif.");
      return;
    }
    setErrorText(null);
    setJudul("");
    setCatatanRevisi("");
  }

  function handleStatus(id: string, next: CreativeAssetStatus) {
    const res = updateCreativeAssetStatus(id, next);
    setErrorText(res.ok ? null : (res.error ?? "Status aset gagal diperbarui."));
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-5 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <div className="mb-3 flex items-center gap-2 border-b border-[var(--fk-border-default)] pb-3">
            <IconPalette className="h-4 w-4 text-[var(--fk-text-secondary)]" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
                Palet Warna Merek (Brand Kit)
              </h2>
              <p className="text-xs text-[var(--fk-text-secondary)]">
                Klik kode warna untuk menyalin HEX ke Canva atau Figma.
              </p>
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {brandSwatches.map((swatch) => {
              const isCopied = copiedHex === swatch.hex;
              return (
                <button
                  key={swatch.hex}
                  type="button"
                  onClick={() => handleCopyHex(swatch.hex)}
                  className="fk-interactive flex items-center gap-3 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-2.5 text-left hover:border-[var(--fk-border-strong)] hover:bg-[var(--fk-bg-card)]"
                >
                  <span
                    aria-hidden="true"
                    className="h-10 w-10 shrink-0 rounded-[6px] border border-black/10"
                    style={{ backgroundColor: swatch.hex }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-[var(--fk-text-primary)]">
                      {swatch.nama}
                    </span>
                    <span className="font-numeric inline-flex items-center gap-1 text-xs text-[var(--fk-text-secondary)]">
                      {swatch.hex}
                      {isCopied ? (
                        <IconCheck className="h-3 w-3 text-[var(--fk-green-text)]" />
                      ) : (
                        <IconCopy className="h-3 w-3" />
                      )}
                    </span>
                    <span className="block truncate text-[11px] text-[var(--fk-text-secondary)]">
                      {swatch.pakaiUntuk}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </Card>

        <Card flat>
          <h2 className="border-b border-[var(--fk-border-default)] pb-3 text-sm font-semibold text-[var(--fk-text-primary)]">
            Panduan Suara &amp; Batas Klaim
          </h2>
          <dl className="mt-3 space-y-3 text-[13px]">
            <div>
              <dt className="text-xs font-medium text-[var(--fk-text-secondary)]">
                Gaya bahasa
              </dt>
              <dd className="mt-0.5 text-[var(--fk-text-primary)]">{gayaBahasa}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[var(--fk-text-secondary)]">
                Manfaat yang boleh diklaim
              </dt>
              <dd className="mt-0.5 text-[var(--fk-text-primary)]">{manfaatKlaim}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[var(--fk-red-700)]">
                Kata / klaim terlarang
              </dt>
              <dd className="mt-0.5 text-[var(--fk-text-primary)]">{kataTerlarang}</dd>
            </div>
          </dl>
        </Card>
      </div>

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--fk-border-default)] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--fk-text-primary)]">
              Pustaka Aset Kreatif (DAM ringan)
            </h2>
            <p className="text-xs text-[var(--fk-text-secondary)]">
              Lacak versi desain, deck B2B, atau poster promo dari draf hingga disetujui Owner.
            </p>
          </div>
          <div
            role="group"
            aria-label="Saring status aset kreatif"
            className="inline-flex flex-wrap rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)] p-0.5"
          >
            {STATUS_FILTERS.map((item) => {
              const active = statusFilter === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatusFilter(item.key)}
                  className={`fk-interactive min-h-[30px] whitespace-nowrap rounded-[6px] px-2.5 text-xs font-medium ${
                    active
                      ? "bg-[var(--fk-bg-card)] text-[var(--fk-text-primary)]"
                      : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {errorText ? (
          <div
            role="alert"
            className="mb-4 rounded-[8px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] px-3 py-2 text-xs text-[var(--fk-red-700)]"
          >
            {errorText}
          </div>
        ) : null}

        <div className="divide-y divide-[var(--fk-border-default)] rounded-[8px] border border-[var(--fk-border-default)]">
          {visibleAssets.length === 0 ? (
            <p className="p-4 text-xs text-[var(--fk-text-secondary)]">
              Tidak ada aset pada status ini.
            </p>
          ) : (
            visibleAssets.map((asset) => {
              const meta = CREATIVE_ASSET_STATUS_META[asset.status];
              return (
                <div
                  key={asset.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[13px] font-semibold text-[var(--fk-text-primary)]">
                        {asset.judul}
                      </p>
                      <span className="font-numeric rounded-[5px] bg-[var(--fk-bg-subtle)] px-1.5 py-0.5 text-[11px] text-[var(--fk-text-secondary)]">
                        {asset.versi}
                      </span>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-[var(--fk-text-secondary)]">
                      {asset.format} · {asset.kanal} · {asset.catatanRevisi}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {asset.status === "draf" && canAdd ? (
                      <Button
                        variant="secondary"
                        className="min-h-[32px] px-2.5 text-xs sm:min-h-[30px]"
                        onClick={() => handleStatus(asset.id, "menunggu_tinjau")}
                      >
                        Ajukan tinjau
                      </Button>
                    ) : null}
                    {asset.status === "menunggu_tinjau" && isOwner ? (
                      <>
                        <Button
                          variant="primary"
                          className="min-h-[32px] px-2.5 text-xs sm:min-h-[30px]"
                          onClick={() => handleStatus(asset.id, "siap_pakai")}
                        >
                          Setujui siap pakai
                        </Button>
                        <Button
                          variant="secondary"
                          className="min-h-[32px] px-2.5 text-xs sm:min-h-[30px]"
                          onClick={() => handleStatus(asset.id, "draf")}
                        >
                          Minta revisi
                        </Button>
                      </>
                    ) : null}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <form
          onSubmit={handleAddAsset}
          className="mt-4 grid gap-2.5 border-t border-[var(--fk-border-default)] pt-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div className="sm:col-span-2 lg:col-span-2">
            <label htmlFor="cr-title" className="sr-only">
              Judul aset baru
            </label>
            <input
              id="cr-title"
              type="text"
              value={judul}
              disabled={!canAdd}
              onChange={(event) => setJudul(event.target.value)}
              placeholder="Contoh: Poster Flash Sale 10%"
              className="min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px] disabled:bg-[var(--fk-bg-secondary)]"
            />
          </div>
          <div>
            <label htmlFor="cr-format" className="sr-only">
              Format aset
            </label>
            <input
              id="cr-format"
              type="text"
              value={format}
              disabled={!canAdd}
              onChange={(event) => setFormat(event.target.value)}
              placeholder="Feed IG 4:5"
              className="min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px] disabled:bg-[var(--fk-bg-secondary)]"
            />
          </div>
          <div>
            <label htmlFor="cr-channel" className="sr-only">
              Kanal
            </label>
            <input
              id="cr-channel"
              type="text"
              value={kanal}
              disabled={!canAdd}
              onChange={(event) => setKanal(event.target.value)}
              placeholder="Instagram"
              className="min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px] disabled:bg-[var(--fk-bg-secondary)]"
            />
          </div>
          <div>
            <label htmlFor="cr-version" className="sr-only">
              Versi
            </label>
            <input
              id="cr-version"
              type="text"
              value={versi}
              disabled={!canAdd}
              onChange={(event) => setVersi(event.target.value)}
              placeholder="v1"
              className="font-numeric min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px] disabled:bg-[var(--fk-bg-secondary)]"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-2">
            <label htmlFor="cr-note" className="sr-only">
              Catatan arahan kreatif
            </label>
            <input
              id="cr-note"
              type="text"
              value={catatanRevisi}
              disabled={!canAdd}
              onChange={(event) => setCatatanRevisi(event.target.value)}
              placeholder="Catatan arahan / link referensi (opsional)"
              className="min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-xs text-[var(--fk-text-primary)] disabled:opacity-70"
            />
          </div>
          <div className="flex justify-end sm:col-span-2 lg:col-span-1">
            <Button type="submit" variant="primary" disabled={!canAdd} className="w-full">
              <IconPlus className="h-3.5 w-3.5" />
              Tambah aset
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
