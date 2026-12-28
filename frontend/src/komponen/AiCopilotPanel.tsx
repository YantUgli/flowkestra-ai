"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type FormEvent } from "react";
import { STRATEGY_STAGE_META } from "@/api/mock";
import { useAppState } from "./AppContext";
import { IconClose } from "./icons";
import { Badge, Button } from "./ui";

interface QuickAction {
  label: string;
  prompt: string;
}

function getContextInfo(
  pathname: string,
  stage: keyof typeof STRATEGY_STAGE_META,
): { label: string; quickActions: QuickAction[] } {
  if (pathname === "/") {
    const meta = STRATEGY_STAGE_META[stage];
    return {
      label: `Dashboard · ${meta.nomor}. ${meta.judul}`,
      quickActions: [
        {
          label: `Isi draf tahap ${meta.judul}`,
          prompt: `Susun draf analisis tahap ${meta.judul} di kanvas tengah`,
        },
        {
          label: "Cek batas persetujuan",
          prompt: "Bisakah AI menyetujui brief otomatis?",
        },
      ],
    };
  }
  if (pathname.startsWith("/brief")) {
    return {
      label: "Brief & Kreatif",
      quickActions: [
        {
          label: "Isi draf anggaran Rp2.500.000",
          prompt: "Isi anggaran brief 2500000",
        },
        {
          label: "Tinjau ringkasan brief",
          prompt: "Jelaskan kondisi brief aktif saat ini",
        },
      ],
    };
  }
  if (pathname.startsWith("/caption")) {
    return {
      label: "Caption (TOFU)",
      quickActions: [
        {
          label: "Perbaiki draf caption ke 10%",
          prompt: "Perbaiki draf caption agar sesuai diskon campaign 10%",
        },
      ],
    };
  }
  if (pathname.startsWith("/meeting")) {
    return {
      label: "Meeting Tim",
      quickActions: [
        {
          label: "Rangkum rapat ke notulen kanvas",
          prompt: "Rangkum pesan rapat menjadi notulen di kanvas",
        },
      ],
    };
  }
  if (pathname.startsWith("/finance")) {
    return {
      label: "Ruang Finance",
      quickActions: [
        {
          label: "Susun catatan tinjauan anggaran",
          prompt: "Susun catatan tinjauan anggaran dan batas diskon di kanvas Finance",
        },
      ],
    };
  }
  if (pathname.startsWith("/evaluasi")) {
    return {
      label: "Tautan & Evaluasi",
      quickActions: [
        {
          label: "Tulis ringkasan evaluasi Desember",
          prompt: "Buat ringkasan evaluasi campaign Desember di kanvas",
        },
      ],
    };
  }
  if (pathname.startsWith("/profil")) {
    return {
      label: "Memori & Automate AI",
      quickActions: [
        {
          label: "Buka panduan setup bisnis",
          prompt: "Buka setup Automate AI untuk melengkapi profil perusahaan",
        },
      ],
    };
  }
  return {
    label: pathname.replace("/", "") || "Ruang kerja",
    quickActions: [
      {
        label: "Ringkas aturan menu ini",
        prompt: "Apa yang bisa saya lakukan di menu ini?",
      },
    ],
  };
}

