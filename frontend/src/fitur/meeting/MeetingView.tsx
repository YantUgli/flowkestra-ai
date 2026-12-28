"use client";

import { useState, type FormEvent } from "react";
import { MOCK_ERROR_SAMPLE, ROLE_META } from "@/api/mock";
import type { Role } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { IconSparkle } from "@/komponen/icons";
import { Button, Card, DataStateView, PageHeader } from "@/komponen/ui";

const PARTICIPANT_ROLES: Role[] = ["owner", "kreatif", "marketing", "sales", "finance"];

export function MeetingView() {
  const {
    activeRole,
    meetingMessages,
    meetingNotes,
    sendMeetingMessage,
    updateMeetingNotes,
    runCopilotPrompt,
    viewMode,
    setViewMode,
  } = useAppState();
  const [messageDraft, setMessageDraft] = useState("");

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

  return (
    <>
      <PageHeader
        title="Meeting Tim"
        description="Diskusi lintas peran berbasis chat pada tahap demo. Kamera dan audio (video meeting) direncanakan setelah tahap demo."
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
            <IconSparkle className="h-4 w-4" />
            <span>Rangkum ke notulen AI</span>
          </Button>
        }
      />

      {/* Quiet inline participant strip without outer box */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <span className="mr-1 text-xs font-semibold text-[var(--fk-text-secondary)]">
          Peserta
        </span>
        {PARTICIPANT_ROLES.map((role) => {
          const isYou = role === activeRole;
          return (
            <span
              key={role}
              className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full px-3 text-xs font-semibold ${
                isYou
                  ? "bg-[var(--fk-blue-50)] text-[var(--fk-blue-700)]"
                  : "bg-[var(--fk-bg-subtle)] text-[var(--fk-text-primary)]"
              }`}
            >
              <span aria-hidden="true" className="font-numeric opacity-80">
                {ROLE_META[role].singkat}
              </span>
              <span>
                {ROLE_META[role].label}
                {isYou ? " (Anda)" : ""}
              </span>
            </span>
          );
        })}
      </div>

      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.9fr)]">
        <Card className="flex flex-col">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[var(--fk-text-primary)]">
              Chat rapat semua peran
            </h2>
            <Button
              variant="secondary"
              className="min-h-[36px] px-3 text-xs"
              onClick={() =>
                runCopilotPrompt("/meeting", "Tambahkan agenda usulan rapat")
              }
            >
              <IconSparkle className="h-3.5 w-3.5 text-[var(--fk-purple-text)]" />
              <span>Tambah agenda AI</span>
            </Button>
          </div>
          <div className="flex-1 space-y-3">
            {meetingMessages.map((msg) => {
              const isMine = msg.peran === activeRole;
              return (
                <div
                  key={msg.id}
                  className={`rounded-[12px] px-4 py-3 ${
                    isMine ? "bg-[var(--fk-blue-50)]" : "bg-[var(--fk-bg-secondary)]"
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
                  <p className="mt-1 text-sm leading-relaxed text-[var(--fk-text-primary)]">
                    {msg.teks}
                  </p>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleSend} className="mt-4 flex flex-col gap-2 border-t border-[var(--fk-border-default)] pt-4 sm:flex-row">
            <label htmlFor="meeting-chat-input" className="sr-only">
              Tulis pesan rapat sebagai {ROLE_META[activeRole].label}
            </label>
            <input
              id="meeting-chat-input"
              type="text"
              value={messageDraft}
              onChange={(event) => setMessageDraft(event.target.value)}
              placeholder={`Kirim sebagai ${ROLE_META[activeRole].label}`}
              className="min-h-[44px] min-w-0 flex-1 rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-sm text-[var(--fk-text-primary)]"
            />
            <Button type="submit" variant="primary">
              Kirim pesan
            </Button>
          </form>
        </Card>

        <Card flat>
          <h2 className="text-base font-bold text-[var(--fk-text-primary)]">
            Notulen rapat
          </h2>
          <p className="mt-1 text-sm text-[var(--fk-text-secondary)]">
            Sunting manual atau klik Rangkum ke notulen AI untuk memperbarui otomatis dari
            diskusi.
          </p>
          <label htmlFor="meeting-notes" className="sr-only">
            Notulen rapat
          </label>
          <textarea
            id="meeting-notes"
            rows={11}
            value={meetingNotes}
            onChange={(event) => updateMeetingNotes(event.target.value, "pengguna")}
            className="mt-3 w-full rounded-[12px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3.5 text-sm leading-relaxed text-[var(--fk-text-primary)] focus:bg-[var(--fk-bg-card)]"
          />
        </Card>
      </div>
    </>
  );
}
