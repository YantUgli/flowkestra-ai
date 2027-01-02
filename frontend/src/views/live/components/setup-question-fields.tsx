import { useId, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import type { ProductFormRow } from "@/live/forms.ts";
import {
  BANNED_SUGGESTIONS,
  DISCOUNT_OPTIONS,
  matchTone,
  TONE_OPTIONS,
  type SetupDraft,
} from "@/live/setup.ts";
import {
  SetupChoiceChip,
  SetupFieldError,
  SetupSourceNote,
} from "./setup-shared.tsx";

export function BusinessFields({
  draft,
  sources,
  errors,
  disabled,
  onNameChange,
  onProductChange,
  onAddProduct,
  onRemoveProduct,
}: {
  draft: SetupDraft;
  sources: Record<string, string>;
  errors: Record<string, string>;
  disabled: boolean;
  onNameChange: (value: string) => void;
  onProductChange: (
    index: number,
    key: keyof ProductFormRow,
    value: string,
  ) => void;
  onAddProduct: () => void;
  onRemoveProduct: (index: number) => void;
}) {
  const nameId = useId();
  const baseId = useId();

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <Label htmlFor={nameId}>Nama usaha</Label>
        <SetupSourceNote sources={sources} field="nama" />
        <Input
          id={nameId}
          value={draft.nama}
          onChange={(event) => onNameChange(event.target.value)}
          disabled={disabled}
          aria-invalid={errors.nama !== undefined}
          className="h-11 bg-background"
        />
        <SetupFieldError message={errors.nama} />
      </div>

      <fieldset className="space-y-3" aria-invalid={errors.produk !== undefined}>
        <legend className="text-sm font-medium leading-none">Produk</legend>
        <SetupSourceNote sources={sources} field="produk" />

        <div className="space-y-3">
          {draft.produk.map((row, index) => {
            const productNameId = `${baseId}-produk-nama-${index}`;
            const productPriceId = `${baseId}-produk-harga-${index}`;
            return (
              <div
                key={index}
                className="space-y-3 rounded-lg border bg-card p-3.5"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_11rem]">
                  <div className="min-w-0 space-y-1.5">
                    <Label htmlFor={productNameId}>Nama produk</Label>
                    <Input
                      id={productNameId}
                      value={row.nama}
                      onChange={(event) =>
                        onProductChange(index, "nama", event.target.value)
                      }
                      disabled={disabled}
                      aria-invalid={errors.produk !== undefined}
                      className="h-11 bg-background"
                    />
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <Label htmlFor={productPriceId}>Harga normal (Rp)</Label>
                    <Input
                      id={productPriceId}
                      inputMode="numeric"
                      value={row.harga_normal}
                      onChange={(event) =>
                        onProductChange(index, "harga_normal", event.target.value)
                      }
                      placeholder="Boleh dikosongkan"
                      disabled={disabled}
                      aria-invalid={errors.produk !== undefined}
                      className="h-11 bg-background"
                    />
                  </div>
                </div>
                {draft.produk.length > 1 && (
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={disabled}
                      aria-label={`Hapus produk ${index + 1}`}
                      onClick={() => onRemoveProduct(index)}
                      className="min-h-11 cursor-pointer text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-4" />
                      Hapus
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <Button
          type="button"
          variant="outline"
          disabled={disabled || draft.produk.length >= 20}
          onClick={onAddProduct}
          className="min-h-11 cursor-pointer"
        >
          <Plus className="size-4" />
          Tambah produk
        </Button>

        <SetupFieldError message={errors.produk} />
      </fieldset>
    </div>
  );
}

export function BuyerFields({
  draft,
  savedTone,
  sources,
  errors,
  disabled,
  onBuyerChange,
  onToneChange,
}: {
  draft: SetupDraft;
  savedTone: string | null;
  sources: Record<string, string>;
  errors: Record<string, string>;
  disabled: boolean;
  onBuyerChange: (value: string) => void;
  onToneChange: (value: string) => void;
}) {
  const buyerId = useId();
  const radioName = useId();
  const trimmedSavedTone = savedTone?.trim() ?? "";
  const hasCustomSavedTone =
    trimmedSavedTone !== "" && matchTone(trimmedSavedTone) === null;
  const matchedDraftTone = matchTone(draft.gaya_bahasa);
  const customSelected =
    hasCustomSavedTone && draft.gaya_bahasa.trim() === trimmedSavedTone;

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <Label htmlFor={buyerId}>Pembeli utama</Label>
        <SetupSourceNote sources={sources} field="pembeli_utama" />
        <Textarea
          id={buyerId}
          value={draft.pembeli_utama}
          onChange={(event) => onBuyerChange(event.target.value)}
          placeholder="Contoh: Ibu muda yang mencari camilan sehat untuk anak"
          disabled={disabled}
          aria-invalid={errors.pembeli_utama !== undefined}
          className="min-h-24 bg-background"
        />
        <SetupFieldError message={errors.pembeli_utama} />
      </div>

      <fieldset
        className="space-y-2.5"
        aria-invalid={errors.gaya_bahasa !== undefined}
      >
        <legend className="text-sm font-medium leading-none">
          Cara menyapa pembeli
        </legend>
        <SetupSourceNote sources={sources} field="gaya_bahasa" />

        <div className="space-y-2">
          {TONE_OPTIONS.map((option) => (
            <SetupChoiceChip
              key={option.key}
              type="radio"
              name={radioName}
              value={option.key}
              checked={matchedDraftTone === option.key}
              disabled={disabled}
              invalid={errors.gaya_bahasa !== undefined}
              onChange={() => onToneChange(option.text)}
              label={option.label}
              description={option.text}
            />
          ))}
          {hasCustomSavedTone && (
            <SetupChoiceChip
              type="radio"
              name={radioName}
              value="custom"
              checked={customSelected}
              disabled={disabled}
              invalid={errors.gaya_bahasa !== undefined}
              onChange={() => onToneChange(trimmedSavedTone)}
              label="Seperti di halaman web"
              description={trimmedSavedTone}
            />
          )}
        </div>

        <SetupFieldError message={errors.gaya_bahasa} />
      </fieldset>
    </div>
  );
}

export function DiscountFields({
  draft,
  sources,
  errors,
  disabled,
  onDiscountChange,
}: {
  draft: SetupDraft;
  sources: Record<string, string>;
  errors: Record<string, string>;
  disabled: boolean;
  onDiscountChange: (value: string) => void;
}) {
  const radioName = useId();
  const customInputId = useId();
  const isInitialCustom =
    draft.batas_diskon_persen.trim() !== "" &&
    !DISCOUNT_OPTIONS.some(
      (option) => String(option) === draft.batas_diskon_persen.trim(),
    );
  const [customOpen, setCustomOpen] = useState(isInitialCustom);
  const matchedOption = customOpen
    ? null
    : DISCOUNT_OPTIONS.find(
        (option) => String(option) === draft.batas_diskon_persen.trim(),
      ) ?? null;

  return (
    <fieldset
      className="space-y-3"
      aria-invalid={errors.batas_diskon_persen !== undefined}
    >
      <legend className="sr-only">Paling besar boleh memberi diskon berapa?</legend>
      <SetupSourceNote sources={sources} field="batas_diskon_persen" />

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {DISCOUNT_OPTIONS.map((option) => (
          <SetupChoiceChip
            key={option}
            type="radio"
            name={radioName}
            value={String(option)}
            checked={!customOpen && matchedOption === option}
            disabled={disabled}
            invalid={errors.batas_diskon_persen !== undefined}
            onChange={() => {
              setCustomOpen(false);
              onDiscountChange(String(option));
            }}
            label={option === 0 ? "Tidak pernah diskon" : `${option}%`}
          />
        ))}
        <SetupChoiceChip
          type="radio"
          name={radioName}
          value="custom"
          checked={customOpen}
          disabled={disabled}
          invalid={errors.batas_diskon_persen !== undefined}
          onChange={() => {
            if (!customOpen) {
              setCustomOpen(true);
              if (matchedOption !== null) {
                onDiscountChange("");
              }
            }
          }}
          label="Isi sendiri"
        />
      </div>

      {customOpen && (
        <div className="space-y-1.5 pt-1">
          <Label htmlFor={customInputId}>Batas diskon (%)</Label>
          <Input
            id={customInputId}
            inputMode="numeric"
            value={draft.batas_diskon_persen}
            onChange={(event) => onDiscountChange(event.target.value)}
            placeholder="0 - 100"
            disabled={disabled}
            aria-invalid={errors.batas_diskon_persen !== undefined}
            className="h-11 max-w-44 bg-background"
          />
        </div>
      )}

      <SetupFieldError message={errors.batas_diskon_persen} />
    </fieldset>
  );
}

export function WhatsAppFields({
  value,
  sources,
  errors,
  disabled,
  onChange,
}: {
  value: string;
  sources: Record<string, string>;
  errors: Record<string, string>;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const inputId = useId();

  return (
    <div className="space-y-1.5">
      <Label htmlFor={inputId}>Nomor WhatsApp</Label>
      <SetupSourceNote sources={sources} field="no_wa" />
      <Input
        id={inputId}
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="0812 3456 7890"
        disabled={disabled}
        aria-invalid={errors.no_wa !== undefined}
        className="h-11 bg-background"
      />
      <SetupFieldError message={errors.no_wa} />
    </div>
  );
}

export function PromisesFields({
  draft,
  sources,
  errors,
  disabled,
  onBenefitsChange,
  onBenefitsNoneToggle,
  onToggleSuggestion,
  onOtherBannedChange,
  onBannedNoneToggle,
}: {
  draft: SetupDraft;
  sources: Record<string, string>;
  errors: Record<string, string>;
  disabled: boolean;
  onBenefitsChange: (value: string) => void;
  onBenefitsNoneToggle: () => void;
  onToggleSuggestion: (suggestion: string) => void;
  onOtherBannedChange: (value: string) => void;
  onBannedNoneToggle: () => void;
}) {
  const benefitsId = useId();
  const otherBannedId = useId();

  return (
    <div className="space-y-7">
      <fieldset
        className="space-y-3"
        aria-invalid={errors.manfaat_boleh_diklaim !== undefined}
      >
        <div className="space-y-1">
          <Label htmlFor={benefitsId}>Boleh dijanjikan</Label>
          <SetupSourceNote sources={sources} field="manfaat_boleh_diklaim" />
          <p className="text-xs text-muted-foreground">Satu poin per baris.</p>
        </div>
        <Textarea
          id={benefitsId}
          value={draft.manfaat_boleh_diklaim}
          onChange={(event) => onBenefitsChange(event.target.value)}
          placeholder="Contoh: Melembapkan kulit"
          disabled={disabled || draft.manfaat_tidak_ada}
          aria-invalid={errors.manfaat_boleh_diklaim !== undefined}
          className="min-h-24 bg-background"
        />
        <SetupChoiceChip
          type="checkbox"
          checked={draft.manfaat_tidak_ada}
          disabled={disabled}
          onChange={onBenefitsNoneToggle}
          label="Tidak ada"
          className="w-fit"
        />
        <SetupFieldError message={errors.manfaat_boleh_diklaim} />
      </fieldset>

      <fieldset
        className="space-y-3"
        aria-invalid={errors.kata_terlarang !== undefined}
      >
        <legend className="text-sm font-medium leading-none">
          Jangan pernah ditulis
        </legend>
        <SetupSourceNote sources={sources} field="kata_terlarang" />

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {BANNED_SUGGESTIONS.map((suggestion) => (
            <SetupChoiceChip
              key={suggestion}
              type="checkbox"
              checked={draft.kata_saran.includes(suggestion)}
              disabled={disabled || draft.kata_tidak_ada}
              onChange={() => onToggleSuggestion(suggestion)}
              label={suggestion}
            />
          ))}
        </div>

        <div className="space-y-1.5 pt-1">
          <Label htmlFor={otherBannedId}>Kata lain</Label>
          <p className="text-xs text-muted-foreground">Satu poin per baris.</p>
          <Textarea
            id={otherBannedId}
            value={draft.kata_lain}
            onChange={(event) => onOtherBannedChange(event.target.value)}
            disabled={disabled || draft.kata_tidak_ada}
            aria-invalid={errors.kata_terlarang !== undefined}
            className="min-h-20 bg-background"
          />
        </div>

        <SetupChoiceChip
          type="checkbox"
          checked={draft.kata_tidak_ada}
          disabled={disabled}
          onChange={onBannedNoneToggle}
          label="Tidak ada"
          className="w-fit"
        />

        <SetupFieldError message={errors.kata_terlarang} />
      </fieldset>
    </div>
  );
}
