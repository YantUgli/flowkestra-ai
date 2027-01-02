import { useState } from "react";
import { Button } from "@/components/ui/button.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { LiveApiError } from "@/live/client.ts";
import {
  getErrorMessage,
  hasChanges,
  type ProductFormRow,
} from "@/live/forms.ts";
import { liveClient } from "@/live/session.ts";
import {
  createSetupDraft,
  SETUP_QUESTIONS,
  setupChanges,
  type SetupDraft,
  type SetupQuestion,
} from "@/live/setup.ts";
import type { ProfileResponse } from "@/live/types.ts";
import { ActionError } from "./campaign-shared.tsx";
import {
  BusinessFields,
  BuyerFields,
  DiscountFields,
  PromisesFields,
  WhatsAppFields,
} from "./setup-question-fields.tsx";
import { SetupHeading, SetupProgress } from "./setup-shared.tsx";

const QUESTION_COPY: Record<SetupQuestion, { title: string; help: string }> = {
  usaha: {
    title: "Apa yang Anda jual?",
    help: "Cukup satu produk dulu. Yang lain bisa ditambah nanti.",
  },
  pembeli: {
    title: "Siapa yang paling sering membeli?",
    help: "Jawaban ini dipakai untuk menulis caption dan pesan yang cocok.",
  },
  diskon: {
    title: "Paling besar boleh memberi diskon berapa?",
    help: "Brief dengan diskon di atas angka ini tidak bisa diajukan.",
  },
  whatsapp: {
    title: "Ke nomor WhatsApp mana pembeli menghubungi?",
    help: "Pembeli yang menekan tautan promo akan sampai ke nomor ini.",
  },
  janji: {
    title: "Apa yang boleh dan tidak boleh dijanjikan?",
    help: "AI hanya memakai janji yang Anda izinkan.",
  },
};

