"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { BUSINESS_MODEL_META } from "@/api/roleModules";
import type { BusinessModel } from "@/api/types";
import { useAppState } from "./AppContext";
import { IconClose } from "./icons";
import { Button } from "./ui";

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
    const parsedCap = Number(batasDiskon.replace(/[^\d]/g, "")) || 15;
    const res = createBusiness({
      nama,
      industri,
      produkUtama,
      modelBisnis,
      hargaNormalRupiah: parsedPrice,
      batasDiskonPersen: parsedCap,
    });
    if (!res.ok) {
      setErrorText(res.error ?? "Gagal membuat perusahaan baru.");
      return;
    }
    setErrorText(null);
    setNama("");
    setIndustri("");
    setProdukUtama("");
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
      className="m-auto w-[min(520px,94dvw)] rounded-[14px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-0 text-[var(--fk-text-primary)] shadow-[var(--fk-shadow-float)] backdrop:bg-[var(--fk-backdrop)]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--fk-border-default)] px-5 py-4">
        <div>
          <h2 id="add-biz-title" className="text-lg font-bold">
            Tambah perusahaan baru
          </h2>
          <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
            Setiap bisnis memiliki memori AI, brief, aset, dan evaluasi terpisah.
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

      <form onSubmit={handleSubmit} className="space-y-4 px-5 py-5">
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
              Harga normal (Rp)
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
              Batas diskon perusahaan (%)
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
