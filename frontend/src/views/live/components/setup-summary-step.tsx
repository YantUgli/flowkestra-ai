import { useState } from "react";
import { Button } from "@/components/ui/button.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import {
  EMPTY_VALUE_LABEL,
  formatRupiah,
  getErrorMessage,
} from "@/live/forms.ts";
import { liveClient } from "@/live/session.ts";
import {
  isQuestionAnswered,
  SETUP_QUESTION_LABELS,
  SETUP_QUESTIONS,
  type SetupQuestion,
} from "@/live/setup.ts";
import type { ProfileContent, ProfileResponse } from "@/live/types.ts";
import { ActionError } from "./campaign-shared.tsx";
import { SetupHeading } from "./setup-shared.tsx";

function formatListSentence(list: string[] | null | undefined): string {
  if (!Array.isArray(list)) return EMPTY_VALUE_LABEL;
  if (list.length === 0) return "Tidak ada";
  return list.join(", ");
}

function renderQuestionValue(
  question: SetupQuestion,
  isi: ProfileContent,
): string[] {
  switch (question) {
    case "usaha": {
      const products = (isi.produk ?? [])
        .map((product) =>
          product.harga_normal !== null && product.harga_normal !== undefined
            ? `${product.nama} (${formatRupiah(product.harga_normal)})`
            : product.nama,
        )
        .join(", ");
      return [isi.nama?.trim() || EMPTY_VALUE_LABEL, products];
    }
    case "pembeli":
      return [isi.pembeli_utama?.trim() ?? "", isi.gaya_bahasa?.trim() ?? ""].filter(
        (line) => line !== "",
      );
    case "diskon":
      return [
        isi.batas_diskon_persen === 0
          ? "Tidak pernah diskon"
          : `${isi.batas_diskon_persen}%`,
      ];
    case "whatsapp":
      return [isi.no_wa?.trim() ?? ""];
    case "janji":
      return [
        `Boleh dijanjikan: ${formatListSentence(isi.manfaat_boleh_diklaim)}`,
        `Jangan pernah ditulis: ${formatListSentence(isi.kata_terlarang)}`,
      ];
  }
}

export function SetupSummaryStep({
  profile,
  onEdit,
  onConfirmed,
  onPostpone,
}: {
  profile: ProfileResponse | null;
  onEdit: (question: SetupQuestion) => void;
  onConfirmed: (nextProfile: ProfileResponse) => void;
  onPostpone: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isi = profile?.isi ?? {};

  const missingQuestions = SETUP_QUESTIONS.filter(
    (question) => !isQuestionAnswered(question, isi),
  );
  const missingLabels = missingQuestions.map(
    (question) => SETUP_QUESTION_LABELS[question],
  );

  const handleConfirm = async () => {
    if (confirming || missingQuestions.length > 0 || !profile) return;
    setError(null);
    setConfirming(true);
    try {
      const confirmed = await liveClient().confirmProfile();
      onConfirmed(confirmed);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="space-y-6">
      <SetupHeading
        title="Sudah benar?"
        help="Tim dan AI memakai data ini untuk semua campaign. Anda tetap bisa mengubahnya nanti."
      />

      <ul className="divide-y rounded-xl border bg-card">
        {SETUP_QUESTIONS.map((question) => {
          const label = SETUP_QUESTION_LABELS[question];
          const answered = isQuestionAnswered(question, isi);
          const lines = answered
            ? renderQuestionValue(question, isi)
            : [EMPTY_VALUE_LABEL];
          const actionLabel = answered ? "Ubah" : "Isi";
          return (
            <li
              key={question}
              className="flex min-w-0 items-start justify-between gap-4 p-4"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-xs font-medium text-muted-foreground">
                  {label}
                </p>
                {lines.map((line, index) => (
                  <p
                    key={index}
                    className={
                      answered
                        ? "break-words text-sm text-foreground"
                        : "text-sm text-muted-foreground"
                    }
                  >
                    {line}
                  </p>
                ))}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={confirming}
                aria-label={`${actionLabel} ${label.toLowerCase()}`}
                onClick={() => onEdit(question)}
                className="min-h-11 shrink-0 cursor-pointer"
              >
                {actionLabel}
              </Button>
            </li>
          );
        })}
      </ul>

      {missingLabels.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Lengkapi dulu: {missingLabels.join(", ")}.
        </p>
      )}

      <ActionError message={error} />

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <Button
          type="button"
          disabled={confirming || missingQuestions.length > 0 || !profile}
          onClick={() => void handleConfirm()}
          className="min-h-11 cursor-pointer"
        >
          {confirming && <Spinner className="size-4" />}
          Ya, pakai data ini
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={confirming}
          onClick={onPostpone}
          className="min-h-11 cursor-pointer text-muted-foreground"
        >
          Nanti saja
        </Button>
      </div>
    </div>
  );
}
