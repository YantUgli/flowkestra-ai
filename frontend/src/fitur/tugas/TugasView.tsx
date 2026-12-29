"use client";

import { useState, type FormEvent } from "react";
import { MOCK_ERROR_SAMPLE, ROLE_META } from "@/api/mock";
import { useAppState } from "@/komponen/AppContext";
import { IconPlus, IconTrash } from "@/komponen/icons";
import { Button, Card, DataStateView, PageHeader } from "@/komponen/ui";

export function TugasView() {
  const {
    activeRole,
    setActiveRole,
    briefs,
    activeBriefIndex,
    tasks,
    toggleTask,
    addTask,
    deleteTask,
    roleChat,
    sendRoleChat,
    runCopilotPrompt,
    viewMode,
    setViewMode,
  } = useAppState();
  const activeBrief =
    briefs.find((b) => b.status === "disetujui") ?? briefs[activeBriefIndex] ?? briefs[0];
  const [tabRole, setTabRole] = useState<"marketing" | "sales">(
    activeRole === "sales" ? "sales" : "marketing",
  );
  const [statusFilter, setStatusFilter] = useState<"semua" | "belum" | "selesai">("semua");
  const [newTaskTitle, setNewTaskTitle] = useState("");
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

  const roleTasks = tasks.filter((item) => item.peran === tabRole);
  const doneCount = roleTasks.filter((t) => t.selesai).length;
  const pct = roleTasks.length > 0 ? Math.round((doneCount / roleTasks.length) * 100) : 0;
  const filteredTasks = roleTasks.filter((item) => {
    if (statusFilter === "belum") return !item.selesai;
    if (statusFilter === "selesai") return item.selesai;
    return true;
  });
  const messages = roleChat[tabRole];
  const canEditTab = activeRole === tabRole;

  function handleAddTask(event: FormEvent) {
    event.preventDefault();
    const res = addTask(tabRole, newTaskTitle);
    if (res.ok) setNewTaskTitle("");
  }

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
            <span>Susun prioritas pakai AI</span>
          </Button>
        }
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex gap-1 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)] p-0.5"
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
                className={`fk-interactive min-h-[34px] rounded-[6px] px-3.5 text-[13px] font-medium ${
                  active
                    ? "bg-[var(--fk-bg-card)] text-[var(--fk-text-primary)]"
                    : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
                }`}
              >
                {ROLE_META[role].label}
              </button>
            );
          })}
        </div>

        {!canEditTab ? (
          <Button
            variant="secondary"
            className="min-h-[34px] px-3 text-xs sm:min-h-[32px]"
            onClick={() => setActiveRole(tabRole)}
          >
            Beralih ke {ROLE_META[tabRole].label}
          </Button>
        ) : null}
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
                Tugas {ROLE_META[tabRole].label}
              </h2>
              <p className="font-numeric mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                {doneCount}/{roleTasks.length} selesai ({pct}%)
              </p>
            </div>
            <div className="inline-flex rounded-[7px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)] p-0.5">
              {(["semua", "belum", "selesai"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  aria-pressed={statusFilter === st}
                  onClick={() => setStatusFilter(st)}
                  className={`fk-interactive min-h-[28px] rounded-[5px] px-2.5 text-xs font-medium ${
                    statusFilter === st
                      ? "bg-[var(--fk-bg-card)] text-[var(--fk-text-primary)]"
                      : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
                  }`}
                >
                  {st === "semua" ? "Semua" : st === "belum" ? "Belum" : "Selesai"}
                </button>
              ))}
            </div>
          </div>

          <div
            aria-hidden="true"
            className="mb-4 h-1.5 w-full overflow-hidden rounded-full bg-[var(--fk-bg-subtle)]"
          >
            <div
              className="h-full rounded-full bg-[var(--fk-green-700)] transition-[width] duration-200"
              style={{ width: `${pct}%` }}
            />
          </div>

          <form onSubmit={handleAddTask} className="mb-4 flex flex-col gap-2 sm:flex-row">
            <label htmlFor="new-task-input" className="sr-only">
              Judul tugas baru
            </label>
            <input
              id="new-task-input"
              type="text"
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder={`Tambah tugas untuk ${ROLE_META[tabRole].label}...`}
              className="min-h-[38px] min-w-0 flex-1 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 text-[13px] text-[var(--fk-text-primary)] focus:bg-[var(--fk-bg-card)]"
            />
            <Button type="submit" variant="primary">
              <IconPlus className="h-3.5 w-3.5" />
              <span>Tambah</span>
            </Button>
          </form>

          {filteredTasks.length === 0 ? (
            <p className="py-4 text-[13px] text-[var(--fk-text-secondary)]">
              Tidak ada tugas pada saringan ini.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--fk-border-default)]">
              {filteredTasks.map((task) => (
                <li
                  key={task.id}
                  className="flex items-start justify-between gap-3 py-3 first:pt-1 last:pb-1"
                >
                  <label
                    htmlFor={`task-${task.id}`}
                    className="flex min-w-0 flex-1 items-start gap-2.5 text-[13px] leading-relaxed"
                  >
                    <input
                      id={`task-${task.id}`}
                      type="checkbox"
                      checked={task.selesai}
                      disabled={!canEditTab}
                      onChange={() => toggleTask(task.id)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--fk-green-700)]"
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
                  <button
                    type="button"
                    onClick={() => deleteTask(task.id)}
                    aria-label={`Hapus tugas ${task.judul}`}
                    className="fk-interactive inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] text-[var(--fk-text-secondary)] hover:bg-[var(--fk-red-50)] hover:text-[var(--fk-red-700)]"
                  >
                    <IconTrash className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card flat className="flex flex-col">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
              Tanya jawab {ROLE_META[tabRole].label}
            </h2>
            {activeBrief ? (
              <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
                Acuan brief: {activeBrief.isi.nama_campaign ?? "Draf"} (v{activeBrief.versi}, {activeBrief.status})
              </p>
            ) : null}
          </div>
          <div className="flex-1 space-y-2.5">
            {messages.map((message) => (
              <div key={message.id} className="space-y-0.5">
                <p className="text-[11px] font-semibold text-[var(--fk-text-secondary)]">
                  {message.nama}
                </p>
                <p
                  className={`rounded-[8px] px-3 py-2 text-[13px] leading-relaxed text-[var(--fk-text-primary)] ${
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
              className="min-h-[38px] min-w-0 flex-1 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px] text-[var(--fk-text-primary)]"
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