export function SetupQuestionStep({
  question,
  profile,
  companyName,
  defaultPhone,
  fromSummary,
  onSaved,
  onBack,
  onPostpone,
}: {
  question: SetupQuestion;
  profile: ProfileResponse | null;
  companyName: string;
  defaultPhone: string;
  fromSummary: boolean;
  onSaved: (nextProfile: ProfileResponse | null) => void;
  onBack: () => void;
  onPostpone: () => void;
}) {
  const stepIndex = SETUP_QUESTIONS.indexOf(question) + 1;
  const copy = QUESTION_COPY[question];
  const sources = profile?.sumber ?? {};

  const [draft, setDraft] = useState<SetupDraft>(() =>
    createSetupDraft(profile?.isi, { nama: companyName, no_wa: defaultPhone }),
  );
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Fill the owner's phone once getMyPhone responds, unless the profile already has one or the owner typed.
  const displayedPhone =
    question === "whatsapp" &&
    !phoneTouched &&
    !profile?.isi.no_wa?.trim() &&
    draft.no_wa === ""
      ? defaultPhone
      : draft.no_wa;

  const effectiveDraft: SetupDraft =
    question === "whatsapp" ? { ...draft, no_wa: displayedPhone } : draft;

  const clearError = (...fields: string[]) => {
    setFieldErrors((prev) => {
      if (!fields.some((field) => field in prev)) return prev;
      const next = { ...prev };
      for (const field of fields) delete next[field];
      return next;
    });
    if (serverError) setServerError(null);
  };

  const handleProductChange = (
    index: number,
    key: keyof ProductFormRow,
    value: string,
  ) => {
    setDraft((prev) => ({
      ...prev,
      produk: prev.produk.map((row, idx) =>
        idx === index ? { ...row, [key]: value } : row,
      ),
    }));
    clearError("produk");
  };

  const handleSubmit = async () => {
    if (saving) return;
    setServerError(null);
    const diff = setupChanges(question, effectiveDraft, profile?.isi);
    if (Object.keys(diff.errors).length > 0) {
      setFieldErrors(diff.errors);
      return;
    }
    setFieldErrors({});
    if (!hasChanges(diff.changes)) {
      onSaved(profile);
      return;
    }

    setSaving(true);
    try {
      const updated = await liveClient().updateProfile(diff.changes);
      onSaved(updated);
    } catch (err) {
      setServerError(getErrorMessage(err));
      if (err instanceof LiveApiError && err.rincian.length > 0) {
        const nextErrors: Record<string, string> = {};
        for (const field of err.rincian) {
          nextErrors[field] = "Periksa bagian ini.";
        }
        setFieldErrors(nextErrors);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <SetupProgress current={stepIndex} total={SETUP_QUESTIONS.length} />
      <SetupHeading title={copy.title} help={copy.help} />

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void handleSubmit();
        }}
        className="space-y-6"
        noValidate
      >
        {question === "usaha" && (
          <BusinessFields
            draft={draft}
            sources={sources}
            errors={fieldErrors}
            disabled={saving}
            onNameChange={(value) => {
              setDraft((prev) => ({ ...prev, nama: value }));
              clearError("nama");
            }}
            onProductChange={handleProductChange}
            onAddProduct={() => {
              setDraft((prev) => ({
                ...prev,
                produk: [...prev.produk, { nama: "", harga_normal: "" }],
              }));
              clearError("produk");
            }}
            onRemoveProduct={(index) => {
              setDraft((prev) => ({
                ...prev,
                produk: prev.produk.filter((_, idx) => idx !== index),
              }));
              clearError("produk");
            }}
          />
        )}

        {question === "pembeli" && (
          <BuyerFields
            draft={draft}
            savedTone={profile?.isi.gaya_bahasa ?? null}
            sources={sources}
            errors={fieldErrors}
            disabled={saving}
            onBuyerChange={(value) => {
              setDraft((prev) => ({ ...prev, pembeli_utama: value }));
              clearError("pembeli_utama");
            }}
            onToneChange={(value) => {
              setDraft((prev) => ({ ...prev, gaya_bahasa: value }));
              clearError("gaya_bahasa");
            }}
          />
        )}

        {question === "diskon" && (
          <DiscountFields
            draft={draft}
            sources={sources}
            errors={fieldErrors}
            disabled={saving}
            onDiscountChange={(value) => {
              setDraft((prev) => ({ ...prev, batas_diskon_persen: value }));
              clearError("batas_diskon_persen");
            }}
          />
        )}

        {question === "whatsapp" && (
          <WhatsAppFields
            value={displayedPhone}
            sources={sources}
            errors={fieldErrors}
            disabled={saving}
            onChange={(value) => {
              setPhoneTouched(true);
              setDraft((prev) => ({ ...prev, no_wa: value }));
              clearError("no_wa");
            }}
          />
        )}

        {question === "janji" && (
          <PromisesFields
            draft={draft}
            sources={sources}
            errors={fieldErrors}
            disabled={saving}
            onBenefitsChange={(value) => {
              setDraft((prev) => ({ ...prev, manfaat_boleh_diklaim: value }));
              clearError("manfaat_boleh_diklaim");
            }}
            onBenefitsNoneToggle={() => {
              setDraft((prev) => {
                const nextNone = !prev.manfaat_tidak_ada;
                return {
                  ...prev,
                  manfaat_tidak_ada: nextNone,
                  manfaat_boleh_diklaim: nextNone
                    ? ""
                    : prev.manfaat_boleh_diklaim,
                };
              });
              clearError("manfaat_boleh_diklaim");
            }}
            onToggleSuggestion={(suggestion) => {
              setDraft((prev) => ({
                ...prev,
                kata_saran: prev.kata_saran.includes(suggestion)
                  ? prev.kata_saran.filter((item) => item !== suggestion)
                  : [...prev.kata_saran, suggestion],
              }));
              clearError("kata_terlarang");
            }}
            onOtherBannedChange={(value) => {
              setDraft((prev) => ({ ...prev, kata_lain: value }));
              clearError("kata_terlarang");
            }}
            onBannedNoneToggle={() => {
              setDraft((prev) => {
                const nextNone = !prev.kata_tidak_ada;
                return {
                  ...prev,
                  kata_tidak_ada: nextNone,
                  kata_saran: nextNone ? [] : prev.kata_saran,
                  kata_lain: nextNone ? "" : prev.kata_lain,
                };
              });
              clearError("kata_terlarang");
            }}
          />
        )}

        <ActionError message={serverError} />

        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="submit"
              disabled={saving}
              className="min-h-11 cursor-pointer"
            >
              {saving && <Spinner className="size-4" />}
              {fromSummary ? "Simpan" : "Lanjut"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={saving}
              onClick={onBack}
              className="min-h-11 cursor-pointer"
            >
              Kembali
            </Button>
          </div>
          <Button
            type="button"
            variant="ghost"
            disabled={saving}
            onClick={onPostpone}
            className="min-h-11 cursor-pointer text-muted-foreground"
          >
            Nanti saja
          </Button>
        </div>
      </form>
    </div>
  );
}
