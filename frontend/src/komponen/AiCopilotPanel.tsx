"use client";

import { usePathname } from "next/navigation";
import { useState, type FormEvent } from "react";
import { STRATEGY_STAGE_META } from "@/api/mock";
import { useAppState } from "./AppContext";
import { IconClose } from "./icons";
import { TransitionLink } from "./TransitionLink";
import { Button } from "./ui";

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
      label: `${meta.nomor}. ${meta.judul}`,
      quickActions: [
        {
          label: `Draf ${meta.judul}`,
          prompt: `Susun draf analisis tahap ${meta.judul} di kanvas tengah`,
        },
      ],
    };
  }
  if (pathname.startsWith("/brief")) {
    return {
      label: "Brief & Kreatif",
      quickActions: [
        { label: "Isi anggaran Rp2,5 jt", prompt: "Isi anggaran brief 2500000" },
      ],
    };
  }
  if (pathname.startsWith("/caption")) {
    return {
      label: "Caption",
      quickActions: [
        { label: "Perbaiki ke 10%", prompt: "Perbaiki draf caption agar sesuai diskon campaign 10%" },
      ],
    };
  }
  if (pathname.startsWith("/meeting")) {
    return {
      label: "Meeting Tim",
      quickActions: [
        { label: "Rangkum notulen", prompt: "Rangkum pesan rapat menjadi notulen di kanvas" },
      ],
    };
  }
  if (pathname.startsWith("/finance")) {
    return {
      label: "Finance",
      quickActions: [
        { label: "Tinjau anggaran", prompt: "Susun catatan tinjauan anggaran dan batas diskon di kanvas Finance" },
      ],
    };
  }
  if (pathname.startsWith("/evaluasi")) {
    return {
      label: "Evaluasi",
      quickActions: [
        { label: "Ringkas hasil Desember", prompt: "Buat ringkasan evaluasi campaign Desember di kanvas" },
      ],
    };
  }
  return {
    label: pathname.replace("/", "") || "Ruang kerja",
    quickActions: [],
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
    activeStrategyStage,
    subAgents,
    activeAgentId,
    setActiveAgentId,
    copilotMessages,
    runCopilotPrompt,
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
    <div className="flex h-full flex-col bg-[var(--fk-bg-card)]">
      <div className="border-b border-[var(--fk-border-default)] px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold text-[var(--fk-text-primary)]">
              Asisten AI
            </h2>
            <p className="truncate text-xs text-[var(--fk-text-secondary)]">
              {companyName} · {contextInfo.label}
            </p>
          </div>
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup Asisten AI"
              className="fk-hit-slop fk-interactive inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[var(--fk-text-secondary)] hover:bg-[var(--fk-bg-subtle)] hover:text-[var(--fk-text-primary)]"
            >
              <IconClose className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        <div className="mt-3 flex items-center gap-2">
          <label htmlFor={`${idPrefix}-agent-select`} className="sr-only">
            Pilih sub-agent
          </label>
          <select
            id={`${idPrefix}-agent-select`}
            value={activeAgentId}
            onChange={(event) => setActiveAgentId(event.target.value)}
            className="min-h-[40px] min-w-0 flex-1 rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-2.5 text-sm font-medium text-[var(--fk-text-primary)]"
          >
            {subAgents.map((agent) => (
              <option key={agent.id} value={agent.id}>
                {agent.nama}
              </option>
            ))}
          </select>
          <TransitionLink
            href="/subagent"
            onClick={onNavigate}
            className="fk-interactive inline-flex min-h-[40px] shrink-0 items-center rounded-[10px] px-2.5 text-xs font-semibold text-[var(--fk-blue-600)] hover:bg-[var(--fk-blue-50)]"
          >
            Atur
          </TransitionLink>
        </div>
      </div>

      <div className="fk-scroll flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {copilotMessages.map((msg) => (
          <article key={msg.id} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="font-semibold text-[var(--fk-text-primary)]">
                {msg.pengirim === "ai" ? msg.agentNama : "Anda"}
              </span>
              <span className="font-numeric text-[11px] text-[var(--fk-text-secondary)]">
                {msg.waktu}
              </span>
            </div>
            {msg.langkahTool && msg.langkahTool.length > 0 ? (
              <ol className="space-y-1 pl-4 text-xs text-[var(--fk-purple-text)]">
                {msg.langkahTool.map((step, idx) => (
                  <li key={step} className="list-decimal">
                    {step}
                    {idx < 0 ? "" : null}
                  </li>
                ))}
              </ol>
            ) : null}
            <p
              className={`rounded-[12px] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--fk-text-primary)] ${
                msg.pengirim === "ai"
                  ? "bg-[var(--fk-bg-secondary)]"
                  : "bg-[var(--fk-blue-50)]"
              }`}
            >
              {msg.teks}
            </p>
          </article>
        ))}
      </div>

      <form
        onSubmit={handleSubmit}
        className="border-t border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-3.5"
      >
        {contextInfo.quickActions.length > 0 ? (
          <div className="mb-2.5 flex flex-wrap gap-1.5">
            {contextInfo.quickActions.map((action) => (
              <button
                key={action.label}
                type="button"
                onClick={() => runCopilotPrompt(pathname, action.prompt)}
                className="fk-interactive min-h-[36px] rounded-full border border-[var(--fk-purple-200)] bg-[var(--fk-purple-50)] px-3 text-xs font-semibold text-[var(--fk-purple-text)] hover:opacity-90"
              >
                {action.label}
              </button>
            ))}
          </div>
        ) : null}

        <label htmlFor={`${idPrefix}-input`} className="sr-only">
          Instruksi untuk {activeAgent.nama}
        </label>
        <div className="fk-frame-outer flex items-end gap-2 border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] focus-within:border-[var(--fk-blue-600)]">
          <textarea
            id={`${idPrefix}-input`}
            rows={2}
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                if (prompt.trim()) {
                  runCopilotPrompt(pathname, prompt);
                  setPrompt("");
                }
              }
            }}
            placeholder={`Tanya ${activeAgent.nama}...`}
            className="min-w-0 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-[var(--fk-text-primary)] outline-none placeholder:text-[var(--fk-text-secondary)]"
          />
          <Button
            type="submit"
            variant="ai"
            className="fk-frame-inner min-h-[40px] px-3.5 text-xs"
          >
            Kirim
          </Button>
        </div>
      </form>
    </div>
  );
}
