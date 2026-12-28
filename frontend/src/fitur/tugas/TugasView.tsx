"use client";

import { useState, type FormEvent } from "react";
import { MOCK_ERROR_SAMPLE, ROLE_META } from "@/api/mock";
import { useAppState } from "@/komponen/AppContext";
import { IconSparkle } from "@/komponen/icons";
import { Button, Card, DataStateView, PageHeader } from "@/komponen/ui";

export function TugasView() {
  const {
    activeRole,
    tasks,
    toggleTask,
    roleChat,
    sendRoleChat,
    runCopilotPrompt,
    viewMode,
    setViewMode,
  } = useAppState();
  const [tabRole, setTabRole] = useState<"marketing" | "sales">(
    activeRole === "sales" ? "sales" : "marketing",
  );
  const [draft, setDraft] = useState("");

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Tugas & Chat"
          description="Marketing dan Sales bekerja dari brief yang sama."
        />
        <DataStateView
          mode={viewMode}
          title="tugas dan chat"
          loadingLabel="daftar tugas"
          emptyTitle="Belum ada tugas"
          emptyDescription="Tugas muncul setelah Owner menyetujui brief."
          emptyActionLabel="Kembali"
          onEmptyAction={() => setViewMode("normal")}
          errorCode={MOCK_ERROR_SAMPLE.error.kode}
          errorMessage={MOCK_ERROR_SAMPLE.error.pesan}
          onRetry={() => setViewMode("normal")}
        />
      </>
    );
  }

  const filteredTasks = tasks.filter((item) => item.peran === tabRole);
  const messages = roleChat[tabRole];
  const canEditTab = activeRole === tabRole;

  function handleSend(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim()) return;
    sendRoleChat(tabRole, draft);
    setDraft("");
  }

  return (
    <>
      <PageHeader
        title="Tugas & Chat"
        description="Daftar pekerjaan dan tanya jawab kontekstual per tim dari brief aktif."
        actions={
          <Button
            variant="ai"
            onClick={() =>
              runCopilotPrompt(
                "/tugas",
                "Susun prioritas pengerjaan tugas tim di ruang chat",
              )
            }
          >
            <IconSparkle className="h-4 w-4" />
            <span>Susun prioritas pakai AI</span>
          </Button>
        }
      />

      <div
        className="fk-frame-outer mb-6 inline-flex gap-1 border border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)]"
        role="tablist"
        aria-label="Ruang peran"
      >
        {(["marketing", "sales"] as const).map((role) => {
          const active = tabRole === role;
          return (
            <button
              key={role}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTabRole(role)}
              className={`fk-frame-inner fk-interactive min-h-[40px] px-4 text-sm font-semibold ${
                active
                  ? "bg-[var(--fk-bg-card)] text-[var(--fk-text-primary)] shadow-[var(--fk-shadow-card)]"
                  : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
              }`}
            >
              {ROLE_META[role].label}
            </button>
          );
        })}
      </div>

      <div className="space-y-6">
        <Card>
          <div className="mb-4 flex items-baseline justify-between gap-2">
            <h2 className="text-lg font-bold text-[var(--fk-text-primary)]">
              Tugas {ROLE_META[tabRole].label}
            </h2>
            <span className="font-numeric text-xs font-medium text-[var(--fk-text-secondary)]">
              {filteredTasks.filter((t) => t.selesai).length}/{filteredTasks.length} selesai
            </span>
          </div>
          <ul className="divide-y divide-[var(--fk-border-default)]">
            {filteredTasks.map((task) => (
              <li key={task.id} className="py-3.5 first:pt-1 last:pb-1">
                <label
                  htmlFor={`task-${task.id}`}
                  className="flex items-start gap-3 text-sm leading-relaxed"
                >
                  <input
                    id={`task-${task.id}`}
                    type="checkbox"
                    checked={task.selesai}
                    disabled={!canEditTab}
                    onChange={() => toggleTask(task.id)}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--fk-green-700)]"
                  />
                  <span
                    className={
                      task.selesai
                        ? "line-through text-[var(--fk-text-secondary)]"
                        : "text-[var(--fk-text-primary)]"
                    }
                  >
                    {task.judul}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {!canEditTab ? (
            <p className="mt-3 text-xs text-[var(--fk-text-secondary)]">
              Ganti peran ke {ROLE_META[tabRole].label} di pojok kiri bawah untuk mencentang
              tugas ini.
            </p>
          ) : null}
        </Card>

        <Card flat>
          <h2 className="mb-4 text-base font-bold text-[var(--fk-text-primary)]">
            Tanya jawab {ROLE_META[tabRole].label}
          </h2>
          <div className="space-y-3">
            {messages.map((message) => (
              <div key={message.id} className="space-y-1">
                <p className="text-xs font-semibold text-[var(--fk-text-primary)]">
                  {message.nama}
                </p>
                <p
                  className={`rounded-[12px] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--fk-text-primary)] ${
                    message.pengirim === "ai"
                      ? "bg-[var(--fk-bg-secondary)]"
                      : "bg-[var(--fk-blue-50)]"
                  }`}
                >
                  {message.teks}
                </p>
              </div>
            ))}
          </div>

          <form onSubmit={handleSend} className="mt-4 flex flex-col gap-2 sm:flex-row">
            <label htmlFor="role-chat-input" className="sr-only">
              Pertanyaan untuk {ROLE_META[tabRole].label}
            </label>
            <input
              id="role-chat-input"
              type="text"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Tanya batas diskon atau kode promo"
              className="min-h-[44px] min-w-0 flex-1 rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-sm text-[var(--fk-text-primary)]"
            />
            <Button type="submit" variant="ai">
              Kirim
            </Button>
          </form>
        </Card>
      </div>
    </>
  );
}
