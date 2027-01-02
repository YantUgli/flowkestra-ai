import { useState } from "react";
import { useMutation } from "convex/react";
import { Pencil, Plug, Sparkles, X } from "lucide-react";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  AREA_FIRST_VISIT_GUIDES,
  type CustomizableAreaKey,
} from "@/convex/lib/room_first_visit_guides.ts";
import AgentAvatar from "@/components/agent-avatar.tsx";

/**
 * Calm, once-only first-visit greeting from GIA rendered natively inside the chat feed.
 * - `mode="populated"` (default after Guided Setup): brief 2-line Room Customizer — no demo-data pitch!
 * - `mode="empty"` (after clearing sample data or on secondary studios): explains how data arrives and offers 1-click sample data.
 */
export function GiaAreaWelcomeCard({
  workspaceId,
  companyName,
  area,
  areaLabel,
  mode = "empty",
  hasSampleData = false,
  isViewer = false,
  onSendPrompt,
}: {
  workspaceId: Id<"workspaces">;
  companyName: string;
  area: CustomizableAreaKey;
  areaLabel: string;
  mode?: "populated" | "empty";
  hasSampleData?: boolean;
  isViewer?: boolean;
  onSendPrompt: (prompt: string) => void;
}) {
  const markDismissed = useMutation(api.workspaces.markAreaGuideDismissed);
  const [hiddenLocally, setHiddenLocally] = useState(false);

  if (hiddenLocally) return null;

  const guide = AREA_FIRST_VISIT_GUIDES[area];
  const displayCompany = companyName.trim() || "usahamu";

  const dismiss = () => {
    setHiddenLocally(true);
    void markDismissed({ workspaceId, areaKey: area }).catch(() => {});
  };

  const triggerPrompt = (prompt: string) => {
    dismiss();
    onSendPrompt(prompt);
  };

  const samplePrompt = `Tolong isi ${areaLabel} dengan data contoh untuk ${displayCompany} supaya bisa saya coba, lalu beri tahu cara menghapusnya nanti.`;
  const customizePrompt = guide.canCustomizeStages
    ? `Saya mau menyesuaikan "${areaLabel}" dan tahap Pipeline-nya dengan cara kerja ${displayCompany}. Sarankan 2–3 pilihan sesuai usaha kami, atau tanyakan istilah yang kami pakai.`
    : `Saya mau mengganti nama tab "${areaLabel}" supaya cocok dengan istilah di ${displayCompany}. Sarankan 3 nama yang sederhana sesuai usaha kami, atau tanyakan pilihan kami.`;

  return (
    <div className="group space-y-1.5" data-testid="gia-area-welcome">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <AgentAvatar name="GIA" color="indigo" isGia size="sm" />
          <p className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-foreground">
            <span className="truncate">GIA</span>
            <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium leading-none text-muted-foreground">
              AI
            </span>
            <span className="truncate text-[10px] font-normal text-muted-foreground/70">
              {areaLabel}
            </span>
          </p>
        </div>
        <button
          type="button"
          aria-label={`Tutup sapaan ${areaLabel}`}
          title="Tutup sapaan"
          onClick={dismiss}
          className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground/70 transition hover:bg-foreground/5 hover:text-foreground"
        >
          <X className="size-3.5" />
        </button>
      </div>

      <div className="min-w-0 space-y-2.5 pl-7">
        {mode === "populated" ? (
          <div className="space-y-1.5 text-sm leading-relaxed text-foreground">
            <p>
              Selamat datang di <strong className="font-semibold">{areaLabel}</strong>!{" "}
              {hasSampleData
                ? `Data contoh untuk ${displayCompany} sudah siap dicoba. Kamu bisa menghapusnya kapan saja dengan 1 klik dari bar atas atau Company Defaults.`
                : guide.howPopulated}
            </p>
            <p className="text-xs text-muted-foreground">
              {guide.canRenameTab
                ? guide.canCustomizeStages
                  ? "Mau mengganti nama tab ini, menyesuaikan tahap Pipeline, atau menyambungkan calon pembeli asli?"
                  : "Mau mengganti nama tab ini atau menyambungkan data asli?"
                : "Kalau sudah siap, saya bisa membantu menyambungkan data aslimu di sini."}
            </p>
          </div>
        ) : (
          <div className="space-y-2 text-sm leading-relaxed text-foreground">
            <p>
              {guide.whyEmpty} {guide.howPopulated}
            </p>
            <p>
              Mau saya isikan{" "}
              <strong className="font-semibold">{guide.sampleSummary}</strong> untuk{" "}
              <strong className="font-semibold">{displayCompany}</strong>? Data contoh bisa
              dihapus kapan saja dengan 1 klik
              {guide.canRenameTab
                ? guide.canCustomizeStages
                  ? ", atau sesuaikan tab ini dan tahapnya dengan cara kerja timmu."
                  : ", atau ganti nama tab ini dengan istilah yang dipakai timmu."
                : "."}
            </p>
          </div>
        )}

        <div className="space-y-1.5 rounded-lg border border-border/70 bg-background/70 p-2">
          <p className="px-1 text-[10px] font-semibold tracking-wider uppercase text-muted-foreground">
            {mode === "populated" ? "Sesuaikan ruang ini" : "Mulai cepat"}
          </p>
          <div className="flex flex-col gap-1.5">
            {mode === "empty" && !isViewer && (
              <button
                type="button"
                onClick={() => triggerPrompt(samplePrompt)}
                className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-primary/45 bg-primary/10 px-2.5 py-2 text-left text-xs font-medium text-foreground transition hover:bg-primary/15"
              >
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  <Sparkles className="size-3.5 shrink-0 text-primary" />
                  <span className="leading-snug">Coba data contoh</span>
                </span>
                <span className="shrink-0 rounded bg-primary/20 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                  Disarankan
                </span>
              </button>
            )}
            {!isViewer && guide.canRenameTab && (
              <button
                type="button"
                onClick={() => triggerPrompt(customizePrompt)}
                className={
                  mode === "populated"
                    ? "flex w-full cursor-pointer items-center gap-2 rounded-md border border-primary/45 bg-primary/10 px-2.5 py-2 text-left text-xs font-medium text-foreground transition hover:bg-primary/15"
                    : "flex w-full cursor-pointer items-center gap-2 rounded-md border border-border bg-card px-2.5 py-2 text-left text-xs text-foreground transition hover:border-primary/40 hover:bg-muted/60"
                }
              >
                <Pencil className="size-3.5 shrink-0 text-primary" />
                <span className="min-w-0 flex-1">
                  {guide.canCustomizeStages ? "Sesuaikan tab dan tahap" : "Ganti nama tab ini"}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => triggerPrompt(guide.connectPrompt)}
              className="flex w-full cursor-pointer items-center gap-2 rounded-md border border-border bg-card px-2.5 py-2 text-left text-xs text-foreground transition hover:border-primary/40 hover:bg-muted/60"
            >
              <Plug className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">Sambungkan data asli</span>
            </button>
            <button
              type="button"
              onClick={dismiss}
              className="w-full cursor-pointer rounded-md border border-dashed border-border px-2.5 py-1.5 text-left text-[11px] text-muted-foreground transition hover:border-primary/40 hover:text-foreground"
            >
              {mode === "populated" ? "Mengerti" : "Biarkan kosong dulu"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
