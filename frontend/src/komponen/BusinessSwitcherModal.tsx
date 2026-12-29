"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { BUSINESS_MODEL_META } from "@/api/roleModules";
import type { BusinessModel } from "@/api/types";
import { useAppState } from "./AppContext";
import { IconClose, IconPlus, IconTrash } from "./icons";
import { Button } from "./ui";

interface ExtraProductDraft {
  nama: string;
  hargaNormal: string;
  batasDiskon: string;
}

export function BusinessSwitcherModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { createBusiness } = useAppState();
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [nama, setNama] = useState("");
  const [industri, setIndustri] = useState("");
  const [produkUtama, setProdukUtama] = useState("");
  const [modelBisnis, setModelBisnis] = useState<BusinessModel>("umkm");
  const [hargaNormal, setHargaNormal] = useState("100000");
  const [batasDiskon, setBatasDiskon] = useState("15");
  const [extraProducts, setExtraProducts] = useState<ExtraProductDraft[]>([]);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsedPrice = Number(hargaNormal.replace(/[^\d]/g, "")) || 100000;
    const parsedCap = Math.min(100, Math.max(0, Number(batasDiskon.replace(/[^\d]/g, "")) || 15));
    const parsedExtras = extraProducts
      .map((p) => ({
        nama: p.nama.trim(),
        hargaNormal: Number(p.hargaNormal.replace(/[^\d]/g, "")) || 0,
        batasDiskonPersen: Math.min(100, Math.max(0, Number(p.batasDiskon.replace(/[^\d]/g, "")) || 0)),
      }))
      .filter((p) => p.nama.length > 0 && p.hargaNormal > 0);

    const res = createBusiness({
      nama,
      industri,
      produkUtama,
      modelBisnis,
      hargaNormalRupiah: parsedPrice,
      batasDiskonPersen: parsedCap,
      extraProducts: parsedExtras,
    });
    if (!res.ok) {
      setErrorText(res.error ?? "Gagal membuat perusahaan baru.");
      return;
    }
    setErrorText(null);
    setNama("");
    setIndustri("");
    setProdukUtama("");
    setExtraProducts([]);
    onClose();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="add-biz-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
      className="m-auto w-[min(560px,94dvw)] rounded-[14px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-0 text-[var(--fk-text-primary)] shadow-[var(--fk-shadow-float)] backdrop:bg-[var(--fk-backdrop)]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--fk-border-default)] px-5 py-4">
        <div>
          <h2 id="add-biz-title" className="text-lg font-bold">
            Tambah perusahaan baru
          </h2>
          <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
            Profil bisnis baru mulai berstatus draf dan brief perdana dibuat kosong tanpa angka karangan.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup dialog tambah perusahaan"
          className="fk-hit-slop inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-[var(--fk-text-secondary)] hover:bg-[var(--fk-bg-subtle)] hover:text-[var(--fk-text-primary)]"
        >
          <IconClose className="h-4 w-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="max-h-[78svh] space-y-4 overflow-y-auto px-5 py-5">
        {errorText ? (
          <div
            role="alert"
            className="rounded-[10px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] px-3 py-2 text-sm text-[var(--fk-red-700)]"
          >
            {errorText}
          </div>
        ) : null}

        <div>
          <label htmlFor="biz-name" className="block text-sm font-semibold">
            Nama perusahaan
          </label>
          <input
            id="biz-name"
            type="text"
            value={nama}
            onChange={(event) => setNama(event.target.value)}
            placeholder="Contoh: Teh Melati Segar"
            className="mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)] focus:bg-[var(--fk-bg-card)]"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="biz-industry" className="block text-sm font-semibold">
              Bidang usaha
            </label>
            <input
              id="biz-industry"
              type="text"
              value={industri}
              onChange={(event) => setIndustri(event.target.value)}
              placeholder="Contoh: Minuman kemasan"
              className="mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)] focus:bg-[var(--fk-bg-card)]"
            />
          </div>

          <div>
            <label htmlFor="biz-product" className="block text-sm font-semibold">
              Produk utama
            </label>
            <input
              id="biz-product"
              type="text"
              value={produkUtama}
              onChange={(event) => setProdukUtama(event.target.value)}
              placeholder="Contoh: Teh Botol 350 ml"
              className="mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)] focus:bg-[var(--fk-bg-card)]"
            />
          </div>
        </div>

        <div>
          <span className="block text-sm font-semibold">Model bisnis</span>
          <div className="mt-1.5 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Pilih model bisnis">
            {(["b2c", "umkm", "b2b"] as const).map((model) => {
              const active = modelBisnis === model;
              return (
                <button
                  key={model}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setModelBisnis(model)}
                  className={`fk-interactive min-h-[40px] rounded-[8px] border px-2 text-xs font-semibold ${
                    active
                      ? "border-[var(--fk-blue-600)] bg-[var(--fk-blue-50)] text-[var(--fk-blue-700)]"
                      : "border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
                  }`}
                >
                  {BUSINESS_MODEL_META[model].singkat}
                </button>
              );
            })}
          </div>
          <p className="mt-1 text-xs text-[var(--fk-text-secondary)]">
            {BUSINESS_MODEL_META[modelBisnis].fokusUtama}
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="biz-price" className="block text-sm font-semibold">
              Harga normal produk utama (Rp)
            </label>
            <input
              id="biz-price"
              type="number"
              min={1000}
              step={1}
              value={hargaNormal}
              onChange={(event) => setHargaNormal(event.target.value)}
              className="font-numeric mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)] focus:bg-[var(--fk-bg-card)]"
            />
          </div>

          <div>
            <label htmlFor="biz-cap" className="block text-sm font-semibold">
              Baseline batas diskon (%)
            </label>
            <input
              id="biz-cap"
              type="number"
              min={0}
              max={100}
              step={1}
              value={batasDiskon}
              onChange={(event) => setBatasDiskon(event.target.value)}
              className="font-numeric mt-1.5 min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-sm text-[var(--fk-text-primary)] focus:bg-[var(--fk-bg-card)]"
            />
          </div>
        </div>

        <div className="space-y-2 border-t border-[var(--fk-border-default)] pt-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--fk-text-secondary)]">
              Produk tambahan (opsional)
            </span>
            <Button
              type="button"
              variant="secondary"
              className="min-h-[32px] gap-1 px-2.5 text-xs sm:min-h-[30px]"
              onClick={() =>
                setExtraProducts((prev) => [
                  ...prev,
                  { nama: "", hargaNormal: "50000", batasDiskon: "10" },
                ])
              }
            >
              <IconPlus className="h-3.5 w-3.5" />
              Tambah produk
            </Button>
          </div>
          {extraProducts.map((item, idx) => (
            <div key={idx} className="grid grid-cols-[1fr_110px_76px_36px] items-center gap-2">
              <input
                type="text"
                aria-label={`Nama produk tambahan ${idx + 1}`}
                value={item.nama}
                onChange={(e) =>
                  setExtraProducts((prev) =>
                    prev.map((row, r) => (r === idx ? { ...row, nama: e.target.value } : row)),
                  )
                }
                placeholder="Nama produk"
                className="min-h-[36px] rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-2.5 text-xs"
              />
              <input
                type="number"
                min={1000}
                aria-label={`Harga produk tambahan ${idx + 1}`}
                value={item.hargaNormal}
                onChange={(e) =>
                  setExtraProducts((prev) =>
                    prev.map((row, r) =>
                      r === idx ? { ...row, hargaNormal: e.target.value } : row,
                    ),
                  )
                }
                placeholder="Harga Rp"
                className="font-numeric min-h-[36px] rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-2 text-xs"
              />
              <input
                type="number"
                min={0}
                max={100}
                aria-label={`Batas diskon produk tambahan ${idx + 1}`}
                value={item.batasDiskon}
                onChange={(e) =>
                  setExtraProducts((prev) =>
                    prev.map((row, r) =>
                      r === idx ? { ...row, batasDiskon: e.target.value } : row,
                    ),
                  )
                }
                placeholder="%"
                className="font-numeric min-h-[36px] rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-2 text-xs"
              />
              <button
                type="button"
                aria-label={`Hapus produk tambahan ${idx + 1}`}
                onClick={() =>
                  setExtraProducts((prev) => prev.filter((_, r) => r !== idx))
                }
                className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] text-[var(--fk-text-secondary)] hover:bg-[var(--fk-red-50)] hover:text-[var(--fk-red-700)]"
              >
                <IconTrash className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--fk-border-default)] pt-4">
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" variant="primary">
            Buat &amp; pindah ke bisnis ini
          </Button>
        </div>
      </form>
    </dialog>
  );
}
