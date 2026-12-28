"use client";

import { useState, type FormEvent } from "react";
import { MOCK_ERROR_SAMPLE, ROLE_META } from "@/api/mock";
import { useAppState } from "@/komponen/AppContext";
import { Badge, Button, Card, DataStateView, PageHeader } from "@/komponen/ui";

export function TugasView() {
  const { activeRole, tasks, toggleTask, roleChat, sendRoleChat, viewMode, setViewMode } =
    useAppState();
  const [tabRole, setTabRole] = useState<"marketing" | "sales">(
    activeRole === "sales" ? "sales" : "marketing",
  );
  const [draft, setDraft] = useState("");

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Tugas & chat per peran"
          description="Marketing dan Sales bekerja dari brief yang sama tanpa menjelaskan ulang konteks."
        />
        <DataStateView
          mode={viewMode}
          title="tugas dan chat peran"
          loadingLabel="daftar tugas dan chat"
          emptyTitle="Belum ada tugas dari brief aktif"
          emptyDescription="Tugas Marketing dan Sales muncul setelah Owner menyetujui brief."
          emptyActionLabel="Kembali ke data contoh"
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
        title="Tugas & chat per peran"
        description="Pilih ruang Marketing atau Sales untuk melihat tugas dan contoh tanya jawab sesuai konteks brief (FR-08, FR-09, FR-10)."
      />

      <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Pilih ruang peran">
        {(["marketing", "sales"] as const).map((role) => {
          const active = tabRole === role;
          return (
            <button
              key={role}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTabRole(role)}
              className={`min-h-[44px] rounded-[12px] border px-4 text-sm font-semibold ${
                active
                  ? "border-[var(--fk-blue-600)] bg-[var(--fk-blue-50)] text-[var(--fk-blue-700)]"
                  : "border-[var(--fk-border-default)] bg-white text-[var(--fk-text-primary)] hover:bg-[var(--fk-bg-secondary)]"
              }`}
            >
              Ruang {ROLE_META[role].label}
            </button>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-[var(--fk-text-primary)]">
              Daftar tugas {ROLE_META[tabRole].label}
            </h2>
            <Badge tone="neutral">
              {filteredTasks.filter((t) => t.selesai).length} / {filteredTasks.length} selesai
            </Badge>
          </div>
          <ul className="space-y-3">
            {filteredTasks.map((task) => (
              <li
                key={task.id}
                className="flex items-start gap-3 rounded-[12px] border border-[var(--fk-border-default)] p-3.5"
              >
                <input
                  id={`task-${task.id}`}
                  type="checkbox"
                  checked={task.selesai}
                  disabled={!canEditTab}
                  onChange={() => toggleTask(task.id)}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--fk-green-700)]"
                />
                <label
                  htmlFor={`task-${task.id}`}
                  className={`text-sm leading-relaxed ${
                    task.selesai
                      ? "line-through text-[var(--fk-text-secondary)]"
                      : "text-[var(--fk-text-primary)]"
                  }`}
                >
                  {task.judul}
                </label>
              </li>
            ))}
          </ul>
          {!canEditTab ? (
            <p className="mt-3 text-xs text-[var(--fk-text-secondary)]">
              Ganti peran aktif ke {ROLE_META[tabRole].label} di sidebar untuk mencentang
              tugas ruang ini.
            </p>
          ) : null}
        </Card>

        <Card className="flex flex-col">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-[var(--fk-text-primary)]">
              Chat {ROLE_META[tabRole].label}
            </h2>
            <Badge tone="ai">Konteks brief aktif</Badge>
          </div>
          <div className="flex-1 space-y-3">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`rounded-[12px] border p-3.5 ${
                  message.pengirim === "ai"
                    ? "border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)]"
                    : "border-[#BFDBFE] bg-[var(--fk-blue-50)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[var(--fk-text-primary)]">
                    {message.nama}
                  </span>
                  <span className="font-numeric text-[var(--fk-text-secondary)]">
                    {message.waktu}
                  </span>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--fk-text-primary)]">
                  {message.teks}
                </p>
              </div>
            ))}
          </div>

          <form onSubmit={handleSend} className="mt-4 flex flex-col gap-2 sm:flex-row">
            <label htmlFor="role-chat-input" className="sr-only">
              Pertanyaan untuk ruang {ROLE_META[tabRole].label}
            </label>
            <input
              id="role-chat-input"
              type="text"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Tanya batas diskon atau kode promo"
              className="min-h-[44px] min-w-0 flex-1 rounded-[12px] border border-[var(--fk-border-default)] bg-white px-3 text-sm text-[var(--fk-text-primary)]"
            />
            <Button type="submit" variant="ai">
              Kirim pertanyaan
            </Button>
          </form>
        </Card>
      </div>
    </>
  );
}