export function AiCopilotPanel({
  onClose,
  onNavigate,
  idPrefix = "copilot",
}: {
  onClose?: () => void;
  onNavigate?: () => void;
  idPrefix?: string;
}) {
  const pathname = usePathname();
  const {
    companyName,
    profile,
    activeStrategyStage,
    subAgents,
    activeAgentId,
    setActiveAgentId,
    copilotMessages,
    lastCanvasUndo,
    undoLastAiEdit,
    runCopilotPrompt,
    setOnboardingOpen,
    sisaProsesAi,
  } = useAppState();
  const [prompt, setPrompt] = useState("");

  const contextInfo = getContextInfo(pathname, activeStrategyStage);
  const activeAgent = subAgents.find((a) => a.id === activeAgentId) ?? subAgents[0];

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!prompt.trim()) return;
    runCopilotPrompt(pathname, prompt);
    setPrompt("");
  }

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="border-b border-[var(--fk-border-default)] px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[var(--fk-text-primary)]">
              Asisten AI
            </h2>
            <p className="truncate text-xs text-[var(--fk-text-secondary)]">
              Konteks: {contextInfo.label}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <Badge tone="ai">{sisaProsesAi} kuota</Badge>
            {onClose ? (
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup panel AI"
                className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] border border-[var(--fk-border-default)] bg-white text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-secondary)]"
              >
                <IconClose className="h-5 w-5" />
              </button>
            ) : null}
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 py-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-[var(--fk-text-primary)]">
              Memori: {companyName}
            </p>
            <p className="text-[11px] text-[var(--fk-text-secondary)]">
              Profil: {profile.status === "dikonfirmasi" ? "Terkonfirmasi" : "Draf"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose?.();
              setOnboardingOpen(true);
            }}
            className="min-h-[44px] shrink-0 rounded-[8px] border border-[var(--fk-border-default)] bg-white px-3 text-xs font-semibold text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-secondary)]"
          >
            Setup
          </button>
        </div>

        <div className="mt-3">
          <div className="mb-1 flex items-center justify-between gap-2">
            <label
              htmlFor={`${idPrefix}-agent-select`}
              className="text-xs font-semibold text-[var(--fk-text-primary)]"
            >
              Sub-agent aktif
            </label>
            <Link
              href="/subagent"
              onClick={onNavigate}
              className="text-xs font-semibold text-[var(--fk-blue-600)] hover:underline"
            >
              Kelola sub-agent
            </Link>
          </div>
          <select
            id={`${idPrefix}-agent-select`}
            value={activeAgentId}
            onChange={(event) => setActiveAgentId(event.target.value)}
            className="min-h-[44px] w-full rounded-[10px] border border-[var(--fk-border-default)] bg-white px-3 text-sm font-medium text-[var(--fk-text-primary)]"
          >
            {subAgents.map((agent) => (
              <option key={agent.id} value={agent.id}>
                {agent.nama}
              </option>
            ))}
          </select>
          <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-[var(--fk-text-secondary)]">
            {activeAgent.ringkasan}
          </p>
        </div>
      </div>

      {lastCanvasUndo ? (
        <div
          role="status"
          className="flex items-center justify-between gap-2 border-b border-[#DDD6FE] bg-[var(--fk-purple-50)] px-4 py-2 text-xs text-[var(--fk-purple-600)]"
        >
          <span className="truncate font-medium">
            Diubah AI: {lastCanvasUndo.label}
          </span>
          <button
            type="button"
            onClick={undoLastAiEdit}
            className="min-h-[44px] shrink-0 rounded-[8px] border border-[#C4B5FD] bg-white px-3 font-semibold text-[var(--fk-purple-600)] hover:bg-[#EDE9FE]"
          >
            Batalkan
          </button>
        </div>
      ) : null}

      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold tracking-[0.05em] text-[var(--fk-text-secondary)] uppercase">
            Aksi cepat kanvas
          </p>
          <div className="flex flex-wrap gap-1.5">
            {contextInfo.quickActions.map((action) => (
              <button
                key={action.label}
                type="button"
                onClick={() => runCopilotPrompt(pathname, action.prompt)}
                className="min-h-[44px] rounded-[10px] border border-[#DDD6FE] bg-[var(--fk-purple-50)] px-3 text-left text-xs font-semibold text-[var(--fk-purple-600)] hover:bg-[#EDE9FE]"
              >
                {action.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3 pt-1">
          {copilotMessages.map((msg) => (
            <article
              key={msg.id}
              className={`rounded-[12px] border p-3 text-sm ${
                msg.pengirim === "ai"
                  ? "border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)]"
                  : "border-[#BFDBFE] bg-[var(--fk-blue-50)]"
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-[var(--fk-text-primary)]">
                  {msg.pengirim === "ai" ? msg.agentNama : "Anda"}
                </span>
                <span className="font-numeric text-[var(--fk-text-secondary)]">
                  {msg.waktu}
                </span>
              </div>
              {msg.langkahTool && msg.langkahTool.length > 0 ? (
                <ol className="mt-2 space-y-1 rounded-[8px] border border-[#DDD6FE] bg-[var(--fk-purple-50)] p-2 text-[11px] text-[var(--fk-purple-600)]">
                  {msg.langkahTool.map((step, index) => (
                    <li key={step} className="flex items-start gap-1.5">
                      <span className="font-numeric font-semibold">{index + 1}.</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              ) : null}
              <p className="mt-2 leading-relaxed text-[var(--fk-text-primary)]">
                {msg.teks}
              </p>
            </article>
          ))}
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="border-t border-[var(--fk-border-default)] bg-white p-3.5"
      >
        <label htmlFor={`${idPrefix}-input`} className="sr-only">
          Tulis instruksi untuk {activeAgent.nama}
        </label>
        <textarea
          id={`${idPrefix}-input`}
          rows={2}
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          placeholder={`Minta ${activeAgent.nama} mengedit draf kanvas`}
          className="w-full resize-none rounded-[10px] border border-[var(--fk-border-default)] bg-white p-2.5 text-sm text-[var(--fk-text-primary)]"
        />
        <div className="mt-2 flex items-center justify-between gap-2">
          <p className="text-[11px] text-[var(--fk-text-secondary)]">
            Hanya menyusun draf, bukan menyetujui.
          </p>
          <Button type="submit" variant="ai" className="px-3.5">
            Kirim
          </Button>
        </div>
      </form>
    </div>
  );
}
