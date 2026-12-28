"use client";

import { useMemo, useState, type FormEvent } from "react";
import { MOCK_ERROR_SAMPLE, ROLE_META } from "@/api/mock";
import type { Role } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { IconCheck, IconCopy, IconPlus } from "@/komponen/icons";
import { Button, Card, DataStateView, PageHeader } from "@/komponen/ui";

const PARTICIPANT_ROLES: Role[] = ["owner", "kreatif", "marketing", "sales", "finance"];

export function MeetingView() {
  const {
    activeRole,
    meetingMessages,
    meetingNotes,
    sendMeetingMessage,
    updateMeetingNotes,
    addTask,
    pushToast,
    runCopilotPrompt,
    viewMode,
    setViewMode,
  } = useAppState();
  const [messageDraft, setMessageDraft] = useState("");
  const [roleFilter, setRoleFilter] = useState<Role | "semua">("semua");
  const [copied, setCopied] = useState(false);
  const [taskRole, setTaskRole] = useState<"marketing" | "sales">("marketing");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskError, setTaskError] = useState<string | null>(null);

  const visibleMessages = useMemo(
    () =>
      roleFilter === "semua"
        ? meetingMessages
        : meetingMessages.filter((m) => m.peran === roleFilter),
    [meetingMessages, roleFilter],
  );

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Meeting Tim"
          description="Ruang diskusi semua peran dalam satu tempat."
        />
        <DataStateView
          mode={viewMode}
          title="ruang meeting"
          loadingLabel="percakapan dan notulen rapat"
          emptyTitle="Belum ada percakapan rapat"
          emptyDescription="Mulai kirim pesan sebagai peran aktif Anda untuk membuka diskusi lintas tim."
          emptyActionLabel="Kembali ke data contoh"
          onEmptyAction={() => setViewMode("normal")}
          errorCode={MOCK_ERROR_SAMPLE.error.kode}
          errorMessage={MOCK_ERROR_SAMPLE.error.pesan}
          onRetry={() => setViewMode("normal")}
        />
      </>
    );
  }

  function handleSend(event: FormEvent) {
    event.preventDefault();
    if (!messageDraft.trim()) return;
    sendMeetingMessage(messageDraft);
    setMessageDraft("");
  }

  function handleCopyNotes() {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(meetingNotes);
    }
    setCopied(true);
    pushToast("Notulen rapat disalin ke papan klip.");
    setTimeout(() => setCopied(false), 1800);
  }

  function handleCreateTaskFromNote(event: FormEvent) {
    event.preventDefault();
    const res = addTask(taskRole, taskTitle);
    if (!res.ok) {
      setTaskError(res.error ?? "Gagal membuat tugas dari notulen.");
      return;
    }
    setTaskError(null);
    setTaskTitle("");
  }

  return (
    <>
      <PageHeader
        title="Meeting Tim"
        description="Diskusi lintas peran berbasis chat pada tahap demo. Ubah notulen langsung jadi tugas Marketing atau Sales."
        actions={
          <Button
            variant="ai"
            onClick={() =>
              runCopilotPrompt(
                "/meeting",
                "Rangkum pesan rapat menjadi notulen di kanvas",
              )
            }
          >
            Rangkum ke notulen AI
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Saring pesan berdasarkan peran"
          className="inline-flex flex-wrap rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-subtle)] p-0.5"
        >
          <button
            type="button"
            aria-pressed={roleFilter === "semua"}
            onClick={() => setRoleFilter("semua")}
            className={`fk-interactive min-h-[32px] whitespace-nowrap rounded-[6px] px-2.5 text-xs font-medium ${
              roleFilter === "semua"
                ? "bg-[var(--fk-bg-card)] text-[var(--fk-text-primary)]"
                : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
            }`}
          >
            Semua ({meetingMessages.length})
          </button>
          {PARTICIPANT_ROLES.map((role) => {
            const active = roleFilter === role;
            const isYou = role === activeRole;
            const count = meetingMessages.filter((m) => m.peran === role).length;
            return (
              <button
                key={role}
                type="button"
                aria-pressed={active}
                onClick={() => setRoleFilter(role)}
                className={`fk-interactive min-h-[32px] whitespace-nowrap rounded-[6px] px-2.5 text-xs font-medium ${
                  active
                    ? "bg-[var(--fk-bg-card)] text-[var(--fk-text-primary)]"
                    : "text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
                }`}
              >
                {ROLE_META[role].label}
                {isYou ? " (Anda)" : ""} · {count}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-5 2xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.9fr)]">
        <Card className="flex flex-col">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[var(--fk-text-primary)]">
              Chat rapat semua peran
            </h2>
            <Button
              variant="secondary"
              className="min-h-[32px] px-3 text-xs sm:min-h-[30px]"
              onClick={() =>
                runCopilotPrompt("/meeting", "Tambahkan agenda usulan rapat")
              }
            >
              Tambah agenda AI
            </Button>
          </div>
          <div className="flex-1 space-y-2.5">
            {visibleMessages.length === 0 ? (
              <p className="rounded-[8px] border border-dashed border-[var(--fk-border-strong)] p-4 text-xs text-[var(--fk-text-secondary)]">
                Belum ada pesan dari peran ini.
              </p>
            ) : (
              visibleMessages.map((msg) => {
                const isMine = msg.peran === activeRole;
                return (
                  <div
                    key={msg.id}
                    className={`rounded-[8px] border px-3.5 py-2.5 ${
                      isMine
                        ? "border-[var(--fk-blue-100)] bg-[var(--fk-blue-50)]"
                        : "border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[var(--fk-text-primary)]">
                        {msg.pelaku}
                      </span>
                      <span className="font-numeric text-[var(--fk-text-secondary)]">
                        {msg.waktu}
                      </span>
                    </div>
                    <p className="mt-1 text-[13px] leading-relaxed text-[var(--fk-text-primary)]">
                      {msg.teks}
                    </p>
                  </div>
                );
              })
            )}
          </div>

          <form
            onSubmit={handleSend}
            className="mt-4 flex flex-col gap-2 border-t border-[var(--fk-border-default)] pt-4 sm:flex-row"
          >
            <label htmlFor="meeting-chat-input" className="sr-only">
              Tulis pesan rapat sebagai {ROLE_META[activeRole].label}
            </label>
            <input
              id="meeting-chat-input"
              type="text"
              value={messageDraft}
              onChange={(event) => setMessageDraft(event.target.value)}
              placeholder={`Kirim sebagai ${ROLE_META[activeRole].label}`}
              className="min-h-[40px] min-w-0 flex-1 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px] text-[var(--fk-text-primary)]"
            />
            <Button type="submit" variant="primary">
              Kirim pesan
            </Button>
          </form>
        </Card>

        <div className="space-y-4">
          <Card flat>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--fk-text-primary)]">
                Notulen rapat
              </h2>
              <Button
                variant="secondary"
                className="min-h-[30px] gap-1.5 px-2.5 text-xs sm:min-h-[28px]"
                onClick={handleCopyNotes}
              >
                {copied ? (
                  <IconCheck className="h-3.5 w-3.5 text-[var(--fk-green-text)]" />
                ) : (
                  <IconCopy className="h-3.5 w-3.5" />
                )}
                {copied ? "Disalin" : "Salin notulen"}
              </Button>
            </div>
            <p className="text-xs text-[var(--fk-text-secondary)]">
              Sunting manual atau klik Rangkum ke notulen AI di atas.
            </p>
            <label htmlFor="meeting-notes" className="sr-only">
              Notulen rapat
            </label>
            <textarea
              id="meeting-notes"
              rows={9}
              value={meetingNotes}
              onChange={(event) => updateMeetingNotes(event.target.value, "pengguna")}
              className="mt-3 w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-3 text-[13px] leading-relaxed text-[var(--fk-text-primary)]"
            />
          </Card>

          <Card>
            <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
              Jadikan tugas tim
            </h2>
            <p className="mt-0.5 text-xs text-[var(--fk-text-secondary)]">
              Tambahkan tindak lanjut rapat langsung ke menu Tugas Marketing atau Sales.
            </p>
            {taskError ? (
              <p
                role="alert"
                className="mt-2 rounded-[6px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] px-2.5 py-1.5 text-xs text-[var(--fk-red-700)]"
              >
                {taskError}
              </p>
            ) : null}
            <form onSubmit={handleCreateTaskFromNote} className="mt-3 space-y-2.5">
              <div className="flex flex-col gap-2 sm:flex-row">
                <label htmlFor="meeting-task-role" className="sr-only">
                  Peran penerima tugas
                </label>
                <select
                  id="meeting-task-role"
                  value={taskRole}
                  onChange={(event) =>
                    setTaskRole(event.target.value as "marketing" | "sales")
                  }
                  className="min-h-[38px] rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-2.5 text-[13px]"
                >
                  <option value="marketing">Marketing</option>
                  <option value="sales">Sales</option>
                </select>
                <label htmlFor="meeting-task-title" className="sr-only">
                  Judul tugas dari notulen
                </label>
                <input
                  id="meeting-task-title"
                  type="text"
                  value={taskTitle}
                  onChange={(event) => setTaskTitle(event.target.value)}
                  placeholder="Contoh: Siapkan caption promo 10%"
                  className="min-h-[38px] min-w-0 flex-1 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px]"
                />
              </div>
              <Button type="submit" variant="secondary" className="w-full gap-1.5">
                <IconPlus className="h-3.5 w-3.5" />
                Tambah ke daftar tugas
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </>
  );
}
