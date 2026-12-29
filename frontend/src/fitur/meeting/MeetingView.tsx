"use client";

import { useMemo, useState, type FormEvent } from "react";
import { MOCK_ERROR_SAMPLE, ROLE_META } from "@/api/mock";
import type { Role } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { IconCopy, IconPlus } from "@/komponen/icons";
import { AnimatedCheckmark, AvatarFanOut } from "@/komponen/motionPrimitives";
import {
  Button,
  Card,
  DataStateView,
  PageHeader,
  SectionHeader,
  SegmentedControl,
} from "@/komponen/ui";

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
        <SegmentedControl
          label="Saring pesan berdasarkan peran"
          size="sm"
          options={[
            {
              key: "semua" as Role | "semua",
              label: "Semua",
              badge: String(meetingMessages.length),
            },
            ...PARTICIPANT_ROLES.map((role) => ({
              key: role as Role | "semua",
              label: `${ROLE_META[role].label}${role === activeRole ? " (Anda)" : ""}`,
              badge: String(meetingMessages.filter((m) => m.peran === role).length),
            })),
          ]}
          value={roleFilter}
          onChange={setRoleFilter}
        />

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-medium text-[var(--fk-text-secondary)]">
            Peserta
          </span>
          <AvatarFanOut
            label="Peserta rapat"
            activeId={roleFilter}
            onSelect={(id) =>
              setRoleFilter((prev) =>
                prev === id ? "semua" : (id as Role),
              )
            }
            items={PARTICIPANT_ROLES.map((role) => ({
              id: role,
              initials: ROLE_META[role].singkat,
              label: ROLE_META[role].label,
              count: meetingMessages.filter((m) => m.peran === role).length,
            }))}
          />
        </div>
      </div>

      <div className="grid gap-5 2xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.9fr)]">
        <Card className="flex flex-col">
          <SectionHeader
            title="Chat rapat semua peran"
            actions={
              <Button
                variant="secondary"
                className="h-8 px-3 text-xs sm:h-8"
                onClick={() =>
                  runCopilotPrompt("/meeting", "Tambahkan agenda usulan rapat")
                }
              >
                Tambah agenda AI
              </Button>
            }
          />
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
                        ? "border-[var(--fk-blue-200)] bg-[var(--fk-blue-50)]"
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
              className="fk-input min-w-0 flex-1"
            />
            <Button type="submit" variant="primary">
              Kirim pesan
            </Button>
          </form>
        </Card>

        <div className="space-y-4">
          <Card flat>
            <SectionHeader
              title="Notulen rapat"
              description="Sunting manual atau klik Rangkum ke notulen AI di atas."
              actions={
                <Button
                  variant="secondary"
                  className="h-8 gap-1.5 px-2.5 text-xs sm:h-8"
                  onClick={handleCopyNotes}
                >
                  {copied ? (
                    <AnimatedCheckmark className="h-3.5 w-3.5 text-[var(--fk-green-text)]" />
                  ) : (
                    <IconCopy className="h-3.5 w-3.5" />
                  )}
                  {copied ? "Disalin" : "Salin notulen"}
                </Button>
              }
            />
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
                  className="fk-select"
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
                  className="fk-input min-w-0 flex-1"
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
